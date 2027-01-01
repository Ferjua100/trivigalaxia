// Contestar haciendo (docs/HACER.md): poner el reloj (`clock`) y pagar con monedas (`pay`). Lo que comparten el servidor, el cliente y las
// herramientas: qué respuesta vale, cómo se corrige, cómo se dice una hora o una cantidad y cómo se mueven las agujas. Módulo puro y sin
// dependencias: se sirve en /shared/hands.js. Los tipos, los tiempos y answerText() están en shared/formats.js, que se apoya en este.
//
// Dos cuentas para todo, siempre con enteros:
//   · una hora es una POSICIÓN: minutos desde las 12 (0 a 719; en el reloj digital de 24 horas, desde las 0:00, 0 a 1439). 5:20 = 320
//   · el dinero va en CÉNTIMOS: 3,40 € = 340. Una respuesta de pagar es la lista de piezas de la bandeja, de mayor a menor: [200, 100, 20, 20]
//
// Las preguntas llegan en dos formas y casi todo lo de aquí entiende las dos: la interna (como en content/hands-questions, con la respuesta)
// y la pública, con lo que necesita la pantalla en `hands` (publicHands). Lo que hace falta para explicar un fallo viaja solo al corregir (solutionOf).

export const HANDS_FORMATS = Object.freeze(['clock', 'pay']);
export const isHands = (q) => HANDS_FORMATS.includes(q?.t);

// ───────────────────────── cuántas salen (docs/HACER.md §6) ─────────────────────────

const HANDS_BLOCK = 10;
/** En una partida SOLO de planetas de contestar haciendo (Tictac y Hucha), 4 de cada 10 son de hacer. En las demás cuentan como un formato nuevo más. */
export const handsShare = (count) => Math.round(count * 0.4);
/** Ahí, cuántas pueden ser de unir, ordenar, escribir o tocar: 2 de cada 10 (al menos una), y siempre quedan 3 de cada 10 de elegir. */
export const handsCardCap = (count) => Math.max(0, Math.min(Math.max(1, Math.floor(count * 0.2)), count - handsShare(count) - Math.round(count * 0.3)));
/**
 * Preguntas que se sirven de una en una: ¿toca ya una de hacer? Va por tramos de 10 (el último, de las que queden), con su parte justa en cada
 * uno y en un sitio al azar. No van dos seguidas mientras quepan sueltas, ni tres nunca.
 * @param {string[]} types tipos de TODAS las que ya han salido  @param {number|null} [total] las de la partida (null = sin fin)
 * @param {number} [roll] un número al azar de [0, 1)
 */
export const wantsHands = (types, total = null, roll = Math.random()) => wantsOwn(types.map((t) => HANDS_FORMATS.includes(t)), total, roll);

/**
 * Lo mismo para cualquier planeta con 4 de cada 10 propias (también las de escuchar: docs/SONIDO.md §3).
 * @param {boolean[]} mine de TODAS las que ya han salido, cuáles eran de las suyas  @param {boolean} [crowded] ¿la última ya era de las que no van pegadas?
 */
export function wantsOwn(mine, total = null, roll = Math.random(), crowded = mine.at(-1)) {
  const at = mine.length % HANDS_BLOCK, start = mine.length - at;
  const size = Math.min(HANDS_BLOCK, (total ?? Infinity) - start), left = size - at;
  const need = handsShare(size) - mine.slice(start).filter(Boolean).length;
  if (need <= 0 || (mine.at(-1) && mine.at(-2))) return false;
  if (need > Math.ceil((left - 1) / 2)) return true; // si no, ya no cabrían sueltas las que faltan
  return !crowded && roll < need / left;
}

/** Esferas. `digital` va de 1:00 a 12:59 y `digital24`, de 0:00 a 23:59. */
export const CLOCK_FACES = Object.freeze({ numeros: 'Con números', romanos: 'Con números romanos', rayas: 'Sin números', digital: 'Digital', digital24: 'Digital de 24 horas' });
export const CLOCK_STEPS = Object.freeze([1, 5, 15, 30]);
/** Monedas y billetes que hay, en céntimos, de mayor a menor. */
export const MONEY = Object.freeze([20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]);
export const HANDS_LIMITS = Object.freeze({
  rights: 4,            // horas que valen a la vez
  kinds: 8,             // piezas distintas en un monedero
  pieces: 24,           // piezas en total: caben todas en la bandeja
  amount: 50000,
  shift: 12 * 60,       // «dentro de…»
  span: 24 * 60,
});

