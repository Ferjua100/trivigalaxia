// Clásicos · CÁLCULO MENTAL: la operación que lleva cada carta de número (contrato: docs/CLASICOS.md §4).
//
// Funciones PURAS, sin un solo import. El azar entra como parámetro: `rnd()` da un número de 0 a 1 (sin llegar a 1). Todo lo que devuelven
// sobrevive a JSON. La operación la hace y la corrige SIEMPRE el servidor: a las pantallas les llega publicOp(), sin el resultado.
//
//   makeOp({ n, level, … }, rnd)     una operación para la carta del `n`, del nivel de quien la tiene en la mano
//   bank({ n, level, kind })         TODAS las que pueden salir: por eso se pueden comprobar una a una (tests/unit/clasicos-calculo.test.js)
//   check(op, typed)                 ¿está bien?
//   trick(op)                        el truco corto que se enseña tras fallar
//   startTrack · firstStep · nextStep   dónde se empieza; el peldaño sube y baja solo
//   sideOp(n, …)                     «¿Y tú?»: una para quien espera, suya, con el mismo número de carta
//
// Reglas de la casa, comprobadas en los tests sobre las que salen de bank():
//   · el número de la carta se ve SIEMPRE en la operación (`mark`: qué cifra se pinta del color de la carta) · `short`: para la carta de la mano
//   · resultado entero y mayor que cero, de cuatro cifras como mucho
//   · nada tonto: ni × 0, ni × 1, ni : 1, ni + 0, ni 7 − 7. El 0 trabaja de decena (10, 40, 300) y el 1, de 11, 21 o 14 : 2
//   · los signos de la escuela de aquí: × y :

export const LEVELS = Object.freeze([1, 2, 3, 4, 5, 6]);
/** Lo que se puede elegir al crear la partida. `from`: el primer curso en el que sale; por debajo, cada cual hace `below`. */
export const KINDS = Object.freeze({
  suma: Object.freeze({ name: 'Sumas', from: 1 }),
  resta: Object.freeze({ name: 'Restas', from: 1 }),
  tablas: Object.freeze({ name: 'Tablas de multiplicar', from: 2, below: 'dobles' }),
  division: Object.freeze({ name: 'Divisiones', from: 3, below: 'dobles' }),
  dobles: Object.freeze({ name: 'Dobles y mitades', from: 1 }),
  retos: Object.freeze({ name: 'Retos', from: 5, below: 'tablas' }),
});
export const KIND_IDS = Object.freeze(Object.keys(KINDS));
export const TABLES = Object.freeze([2, 3, 4, 5, 6, 7, 8, 9]);
/** «Lo de mi curso»: cuántas de cada, de diez en diez. */
export const MIX = Object.freeze({
  1: Object.freeze({ suma: 5, resta: 4, dobles: 1 }),
  2: Object.freeze({ suma: 3, resta: 3, tablas: 2, dobles: 2 }),
  3: Object.freeze({ suma: 2, resta: 2, tablas: 4, division: 1, dobles: 1 }),
  4: Object.freeze({ suma: 1, resta: 2, tablas: 4, division: 2, dobles: 1 }),
  5: Object.freeze({ suma: 1, resta: 2, tablas: 3, division: 2, dobles: 1, retos: 1 }),
  6: Object.freeze({ suma: 1, resta: 1, tablas: 3, division: 2, dobles: 1, retos: 2 }),
});
/** Lo que apunta el profe en Seguimiento. */
export const SKILLS = Object.freeze({
  suma: 'Sumas', resta: 'Restas', tablas: 'Tablas de multiplicar', division: 'Divisiones', dobles: 'Dobles', mitades: 'Mitades',
  decenas: 'Multiplicar y dividir con decenas', largas: 'Multiplicar y dividir con dos cifras', combinadas: 'Operaciones combinadas', cuadrados: 'Cuadrados', partes: 'Porcentajes y partes',
});
/** Segundos para escribir el resultado: por curso, y lo que se añade (`long`: dos números de dos cifras, 48 × 6, 114 : 6 o un reto). «Con calma»: el doble. */
export const SECONDS = Object.freeze({ byLevel: Object.freeze({ 1: 30, 2: 25, 3: 20, 4: 20, 5: 20, 6: 20 }), hardStep: 5, long: 10, calm: 2 });
/** El peldaño: 1 fácil · 2 el del curso · 3 el que cuesta. */
export const STEPS = Object.freeze({ start: 2, autumn: 1, min: 1, max: 3, up: 3, levelsDown: 2 });
/** Con qué frecuencia vuelve una que se resistió, si la carta lo permite. */
export const AGAIN = 0.4;

const { floor } = Math;
const span = (a, b, by = 1) => { const out = []; for (let i = a; i <= b; i += by) out.push(i); return out; };
const pickOf = (list, rnd) => list[Math.min(list.length - 1, floor(rnd() * list.length))];
const unit = (x) => x % 10;

// ═════════════════════════ Una operación ═════════════════════════
const sorted = (a, b, s) => (a <= b ? `${a}${s}${b}` : `${b}${s}${a}`);
export const add = (a, b) => ({ kind: 'suma', skill: 'suma', a, b, text: `${a} + ${b}`, result: a + b, key: sorted(a, b, '+') });
export const sub = (a, b) => ({ kind: 'resta', skill: 'resta', a, b, text: `${a} − ${b}`, result: a - b, key: `${a}-${b}` });
/** Una multiplicación, con su tipo, su clave y su casilla. La usa también Birds (server/services/birds/partidas.js): así la misma cuenta como la misma en los dos juegos. */
export const mul = (a, b) => {
  const easy = a <= 10 && b <= 10, tens = a % 10 === 0 || b % 10 === 0;
  return { kind: 'tablas', skill: easy ? 'tablas' : tens ? 'decenas' : a === 11 || b === 11 ? 'tablas' : 'largas', a, b, text: `${a} × ${b}`, result: a * b, key: sorted(a, b, 'x'), ...(easy && { fact: sorted(a, b, 'x') }) };
};
export const div = (a, b) => {
  const q = a / b, easy = b <= 10 && q <= 10;
  return { kind: 'division', skill: easy ? 'division' : a % 10 === 0 && (q % 10 === 0 || b % 10 === 0) ? 'decenas' : 'largas', a, b, text: `${a} : ${b}`, result: q, key: `${a}:${b}`, ...(easy && { fact: sorted(b, q, 'x') }) };
};
export const twice = (a) => ({ kind: 'dobles', skill: 'dobles', a, b: 2, text: `El doble de ${a}`, short: `doble de ${a}`, result: a * 2, key: `d${a}` });
export const half = (a) => ({ kind: 'dobles', skill: 'mitades', a, b: 2, text: `La mitad de ${a}`, short: `mitad de ${a}`, result: a / 2, key: `m${a}` });
const reto = (skill, form, args, text, result, short) => ({ kind: 'retos', skill, form, args, text, ...(short && { short }), result, key: text.replace(/\s/g, '') });
const mulAdd = (a, b, c) => reto('combinadas', 'mulAdd', [a, b, c], `${a} × ${b} + ${c}`, a * b + c);
const addMul = (a, b, c) => reto('combinadas', 'addMul', [a, b, c], `${a} + ${b} × ${c}`, a + b * c);
const parMul = (a, b, c) => reto('combinadas', 'parMul', [a, b, c], `(${a} + ${b}) × ${c}`, (a + b) * c);
const fromMul = (a, b, c) => reto('combinadas', 'fromMul', [a, b, c], `${a} − ${b} × ${c}`, a - b * c);
const divAdd = (a, b, c) => reto('combinadas', 'divAdd', [a, b, c], `${a} : ${b} + ${c}`, a / b + c);
const square = (a) => reto('cuadrados', 'square', [a], `${a} al cuadrado`, a * a, `${a}²`);
const percent = (p, a) => reto('partes', 'percent', [p, a], `El ${p} % de ${a}`, (a * p) / 100, `${p} % de ${a}`);
const quarter = (a) => reto('partes', 'quarter', [a], `La cuarta parte de ${a}`, a / 4, `¼ de ${a}`);

