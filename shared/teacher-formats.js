// Poner el reloj y pagar, escritos por un profe (docs/HACER.md §11). Lo que en el contenido del juego es obligatorio o tiene una forma fija, aquí se
// entiende como lo escribe una persona («16:35», «3,40 €») y, si falta, se pone solo: la esfera, el salto, dónde empieza el reloj y el monedero.
// Lo usan el servidor al guardar y al importar, y el editor para la vista previa: los dos llegan a lo mismo. Módulo puro: /shared/teacher-formats.js.
//
//   tidyHands(q)          lo escrito → { value, errors }: `value`, los campos propios ya como los guarda el juego (HANDS_KEYS), o null si hay fallos
//   handsAdvice(q)        consejos que no impiden guardar, con la pregunta ya ordenada
//   readHour, readMoney, readPurse, purseText, autoPurse       cada cosa por separado
//
// En las cantidades, un número son CÉNTIMOS (340) y un texto son EUROS («3,40»). Un campo vacío ('', null o []) es un campo que no está.
import {
  CLOCK_FACES, CLOCK_STEPS, HANDS_LIMITS, MONEY, bestPayment, countPayments, durationText, goodPayment, handsErrors, isDigital, moneyText, parsePurse, parseTime, piecesNoun, spanOf, sumOf, timeDigits, timeText,
} from './hands.js';

const mod = (n, size) => ((n % size) + size) % size;
const isBlank = (value) => value === undefined || value === null || value === '' || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.every(isBlank));
const isShort = (value) => typeof value === 'string' && value.length <= 200;
const wordsOf = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
const shown = (value) => `«${String(typeof value === 'object' ? '' : value).slice(0, 40)}»`;

// ───────────────────────── leer lo que se escribe ─────────────────────────

/** «16:35», «09:05», «16.35», «16h35», «16:35:00» (así lo guardan algunas hojas de cálculo) o «16» → minutos desde las 0:00. null si no es una hora. */
export function readHour(text) {
  if (!isShort(text)) return null;
  const [, hour, minute = '00'] = /^(\d{1,2})(?:\s*[:.,h]\s*([0-5]\d)(?::00)?)?\s*h?\.?$/i.exec(text.trim()) ?? [];
  return hour === undefined || Number(hour) > 23 ? null : Number(hour) * 60 + Number(minute);
}

/** 340 → 340; «3,40», «3.4», «3 €» → 340 y 300; «50 céntimos», «50 c» → 50. null si no es dinero. */
export function readMoney(value) {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 ? value : null;
  if (!isShort(value)) return null;
  const [, whole, decimals = '', unit = ''] = /^(\d{1,5})(?:[.,](\d{1,2}))?(euros?|eur|€|e|centimos?|cents?|cts?|c)?\.?$/.exec(value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s]/g, '').replace(/^€(.+)$/, '$1€')) ?? [];
  if (whole === undefined) return null;
  if (unit.startsWith('c')) return decimals ? null : Number(whole) || null;
  return Number(whole) * 100 + Number(decimals.padEnd(2, '0')) || null;
}

/** Un monedero: «2x2e+1e+3x20c» (como en el juego), «2 de 2 €, 1 de 1 €, 3 de 20 c» o [[200, 2], [100, 1]]. @returns {Array<[number, number]>|null} de mayor a menor */
export function readPurse(value) {
  const counts = new Map(), add = (piece, n) => { counts.set(piece, (counts.get(piece) ?? 0) + n); return true; };
  if (Array.isArray(value)) {
    if (value.length > MONEY.length || !value.every((row) => Array.isArray(row) && row.length === 2 && MONEY.includes(row[0]) && Number.isInteger(row[1]) && row[1] >= 0 && row[1] <= 99)) return null;
    for (const [piece, n] of value) if (n) add(piece, n);
  } else {
    if (!isShort(value)) return null;
    const exact = parsePurse(value.trim());
    if (exact) return exact;
    const ok = value.split(/\s*(?:[+,;]|\sy\s)\s*/).filter(Boolean).every((part) => {
      const [, n = '1', piece] = /^(?:(\d{1,2})\s*(?:x|×|\*|de|(?:monedas?|billetes?)(?:\s+de)?)\s*)?(\d.*)$/i.exec(part.trim()) ?? [];
      const cents = /[ec€]/i.test(piece ?? '') ? readMoney(piece) : null;   // «3 de 20» no dice si son euros o céntimos
      return MONEY.includes(cents) && Number(n) > 0 && add(cents, Number(n));
    });
    if (!ok) return null;
  }
  return counts.size ? [...counts].sort((a, b) => b[0] - a[0]) : null;
}
/** [[200, 2], [100, 1], [20, 3]] → «2x2e+1e+3x20c», que es como se guarda. */
export const purseText = (purse) => purse.map(([piece, n]) => `${n > 1 ? `${n}x` : ''}${piece >= 100 ? `${piece / 100}e` : `${piece}c`}`).join('+');

