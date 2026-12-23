// Motor de ronda autoritativo: cuenta atrás → pregunta → revelación → clasificación → siguiente → final.
// El servidor mide el tiempo de cada respuesta, corrige y puntúa; el cliente solo pinta.
//
//   lobby ──start──▶ countdown ──▶ question ──▶ reveal ──▶ scoreboard ──▶ question … ──▶ finished
//                                     │  (todos han contestado o se acaba el tiempo)        ▲
//                                     └──────────── última pregunta: reveal ───────────────┘
//
// En el modo clase el profesor puede pausar, saltar una pregunta, terminar y (con ritmo manual)
// decidir cuándo se pasa de la revelación a la clasificación y de ahí a la siguiente pregunta.
import { DIFFICULTIES, DIFFICULTY_AUTO, ECONOMY, ONLINE_MODES, POWERUP_LIMITS, gradeToDifficulty, pointsForAnswer } from '../../../shared/constants.js';
import { errors } from '../../lib/errors.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';
import { applyConfigPatch, assertTeacher, rtError, withoutSwitchedOff } from './config.js';
import { activePlayers, isPlaying } from './views.js';

const DEFAULT_DIFFICULTY = 2;
const PRELOAD_PHASES = ['countdown', 'reveal', 'scoreboard']; // mientras tanto se descargan las imágenes de la siguiente pregunta

