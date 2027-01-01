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
import { isNewFormat, knowsFormat, savedFormats, timeFactor } from '../../shared/formats.js';
import { soundCap } from '../../shared/sounds.js';
import { errors } from '../lib/errors.js';
import { createRng } from '../lib/rng.js';
import { adaptiveStep, createAdaptive, highestAllowed, maxDifficulty, startingDifficulty, survivalDifficulty } from './adaptive.js';
import { formatCap, isSpecial } from './questions.js';
import { canWalk, ladderAnswer, newLadder, settleLadder } from './solo/ladder.js';
import { MODE_RULES, PHASES, SOLO_RULES, inactivityMsOf } from './solo/rules.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const MIX_WINDOW = 10; // en cada tramo de 10 preguntas, formatCap(10) de formato nuevo y soundCap(10) con sonido como mucho
/** Tiempo normal de una pregunta: unir, ordenar, escribir y tocar el mapa son más lentas. */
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
 * @property {Record<string, object>|null} [frozen]  copia de las preguntas (deberes, o las que el profe ha cambiado con la partida empezada): vale aunque el original se edite o se borre
 * @property {Record<string, object[]>|null} [pools]  copia de las preguntas de los paquetes de profe que han cambiado o se han
 *                                           borrado con la partida en marcha (ver keepPackQuestions en services/games.js)
 * @property {object[]} [teacherPacks]       nombre y aspecto de los paquetes de profe que se juegan
 * @property {number|boolean} [formats]      nivel de formatos nuevos que pueden salir (formatsLevel), 0 = ninguno. En las partidas guardadas antiguas,
 *                                           `true` es el nivel 1 y si falta, ninguno: leerlo siempre con savedFormats()
 * @property {boolean} [sounds]              pueden salir preguntas con sonido (falta en partidas guardadas antiguas: no)
 * @property {boolean} [cannotHear]          ya ha usado «Ahora no puedo oír»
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
 * @property {{ table: number, step: number, used: string[], cleanStep: number, outcome: string|null, finalStep: number|null }} [ladder]
 *                                           Escalera estelar (docs/ESCALERA.md §4.4): tabla de premios, peldaños superados,
 *                                           comodines gastados y cómo ha terminado. La pregunta en curso lleva además
 *                                           `current.shown`: lo que han enseñado los comodines en ella
 */