const FACE_WORDS = new Map(Object.entries({
  numeros: 'numeros', connumeros: 'numeros', agujas: 'numeros', deagujas: 'numeros', analogico: 'numeros', normal: 'numeros',
  romanos: 'romanos', numerosromanos: 'romanos', connumerosromanos: 'romanos', rayas: 'rayas', sinnumeros: 'rayas',
  digital: 'digital', digital12: 'digital', digitalde12horas: 'digital', digital24: 'digital24', digital24h: 'digital24', digital24horas: 'digital24', digitalde24horas: 'digital24', 24: 'digital24', '24h': 'digital24', '24horas': 'digital24', de24horas: 'digital24',
}));
const readFace = (value) => (isShort(value) || typeof value === 'number' ? FACE_WORDS.get(wordsOf(String(value))) ?? null : null);

/** Un entero con signo, suelto o con su palabra detrás: 50, «-20», «50 minutos», «5 monedas». */
function readWhole(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  const [, sign, digits] = (isShort(value) && /^\s*([+−-]?)\s*(\d{1,4})\s*[\p{L}.]*\s*$/u.exec(value)) || [];
  return digits === undefined ? null : Number(digits) * (sign && sign !== '+' ? -1 : 1);
}
/** true, false (o vacío) o null si no es ni una cosa ni la otra. */
const readFlag = (value) => (isBlank(value) || value === false ? false : value === true ? true : null);

// ───────────────────────── poner el reloj ─────────────────────────

/** Dónde empieza el reloj si no se dice: a las 12:00 y, si esa es la respuesta, en otro sitio lejos de ella. */
const STARTS = [0, 360, 180, 540, 60];