/** Dónde está el número de la carta: primero como número entero, luego de unidad, luego donde sea. @returns {number} posición en `text`, o -1 */
export function markOf(text, n) {
  const numbers = [...text.matchAll(/\d+/g)], digit = String(n);
  const at = (test, where) => { const m = numbers.find((x) => test(x[0])); return m ? m.index + where(m[0]) : -1; };
  const whole = at((x) => x === digit, () => 0);
  if (whole >= 0) return whole;
  const last = at((x) => x.endsWith(digit), (x) => x.length - 1);
  return last >= 0 ? last : at((x) => x.includes(digit), (x) => x.indexOf(digit));
}
/** ¿Es justa y tiene sentido? Lo que no lo es no entra nunca en bank(). */
export function sensible(op, n) {
  if (!Number.isInteger(op.result) || op.result < 1 || op.result > 9999 || markOf(op.text, n) < 0) return false;
  const { kind, a, b, args } = op;
  if (kind === 'suma') return a > 0 && b > 0;
  if (kind === 'resta') return b > 0 && a > b;
  if (kind === 'tablas') return a > 1 && b > 1;
  if (kind === 'division') return b > 1 && op.result > 1;
  if (kind === 'dobles') return a > 1;
  return args.every((x) => x > 1);
}

// ═════════════════════════ Lo que puede salir ═════════════════════════
// Cada receta devuelve [peldaño 1, peldaño 2, peldaño 3] para el número `n` de la carta. Lo que no sea sensato lo quita bank().
const both = (make, a, b) => (a === b ? [make(a, b)] : [make(a, b), make(b, a)]);
const twoDigits = (n, from = 1, to = 9) => span(from, to).map((k) => 10 * k + n);          // 17, 27, 37…
const carry = (a, b) => unit(a) + unit(b) >= 10;
const borrow = (a, b) => unit(a) < unit(b);

const SUMA = {
  1: (n) => n === 0
    ? [span(2, 9).map((b) => add(10, b)), [...span(2, 9).map((b) => add(20, b)), add(10, 10)], [add(10, 20), add(20, 20), add(20, 30), add(30, 20), add(30, 10), add(40, 10)]]
    : n === 1
      ? [span(4, 9).flatMap((b) => both(add, 1, b)), span(2, 8).map((b) => add(11, b)), [...span(2, 8).map((b) => add(21, b)), add(19, 1), add(11, 9), add(11, 10)]]
      : [span(1, 10 - n).flatMap((b) => both(add, n, b)), [...span(1, 10 - n).map((b) => add(10 + n, b)), ...both(add, 10, n)], span(11 - n, 9).filter((b) => b > 1).flatMap((b) => both(add, n, b))],
  2: (n) => n === 0
    ? [span(1, 9).flatMap((i) => span(1, 10 - i).map((j) => add(10 * i, 10 * j))), span(2, 7).flatMap((k) => span(12, 28).filter((x) => unit(x)).map((x) => add(10 * k, x))), span(2, 5).flatMap((k) => span(31, 49).filter((x) => unit(x)).map((x) => add(10 * k, x)))]
    : [twoDigits(n, 1, 8).flatMap((a) => [...span(2, 9 - n).map((b) => add(a, b)), add(a, 10)]),
      twoDigits(n, 1, 7).flatMap((a) => [...span(2, 9).filter((b) => carry(a, b)).map((b) => add(a, b)), ...[20, 30].filter((t) => a + t < 100).map((t) => add(a, t))]),
      twoDigits(n, 1, 6).flatMap((a) => (n === 9 ? [11, 21, 31, 20, 30, 40] : span(11, 39).filter((b) => unit(b) && !carry(a, b))).filter((b) => a + b < 100).map((b) => add(a, b)))],
  3: (n) => n === 0
    ? [SUMA[2](0)[1], SUMA[2](0)[2], span(2, 8).flatMap((k) => [45, 55, 65, 75, 38, 47, 56].filter((x) => 10 * k + x > 100 && 10 * k + x < 150).map((x) => add(10 * k, x)))]
    : [SUMA[2](n)[1],
      twoDigits(n, 1, 7).flatMap((a) => [...[9, 19, 29].filter((b) => a + b < 100), ...span(21, 45).filter((b) => unit(b) && !carry(a, b) && a + b < 100)].map((b) => add(a, b))),
      twoDigits(n, 1, 7).flatMap((a) => span(12, 48).filter((b) => (n === 1 ? unit(b) === 9 : carry(a, b)) && a + b <= 100).map((b) => add(a, b)))],
  4: (n) => n === 0
    ? [SUMA[2](0)[2], SUMA[3](0)[2], span(11, 48).filter((x) => unit(x)).flatMap((x) => [120, 150, 230].filter((t) => (x % 7 === 0)).map((t) => add(t, x)))]
    : [SUMA[3](n)[1], SUMA[3](n)[2], twoDigits(n, 3, 9).flatMap((a) => [...span(35, 88).filter((b) => (n === 1 ? unit(b) === 9 : carry(a, b)) && a + b > 100), 98, 99].map((b) => add(a, b)))],
  5: (n) => n === 0
    ? [SUMA[3](0)[2], tensPairs([20, 30, 40, 50, 60, 70, 80, 90], [130, 140, 160, 170, 180, 190]), tensPairs([150, 250, 280, 360, 370, 480], [160, 170, 250, 290])]
    : [SUMA[3](n)[2], SUMA[4](n)[2], tensPairs(twoDigits(n, 1, 4).map((a) => 10 * a), [150, 160, 180, 250, 270])],
  6: (n) => n === 0
    ? [SUMA[5](0)[1], SUMA[5](0)[2], [[300, 450], [700, 850], [500, 725], [250, 750], [600, 475], [400, 875], [750, 750], [900, 350]].map(([a, b]) => add(a, b))]
    : [SUMA[4](n)[2], SUMA[5](n)[2], span(1, 4).flatMap((h) => [2, 4, 6].flatMap((t) => [99, 198, 199, 250, 299].map((b) => add(100 * h + 10 * t + n, b))))],
};
function tensPairs(as, bs) { return as.flatMap((a) => bs.map((b) => add(a, b))); }