/** @param {{ now: () => number, services: any }} ctx */
export function createSoloEngine(ctx) {
  const { questions, sounds, maps } = ctx.services;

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
   * @param {number} [setup.formats]               nivel de formatos nuevos que sabe enseñar el cliente (formatsLevel)
   * @param {boolean} [setup.sounds]               pueden salir preguntas con sonido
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
      formats: rules.clockMs || rules.only ? 0 : savedFormats(setup.formats), // en contrarreloj no salen: son lentas
      sounds: Boolean(setup.sounds) && !rules.clockMs && !rules.only && !setup.dailyDay && !setup.adventure?.boss,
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
      expiresAt: now + inactivityMsOf(setup.mode),
    };
    if (setup.mode === 'ladder') state.ladder = newLadder(base);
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

  /** Si una partida larga vuelve a sacar una pregunta de la que ya guarda copia (el profe la ha cambiado a mitad), sale como la primera vez. */
  const pick = (state, ...how) => pickNow(state, ...how).map((q) => state.frozen?.[q.id] ?? q);
  const pickNow = (state, difficulty, count, excludeIds, { formats = savedFormats(state.formats), cards = true, own, sounds: withSound = Boolean(state.sounds) } = {}) => questions.pickQuestions({
    userId: state.userId, packIds: state.packIds, difficulty, count, excludeIds, fill: true, fillMax: fillMaxOf(state), fillOnly: state.difficulties ?? null,
    running: true, pools: state.pools ?? null, formats, cards, own, sounds: withSound, type: MODE_RULES[state.mode].only,
  });

  /**
   * ¿Toca ya una de formato nuevo, o con sonido? Ni dos seguidas ni más de 3 (o 2) de cada 10. Con paquetes de profe manda lo que haya.
   * Solo con planetas de mapas, una de cada dos es de tocar, y solo con Tictac y Hucha, 4 de cada 10 son de hacer (`own`): no gastan el sitio de las
   * otras (docs/MAPAS.md §7 y docs/HACER.md §6). Solo con Planeta Compás y con el sonido encendido, 4 de cada 10 son de escuchar (docs/SONIDO.md §3).
   * @returns {{ formats: number, cards?: boolean, own?: 0|1, sounds: boolean }} solo lo que la partida admite
   */
  function roomFor(state) {
    const allowed = { formats: savedFormats(state.formats), sounds: Boolean(state.sounds) };
    if (onlyProviderPacks(state)) return allowed;
    const recent = state.answers.slice(1 - MIX_WINDOW);
    const rule = questions.mixOf(state.packIds, allowed.formats, allowed.sounds);
    if (rule.own) {
      const free = !isSpecial(recent.at(-1)) || (!rule.listening && rule.own(recent.at(-1))), own = rule.wants(state.answers, state.total) ? 1 : 0;
      return {
        formats: allowed.formats, own,
        cards: free && recent.filter((entry) => isNewFormat(entry.t) && !rule.own(entry)).length < rule.cap(MIX_WINDOW),
        sounds: rule.listening ? own === 1 : allowed.sounds && free && recent.filter((entry) => entry.snd).length < soundCap(MIX_WINDOW),
      };
    }
    if (isSpecial(recent.at(-1))) return { formats: 0, sounds: false };
    return {
      formats: recent.filter((entry) => isNewFormat(entry.t)).length < formatCap(MIX_WINDOW) ? allowed.formats : 0,
      sounds: allowed.sounds && recent.filter((entry) => entry.snd).length < soundCap(MIX_WINDOW),
    };
  }

  function pickOne(state, difficulty) {
    const one = (room) => pick(state, difficulty, 1, state.usedIds, room)[0] ?? null;
    return one(roomFor(state)) ?? one();
  }

  /** ¿Hay alguna pregunta con la que empezar la partida? */
  const hasQuestions = (state) => (state.plan ? state.plan.length > 0 : pickOne(state, state.difficultyPlan?.[0] ?? state.level) !== null);

  /** ¿Lleva, o puede llevar, preguntas que no sabe enseñar una pestaña con ese nivel de formatos? */
  const needsFormats = (state, level) => (state.plan ? state.plan.some((id) => !knowsFormat(level, questionOf(state, id)?.t)) : savedFormats(state.formats) > level);

  /** ¿Lleva, o puede llevar, preguntas con sonido? */
  const needsSounds = (state) => (state.plan ? state.plan.some((id) => sounds.has(questionOf(state, id))) : Boolean(state.sounds));

  /**
   * Escalera estelar: las preguntas que esta partida puede llegar a servir (las de las dificultades de su plan y, detrás,
   * aquellas con las que se completaría), sin contar las ya usadas.
   */
  const servable = (state) => pick(state, [...new Set(state.difficultyPlan ?? [state.level])], Number.MAX_SAFE_INTEGER, state.usedIds);

  /** Si a los paquetes elegidos no les quedan tantas preguntas como pide el modo, la partida es más corta. */
  function fitTotal(state) {
    if (state.ladder) return; // siempre son 15: quien crea la partida comprueba que las hay
    if (state.total === null || state.plan || !onlyProviderPacks(state)) return;
    const served = state.index + (state.current ? 1 : 0);
    state.total = served + pick(state, state.level, Math.max(0, state.total - served), state.usedIds).length;
  }

  /** ¿Sería más larga la partida si pudieran salir las preguntas con sonido? */
  function shorterBySounds(state) {
    if (state.sounds || state.clock || state.plan || state.total === null) return false;
    const whole = { ...state, sounds: true, total: MODE_RULES[state.mode].total };
    fitTotal(whole);
    return whole.total > state.total;
  }

  /** Siguiente pregunta interna según el plan o al azar (evitando las ya usadas), o null si no hay. */
  function nextQuestion(state) {
    if (state.plan) {
      // Una pregunta del plan puede haber desaparecido si el contenido cambió tras un reinicio, o haberse quedado sin su sonido o sin su mapa.
      while (state.index < state.plan.length) {
        const planned = questionOf(state, state.plan[state.index]);
        if (planned && !sounds.isGone(planned) && !maps.isGone(planned)) return planned;
        state.plan.splice(state.index, 1);
        state.total = state.plan.length;
        if (state.homework) state.homework.totalQuestions -= 1;
      }
      return null;
    }
    const difficulty = state.difficultyPlan?.[state.index] ?? state.level;
    const fresh = pickOne(state, difficulty);
    if (fresh || !state.usedIds.length) return fresh;
    if (onlyProviderPacks(state) || state.ladder) return null; // cada pregunta sale una sola vez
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
    const startsAt = now + sounds.leadMs(q); // primero se oye el sonido: hasta entonces no corre el reloj
    state.seq += 1;
    state.current = {
      seq: state.seq,
      id: q.id,
      key,
      servedAt: now,
      startsAt,
      limitMs,
      deadlineAt: limitMs === null ? null : startsAt + limitMs,
      eliminated: [],
      ...(state.ladder && { shown: [] }), // lo que enseñan los comodines de la Escalera en esta pregunta
      powerup: inherited.powerup ?? null,
      double: inherited.double ?? false,
      shield: inherited.shield ?? null,   // null | 'armed' | 'used'
    };
    state.usedIds.push(q.id);
    if (state.ladder) state.level = state.difficultyPlan?.[state.index] ?? state.level; // la dificultad del peldaño que se juega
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

  /** ¿Tiene en juego una pregunta que una actualización ha cambiado por otra con el mismo id? */
  function isOutdated(state) {
    const q = state.current && questionOf(state, state.current.id);
    return Boolean(q) && !questions.fitsKey(q, state.current.key);
  }

  /**
   * Sirve otra vez la pregunta en juego, ya con su texto de ahora: con todo su tiempo y un `seq` nuevo, para que la pantalla que aún enseñe la
   * de antes se ponga al día en vez de contestarla. Los comodines que tenía puestos siguen, y los de la Escalera gastados en ella se devuelven.
   */
  function serveAgain(state) {
    const { id, powerup, double, shield, shown = [] } = state.current, q = questionOf(state, id);
    state.usedIds = state.usedIds.filter((used) => used !== id);
    startQuestion(state, q, { powerup, double, shield });
    if (powerup === 'fifty') state.current.eliminated = questions.fiftyFifty(q, state.current.key);
    if (state.ladder) state.ladder.used = state.ladder.used.filter((used) => !shown.some((one) => one.id === used));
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
    if (state.ladder?.outcome) return true; // Escalera estelar: ha caído, se ha plantado o ha hecho cima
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
    if (cur.limitMs !== null) cur.deadlineAt = Math.max(now, cur.startsAt ?? now) + cur.limitMs;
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
   * Aplica la respuesta a la pregunta en curso. `answer`: posición 0-3, booleano, lista, texto (docs/FORMATOS.md §3), zona del mapa o null (tiempo agotado).
   * Devuelve uno de:
   *   { type: 'clock_over' }                         contrarreloj: el reloj global ya había terminado; no cuenta
   *   { type: 'retry', answer, timedOut, eliminated } falló con el escudo puesto: segunda oportunidad
   *   { type: 'answered', question, entry, explanation, lifeLost, clockDeltaMs, difficultyChange }
   * Lanza 'validation' si la respuesta no tiene el tipo correcto o es una opción eliminada.
   * En la Escalera estelar no hay reloj y la respuesta se confirma: sin respuesta, 'validation' (no puede hacer caer a nadie).
   */
  function answer(state, answer) {
    const cur = state.current;
    const q = questionOf(state, cur.id);
    if (!q) throw errors.conflict('Esa pregunta ya no está disponible.');
    const hasAnswer = answer !== null && answer !== undefined;
    if (state.ladder && !hasAnswer) throw errors.validation('Elige una respuesta antes de confirmar.', { field: 'answer' });
    if (hasAnswer && !questions.isValidAnswer(cur.key, answer, q)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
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

    // Lo que ha tardado desde que podía contestar: el rato de oír el sonido no cuenta (en las partidas guardadas antes, no lo hay).
    const ms = Math.max(0, now - (cur.startsAt ?? cur.servedAt));
    let points = 0;
    if (check.correct) {
      const limit = cur.limitMs ?? normalMs(q);
      const remaining = cur.deadlineAt === null ? limit - ms : cur.deadlineAt - now;
      state.streak += 1;
      state.correct += 1;
      // En la Escalera la puntuación es la del peldaño, no una suma por rapidez y racha.
      points = state.ladder ? ladderAnswer(state, true) : pointsForAnswer({ difficulty: q.d, remainingRatio: clamp01(remaining / limit), streak: state.streak, doublePoints: cur.double });
      if (!state.ladder) state.score += points;
    } else if (state.ladder) {
      points = ladderAnswer(state, false);
      state.streak = 0;
      state.wrong += 1;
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
      ms, points, powerup: cur.powerup, secondChance: cur.shield === 'used', ...(sounds.has(q) && { snd: true }),
      ...(state.ladder && cur.eliminated.length && { eliminated: [...cur.eliminated] }), // Escalera: las que tacharon sus comodines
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

  /** Preguntas con sonido que le quedan por salir a una partida con plan (repaso). */
  const plannedSounds = (state) => (state.plan ?? []).slice(state.index).filter((id) => sounds.has(questionOf(state, id)));

  /**
   * «Ahora no puedo oír» (una vez por partida): cambia la pregunta en curso por otra sin sonido, y ya no salen más. No cuenta como
   * contestada ni gasta comodín: el doble o el escudo que tuviera puestos pasan a la nueva, y el 50/50 o el Congelar, que en la
   * nueva no servirían, se devuelven. Si no queda ninguna, se acaba la partida.
   * @param {SoloState} state
   * @param {object[]} [replacements] repaso: preguntas para poner en el sitio de las del plan que llevan sonido; las que falten se quitan
   * @returns {string|null} el comodín que hay que devolver
   */
  function withoutSounds(state, replacements = []) {
    const { double, shield } = state.current;
    const refund = ['fifty', 'freeze'].includes(state.current.powerup) ? state.current.powerup : null;
    if (refund) state.powerupsUsed.splice(state.powerupsUsed.lastIndexOf(refund), 1);
    const powerup = refund ? null : state.current.powerup;
    const old = questionOf(state, state.current.id);
    state.sounds = false;
    state.cannotHear = true;
    let q;
    if (state.plan) {
      const heard = new Set(plannedSounds(state)), spare = [...replacements];
      state.plan = state.plan.flatMap((id, i) => (i < state.index || !heard.has(id) ? [id] : spare.splice(0, 1).map((other) => other.id)));
      state.total = state.plan.length;
      q = nextQuestion(state);
    } else {
      q = pickOne(state, old?.d ?? state.level);
    }
    if (q) {
      startQuestion(state, q, { powerup, double, shield });
      fitTotal(state);
      return refund;
    }
    state.outOfQuestions = true;
    end(state);
    return refund;
  }

  /**
   * Escalera estelar: plantarse ('walked') o dejar la partida ('left') con algún peldaño superado. Termina la partida con el
   * premio del último peldaño superado. Devuelve false, sin tocar nada, si aún no hay ninguno.
   */
  function walkAway(state, outcome) {
    if (!state.ladder || !canWalk(state)) return false;
    settleLadder(state, outcome);
    end(state);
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
    state.expiresAt = state.updatedAt + inactivityMsOf(state.mode);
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

  return { newState, questionOf, normalMs, hasQuestions, shorterBySounds, needsFormats, needsSounds, serve, isOutdated, serveAgain, answer, replaceCurrent, plannedSounds, withoutSounds, end, walkAway, servable, touch, stats, isOver, clockExpired, questionExpired, extendClock, maxTimeReached, capOldClock };
}