function tidyClock(raw, E) {
  const face = isBlank(raw.face) ? 'numeros' : readFace(raw.face);
  if (!face) { E('face', `Ese reloj no lo tenemos. Elige uno de estos: ${Object.values(CLOCK_FACES).map((name) => name.toLowerCase()).join(', ')}.`); return null; }
  const span = spanOf(face), say = (n) => timeText(n, isDigital(face) ? face : 'digital');
  const NOT_HOUR = 'Escríbela así: 16:35.';

  // «Dentro de…» y «hace…»: con la hora de salida y lo que pasa, la respuesta se calcula sola.
  const counts = !isBlank(raw.base) || !isBlank(raw.shift);
  const base = readHour(raw.base), shift = readWhole(raw.shift);
  if (counts && isBlank(raw.base)) E('base', 'Falta la hora desde la que se cuenta. Escríbela así: 16:35.');
  else if (counts && base === null) E('base', `${shown(raw.base)} no es una hora. ${NOT_HOUR}`);
  if (counts && isBlank(raw.shift)) E('shift', 'Faltan los minutos que pasan: 50, o -20 si se va hacia atrás.');
  else if (counts && (!shift || Math.abs(shift) > HANDS_LIMITS.shift)) E('shift', `Los minutos que pasan van de 1 a ${HANDS_LIMITS.shift}, con un menos delante si se va hacia atrás: 50, -20.`);
  const start = counts && base !== null ? base % span : null, end = start !== null && shift && Math.abs(shift) <= HANDS_LIMITS.shift ? mod(base + shift, span) : null;

  const right = [];
  const given = isBlank(raw.a) ? [] : [raw.a].flat();
  if (given.length > HANDS_LIMITS.rights * 2) E('a', `Pueden valer hasta ${HANDS_LIMITS.rights} horas.`);
  else {
    given.forEach((text, i) => {
      if (isBlank(text)) return;
      const n = readHour(text);
      if (n === null) E(Array.isArray(raw.a) ? `a[${i}]` : 'a', `${shown(text)} no es una hora. ${NOT_HOUR}`);
      else if (!right.includes(n % span)) right.push(n % span);
    });
    if (right.length > HANDS_LIMITS.rights) E('a', `Pueden valer hasta ${HANDS_LIMITS.rights} horas.`);
  }
  if (!given.length && end !== null) right.push(end);
  else if (!given.length && !counts) E('a', 'Falta la hora que hay que poner. Escríbela así: 16:35.');
  else if (end !== null && right.length && (right.length > 1 || right[0] !== end)) {
    E('a', `Las cuentas no salen: ${say(start)} ${shift > 0 ? 'más' : 'menos'} ${durationText(shift)} son ${say(end)}. Cambia la hora o déjala vacía y se calcula sola.`);
  }

  const from = isBlank(raw.from) ? null : readHour(raw.from);
  if (!isBlank(raw.from) && from === null) E('from', `${shown(raw.from)} no es una hora. ${NOT_HOUR}`);
  const placed = [...right, ...(from === null ? [] : [from % span])];
  const reach = (step) => placed.every((n) => n % step === 0);
  const step = isBlank(raw.step) ? (reach(5) ? 5 : 1) : readWhole(raw.step);
  if (!CLOCK_STEPS.includes(step)) E('step', 'Los minutos pueden ir de 1 en 1, de 5 en 5, de 15 en 15 o de 30 en 30. Escribe 1, 5, 15 o 30.');
  else if (!reach(step)) {
    const far = placed.find((n) => n % step), fits = [...CLOCK_STEPS].reverse().find(reach);
    E('step', `De ${step} en ${step} minutos no se llega a ${say(far)}. Pon saltos de ${fits}.`);
  }
  if (from !== null && right.includes(from % span)) E('from', `El reloj ya empezaría en la respuesta, ${say(from % span)}. Elige otra hora de salida.`);
  if (E.any()) return null;

  const auto = [start, ...STARTS].find((n) => n !== null && n % step === 0 && !right.includes(n)), begins = from !== null ? from % span : auto;
  return {
    a: right.map((n) => timeDigits(n, face)), ...(face !== 'numeros' && { face }), ...(step !== 5 && { step }), ...((begins !== 0 || auto !== 0) && { from: timeDigits(begins, face) }),
    ...(counts && { base: timeDigits(base, 'digital24'), shift }),
  };
}

// ───────────────────────── pagar ─────────────────────────

const UNITS = [10000, 1000, 100, 10, 1];
/** Maneras de juntar una cifra con piezas de 5, de 2 y de 1. @returns {Array<[number, number, number]>} */
function digitWays(digit) {
  const out = [];
  for (let five = 0; five * 5 <= digit; five += 1) for (let two = 0; five * 5 + two * 2 <= digit; two += 1) out.push([five, two, digit - five * 5 - two * 2]);
  return out;
}
const pieceTotal = (counts) => [...counts.values()].reduce((sum, n) => sum + n, 0);