const RESTA = {
  1: (n) => n === 0
    ? [span(2, 9).map((b) => sub(10, b)), [...span(2, 9).map((b) => sub(20, b)), sub(20, 10), sub(30, 10)], [sub(30, 20), sub(40, 10), sub(40, 20), sub(50, 20), sub(50, 30), ...span(2, 9).map((b) => sub(20, b))]]
    : n === 1
      ? [span(5, 10).map((a) => sub(a, 1)), [...span(2, 5).map((b) => sub(11, b)), sub(12, 1), sub(15, 1), sub(20, 1)], span(4, 9).map((b) => sub(11, b))]
      : [span(n + 1, 10).map((a) => sub(a, n)), [...span(2, n).map((b) => sub(10 + n, b)), ...span(10, 11).map((a) => sub(a, n))],
        [...span(11, 18).filter((a) => a - n < 10 && a - n > 1).map((a) => sub(a, n)), sub(20, n), ...(n < 5 ? span(n + 1, 9).map((b) => sub(10 + n, b)) : [])]],
  2: (n) => n === 0
    ? [span(2, 9).flatMap((i) => span(1, i - 1).map((j) => sub(10 * i, 10 * j))), span(3, 9).flatMap((k) => span(2, 9).map((b) => sub(10 * k, b))), span(3, 9).flatMap((k) => [11, 12, 15, 21, 25].filter((b) => 10 * k > b + 5).map((b) => sub(10 * k, b)))]
    : [twoDigits(n, 2, 9).flatMap((a) => [...span(2, n).map((b) => sub(a, b)), sub(a, 10)]),
      [...twoDigits(n, 3, 9).flatMap((a) => span(20, a - 10, 10).map((b) => sub(a, b))), ...(n > 1 ? span(2, 9).map((k) => sub(10 * k, n)) : [])],
      n === 9 ? span(2, 9).flatMap((k) => span(1, 8).map((u) => sub(10 * k + u, 9))) : twoDigits(n, 2, 9).flatMap((a) => span(n + 1, 9).map((b) => sub(a, b)))],
  3: (n) => n === 0
    ? [RESTA[2](0)[1], RESTA[2](0)[2], span(4, 9).flatMap((k) => span(13, 48).filter((b) => unit(b) > 2 && 10 * k > b + 9).map((b) => sub(10 * k, b)))]
    : [RESTA[2](n)[2],
      twoDigits(n, 3, 9).flatMap((a) => [...span(11, a - 10).filter((b) => unit(b) && !borrow(a, b)), ...[9, 19, 29].filter((b) => n !== 9 && b < a - 5)].map((b) => sub(a, b))),
      n === 9 ? span(4, 9).flatMap((k) => span(1, 8).flatMap((u) => [19, 29, 39].filter((b) => b < 10 * k + u - 9).map((b) => sub(10 * k + u, b)))) : twoDigits(n, 3, 9).flatMap((a) => span(12, a - 9).filter((b) => borrow(a, b)).map((b) => sub(a, b)))],
  4: (n) => n === 0
    ? [RESTA[2](0)[2], RESTA[3](0)[2], span(12, 88).filter((b) => unit(b) && b % 3 !== 0).map((b) => sub(100, b))]
    : [RESTA[3](n)[1], RESTA[3](n)[2], [...twoDigits(n, 1, 9).map((b) => sub(100, b)), ...twoDigits(n, 3, 8).flatMap((b) => [110, 120, 130, 150].filter((a) => a - b > 9).map((a) => sub(a, b)))]],
  5: (n) => n === 0
    ? [RESTA[4](0)[2], span(2, 9).flatMap((h) => [35, 45, 65, 85, 28, 72].map((b) => sub(100 * h, b))), [[430, 170], [520, 250], [610, 340], [700, 260], [350, 180], [840, 470], [910, 530], [630, 380]].map(([a, b]) => sub(a, b))]
    : [RESTA[3](n)[2], RESTA[4](n)[2], [...twoDigits(n, 1, 9).flatMap((b) => [200, 300, 500].map((a) => sub(a, b))), ...twoDigits(n, 2, 6).flatMap((x) => [150, 160, 180].filter((b) => 10 * x > b + 50).map((b) => sub(10 * x, b)))]],
  6: (n) => n === 0
    ? [RESTA[5](0)[1], RESTA[5](0)[2], [[1000, 350], [1000, 475], [1000, 625], [1000, 280], [2000, 750], [1500, 850], [1200, 450], [1000, 910], [3000, 1250]].map(([a, b]) => sub(a, b))]
    : [RESTA[4](n)[2], RESTA[5](n)[2], [...twoDigits(n, 1, 9).map((x) => sub(1000, 10 * x)), ...span(3, 7).flatMap((h) => [2, 5, 8].flatMap((t) => [98, 99, 198, 199].map((b) => sub(100 * h + 10 * t + n, b))))]],
};

/** n × t y t × n. El 0 es el 10 y el 1 es el 11: «7 × 10» y «7 × 11» enseñan algo; «7 × 0» y «7 × 1», no. */
const table = (n, ts) => ts.flatMap((t) => (n === 0 ? both(mul, 10, t) : n === 1 ? both(mul, 11, t) : both(mul, n, t)));
const EASY = [2, 5, 10], LOW = [2, 3, 4, 5, 10], HIGH = [6, 7, 8, 9];
const TABLAS = {
  2: (n, ts) => ts ? [table(n, ts), table(n, ts), table(n, ts)] : [table(n, [2, 10]), table(n, EASY), n === 0 ? [mul(20, 2), mul(20, 3), mul(20, 4), mul(30, 2), mul(30, 3), mul(20, 5)] : table(n, [3, 4, 5])],
  3: (n, ts) => ts ? [table(n, ts), table(n, ts), table(n, ts)] : [table(n, LOW), n === 0 ? [...table(0, TABLES), ...span(2, 5).map((t) => mul(20, t))] : table(n, TABLES), n === 0 ? [20, 30, 40, 50].flatMap((d) => span(2, 5).map((t) => mul(d, t))) : table(n, HIGH)],
  4: (n, ts) => ts
    ? [table(n, ts), table(n, ts), ts.flatMap((t) => (n === 0 ? span(20, 90, 10).map((d) => mul(d, t)) : n === 1 ? both(mul, 11, t) : [mul(10 * n, t), mul(10 * t, n)]))]
    : [table(n, TABLES), n === 0 ? TABLAS[3](0)[2] : table(n, [3, 4, ...HIGH]), n === 0 ? [20, 30, 40, 50].flatMap((a) => [20, 30, 40].map((b) => mul(a, b))).filter((o) => o.result <= 1600) : n === 1 ? [...table(1, HIGH), ...[12, 13, 14, 15].flatMap((d) => [2, 3, 4].map((t) => mul(d, t)))] : [...(n > 5 ? table(n, HIGH) : []), ...span(2, 6).map((t) => mul(10 * n, t))]],
  // Con tablas elegidas, las de 4.º: los dos primeros peldaños son esas tablas tal cual (7 × 8) y el tercero, con decenas (70 × 8)
  5: (n, ts) => ts ? TABLAS[4](n, ts) : [
    TABLAS[4](n)[1],
    n === 0 ? [30, 40, 60, 70, 80, 90].flatMap((d) => span(3, 9).map((t) => mul(d, t))) : n === 1 ? TABLAS[4](1)[2] : span(3, 9).flatMap((t) => [mul(10 * n, t), mul(10 * t, n)]),
    n === 0 ? [20, 30, 40, 60].flatMap((a) => [30, 50, 70, 80].map((b) => mul(a, b))) : twoDigits(n, 1, 3).filter((a) => a > 11).flatMap((a) => span(2, 6).filter((t) => a * t <= 160).map((t) => mul(a, t)))],
  6: (n, ts) => ts ? TABLAS[4](n, ts) : [
    TABLAS[5](n)[1],
    n === 0 ? TABLAS[5](0)[2] : twoDigits(n, 1, 4).filter((a) => a > 11).flatMap((a) => span(3, 9).filter((t) => a * t <= 300).map((t) => mul(a, t))),
    n === 0 ? [mul(20, 25), mul(40, 25), mul(12, 50), mul(18, 50), mul(24, 50), mul(60, 70), mul(80, 90), mul(300, 7), mul(400, 6)]
      : n === 1 ? [mul(11, 25), mul(12, 25), mul(16, 25), mul(11, 15), mul(11, 23), mul(11, 34), mul(11, 45), mul(21, 6), mul(31, 7), mul(41, 5)]
        : [mul(n, 25), mul(n, 15), mul(10 * n, 40), mul(10 * n, 60), mul(10 + n, 11), mul(20 + n, 11), mul(n, 99), mul(n, 125)].filter((o) => o.result <= 6000)],
};

