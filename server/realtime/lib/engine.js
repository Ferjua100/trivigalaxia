// Motor de ronda autoritativo: cuenta atrás → pregunta → revelación → clasificación → siguiente → final.
// El servidor mide el tiempo de cada respuesta, corrige y puntúa; el cliente solo pinta.
//
//   lobby ──start──▶ countdown ──▶ question ──▶ reveal ──▶ scoreboard ──▶ question … ──▶ finished
//                                     │  (todos han contestado o se acaba el tiempo)        ▲
//                                     └──────────── última pregunta: reveal ───────────────┘
//
// Un duelo del modo torneo (docs/TORNEO.md §5.2) es una sala de estas con `room.duel`: las preguntas, el reloj y la corrección son los de
// siempre, y lo suyo lo pone el torneo por los ganchos de hub.duels (hub.js).
//
// En el modo clase el profesor puede pausar, saltar una pregunta, terminar y (con ritmo manual)
// decidir cuándo se pasa de la revelación a la clasificación y de ahí a la siguiente pregunta.
import { DIFFICULTIES, DIFFICULTY_AUTO, ECONOMY, ONLINE_MODES, POWERUP_LIMITS, gradeToDifficulty, partialPoints, pointsForAnswer } from '../../../shared/constants.js';
import { FORMATS_VERSION, savedFormats, timeFactor } from '../../../shared/formats.js';
import { handsTally, isHands } from '../../../shared/hands.js';
import { TOURNAMENT_MODE } from '../../../shared/torneo/online.js';
import { countZones, distributionOf } from '../../lib/answerStats.js';
import { errors } from '../../lib/errors.js';
import { fiftyRefusal } from '../../services/questions.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';
import { applyConfigPatch, assertTeacher, rtError, withoutSwitchedOff } from './config.js';
import { namesOf, onlySoundsError, roomSounds, shorterBySounds } from './roomSounds.js';
import { activePlayers, isPlaying } from './views.js';

const DEFAULT_DIFFICULTY = 2;
const PRELOAD_PHASES = ['countdown', 'reveal', 'scoreboard']; // mientras tanto se descargan las imágenes y el sonido de la siguiente pregunta

/**
 * En un duelo con amigos de cursos distintos cada cual puede tener su pregunta (docs/TORNEO.md §5.5): en la lista va `{ by: { p1: q, p2: q } }` y
 * en la ronda, `round.by[id]` con la suya. Las dos son del mismo tipo y del mismo planeta.
 */
/** Las preguntas de un puesto de la lista: una, o la de cada cual. */
export const questionsIn = (entry) => (entry?.by ? Object.values(entry.by) : [entry]);
/** Lo de ESE jugador en la ronda: { q, question, key, reveal }. Con la misma pregunta para todos (lo normal) es la propia ronda. */
export const questionOf = (round, player) => round.by?.[player?.id] ?? (round.by ? Object.values(round.by)[0] : round);