/** Juntar una cantidad con más de una pieza, con pocas piezas y pocas clases: la base de un monedero. */
function plainWay(amount) {
  // Una sola pieza («1 €») se cambia por diez de la cifra de abajo: si no, se contestaría con ella.
  const top = UNITS.findIndex((unit) => amount === unit), digits = UNITS.map((unit, i) => (top >= 0 && top < 4 ? (i === top + 1 ? 10 : 0) : Math.floor(amount / unit) % (i ? 10 : 100)));
  let best = null, bestCost = Infinity;
  (function go(i, counts, kinds, pieces) {
    if (kinds > HANDS_LIMITS.kinds || pieces > HANDS_LIMITS.pieces) return;
    const cost = pieces + Math.max(0, kinds - 5) * 4;
    if (cost >= bestCost) return;
    if (i === UNITS.length) { if (pieces > 1 || amount === 1) { best = new Map(counts); bestCost = cost; } return; }
    for (const [five, two, one] of digits[i] ? digitWays(digits[i]) : [[0, 0, 0]]) {
      const own = [[5 * UNITS[i], five], [2 * UNITS[i], two], [UNITS[i], one]].filter(([piece, n]) => n && MONEY.includes(piece) && (piece !== amount || amount === 1));
      if (own.reduce((sum, [piece, n]) => sum + piece * n, 0) !== digits[i] * UNITS[i]) continue;
      go(i + 1, [...counts, ...own], kinds + own.length, pieces + own.reduce((sum, [, n]) => sum + n, 0));
    }
  }(0, [], 0, 0));
  return best;
}

/** Con `count` piezas justas, si se puede con las clases que caben. Va cifra a cifra; lo que no se paga con las de una cifra pasa a las de abajo («1 €» son diez de 10 cént.). */
function exactWay(amount, count) {
  const digits = UNITS.map((unit, i) => Math.floor(amount / unit) % (i ? 10 : 100)), dead = new Set();
  const go = (i, carried, pieces, kinds) => {
    if (i === UNITS.length) return pieces === 0 && carried === 0 ? [] : null;
    const key = `${i}|${carried}|${pieces}|${kinds}`;
    if (dead.has(key)) return null;
    const here = digits[i] + carried * 10, last = i === UNITS.length - 1;
    for (let down = 0; down <= (last ? 0 : Math.min(here, pieces >> 1)); down += 1) {
      for (const way of digitWays(here - down)) {
        const own = way.map((n, at) => [[5, 2, 1][at] * UNITS[i], n]).filter(([, n]) => n), used = own.reduce((sum, [, n]) => sum + n, 0);
        if (used > pieces || own.length > kinds || own.some(([piece]) => !MONEY.includes(piece))) continue;
        const rest = go(i + 1, down, pieces - used, kinds - own.length);
        if (rest) return [...own, ...rest];
      }
    }
    dead.add(key);
    return null;
  };
  const way = go(0, 0, count, HANDS_LIMITS.kinds);
  return way && new Map(way);
}

/** Con piezas iguales: la más grande que valga. */
function sameWay(amount, count) {
  for (const piece of MONEY) {
    const n = amount / piece;
    if (Number.isInteger(n) && n >= 2 && n < HANDS_LIMITS.pieces && (!count || n === count)) return new Map([[piece, n]]);
  }
  return null;
}

/**
 * Un monedero para una pregunta que no lo trae: siempre se puede hacer lo que se pide, sobran piezas y, si se puede, no se contesta con una sola.
 * Con lo mismo, sale siempre el mismo.
 * @param {{ a: number, pieces?: number, same?: boolean }} q  @returns {Array<[number, number]>|null} null si no se puede hacer
 */
