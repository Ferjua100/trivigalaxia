// Deberes nuevos: constantes y funciones puras que usan los dos lados (docs/DEBERES.md §2.4, §3.3, §4.5, §6, §9 y §11).
// Aquí no hay base de datos, reloj ni red: el día y las respuestas se los da quien llama. Es el acuerdo entre todas las partes
// (§22.2): si algo no sirve, se cambia aquí y en docs/DEBERES.md, no con una copia en otro archivo.

export const ASSIGNMENTS = Object.freeze({
  stops: 5, items: 40, crosswords: 1, counts: [5, 10, 15, 20], mistakeCounts: [5, 10], maxDays: 120,
  perGroup: 200,                      // contando los de antes
  drafts: 20, autoDraftDays: 14, notYetMax: 500, kept: 30, schedules: 10, subgroups: 8, subgroupNameMax: 24,
  titleMax: 50, noteMax: 200, feedbackMax: 140, undoMs: 10_000, undoGraceMs: 30_000,
  tailorMinAnswers: 8, common: { 5: 2, 10: 3, 15: 4, 20: 5 }, own: { 5: 1, 10: 3, 15: 4, 20: 6 }, bagPerDifficulty: 10, bagTimes: 10,
  stopXp: 20, xpPerDay: 2000, chest: 'wood', chestsPerDay: 1, bonusCoins: 30, bonusPerDay: 3,       // bonusPerDay: cofre incluido y compartido con los de antes
  calcCoins: 1, calcXp: 4,            // × el multiplicador de `pay`
  fixXp: 5, fixMax: { 1: 3, 2: 3, 3: 5, 4: 5, 5: 5, 6: 5 },
  blindMs: 1500, blindMsPerChar: 12, blindCalcMs: 1000, blindMin: 4, blindShare: 0.5, lookCount: 3, lookFromGrade: 3, aloudToGrade: 2, resumeAskMs: 1_800_000,
  goalShare: 0.75, goalFloor: 0.5, goalStep: 0.1, goalMin: 8, goalActiveDays: 21, goalCoins: 40, idleRun: 3, goalCoinsPerWeek: 2, goalLookDays: 14,
  badgeLateDays: 7, noticesPerDay: 2, noticeHours: [8, 21],
  scheduleHour: '14:00', scheduleHours: ['07:00', '21:00'],
  weakCalcMin: 5, weakCalcBelow: 1 / 3, weakPackMin: 12, weakPackShare: 0.4, weakPeople: 3, weakClassShare: 0.2, weakDays: 30, soonPeople: 5,
  goodMin: 12, goodShare: 0.8, changeMin: 30, changePoints: 20, trendMin: 20, trendPoints: 3,
  boardItems: 8, boardAnswers: 5, boardMisses: 3,
  longMinutes: { 1: 15, 2: 15, 3: 20, 4: 20, 5: 30, 6: 30 },
  readWpm: [null, 45, 70, 90, 105, 120, 135], calcSeconds: [null, 15, 12, 11, 11, 11, 11], wordSeconds: [null, 43, 43, 33, 33, 23, 23],
});

export const STOP_KINDS = Object.freeze(['questions', 'mistakes', 'calc', 'crossword']);
export const CALC_OPS = Object.freeze(['suma', 'resta', 'tablas', 'division', 'dobles', 'retos']);

const sum = (list) => list.reduce((a, b) => a + b, 0);

/* ───────── contenidos de Mates y Lengua (§23.1) ─────────
 * En la receta, una parada de preguntas lleva `concept: null | 'fracciones'`: solo con UN planeta, y que sea de `packs`.
 * Los ids y los nombres están en content/conceptos/<planeta>.json; cuántas quedan se cuenta en el momento, no se copia. */
export const CONCEPTS = Object.freeze({ packs: Object.freeze(['mates', 'lengua']), few: 5, full: 10, never: 'otras' });

/** De cuántas preguntas se puede mandar un contenido: [5, 10] con 10 o más, [5] de 5 a 9 y [] (no se ofrece) con menos. */
export const conceptCounts = (available) => (available >= CONCEPTS.full ? [5, 10] : available >= CONCEPTS.few ? [5] : []);