/** Las decenas hasta 100 que salen de una tabla (30 : 5, 60 : 3) y las que hay que repartir por partes (60 : 4 = 15, 90 : 6 = 15). */
const parts = (o) => o.result > 10 && o.result % 10 !== 0;
const DIVISION = {
  3: (n) => n === 0 ? [divs([10, 20, 30, 40, 50], [2, 5, 10]).filter((o) => !parts(o)), divs(span(10, 100, 10), span(2, 10)).filter((o) => !parts(o)), [...divs(span(10, 100, 10), span(3, 9)).filter(parts), ...divs(span(10, 100, 10), span(6, 9)).filter((o) => !parts(o))]]
    : n === 1 ? [divs([10, 12, 14, 15, 16, 18], [2, 3, 5]), divs([12, 14, 15, 16, 18, 21], span(2, 9)), divs([12, 14, 16, 18, 21, 81], span(3, 9)).filter((o) => !parts(o))]
      : [by(n, [2, 5, 10]), by(n, span(2, 6)), by(n, span(3, 9))],
  4: (n) => n === 0 ? [DIVISION[3](0)[1], divs(span(120, 400, 20), span(3, 8)).filter((o) => o.result % 10 === 0), divs(span(10, 100, 10), span(3, 9)).filter(parts)]
    : n === 1 ? [DIVISION[3](1)[1], DIVISION[3](1)[2], [div(81, 3), ...divs([110, 120, 140, 150, 160, 180, 210, 810], span(2, 9))]]
    : [by(n, span(2, 6)), by(n, span(3, 9)), [...by(n, HIGH), ...by(n, [20, 30, 40, 50])]],
  5: (n) => n === 0 ? [DIVISION[4](0)[1], DIVISION[4](0)[2], divs([60, 70, 80, 90, 120, 130, 150, 160], span(2, 8)).filter(parts)]
    : n === 1 ? [DIVISION[3](1)[2], DIVISION[4](1)[2], divs([112, 126, 135, 144, 128, 117, 119, 51, 91], span(3, 9))]
    : [by(n, span(3, 9)), by(n, span(20, 90, 10)), by(n, span(11, 16))],
  6: (n) => n === 0 || n === 1 ? [DIVISION[4](n)[n ? 2 : 1], DIVISION[5](n)[2], n ? [div(110, 10), div(121, 11), div(132, 11), div(165, 11), div(210, 30), div(810, 90), div(150, 25), div(175, 25), div(100, 25)] : [div(300, 25), div(200, 25), div(360, 40), div(420, 60), div(540, 90), div(400, 50), div(350, 50), div(720, 80), div(1000, 25)]]
    : [by(n, span(20, 90, 10)), by(n, span(11, 19)), [...span(3, 9).map((q) => div(10 * n * q, 10 * n)), ...by(n, [21, 22, 25, 31, 32, 35, 45])]],
};
/** Repartos exactos entre `n`. */
const by = (n, quotients) => quotients.map((q) => div(n * q, n));
const divs = (dividends, divisors) => dividends.flatMap((a) => divisors.filter((b) => a % b === 0 && a / b > 1).map((b) => div(a, b)));
/** Con tablas elegidas se practican esas: 56 : 7 le sale al 5, al 6 y al 7, porque su cifra está a la vista. Todas tienen de las diez. */
function divideByTables(n, ts, level) {
  const shows = (o) => o.text.includes(String(n)), of = (quotients) => ts.flatMap((t) => by(t, quotients)).filter(shows);
  const basic = of(span(2, 10)), hard = of([...HIGH, ...(level > 3 ? span(20, 90, 10) : []), ...(level > 4 ? span(11, 16) : [])]);
  if (!basic.length) { const times = table(n, ts); return [times, times, hard.length ? hard : times]; }     // el 3 con la tabla del 2 no sale en ningún reparto: 3 × 2
  return [basic, basic, hard.length ? hard : basic];
}