export function autoPurse({ a: amount, pieces, same }) {
  const way = same ? sameWay(amount, pieces) : pieces ? exactWay(amount, pieces) : plainWay(amount);
  if (!way) return null;
  const purse = new Map(way);
  const fits = (piece, n) => (purse.has(piece) || purse.size < HANDS_LIMITS.kinds) && pieceTotal(purse) + n <= HANDS_LIMITS.pieces;
  const add = (piece, n) => { if (piece && fits(piece, n)) purse.set(piece, (purse.get(piece) ?? 0) + n); };
  const allowed = (piece) => piece !== amount && piece < amount; // con esa sola, o con una que se pasa, no hay nada que pensar
  const own = [...way.keys()].sort((x, y) => x - y), lowest = MONEY.indexOf(own[0]);
  // Una más de cada (de la más pequeña a la más grande), las dos clases de debajo y las que caen en medio: así hay más de una manera.
  for (const piece of own) add(piece, 1);
  if (own.length < 5) for (const [at, n] of [[lowest + 1, 2], [lowest + 2, 2]]) add(MONEY[at], n);
  if (own.length < 5) for (const piece of MONEY.filter((one) => one > own[0] && allowed(one) && !purse.has(one)).slice(0, 2)) if (purse.size < 6) add(piece, 1);
  if (purse.size < 2) add([...MONEY].reverse().find((piece) => piece > amount), 1);
  const list = () => [...purse].sort((x, y) => y[0] - x[0]);
  // Que se pueda pagar de más de una manera: es lo que hace pensar, y sin ello «con las menos piezas» no pediría nada.  (Hasta 100 €: más arriba sobra casi siempre.)
  const more = MONEY.filter(allowed).flatMap((piece) => [1, 2, 3, 4].map((n) => [piece, n])).sort((x, y) => x[1] - y[1]);
  if (!pieces && !same && amount <= 10000 && countPayments(amount, list()) < 2) {
    const [piece, n] = more.find(([one, many]) => fits(one, many) && countPayments(amount, [...list().filter(([other]) => other !== one), [one, (purse.get(one) ?? 0) + many]]) > 1) ?? [];
    add(piece, n);
  }
  return list();
}

function tidyPay(raw, E) {
  const limit = `La cantidad va de 1 céntimo a ${moneyText(HANDS_LIMITS.amount)}.`;
  /** Una cantidad de esas, o null (y su fallo) si no lo es. */
  const amountOf = (field, missing) => {
    if (isBlank(raw[field])) { if (missing) E(field, missing); return null; }
    const cents = readMoney(raw[field]);
    if (cents === null) E(field, `${shown(raw[field])} no es una cantidad. Escríbela así: 3,40.`);
    else if (cents > HANDS_LIMITS.amount) E(field, limit);
    else return cents;
    return null;
  };
  // «Dale el cambio»: con lo que cuesta y lo que se entrega, el cambio se calcula solo.
  const change = !isBlank(raw.cost) || !isBlank(raw.paid);
  const cost = change ? amountOf('cost', 'Falta lo que cuesta. Escríbelo así: 2,60.') : null, paid = change ? amountOf('paid', 'Falta lo que se entrega para pagar. Escríbelo así: 5.') : null;
  const rest = cost !== null && paid !== null ? paid - cost : null;
  if (rest !== null && rest <= 0) E('paid', `Para que haya cambio hay que entregar más de lo que cuesta (${moneyText(cost)}).`);
  const given = amountOf('a', change ? null : 'Falta la cantidad que hay que pagar. Escríbela así: 3,40.');
  if (given !== null && rest > 0 && given !== rest) E('a', `Las cuentas no salen: si cuesta ${moneyText(cost)} y se entregan ${moneyText(paid)}, el cambio son ${moneyText(rest)}.`);
  const amount = given ?? rest;

  const pieces = isBlank(raw.pieces) ? null : readWhole(raw.pieces), same = readFlag(raw.same), fewest = readFlag(raw.fewest);
  if (!isBlank(raw.pieces) && !(pieces >= 1 && pieces <= HANDS_LIMITS.pieces)) E('pieces', `El número de piezas va de 1 a ${HANDS_LIMITS.pieces}.`);
  if (same === null) E('same', 'Di si tienen que ser iguales: sí o no.');
  if (fewest === null) E('fewest', 'Di si tiene que ser con las menos piezas: sí o no.');
  if (fewest && (pieces || same)) E('fewest', '«Con las menos piezas» no se junta con un número de piezas ni con piezas iguales. Quita una de las dos cosas.');

  const purse = isBlank(raw.purse) ? null : readPurse(raw.purse);
  if (!isBlank(raw.purse)) {
    if (!purse) E('purse', 'No entendemos ese monedero. Escríbelo así: 2x2e+1e+3x20c (dos monedas de 2 €, una de 1 € y tres de 20 céntimos), con monedas y billetes que existan.');
    else if (purse.length > HANDS_LIMITS.kinds) E('purse', `En el monedero caben ${HANDS_LIMITS.kinds} clases de moneda o billete, y hay ${purse.length}.`);
    else if (purse.reduce((sum, [, n]) => sum + n, 0) > HANDS_LIMITS.pieces) E('purse', `En el monedero caben ${HANDS_LIMITS.pieces} piezas, y hay ${purse.reduce((sum, [, n]) => sum + n, 0)}.`);
  }
  if (E.any()) return null;

  const rules = { a: amount, ...(pieces && { pieces }), ...(same && { same: true }), ...(fewest && { fewest: true }) };
  const asked = `${moneyText(amount)}${pieces ? ` con ${pieces} ${pieces === 1 ? 'pieza' : 'piezas'}` : ''}${same ? `${pieces ? '' : ' con piezas'} iguales` : ''}`;
  const chosen = purse ?? autoPurse(rules);
  if (!chosen) { E(pieces ? 'pieces' : 'same', `No se puede pagar ${asked}. Cambia ${pieces ? 'el número de piezas' : 'la cantidad'}.`); return null; }
  if (!goodPayment({ ...rules, purse: purseText(chosen) })) { E('purse', `Con ese monedero no se puede pagar ${asked}. Añade monedas o billetes, o déjalo vacío y lo ponemos.`); return null; }
  return { a: amount, purse: purseText(chosen), ...rules, ...(change && { cost, paid }) };
}