export function createEngine(hub) {
  const { ctx } = hub;
  const { control, questions, images } = ctx.services;

  /** Marcadores de un jugador al empezar una partida. */
  const freshStats = () => ({
    score: 0, correctCount: 0, answeredCount: 0, streak: 0, maxStreak: 0, totalMs: 0, lastPoints: 0,
    powerupsUsed: 0, coins: 0, xp: 0, eventRewards: emptyRewards(), round: null, outcome: null,
  });

  const hasAnswered = (player) => player.round?.answer !== undefined;

  // ───────── fases y temporizadores ─────────

  function clearPhaseTimer(room) {
    room.timer?.cancel();
    room.timer = null;
  }

  /**
   * Cambia de fase. `durationMs` null = sin fin automático (ritmo manual o fase final);
   * `graceMs` alarga solo el temporizador interno (margen de red al acabar una pregunta).
   */
  function setPhase(room, phase, durationMs, onEnd, graceMs = 0) {
    clearPhaseTimer(room);
    const now = ctx.now();
    room.phase = phase;
    room.phaseStartedAt = now;
    room.phaseDurationMs = durationMs;
    room.phaseEndsAt = durationMs === null ? null : now + durationMs;
    room.onPhaseEnd = onEnd ?? null;
    room.activityAt = now;
    room.preload = PRELOAD_PHASES.includes(phase) ? images.preload(room.match.questions[room.match.index + 1]) : [];
    if (durationMs !== null && onEnd) room.timer = hub.later(durationMs + graceMs, onEnd, room);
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

  function pickMatchQuestions(room, difficulty, seedUserId) {
    const pick = () => questions.pickQuestions({
      userId: seedUserId, packIds: room.config.packIds, difficulty, count: room.config.questionCount, fill: true, fillOnly: control.difficultyLimit(),
      excludeIds: [...room.usedQuestionIds],
      running: true, // qué paquetes se pueden usar ya se miró al configurar la sala y en dropSwitchedOff
    });
    let picked = pick();
    // En la revancha se evitan las preguntas ya jugadas; si no quedan suficientes, se vuelve a empezar.
    if (picked.length < room.config.questionCount && room.usedQuestionIds.size) {
      room.usedQuestionIds.clear();
      picked = pick();
    }
    if (!picked.length) throw errors.validation('Con esos planetas no hay preguntas para jugar. Elige otros.', { field: 'packIds' });
    return hub.rng.shuffle(picked);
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
    const picked = pickMatchQuestions(room, difficulty, seedUserId);
    for (const q of picked) room.usedQuestionIds.add(q.id);
    for (const player of players) Object.assign(player, freshStats());
    assignTeams(room);
    room.match = {
      startedAt: ctx.now(), difficulty, questions: picked, total: picked.length, index: -1, round: null,
      history: [], rosterSize: players.length, leavers: [], persisted: false,
    };
    room.results = null;
    room.reportId = null;
    room.lingerTimer?.cancel();
    for (const player of players) ctx.services.presence?.setPlaying(player.userId, { mode: room.mode, code: room.code });
    setPhase(room, 'countdown', room.mode === 'quick' ? hub.timings.quickCountdownMs : hub.timings.countdownMs, () => beginQuestion(room));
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
      else Object.assign(player, freshStats(), { ready: false, team: null });
    }
    room.match = null;
    room.results = null;
    room.reportId = null;
    room.teamCount = 0;
    room.lingerTimer?.cancel();
    dropSwitchedOff(room); // lo que se haya apagado mientras jugaban
    setPhase(room, 'lobby', null, null);
    hub.broadcastRoom(room);
  }

  // ───────── pregunta ─────────

  function beginQuestion(room) {
    const { match } = room;
    match.index += 1;
    const q = match.questions[match.index];
    const { question, key } = questions.toPublicQuestion(q, hub.rng);
    const now = ctx.now();
    const durationMs = room.config.seconds * hub.timings.secondMs;
    const round = { index: match.index, q, question, key, startedAt: now, endsAt: now + durationMs, durationMs, reveal: null };
    match.round = round;
    for (const player of activePlayers(room)) player.round = { index: round.index, deadline: round.endsAt };
    setPhase(room, 'question', durationMs, () => endQuestion(room), hub.timings.answerGraceMs);
    hub.broadcastRoom(room);
  }

  /** A quien se acaba de caer (un parpadeo de la red, recargar la página) se le espera un momento. */
  const justDropped = (player) => !player.connected && player.disconnectedAt !== null && ctx.now() - player.disconnectedAt < hub.timings.disconnectHoldMs;

  /** ¿Han contestado ya todos los que pueden hacerlo (los conectados y los recién caídos)? */
  function everyoneAnswered(room) {
    const expected = activePlayers(room).filter((player) => player.connected || justDropped(player));
    return expected.length > 0 && expected.every(hasAnswered);
  }

  /** Tiempo que cuenta para la puntuación: el reloj no corre mientras dura el comodín «Congelar». */
  function effectiveElapsed(round, mine, now) {
    const frozen = mine.frozenAt === undefined ? 0 : Math.min(hub.timings.freezeMs, now - mine.frozenAt);
    return Math.max(0, Math.min(round.durationMs, now - round.startedAt - frozen));
  }

  function acceptAnswer(room, player, answer) {
    const { round } = room.match;
    const mine = player.round;
    const now = ctx.now();
    const ms = effectiveElapsed(round, mine, now);
    const { correct } = questions.checkAnswer(round.q, round.key, answer);
    mine.answer = answer;
    mine.ms = ms;
    mine.correct = correct;
    mine.points = correct
      ? pointsForAnswer({ difficulty: round.q.d, remainingRatio: 1 - ms / round.durationMs, streak: player.streak + 1, doublePoints: Boolean(mine.double) })
      : 0;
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
   * @returns {{ index: number, ms: number }} lo que se confirma al jugador (sin decirle si acertó)
   */
  function submitAnswer(room, player, index, answer) {
    assertOpenQuestion(room, player, index);
    if (!questions.isValidAnswer(room.match.round.key, answer)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
    return { index, ms: acceptAnswer(room, player, answer) };
  }

  /** Reprograma el fin de la pregunta cuando alguien congela su reloj (su límite personal se alarga). */
  function rescheduleQuestionEnd(room) {
    const { round } = room.match;
    const pending = activePlayers(room).filter((player) => !hasAnswered(player) && player.round);
    const latest = Math.max(round.endsAt, ...pending.map((player) => player.round.deadline));
    room.timer?.cancel();
    room.timer = hub.later(latest - ctx.now() + hub.timings.answerGraceMs, () => endQuestion(room), room);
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
    if (id === 'fifty' && round.key.t !== 'multiple') throw errors.validation('El 50/50 no se puede usar en preguntas de verdadero o falso.', { field: 'id' });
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

  function distributionOf(round, players) {
    const counts = round.key.t === 'truefalse' ? { true: 0, false: 0 } : round.key.order.map(() => 0);
    let none = 0;
    for (const player of players) {
      if (!hasAnswered(player)) none += 1;
      else counts[round.key.t === 'truefalse' ? String(player.round.answer) : player.round.answer] += 1;
    }
    return { counts, none };
  }

  /** Aplica el resultado de la pregunta al marcador de un jugador y devuelve su línea de la revelación. */
  function scorePlayer(player, round) {
    const mine = player.round;
    const answered = hasAnswered(player);
    const correct = answered && mine.correct;
    const points = correct ? mine.points : 0;
    player.score += points;
    player.lastPoints = points;
    player.streak = correct ? player.streak + 1 : 0;
    player.maxStreak = Math.max(player.maxStreak, player.streak);
    if (answered) {
      player.answeredCount += 1;
      player.totalMs += mine.ms;
    }
    if (correct) {
      const { mult } = DIFFICULTIES[round.q.d];
      player.correctCount += 1;
      player.coins += Math.round(ECONOMY.coinsPerCorrect * mult);
      player.xp += Math.round(ECONOMY.xpPerCorrect * mult);
    }
    return { playerId: player.id, answer: answered ? mine.answer : null, correct, points, ms: answered ? mine.ms : null, streak: player.streak, double: Boolean(mine.double) };
  }

  /** Estadísticas, repaso, misiones y logros: cada respuesta de un jugador con cuenta pasa por activity. */
  function recordAnswers(room, round, players) {
    try {
      ctx.tx(() => {
        for (const player of players) {
          if (player.userId === null) continue;
          // Quien está desconectado y no contestó no ha «fallado»: simplemente no estaba.
          if (!hasAnswered(player) && !player.connected) continue;
          const result = ctx.services.activity.recordAnswer({
            userId: player.userId, questionId: round.q.id, packId: round.q.packId, difficulty: round.q.d,
            correct: Boolean(player.round.correct), ms: player.round.ms ?? round.durationMs, streak: player.streak, mode: room.mode, online: true,
          });
          player.eventRewards = mergeRewards(player.eventRewards, result.rewards);
        }
      });
    } catch (err) {
      ctx.log.error('online: no se han podido registrar las respuestas:', err);
    }
  }

  function historyEntry(round, players, { skipped }) {
    const answered = players.filter(hasAnswered);
    const { counts, none } = distributionOf(round, players);
    return {
      index: round.index, id: round.q.id, packId: round.q.packId, d: round.q.d, t: round.q.t, q: round.q.q,
      options: round.question.options, correctAnswer: round.key.correct, pictures: images.copyOf(round.q, round.key.order),
      answers: answered.length, correct: answered.filter((player) => player.round.correct).length, noAnswer: none,
      distribution: counts, totalMs: answered.reduce((sum, player) => sum + player.round.ms, 0), skipped,
      // Interno (no sale en el informe): qué contestó cada uno, para poder descontar a un expulsado (forgetPlayer).
      votes: new Map(players.map((player) => [player.id, hasAnswered(player)
        ? { answer: player.round.answer, correct: Boolean(player.round.correct), ms: player.round.ms }
        : null])),
    };
  }

  /**
   * Un jugador expulsado en plena partida desaparece de la clasificación y del informe: se descuentan
   * también sus respuestas del reparto, los aciertos y los «sin responder» de las preguntas ya corregidas,
   * para que el informe del profesor cuadre (respuestas = alumnos que aparecen en él).
   */
  function forgetPlayer(room, playerId) {
    for (const entry of room.match?.history ?? []) {
      if (!entry.votes?.has(playerId)) continue;
      const vote = entry.votes.get(playerId);
      entry.votes.delete(playerId);
      if (vote === null) {
        entry.noAnswer = Math.max(0, entry.noAnswer - 1);
        continue;
      }
      entry.answers = Math.max(0, entry.answers - 1);
      if (vote.correct) entry.correct = Math.max(0, entry.correct - 1);
      entry.totalMs = Math.max(0, entry.totalMs - (vote.ms ?? 0));
      const key = entry.t === 'truefalse' ? String(vote.answer) : vote.answer;
      if (entry.distribution[key] > 0) entry.distribution[key] -= 1;
    }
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
    match.history.push(historyEntry(round, players, { skipped: false }));
    const { correctAnswer, explanation } = questions.reveal(round.q, round.key);
    round.reveal = { correctAnswer, explanation, distribution: distributionOf(round, players), results };
    setPhase(room, 'reveal', manualPace(room) ? null : hub.timings.revealMs, () => afterReveal(room));
    hub.broadcastRoom(room);
  }

  function afterReveal(room) {
    if (room.match.index >= room.match.total - 1) return hub.results.finish(room, 'completed');
    setPhase(room, 'scoreboard', manualPace(room) ? null : hub.timings.scoreboardMs, () => beginQuestion(room));
    return hub.broadcastRoom(room);
  }

  /** Alguien se ha ido o desconectado: quizá ya han contestado todos los que quedan. */
  function afterRosterChange(room) {
    if (room.phase === 'question' && !room.paused && everyoneAnswered(room)) endQuestion(room);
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
    if (room.phase === 'question') return endQuestion(room);
    clearPhaseTimer(room);
    return room.onPhaseEnd?.();
  }

  function pause(room, reason = 'host') {
    if (room.paused || !isPlaying(room)) return false;
    room.paused = { reason, at: ctx.now(), remainingMs: room.timer ? Math.max(0, room.timer.dueAt - ctx.now()) : null };
    room.timer?.cancel();
    room.timer = null;
    return true;
  }

  /** Reanuda: todo lo que tenía hora (fase, pregunta, límites personales) se desplaza lo que duró la pausa. */
  function resume(room) {
    if (!room.paused) return false;
    const { at, remainingMs } = room.paused;
    const shift = ctx.now() - at;
    room.paused = null;
    room.phaseStartedAt += shift;
    if (room.phaseEndsAt !== null) room.phaseEndsAt += shift;
    const round = room.match?.round;
    if (room.phase === 'question' && round) {
      round.startedAt += shift;
      round.endsAt += shift;
      for (const player of activePlayers(room)) if (player.round) player.round.deadline += shift;
    }
    if (remainingMs !== null && room.onPhaseEnd) room.timer = hub.later(remainingMs, room.onPhaseEnd, room);
    room.activityAt = ctx.now();
    return true;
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
    room.match.history.push(historyEntry(round, players, { skipped: true }));
    for (const player of players) player.round = null;
  }

  function skip(room) {
    assertClassGame(room);
    if (room.phase !== 'question') throw rtError('wrong_phase', 'Solo se puede saltar una pregunta mientras está abierta.');
    room.paused = null;
    clearPhaseTimer(room);
    discardOpenQuestion(room);
    if (room.match.index >= room.match.total - 1) return hub.results.finish(room, 'completed');
    return beginQuestion(room);
  }

  /** El profesor termina la partida ya: cuenta lo jugado hasta ahora. */
  function end(room, reason = 'ended_by_host') {
    assertClassGame(room);
    room.paused = null;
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
    room.host.graceTimer = hub.later(hub.timings.classHostGraceMs, () => hostGone(room), room);
    hub.broadcastRoom(room);
  }

  /** El profesor ha vuelto: si la pausa era por su caída, la partida sigue sola. */
  function hostReturned(room) {
    if (room.paused?.reason === 'host_disconnected') resume(room);
  }

  return {
    freshStats, configure, dropSwitchedOff, setReady, start, again, enrollLatePlayer, submitAnswer, usePowerup, afterRosterChange,
    next, hostPause, hostResume, skip, end, hostLeft, hostDisconnected, hostReturned, clearPhaseTimer, setPhase, forgetPlayer,
  };
}