const even = (list) => list.filter((x) => x % 2 === 0);
const DOBLES = {
  1: (n) => n === 0 ? [[twice(10), half(10)], [twice(10), half(10), half(20)], [twice(20), half(20), half(40), twice(30)]]
    : n === 1 ? [[twice(11), half(10)], [twice(11), half(12), half(14)], [twice(11), half(14), half(16), half(18)]]
      : [[twice(n), ...even([n]).filter((x) => x > 2).map(half)], [twice(n), ...even([10 + n]).map(half)], [...(n <= 5 ? [twice(10 + n)] : [twice(n)]), ...even([10 + n]).map(half)]],
  2: (n) => n === 0 ? [[twice(10), twice(20), half(20), half(40)], [twice(30), twice(40), half(60), half(80)], [twice(50), half(100), half(30), half(50)]]
    : n === 1 ? [[twice(11), half(12), half(14)], [twice(21), twice(31), half(16), half(18)], [twice(41), twice(15), half(14), half(18), twice(16)]]
      : [[twice(n), ...even([n]).filter((x) => x > 2).map(half), ...even([20 + n]).map(half)], [...twoDigits(n, 1, 2).filter((x) => n < 5).map(twice), twice(10 + n), ...even(twoDigits(n, 1, 4).filter((x) => floor(x / 10) % 2 === 0)).map(half)], [...twoDigits(n, 1, 4).map(twice), ...(n % 2 === 0 ? twoDigits(n, 1, 6).map(half) : n > 1 ? [half(10 * n)] : [])]],
  3: (n) => n === 0 ? [DOBLES[2](0)[1], DOBLES[2](0)[2], [half(70), half(90), twice(70), twice(80), twice(60)]]
    : n === 1 ? [DOBLES[2](1)[1], [twice(41), twice(15), twice(17), half(12), half(18), twice(14)], [twice(31), twice(18), twice(19), half(110), half(16)]]
      : [DOBLES[2](n)[1], [...twoDigits(n, 1, 4).map(twice), ...(n % 2 ? even(span(10 * n, 10 * n + 8)).slice(0, 3) : twoDigits(n, 2, 8)).map(half)], [...twoDigits(n, 2, 5).map(twice), ...(n % 2 ? even(span(10 * n, 10 * n + 8)) : twoDigits(n, 3, 9)).map(half)]],
  4: (n) => n === 0 ? [DOBLES[3](0)[2], [twice(60), twice(80), twice(90), half(70), half(90), half(120)], [half(130), half(150), twice(120), twice(150), half(170), half(110)]]
    : n === 1 ? [DOBLES[3](1)[1], DOBLES[3](1)[2], [twice(51), twice(61), twice(81), half(112), half(114), half(116), half(130), half(150), twice(125)]]
      : [DOBLES[3](n)[1], DOBLES[3](n)[2], [...twoDigits(n, 5, 9).map(twice), ...(n % 2 ? [half(10 * n), half(100 + 10 * n), ...even(span(10 * n, 10 * n + 8)).map(half)] : twoDigits(n, 5, 9).map(half))]],
  5: (n) => n === 0 ? [DOBLES[4](0)[1], DOBLES[4](0)[2], [twice(250), twice(350), half(250), half(350), half(500), half(700), half(900)]]
    : n === 1 ? [DOBLES[4](1)[2], [twice(71), twice(91), half(130), half(150), half(170), twice(115), twice(125)], [twice(210), twice(310), half(310), half(510), half(710), twice(175)]]
      : [DOBLES[4](n)[1], DOBLES[4](n)[2], [...span(1, 4).map((k) => twice(100 * k + 10 * n)), ...span(1, 5).map((k) => half(100 * k + 10 * n))]],
  6: (n) => n === 0 ? [DOBLES[4](0)[2], DOBLES[5](0)[2], [half(1000), half(1500), half(3000), twice(750), twice(850), half(2500), half(1100)]]
    : n === 1 ? [DOBLES[5](1)[1], DOBLES[5](1)[2], [twice(151), twice(175), half(1200), half(1700), half(1500), half(131 * 2), twice(815)]]
      : [DOBLES[4](n)[2], DOBLES[5](n)[2], [...span(1, 4).flatMap((k) => [twice(100 * k + 20 + n), twice(100 * k + 50 + n)]), ...(n % 2 ? [half(1000 * n), half(100 * n), half(1000 + 100 * n)] : span(1, 9).filter((k) => k % 2).map((k) => half(100 * k + 50 + n)))]],
};

const small = [2, 3, 4, 5, 6];
const RETOS = {
  5: (n) => n === 0
    ? [small.flatMap((a) => [3, 4, 5].map((b) => mulAdd(a, b, 10))), small.flatMap((a) => [3, 4, 5].map((b) => addMul(10, a, b))), [percent(10, 40), percent(10, 60), percent(10, 90), percent(50, 80), percent(50, 30), quarter(20), quarter(40), quarter(80), parMul(10, 2, 5), parMul(10, 4, 3)]]
    : n === 1
      ? [small.flatMap((a) => [3, 4, 5].map((b) => mulAdd(a, b, 11))), small.flatMap((a) => [3, 4, 5].map((b) => addMul(11, a, b))), [percent(10, 210), percent(10, 110), percent(50, 14), percent(50, 18), quarter(12), quarter(16), parMul(11, 4, 2), parMul(11, 9, 3), parMul(12, 8, 4)]]
      : [small.flatMap((a) => [3, 4, 5].map((b) => mulAdd(a, b, n))), small.flatMap((a) => [3, 4, 5].flatMap((b) => [addMul(n, a, b)])),
        [...span(2, 6).flatMap((a) => [2, 3, 4, 5].map((c) => parMul(n, a, c))), percent(10, 10 * n), percent(50, 10 * n), quarter(4 * n * (String(4 * n).includes(n) ? 1 : 10))]],
  6: (n) => n === 0
    ? [RETOS[5](0)[1], [square(10), square(20), square(30), percent(10, 300), percent(50, 90), percent(25, 40), percent(25, 80)], [percent(20, 50), percent(20, 80), percent(25, 200), percent(75, 40), fromMul(100, 6, 7), fromMul(100, 8, 9), fromMul(100, 7, 7), fromMul(50, 4, 9), divAdd(40, 5, 12)]]
    : n === 1
      ? [RETOS[5](1)[1], [square(11), square(12), percent(10, 150), percent(50, 110), percent(25, 16), percent(25, 12), parMul(11, 4, 6)], [square(15), percent(20, 15), percent(25, 120), percent(20, 150), fromMul(100, 11, 6), fromMul(81, 7, 8), divAdd(81, 9, 15), divAdd(21, 3, 18)]]
      : [RETOS[5](n)[1], [square(n), percent(10, 10 * n), percent(50, 10 * n), ...[3, 4, 5, 6].flatMap((a) => [4, 5, 6].map((c) => parMul(n, a, c)))],
        [...span(4, 9).map((b) => fromMul(100, n, b)), ...span(3, 9).map((q) => divAdd(n * q, n, 15)), percent(20, 10 * n), percent(25, 10 * n), percent(25, 100 * n), square(10 * n)]],
};
const RECIPES = { suma: SUMA, resta: RESTA, tablas: TABLAS, division: DIVISION, dobles: DOBLES, retos: RETOS };

/** El tipo que hace de verdad alguien de ese nivel: a 1.º no le salen divisiones, sino dobles y mitades. */
export function kindFor(kind, level) {
  let k = kind;
  while (level < KINDS[k].from) k = KINDS[k].below;
  return k;
}
const memo = new Map();
/**
 * Todas las operaciones de una carta, un tipo y un nivel, sin repetir, de más fácil a más difícil. Se guardan las de cada tabla suelta (unos 9 MB como
 * mucho); con varias tablas elegidas se juntan al pedirlas y no se guardan: hay 255 combinaciones y llenarían la memoria del servidor.
 * @param {{ n:number, level:number, kind:string, tables?:number[]|null }} o   tables: solo las tablas elegidas (tablas y divisiones)
 * @returns {ReadonlyArray<ReadonlyArray<object>>}   [peldaño 1, 2 y 3]
 */