// ───────────────────────── las dos ─────────────────────────

/**
 * @param {{ t: 'clock'|'pay' }} raw lo escrito. Reloj: `a` («16:35» o hasta 4), y si se quiere `face`, `step`, `from`, `base` y `shift`. Pagar: `a`, y si se quiere
 *        `purse`, `pieces`, `same`, `fewest`, `cost` y `paid`
 * @returns {{ value: object|null, errors: Array<{ field: string, message: string }> }} `field`: el campo, o «a[1]» si es una de varias horas
 */
export function tidyHands(raw) {
  const errors = [], E = (field, message) => { errors.push({ field, message }); };
  E.any = () => errors.length > 0;
  const value = raw.t === 'clock' ? tidyClock(raw, E) : tidyPay(raw, E);
  if (value) errors.push(...handsErrors({ t: raw.t, ...value })); // no debería: es la red por si algo de arriba se queda corto
  return { value: errors.length ? null : value, errors };
}

/**
 * Consejos para quien la escribe: no impiden guardarla.
 * @param {object} q pregunta ya ordenada por tidyHands, con su enunciado (`q`) y su dificultad (`d`)  @returns {string[]}
 */
export function handsAdvice(q) {
  const out = [], text = wordsOf(String(q.q ?? ''));
  if (q.t === 'clock') {
    if (q.step === 1 && q.d === 1) out.push('En Fácil, poner los minutos de uno en uno cuesta: mejor una hora que acabe en 0 o en 5.');
    if (q.a.length > 1 && !/un[ao]/.test(text)) out.push('Valen varias horas: que el enunciado diga «pon una hora que…».');
    return out;
  }
  const purse = parsePurse(q.purse), least = bestPayment(q.a, purse);
  if (sumOf(purse.flatMap(([piece, n]) => Array(n).fill(piece))) === q.a) out.push('Se acierta vaciando el monedero: pon alguna pieza de más.');
  else if (least.length === 1 && !q.pieces) out.push(`Se contesta con ${piecesNoun(least)}: quita la pieza de ${moneyText(q.a)} del monedero.`);
  if (q.fewest && !/menos|menor|minim/.test(text)) out.push('Que el enunciado diga «con las menos monedas posibles».');
  if (q.same && !/igual|mism/.test(text)) out.push('Que el enunciado diga que las monedas tienen que ser iguales.');
  if (q.pieces && !new RegExp(`${q.pieces}|${NUMBER_WORDS[q.pieces] ?? '·'}`).test(text)) out.push(`Que el enunciado diga que tienen que ser ${q.pieces} piezas.`);
  return out;
}
const NUMBER_WORDS = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'];