/** ¿«Les cuestan» (true) o «les cuesta»? Lo dice el `short` del contenido: «las fracciones», «la ortografía», «el género y el número». */
export const isPlural = (short) => /^(los|las|otros|otras) /.test(short) || /^(el|la) .* y (el|la|los|las) /.test(short);

/* ───────── nombres de los grupos (§2.2) ───────── */
export const SUBGROUP_NAMES = Object.freeze(['Cometa', 'Luna', 'Saturno', 'Estrella', 'Satélite', 'Nebulosa', 'Cohete', 'Eclipse']);
const LOADED = new Set('flojo floja flojos flojas lento lenta lentos lentas torpe torpes listo lista listos listas apoyo apoyos refuerzo refuerzos repetidor repetidora repetidores repetidoras adaptacion adaptaciones nee neae acnee tdah pt al'.split(' '));
/** ¿Lleva una palabra que señala? Es un aviso, no lo impide. «Al» y «PT» solo cuentan en mayúsculas: «Al ataque» es un nombre normal. */
export function isLoadedName(name) {
  return (String(name ?? '').match(/[\p{L}]+/gu) ?? []).some((word) => {
    const plain = word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return LOADED.has(plain) && (plain.length > 2 || word === word.toUpperCase());
  });
}

/* ───────── fechas ───────── */
const dayNumber = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
/**
 * En qué apartado de la agenda va. `soon` = «Esta semana» (de viernes a domingo, los 7 días siguientes); lo demás, `later`.
 * @param {string} dueDay la fecha que vale para esa persona @param {string} today los dos 'AAAA-MM-DD', de España
 * @returns {'today'|'tomorrow'|'soon'|'later'|'past'}
 */
export function whenOf(dueDay, today) {
  const now = dayNumber(today), left = dayNumber(dueDay) - now;
  if (left < 0) return 'past';
  if (left < 2) return left ? 'tomorrow' : 'today';
  const weekday = ((now + 3) % 7) + 1;                    // 1 = lunes (el 1-1-1970 fue jueves)
  return left <= (weekday >= 5 ? 7 : 7 - weekday) ? 'soon' : 'later';
}

/* ───────── el tiempo (§4.5) ───────── */
const wordsIn = (text) => (String(text ?? '').match(/[\p{L}\d]+/gu) ?? []).length;
const TOUCH = Object.freeze({ multiple: 5, truefalse: 4, match: 14, order: 14, write: 12, tap: 8, clock: 12, pay: 14 });
const THINK = Object.freeze([0, 3, 4, 6, 8]);
/** Segundos de una pregunta para ese curso: leerla, pensarla, tocar y leer la explicación. @param {object} q interna o de docente ({ t, d, q, o, l, r, x }) */
export function questionSeconds(q, grade) {
  const wpm = ASSIGNMENTS.readWpm[grade], read = wordsIn(q.q) + sum([...(q.o ?? []), ...(q.l ?? []), ...(q.r ?? [])].map(wordsIn));
  return (60 * read) / wpm + (TOUCH[q.t] ?? 5) + (THINK[q.real ?? q.d] ?? 4) + Math.min(12, (60 * wordsIn(q.x)) / wpm) + 2;
}
/**
 * Minutos de los deberes, sin redondear a cincos (así los lee el docente). El curso es SIEMPRE el de la clase: igual para todos.
 * @param {Array<{ kind: string, total: number, seconds?: number }>} stops  seconds = los de UNA pregunta de esa parada (Start.packs[].seconds);
 *   en cálculo y crucigrama no hace falta
 * @param {number} [grade]
 */