export function bank({ n, level, kind, tables = null }) {
  const real = kindFor(kind, level), ts = tables?.length && (real === 'tablas' || real === 'division') ? TABLES.filter((t) => tables.includes(t)) : null;
  if (ts?.length > 1) {
    const each = ts.map((t) => bank({ n, level, kind: real, tables: [t] }));
    return [0, 1, 2].map((i) => [...new Map(each.flatMap((steps) => steps[i]).map((o) => [o.text, o])).values()]);
  }
  const id = `${real}|${level}|${n}|${ts ?? ''}`;
  let found = memo.get(id);
  if (!found) {
    const courseOf = ts ? (o) => Math.min(level, plainCourse(o)) : () => level;
    found = Object.freeze((real === 'division' && ts ? divideByTables(n, ts, level) : RECIPES[real][level](n, ts)).map((list, i) => {
      const seen = new Set();
      return Object.freeze(list.filter((o) => sensible(o, n) && !seen.has(o.text) && seen.add(o.text)).map((o) => ({ ...finish(o, n, level, i + 1), course: courseOf(o) })).map(Object.freeze));
    }));
    memo.set(id, found);
  }
  return found;
}
/** Con tablas elegidas, a 6.º también le sale 2 × 3: el curso en el que se da de verdad. Por él se paga y se apunta. */
const plainCourse = ({ skill, a, b, kind }) => (skill === 'largas' ? 5 : skill === 'decenas' ? 4 : kind === 'tablas' && [a, b].some((x) => EASY.includes(x)) ? 2 : 3);
function finish(o, n, level, step) {
  const long = o.kind === 'retos' || o.skill === 'largas' || (o.a > 10 && o.b > 10 && unit(o.a) && unit(o.b));
  return ({ short: o.text, ...o, n, level, step, mark: markOf(o.text, n), shortMark: markOf(o.short ?? o.text, n), seconds: SECONDS.byLevel[level] + (step === 3 ? SECONDS.hardStep : 0) + (long ? SECONDS.long : 0) });
}
/** De los tipos elegidos, los que se dan en ese nivel; solo si no hay ninguno, lo de antes (tablas en 1.º → dobles). Así se practica lo que se ha pedido. */
export function kindsAt(kinds, level) {
  const now = kinds.filter((k) => level >= KINDS[k].from);
  return now.length ? now : [...new Set(kinds.map((k) => kindFor(k, level)))];
}
function chooseKind({ level, kinds }, rnd) {
  if (kinds?.length) return pickOf(kindsAt(kinds, level), rnd);
  const mix = Object.entries(MIX[level]), total = mix.reduce((s, [, w]) => s + w, 0);
  let x = rnd() * total;
  for (const [kind, w] of mix) { x -= w; if (x < 0) return kind; }
  return mix[0][0];
}
/**
 * Una operación para una carta.
 * @param {{ n:number, level:number, kinds?:string[]|null, tables?:number[]|null, step?:1|2|3, avoid?:Iterable<string>, again?:string[] }} o
 *   n: el número de la carta · kinds: lo elegido en la sala; vacío, «lo de su curso» · avoid: `key` de las que ya tiene en la mano o acaba de hacer ·
 *   again: `key` de las que se le resistieron hace poco: vuelven de vez en cuando
 */
export function makeOp({ n, level, kinds = null, tables = null, step = STEPS.start, avoid = [], again = [] }, rnd) {
  const no = new Set(avoid);
  if (again.length && rnd() < AGAIN) {
    const options = (kinds?.length ? kindsAt(kinds, level) : Object.keys(MIX[level])).flatMap((kind) => bank({ n, level, kind, tables }).flat()).filter((o) => again.includes(o.key) && !no.has(o.key));
    if (options.length) return pickOf(options, rnd);
  }
  for (let tries = 0; tries < 4; tries++) {
    const options = bank({ n, level, kind: chooseKind({ level, kinds }, rnd), tables })[step - 1].filter((o) => !no.has(o.key));
    if (options.length) return pickOf(options, rnd);
  }
  // casi no quedan de ese peldaño: de cualquiera, y si hace falta de otra de las que tocan. Solo se repite si no hay ninguna más
  const kind = chooseKind({ level, kinds }, rnd), others = (kinds?.length ? kindsAt(kinds, level) : Object.keys(MIX[level])).filter((k) => k !== kind);
  for (const k of [kind, ...others]) {
    const fresh = bank({ n, level, kind: k, tables }).flat().filter((o) => !no.has(o.key));
    if (fresh.length) return pickOf(fresh, rnd);
  }
  return pickOf(bank({ n, level, kind, tables }).flat(), rnd);
}
/** Lo que viaja a las pantallas mientras no está resuelta: ni resultado ni peldaño ni nivel. */
export const publicOp = (op) => ({ text: op.text, mark: op.mark, short: op.short, shortMark: op.shortMark, seconds: op.seconds });
export const secondsOf = (op, calm = false) => op.seconds * (calm ? SECONDS.calm : 1);
/** ¿Está bien lo que ha escrito? Admite espacios y ceros delante; nada más. */
export function check(op, typed) {
  const text = String(typed ?? '').trim();
  return /^\d{1,5}$/.test(text) && Number(text) === op.result;
}

// ═════════════════════════ Que se ajuste solo ═════════════════════════
/** Dónde está cada cual: su curso (`base`), el nivel y el peldaño que le salen ahora y las que lleva bien seguidas. Se guarda entre partidas. */
export const startTrack = (base, step = STEPS.start) => ({ base, level: base, step, run: 0 });
/** Con qué peldaño se estrena un curso: de septiembre a diciembre, el fácil (aún no han dado lo del curso); después, el del curso. `month`: de 1 a 12, lo pone el servidor. */
export const firstStep = (month) => (month >= 9 ? STEPS.autumn : STEPS.start);
/** Lo más abajo que se llega: dos cursos menos que el suyo, sin dejar de practicar lo elegido en la sala (con tablas elegidas, no se baja de 2.º). */
export const floorOf = (base, kinds = null) => Math.min(base, Math.max(1, base - STEPS.levelsDown, ...(kinds?.length ? [Math.min(...kinds.map((k) => KINDS[k].from))] : [])));
/**
 * Un fallo baja un peldaño; tres seguidas bien lo suben. Debajo del 1 está el curso de antes; por encima de su curso no se pasa. Se nota en las
 * cartas que se roban después: las que ya se tienen no cambian. No se enseña nunca: ni a quien juega ni a los demás.
 */
