// Partidas individuales (SPEC §5): crear, servir preguntas, corregir, comodines, terminar/abandonar
// y repartir los premios. Una sola partida activa por usuario, en memoria (con copia en solo_games),
// que caduca por inactividad.
//
// Reparto de responsabilidades:
//   soloEngine.js   reglas puras sobre el estado (tiempo, puntos, vidas, reloj, dificultad)
//   powerups.js     reglas de los comodines
//   solo/ladder.js  Escalera estelar: la escalera y sus tres comodines (docs/ESCALERA.md)
//   solo/views.js   lo que puede ver el cliente (nunca la respuesta antes de contestar)
//   este archivo    validación de lo que pide el jugador, base de datos, eventos y premios
//
// Cada jugada se aplica sobre una COPIA del estado dentro de una transacción; solo si todo va bien
// la copia sustituye a la partida en memoria. Así un fallo a medias no deja la partida y la base de
// datos contando cosas distintas.
import { DIFFICULTIES, DIFFICULTY_AUTO, ECONOMY, GROUPS, LADDER, ladderCoins } from '../../shared/constants.js';
import { publicAssignment } from '../../shared/assignments.js';
import { FORMATS_VERSION, savedFormats } from '../../shared/formats.js';
import { AppError, errors } from '../lib/errors.js';
import { parseJson } from '../db/index.js';
import { gameDay, toIso } from '../lib/dates.js';
import { bossDifficulties, highestAllowed, startingDifficulty } from './adaptive.js';
import { applyPowerup, assertPowerupUsable } from './powerups.js';
import { isEmptyRewards, mergeRewards } from './rewards.js';
import { applyLifeline, canWalk, ladderPlan, settleLadder, sustainedTable } from './solo/ladder.js';
import { CHOSEN_MODE_IDS, MODE_RULES, PHASES, SOLO_MODE_IDS, SOLO_RULES } from './solo/rules.js';
import { createGameStore } from './solo/store.js';
import { answersView, gameView, lastQuestionView, questionView, realIdOf, shareOf } from './solo/views.js';
import { createSoloEngine } from './soloEngine.js';

const LAST_RESULT_KEY = 'solo:last'; // user_kv: resultado de la última partida terminada
const LADDER_SPENT_KEY = 'ladder:spent'; // user_kv: { day, used } comodines gastados en una Escalera que se dejó sin subir ningún peldaño
const PARKED_KEY = 'solo:parked'; // app_kv: { [userId]: estado } partidas de modos nuevos apartadas mientras el servidor está apagado
const MAX_REMEMBERED_PACKS = 60;     // tope del ajuste lastPacks (services/users.js)

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, registry: any, services: any }} ctx
 */
