// Motor de partidas individuales: una máquina de estados sobre un objeto JSON plano (`state`).
// Aquí viven las REGLAS (tiempo, puntos, racha, vidas, reloj, dificultad, fin de partida); no se
// escribe nada en la base de datos: de registrar respuestas, cobrar comodines y repartir premios se
// encarga services/games.js, que llama a estas funciones sobre una copia del estado dentro de una
// transacción. No es un servicio (no exporta fábrica por defecto).
//
// Fases: 'ready' (creada con hold) → 'question' → 'feedback' → 'question' → … → 'finished'.
// El tiempo lo marca SIEMPRE ctx.now(): el cliente no puede decir cuánto ha tardado.
import { randomBytes } from 'node:crypto';
import { DIFFICULTIES, DIFFICULTY_AUTO, partialPoints, pointsForAnswer } from '../../shared/constants.js';
import { isNewFormat, timeFactor } from '../../shared/formats.js';
import { errors } from '../lib/errors.js';
import { createRng } from '../lib/rng.js';
import { adaptiveStep, createAdaptive, highestAllowed, maxDifficulty, startingDifficulty, survivalDifficulty } from './adaptive.js';
import { formatCap } from './questions.js';
import { MODE_RULES, PHASES, SOLO_RULES } from './solo/rules.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const MIX_WINDOW = 10; // en cada tramo de 10 preguntas, formatCap(10) de formato nuevo como mucho
/** Tiempo normal de una pregunta: unir, ordenar y escribir son más lentas. */
const normalMs = (q) => DIFFICULTIES[q.d].seconds * 1000 * timeFactor(q.t);

/**
 * @typedef {object} SoloState  estado completo de una partida (JSON serializable; contiene las claves
 *                              de corrección, así que NUNCA se envía tal cual al cliente: ver solo/views.js)
 * @property {string} id
 * @property {number} userId
 * @property {string} mode
 * @property {string[]} packIds
 * @property {1|2|3|4|'auto'} difficulty     la pedida
 * @property {number} baseDifficulty         la numérica de partida
 * @property {number} [maxLevel]             tope al subir sola la dificultad (falta en partidas guardadas antiguas: sin tope)
 * @property {number[]|null} [difficulties]  encendidas al empezar (services/control.js); null = todas. La partida acaba con estas
 * @property {number} level                  dificultad de la próxima pregunta
 * @property {{ correctRun: number, wrongRun: number }|null} adaptive
 * @property {number[]|null} difficultyPlan  dificultad fijada por pregunta (jefe)
 * @property {string[]|null} plan            preguntas fijadas de antemano (reto diario, repaso, deberes)
 * @property {Record<string, object>|null} [frozen]  copia de las preguntas (deberes): vale aunque el original se edite o se borre
 * @property {Record<string, object[]>|null} [pools]  copia de las preguntas de los paquetes de profe que han cambiado o se han
 *                                           borrado con la partida en marcha (ver keepPackQuestions en services/games.js)
 * @property {object[]} [teacherPacks]       nombre y aspecto de los paquetes de profe que se juegan
 * @property {boolean} [formats]             pueden salir formatos nuevos (falta en partidas guardadas antiguas: no)
 * @property {object|null} [homework]        datos del intento de deberes (ver services/groups/attempts.js)
 * @property {number|null} total             nº de preguntas (null = sin fin)
 * @property {number|null} lives
 * @property {{ totalMs: number, maxMs: number, endsAt: number|null, maxAt: number|null }|null} clock  reloj global (contrarreloj):
 *                                           cuándo se acaba y el tope del que no puede pasar
 * @property {'ready'|'question'|'feedback'|'finished'} phase
 * @property {number} index                  preguntas ya contestadas = posición de la actual
 * @property {number} seq                    contador de «servidas»; el cliente lo devuelve al contestar
 * @property {object|null} current           pregunta en curso (con su clave)
 * @property {object[]} answers              registro de respuestas para el resumen
 * @property {boolean} [outOfQuestions]      ha terminado porque no quedaban preguntas (paquetes de profe)
 */