export function nextStep({ base, level, step, run }, ok, { kinds = null } = {}) {
  if (!ok) {
    if (step > STEPS.min) return { base, level, step: step - 1, run: 0 };
    return level > floorOf(base, kinds) ? { base, level: level - 1, step: STEPS.start, run: 0 } : { base, level, step, run: 0 };
  }
  if (run + 1 < STEPS.up) return { base, level, step, run: run + 1 };
  if (step < STEPS.max && (level === base || step < STEPS.start)) return { base, level, step: step + 1, run: 0 };
  return level < base ? { base, level: level + 1, step: STEPS.min, run: 0 } : { base, level, step, run: 0 };
}
/** Al empezar otra partida se conserva dónde iba, salvo que haya cambiado de curso. */
export const resumeTrack = (saved, base, step = STEPS.start) => (saved?.base === base && LEVELS.includes(saved.level) && saved.level <= base && [1, 2, 3].includes(saved.step) ? { base, level: saved.level, step: saved.step, run: 0 } : startTrack(base, step));
/** «¿Y tú?»: la operación con la que juega quien espera. SIEMPRE una suya, del nivel y el peldaño que le tocan, con el mismo número de carta: la de quien calcula no la ve nadie más. */
export const sideOp = (n, { level, step, kinds = null, tables = null, avoid = [] }, rnd) => makeOp({ n, level, step, kinds, tables, avoid }, rnd);

// ═════════════════════════ Lo que se resiste ═════════════════════════
/** La lista del final: las falladas sin repetir, la última primero, diez como mucho. `list`: [{ key, text, result }] en orden */
export function resisted(list, max = 10) {
  const byKey = new Map();
  for (const o of list) { byKey.delete(o.key); byKey.set(o.key, { key: o.key, text: o.text, result: o.result, trick: trick(o) }); }
  return [...byKey.values()].reverse().slice(0, max);
}