export function minutesOf(stops, grade = 3) {
  const each = (stop) => stop.seconds ?? (stop.kind === 'calc' ? ASSIGNMENTS.calcSeconds : stop.kind === 'crossword' ? ASSIGNMENTS.wordSeconds : [null, 36, 36, 36, 36, 36, 36])[grade];
  return stops.length ? Math.max(1, Math.round(sum(stops.map((stop) => stop.total * each(stop))) / 60)) : 0;
}
/** Los mismos, como los lee el alumno: de 1 en 1 hasta 10 y después de 5 en 5. */
export const shownMinutes = (minutes) => (minutes <= 10 ? minutes : Math.round(minutes / 5) * 5);

/* ───────── nombres de las paradas y título (§2.4 y §4) ───────── */
const lower = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const and = (next) => (/^h?[ií](?!e)/i.test(next) ? 'e' : 'y');            // «Lengua e Inglés», «Ciencias e Historia»
const join = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${and(list.at(-1))} ${list.at(-1)}`);
const nameIn = (names, id) => (names instanceof Map ? names.get(id) : names?.[id]) ?? '';
const SUBJECTS = Object.freeze({ 'Lengua castellana': 'Lengua', 'Ciencias de la naturaleza': 'Ciencias' });
/** La asignatura como se dice en clase: «Lengua», «Ciencias». En los deberes se llama así en todas partes (§2.6). */
export const shortSubject = (name) => SUBJECTS[name] ?? name;
const BRIEF = Object.freeze({
  Matemáticas: 'Mates', 'Mundo animal': 'Animales', 'Espacio y universo': 'Espacio', 'Cuerpo humano y salud': 'Cuerpo humano', 'Arte y música': 'Arte', 'Geometría y medidas': 'Geometría', 'Inventos y tecnología': 'Inventos',
  'Dinosaurios y prehistoria': 'Dinosaurios', 'Mitos, cuentos y leyendas': 'Mitos', 'Océanos y mares': 'Océanos', 'Acertijos y lógica': 'Acertijos', 'Alimentación y cocina': 'Alimentación', 'Récords y curiosidades': 'Récords',
  'Banderas del mundo': 'Banderas', 'Mapas y orientación': 'Mapas', 'Relojes y tiempo': 'Relojes', 'Dinero y compras': 'Dinero',
});
/** «Matemáticas» a solas; «Mates» cuando va con otras. */
const brief = (name) => BRIEF[shortSubject(name)] ?? shortSubject(name);

const CALC_NAMES = Object.freeze({ suma: 'Sumas', resta: 'Restas', division: 'Divisiones', dobles: 'Dobles y mitades' });
function calcLabel({ ops = [], tables = [] }) {
  if (ops.length !== 1) return ops.length === 2 && ops.includes('suma') && ops.includes('resta') ? 'Sumas y restas' : 'Cálculo';
  if (ops[0] !== 'tablas') return CALC_NAMES[ops[0]] ?? 'Cálculo';
  return tables.length === 1 ? `Tabla del ${tables[0]}` : tables.length === 2 ? `Tablas del ${tables[0]} y del ${tables[1]}` : 'Tablas';
}
const isPicked = (task) => task.kind === 'questions' && task.fixed?.length > 0 && task.fixed.length >= task.count;

/**
 * Lo que el alumno lee bajo la isla y en «Parada 1 de 3 · …». Nunca dice el contenido elegido, la dificultad ni la palabra secreta.
 * @param {object} task parada de la receta (§6) @param {Map<string, string>|Record<string, string>} names planeta → tema («Matemáticas»)
 */
export function stopLabel(task, names = {}) {
  if (task.kind === 'mistakes') return 'Repaso';
  if (task.kind === 'crossword') return 'Crucigrama';
  if (task.kind === 'calc') return calcLabel(task);
  const topics = [...new Set((task.packIds ?? []).map((id) => nameIn(names, id)).filter(Boolean))];
  if (isPicked(task) || !topics.length) return 'De tu profe';
  return topics.length === 1 ? shortSubject(topics[0]) : topics.length <= 3 ? join(topics.map(brief)) : `${topics.slice(0, 2).map(brief).join(', ')} y ${topics.length - 2} más`;
}

/**
 * El título que se escribe solo: los temas en orden de parada, sin repetir y como mucho 3. En una parada elegida a mano valen
 * los `packIds` que se le den (los temas que llevan de verdad).
 * @returns {string} hasta ASSIGNMENTS.titleMax letras
 */
export function titleOf(tasks, names = {}) {
  const parts = [];
  const add = (name, own) => { if (name && !parts.some((part) => part.name === name)) parts.push({ name, own }); };
  for (const task of tasks) {
    if (task.kind === 'questions') for (const id of task.packIds ?? []) add(nameIn(names, id), true);
    else add(stopLabel(task, names), false);
  }
  if (!parts.length) return 'Deberes';
  // Unas cuentas con Matemáticas son Matemáticas
  if (parts.length === 2 && tasks.some(({ kind }) => kind === 'calc') && parts.some(({ name, own }) => own && name === 'Matemáticas') && tasks.every(({ kind }) => kind === 'calc' || kind === 'questions')) return 'Matemáticas';
  // Solo uno va entero; con más, los nombres cortos: «Mates, Ciencias y tabla del 7». «crucigrama» o «restas» van en minúscula si no abren el título.
  const shown = parts.map(({ name, own }, i) => (own ? (parts.length === 1 ? shortSubject(name) : brief(name)) : i === 0 ? name : lower(name)));
  const all = shown.length <= 3 ? [join(shown)] : [];
  for (let n = Math.min(2, shown.length - 1); n > 0; n -= 1) all.push(`${shown.slice(0, n).join(', ')} y ${shown.length - n} más`);
  return all.find((title) => title.length <= ASSIGNMENTS.titleMax) ?? shown[0].slice(0, ASSIGNMENTS.titleMax).trimEnd();
}

/* ───────── contestar sin leer (§9): UNA regla para el cofre, la frase, la ficha, el informe y «a medida» ───────── */
/** Letras de enunciado y opciones: lo que pide isFast. */
export const charsOf = (q) => sum([q.q, ...(q.o ?? []), ...(q.l ?? []), ...(q.r ?? [])].map((text) => String(text ?? '').length));
/** ¿No ha dado tiempo a leerla? @param {{ id?: string, ms?: number }} entry como en work.answers @param {number} [chars] charsOf(q); en cuentas (id «calc:…») no se mira */
export const isFast = (entry, chars = 0) => typeof entry.ms === 'number' && entry.ms < (String(entry.id).startsWith('calc:') ? ASSIGNMENTS.blindCalcMs : Math.max(ASSIGNMENTS.blindMs, ASSIGNMENTS.blindMsPerChar * chars));
/** Rápida y fallada. Las acertadas nunca cuentan en contra. */
export const isBlind = (entry, chars = 0) => !entry.correct && isFast(entry, chars);
/** Lo mismo con la parada ya contada (work.blind y cuántas ha contestado). */
export const isBlindStop = (blind, answered) => blind >= ASSIGNMENTS.blindMin && blind >= answered * ASSIGNMENTS.blindShare;
/** ¿Parada a ciegas? @param {Array<{ id?: string, ms?: number, correct: boolean, chars?: number }>} entries lo contestado, cada una con sus letras */
export const stopBlind = (entries) => isBlindStop(entries.filter((entry) => isBlind(entry, entry.chars)).length, entries.length);

/* ───────── el globo (§11) ───────── */
/**
 * Cuántos tienen que terminar para que vuele. Se fija al mandar.
 * @param {number} active personas activas @param {number[]} [lastShares] parte (0-1) que terminó las últimas tandas, de la más nueva a la más vieja
 * @returns {number|null} null = no hay globo
 */
export function goalOf(active, lastShares = []) {
  const { goalMin, goalShare, goalFloor, goalStep } = ASSIGNMENTS;
  if (active < goalMin) return null;
  const last = lastShares.slice(0, 3), usual = last.length === 3 ? sum(last) / 3 + goalStep : goalShare;
  return Math.ceil(active * Math.min(goalShare, Math.max(goalFloor, usual)) - 1e-9);
}
/** Aspecto del globo, de 0 (plegado) a 4 (vuela). Que nunca baje lo cuida quien lo guarda. */
export function stageOf(done, need) {
  if (!need || done <= 0) return 0;
  if (done >= need) return 4;
  const share = done / need;
  return share >= 0.75 ? 3 : share >= 0.5 ? 2 : share >= 0.25 && done >= 2 ? 1 : 0;
}

/* ───────── las listas del docente (§5) ───────── */
/** Días que unos deberes ya vencidos siguen en «Ahora»: después están en «Anteriores», aunque aún se puedan hacer. */
export const SETTLED_DAYS = 14;
/** Dónde va en la lista del docente. @returns {'now'|'late'|'past'} late: pasada la fecha hace poco */
export const placeOf = (closed, dueDay, today) => (closed ? 'past' : dueDay >= today ? 'now' : dayNumber(today) - dayNumber(dueDay) <= SETTLED_DAYS ? 'late' : 'past');

/* ───────── lo que puede salir hacia el alumno (§3.3 y §7.3): LISTA CERRADA ─────────
 * Un campo que no esté aquí no sale. `true` deja pasar un valor suelto o una lista de valores (nunca un objeto: ese se apunta campo a
 * campo), y '#' vale por cualquier clave que sea un número. No están, y no pueden estar: d, difficulty, currentDifficulty,
 * finalDifficulty, score, points, pay, stars, bag, tailored, audience, recipe, concept, los números del globo ni nada de otra persona. */
const only = (...names) => Object.fromEntries(names.flatMap((list) => list.split(' ')).map((name) => [name, true]));

const PACK = only('id name emoji colors style custom');
const IMAGE = only('src alt w h');
const CARD_FACE = { ...only('id text'), image: IMAGE };
const STEPS = only('kind lines tens ones opened');
const FACE = {                                                   // cómo se ve una pregunta, contestada o no
  ...only('id packId t q options kind unit maxLength ends'),
  image: IMAGE, optionImages: IMAGE, map: { ...only('src w h'), pin: only('x y look') }, sound: only('src ms'), left: CARD_FACE, right: CARD_FACE, items: CARD_FACE,
  hands: only('face step from say purse total'),
};
const QUESTION = { ...FACE, ...only('seq number canSkipSound timeLimitMs leadMs remainingMs eliminated powerup double shield secondChance') };
/** Con lo que se explica una ya corregida: dibujos sin nombre, zonas del mapa (por su número), reloj y dinero. */
const TEXTS = { ...only('# t left right face base shift amount way pieces same fewest cost paid') };
const SOLVED = { ...only('answer correct share near timedOut correctAnswer explanation say ms secondChance reportId reportRev'), texts: TEXTS, steps: STEPS };

const POWERUPS = only('fifty freeze double shield skip'), HELPS = only('letter column sweep word');
const LOT = { ...only('coins gems chests packs guides xp'), powerups: POWERUPS, helps: HELPS, items: only('kind id') };
const REWARDS = {
  ...LOT, ...only('coinsCapped emotes'), levelUps: { ...only('level'), rewards: LOT },
  achievements: { ...only('id name icon tier tierName description'), reward: LOT },
  missions: { ...only('id period slot icon name progress target completed claimed claimable completedAt'), reward: LOT },
};
const WALLET = only('coins gems xp level xpInLevel xpToNext trophies');

const PLAYING = {
  ...only('id taskId title label kind pos stops answered total'),
  review: { ...only('index total same'), about: { ...only('q yours right x'), steps: STEPS } },
};
const FINISH = { ...only('id right total xp coins left done chest bonus canFix secret'), next: only('taskId kind label') };
const GAME = {
  ...only('id mode phase packIds answered total correct wrong streak maxStreak lives maxLives clock adventure trial dailyDay teacherPacks canFinish startedAt expiresInMs'),
  powerups: { ...only('allowed used remainingInGame usedOnQuestion'), inventory: POWERUPS }, assignment: PLAYING,
};
const SUMMARY = {
  ...only('gameId mode packIds teacherPacks trial abandoned counted answered total correct wrong accuracy maxStreak avgMs durationMs perfect lives maxLives outOfQuestions maxTime powerupsUsed adventure daily review records finishedAt'),
  assignment: FINISH,
  earnings: only('answerCoins perfectCoins starCoins bossCoins bossGems dailyCoins answerXp completionXp homeworkCoins'),
  answers: { ...FACE, ...SOLVED, ...only('number powerup') },
};

const STOP = { ...only('id kind label map total answered status right gone'), packs: PACK };
/** Los de antes, con los campos de hoy (services/homework.js, toStudent): su tarjeta sigue enseñando la dificultad. */
const CLASSIC = { ...only('id groupId groupName title difficulty questionCount dueDay overdue closed repeatable withSounds status answered attempts bestCorrect bestPct total canPlay firstRewardPending'), packs: PACK };
const CARD = {
  ...only('id kind title groupName aloud lastAt again dueDay when extended minutes status closed next note withSounds chest canFix canRepeat noteText messageText fixed chestSaved'),
  stops: STOP, message: only('isNew'), homework: CLASSIC,
};

const BOARD = {
  ...only('cols col helps told done'),
  rows: { ...only('i start len clue cells done by tries removed word fact'), image: IMAGE, gift: only('clue letter word') },
  secret: only('len letters known guessed by triesLeft hidden word phrase'),
  sheets: { ...only('from to cut'), words: only('from len') },          // una palabra secreta de varias palabras: por dónde se parte. Solo longitudes
};
const CROSSWORD_END = { ...only('rows own helps told guessed first coinsCapped'), rewards: REWARDS, wallet: WALLET, assignment: FINISH };

export const PUBLIC_FIELDS = Object.freeze({
  // la agenda y el camino
  ...only('today messages ok'), cards: CARD, card: CARD, globes: only('groupId groupName stage flown'),
  notice: only('id kind title count dueDay minutes assignmentId coins code message'),       // el aviso (§16) o el de una partida ({ code, message })
  // la partida y el repaso
  ...only('serverTime'), game: GAME, question: QUESTION,
  result: { ...SOLVED, ...only('seq number questionId retry streak lifeLost clockDeltaMs clearedFromReview') },
  lastQuestion: { ...FACE, ...SOLVED, ...only('seq number') }, summary: SUMMARY, rewards: REWARDS, wallet: WALLET,
  // el crucigrama y dónde va en los deberes. `finished` es un sí o no en una partida y el objeto del final en el crucigrama
  finished: CROSSWORD_END,
  ...only('play puzzle kind map renewed coins'), board: BOARD, last: CROSSWORD_END, outcome: only('type status row cell'), assignment: PLAYING,
  // errores y avisos en tiempo real
  error: { ...only('code message'), details: only('reason field gameId mode homeworkId assignmentId taskId triesLeft') }, ...only('t assignmentId title groupName'),
});
const isPlain = (value) => value === null || typeof value !== 'object';
const isLoose = (value) => (Array.isArray(value) ? value.every(isLoose) : isPlain(value));
function pass(value, shape) {
  if (isLoose(value)) return value;
  if (shape === true) return undefined;                          // un objeto donde se esperaba un valor: no sale
  if (Array.isArray(value)) return value.map((item) => pass(item, shape)).filter((item) => item !== undefined);
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    const inner = Object.hasOwn(shape, key) ? shape[key] : /^\d+$/.test(key) ? shape['#'] : undefined;
    const kept = inner === undefined || child === undefined ? undefined : pass(child, inner);
    if (kept !== undefined) out[key] = kept;
  }
  return out;
}

/**
 * Todo lo que el servidor manda al alumno en los deberes nuevos pasa por aquí: cuerpos de respuesta, errores y mensajes en tiempo real.
 * Devuelve una copia solo con los campos de la lista; no cambia lo que recibe. Lo que falte en el original, falta: los campos que
 * tienen que ir siempre (aunque sea a null) los pone quien monta la respuesta.
 * @param {object} state el cuerpo entero de la respuesta (§7.3)
 */
export const publicAssignment = (state) => pass(state, PUBLIC_FIELDS);