const NOTE_FROM = 500;  // desde aquí son billetes
const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : text);
const mod = (n, size) => ((n % size) + size) % size;
const plural = (n, one, many, unit = 1) => (n === unit ? one : many);
const listed = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`);

// ───────────────────────── horas ─────────────────────────

export const isDigital = (face) => face === 'digital' || face === 'digital24';
/** Cuántas posiciones tiene ese reloj: 720, o 1440 en el de 24 horas. */
export const spanOf = (face) => (face === 'digital24' ? 1440 : 720);
/** La esfera de una pregunta, interna o pública. */
export const faceOf = (q) => q?.face ?? q?.hands?.face ?? 'numeros';

/** «5:20» → 320. null si no es una hora de ese reloj: de 1:00 a 12:59 o, en el de 24, de 0:00 a 23:59, sin cero delante. */
export function parseTime(text, face = 'numeros') {
  const [, hour, minute] = /^(0|[1-9]\d?):([0-5]\d)$/.exec(typeof text === 'string' ? text : '') ?? [];
  if (hour === undefined) return null;
  const h = Number(hour), m = Number(minute);
  if (face === 'digital24') return h <= 23 ? h * 60 + m : null;
  return h >= 1 && h <= 12 ? (h % 12) * 60 + m : null;
}

const hourOf = (n) => Math.floor(mod(n, 720) / 60) || 12;
const nextHour = (n) => (hourOf(n) % 12) + 1;
const two = (n) => String(n).padStart(2, '0');

/** 320 → «5:20»; en el de 24 horas, 1055 → «17:35». */
export const timeDigits = (n, face = 'numeros') => `${face === 'digital24' ? Math.floor(mod(n, 1440) / 60) : hourOf(n)}:${two(mod(n, 60))}`;
/** Lo que enseña la pantalla de un reloj digital: el de 24 horas lleva siempre dos cifras («09:05»). @returns {[string, string]} */
export const clockDigits = (n, face) => [face === 'digital24' ? two(Math.floor(mod(n, 1440) / 60)) : String(hourOf(n)), two(mod(n, 60))];

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte',
  'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = { 30: 'treinta', 40: 'cuarenta', 50: 'cincuenta' };
const numberWords = (n) => UNITS[n] ?? (n % 10 ? `${TENS[n - (n % 10)]} y ${UNITS[n % 10]}` : TENS[n]);
const hourWords = (h) => (h === 1 ? 'la una' : `las ${UNITS[h]}`);
const QUARTERS = { 0: 'en punto', 15: 'y cuarto', 30: 'y media' };

/** Como se dice en España: «las cinco y veinte», «las cuatro menos cuarto», «la una en punto», «las tres y cuarenta y siete». */
export function timeWords(n) {
  const m = mod(n, 60), hour = hourWords(hourOf(n));
  if (QUARTERS[m]) return `${hour} ${QUARTERS[m]}`;
  if (m > 30 && m % 5 === 0) return `${hourWords(nextHour(n))} menos ${m === 45 ? 'cuarto' : numberWords(60 - m)}`;
  return `${hour} y ${numberWords(m)}`;
}

/** Una hora dentro de una frase: en palabras si el reloj es de agujas («las cinco y veinte») y en cifras si es digital («las 17:35», «la 1:20»). */
export function timeText(n, face = 'numeros') {
  if (!isDigital(face)) return timeWords(n);
  const digits = timeDigits(n, face);
  return `${digits.startsWith('1:') ? 'la' : 'las'} ${digits}`;
}

/** «50 minutos», «1 hora», «1 hora y 20 minutos». */
export function durationText(minutes) {
  const total = Math.abs(minutes), h = Math.floor(total / 60), m = total % 60;
  return [h && `${h} ${plural(h, 'hora', 'horas')}`, (m || !h) && `${m} ${plural(m, 'minuto', 'minutos')}`].filter(Boolean).join(' y ');
}

/** Dónde está la larga: «en el 4», «2 rayitas después del 4». */
export function longPlace(n) {
  const m = mod(n, 60), number = Math.floor(m / 5) || 12, past = m % 5;
  return past ? `${past} ${plural(past, 'rayita', 'rayitas')} después del ${number}` : `en el ${number}`;
}
/** Dónde está la corta: «en el 5» si es en punto; si no, «entre el 5 y el 6». */
export const shortPlace = (n) => (mod(n, 60) ? `entre el ${hourOf(n)} y el ${nextHour(n)}` : `en el ${hourOf(n)}`);

/**
 * Lo que se le dice, mientras juega, a quien no ve el reloj. Si decir la hora fuera la respuesta (`hands.say` = 'place'), se dice dónde está
 * cada aguja, que es lo mismo que ve quien mira; en uno digital, las cifras, que están a la vista.
 * @param {{ face: string, say: 'time'|'place' }} hands @param {number} n
 */
export function sayClock({ face, say }, n) {
  if (isDigital(face)) return timeDigits(n, face);
  return say === 'time' ? timeWords(n) : `larga ${longPlace(n)}, corta ${shortPlace(n)}`;
}

// ───────────────────────── agujas ─────────────────────────

/**
 * Medidas del reloj que se toca, en partes del radio de la esfera: dónde va el asa de cada aguja. Con `minRadius` píxeles o más, los dos blancos
 * de toque (`touch`) no se pisan ni con las agujas una encima de otra (las 12:00).
 */
export const DIAL = Object.freeze({ short: 0.5, long: 0.84, touch: 44, reach: 30, stem: 16, minRadius: 130 });

/** Grados de cada aguja desde las 12. Van engranadas: la corta avanza con los minutos. */
export const clockAngles = (n) => ({ short: mod(n, 720) / 2, long: mod(n, 60) * 6 });
/** Grados desde las 12, en el sentido del reloj, de un punto a (x, y) del centro (y hacia abajo, como en la pantalla). */
export const angleAt = (x, y) => mod((Math.atan2(x, -y) * 180) / Math.PI, 360);
/** La marca más cercana: ahí se imanta la aguja. */
export const snapClock = (turn, step, span = 720) => mod(Math.round(turn / step) * step, span);

/**
 * Arrastrar la larga: arrastra a la corta, y al pasar por las 12 cambia la hora. Se llama con cada movimiento del dedo.
 * @param {number} turn minutos sin imantar (al empezar a arrastrar, la posición) @param {number} angle dónde está el dedo
 * @returns {number} nuevo `turn`; la posición es snapClock(turn, step)
 */
export const dragLong = (turn, angle) => mod(turn + mod(angle / 6 - turn + 30, 60) - 30, 720);
/** Mover la corta, arrastrando o tocando un sitio de la esfera: salta de hora en hora y la larga no se mueve (ha dado vueltas enteras). */
export const placeShort = (n, angle) => mod(Math.round((angle * 2 - mod(n, 60)) / 60), 12) * 60 + mod(n, 60);
/** Tocar un sitio de la esfera con la larga elegida: cambia los minutos y se queda en la misma hora. */
export const tapLong = (n, angle, step) => mod(n, 720) - mod(n, 60) + mod(Math.round(angle / 6 / step) * step, 60);
/** Botones y flechas: la larga avanza o retrocede `minutes` (y cambia la hora al pasar por las 12); la corta, con ±60. */
export const turnClock = (n, minutes, span = 720) => mod(n + minutes, span);
/** Botones de un reloj digital: las horas y los minutos van por separado, y al dar la vuelta los minutos la hora no cambia. @param {'hour'|'minute'} part */
export function turnDigits(n, part, by, face) {
  const span = spanOf(face);
  return part === 'hour' ? mod(n + by * 60, span) : mod(n, span) - mod(n, 60) + mod(mod(n, 60) + by, 60);
}
/** De cuánto en cuánto van los botones de minutos de un reloj digital: con saltos de 1 hacen falta también los de 10. */
export const digitSteps = (step) => (step === 1 ? [1, 10] : [step]);
/** El camino más corto de una posición a otra, en minutos y con signo: para llevar las agujas hasta la buena. */
export const shortestTurn = (from, to, span = 720) => mod(to - from + span / 2, span) - span / 2;

/**
 * Qué aguja se ha cogido al poner el dedo, o null si se ha tocado la esfera. Manda el asa más cercana y, si no se toca ninguna, el palo.
 * @param {number} x @param {number} y desde el centro, en píxeles @param {number} radius el de la esfera, en píxeles
 * @returns {'short'|'long'|null}
 */
export function grabbedHand(n, x, y, radius) {
  const angles = clockAngles(n), near = [];
  for (const hand of ['long', 'short']) {
    const turn = (angles[hand] * Math.PI) / 180, ux = Math.sin(turn), uy = -Math.cos(turn), tip = DIAL[hand] * radius;
    const along = x * ux + y * uy, aside = Math.abs(x * uy - y * ux), toKnob = Math.hypot(x - ux * tip, y - uy * tip);
    if (toKnob <= DIAL.reach) near.push({ hand, rank: 0, far: toKnob });
    else if (along > DIAL.touch / 2 && along <= tip && aside <= DIAL.stem) near.push({ hand, rank: 1, far: toKnob });
  }
  return near.sort((a, b) => a.rank - b.rank || a.far - b.far)[0]?.hand ?? null;
}

// ───────────────────────── dinero ─────────────────────────

export const isNote = (value) => value >= NOTE_FROM;
export const sumOf = (list) => list.reduce((sum, value) => sum + value, 0);
const sorted = (list) => [...list].sort((a, b) => b - a);

/** 340 → «3,40 €», 500 → «5 €», 36 → «36 céntimos». */
export function moneyText(cents) {
  if (cents > 0 && cents < 100) return `${cents} ${plural(cents, 'céntimo', 'céntimos')}`;
  const euros = String(Math.floor(cents / 100)), rest = cents % 100;
  return `${rest ? `${euros},${two(rest)}` : euros} €`;
}
/** Lo que pone una pieza: «2 €», «50 cént.». */
export const pieceText = (value) => (value >= 100 ? `${value / 100} €` : `${value} cént.`);
const valueWords = (value) => (value >= 100 ? `${value / 100} ${plural(value, 'euro', 'euros', 100)}` : `${value} ${plural(value, 'céntimo', 'céntimos')}`);
/** Cómo se llama una pieza: «moneda de 2 euros», «billete de 5 euros»; con `count`, «2 monedas de 20 céntimos». */
export function pieceName(value, count) {
  const one = isNote(value) ? 'billete' : 'moneda';
  return `${count === undefined ? one : `${count} ${plural(count, one, `${one}s`)}`} de ${valueWords(value)}`;
}
/** Cuántas hay de cada, de mayor a menor. @returns {Array<[number, number]>} */
export function countPieces(list) {
  const counts = new Map();
  for (const value of sorted(list)) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts];
}
/** «2 € + 1 € + 2 × 20 cént.» */
export const piecesText = (list) => countPieces(list).map(([value, n]) => (n > 1 ? `${n} × ${pieceText(value)}` : pieceText(value))).join(' + ');
/** «4 monedas», «1 billete» o, si hay de las dos cosas, «3 piezas». */
export function piecesNoun(list) {
  const notes = list.filter(isNote).length;
  const word = notes === 0 ? 'moneda' : notes === list.length ? 'billete' : 'pieza';
  return `${list.length} ${plural(list.length, word, `${word}s`)}`;
}
/** Lo que se le dice a quien no ve la bandeja. El total, solo si también se ve en la pantalla (`hands.total`). */
export function sayTray(list, { total = false } = {}) {
  if (!list.length) return 'La bandeja está vacía.';
  return `En la bandeja: ${listed(countPieces(list).map(([value, n]) => pieceName(value, n)))}.${total ? ` En total, ${moneyText(sumOf(list))}.` : ''}`;
}

/** «2x2e+1e+3x20c» → [[200, 2], [100, 1], [20, 3]], de mayor a menor. null si no se entiende. Es la misma forma que la de los dibujos `dinero:`. */
export function parsePurse(text) {
  if (typeof text !== 'string') return null;
  const counts = new Map();
  for (const part of text.split('+')) {
    const [, n = '1', amount, unit] = /^(?:([1-9]\d?)x)?([1-9]\d{0,2})([ce])$/.exec(part) ?? [];
    const value = Number(amount) * (unit === 'e' ? 100 : 1);
    if (!MONEY.includes(value) || (unit === 'c' && value >= 100)) return null;
    counts.set(value, (counts.get(value) ?? 0) + Number(n));
  }
  return [...counts].sort((a, b) => b[0] - a[0]);
}
/** El monedero de una pregunta, interna o pública. @returns {Array<[number, number]>} */
export const purseOf = (q) => q?.hands?.purse ?? parsePurse(q?.purse) ?? [];
const pursePieces = (purse) => purse.flatMap(([value, n]) => Array(n).fill(value));

/**
 * La mejor forma de juntar una cantidad con lo que hay: con las menos piezas o, si se pide, con `exact` justas. A igualdad, la de piezas más grandes.
 * @returns {number[]|null} de mayor a menor
 */
export function bestPayment(amount, purse, exact = null) {
  const money = [0], pieces = [0]; // lo que queda desde cada puesto en adelante
  for (const [value, n] of [...purse].reverse()) { money.unshift(money[0] + value * n); pieces.unshift(pieces[0] + n); }
  let best = null;
  const used = [];
  (function go(i, rest) {
    if (best && (exact !== null || used.length >= best.length)) return;
    if (rest === 0) { if (exact === null || used.length === exact) best = [...used]; return; }
    if (i === purse.length || money[i] < rest) return;
    const [value, n] = purse[i], least = used.length + Math.ceil(rest / value);
    if (exact !== null ? least > exact || used.length + pieces[i] < exact : best && least >= best.length) return;
    for (let take = Math.min(n, Math.floor(rest / value)); take >= 0; take -= 1) {
      for (let k = 0; k < take; k += 1) used.push(value);
      go(i + 1, rest - take * value);
      used.length -= take;
    }
  }(0, amount));
  return best;
}
/** De cuántas maneras se puede juntar esa cantidad (sin contar el orden). */
export function countPayments(amount, purse) {
  let ways = new Map([[0, 1]]);
  for (const [value, n] of purse) {
    const next = new Map();
    for (const [sum, many] of ways) for (let k = 0; k <= n && sum + k * value <= amount; k += 1) next.set(sum + k * value, (next.get(sum + k * value) ?? 0) + many);
    ways = next;
  }
  return ways.get(amount) ?? 0;
}

/** Lo que incumple un pago que suma lo que toca: 'pieces', 'same', 'fewest', o null si vale. `least` = las menos piezas posibles. */
function brokenRule({ pieces, same, fewest }, list, least) {
  if (pieces && list.length !== pieces) return 'pieces';
  if (same && (list.length < 2 || list.some((value) => value !== list[0]))) return 'same';
  return fewest && list.length > least ? 'fewest' : null;
}

/** Una forma buena de pagar, que es la que se enseña: la de menos piezas de las que cumplen lo pedido. null si no la hay. */
export function goodPayment(q) {
  const purse = purseOf(q), { a: amount, pieces, same } = q;
  if (!same) return bestPayment(amount, purse, pieces ?? null);
  for (const [value, n] of purse) {
    const count = amount / value;
    if (Number.isInteger(count) && count >= 2 && count <= n && (!pieces || count === pieces)) return Array(count).fill(value);
  }
  return null;
}

// ───────────────────────── la pregunta y su respuesta ─────────────────────────

/** Campos propios en el contenido, además de id, d, t, q, x, img y alt. Todos hacen falta para corregir: van enteros en las copias (deberes). */
export const HANDS_KEYS = Object.freeze({
  clock: Object.freeze(['a', 'face', 'step', 'from', 'base', 'shift']),
  pay: Object.freeze(['a', 'purse', 'pieces', 'same', 'fewest', 'cost', 'paid']),
});
const DEFAULT_STEP = 5;

/** ¿Se ve la suma de la bandeja mientras se juega? En Fácil y Media. En las demás, sumar es parte de la pregunta. @param {number} d dificultad */
export const showsTotal = (d) => d <= 2;

/**
 * El campo `hands` de la pregunta pública: lo que hace falta para jugar y nada que diga la respuesta.
 * @param {object} q pregunta interna
 * @returns {{ face: string, step: number, from: number, say: 'time'|'place' }|{ purse: Array<[number, number]>, total: boolean }}
 */
export function publicHands(q) {
  if (q.t === 'pay') return { purse: purseOf(q), total: showsTotal(q.d) };
  const face = faceOf(q);
  // Si hay que echar cuentas (`base`), decir la hora que se va poniendo no es decir la respuesta.
  return { face, step: q.step ?? DEFAULT_STEP, from: parseTime(q.from, face) ?? 0, say: q.base ? 'time' : 'place' };
}

/** La respuesta buena, con la forma de una respuesta: las posiciones que valen o una forma buena de pagar. @param {object} q pregunta interna */
export const rightHands = (q) => (q.t === 'pay' ? goodPayment(q) ?? [] : [q.a].flat().map((time) => parseTime(time, faceOf(q))));

/** ¿Tiene la pinta de una respuesta de estas, de la pregunta que sea? Para la puerta de la API; lo demás lo mira isHandsAnswer. */
export const looksLikeHands = (answer) => (Number.isInteger(answer) && answer >= 0 && answer < HANDS_LIMITS.span)
  || (Array.isArray(answer) && answer.length <= HANDS_LIMITS.pieces && answer.every((value) => MONEY.includes(value)));

/** ¿Se puede contestar eso a esta pregunta? Una marca de ese reloj, o piezas que están en ese monedero. @param {object} q interna o pública */
export function isHandsAnswer(q, answer) {
  if (!looksLikeHands(answer) || Array.isArray(answer) !== (q.t === 'pay')) return false;
  if (q.t === 'clock') return answer < spanOf(faceOf(q)) && answer % (q.step ?? q.hands?.step ?? DEFAULT_STEP) === 0;
  const have = new Map(purseOf(q));
  return countPieces(answer).every(([value, n]) => n <= (have.get(value) ?? 0));
}
/** La respuesta como se guarda: las piezas de mayor a menor. Con la bandeja vacía, null: es no haber contestado. */
export const cleanHands = (answer) => (Array.isArray(answer) ? (answer.length ? sorted(answer) : null) : answer ?? null);

/** ¿Vale? Una hora, solo si es exacta; un pago, cualquiera que cumpla lo pedido. @param {object} q pregunta interna @param {any} answer ya comprobada */
export function isHandsRight(q, answer) {
  if (answer === null || answer === undefined) return false;
  if (q.t === 'clock') return rightHands(q).includes(answer);
  return sumOf(answer) === q.a && !brokenRule(q, answer, q.fewest ? goodPayment(q)?.length : 0);
}

/**
 * Lo que viaja al corregir, y nunca antes, en `texts`: con ello la pantalla explica el fallo (handsVerdict) sin saber nada más.
 * @param {object} q pregunta interna
 */
export function solutionOf(q) {
  const right = rightHands(q);
  if (q.t === 'clock') return { t: 'clock', face: faceOf(q), right, ...(q.base && { base: parseTime(q.base, 'digital24') % spanOf(faceOf(q)), shift: q.shift ?? 0 }) };
  return {
    t: 'pay', amount: q.a, way: right, ...(q.pieces && { pieces: q.pieces }), ...(q.same && { same: true }), ...(q.fewest && { fewest: right.length }), ...(q.cost && { cost: q.cost, paid: q.paid }),
  };
}

/**
 * La respuesta en palabras: «Las cinco y veinte», «Las 17:35», «3,40 € (2 € + 1 € + 2 × 20 cént.)». La usa answerText().
 * @param {object} q interna o pública @param {number|number[]} answer una posición, varias que valen, o piezas
 */
export function handsText(q, answer) {
  if (answer === null || answer === undefined) return '';
  if (q.t === 'clock') return capital([answer].flat().map((n) => timeText(n, faceOf(q))).join(' o '));
  if (!answer.length) return '';
  return `${moneyText(sumOf(answer))}${answer.length > 1 ? ` (${piecesText(answer)})` : ''}`;
}

// ───────────────────────── la corrección en palabras ─────────────────────────

/** De las que valen, la que queda más cerca de la que se ha puesto: hasta ahí van las agujas al corregir. */
export function nearestRight({ right, face }, answer) {
  const far = (n) => Math.abs(shortestTurn(answer ?? 0, n, spanOf(face)));
  return [...right].sort((a, b) => far(a) - far(b))[0];
}

/** El fallo típico que explica lo que ha puesto, o null. El orden importa: de lo más concreto a lo más general. */
function clockSlip({ face, right, base, shift }, answer) {
  if (right.length !== 1) return null;
  const [good] = right, span = spanOf(face), minutes = mod(good, 60), put = mod(answer, 60), hours = Math.floor(good / 60), putHours = Math.floor(answer / 60);
  const apart = Math.abs(shortestTurn(answer, good, span));
  if (base !== undefined && answer === base) return 'still';
  if (base !== undefined && answer === mod(base - shift, span)) return 'back';
  if (span === 1440 && apart === 720) return 'half-day';
  // Las agujas cambiadas: la larga donde iba la corta (las 5 → 25 minutos) y la corta donde iba la larga (el 4 → las 4).
  if (!isDigital(face) && apart >= 50 && Math.floor(put / 5) === hours % 12 && [Math.floor(minutes / 5), Math.ceil(minutes / 5)].some((mark) => mark % 12 === putHours % 12)) return 'swap';
  // «Y diez» con la larga en el 10.
  if (!isDigital(face) && minutes >= 1 && minutes <= 12 && put === mod(minutes * 5, 60) && putHours === hours) return 'number';
  // «Menos cuarto» por «y cuarto», y al revés.
  if (minutes > 30 && answer === mod(good + 2 * (60 - minutes), span)) return 'past';
  if (minutes > 0 && minutes < 30 && answer === mod(good - 2 * minutes, span)) return 'to';
  if (put === minutes) return 'hour';
  return putHours === hours ? 'minutes' : null;
}

function clockHint(slip, { face, right: [good], shift }, answer) {
  const digital = isDigital(face), later = shift >= 0;
  switch (slip) {
    case 'still': return `Esa es la hora del principio. Tenía que ser ${durationText(shift)} ${later ? 'después' : 'antes'}.`;
    case 'back': return `Has ido hacia ${later ? 'atrás' : 'delante'}. Tenía que ser ${durationText(shift)} ${later ? 'después' : 'antes'}.`;
    case 'half-day':
      if (Math.floor(good / 60) % 12 === 0) return good < 720 ? 'A medianoche el reloj marca 0. Las 12 son al mediodía.' : 'Al mediodía el reloj marca 12. El 0 es a medianoche.';
      return good >= 720 ? 'Esa es la de la mañana. Desde la una de la tarde se suman 12 horas.' : 'Esa es la de la tarde. Por la mañana no se suman 12 horas.';
    case 'swap': return 'Has cambiado las agujas. La corta es la de las horas; la larga, la de los minutos.';
    case 'number': return `Con la larga ${longPlace(answer)} son ${mod(answer, 60) || 60} minutos: de un número al siguiente van 5.`;
    case 'past': return `Todavía no ${plural(nextHour(good), 'es', 'son')} ${hourWords(nextHour(good))}: ${plural(mod(good, 60), 'falta', 'faltan', 59)} ${durationText(60 - mod(good, 60))}.`;
    case 'to': return `Ya ${plural(mod(good, 60), 'ha', 'han')} pasado ${durationText(mod(good, 60))} de ${hourWords(hourOf(good))}.`;
    case 'hour': return digital ? 'Los minutos están bien. Fíjate en la hora.' : `La larga está bien. La corta va ${shortPlace(good)}.`;
    case 'minutes': return digital ? 'La hora está bien. Fíjate en los minutos.' : `La hora está bien. La larga va ${longPlace(good)}.`;
    default: return '';
  }
}

const isTenfold = (a, b) => a > 0 && b > 0 && (a === b * 10 || b === a * 10);
const isOne = (cents) => cents === 1 || cents === 100; // «1 céntimo» y «1 €» van en singular

function paySlip(solution, list) {
  const { amount, cost, paid, fewest } = solution, sum = sumOf(list);
  if (sum === amount) return brokenRule(solution, list, fewest);
  if (sum === cost) return 'cost';
  if (sum === paid) return 'paid';
  if (sum * 100 === amount || sum === amount * 100) return 'units';
  if (list.length > 2 && (list.length * 100 === amount || list.length === amount)) return 'count';
  // 3,04 € por 3,40 €
  return amount > 100 && Math.floor(sum / 100) === Math.floor(amount / 100) && isTenfold(sum % 100, amount % 100) ? 'tenths' : null;
}

function payHint(slip, { amount, pieces, fewest, paid }) {
  const euros = Math.floor(amount / 100);
  switch (slip) {
    case 'pieces': return `Tenían que ser ${pieces}.`;
    case 'same': return 'Tenían que ser varias y todas iguales.';
    case 'fewest': return `Se puede con ${fewest}.`;
    case 'cost': return `Eso es lo que cuesta. El cambio es lo que sobra de ${moneyText(paid)}.`;
    case 'paid': return 'Eso es lo que te han dado. El cambio es solo lo que sobra.';
    case 'units': return amount >= 100 ? 'Eran euros, no céntimos.' : 'Eran céntimos, no euros.';
    case 'count': return 'No cuentes las piezas: cada una vale lo que pone.';
    case 'tenths': return `${moneyText(amount)} ${plural(euros, 'es', 'son')} ${valueWords(euros * 100)} y ${valueWords(amount % 100)}.`;
    default: return '';
  }
}

/** «Faltan 36 céntimos», «Sobra 1 €». */
function gapText(amount, sum) {
  const gap = Math.abs(amount - sum), verb = sum < amount ? 'Falta' : 'Sobra';
  return `${verb}${isOne(gap) ? '' : 'n'} ${moneyText(gap)}`;
}

/**
 * Qué se dice al corregir.
 * @param {object} solution lo que ha llegado en `texts` (solutionOf) @param {number|number[]|null} answer la suya; null = sin contestar
 * @returns {{ right: boolean, slip: string|null, text: string, hint: string, good: string }} `text` = qué ha puesto; `hint` = el fallo típico, si se
 *          reconoce; `good` = cómo era (vacío si ha acertado). Se enseñan en ese orden
 */
export function handsVerdict(solution, answer) {
  const none = answer === null || answer === undefined;
  if (solution.t === 'clock') {
    const { right, face } = solution, names = right.map((n) => timeText(n, face));
    if (right.includes(answer)) return { right: true, slip: null, text: `¡Eso es! ${capital(timeText(answer, face))}.`, hint: '', good: '' };
    const slip = none ? null : clockSlip(solution, answer);
    return {
      right: false, slip, text: none ? '' : `Has puesto ${timeText(answer, face)}.`, hint: slip ? clockHint(slip, solution, answer) : '',
      good: `${names.length > 1 ? 'Valían' : names[0].startsWith('la ') ? 'Era' : 'Eran'} ${names.join(' o ')}.`,
    };
  }
  const { amount, way } = solution, good = way.length ? `Una forma buena: ${piecesText(way)}.`.replace('..', '.') : '';
  if (none) return { right: false, slip: null, text: `${isOne(amount) ? 'Era' : 'Eran'} ${moneyText(amount)}.`, hint: '', good };
  const sum = sumOf(answer), slip = paySlip(solution, answer);
  if (sum === amount && !slip) return { right: true, slip: null, text: `¡Eso es! ${capital(moneyText(sum))}, justo.`, hint: '', good: '' };
  const text = sum === amount ? `Has puesto ${moneyText(sum)}, que es lo justo, pero con ${piecesNoun(answer)}.` : `Has puesto ${moneyText(sum)}. ${gapText(amount, sum)}.`;
  return { right: false, slip, text, hint: payHint(slip, solution), good };
}

// ───────────────────────── lo que ha contestado una clase ─────────────────────────

/**
 * Reparto de las respuestas, de la más repetida a la que menos y nunca de quién: las horas puestas, o las cantidades pagadas (da igual con qué
 * piezas). Vale en la pizarra, en los informes y en los deberes.
 * @param {object} q pregunta interna @param {Array<number|number[]|null>} answers
 * @returns {{ kind: 'hands', hands: Array<{ value: number, text: string, right: boolean, count: number }>, none: number }}
 *          `value` = la posición o los céntimos
 */
export function handsTally(q, answers) {
  const groups = new Map(), given = answers.filter((answer) => answer !== null && answer !== undefined);
  for (const answer of given) {
    const right = isHandsRight(q, answer), value = q.t === 'pay' ? sumOf(answer) : answer, key = `${value}|${right}`;
    const text = q.t === 'clock' ? handsText(q, value) : `${moneyText(value)}${value === q.a && !right ? ', con otras piezas' : ''}`;
    const entry = groups.get(key) ?? { value, text, right, count: 0 };
    entry.count += 1;
    groups.set(key, entry);
  }
  return { kind: 'hands', hands: [...groups.values()].sort((a, b) => b.count - a.count || Number(b.right) - Number(a.right) || a.value - b.value), none: answers.length - given.length };
}

// ───────────────────────── comprobar una pregunta ─────────────────────────

const isAmount = (value) => Number.isInteger(value) && value >= 1 && value <= HANDS_LIMITS.amount;
const isFlag = (value) => value === undefined || value === true;

/**
 * Errores de FORMA de una pregunta interna: con ellos no se puede ni jugar. Los suma formatErrors(). @returns {Array<{ field: string, message: string }>}
 */
export function handsErrors(q) {
  const errors = [], E = (field, message) => errors.push({ field, message });
  if (q.t === 'clock') clockErrors(q, E); else payErrors(q, E);
  return errors;
}

function clockErrors(q, E) {
  const face = q.face ?? 'numeros', step = q.step ?? DEFAULT_STEP;
  if (!Object.hasOwn(CLOCK_FACES, face)) return E('face', `La esfera es una de estas: ${Object.keys(CLOCK_FACES).join(', ')}.`);
  if (!CLOCK_STEPS.includes(step)) return E('step', `Los saltos son de ${CLOCK_STEPS.join(', ')} minutos.`);
  const range = face === 'digital24' ? 'de 0:00 a 23:59' : 'de 1:00 a 12:59';
  const place = (field, text) => {
    const n = parseTime(text, face);
    if (n === null) E(field, `«${text}» no es una hora de ese reloj: van ${range}, sin cero delante.`);
    else if (n % step) E(field, `A las ${text} no se llega con saltos de ${step} minutos.`);
    return n;
  };
  const from = q.from === undefined ? 0 : place('from', q.from);
  if (!Array.isArray(q.a) || !q.a.length || q.a.length > HANDS_LIMITS.rights) return E('a', `Hace falta una lista con las horas que valen (de 1 a ${HANDS_LIMITS.rights}).`);
  const right = q.a.map((text) => place('a', text));
  if (new Set(right).size !== right.length) E('a', 'Hay horas repetidas.');
  if (right.includes(from)) E('from', `El reloj ya empieza a las ${timeDigits(from, face)}, que es la respuesta: pon otra hora en "from".`);
  if ((q.base === undefined) !== (q.shift === undefined)) return E('shift', '"base" y "shift" van juntos.');
  if (q.base === undefined) return undefined;
  const base = parseTime(q.base, 'digital24');
  if (base === null) return E('base', `«${q.base}» no es una hora: van de 0:00 a 23:59, sin cero delante.`);
  if (!Number.isInteger(q.shift) || !q.shift || Math.abs(q.shift) > HANDS_LIMITS.shift) return E('shift', 'Los minutos que pasan son un entero, con el menos delante si se va hacia atrás.');
  if (right.length !== 1 || right[0] !== mod(base + q.shift, spanOf(face))) E('a', `Las cuentas no salen: ${q.base} y ${q.shift} minutos son las ${timeDigits(base + q.shift, face)}.`);
  return undefined;
}

function payErrors(q, E) {
  const purse = parsePurse(q.purse), { kinds, pieces: most } = HANDS_LIMITS;
  if (!purse) return E('purse', 'El monedero se escribe así: «2x2e+1e+3x20c», con monedas y billetes que existan.');
  const total = pursePieces(purse).length;
  if (purse.length > kinds) E('purse', `Caben ${kinds} monedas y billetes distintos (hay ${purse.length}).`);
  if (total > most) E('purse', `Caben ${most} piezas (hay ${total}).`);
  if (!isAmount(q.a)) return E('a', `La cantidad va en céntimos, de 1 a ${HANDS_LIMITS.amount}: 3,40 € es 340.`);
  if (q.pieces !== undefined && !(Number.isInteger(q.pieces) && q.pieces >= 1 && q.pieces <= most)) return E('pieces', 'El número de piezas no vale.');
  if (!isFlag(q.same) || !isFlag(q.fewest)) return E('same', '"same" y "fewest" son true, o no se ponen.');
  if (q.fewest && (q.pieces || q.same)) return E('fewest', '«Las menos piezas» no se junta con un número de piezas ni con piezas iguales.');
  if ((q.cost === undefined) !== (q.paid === undefined)) return E('cost', '"cost" y "paid" van juntos: lo que cuesta y lo que te dan.');
  if (q.cost !== undefined && (!isAmount(q.cost) || !isAmount(q.paid) || q.paid - q.cost !== q.a)) return E('cost', 'Las cuentas no salen: "a" es lo que sobra de "paid" al quitar "cost".');
  if (total <= most && !goodPayment(q)) E('purse', 'Con ese monedero no se puede hacer lo que se pide.');
  return undefined;
}

const IMAGE_TIME = /^reloj(?:-digital)?:(\d{1,2}):(\d\d)(?::|$)/;
/** Cantidades mal escritas: «3.40 €», «3,4 €», «3€». */
const BAD_MONEY = /\d\.\d{1,2}(?!\d)\s*€|\d,\d(?!\d)\s*€|\d€|€\s*\d/;

/**
 * Lo que tiene que cumplir además una pregunta del juego, ya bien formada: que no sea trivial y que cuadre con su dibujo.
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function handsQuestionErrors(q) {
  const errors = [], warnings = [], E = (m) => errors.push(m), W = (m) => warnings.push(m);
  for (const field of ['q', 'x']) if (BAD_MONEY.test(q[field] ?? '')) E(`"${field}": el dinero se escribe «3,40 €» o «3 €»`);
  if (q.t === 'clock') {
    const face = faceOf(q), step = q.step ?? DEFAULT_STEP, right = rightHands(q);
    if (q.d === 1 && step === 1) E('"step": en Fácil las agujas van de 5 en 5 minutos o más');
    const [, h, m] = IMAGE_TIME.exec(q.img ?? '') ?? [];
    if (h !== undefined) {
      const drawn = (Number(h) * 60 + Number(m)) % 720, meant = (q.base ? parseTime(q.base, 'digital24') : right[0]) % 720;
      if (drawn !== meant) E(`"img": el reloj del dibujo marca las ${h}:${m} y no cuadra con ${q.base ? `"base" (${q.base})` : `"a" (${q.a[0]})`}`);
    }
    if (q.img?.startsWith('reloj:') && isDigital(face) && !q.base && [timeDigits(right[0], face), timeDigits(right[0]), timeWords(right[0])].some((text) => q.alt?.toLowerCase().includes(text))) W('el "alt" dice la hora: di dónde está cada aguja');
    if (step === 1 && right.every((n) => n % 5 === 0) && q.d < 3) W('"step" es 1 y la respuesta va de 5 en 5');
    return { errors, warnings };
  }
  const purse = purseOf(q), all = pursePieces(purse), least = bestPayment(q.a, purse).length;
  if (q.d === 1 && q.a > 100 && q.a % 100) W('en Fácil, mejor euros enteros o solo céntimos');
  if (sumOf(all) === q.a) E('"purse": la respuesta es vaciar el monedero; pon piezas de más');
  if (least === 1 && !q.pieces && !q.same) {
    if (q.d === 1 || q.cost) W(`se contesta con una sola pieza (${pieceName(q.a)})`);
    else E(`"purse": se contesta con una sola pieza (${pieceName(q.a)}); quítala`);
  }
  if (q.fewest && countPayments(q.a, purse) < 2) E('"purse": solo hay una forma de pagar, así que «las menos piezas» no pide nada');
  if (purse.length < 2 && !q.pieces) E('"purse": con un solo tipo de pieza no hay nada que elegir');
  return { errors, warnings };
}