export function createEngine(hub) {
  const { ctx } = hub;
  const { control, questions, images, sounds } = ctx.services;

  /** Marcadores de un jugador al empezar una partida. */
  const freshStats = () => ({
    score: 0, correctCount: 0, answeredCount: 0, streak: 0, maxStreak: 0, totalMs: 0, lastPoints: 0,
    powerupsUsed: 0, coins: 0, xp: 0, eventRewards: emptyRewards(), round: null, outcome: null,
  });

  const hasAnswered = (player) => player.round?.answer !== undefined;

  // ───────── fases y temporizadores ─────────

  /** Lo que dura algo: un duelo trae sus propios tiempos (y el torneo se los puede cambiar en cada corrección). */
  const lasts = (room, key) => room.duel?.timings?.[key] ?? hub.timings[key];

  function clearPhaseTimer(room) {
    room.timer?.cancel();
    room.timer = null;
    room.idleTimer?.cancel();
    room.idleTimer = null;
  }

  /** Qué pasa al acabar cada fase. Por su nombre, y no con una función guardada en la sala: así sabe seguir una recuperada (restart.js). */
  const PHASE_END = { countdown: beginQuestion, question: endQuestion, reveal: afterReveal, scoreboard: beginQuestion };
  const endPhase = (room) => PHASE_END[room.phase]?.(room);
  /** Lo que se descarga por adelantado. Los sonidos van aparte: una pestaña antigua los pediría como imágenes. */
  function preloadNext(room) {
    const upcoming = PRELOAD_PHASES.includes(room.phase) ? room.match.questions[room.match.index + 1] : null;
    room.preload = upcoming?.by ? questionsIn(upcoming).flatMap((q) => images.preload(q)) : images.preload(upcoming);
    room.preloadSounds = upcoming?.by ? questionsIn(upcoming).flatMap((q) => sounds.preload(q)) : sounds.preload(upcoming);
  }

  /**
   * Cambia de fase. `durationMs` null = sin fin automático (ritmo manual, en espera o fase final);
   * `graceMs` alarga solo el temporizador interno (margen de red al acabar una pregunta).
   */
  function setPhase(room, phase, durationMs = null, graceMs = 0) {
    clearPhaseTimer(room);
    const now = ctx.now();
    room.phase = phase;
    room.phaseStartedAt = now;
    room.phaseDurationMs = durationMs;
    room.phaseEndsAt = durationMs === null ? null : now + durationMs;
    room.idleEndsAt = null;
    room.activityAt = now;
    preloadNext(room);
    if (durationMs !== null) room.timer = hub.later(durationMs + graceMs, () => endPhase(room), room);
  }

  // ───────── sala de espera ─────────

  /**
   * Una clase solo la dirige una cuenta de profe (SPEC §5): se comprueba al crearla (hub) y también al
   * configurarla, al empezar y al pedir otra ronda, por si la cuenta ha dejado de ser de profe entretanto.
   */
  function assertClassTeacher(room) {
    if (room.mode === 'class') assertTeacher(ctx, room.host?.userId ?? null);
  }

  /** Las salas privadas se pueden apagar en el Panel del profe; el modo clase no, y una Batalla rápida ya formada se juega. */
  function assertRoomModeOn(room) {
    if (room.mode === 'private') control.assertMode('private');
  }

  /**
   * La sala aún no ha empezado y algo de su configuración ya no vale (el profe lo ha apagado o ha borrado el paquete, o
   * dirige la sala alguien que no puede usarlo): deja de usarlo.
   * @returns {boolean} si ha cambiado (falta avisar a la sala)
   */
  function dropSwitchedOff(room) {
    const config = withoutSwitchedOff(ctx, room.config, hostUserIdOf(room));
    if (config === room.config) return false;
    room.config = config;
    hub.refreshPacksInfo(room, hostUserIdOf(room));
    return true;
  }

  const hostUserIdOf = (room) => room.host?.userId ?? activePlayers(room).find((player) => player.key === room.hostKey)?.userId ?? null;

  /** El anfitrión cambia la configuración (solo en espera). */
  function configure(room, hostUserId, patch) {
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'La configuración solo se puede cambiar antes de empezar.');
    assertClassTeacher(room);
    room.config = applyConfigPatch(ctx, { mode: room.mode, hostUserId, current: room.config, patch });
    hub.refreshPacksInfo(room, hostUserId);
    room.activityAt = ctx.now();
    hub.broadcastRoom(room);
  }

  function setReady(room, player, ready) {
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'La partida ya ha empezado.');
    player.ready = ready;
    hub.broadcastRoom(room);
  }

  function resolveDifficulty(room) {
    if (room.config.difficulty !== DIFFICULTY_AUTO) return room.config.difficulty;
    const grades = activePlayers(room).map((player) => player.grade).filter(Number.isInteger);
    if (!grades.length) return control.effectiveDifficulty(DEFAULT_DIFFICULTY);
    return control.effectiveDifficulty(gradeToDifficulty(Math.round(grades.reduce((sum, grade) => sum + grade, 0) / grades.length)));
  }

  /** Reparto equilibrado y al azar: los equipos se llevan como mucho un jugador de diferencia. */
  function assignTeams(room) {
    const players = activePlayers(room);
    room.teamCount = room.config.teams ? Math.max(1, Math.min(room.config.teamCount, players.length)) : 0;
    hub.rng.shuffle(players).forEach((player, i) => { player.team = room.teamCount ? (i % room.teamCount) + 1 : null; });
  }

  function smallestTeam(room) {
    const sizes = Array.from({ length: room.teamCount }, (_, i) => activePlayers(room).filter((player) => player.team === i + 1).length);
    return sizes.indexOf(Math.min(...sizes)) + 1;
  }

  /**
   * Las preguntas de la partida. Las de cada formato nuevo (unir, ordenar, escribir, tocar el mapa, poner el reloj, pagar) solo salen si saben enseñarlas las
   * pestañas de TODOS (también la del profesor): manda la más antigua. Las de sonido, según roomSounds.js.
   */
  function pickMatchQuestions(room, difficulty, seedUserId) {
    const members = [...activePlayers(room), ...(room.host ? [room.host] : [])];
    const heard = roomSounds(ctx, room, members);
    const level = Math.min(...members.map((member) => savedFormats(member.formats)));
    const rule = questions.mixOf(room.config.packIds, level, heard.sounds);
    if (rule.own) reuseOwn(room, difficulty, rule);
    const pick = (formats = level, withSounds = heard.sounds) => questions.pickQuestions({
      userId: seedUserId, packIds: room.config.packIds, difficulty, count: room.config.questionCount, fill: true, fillOnly: control.difficultyLimit(),
      excludeIds: [...room.usedQuestionIds], formats, sounds: withSounds,
      running: true, // qué paquetes se pueden usar ya se miró al configurar la sala y en dropSwitchedOff
    });
    let picked = pick();
    // En la revancha se evitan las preguntas ya jugadas; si no quedan suficientes, se vuelve a empezar.
    if (picked.length < room.config.questionCount && room.usedQuestionIds.size) {
      room.usedQuestionIds.clear();
      picked = pick();
    }
    const short = picked.length < room.config.questionCount;
    const size = (formats, withSounds) => pick(formats, withSounds).length;
    const more = (formats, withSounds) => size(formats, withSounds) > picked.length;
    const outdated = short ? whoMustReload({ members, level, noSounds: heard.outdated, sounds: heard.sounds }, size, picked.length) : [];
    if (!picked.length && outdated.length) throw outdatedError(room, outdated);
    if (!picked.length && !heard.sounds && more(FORMATS_VERSION, true)) throw onlySoundsError(ctx, room, heard);
    if (!picked.length) throw errors.validation('Con esos planetas no hay preguntas para jugar. Elige otros.', { field: 'packIds' });
    if (outdated.length) warnShorter(room, outdated, picked.length);
    else if (short && !heard.sounds && more(level, true)) leaderOf(room)?.conn?.send(shorterBySounds(room, heard, picked.length));
    return rule.spread(hub.rng.shuffle(picked));
  }

  /**
   * Solo de mapas, de Tictac y Hucha o de Compás: si tras muchas revanchas ya no quedan bastantes de tocar, de hacer o de escuchar, vuelven las que salieron hace más tiempo.
   * Si no, la partida se quedaría sin ellas hasta gastar todas las demás.
   */
  function reuseOwn(room, difficulty, rule) {
    const used = room.usedQuestionIds, own = new Set(room.config.packIds.flatMap((id) => ctx.services.packs.get(id).byDifficulty[difficulty]).filter(rule.own).map((q) => q.id));
    const spent = [...used].filter((id) => own.has(id)), missing = rule.share(room.config.questionCount) - (own.size - spent.length);
    for (const id of spent.slice(0, Math.max(0, missing))) used.delete(id);
  }

  /** De las pestañas antiguas, las que hacen que falten preguntas: por los formatos nuevos, por los sonidos o por las dos cosas. */
  function whoMustReload({ members, level, noSounds, sounds: withSounds }, size, total) {
    /** Quienes no llegan al nivel más bajo con el que saldrían todas. */
    const behind = (heard) => {
      if (level >= FORMATS_VERSION) return [];
      const most = size(FORMATS_VERSION, heard);
      if (most <= total) return [];
      let enough = level + 1;
      while (enough < FORMATS_VERSION && size(enough, heard) < most) enough += 1;
      return members.filter((member) => savedFormats(member.formats) < enough);
    };
    const bySounds = noSounds.length && size(level, true) > total ? noSounds : [];
    const found = [...new Set([...behind(withSounds), ...bySounds])];
    if (found.length || !noSounds.length || withSounds) return found;
    const both = behind(true); // ni recargando unos ni recargando los otros: hacen falta todos
    return both.length ? [...new Set([...both, ...noSounds])] : [];
  }

  const leaderOf = (room) => room.host ?? [...room.players.values()].find((player) => player.key === room.hostKey);
  const idsOf = (members) => members.map((member) => member.id);

  /** El paquete tenía más, pero son de unir, ordenar, escribir, tocar o con sonido: quien manda en la sala se entera de por qué sale tan corta. */
  function warnShorter(room, outdated, total) {
    const message = `Esta vez ${total === 1 ? 'solo hay 1 pregunta' : `solo hay ${total} preguntas`}. Para que salgan todas, hay que recargar la página: ${namesOf(outdated)}`;
    leaderOf(room)?.conn?.send({ t: 'error', code: 'players_outdated', message, re: null, details: { players: idsOf(outdated), total } });
  }

  /** Con esos paquetes solo hay preguntas de unir, ordenar, escribir, tocar o con sonido, y alguien no las puede ver hasta que recargue. */
  function outdatedError(room, outdated) {
    if (outdated.some((member) => member.key === room.hostKey)) return errors.clientOutdated();
    return rtError('players_outdated', `Para jugar con estas preguntas, tienen que recargar la página: ${namesOf(outdated)}`, 409, { players: idsOf(outdated) });
  }

  /**
   * Empieza la partida: fija dificultad, elige las preguntas, reparte equipos y lanza la cuenta atrás.
   * @param {object} room
   * @param {{ force?: boolean }} [opts] force: empezar aunque alguien no esté listo
   */
  function start(room, { force = false } = {}) {
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'La partida ya ha empezado.');
    assertClassTeacher(room);
    assertRoomModeOn(room);
    const players = activePlayers(room);
    const { minPlayers } = ONLINE_MODES[room.mode];
    if (players.length < minPlayers) {
      throw rtError('not_enough_players', room.mode === 'class' ? 'Todavía no ha entrado ningún alumno.' : `Hacen falta al menos ${minPlayers} jugadores para empezar.`);
    }
    const waiting = players.filter((player) => player.connected && !player.ready && player.key !== room.hostKey);
    if (room.mode === 'private' && waiting.length && !force) {
      throw rtError('not_ready', 'Todavía hay jugadores que no están listos.', 409, { players: waiting.map((player) => player.id) });
    }
    dropSwitchedOff(room);
    const difficulty = resolveDifficulty(room);
    const seedUserId = hostUserIdOf(room) ?? activePlayers(room)[0]?.userId ?? null;
    begin(room, pickMatchQuestions(room, difficulty, seedUserId), difficulty);
  }

  /** Con las preguntas ya elegidas: marcadores a cero, equipos y cuenta atrás. Lo llama también el torneo, que las elige él (hub.openDuel). */
  function begin(room, picked, difficulty) {
    const players = activePlayers(room);
    for (const q of picked.flatMap(questionsIn)) room.usedQuestionIds.add(q.id);
    for (const player of players) Object.assign(player, freshStats());
    assignTeams(room);
    room.match = {
      startedAt: ctx.now(), difficulty, questions: picked, total: picked.length, index: -1, round: null,
      history: [], rosterSize: players.length, leavers: [], persisted: false,
    };
    room.results = null;
    room.ended = null;
    room.reportId = null;
    room.restart = null;
    room.lingerTimer?.cancel();
    if (!room.duel) for (const player of players) ctx.services.presence?.setPlaying(player.userId, { mode: room.mode, code: room.code });
    setPhase(room, 'countdown', lasts(room, room.mode === 'quick' ? 'quickCountdownMs' : 'countdownMs'));
    hub.broadcastRoom(room);
  }

  /** Jugador que entra (o vuelve tras irse) con la partida ya empezada: juega desde la pregunta en curso. */
  function enrollLatePlayer(room, player) {
    if (room.teamCount && !player.team) player.team = smallestTeam(room);
    const round = room.match?.round;
    if (player.round?.index === round?.index) return;
    player.round = room.phase === 'question' && round ? { index: round.index, deadline: round.endsAt } : null;
  }

  /** Vuelve a la sala de espera tras una partida (mismo código, mismos jugadores, marcadores a cero). */
  function again(room) {
    if (room.phase !== 'finished') throw rtError('wrong_phase', 'La partida todavía no ha terminado.');
    if (room.mode === 'quick') throw rtError('wrong_phase', 'Para otra batalla rápida, vuelve a buscar rivales.');
    assertClassTeacher(room);
    assertRoomModeOn(room);
    for (const player of [...room.players.values()]) {
      if (player.left) room.players.delete(player.id);
      else {
        const guide = ctx.services.guides?.worn(player.userId);      // por si lo ha cambiado al acabar
        Object.assign(player, freshStats(), { ready: false, team: null }, guide && { equipped: { ...player.equipped, guide } });
      }
    }
    room.match = null;
    room.results = null;
    room.reportId = null;
    room.teamCount = 0;
    room.restart = null;
    room.lingerTimer?.cancel();
    dropSwitchedOff(room); // lo que se haya apagado mientras jugaban
    setPhase(room, 'lobby');
    hub.broadcastRoom(room);
  }

  // ───────── pregunta ─────────

  function beginQuestion(room) {
    const { match } = room;
    match.index += 1;
    const asked = match.questions[match.index];
    const by = asked.by && Object.fromEntries(Object.entries(asked.by).map(([id, q]) => [id, { q, ...questions.toPublicQuestion(q, hub.rng), reveal: null }]));
    const { q, question, key } = by ? Object.values(by)[0] : { q: asked, ...questions.toPublicQuestion(asked, hub.rng) };
    // Primero se oye el sonido entero: hasta `startedAt` no corre el reloj.
    const leadMs = Math.round((sounds.leadMs(q) * hub.timings.secondMs) / 1000);
    const startedAt = ctx.now() + leadMs;
    const durationMs = Math.round(room.config.seconds * hub.timings.secondMs * timeFactor(q.t));
    const round = { index: match.index, q, question, key, startedAt, endsAt: startedAt + durationMs, durationMs, leadMs, reveal: null, ...(by && { by }) };
    match.round = round;
    for (const player of activePlayers(room)) if (!room.duel || hub.duel('plays', true, room, player)) player.round = { index: round.index, deadline: round.endsAt };
    setPhase(room, 'question', leadMs + durationMs, hub.timings.answerGraceMs);
    hub.broadcastRoom(room);
    if (room.duel) afterRosterChange(room); // quizá no hay nadie a quien esperar
  }

  /** A quien se acaba de caer (un parpadeo de la red, recargar la página) se le espera un momento. */
  const justDropped = (player) => !player.connected && player.disconnectedAt !== null && ctx.now() - player.disconnectedAt < hub.timings.disconnectHoldMs;

  /** Tras una actualización, a quien aún no ha vuelto se le guardan sus 10 segundos en la pregunta que estaba abierta. */
  const stillAway = (room, player) => player.restart === 'away' && ctx.now() < (room.match.round.heldUntil ?? 0);

  /** En un duelo, además, el torneo dice a quién se espera, y quien ha entrado a mitad juega desde la pregunta siguiente. */
  const awaited = (room, player) => !room.duel || (player.round?.index === room.match.round.index && (hasAnswered(player) || hub.duel('waits', true, room, player)));
  /** A quién se espera: a los que pueden contestar (los conectados y los recién caídos). */
  const expectedIn = (room) => activePlayers(room).filter((player) => (player.connected || justDropped(player) || stillAway(room, player)) && awaited(room, player));

  /** ¿Han contestado ya todos los que pueden hacerlo? */
  function everyoneAnswered(room) {
    const expected = expectedIn(room);
    return expected.length > 0 && expected.every(hasAnswered);
  }

  /** Un duelo sin nadie a quien esperar no agota el reloj: la pregunta se cierra a los 8 s, salvo que antes alguien vuelva a contar. */
  function watchIdle(room) {
    if (expectedIn(room).length) {
      room.idleTimer?.cancel();
      Object.assign(room, { idleTimer: null, idleEndsAt: null });
    } else if (!room.idleTimer) {
      room.idleEndsAt ??= ctx.now() + lasts(room, 'nobodyMs');
      room.idleTimer = hub.later(room.idleEndsAt - ctx.now(), () => { room.idleTimer = null; endQuestion(room); }, room);
    }
  }

  /** Tiempo que cuenta para la puntuación: el reloj no corre mientras se oye el sonido ni mientras dura «Congelar». */
  function effectiveElapsed(round, mine, now) {
    const frozen = mine.frozenAt === undefined ? 0 : Math.min(hub.timings.freezeMs, Math.max(0, now - Math.max(mine.frozenAt, round.startedAt)));
    return Math.max(0, Math.min(round.durationMs, now - round.startedAt - frozen));
  }

  /** Puntos de una respuesta: enteros si acierta, la parte que esté bien al unir u ordenar a medias, o nada. */
  function pointsOf(player, round, { correct, share }, ms) {
    const common = { difficulty: questionOf(round, player).q.d, doublePoints: Boolean(player.round.double) };
    if (!correct) return share > 0 ? partialPoints({ ...common, share }) : 0;
    return pointsForAnswer({ ...common, remainingRatio: 1 - ms / round.durationMs, streak: player.streak + 1 });
  }

  function acceptAnswer(room, player, { answer, correct, share, near }) {
    const { round } = room.match;
    const ms = effectiveElapsed(round, player.round, ctx.now());
    Object.assign(player.round, { answer, ms, correct, share, near, points: pointsOf(player, round, { correct, share }, ms) });
    if (room.duel) { hub.tellAnswered(room, player, round.index); return ms; }
    const answered = activePlayers(room).filter(hasAnswered).length;
    hub.broadcast(room, { t: 'answered', index: round.index, playerId: player.id, answeredCount: answered, playerCount: activePlayers(room).length });
    return ms;
  }

  /** Comprueba que el jugador puede actuar sobre la pregunta `index` ahora mismo. Devuelve su estado de ronda. */
  function assertOpenQuestion(room, player, index) {
    if (room.phase !== 'question') throw rtError('wrong_phase', 'Ahora no hay ninguna pregunta abierta.');
    if (room.paused) throw rtError('paused', 'La partida está en pausa.');
    const { round } = room.match;
    if (index !== round.index) throw rtError('stale_question', 'Esa pregunta ya ha pasado.');
    if (!player.round || player.round.index !== round.index) throw rtError('wrong_phase', 'Entrarás en la siguiente pregunta.');
    if (hasAnswered(player)) throw rtError('already_answered', 'Ya has contestado esta pregunta.');
    if (ctx.now() > player.round.deadline + hub.timings.answerGraceMs) throw rtError('too_late', '¡Se acabó el tiempo!');
    return player.round;
  }

  /**
   * Respuesta de un jugador. Una sola por pregunta; el tiempo lo mide el servidor. Quien llama debe
   * invocar después afterRosterChange(room): si ya han contestado todos, la pregunta se cierra.
   * Mandar null, o una lista sin nada hecho (al acabarse el tiempo), es no haber contestado: no gasta la respuesta.
   * @returns {{ index: number, ms: number|null, answer: any }} lo que se confirma al jugador (sin decirle si acertó)
   */
  function submitAnswer(room, player, index, answer) {
    assertOpenQuestion(room, player, index);
    if (answer === undefined) throw errors.validation('Falta la respuesta.', { field: 'answer' });
    const { q, key } = questionOf(room.match.round, player);
    const check = questions.checkAnswer(q, key, answer);
    return { index, ms: check.answered ? acceptAnswer(room, player, check) : null, answer: check.answer };
  }

  /** Quien aún puede contestar la pregunta abierta. */
  const pendingPlayers = (room) => activePlayers(room).filter((player) => !hasAnswered(player) && player.round);

  /** Hora en que se cierra la pregunta: el último límite personal (alguien puede haber congelado su reloj) y el margen de red. */
  const questionClosesAt = (room) => Math.max(room.match.round.endsAt, ...pendingPlayers(room).map((player) => player.round.deadline)) + hub.timings.answerGraceMs;

  function rescheduleQuestionEnd(room) {
    room.timer?.cancel();
    room.timer = hub.later(questionClosesAt(room) - ctx.now(), () => endPhase(room), room);
  }

  /**
   * Comodín en una sala privada: 'fifty' (quita dos opciones falsas, solo a ti), 'double' (tu
   * pregunta vale doble) o 'freeze' (tu reloj se para 10 s). Se descuenta del inventario.
   * @returns {object} mensaje powerup_result para el jugador
   */
  function usePowerup(room, player, index, id) {
    if (!room.config.powerups || player.userId === null) throw rtError('powerups_off', 'En esta partida no hay comodines.', 403);
    const mine = assertOpenQuestion(room, player, index);
    if (mine.powerup) throw rtError('powerup_limit', 'Solo puedes usar un comodín por pregunta.');
    if (player.powerupsUsed >= POWERUP_LIMITS.perGame) throw rtError('powerup_limit', `Ya has usado tus ${POWERUP_LIMITS.perGame} comodines de esta partida.`);
    const { round } = room.match;
    const refusal = id === 'fifty' ? fiftyRefusal(round.key.t) : null;
    if (refusal) throw errors.validation(refusal, { field: 'id' });
    const left = ctx.tx(() => ctx.services.inventory.consumePowerup(player.userId, id, 1));
    mine.powerup = id;
    player.powerupsUsed += 1;
    const result = { t: 'powerup_result', index, id, left, leftInGame: POWERUP_LIMITS.perGame - player.powerupsUsed };
    if (id === 'fifty') {
      mine.removed = questions.fiftyFifty(round.q, round.key, hub.rng);
      result.removed = mine.removed;
    } else if (id === 'double') {
      mine.double = true;
    } else {
      mine.frozenAt = ctx.now();
      mine.deadline += hub.timings.freezeMs;
      result.deadline = mine.deadline;
      result.freezeMs = hub.timings.freezeMs;
      rescheduleQuestionEnd(room);
    }
    return result;
  }

  // ───────── revelación ─────────

  /**
   * Reparto para la revelación, en las posiciones SERVIDAS. Al unir y ordenar, cuántos tienen bien cada pareja o cada puesto.
   * Al escribir, solo cuántos aciertan: lo escrito no sale de aquí (lo verían los compañeros y la pizarra). Al tocar el mapa, cuántos han
   * tocado cada zona, nunca quién. Al poner el reloj y al pagar, cuántos han puesto cada hora o cada cantidad: lo mismo que va al informe.
   */
  function tally(round, players) {
    const given = players.filter(hasAnswered).map((player) => player.round);
    const right = given.filter((mine) => mine.correct).length;
    const { t, correct } = round.key;
    if (t === 'tap') return { zones: Object.fromEntries(countZones(given.map((mine) => mine.answer))), none: players.length - given.length };
    if (isHands(round.key)) return handsTally(round.q, players.map((player) => (hasAnswered(player) ? player.round.answer : null)));
    const counts = t === 'write' ? { right, wrong: given.length - right }
      : Array.isArray(correct) ? correct.map((at, i) => given.filter((mine) => mine.answer[i] === at).length)
        : distributionOf({ t, o: round.question.options }, given.map((mine) => mine.answer));
    return { counts, none: players.length - given.length };
  }

  /** Aplica el resultado de la pregunta al marcador de un jugador y devuelve su línea de la revelación. */
  function scorePlayer(player, round) {
    const mine = player.round;
    const { q, key } = questionOf(round, player);
    const answered = hasAnswered(player);
    const correct = answered && mine.correct;
    const points = answered ? mine.points : 0;
    player.score += points;
    player.lastPoints = points;
    player.streak = correct ? player.streak + 1 : 0;
    player.maxStreak = Math.max(player.maxStreak, player.streak);
    if (answered) {
      player.answeredCount += 1;
      player.totalMs += mine.ms;
    }
    if (correct) {
      const { mult } = DIFFICULTIES[q.d];
      player.correctCount += 1;
      player.coins += Math.round(ECONOMY.coinsPerCorrect * mult);
      player.xp += Math.round(ECONOMY.xpPerCorrect * mult);
    }
    // Lo que ha escrito, tocado en el mapa, puesto en el reloj o pagado solo lo ve él, en su `you` (docs/FORMATOS.md §4, MAPAS.md §6 y HACER.md §10).
    const shown = answered && !['write', 'tap', 'clock', 'pay'].includes(key.t) ? mine.answer : null;
    return { playerId: player.id, answered, answer: shown, correct, share: answered ? mine.share : 0, points, ms: answered ? mine.ms : null, streak: player.streak, double: Boolean(mine.double) };
  }

  /** Estadísticas, repaso, misiones y logros: cada respuesta de un jugador con cuenta pasa por activity. */
  function recordAnswers(room, round, players) {
    try {
      ctx.tx(() => {
        for (const player of players) {
          if (player.userId === null) continue;
          // Quien está desconectado y no contestó no ha «fallado»: simplemente no estaba.
          if (!hasAnswered(player) && !player.connected) continue;
          const { q } = questionOf(round, player);
          const result = ctx.services.activity.recordAnswer({
            userId: player.userId, questionId: q.id, packId: q.packId, difficulty: q.d,
            correct: Boolean(player.round.correct), ms: player.round.ms ?? round.durationMs, streak: player.streak, mode: room.duel ? TOURNAMENT_MODE.id : room.mode, online: true,
          });
          player.eventRewards = mergeRewards(player.eventRewards, result.rewards);
        }
      });
    } catch (err) {
      ctx.log.error('online: no se han podido registrar las respuestas:', err);
    }
  }

  /** Pregunta ya cerrada, con lo que contestó cada uno (null = nada). Las cuentas del informe salen de aquí al terminar (results.js). */
  const historyEntry = (round, players, { skipped }) => ({
    index: round.index, q: round.q, options: questions.face(round.q, round.key.order, { solved: true }).options, key: round.key, skipped,
    votes: new Map(players.map((player) => [player.id, hasAnswered(player)
      ? { answer: player.round.answer, correct: player.round.correct, ms: player.round.ms }
      : null])),
  });

  /** Lo que queda apuntado de una ronda. Con una pregunta para cada cual, una línea por persona (`who`), que son preguntas distintas. */
  const historyOf = (round, players, opts) => (round.by
    ? players.map((player) => ({ ...historyEntry({ index: round.index, ...questionOf(round, player) }, [player], opts), who: player.id }))
    : [historyEntry(round, players, opts)]);

  /**
   * Un jugador expulsado en plena partida desaparece de la clasificación y del informe, también de las
   * preguntas ya corregidas, para que el informe del profesor cuadre (respuestas = alumnos que aparecen en él).
   */
  function forgetPlayer(room, playerId) {
    for (const entry of room.match?.history ?? []) entry.votes.delete(playerId);
  }

  const manualPace = (room) => room.mode === 'class' && room.config.pace === 'manual';

  /** Cierra la pregunta: corrige, puntúa, registra y publica la revelación. */
  function endQuestion(room) {
    if (room.phase !== 'question') return;
    const { match } = room;
    const { round } = match;
    const players = activePlayers(room).filter((player) => player.round?.index === round.index);
    const results = players.map((player) => scorePlayer(player, round));
    recordAnswers(room, round, players);
    match.history.push(...historyOf(round, players, { skipped: false }));
    const revealOf = (part, those) => ({ ...questions.reveal(part.q, part.key, { answers: those.filter(hasAnswered).map((player) => player.round.answer) }), distribution: tally(part, those), results });
    if (round.by) for (const [id, part] of Object.entries(round.by)) part.reveal = revealOf(part, players.filter((player) => player.id === id));
    round.reveal = round.by ? questionOf(round, null).reveal : revealOf(round, players);
    if (room.duel) hub.duel('scored', null, room, round, results);
    else if (round.index >= match.total - 1) hub.results.placeAll(room);
    setPhase(room, 'reveal', manualPace(room) ? null : lasts(room, 'revealMs'));
    hub.broadcastRoom(room);
  }

  function afterReveal(room) {
    if (room.match.index >= room.match.total - 1) {
      const extra = room.duel ? hub.duel('extra', null, room) : null; // otra pregunta, para desempatar
      if (!extra) return hub.results.finish(room, 'completed');
      room.match.total = room.match.questions.push(extra);
      for (const q of questionsIn(extra)) room.usedQuestionIds.add(q.id);
    }
    setPhase(room, 'scoreboard', manualPace(room) ? null : lasts(room, 'scoreboardMs'));
    return hub.broadcastRoom(room);
  }

  /** Acaba la corrección de un duelo antes de tiempo. Cuándo se puede (todos listos y 3 s como mínimo) lo decide el torneo. */
  function endReveal(room) {
    if (!room.duel || room.phase !== 'reveal' || room.paused || room.closed) return false;
    clearPhaseTimer(room);
    endPhase(room);
    return true;
  }

  /** Alguien se ha ido o desconectado (o, en un duelo, ha vuelto a tocar la pantalla): quizá ya han contestado todos los que quedan. */
  function afterRosterChange(room) {
    if (room.phase !== 'question' || room.paused) return;
    if (everyoneAnswered(room)) endQuestion(room);
    else if (room.duel) watchIdle(room);
  }

  // ───────── controles del profesor (modo clase) ─────────

  function assertClassGame(room) {
    if (room.mode !== 'class') throw rtError('wrong_phase', 'Eso solo existe en el modo clase.');
    if (!isPlaying(room)) throw rtError('wrong_phase', 'Ahora no hay ninguna partida en marcha.');
  }

  /** «Siguiente»: cierra la pregunta abierta o pasa a la fase siguiente sin esperar al reloj. */
  function next(room) {
    assertClassGame(room);
    if (room.paused) throw rtError('paused', 'La partida está en pausa. Reanúdala primero.');
    if (room.phase === 'countdown') throw rtError('wrong_phase', 'La primera pregunta está a punto de salir.');
    clearPhaseTimer(room);
    return endPhase(room);
  }

  /** Cómo quedaría en pausa la partida a las `at`: el motivo y lo que le falta a la fase. */
  const pauseAt = (room, reason, at) => ({ reason, at, remainingMs: room.timer ? Math.max(0, room.timer.dueAt - at) : null });

  function pause(room, reason = 'host') {
    if (room.paused || !isPlaying(room)) return false;
    room.paused = pauseAt(room, reason, ctx.now());
    clearPhaseTimer(room);
    return true;
  }

  /**
   * Reanuda: todo lo que tenía hora (fase, pregunta, límites personales) se desplaza lo que duró la pausa. Si se paró mientras se
   * oía el sonido, la pizarra lo repite desde el principio: se vuelve a dar entero el rato de escucharlo.
   */
  function resume(room) {
    if (!room.paused) return false;
    const { at, remainingMs } = room.paused;
    const restarted = Boolean(room.restart);
    const round = room.phase === 'question' ? room.match?.round : null;
    // Parada mientras sonaba: al seguir se oye otra vez entero, así que se devuelve lo que ya había pasado de la escucha.
    const heardMs = round && at < round.startedAt ? round.leadMs - (round.startedAt - at) : 0;
    const shift = ctx.now() - at + heardMs;
    unpause(room);
    room.phaseStartedAt += shift;
    if (room.phaseEndsAt !== null) room.phaseEndsAt += shift;
    if (round) {
      round.startedAt += shift;
      round.endsAt += shift;
      for (const { round: mine } of room.players.values()) {
        if (!mine) continue;
        mine.deadline += shift;
        if (mine.frozenAt !== undefined) mine.frozenAt += shift;
      }
      rescheduleQuestionEnd(room);
      if (room.idleEndsAt) room.idleEndsAt += shift;
      if (restarted) {
        round.heldUntil = ctx.now() + hub.timings.restartAnswerMs;
        for (const ms of [0, hub.timings.restartAnswerMs]) hub.later(ms, () => afterRosterChange(room), room); // quizá ya no falta nadie
      } else if (room.duel) hub.later(0, () => afterRosterChange(room), room);
    } else if (remainingMs !== null) room.timer = hub.later(remainingMs, () => endPhase(room), room);
    room.activityAt = ctx.now();
    return true;
  }

  /** Quita la pausa sin mover ninguna hora (y, si la había, la espera tras una actualización). */
  function unpause(room) {
    room.paused = null;
    room.restart = null;
  }

  /**
   * Una partida recién recuperada (restart.js), en pausa: la pregunta abierta deja al menos 10 segundos a quien no la había
   * contestado. Las horas se quedan en las de antes de apagarse; resume() las mueve todas a la vez.
   */
  function restorePhase(room) {
    preloadNext(room);
    if (room.phase !== 'question') return;
    const { round } = room.match;
    const least = room.paused.at + hub.timings.restartAnswerMs;
    round.endsAt = Math.max(round.endsAt, least);
    room.phaseEndsAt = round.endsAt;
    for (const player of pendingPlayers(room)) player.round.deadline = Math.max(player.round.deadline, least);
    room.paused.remainingMs = questionClosesAt(room) - room.paused.at;
    if (room.idleEndsAt) room.idleEndsAt = Math.max(room.idleEndsAt, least);
  }

  function hostPause(room) {
    assertClassGame(room);
    if (!pause(room, 'host')) throw rtError('paused', 'La partida ya está en pausa.');
    hub.broadcastRoom(room);
  }

  function hostResume(room) {
    assertClassGame(room);
    if (!resume(room)) throw rtError('wrong_phase', 'La partida no está en pausa.');
    hub.broadcastRoom(room);
  }

  /** Descarta la pregunta abierta sin puntuarla (queda en el informe como «saltada»). */
  function discardOpenQuestion(room) {
    const { round } = room.match;
    const players = activePlayers(room).filter((player) => player.round?.index === round.index);
    room.match.history.push(...historyOf(round, players, { skipped: true }));
    for (const player of players) player.round = null;
  }

  function skip(room) {
    assertClassGame(room);
    if (room.phase !== 'question') throw rtError('wrong_phase', 'Solo se puede saltar una pregunta mientras está abierta.');
    unpause(room);
    clearPhaseTimer(room);
    discardOpenQuestion(room);
    if (room.match.index >= room.match.total - 1) return hub.results.finish(room, 'completed');
    return beginQuestion(room);
  }

  /** El profesor termina la partida ya: cuenta lo jugado hasta ahora. */
  function end(room, reason = 'ended_by_host') {
    assertClassGame(room);
    unpause(room);
    clearPhaseTimer(room);
    if (room.phase === 'question') discardOpenQuestion(room);
    hub.results.finish(room, reason);
  }

  // ───────── el profesor se va, se cae o vuelve ─────────

  const playedSomething = (room) => Boolean(room.match?.history.some((entry) => !entry.skipped));

  /** El profesor ya no está: si se había jugado algo se guarda el informe y los alumnos ven el final. */
  function hostGone(room) {
    const { host } = room;
    host.graceTimer?.cancel();
    if (hub.seats.get(host.key)?.room === room) hub.seats.delete(host.key);
    if (host.conn) {
      host.conn.data.room = null;
      host.conn.send({ t: 'room_left', code: room.code, reason: 'left' });
      host.conn = null;
    }
    host.connected = false;
    if (isPlaying(room) && playedSomething(room)) {
      end(room, 'host_left');
      room.host = null;
      room.hostKey = null;
      if (!activePlayers(room).length) hub.closeRoom(room, 'host_left'); else hub.broadcastRoom(room);
      return;
    }
    room.host = null;
    hub.closeRoom(room, 'host_left');
  }

  function hostLeft(room) {
    hostGone(room);
  }

  function hostDisconnected(room) {
    pause(room, 'host_disconnected');
    room.host.graceTimer?.cancel();
    room.host.graceTimer = hub.later(Math.max(hub.timings.classHostGraceMs, room.seatsUntil - ctx.now()), () => hostGone(room), room);
    hub.broadcastRoom(room);
  }

  /** El profesor ha vuelto: si la pausa era por su caída, la partida sigue sola. */
  function hostReturned(room) {
    if (room.paused?.reason === 'host_disconnected') resume(room);
  }

  return {
    freshStats, configure, dropSwitchedOff, setReady, start, begin, again, enrollLatePlayer, submitAnswer, usePowerup, afterRosterChange,
    next, hostPause, hostResume, skip, end, hostLeft, hostDisconnected, hostReturned, clearPhaseTimer, setPhase, forgetPlayer,
    pauseAt, pause, resume, unpause, restorePhase, endReveal,
  };
}