/** @param {{ now: () => number, services: any }} ctx */
export function createSoloEngine(ctx) {
  const { questions } = ctx.services;

  /**
   * Estado inicial de una partida. No sirve ninguna pregunta: llama después a serve().
   * @param {object} setup
   * @param {number} setup.userId
   * @param {number} setup.grade
   * @param {string} setup.mode
   * @param {string[]} setup.packIds
   * @param {1|2|3|4|'auto'} setup.difficulty
   * @param {number|null} [setup.total]            por defecto, el del modo
   * @param {number|null} [setup.lives]            por defecto, las del modo
   * @param {string[]|null} [setup.plan]           ids de preguntas fijadas (reto diario, repaso)
   * @param {number[]|null} [setup.difficultyPlan] dificultad por pregunta (jefe)
   * @param {number[]|null} [setup.difficulties]   dificultades encendidas (null = todas)
   * @param {object|null} [setup.adventure]        { packId, level, boss }
   * @param {boolean} [setup.trial]                «prueba del día»
   * @param {string|null} [setup.dailyDay]         día del reto diario
   * @param {object|null} [setup.homework]         intento de deberes en curso
   * @param {Record<string, object>|null} [setup.frozen] copia de las preguntas del plan
   * @param {object[]} [setup.teacherPacks]        nombre y aspecto de los paquetes de profe
   * @param {boolean} [setup.formats]              el cliente sabe enseñar los formatos nuevos
   * @returns {SoloState}
   */
  function newState(setup) {
    const rules = MODE_RULES[setup.mode];
    const now = ctx.now();
    const difficulties = setup.difficulties ?? null;
    const base = highestAllowed(startingDifficulty(setup.difficulty, setup.grade), difficulties);
    const plan = setup.plan ?? null;
    const lives = setup.lives === undefined ? rules.lives : setup.lives;
    const adaptive = rules.adaptive && setup.difficulty === DIFFICULTY_AUTO && !setup.difficultyPlan && !plan;
    const state = {
      id: `g_${randomBytes(9).toString('hex')}`,
      userId: setup.userId,
      mode: setup.mode,
      packIds: [...setup.packIds],
      difficulty: setup.difficulty,
      baseDifficulty: base,
      difficulties,
      level: base,
      maxLevel: maxDifficulty(setup.difficulty, setup.grade), // tope al subir sola: Experto solo en 5.º-6.º
      adaptive: adaptive ? createAdaptive() : null,
      difficultyPlan: setup.difficultyPlan ?? null,
      plan: plan ? [...plan] : null,
      total: plan ? plan.length : setup.total === undefined ? rules.total : setup.total,
      lives,
      maxLives: lives,
      clock: rules.clockMs ? { totalMs: rules.clockMs, maxMs: rules.clockMaxMs, endsAt: null, maxAt: null } : null,
      adventure: setup.adventure ?? null,
      trial: Boolean(setup.trial),
      dailyDay: setup.dailyDay ?? null,
      homework: setup.homework ?? null,
      frozen: setup.frozen ?? null,
      pools: null,
      teacherPacks: setup.teacherPacks ?? [],
      formats: Boolean(setup.formats) && !rules.clockMs, // en contrarreloj no salen: son lentas
      phase: PHASES.ready,
      index: 0,
      seq: 0,
      current: null,
      usedIds: [],
      answers: [],
      score: 0,
      correct: 0,
      wrong: 0,
      streak: 0,
      maxStreak: 0,
      answerMs: 0,
      powerupsUsed: [],
      cleared: 0,        // preguntas que han salido de la lista de repaso durante la partida
      earned: null,      // premios YA otorgados por los oyentes de eventos mientras se jugaba
      lastResult: null,  // resultado de la última respuesta (para reanudar en la fase 'feedback')
      createdAt: now,
      updatedAt: now,
      expiresAt: now + SOLO_RULES.inactivityMs,
    };
    fitTotal(state);
    return state;
  }

  /** Pregunta interna de esta partida: su propia copia, si la lleva (deberes, paquete que ha cambiado), o la del catálogo. */
  const questionOf = (state, id) => state.frozen?.[id] ?? copyOf(state, id) ?? questions.getQuestion(id);

  /** La pregunta tal como estaba cuando su paquete de profe cambió o se borró, si la partida ya había empezado. */
  function copyOf(state, id) {
    for (const pool of Object.values(state.pools ?? {})) {
      const found = pool.find((q) => q.id === id);
      if (found) return found;
    }
    return null;
  }

  /** ¿Se juega solo con paquetes de profe? Pueden tener muy pocas preguntas: la partida se acaba antes que repetirlas. */
  const onlyProviderPacks = (state) => state.packIds.every(questions.isProviderPack);

  /**
   * Tope de dificultad al completar. El de la partida evita colar Experto a los pequeños, pero los paquetes de profe no
   * tienen Experto y se completan con todas sus preguntas.
   */
  const fillMaxOf = (state) => (onlyProviderPacks(state) ? undefined : state.maxLevel);

  const pick = (state, difficulty, count, excludeIds, formats = Boolean(state.formats)) => questions.pickQuestions({
    userId: state.userId, packIds: state.packIds, difficulty, count, excludeIds, fill: true, fillMax: fillMaxOf(state), fillOnly: state.difficulties ?? null,
    running: true, pools: state.pools ?? null, formats,
  });

  /** ¿Toca ya una de formato nuevo? Ni dos seguidas ni más de 3 de cada 10. Con paquetes de profe manda lo que haya. */
  function roomForFormat(state) {
    if (onlyProviderPacks(state)) return true;
    const recent = state.answers.slice(1 - MIX_WINDOW);
    return !isNewFormat(recent.at(-1)?.t) && recent.filter((entry) => isNewFormat(entry.t)).length < formatCap(MIX_WINDOW);
  }

  function pickOne(state, difficulty) {
    const one = (formats) => pick(state, difficulty, 1, state.usedIds, formats)[0] ?? null;
    if (!state.formats || roomForFormat(state)) return one(Boolean(state.formats));
    return one(false) ?? one(true);
  }

  /** ¿Hay alguna pregunta con la que empezar la partida? */
  const hasQuestions = (state) => (state.plan ? state.plan.length > 0 : pickOne(state, state.difficultyPlan?.[0] ?? state.level) !== null);

  /** ¿Lleva, o puede llevar, preguntas que una pestaña de la versión anterior no sabe enseñar? */
  const needsFormats = (state) => (state.plan ? state.plan.some((id) => isNewFormat(questionOf(state, id)?.t)) : Boolean(state.formats));

  /** Si a los paquetes elegidos no les quedan tantas preguntas como pide el modo, la partida es más corta. */
  function fitTotal(state) {
    if (state.total === null || state.plan || !onlyProviderPacks(state)) return;
    const served = state.index + (state.current ? 1 : 0);
    state.total = served + pick(state, state.level, Math.max(0, state.total - served), state.usedIds).length;
  }

  /** Siguiente pregunta interna según el plan o al azar (evitando las ya usadas), o null si no hay. */
  function nextQuestion(state) {
    if (state.plan) {
      // Una pregunta del plan puede haber desaparecido si el contenido cambió tras un reinicio.
      while (state.index < state.plan.length) {
        const planned = questionOf(state, state.plan[state.index]);
        if (planned) return planned;
        state.plan.splice(state.index, 1);
        state.total = state.plan.length;
      }
      return null;
    }
    const difficulty = state.difficultyPlan?.[state.index] ?? state.level;
    const fresh = pickOne(state, difficulty);
    if (fresh || !state.usedIds.length) return fresh;
    if (onlyProviderPacks(state)) return null; // cada pregunta sale una sola vez
    // Se han agotado todas las preguntas de los planetas elegidos (partidas sin fin): vuelta a empezar.
    state.usedIds = [];
    return pickOne(state, difficulty);
  }

  /** Coloca `q` como pregunta en curso y pone en marcha su tiempo. */
  function startQuestion(state, q, inherited = {}) {
    const now = ctx.now();
    // En el reto diario las opciones salen en el mismo orden para todos.
    const rng = state.dailyDay ? createRng(`daily:${state.dailyDay}:${q.id}`) : undefined;
    const { key } = questions.toPublicQuestion(q, rng);
    const limitMs = MODE_RULES[state.mode].timer ? normalMs(q) : null;
    state.seq += 1;
    state.current = {
      seq: state.seq,
      id: q.id,
      key,
      servedAt: now,
      limitMs,
      deadlineAt: limitMs === null ? null : now + limitMs,
      eliminated: [],
      powerup: inherited.powerup ?? null,
      double: false,
      shield: null,   // null | 'armed' | 'used'
    };
    state.usedIds.push(q.id);
    state.phase = PHASES.question;
    state.lastResult = null;
    if (state.clock && state.clock.endsAt === null) {
      state.clock.endsAt = now + state.clock.totalMs;
      state.clock.maxAt = now + state.clock.maxMs;
    }
  }

  /**
   * Sirve la siguiente pregunta (fases 'ready' y 'feedback'). Si ya no quedan, la partida pasa a
   * 'finished' y devuelve false.
   */
  function serve(state) {
    const over = isOver(state);
    const q = over ? null : nextQuestion(state);
    if (!q) {
      if (!over) state.outOfQuestions = true;
      state.phase = PHASES.finished;
      state.current = null;
      return false;
    }
    startQuestion(state, q);
    return true;
  }

  /** ¿Se ha acabado el reloj global (contrarreloj)? Con `grace` se añade la tolerancia de red. */
  function clockExpired(state, grace = 0) {
    return Boolean(state.clock) && state.clock.endsAt !== null && ctx.now() >= state.clock.endsAt + grace;
  }

  /**
   * Alarga el reloj global sin pasar del tope de la partida. Devuelve los milisegundos que se ganan de verdad.
   * (Una respuesta puede llegar un poco tarde: lo que ya ha pasado no se gana.)
   */
  function extendClock(state, ms) {
    const { clock } = state;
    const added = Math.min(ms, Math.max(0, clock.maxAt - Math.max(clock.endsAt, ctx.now())));
    clock.endsAt = Math.min(clock.endsAt + ms, clock.maxAt);
    return added;
  }

  /** ¿Se ha jugado el tiempo máximo? Vale un poco antes de cero: el reloj del cliente puede ir algo adelantado. */
  function maxTimeReached({ clock }) {
    return Boolean(clock) && clock.endsAt !== null && clock.endsAt >= clock.maxAt && ctx.now() + SOLO_RULES.answerGraceMs >= clock.endsAt;
  }

  /**
   * Contrarreloj guardada antes de que hubiera tope: se le pone sin cortarla de golpe (como mínimo le queda lo que marcaba
   * su reloj, hasta 60 s más). Devuelve true si la partida ha cambiado.
   */
  function capOldClock(state) {
    const { clock } = state;
    if (!clock || clock.maxMs !== undefined) return false;
    clock.maxMs = MODE_RULES[state.mode].clockMaxMs;
    clock.maxAt = null;
    if (clock.endsAt === null) return true; // aún no ha empezado
    const freezes = state.powerupsUsed.filter((id) => id === 'freeze').length;
    const gained = state.correct * SOLO_RULES.timeattackBonusMs - state.wrong * SOLO_RULES.timeattackPenaltyMs + freezes * SOLO_RULES.freezeMs;
    const startedAt = clock.endsAt - gained - clock.totalMs;
    const left = Math.max(0, clock.endsAt - ctx.now());
    clock.maxAt = Math.max(startedAt + clock.maxMs, ctx.now() + Math.min(left, clock.totalMs));
    clock.endsAt = Math.min(clock.endsAt, clock.maxAt);
    return true;
  }

  /** ¿Se ha pasado el tiempo de la pregunta en curso? */
  function questionExpired(state, grace = 0) {
    const deadline = state.current?.deadlineAt ?? null;
    return deadline !== null && ctx.now() > deadline + grace;
  }

  function isOver(state) {
    if (state.total !== null && state.index >= state.total) return true;
    if (state.total === null && state.index >= SOLO_RULES.maxEndlessAnswers) return true; // modos sin fin: tope
    if (state.lives !== null && state.lives <= 0) return true;
    return clockExpired(state);
  }

  /** Segunda oportunidad del escudo: la pregunta sigue en curso con el tiempo a cero otra vez. */
  function retryWithShield(state, given, timedOut) {
    const cur = state.current;
    const now = ctx.now();
    cur.shield = 'used';
    if (cur.key.t === 'multiple' && Number.isInteger(given)) cur.eliminated.push(given);
    // Nuevo `seq`: una respuesta duplicada (doble clic) no puede gastar la segunda oportunidad.
    state.seq += 1;
    cur.seq = state.seq;
    if (cur.limitMs !== null) cur.deadlineAt = now + cur.limitMs;
    return { type: 'retry', answer: given, timedOut, eliminated: [...cur.eliminated] };
  }

  function advanceDifficulty(state, correct) {
    if (state.adaptive) {
      const step = adaptiveStep(state.level, state.adaptive, correct, state.maxLevel, state.difficulties);
      state.level = step.level;
      state.adaptive = step.adaptive;
      return step.change;
    }
    if (state.mode === 'survival') {
      const next = highestAllowed(survivalDifficulty(state.baseDifficulty, state.correct, state.maxLevel), state.difficulties);
      const change = Math.sign(next - state.level);
      state.level = next;
      return change;
    }
    return 0;
  }

  /**
   * Aplica la respuesta a la pregunta en curso. `answer`: posición 0-3, booleano, lista, texto (docs/FORMATOS.md §3) o null (tiempo agotado).
   * Devuelve uno de:
   *   { type: 'clock_over' }                         contrarreloj: el reloj global ya había terminado; no cuenta
   *   { type: 'retry', answer, timedOut, eliminated } falló con el escudo puesto: segunda oportunidad
   *   { type: 'answered', question, entry, explanation, lifeLost, clockDeltaMs, difficultyChange }
   * Lanza 'validation' si la respuesta no tiene el tipo correcto o es una opción eliminada.
   */
  function answer(state, answer) {
    const cur = state.current;
    const q = questionOf(state, cur.id);
    if (!q) throw errors.conflict('Esa pregunta ya no está disponible.');
    const hasAnswer = answer !== null && answer !== undefined;
    if (hasAnswer && !questions.isValidAnswer(cur.key, answer)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
    if (hasAnswer && cur.eliminated.includes(answer)) throw errors.validation('Esa opción está eliminada. ¡Elige otra!', { field: 'answer' });

    if (clockExpired(state, SOLO_RULES.answerGraceMs)) {
      state.phase = PHASES.finished;
      state.current = null;
      return { type: 'clock_over' };
    }

    const now = ctx.now();
    // Fuera de tiempo (con la tolerancia de red) = como no haber contestado.
    const check = questions.checkAnswer(q, cur.key, hasAnswer && !questionExpired(state, SOLO_RULES.answerGraceMs) ? answer : null);
    const given = check.answer;
    const timedOut = !check.answered;
    if (!check.correct && cur.shield === 'armed') return retryWithShield(state, given, timedOut);

    const ms = Math.max(0, now - cur.servedAt);
    let points = 0;
    if (check.correct) {
      const limit = cur.limitMs ?? normalMs(q);
      const remaining = cur.deadlineAt === null ? limit - ms : cur.deadlineAt - now;
      state.streak += 1;
      state.correct += 1;
      points = pointsForAnswer({ difficulty: q.d, remainingRatio: clamp01(remaining / limit), streak: state.streak, doublePoints: cur.double });
      state.score += points;
    } else {
      if (check.share > 0) points = partialPoints({ difficulty: q.d, share: check.share, doublePoints: cur.double });
      state.score += points;
      state.streak = 0;
      state.wrong += 1;
      if (state.lives !== null) state.lives -= 1;
    }
    state.maxStreak = Math.max(state.maxStreak, state.streak);
    state.answerMs += ms;
    let clockDeltaMs = null;
    if (state.clock) {
      if (check.correct) clockDeltaMs = extendClock(state, SOLO_RULES.timeattackBonusMs);
      else {
        clockDeltaMs = -SOLO_RULES.timeattackPenaltyMs;
        state.clock.endsAt += clockDeltaMs;
      }
    }
    const difficultyChange = advanceDifficulty(state, check.correct);

    const entry = {
      index: state.index, id: q.id, packId: q.packId, d: q.d, t: q.t, order: cur.key.order,
      answer: given, correct: check.correct, share: check.share, near: check.near, timedOut, correctAnswer: check.correctAnswer,
      ms, points, powerup: cur.powerup, secondChance: cur.shield === 'used',
    };
    state.answers.push(entry);
    state.index += 1;
    state.current = null;
    state.phase = isOver(state) ? PHASES.finished : PHASES.feedback;
    return { type: 'answered', question: q, entry, explanation: check.explanation, lifeLost: !check.correct && state.lives !== null, clockDeltaMs, difficultyChange };
  }

  /**
   * Comodín «Saltar»: cambia la pregunta en curso por otra (la saltada no cuenta ni se registra).
   * @param {SoloState} state
   * @param {object|null} [replacement] pregunta interna elegida por quien llama (modos con plan);
   *                                    sin ella se elige otra de la misma dificultad
   * @returns {boolean} false si no hay ninguna pregunta por la que cambiarla
   */
  function replaceCurrent(state, replacement = null) {
    const cur = state.current;
    const old = questionOf(state, cur.id);
    const q = replacement ?? (state.plan ? null : pickOne(state, old?.d ?? state.level));
    if (!q || q.id === cur.id) return false;
    if (state.plan) state.plan[state.index] = q.id;
    startQuestion(state, q, { powerup: cur.powerup });
    fitTotal(state); // la saltada ya no vuelve a salir
    return true;
  }

  /** Termina la partida ahora mismo (terminar antes de tiempo, abandono, reloj agotado). */
  function end(state) {
    state.phase = PHASES.finished;
    state.current = null;
  }

  /** Renueva la caducidad por inactividad. */
  function touch(state) {
    state.updatedAt = ctx.now();
    state.expiresAt = state.updatedAt + SOLO_RULES.inactivityMs;
  }

  /** Números finales de la partida. */
  function stats(state) {
    const answered = state.answers.length;
    // Si la partida se cierra por caducidad, el rato de inactividad no cuenta como tiempo jugado.
    const endedAt = ctx.now() >= state.expiresAt ? state.updatedAt : ctx.now();
    return {
      answered,
      correct: state.correct,
      wrong: state.wrong,
      score: state.score,
      maxStreak: state.maxStreak,
      accuracy: answered ? Math.round((state.correct / answered) * 100) : 0,
      avgMs: answered ? Math.round(state.answerMs / answered) : 0,
      answerMs: state.answerMs,
      durationMs: Math.max(0, endedAt - state.createdAt),
      perfect: state.wrong === 0 && answered >= SOLO_RULES.perfectMinAnswers,
      completed: state.total !== null && state.index >= state.total,
    };
  }

  return { newState, questionOf, hasQuestions, needsFormats, serve, answer, replaceCurrent, end, touch, stats, isOver, clockExpired, questionExpired, extendClock, maxTimeReached, capOldClock };
}