export default function createGamesService(ctx) {
  const { users, packs, access, control, questions, images, sounds, inventory, rewards, activity, events } = ctx.services;
  const engine = createSoloEngine(ctx);
  const store = createGameStore(ctx);
  const sql = {
    // Solo se marca si hoy aún no había prueba: `changes` dice si hemos llegado a tiempo.
    markTrial: ctx.db.prepare(`INSERT INTO daily_state (user_id, day, trial_pack_id) VALUES (?, ?, ?)
      ON CONFLICT (user_id, day) DO UPDATE SET trial_pack_id = excluded.trial_pack_id WHERE daily_state.trial_pack_id IS NULL`),
    addPlayMs: ctx.db.prepare(`INSERT INTO daily_state (user_id, day, play_ms) VALUES (?, ?, ?)
      ON CONFLICT (user_id, day) DO UPDATE SET play_ms = play_ms + excluded.play_ms`),
    // Partidas individuales que ya contaron hoy (tope de completionXp; recordGame las apunta todas).
    soloGamesToday: ctx.db.prepare('SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND day = ? AND online = 0'),
    // Partidas apartadas al apagar (ver parkNewModes).
    kvGet: ctx.db.prepare('SELECT value FROM app_kv WHERE key = ?'),
    kvSet: ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'),
    kvDelete: ctx.db.prepare('DELETE FROM app_kv WHERE key = ?'),
    hasGame: ctx.db.prepare('SELECT 1 FROM solo_games WHERE user_id = ?'),
    hasUser: ctx.db.prepare('SELECT 1 FROM users WHERE id = ?'),
    knownGame: ctx.db.prepare(`SELECT 1 FROM solo_games WHERE user_id = @userId AND game_id = @id
      UNION ALL SELECT 1 FROM game_history WHERE user_id = @userId AND mode = @mode AND json_extract(meta, '$.gameId') = @id LIMIT 1`),
  };
  /** ¿Es de los deberes nuevos (docs/DEBERES.md §8.1)? Lo suyo lo hace services/assignments/play.js, y lo que sale pasa por publicAssignment(). */
  const isAssignment = (state) => state.homework?.kind === 'assignment';
  const assignments = () => ctx.services.assignments.play;
  let sweepTimer = null;
  let open = false; // el servidor ya atiende (serving())
  let parkedLeft = 0; // partidas apartadas que aún no se han podido devolver (su jugador tiene otra en marcha)

  // ───────────────────────── partida activa ─────────────────────────

  /** Partida en curso del usuario o null. Una partida caducada por inactividad se cierra aquí. */
  function active(userId) {
    const state = store.get(userId);
    if (!state) return null;
    const undone = isAssignment(state) && assignments().isVoid(state); // le han puesto «Que los haga otra vez»: esta partida se cierra sin contar
    if (state.expiresAt > ctx.now() && !undone) return engine.isOutdated(state) ? play(state, engine.serveAgain).draft : state;
    expire(state);
    return null;
  }

  /**
   * Partida en curso, o 404 no_game. Si la petición dice de qué partida es (`gameId`) y no es la
   * actual (una petición rezagada de una partida ya abandonada, otra pestaña...), 409 not_current:
   * el `seq` vuelve a empezar en cada partida y, sin esto, se aplicaría a la nueva.
   */
  function requireActive(userId, gameId) {
    const state = active(userId);
    if (!state) throw errors.notFound('No tienes ninguna partida en marcha.', { reason: 'no_game' });
    if (gameId !== undefined && gameId !== state.id) {
      throw errors.conflict('Esa partida ya no es la actual.', { reason: 'not_current', gameId: state.id, seq: state.current?.seq ?? null });
    }
    return state;
  }

  /**
   * Aplica una jugada: ejecuta `work(draft)` sobre una copia del estado dentro de una transacción,
   * guarda la copia (o borra la partida si ha terminado) y la confirma en memoria.
   * @returns {{ draft: object, result: any }}
   */
  function play(state, work) {
    const draft = structuredClone(state);
    const result = ctx.tx(() => {
      const out = work(draft);
      if (draft.phase === PHASES.finished) {
        store.erase(draft.userId);
      } else {
        engine.touch(draft);
        store.persist(draft);
      }
      return out;
    });
    if (draft.phase === PHASES.finished) store.forget(draft.userId);
    else store.remember(draft);
    return { draft, result };
  }

  /**
   * Cierra una partida caducada. Una contrarreloj jugada hasta agotar el reloj se cobra igualmente, y una Escalera estelar
   * con algún peldaño superado se cierra como plantada.
   */
  function expire(state) {
    const playedToTheEnd = Boolean(state.clock) && state.answers.length > 0 && engine.clockExpired(state);
    try {
      play(state, (draft) => {
        const walked = endNow(draft, 'left');
        return finalize(draft, { abandoned: !playedToTheEnd && !walked, expired: true });
      });
    } catch (err) {
      ctx.log.error(`no se ha podido cerrar la partida caducada ${state.id}:`, err);
      store.forget(state.userId);
      try { store.erase(state.userId); } catch { /* se volverá a intentar al arrancar */ }
    }
  }

  /** Barre las partidas caducadas (lo llama un temporizador; también se puede llamar a mano). */
  function sweep() {
    if (parkedLeft) {
      try { unparkNewModes({ settle: true }); } catch (err) { ctx.log.error('no se han podido devolver las partidas apartadas (siguen apartadas):', err); }
    }
    const now = ctx.now();
    let closed = 0;
    for (const state of store.values()) {
      if (state.expiresAt > now) continue;
      expire(state);
      closed += 1;
    }
    return closed;
  }

  // ───────────────────────── respuestas al cliente ─────────────────────────

  /** Estado público + pregunta en curso (sin la respuesta) + lo que se quiera añadir. */
  function payload(state, extra = {}) {
    const now = ctx.now();
    const q = state.current ? engine.questionOf(state, state.current.id) : null;
    const body = {
      game: gameView(state, now, inventory.getPowerups(state.userId), state.ladder ? { coinsLeftToday: ctx.services.wallet.gameCoinsRemaining(state.userId) } : undefined),
      question: q ? questionView(state, q, now, questions) : null,
      finished: state.phase === PHASES.finished,
      ...extra,
      serverTime: toIso(now),
    };
    if (!isAssignment(state)) return body;
    body.game.assignment = assignments().positionOf(state);
    return forStudent(body);
  }
  /** Lo que puede ver quien hace unos deberes nuevos: ni dificultad ni puntos. */
  function forStudent(body) {
    const out = publicAssignment(body);
    for (const part of [out.game, out.summary]) if (part) part.teacherPacks ??= [];
    return out;
  }

  function answerResult(outcome, state, seq) {
    const { entry } = outcome;
    const texts = questions.solvedTexts(outcome.question, entry.order, [entry.answer]); // nombres de dibujos o de sitios del mapa que hasta ahora no se decían
    return {
      seq,
      number: entry.index + 1,
      questionId: entry.id,
      answer: entry.answer,
      correct: entry.correct,
      share: shareOf(entry),
      near: entry.near ?? false,
      timedOut: entry.timedOut,
      retry: false,
      correctAnswer: entry.correctAnswer,
      explanation: outcome.explanation,
      ...questions.reportFields(outcome.question, realIdOf(state, entry.id)),
      ...(isAssignment(state) && assignments().stepsFor(outcome.question, entry.correct)),
      ...(texts && { texts }),
      ...(sounds.has(outcome.question) && { say: outcome.question.say ?? '' }), // lo que se oía
      points: entry.points,
      ms: entry.ms,
      streak: state.streak,
      lifeLost: outcome.lifeLost,
      clockDeltaMs: outcome.clockDeltaMs,
      difficultyChange: outcome.difficultyChange,
      secondChance: entry.secondChance,
    };
  }

  /** Fallo perdonado por el escudo: NO se revela la respuesta correcta ni qué parte estaba bien, la pregunta sigue en juego. */
  const retryResult = (outcome, state, seq) => ({
    seq,
    number: state.index + 1,
    questionId: state.current.id,
    answer: outcome.answer,
    correct: false,
    share: null,
    near: false,
    timedOut: outcome.timedOut,
    retry: true,
    correctAnswer: null,
    explanation: null,
    points: 0,
    ms: null,
    streak: state.streak,
    lifeLost: false,
    clockDeltaMs: null,
    difficultyChange: 0,
    secondChance: true,
  });

  // ───────────────────────── preparación por modo ─────────────────────────

  /**
   * La que pide el jugador (tiene que estar encendida) o, si no dice nada, la que recuerda de otras veces: si el profe
   * la ha apagado se juega la encendida más alta que no la supere, sin olvidar su preferencia.
   */
  function chosenDifficulty(user, input) {
    if (input.difficulty === undefined) return control.effectiveDifficulty(user.settings?.difficulty ?? DIFFICULTY_AUTO);
    control.assertDifficulty(input.difficulty);
    return input.difficulty;
  }

  /** El planeta existe y el profe no lo ha apagado. */
  function requireActivePack(packId) {
    const pack = packs.getOrThrow(packId);
    control.assertPackOn(packId);
    return pack;
  }

  /** Paquete de profe ('custom:12'): lo sirve services/customPacks.js y no es un planeta. */
  const isTeacherPack = (packId) => questions.isProviderPack(packId) && Boolean(ctx.services.customPacks);

  /** Nombre y aspecto de los paquetes de profe que haya en la lista. */
  const teacherPacksOf = (packIds) => packIds.filter(isTeacherPack).map((packId) => {
    const look = ctx.services.customPacks.lookOf(packId);
    return look && { id: look.id, name: look.name, emoji: look.emoji, colors: look.colors, style: look.style };
  }).filter(Boolean);

  function trialSetup(user, input) {
    if (input.mode !== 'classic') throw errors.validation('La prueba del día solo vale para una partida rápida.', { field: 'trial' });
    if (input.packIds.length !== 1) throw errors.validation('La prueba del día es con un solo planeta.', { field: 'packIds' });
    const pack = requireActivePack(input.packIds[0]);
    if (access.canPlay(user.id, pack.id)) throw errors.alreadyOwned('¡Ese planeta ya es tuyo! No necesitas la prueba.', { packId: pack.id });
    const usedMessage = 'Ya has usado la prueba de hoy. ¡Mañana podrás probar otro planeta!';
    if (packs.trialPackToday(user.id) !== null) throw errors.conflict(usedMessage, { reason: 'trial_used' });
    return {
      state: { packIds: [pack.id], difficulty: chosenDifficulty(user, input), trial: true },
      // La prueba se gasta al EMPEZAR: si no, abandonar y volver a crear daría el planeta gratis.
      onCreate: () => {
        if (sql.markTrial.run(user.id, gameDay(ctx.now()), pack.id).changes === 0) throw errors.conflict(usedMessage, { reason: 'trial_used' });
      },
    };
  }

  /** Modos en los que el jugador elige planetas y paquetes de profe: tienen que existir, estar encendidos y ser suyos. */
  function ownPacksSetup(user, input) {
    if (!input.packIds?.length) throw errors.validation('Elige al menos un planeta.', { field: 'packIds' });
    if (input.trial) return trialSetup(user, input);
    for (const packId of input.packIds) {
      if (isTeacherPack(packId)) {
        ctx.services.customPacks.requirePlayable(user.id, packId);
        continue;
      }
      requireActivePack(packId);
      if (!access.canPlay(user.id, packId)) throw errors.locked('Ese planeta todavía no es tuyo.', { packId });
    }
    return { state: { packIds: input.packIds, difficulty: chosenDifficulty(user, input) } };
  }

  /**
   * Escalera estelar (docs/ESCALERA.md §4.3): planetas y dificultad como en una Partida rápida, más el plan de los 15 peldaños.
   * `prepare` comprueba, con la partida ya montada, que hay 15 preguntas que servir; y con solo paquetes de profe baja la tabla
   * de premios a la que esos paquetes pueden sostener.
   */
  function ladderSetup(user, input) {
    const { state } = ownPacksSetup(user, input);
    const allowed = control.difficultyLimit();
    const planFrom = (table = null) => ladderPlan({ difficulty: state.difficulty, grade: user.grade, allowed, table });
    // Automática con su nivel de salida apagado: la tabla baja a la encendida más alta, y el plan sube desde ESA tabla.
    const start = startingDifficulty(state.difficulty, user.grade);
    const table = highestAllowed(start, allowed);
    return {
      state: { ...state, difficultyPlan: planFrom(table < start ? table : null) },
      prepare(game) {
        const servable = engine.servable(game);
        if (servable.length < LADDER.minQuestions) throw ladderFewQuestions(servable.length);
        carrySpentLifelines(game);
        if (!game.packIds.every(questions.isProviderPack)) return null;
        const lower = highestAllowed(sustainedTable(game.ladder.table, servable), allowed);
        if (lower >= game.ladder.table) return null;
        Object.assign(game, { baseDifficulty: lower, level: lower, difficultyPlan: planFrom(lower) });
        game.ladder.table = lower;
        const [these, have] = game.packIds.length === 1 ? ['este paquete', 'tiene'] : ['estos paquetes', 'tienen'];
        return { code: 'ladder_lowered', message: `Con ${these} la escalera ${state.difficulty === DIFFICULTY_AUTO ? 'sale' : 'es'} de nivel ${DIFFICULTIES[lower].name}: no ${have} bastantes preguntas más difíciles.` };
      },
    };
  }

  /**
   * Comodines gastados HOY en una Escalera que se dejó (o caducó) sin subir ningún peldaño: en la siguiente siguen gastados
   * (docs/ESCALERA.md §4.9). Si no, «empezar, gastar la Llamada a Lumi, salir y empezar otra» enseñaba respuestas gratis y sin
   * dejar rastro, una pregunta tras otra. Vuelven los tres en cuanto una Escalera cuenta como jugada, o al día siguiente.
   */
  function spentLifelines(userId) {
    const spent = users.getData(userId, LADDER_SPENT_KEY, null);
    if (!spent || spent.day !== gameDay(ctx.now()) || !Array.isArray(spent.used)) return [];
    return LADDER.lifelines.filter((id) => spent.used.includes(id));
  }
  function carrySpentLifelines(game) {
    const spent = spentLifelines(game.userId);
    if (!spent.length) return;
    game.ladder.used = [...spent];
    game.ladder.carried = [...spent]; // para que la pantalla lo explique al empezar
  }
  /** Al cerrar una Escalera (dentro de la transacción): apunta los comodines que se quedan gastados, o los devuelve. */
  function settleSpentLifelines(state, counted, now) {
    const { userId, ladder } = state;
    if (counted) users.deleteData(userId, LADDER_SPENT_KEY);
    else if (ladder.used.length) users.setData(userId, LADDER_SPENT_KEY, { day: gameDay(now), used: [...ladder.used] });
  }

  /** Entre lo elegido no hay 15 preguntas de cuatro opciones y sin sonido: no se puede empezar la Escalera estelar. */
  function ladderFewQuestions(available) {
    const needed = LADDER.minQuestions;
    const have = available === 0 ? 'no hay ninguna' : `solo hay ${available}`;
    return errors.conflict(`Para la Escalera estelar hacen falta ${needed} preguntas de cuatro respuestas, y aquí ${have}. Añade otro planeta.`, { reason: 'ladder_few_questions', needed, available });
  }

  function adventureSetup(user, input) {
    const { adventure } = ctx.services;
    const packId = input.packId ?? input.packIds?.[0];
    if (!packId) throw errors.validation('Elige un planeta.', { field: 'packId' });
    requireActivePack(packId);
    if (!access.canPlay(user.id, packId)) throw errors.locked('Ese planeta todavía no es tuyo.', { packId });
    if (!adventure.isValidLevel(input.level)) throw errors.validation('Elige un nivel del planeta.', { field: 'level' });
    if (!adventure.isUnlocked(user.id, packId, input.level)) {
      throw errors.locked('Ese nivel todavía está cerrado. ¡Supera antes el anterior!', { packId, level: input.level });
    }
    const config = adventure.levelConfig(input.level);
    const difficulty = chosenDifficulty(user, input);
    return {
      state: {
        packIds: [packId],
        difficulty,
        total: config.questions,
        lives: config.lives,
        adventure: { packId, level: config.level, boss: config.boss },
        difficultyPlan: config.boss ? bossDifficulties(startingDifficulty(difficulty, user.grade), config.questions).map(control.effectiveDifficulty) : null,
      },
    };
  }

  function dailySetup(user) {
    const { dailyChallenge } = ctx.services;
    const day = dailyChallenge.assertCanPlay(user.id);
    const picked = dailyChallenge.questionsFor(day);
    return {
      state: { packIds: [...new Set(picked.map((q) => q.packId))], difficulty: DIFFICULTY_AUTO, plan: picked.map((q) => q.id), dailyDay: day },
      // El reto cuenta como jugado desde que se empieza: nadie puede ver las preguntas y repetir.
      onCreate: (state) => dailyChallenge.markStarted(user.id, day, state.id),
    };
  }

  function reviewSetup(user, input) {
    const { review } = ctx.services;
    const wanted = { packIds: input.packIds ?? null };
    const picked = review.pick(user.id, { ...wanted, formats: input.formats, sounds: input.sounds });
    // Las que hay no se le pueden enseñar a una pestaña antigua. Si las de sonido están apagadas, pick no las da nunca.
    const known = { formats: input.formats, sounds: input.knowsSounds ? input.sounds : true };
    if (!picked.length && !(input.formats >= FORMATS_VERSION && input.knowsSounds) && review.pick(user.id, { ...wanted, ...known, formats: FORMATS_VERSION }).length) throw errors.clientOutdated();
    if (!picked.length) throw errors.conflict('No tienes preguntas para repasar. ¡Muy bien!', { reason: 'nothing_to_review' });
    return { state: { packIds: [...new Set(picked.map((q) => q.packId))], difficulty: DIFFICULTY_AUTO, plan: picked.map((q) => q.id), frozen: assignments().hushed(user.id, picked) } };
  }

  /** Deberes que manda el profe (docs/CLASES.md): las preguntas que faltan en el intento, con su propia copia. */
  function homeworkSetup(user, input) {
    if (!input.homeworkId) throw errors.validation('Elige unos deberes.', { field: 'homeworkId' });
    return ctx.services.homework.gameSetup(user.id, input.homeworkId);
  }

  /** Los deberes nuevos (docs/DEBERES.md): una parada, o el repaso de sus fallos. */
  function assignmentSetup(user, input) {
    if (input.review) {
      if (!input.assignmentId) throw errors.validation('Elige unos deberes.', { field: 'assignmentId' });
      return assignments().reviewSetup(user.id, input.assignmentId);
    }
    if (!input.taskId) throw errors.validation('Elige una parada.', { field: 'taskId' });
    return assignments().gameSetup(user.id, input.taskId);
  }

  const SETUPS = { classic: ownPacksSetup, timeattack: ownPacksSetup, survival: ownPacksSetup, ladder: ladderSetup, adventure: adventureSetup, daily: dailySetup, review: reviewSetup, homework: homeworkSetup, assignment: assignmentSetup };

  /** «Se elige antes de cada partida y se recuerda»: guarda el modo, la dificultad y los planetas. */
  function rememberChoices(user, input, state) {
    if (state.homework) return; // los deberes los elige el profe
    const patch = { lastMode: input.mode };
    if (input.difficulty !== undefined && !state.plan) patch.difficulty = input.difficulty;
    if (MODE_RULES[input.mode].choosePacks && !state.trial) patch.lastPacks = state.packIds.slice(0, MAX_REMEMBERED_PACKS);
    users.updateSettings(user.id, patch);
  }

  /** Por qué no se puede empezar la partida: no hay ninguna pregunta que se pueda servir. */
  function noQuestions(state, input) {
    const none = (message, reason = 'no_questions') => errors.conflict(message, { reason });
    const hasWith = (extra) => !state.plan && engine.hasQuestions({ ...state, ...extra });
    if (state.clock) {
      return none(hasWith({ formats: FORMATS_VERSION, sounds: true })
        ? 'En Contrarreloj no salen preguntas de unir, ordenar, escribir, tocar el mapa, poner el reloj ni pagar, ni las que llevan sonido, y aquí no hay de otras. ¡Prueba con otro modo!'
        : 'Ahora mismo no hay preguntas para esa partida.');
    }
    if (!(input.formats >= FORMATS_VERSION) && hasWith({ formats: FORMATS_VERSION })) return errors.clientOutdated();
    if (!state.sounds && hasWith({ formats: FORMATS_VERSION, sounds: true })) {
      if (!control.isSoundsOn()) return control.soundsOffError();
      if (!input.knowsSounds) return errors.clientOutdated();
      return none('Aquí solo hay preguntas con sonido, y las tienes apagadas. Enciéndelas en Ajustes › «Preguntas con sonido».', 'sounds_muted');
    }
    return none('Ahora mismo no hay preguntas para esa partida.');
  }

  // ───────────────────────── operaciones ─────────────────────────

  /**
   * Crea una partida. `input` llega ya validado en tipos por la ruta:
   *   { mode, packIds?, difficulty?, trial?, packId?, level?, homeworkId?, taskId?, assignmentId?, review?, hold?, formats?, sounds?, knowsSounds? }
   * `formats` es el nivel de formatos nuevos que sabe enseñar (0 = una pestaña muy antigua): los demás no salen, y si las preguntas
   * están fijadas y alguna es de esos (deberes, reto diario), 'client_outdated' (409) sin gastar nada.
   * Con sonido solo salen si el cliente lo pide (`sounds`) y no las han apagado ni el jugador ni el profe; unos deberes que las
   * llevan solo piden que sepa reproducirlas (`knowsSounds`).
   * Lanza 'game_in_progress' (409) si ya hay una, y los errores de cada modo (not_found, locked,
   * conflict, validation; en la Escalera estelar, 'ladder_few_questions' si no hay 15 preguntas de cuatro opciones). Lo que el profe tenga apagado se comprueba aquí: la partida acaba como empezó.
   * Devuelve el estado y la primera pregunta (o ninguna con `hold`).
   * @param {object} user  User interno (req.user)
   */
  function create(user, input) {
    const existing = active(user.id);
    if (existing) {
      throw new AppError('game_in_progress', 'Ya tienes una partida en marcha. ¡Termínala o abandónala antes de empezar otra!', 409, {
        gameId: existing.id, mode: existing.mode, ...homeworkIdOf(existing),
      });
    }
    if (!Object.hasOwn(SETUPS, input.mode)) throw errors.validation('Ese modo de juego no existe.', { field: 'mode' });
    control.assertMode(input.mode); // los deberes no se apagan: los ha mandado el profe
    const setup = SETUPS[input.mode](user, input);
    const difficulties = setup.state.plan ? null : control.difficultyLimit(); // con preguntas ya elegidas no hay nada que limitar
    const state = engine.newState({ userId: user.id, grade: user.grade, mode: input.mode, difficulties, teacherPacks: teacherPacksOf(setup.state.packIds), formats: input.formats, sounds: input.sounds && user.settings.questionSounds !== false && control.isSoundsOn(), ...setup.state });
    if (engine.needsFormats(state, savedFormats(input.formats)) || (!input.knowsSounds && engine.needsSounds(state))) throw errors.clientOutdated();
    const notice = setup.prepare?.(state) ?? null; // lo último que puede impedir la partida: aún no se ha gastado ni guardado nada
    ctx.tx(() => {
      setup.onCreate?.(state);
      if (input.hold ? !engine.hasQuestions(state) : !engine.serve(state)) throw noQuestions(state, input);
      rememberChoices(user, input, state);
      store.persist(state);
    });
    store.remember(state);
    if (notice) return payload(state, { notice });
    return payload(state, input.knowsSounds && engine.shorterBySounds(state) ? { notice: soundsLeftOut(state.total) } : {});
  }

  /** La partida sale más corta porque las demás preguntas de esos paquetes llevan sonido: se dice al empezar. */
  function soundsLeftOut(total) {
    const why = control.isSoundsOn() ? 'y las tienes apagadas en Ajustes' : 'y tu profe las ha apagado';
    return { code: 'sounds_left_out', message: `Esta vez solo hay ${total === 1 ? '1 pregunta' : `${total} preguntas`}. Las demás llevan sonido, ${why}.` };
  }

  /**
   * Partida en curso para reanudar tras recargar: mismo formato que al crear, o null si no hay.
   * @param {number} userId
   * @param {{ formats?: number, sounds?: boolean }} [opts] formats: qué formatos nuevos sabe enseñar quien pregunta; sounds: si sabe reproducir sonidos
   */
  function getCurrent(userId, { formats = FORMATS_VERSION, sounds: canPlay = true, views = Infinity } = {}) {
    const state = active(userId);
    if (!state) return null;
    if (engine.needsFormats(state, savedFormats(formats)) || (!canPlay && engine.needsSounds(state))) throw errors.clientOutdated();
    // Un modo que las pantallas de ese cliente no conocen (la Escalera estelar en una pestaña anterior): que recargue.
    if ((MODE_RULES[state.mode].views ?? 0) > views) throw errors.clientOutdated();
    const feedback = state.phase === PHASES.feedback;
    return payload(state, {
      result: feedback ? state.lastResult : null,
      // La pregunta ya corregida, para repintar la corrección entera al reanudar (null fuera de 'feedback').
      lastQuestion: feedback ? lastQuestionView(state, (id) => engine.questionOf(state, id), questions) : null,
    });
  }

  /** { homeworkId } o { assignmentId, taskId } solo si la partida es de deberes (los demás modos no llevan esas claves). */
  const homeworkIdOf = ({ homework }) => (!homework ? {} : homework.kind === 'assignment' ? { assignmentId: homework.assignmentId, taskId: homework.taskId } : { homeworkId: homework.id });

  /** Datos mínimos de la partida en curso para otros servicios (sin vistas ni inventario). */
  function peek(userId) {
    const state = active(userId);
    return state && {
      id: state.id, mode: state.mode, phase: state.phase, dailyDay: state.dailyDay, adventure: state.adventure, ...homeworkIdOf(state),
      ...(state.ladder && { ladder: { step: state.ladder.step, coins: ladderCoins(state.ladder.table, state.ladder.step) } }),
    };
  }

  /**
   * Sirve la siguiente pregunta (fases 'ready' y 'feedback') y pone en marcha su tiempo. Si ya hay
   * una pregunta en juego la devuelve tal cual (sin reiniciar el reloj): repetir la llamada no hace daño.
   */
  function next(userId, { gameId } = {}) {
    const state = requireActive(userId, gameId);
    if (state.phase === PHASES.question) return payload(state);
    const { draft, result } = play(state, (draft) => (engine.serve(draft) ? null : finalize(draft)));
    return payload(draft, result ?? {});
  }

  /**
   * Corrige la respuesta a la pregunta en curso.
   * @param {number} userId
   * @param {{ seq: number, answer: number|boolean|Array<number|null>|string|null, advance?: boolean, gameId?: string }} input
   *        seq = el de la pregunta servida; answer null = se acabó el tiempo;
   *        advance = servir ya la siguiente pregunta en la misma respuesta; gameId = id de la partida (opcional)
   * En la Escalera estelar contestar es CONFIRMAR: no se puede deshacer, sin respuesta es un 400 (no hay reloj que se
   * agote) y `advance` no cuenta (tras cada acierto se elige entre seguir y plantarse).
   */
  function answer(userId, { seq, answer: given, advance = false, gameId }) {
    const state = requireActive(userId, gameId);
    if (state.phase !== PHASES.question) {
      const answered = state.phase === PHASES.feedback;
      throw errors.conflict(answered ? 'Ya has respondido a esa pregunta.' : 'Todavía no hay ninguna pregunta en juego.', { reason: answered ? 'already_answered' : 'no_question' });
    }
    if (seq !== state.current.seq) throw errors.conflict('Esa pregunta ya no es la actual.', { reason: 'not_current', seq: state.current.seq });

    const { draft, result } = play(state, (draft) => {
      const outcome = engine.answer(draft, given);
      if (outcome.type === 'clock_over') return { result: null, ...finalize(draft) };
      if (outcome.type === 'retry') return { result: retryResult(outcome, draft, seq) };

      const { question: q, entry } = outcome;
      // Escalera estelar: no hay reloj y se puede pensar lo que haga falta. Para que un rato largo no dispare el «tiempo medio»
      // de las estadísticas, cada respuesta entra, como mucho, con el tiempo que tendría esa pregunta en una partida con reloj.
      const statMs = draft.ladder ? Math.min(entry.ms, engine.normalMs(q)) : entry.ms;
      const recorded = (isAssignment(draft) ? (answered) => assignments().record(draft, q, entry, answered) : activity.recordAnswer)({
        userId, questionId: q.id, packId: q.packId, difficulty: q.d, correct: entry.correct, ms: statMs, ...(q.hushed && { difficulty: q.real, shownDifficulty: q.d }),
        streak: entry.correct ? draft.streak : 0, mode: draft.homework ? 'homework' : draft.mode, online: false,
        practice: Boolean(draft.homework) && !draft.homework.rewarded, // repetir deberes: sin misiones ni logros
      });
      if (draft.homework) (isAssignment(draft) ? assignments() : ctx.services.homework).saveAnswer(draft, entry);
      if (recorded.cleared) draft.cleared += 1;
      if (!isEmptyRewards(recorded.rewards)) draft.earned = mergeRewards(draft.earned, recorded.rewards);
      const answered = { ...answerResult(outcome, draft, seq), clearedFromReview: recorded.cleared };
      draft.lastResult = answered;
      if (draft.phase === PHASES.finished) return { result: answered, ...finalize(draft) };
      // En contrarreloj el reloj no para: la siguiente pregunta sale siempre en la misma respuesta.
      if (((advance && !draft.ladder) || draft.clock) && !engine.serve(draft)) return { result: answered, ...finalize(draft) };
      return { result: answered };
    });
    return payload(draft, result);
  }

  /**
   * Usa un comodín en la pregunta en curso (se descuenta del inventario en la misma transacción).
   * @param {number} userId
   * @param {{ powerup: string, seq?: number, gameId?: string }} input
   */
  function usePowerup(userId, { powerup, seq, gameId }) {
    const state = requireActive(userId, gameId);
    assertPowerupUsable(state, powerup, engine);
    if (seq !== undefined && seq !== state.current.seq) throw errors.conflict('Esa pregunta ya no es la actual.', { reason: 'not_current', seq: state.current.seq });
    const { draft, result: effect } = play(state, (draft) => {
      inventory.consumePowerup(userId, powerup, 1);
      const replacement = powerup === 'skip' && draft.plan
        ? ctx.services.review.pick(userId, { count: 1, excludeIds: [...draft.plan, ...draft.usedIds], formats: savedFormats(draft.formats), sounds: Boolean(draft.sounds) })[0] ?? null
        : null;
      if (replacement) { addLooks(draft, [replacement]); hush(draft, [replacement]); }
      return applyPowerup(draft, powerup, { questions, engine, replacement });
    });
    return payload(draft, { powerup, effect });
  }

  /**
   * Escalera estelar: gasta uno de sus tres comodines en la pregunta en curso (docs/ESCALERA.md §4.5). Son gratis y uno de
   * cada por partida; se pueden juntar varios en la misma pregunta. Qué quita o qué enseña cada uno lo decide el servidor.
   * @param {number} userId
   * @param {{ lifeline: 'half'|'crowd'|'lumi', seq: number, gameId?: string }} input
   */
  function useLifeline(userId, { lifeline, seq, gameId }) {
    const state = requireActive(userId, gameId);
    if (!state.ladder) throw errors.conflict('Ese comodín solo vale en la Escalera estelar.', { reason: 'not_allowed' });
    if (state.phase !== PHASES.question) throw errors.conflict('Ahora no hay ninguna pregunta en la que usar el comodín.', { reason: 'no_question' });
    if (seq !== state.current.seq) throw errors.conflict('Esa pregunta ya no es la actual.', { reason: 'not_current', seq: state.current.seq });
    if (state.ladder.used.includes(lifeline)) throw errors.conflict('Ese comodín ya lo has gastado en esta partida.', { reason: 'lifeline_used' });
    const q = engine.questionOf(state, state.current.id);
    if (!q) throw errors.conflict('Esa pregunta ya no está disponible.');
    const { draft, result: effect } = play(state, (draft) => applyLifeline(draft, lifeline, q));
    return payload(draft, { lifeline, effect: structuredClone(effect) });
  }

  /** Las que entran en un Repaso empezado y vienen de los deberes nuevos tampoco dicen su dificultad. */
  function hush(draft, incoming) { draft.frozen = { ...draft.frozen, ...assignments().hushed(draft.userId, incoming) }; }

  /** Nombre y aspecto de los paquetes de profe de unas preguntas que entran con la partida empezada. */
  function addLooks(draft, incoming) {
    const known = new Set([...draft.packIds, ...(draft.teacherPacks ?? []).map((look) => look.id)]);
    const missing = [...new Set(incoming.map((q) => q.packId))].filter((packId) => !known.has(packId));
    draft.teacherPacks = [...(draft.teacherPacks ?? []), ...teacherPacksOf(missing)];
  }

  /**
   * «Ahora no puedo oír» (docs/SONIDO.md §3): cambia gratis la pregunta en curso por otra sin sonido y ya no salen más en esa
   * partida. Una vez por partida y antes de que se acabe el tiempo: no sirve para esquivar preguntas. En los deberes, solo quita
   * las que se han quedado sin su sonido.
   * @param {number} userId  @param {{ seq: number, gameId?: string }} input
   */
  function skipSound(userId, { seq, gameId }) {
    const state = requireActive(userId, gameId);
    if (state.phase !== PHASES.question) throw errors.conflict('Todavía no hay ninguna pregunta en juego.', { reason: 'no_question' });
    if (seq !== state.current.seq) throw errors.conflict('Esa pregunta ya no es la actual.', { reason: 'not_current', seq: state.current.seq });
    const old = engine.questionOf(state, state.current.id);
    if (state.homework && !sounds.isGone(old)) throw errors.conflict('Las preguntas de los deberes no se pueden cambiar. Puedes salir y seguir luego, cuando puedas oír.', { reason: 'not_allowed' });
    if (!sounds.has(old)) throw errors.conflict('Esta pregunta no lleva sonido.', { reason: 'no_sound' });
    if (state.cannotHear) throw errors.conflict('Ya has cambiado una pregunta con sonido en esta partida.', { reason: 'already_used' });
    if (state.current.shield === 'used') throw errors.conflict('Ya has contestado una vez a esta pregunta: no se puede cambiar.', { reason: 'not_allowed' });
    if (engine.questionExpired(state)) throw errors.conflict('¡Se acabó el tiempo! Ya no se puede cambiar la pregunta.', { reason: 'time_over' });
    const { draft, result } = play(state, (draft) => {
      if (draft.homework) return engine.serve(draft) ? null : finalize(draft); // se quita, y no cuenta
      const count = engine.plannedSounds(draft).length;
      const replacements = count ? ctx.services.review.pick(userId, { count, excludeIds: [...draft.plan, ...draft.usedIds], formats: savedFormats(draft.formats) }) : [];
      addLooks(draft, replacements);
      hush(draft, replacements);
      const refund = engine.withoutSounds(draft, replacements);
      if (refund) inventory.addPowerup(userId, refund, 1);
      return draft.phase === PHASES.finished ? finalize(draft) : null;
    });
    return payload(draft, { soundSkipped: true, ...result });
  }

  /**
   * Un paquete de profe va a cambiar o a borrarse: las partidas en marcha que lo usan se quedan con una copia de las
   * preguntas que tenía, para terminar igual que empezaron. Los deberes ya llevan la suya.
   * @param {string} packId 'custom:12'  @param {() => object[]} questionsOf preguntas internas que tiene ahora mismo
   */
  function keepPackQuestions(packId, questionsOf) {
    const mine = (id) => id.startsWith(`${packId}:`);
    let copy = null;
    for (const state of store.values()) {
      if (state.homework) continue;
      if (state.pools?.[packId]) {
        store.persist(state); // su copia pudo quedarse solo en memoria: el cambio para el que se hizo se deshizo al final
        continue;
      }
      if (!state.packIds.includes(packId) && !state.plan?.some(mine) && !state.usedIds.some(mine)) continue;
      copy ??= questionsOf();
      // Un objeto nuevo en vez de retocar el que hay: si la transacción se deshace, la partida sigue igual de bien.
      const kept = { ...state, pools: { ...state.pools, [packId]: state.plan ? copy.filter((q) => state.plan.includes(q.id) || state.usedIds.includes(q.id)) : copy } };
      store.persist(kept);
      store.remember(kept);
    }
  }

  /**
   * El profe va a cambiar o a apagar una pregunta del juego (docs/AVISOS.md §5): las partidas en marcha que ya la han sacado, o que la tienen decidida, se quedan con
   * una copia de la de ahora. Las que se saquen al azar más adelante son ya las nuevas. Llamar DENTRO de la transacción del cambio y antes de aplicarlo.
   * @param {object} q pregunta interna, tal como está ahora
   */
  function keepQuestion(q) {
    for (const state of store.values()) {
      if (!state.plan?.includes(q.id) && !state.usedIds.includes(q.id) && !state.answers.some((entry) => entry.id === q.id)) continue;
      // Como en keepPackQuestions: un objeto nuevo, y si ya tenía su copia se vuelve a guardar por si el cambio de entonces se deshizo.
      const kept = state.frozen?.[q.id] ? state : { ...state, frozen: { ...state.frozen, [q.id]: q } };
      store.persist(kept);
      store.remember(kept);
    }
  }

  /**
   * Termina la partida ahora mismo. En la Escalera estelar, con algún peldaño superado, eso es plantarse (`outcome`:
   * 'walked' si lo ha pedido, 'left' si ha salido o ha caducado): cobra el último peldaño superado.
   * @returns {boolean} si ha sido plantarse
   */
  function endNow(draft, outcome) {
    const pending = draft.ladder ? draft.current?.id ?? null : null;
    const walked = engine.walkAway(draft, outcome);
    if (!walked) engine.end(draft);
    if (pending) markSeen(draft, pending); // la pregunta que tenía a la vista no vuelve en la partida siguiente
    return walked;
  }

  /** Apunta como vista una pregunta que se ha enseñado y no se ha contestado (las contestadas las apunta activity.recordAnswer). */
  function markSeen(state, questionId) {
    const q = engine.questionOf(state, questionId);
    if (!q) return;
    // Como en activity.recordAnswer: de un paquete de profe que ya no existe (o de una pregunta que ya ha quitado) no queda rastro.
    const kept = questions.isProviderPack(q.packId) ? Boolean(ctx.services.customPacks?.isTracked(q.packId) && questions.getQuestion(questionId)) : true;
    if (kept) questions.markSeen(state.userId, [questionId]);
  }

  /**
   * Termina antes de tiempo cobrando lo ganado (contrarreloj y supervivencia). En la Escalera estelar es «Me planto»: hace
   * falta haber superado algún peldaño.
   */
  function finish(userId, { gameId } = {}) {
    const state = requireActive(userId, gameId);
    if (!MODE_RULES[state.mode].earlyFinish) {
      throw errors.conflict('Esta partida hay que jugarla hasta el final. Si quieres dejarla, tendrás que abandonarla.', { reason: 'cannot_finish' });
    }
    if (state.ladder && !canWalk(state)) throw errors.conflict('Todavía no has subido ningún peldaño.', { reason: 'cannot_finish' });
    const { draft, result } = play(state, (draft) => {
      endNow(draft, 'walked');
      return finalize(draft);
    });
    return payload(draft, result);
  }

  /**
   * Abandona la partida: sin premios, salvo los aciertos de unos deberes a medias (los fallos ya quedaron guardados al contestar).
   * En la Escalera estelar, con algún peldaño superado, salir es plantarse (`abandoned: false`): nunca deja peor ni mejor.
   * `views`: versión de las pantallas de quien lo pide (las llamadas internas no la dan y pasan siempre).
   */
  function abandon(userId, { gameId, views = Infinity } = {}) {
    const state = requireActive(userId, gameId);
    // Una pestaña anterior no conoce el modo y su aviso dice «se pierde lo que llevabas»; aquí salir es plantarse y cobrar.
    // No toca nada: que recargue (como al pedir la partida en curso).
    if ((MODE_RULES[state.mode].views ?? 0) > views) throw errors.clientOutdated();
    const { draft, result } = play(state, (draft) => {
      const abandoned = !endNow(draft, 'left');
      return { abandoned, ...finalize(draft, { abandoned }) };
    });
    return payload(draft, result);
  }

  // ───────────────────────── fin de partida ─────────────────────────

  /** Monedas y XP por lo contestado (sin los extras de cada modo). Llamar ANTES de recordGame. */
  function baseEarnings(state, stats) {
    let coins = 0;
    let xp = 0;
    for (const entry of state.answers) {
      if (!entry.correct) continue;
      const { mult } = DIFFICULTIES[entry.d];
      coins += Math.round(ECONOMY.coinsPerCorrect * mult);
      xp += Math.round(ECONOMY.xpPerCorrect * mult);
    }
    if (state.mode === 'review') coins = stats.correct * SOLO_RULES.reviewCoinsPerCorrect;
    if (state.mode === 'daily') coins = 0; // el reto paga una cantidad fija al completarlo
    if (state.ladder) coins = 0;           // la Escalera estelar paga el premio de su peldaño (earnings.ladderCoins)
    return {
      answerCoins: coins,
      perfectCoins: stats.perfect && MODE_RULES[state.mode].perfectBonus ? ECONOMY.coinsPerfectGame : 0,
      answerXp: xp,
      completionXp: stats.answered >= SOLO_RULES.minAnswersForCompletionXp && soloGamesToday(state.userId) < SOLO_RULES.completionXpGamesPerDay
        ? ECONOMY.xpGameCompleted
        : 0,
    };
  }

  const soloGamesToday = (userId) => sql.soloGamesToday.get(userId, gameDay(ctx.now())).n;

  // Cierre propio de cada modo: guarda lo suyo, da sus premios y emite su evento.
  // Devuelve { rewards, summary } (summary = trozo que se mezcla en el resumen).
  const ENDINGS = {
    adventure(state, stats, earnings) {
      const { adventure } = ctx.services;
      const { packId, level, boss } = state.adventure;
      const stars = adventure.starsFor({ boss, correct: stats.correct, wrong: stats.wrong, total: state.total, lives: state.lives, completed: stats.completed });
      const saved = adventure.saveResult({ userId: state.userId, packId, level, stars, score: stats.score, correct: stats.correct });
      const bossFirstWin = boss && saved.firstClear;
      earnings.starCoins = saved.newStars * ECONOMY.coinsPerStar;
      earnings.bossCoins = bossFirstWin ? ECONOMY.coinsBossFirstWin : 0;
      earnings.bossGems = bossFirstWin ? ECONOMY.gemsBossFirstWin : 0;
      // Estrellas y jefe se pagan una sola vez en la vida: no entran en el tope diario de partidas.
      const granted = rewards.grant(state.userId, { coins: earnings.starCoins + earnings.bossCoins, gems: earnings.bossGems }, { reason: 'adventure' });
      const fromEvent = events.emit('adventure_level', state.userId, { packId, level, stars, newStars: saved.newStars, boss, passed: saved.passed, firstClear: saved.firstClear });
      const nextLevel = saved.passed && !boss ? level + 1 : null;
      return {
        rewards: mergeRewards(granted, fromEvent),
        summary: { stars, adventure: { packId, level, boss, ...saved, nextLevel, nextLevelUnlocked: nextLevel !== null && saved.firstClear } },
      };
    },
    daily(state, stats, earnings) {
      if (!stats.completed) return null;
      earnings.dailyCoins = ECONOMY.dailyChallengeCoins;
      const granted = rewards.grant(state.userId, { coins: earnings.dailyCoins }, { reason: 'daily_challenge' });
      const place = ctx.services.dailyChallenge.recordScore({
        userId: state.userId, day: state.dailyDay, score: stats.score, correct: stats.correct, total: stats.answered, durationMs: stats.answerMs,
      });
      const fromEvent = events.emit('daily_done', state.userId, { correct: stats.correct, total: stats.answered, score: stats.score });
      return { rewards: mergeRewards(granted, fromEvent), summary: { daily: { day: state.dailyDay, ...place } } };
    },
    survival: (state, stats) => ({ rewards: events.emit('survival_end', state.userId, { correct: stats.correct }), summary: {} }),
    ladder({ userId, ladder }) {
      const { step, finalStep, outcome, cleanStep, used } = ladder;
      return { rewards: events.emit('ladder_end', userId, { step, finalStep, outcome, top: outcome === 'top', cleanStep, lifelines: used.length }), summary: {} };
    },
    timeattack: (state, stats) => ({ rewards: events.emit('timeattack_end', state.userId, { correct: stats.correct }), summary: {} }),
    review(state, stats) {
      const fromEvent = events.emit('review_done', state.userId, { correct: stats.correct, cleared: state.cleared });
      return { rewards: fromEvent, summary: { review: { cleared: state.cleared, remaining: ctx.services.review.count(state.userId) } } };
    },
  };

  /** Deberes perfectos: se mira el intento entero, no solo el último tramo. */
  const perfectHomework = ({ finished, correct, total }) => finished && correct === total && total >= SOLO_RULES.perfectMinAnswers;

  /**
   * Cierra un tramo de deberes, terminado o dejado a medias. Primer intento: los aciertos de ESTE tramo se cobran aquí
   * siempre (cada respuesta es de un solo tramo: ni se pierden ni se pagan dos veces); la bonificación, los puntos
   * semanales y el historial, solo al terminar y con los datos del intento entero. Repetir no da nada.
   */
  function settleHomework(state, stats, earnings) {
    const { homework } = ctx.services;
    const { userId, mode, homework: attempt } = state;
    const summary = homework.closeSegment(state, stats);
    earnings.homeworkCoins = 0;
    if (!attempt.rewarded) return { rewards: mergeRewards(), summary };
    const { answerCoins, answerXp } = baseEarnings(state, stats);
    Object.assign(earnings, { answerCoins, answerXp });
    let total = rewards.grant(userId, { coins: answerCoins, xp: answerXp }, { reason: `game:${mode}`, gameCoins: true });
    if (!summary.finished) return { rewards: total, summary };
    if (homework.takeBonus(userId)) {
      earnings.homeworkCoins = GROUPS.homeworkCoins;
      const bonus = rewards.grant(userId, { coins: earnings.homeworkCoins }, { reason: `game:${mode}`, gameCoins: true });
      summary.bonusCoins = bonus.coins;
      total = mergeRewards(total, bonus);
    }
    const score = attempt.scoreBefore + stats.score;
    const game = activity.recordGame({
      userId, mode, online: false, packIds: state.packIds, difficulty: state.difficulty, correct: summary.correct, total: summary.total, score,
      maxStreak: stats.maxStreak, perfect: perfectHomework(summary),
      weeklyPoints: Math.min(score, SOLO_RULES.maxWeeklyPointsPerGame), coins: total.coins, xp: total.xp, durationMs: stats.durationMs,
      meta: { gameId: state.id, homeworkId: attempt.id },
    });
    return { rewards: mergeRewards(total, game.rewards, ctx.services.emotes?.earned(userId, 'deberes')), summary };
  }

  /** Respuestas para guardarlas: con la referencia de cada imagen en vez de su dirección, que puede cambiar o desaparecer. */
  const savedAnswers = (state, answers) => answers.map((answer) => {
    const q = engine.questionOf(state, answer.id);
    return sounds.stored(images.stored(answer, q, state.answers[answer.number - 1].order), q);
  });

  /**
   * Cierra la partida (DENTRO de la transacción de la jugada): premios, progreso, eventos, historial
   * y resumen. Una partida abandonada o sin ninguna respuesta no da premios ni cuenta como jugada.
   * @returns {{ summary: object, rewards: object, wallet: object }}
   */
  function finalize(state, { abandoned = false, expired = false } = {}) {
    const { userId, mode, ladder } = state;
    const now = ctx.now();
    // Escalera estelar sin cerrar y sin abandonar: no quedaba pregunta que servir. Termina como plantada.
    if (ladder && !ladder.outcome && !abandoned) settleLadder(state, 'walked');
    const stats = engine.stats(state);
    const counted = !abandoned && stats.answered > 0;
    // Lo que los oyentes ya dieron durante la partida (logros, misiones) existe aunque se abandone.
    let total = mergeRewards(state.earned);
    const earnings = { answerCoins: 0, perfectCoins: 0, starCoins: 0, bossCoins: 0, bossGems: 0, dailyCoins: 0, answerXp: 0, completionXp: 0, ...(ladder && { ladderCoins: 0 }) };
    const parts = { stars: null, adventure: null, daily: null, review: null, homework: null, records: null };
    // Peldaño con el que cobra (0 si no cobra nada) y premio de la tabla para ese peldaño.
    const ladderEnd = ladder && { finalStep: ladder.finalStep ?? 0, coins: ladderCoins(ladder.table, ladder.finalStep ?? 0) };

    let ended = null; // cómo ha quedado la parada, en los deberes nuevos
    if (isAssignment(state)) {
      ended = assignments().settle(state, stats, earnings);
      total = mergeRewards(total, ended.rewards);
      parts.assignment = ended.finish;
    } else if (state.homework) {
      const settled = settleHomework(state, stats, earnings);
      total = mergeRewards(total, settled.rewards);
      parts.homework = settled.summary;
    } else if (counted) {
      Object.assign(earnings, baseEarnings(state, stats), ladderEnd && { ladderCoins: ladderEnd.coins });
      const gameCoins = earnings.answerCoins + earnings.perfectCoins + (earnings.ladderCoins ?? 0);
      total = mergeRewards(total, rewards.grant(userId, { coins: gameCoins, xp: earnings.answerXp + earnings.completionXp }, { reason: `game:${mode}`, gameCoins: true }));
      const ending = ENDINGS[mode]?.(state, stats, earnings);
      if (ending) {
        total = mergeRewards(total, ending.rewards);
        Object.assign(parts, ending.summary);
      }
      const previous = { bestScore: activity.getCounter(userId, `best_score:${mode}`), bestCorrect: activity.getCounter(userId, `best_correct:${mode}`) };
      const game = activity.recordGame({
        userId, mode, online: false, packIds: state.packIds, difficulty: state.difficulty,
        correct: stats.correct, total: stats.answered, score: stats.score, maxStreak: stats.maxStreak, perfect: stats.perfect,
        weeklyPoints: Math.min(stats.score, SOLO_RULES.maxWeeklyPointsPerGame),
        coins: total.coins, xp: total.xp, durationMs: stats.durationMs, expired,
        meta: {
          gameId: state.id, trial: state.trial, adventure: state.adventure, stars: parts.stars, dailyDay: state.dailyDay, lives: state.lives,
          ...(ladder && { ladder: { table: ladder.table, step: ladder.step, finalStep: ladderEnd.finalStep, outcome: ladder.outcome, lifelines: [...ladder.used] } }),
        },
      });
      total = mergeRewards(total, game.rewards);
      parts.records = {
        bestScore: Math.max(previous.bestScore, stats.score),
        bestCorrect: Math.max(previous.bestCorrect, stats.correct),
        newBestScore: stats.score > previous.bestScore,
        newBestCorrect: stats.correct > previous.bestCorrect,
      };
    }
    if (stats.durationMs > 0) sql.addPlayMs.run(userId, gameDay(now), stats.durationMs);
    if (ladder) {
      settleSpentLifelines(state, counted, now);
      // step = peldaño más alto superado · finalStep = con el que cobra · coins = premio de la tabla (lo cobrado de verdad va en rewards)
      parts.ladder = {
        table: ladder.table, step: ladder.step, finalStep: ladderEnd.finalStep, outcome: ladder.outcome, top: ladder.outcome === 'top',
        coins: ladderEnd.coins, lifelinesUsed: [...ladder.used], expired,
      };
    }

    const summary = {
      gameId: state.id,
      mode,
      packIds: state.packIds,
      teacherPacks: state.teacherPacks ?? [],
      difficulty: state.difficulty,
      finalDifficulty: state.level,
      trial: state.trial,
      abandoned,
      counted,
      answered: stats.answered,
      total: state.total,
      correct: stats.correct,
      wrong: stats.wrong,
      accuracy: stats.accuracy,
      score: stats.score,
      maxStreak: stats.maxStreak,
      avgMs: stats.avgMs,
      durationMs: stats.durationMs,
      perfect: ended ? ended.perfect : parts.homework ? perfectHomework(parts.homework) : counted && stats.perfect,
      lives: state.lives,
      maxLives: state.maxLives,
      outOfQuestions: Boolean(state.outOfQuestions),
      maxTime: engine.maxTimeReached(state),
      powerupsUsed: [...state.powerupsUsed],
      ...parts,
      earnings,
      answers: answersView(state, (id) => engine.questionOf(state, id), questions),
      finishedAt: toIso(now),
    };
    if (isAssignment(state)) {
      summary.answers = summary.answers.map((answer) => ({ ...answer, ...assignments().stepsFor(engine.questionOf(state, answer.id), answer.correct) }));
      if (counted) {
        const shown = forStudent({ summary, rewards: total });
        users.setData(userId, LAST_RESULT_KEY, { ...shown, summary: { ...shown.summary, answers: savedAnswers(state, shown.summary.answers) } });
      }
    } else if (counted) users.setData(userId, LAST_RESULT_KEY, { summary: { ...summary, answers: savedAnswers(state, summary.answers) }, rewards: total });
    return { summary, rewards: total, wallet: users.getWallet(userId) };
  }

  // ───────────────────────── consultas ─────────────────────────

  /** Resultado de la última partida terminada ({ summary, rewards }) o null. */
  function lastResult(userId) {
    const last = users.getData(userId, LAST_RESULT_KEY, null);
    return last && { ...last, summary: { ...last.summary, answers: (last.summary.answers ?? []).map((answer) => sounds.present(images.present(answer))) } };
  }

  /** Récords personales por modo (salen de los contadores que mantiene activity.recordGame). */
  function records(userId) {
    const counters = activity.getCounters(userId);
    const modes = Object.fromEntries(CHOSEN_MODE_IDS.map((mode) => [mode, {
      games: counters[`games:${mode}`] ?? 0,
      bestScore: counters[`best_score:${mode}`] ?? 0,
      bestCorrect: counters[`best_correct:${mode}`] ?? 0,
    }]));
    return {
      modes,
      games: Object.values(modes).reduce((sum, m) => sum + m.games, 0),
      perfectGames: counters[activity.COUNTERS.perfectGames] ?? 0,
      bestStreak: counters[activity.COUNTERS.bestStreak] ?? 0,
      answers: counters[activity.COUNTERS.answers] ?? 0,
      correct: counters[activity.COUNTERS.correct] ?? 0,
    };
  }

  /** Todo lo que necesita la pantalla «elegir modo» en una llamada. */
  function overview(user) {
    const current = peek(user.id);
    const usedPackId = packs.trialPackToday(user.id);
    return {
      // En una Escalera estelar va además por dónde sube: dejarla es plantarse, y la pantalla dice con qué peldaño y qué premio.
      current: current && { id: current.id, mode: current.mode, phase: current.phase, ...(current.ladder && { ladder: current.ladder }) },
      daily: ctx.services.dailyChallenge.status(user.id),
      review: { pending: ctx.services.review.pending(user.id).length, off: !control.isModeOn('review') },
      trial: { available: usedPackId === null, usedPackId },
      records: records(user.id),
      powerups: inventory.getPowerups(user.id),
      preferences: { difficulty: user.settings.difficulty, lastMode: user.settings.lastMode, lastPacks: user.settings.lastPacks },
      coinsLeftToday: ctx.services.wallet.gameCoinsRemaining(user.id),
    };
  }

  // ───────────────────────── ciclo de vida ─────────────────────────

  /** Un modo que una versión anterior del juego no conoce: los que piden versión de pantallas (hoy, la Escalera estelar). */
  const isNewMode = (state) => Boolean(MODE_RULES[state.mode]?.views);

  /**
   * Al apagarse el servidor, las partidas a medias de los modos nuevos se APARTAN: salen de solo_games y esperan en app_kv
   * hasta el siguiente arranque, que las devuelve (unparkNewModes). Es para la vuelta atrás (docs/DEPLOY.md §9.2): la versión
   * anterior carga todo lo que hay en solo_games y, con una Escalera estelar, que no conoce, daba error al pedirla, no dejaba
   * empezar otra partida y la borraba sin premio al dejarla o al caducar. Apartada, ni la ve ni la toca: el niño puede jugar a
   * lo demás y, al actualizar de nuevo, su Escalera sigue donde estaba (o se cierra como plantada, cobrando, si ya ha caducado).
   * En un reinicio normal no se nota: se aparta al apagar y vuelve al arrancar. Si el servidor se cae sin apagarse, las
   * partidas se quedan en solo_games, como siempre. Y solo aparta el que ha llegado a atender: uno lanzado por error con el
   * puerto ya ocupado se cierra sin haber servido a nadie, y esas partidas las está llevando el otro.
   */
  function parkNewModes() {
    const games = open ? store.values().filter(isNewMode) : [];
    if (!games.length) return 0;
    ctx.tx(() => {
      const parked = parseJson(sql.kvGet.get(PARKED_KEY)?.value, null) ?? {};
      for (const state of games) {
        const old = parked[state.userId];
        if (old && old.id !== state.id && !isStale(old)) settleParked(old);      // aún esperaba otra suya: se cierra (y cobra) para no perderla
        parked[state.userId] = state;
        store.erase(state.userId);
      }
      sql.kvSet.run(PARKED_KEY, JSON.stringify(parked), ctx.now());
    });
    for (const state of games) store.forget(state.userId);
    return games.length;
  }

  /**
   * Una apartada que ya no vale: esa misma partida está en marcha o ya se cobró. Solo pasa si dos servidores han estado
   * encendidos a la vez sobre los mismos datos (el nuevo la cargó y el viejo la apartó al apagarse): devolverla la cobraría dos veces.
   */
  const isStale = ({ userId, id, mode, homework }) => Boolean(sql.knownGame.get({ userId, id, mode: homework ? 'homework' : mode }));

  /**
   * Devuelve a solo_games las partidas apartadas. Si su jugador tiene otra partida en marcha (la empezó con la versión
   * anterior), la apartada espera; y si para entonces ha caducado, con `settle` se cierra aquí como cualquier caducada (una
   * Escalera con algún peldaño, plantada y cobrando). Las de cuentas que ya no existen se descartan.
   * @returns {object[]} las devueltas (ya guardadas en solo_games; falta recordarlas en memoria)
   */
  function unparkNewModes({ settle = false } = {}) {
    const raw = sql.kvGet.get(PARKED_KEY)?.value;
    if (!raw) { parkedLeft = 0; return []; }
    const back = [];
    ctx.tx(() => {
      const now = ctx.now();
      const waiting = {};
      for (const state of Object.values(parseJson(raw, null) ?? {})) {
        if (!state || typeof state.id !== 'string' || !sql.hasUser.get(state.userId) || isStale(state)) continue;
        if (!MODE_RULES[state.mode]) waiting[state.userId] = state;      // de un modo que esta versión aún no trae: que siga esperando
        else if (!sql.hasGame.get(state.userId)) {
          store.persist(state);
          back.push(state);
        } else if (settle && state.expiresAt <= now) {
          settleParked(state);
        } else waiting[state.userId] = state;
      }
      parkedLeft = Object.keys(waiting).length;
      if (parkedLeft) sql.kvSet.run(PARKED_KEY, JSON.stringify(waiting), now);
      else sql.kvDelete.run(PARKED_KEY);
    });
    if (settle) for (const state of back) store.remember(state);
    return back;
  }

  /** Cierra una apartada que ha caducado esperando. Si no se puede, se descarta (como en expire): no estorba a las demás. */
  function settleParked(state) {
    try {
      ctx.tx(() => {
        const draft = structuredClone(state);
        const walked = endNow(draft, 'left');
        finalize(draft, { abandoned: !walked, expired: true });
      });
    } catch (err) {
      ctx.log.error(`no se ha podido cerrar la partida apartada ${state.id}:`, err);
    }
  }

  function init() {
    try {
      const back = unparkNewModes(); // antes de cargar: store.load() las recoge con las demás
      if (back.length) ctx.log.info(`partidas apartadas al apagar que vuelven: ${back.length}`);
    } catch (err) {
      ctx.log.error('no se han podido devolver las partidas apartadas al apagar (siguen apartadas):', err);
    }
    const restored = store.load();
    if (restored) ctx.log.info(`partidas individuales recuperadas: ${restored}`);
    for (const state of store.values()) if (engine.capOldClock(state)) store.persist(state); // de antes del tope de Contrarreloj
    sweepTimer = setInterval(() => {
      try { sweep(); } catch (err) { ctx.log.error('fallo barriendo partidas caducadas:', err); }
    }, SOLO_RULES.cleanupEveryMs);
    sweepTimer.unref();
    ctx.registry.onClose(() => clearInterval(sweepTimer));
    // Al final del todo, con el juego ya sin atender a nadie: antes, quien contestara en ese instante oiría que su partida no existe.
    ctx.registry.onLastClose(parkNewModes);
    // Avisos para la pantalla principal: partida a medias, reto diario disponible y fallos por repasar.
    addNotice('soloGame', (user) => {
      const current = peek(user.id);
      const { homeworkId, assignmentId, taskId } = current ?? {};
      return current && { id: current.id, mode: current.mode, ...(homeworkId && { homeworkId }), ...(assignmentId && { assignmentId, taskId }) };
    });
    addNotice('dailyChallenge', (user) => ctx.services.dailyChallenge.status(user.id).canPlay);
    addNotice('review', (user) => (control.isModeOn('review') ? ctx.services.review.pending(user.id).length : 0));
  }

  /** Un aviso de /api/me es un extra: si otra área ya usa esa clave, el juego no debe dejar de arrancar. */
  function addNotice(key, fn) {
    try {
      ctx.registry.addMeNotice(key, fn);
    } catch (err) {
      ctx.log.warn(`aviso de /api/me «${key}» no registrado: ${err.message}`);
    }
  }

  return {
    create, getCurrent, peek, next, answer, usePowerup, useLifeline, skipSound, finish, abandon, keepPackQuestions, keepQuestion, lastResult, records, overview, sweep, init,
    /** El servidor ya escucha (lo llama index.js): al apagarse sí le toca apartar las partidas de los modos nuevos. */
    serving() { open = true; },
    /** Nº de partidas individuales en curso (para estadísticas del servidor). */
    activeCount: () => store.size(),
    MODES: SOLO_MODE_IDS,
  };
}