// ═════════════════════════ El truco ═════════════════════════
const eq = (a, s, b, r) => `${a} ${s} ${b} = ${r}`;
const chain = (...steps) => (steps.length > 1 ? `${steps.slice(0, -1).join(', ')} y ${steps.at(-1)}.` : `${steps[0]}.`);
/** Un truco corto y verdadero, sin dividir hasta 2.º (se da en 3.º): cada igualdad que escribe se comprueba en los tests, y la última da el resultado. */
export function trick(op) {
  if (op.kind === 'suma') return trickAdd(Math.max(op.a, op.b), Math.min(op.a, op.b));
  if (op.kind === 'resta') return trickSub(op.a, op.b);
  if (op.kind === 'tablas') return trickMul(op.a, op.b, op.level);
  if (op.kind === 'division') return trickDiv(op.a, op.b);
  if (op.kind === 'dobles') return op.skill === 'dobles' ? trickTwice(op.a) : trickHalf(op.a, op.level);
  return trickReto(op);
}
function trickAdd(a, b) {
  const r = a + b, gap = 10 - unit(a);
  if (b <= 3) return `Empieza en ${a} y cuenta ${b} más: ${span(a + 1, r).join(', ')}.`;
  if (b < 10 && unit(a) === 0) return `${a} y ${b} unidades más: ${eq(a, '+', b, r)}.`;
  if (r <= 10) return `Pon ${a} en la cabeza y cuenta ${b} más con los dedos: llegas a ${r}.`;
  if (a > 10) for (const m of [100, 200, 300, 10, 20, 30]) for (const [x, y] of [[a, b], [b, a]]) if (m > y && m - y <= 2 && (m >= 100 || carry(a, b))) return `${y} es casi ${m}: ${chain(eq(x, '+', m, x + m), eq(x + m, '−', m - y, r))}`;
  if (b < 10 && b >= gap) return `Llega a la decena: ${chain(eq(a, '+', gap, a + gap), ...(b > gap ? [eq(a + gap, '+', b - gap, r)] : []))}`;
  if (b < 10) return `Suma solo las unidades: ${chain(eq(unit(a), '+', b, unit(a) + b), eq(a, '+', b, r))}`;
  const steps = [], parts = [floor(b / 100) * 100, floor((b % 100) / 10) * 10, b % 10].filter(Boolean);
  let at = a;
  for (const p of parts) { steps.push(eq(at, '+', p, at + p)); at += p; }
  if (parts.length > 1) return `Por partes: ${chain(...steps)}`;
  if (a % 10 === 0) return `Piensa en decenas: ${chain(eq(a / 10, '+', b / 10, r / 10), eq(a, '+', b, r))}`;
  const tens = a - unit(a);
  return `Suma primero las decenas: ${chain(eq(tens, '+', b, tens + b), eq(tens + b, '+', unit(a), r))}`;
}
function trickSub(a, b) {
  const r = a - b;
  if (b <= 3) return `Empieza en ${a} y cuenta ${b} hacia atrás: ${span(r, a - 1).reverse().join(', ')}.`;
  if (a > 10) for (const m of [1000, 200, 100, 30, 20, 10]) if (m > b && m - b <= 2 && a >= m && (m >= 100 || borrow(a, b))) return `${b} es casi ${m}: ${chain(eq(a, '−', m, a - m), eq(a - m, '+', m - b, r))}`;
  if (a % 100 === 0 && b % 10 && b < 100) { const up = (floor(b / 10) + 1) * 10; return up === a ? `Cuenta de ${b} a ${a}: ${chain(eq(b, '+', r, a), eq(a, '−', b, r))}` : `Ve de ${b} a ${a}: ${chain(eq(b, '+', up - b, up), eq(up, '+', a - up, a), eq(up - b, '+', a - up, r))}`; }
  if (b < 10 && a > 10) {
    if (unit(a) >= b) return `Quita solo de las unidades: ${chain(eq(unit(a), '−', b, unit(a) - b), eq(a, '−', b, r))}`;
    if (unit(a)) return `Baja a la decena: ${chain(eq(a, '−', unit(a), a - unit(a)), eq(a - unit(a), '−', b - unit(a), r))}`;
    return `Quítaselo a una sola decena: ${chain(eq(10, '−', b, 10 - b), eq(a - 10, '+', 10 - b, r))}`;
  }
  if (b < 10) return `Piénsalo sumando: ¿cuánto le falta a ${b} para llegar a ${a}? ${chain(eq(b, '+', r, a), eq(a, '−', b, r))}`;
  const steps = [], parts = [floor(b / 1000) * 1000, floor((b % 1000) / 100) * 100, floor((b % 100) / 10) * 10, b % 10].filter(Boolean);
  let at = a;
  for (const p of parts) { steps.push(eq(at, '−', p, at - p)); at -= p; }
  return parts.length > 1 ? `Por partes: ${chain(...steps)}` : `Quita las decenas: ${chain(eq(floor(a / 10), '−', b / 10, floor(a / 10) - b / 10), eq(a, '−', b, r))}`;
}
function trickMul(a, b, level) {
  const has = (x) => a === x || b === x, other = (x) => (a === x ? b : a), r = a * b;
  const strip = (x) => { let z = 0; while (x % 10 === 0) { x /= 10; z++; } return [x, z]; };
  if (has(1)) return `Por 1 se queda igual: ${eq(a, '×', b, r)}.`;                  // en las cartas no sale; en Birds sí
  const [sa, za] = strip(a), [sb, zb] = strip(b);
  if (za + zb && sa * sb !== sa && sa * sb !== sb) return `Quita ${za + zb === 1 ? 'el cero' : 'los ceros'} y ${za + zb === 1 ? 'ponlo' : 'ponlos'} al final: ${chain(eq(sa, '×', sb, sa * sb), eq(a, '×', b, r))}`;
  if (za + zb) return `Por ${sa === 1 ? a : b}: escribe el ${sa === 1 ? b : a} y ${za + zb === 1 ? 'un cero detrás' : 'los ceros detrás'}. ${eq(a, '×', b, r)}.`;
  if (has(2)) return `Por 2 es el doble: ${eq(other(2), '+', other(2), r)}.`;
  if (has(99)) { const x = other(99); return `99 es casi 100: ${chain(eq(x, '×', 100, 100 * x), eq(100 * x, '−', x, r))}`; }
  if (has(25)) { const x = other(25); return `Por 25 es por 100 y entre 4: ${chain(eq(x, '×', 100, 100 * x), eq(100 * x, ':', 4, r))}`; }
  if (has(125)) { const x = other(125); return `Por partes: ${chain(eq(x, '×', 100, 100 * x), eq(x, '×', 25, 25 * x), eq(100 * x, '+', 25 * x, r))}`; }
  if (has(9)) { const x = other(9); return `9 es casi 10: ${chain(eq(x, '×', 10, 10 * x), eq(10 * x, '−', x, r))}`; }
  if (has(11)) { const x = other(11); return `11 es 10 y uno más: ${chain(eq(x, '×', 10, 10 * x), eq(10 * x, '+', x, r))}`; }
  if (has(5) && level < 3) return `Cuenta de 5 en 5: ${span(5, r, 5).join(', ')}.`;
  if (has(5)) { const x = other(5); return `Por 5 es la mitad que por 10: ${chain(eq(x, '×', 10, 10 * x), eq(10 * x, ':', 2, r))}`; }
  if (a > 10 || b > 10) { const x = Math.max(a, b), y = Math.min(a, b), t = floor(x / 10) * 10, u = unit(x); return `Por partes: ${chain(eq(t, '×', y, t * y), eq(u, '×', y, u * y), eq(t * y, '+', u * y, r))}`; }
  if (has(4)) { const x = other(4); return `Por 4 es el doble del doble: ${chain(eq(x, '+', x, 2 * x), eq(2 * x, '+', 2 * x, r))}`; }
  if (has(3)) { const x = other(3); return `Por 3 es el doble y uno más: ${chain(eq(x, '+', x, 2 * x), eq(2 * x, '+', x, r))}`; }
  if (has(6)) { const x = other(6); return `Por 6 es por 5 y uno más: ${chain(eq(x, '×', 5, 5 * x), eq(5 * x, '+', x, r))}`; }
  if (has(8)) { const x = other(8); return `Por 8 es el doble de por 4: ${chain(eq(x, '×', 4, 4 * x), eq(4 * x, '+', 4 * x, r))}`; }
  return `Por 7 es por 5 y por 2: ${chain(eq(a, '×', 5, 5 * a), eq(a, '×', 2, 2 * a), eq(5 * a, '+', 2 * a, r))}`;
}
function trickDiv(a, b) {
  const q = a / b;
  if (b === 10) return `Entre 10: quita un cero. ${eq(a, ':', b, q)}.`;
  if (b % 10 === 0 && a % 10 === 0) return `Quita un cero a cada uno: ${chain(eq(a / 10, ':', b / 10, q), eq(a, ':', b, q))}`;
  if (b === 25) return `En 100 hay 4 veces 25: ${chain(eq(q, '×', 25, a), eq(a, ':', b, q))}`;
  if (b === 2) return `Entre 2 es la mitad: ${chain(eq(q, '+', q, a), eq(a, ':', b, q))}`;
  if (q > 10 && q % 10) { const t = floor(q / 10) * 10, u = unit(q); return `Reparte por partes: ${chain(eq(t * b, ':', b, t), eq(u * b, ':', b, u), eq(t, '+', u, q))}`; }
  return `¿${b} por cuánto da ${a}? ${chain(eq(b, '×', q, a), eq(a, ':', b, q))}`;
}
const split = (x) => { const top = 10 ** (String(x).length - 1); return [floor(x / top) * top, x % top]; };
function trickTwice(a) {
  const [t, u] = split(a);
  return a < 10 || !u ? `El doble es sumarlo dos veces: ${eq(a, '+', a, 2 * a)}.` : `Dobla cada parte: ${chain(eq(t, '+', t, 2 * t), eq(u, '+', u, 2 * u), eq(2 * t, '+', 2 * u, 2 * a))}`;
}
function trickHalf(a, level) {
  const [t, u] = split(a);
  if (a <= 20 || !u) return `¿Qué número sumado dos veces da ${a}? ${eq(a / 2, '+', a / 2, a)}: la mitad es ${a / 2}.`;
  if (t / 2 % 1 || u % 2) return `¿Qué número sumado dos veces da ${a}? ${eq(a / 2, '+', a / 2, a)}: la mitad es ${a / 2}.`;
  if (level < 3) return `Parte cada trozo: la mitad de ${t} es ${t / 2} y la mitad de ${u} es ${u / 2}. ${eq(t / 2, '+', u / 2, a / 2)}.`;
  return `Parte cada trozo: ${chain(eq(t, ':', 2, t / 2), eq(u, ':', 2, u / 2), eq(t / 2, '+', u / 2, a / 2))}`;
}
function trickReto({ form, args: [a, b, c], result }) {
  if (form === 'mulAdd') return `Primero se multiplica: ${chain(eq(a, '×', b, a * b), eq(a * b, '+', c, result))}`;
  if (form === 'addMul') return `Aunque la suma vaya delante, primero se multiplica: ${chain(eq(b, '×', c, b * c), eq(a, '+', b * c, result))}`;
  if (form === 'fromMul') return `Primero se multiplica y luego se resta: ${chain(eq(b, '×', c, b * c), eq(a, '−', b * c, result))}`;
  if (form === 'divAdd') return `Primero se divide: ${chain(eq(a, ':', b, a / b), eq(a / b, '+', c, result))}`;
  if (form === 'parMul') return `Primero, lo del paréntesis: ${chain(eq(a, '+', b, a + b), eq(a + b, '×', c, result))}`;
  if (form === 'square') return `Al cuadrado es por sí mismo: ${eq(a, '×', a, result)}.`;
  if (form === 'quarter') return `La cuarta parte es la mitad de la mitad: ${chain(eq(a, ':', 2, a / 2), eq(a / 2, ':', 2, result))}`;
  if (a === 10) return `El 10 % es dividir entre 10: ${eq(b, ':', 10, result)}.`;
  if (a === 50) return `El 50 % es la mitad: ${eq(b, ':', 2, result)}.`;
  if (a === 25) return `El 25 % es la cuarta parte: ${eq(b, ':', 4, result)}.`;
  if (a === 75) return `El 75 % son tres cuartas partes: ${chain(eq(b, ':', 4, b / 4), eq(b / 4, '×', 3, result))}`;
  if (b % 10) return `El 20 % es la quinta parte: ${eq(b, ':', 5, result)}.`;
  return `El 20 % es el doble del 10 %: ${chain(eq(b, ':', 10, b / 10), eq(b / 10, '+', b / 10, result))}`;
}
