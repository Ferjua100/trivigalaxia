// El cálculo de las cartas (shared/clasicos/calculo.js): se comprueban TODAS las operaciones que pueden salir, no una muestra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../../shared/clasicos/calculo.js';

const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
/** Recorre todo: cada curso, tipo, número y peldaño; y las tablas y divisiones, además, con cada tabla sola. */
function each(fn) {
  for (const level of C.LEVELS) for (const kind of C.KIND_IDS) {
    if (C.kindFor(kind, level) !== kind) continue;
    for (const n of DIGITS) for (const tables of [null, ...(kind === 'tablas' || kind === 'division' ? C.TABLES.map((t) => [t]) : [])]) fn(C.bank({ n, level, kind, tables }), { n, level, kind, tables });
  }
}
/** Un calculador aparte, que solo sabe leer el texto: así el resultado no lo comprueba quien lo ha escrito. */
function solveText(text) {
  const t = text.replace(/^El doble de (\d+)$/, '$1 × 2').replace(/^La mitad de (\d+)$/, '$1 : 2').replace(/^La cuarta parte de (\d+)$/, '$1 : 4').replace(/^El (\d+) % de (\d+)$/, '$1 × $2 : 100').replace(/^(\d+) al cuadrado$/, '$1 × $1');
  assert.match(t, /^[\d +−×:()]+$/, text);
  return Function(`return ${t.replaceAll('−', '-').replaceAll('×', '*').replaceAll(':', '/')}`)();
}

test('es un módulo puro: ni imports, ni DOM, ni reloj, ni azar propio', () => {
  const src = readFileSync(new URL('../../shared/clasicos/calculo.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(src, /^import|\b(document|window|process|Date|Math\.random)\b/m);
});
test('siempre hay de dónde elegir: cada curso, tipo, número y peldaño', () => {
  each((steps, o) => { assert.equal(steps.length, 3); steps.forEach((list, i) => assert.ok(list.length >= 1, `${JSON.stringify(o)} peldaño ${i + 1}`)); });
});
test('todas dan un entero mayor que cero, y es el que sale leyendo el texto', () => {
  let count = 0;
  each((steps, o) => { for (const op of steps.flat()) { count++; assert.equal(op.result, solveText(op.text), op.text); assert.ok(Number.isInteger(op.result) && op.result >= 1 && op.result <= 9999, `${op.text} ${JSON.stringify(o)}`); } });
  assert.ok(count > 25_000, `${count}`);
});
test('el número de la carta se ve en todas, y `mark` lo señala también en el texto corto', () => {
  each((steps, { n }) => { for (const op of steps.flat()) { assert.equal(op.text[op.mark], String(n), op.text); assert.equal(op.short[op.shortMark], String(n), op.short); assert.ok(op.short.length <= 13, op.short); } });
});
test('ninguna es tonta: ni 0 ni 1 sueltos multiplicando o dividiendo, ni sumar o quitar 0, ni un número menos él mismo', () => {
  each((steps) => { for (const op of steps.flat()) {
    const numbers = op.text.match(/\d+/g).map(Number);
    assert.ok(!numbers.includes(0), op.text);
    if (op.kind !== 'suma' && op.kind !== 'resta') assert.ok(!numbers.includes(1), op.text);
    if (op.kind === 'resta') assert.notEqual(op.a, op.b);
  } });
  // sumar o quitar 1 solo se ve en 1.º, y poco
  for (const level of [2, 3, 4, 5, 6]) for (const n of DIGITS) for (const kind of ['suma', 'resta']) for (const op of C.bank({ n, level, kind }).flat()) assert.ok(op.a !== 1 && op.b !== 1, op.text);
});
test('cada curso, dentro de sus números', () => {
  const max = { 1: 60, 2: 120, 3: 250, 4: 1800, 5: 5600, 6: 9000 };
  each((steps, o) => { if (o.tables) return; for (const op of steps.flat()) for (const x of [...op.text.match(/\d+/g).map(Number), op.result]) assert.ok(x <= max[o.level], `${op.text} = ${op.result} en ${o.level}.º`); });
  for (const n of DIGITS) for (const op of C.bank({ n, level: 1, kind: 'suma' }).flat()) assert.ok(op.result <= 50, op.text);
});
test('las tablas elegidas son las que salen', () => {
  for (const level of [2, 3, 4, 5, 6]) for (const t of C.TABLES) for (const n of DIGITS) for (const op of C.bank({ n, level, kind: 'tablas', tables: [t] }).flat()) assert.ok([op.a, op.b].some((x) => x === t || x === 10 * t), `${op.text} con la tabla del ${t}`);
  for (const op of C.bank({ n: 8, level: 4, kind: 'division', tables: [7] })[1]) assert.equal(op.b, 7, op.text);
});
test('varias tablas: salen de todas, sin repetir, y no se guardan (serían 255 combinaciones en la memoria del servidor)', () => {
  const two = C.bank({ n: 8, level: 3, kind: 'tablas', tables: [7, 3] })[1]; assert.deepEqual(two.map((o) => o.text).sort(), ['3 × 8', '7 × 8', '8 × 3', '8 × 7']);
  assert.notEqual(C.bank({ n: 8, level: 3, kind: 'tablas', tables: [7, 3] }), C.bank({ n: 8, level: 3, kind: 'tablas', tables: [7, 3] })); assert.equal(C.bank({ n: 8, level: 3, kind: 'tablas', tables: [7] }), C.bank({ n: 8, level: 3, kind: 'tablas', tables: [7] }));
  for (const level of C.LEVELS) for (const n of DIGITS) for (const kind of ['tablas', 'division']) for (const list of C.bank({ n, level, kind, tables: [2, 5, 9] })) assert.ok(list.length);
});
test('los tiempos: nunca menos de 20 s, y con calma el doble', () => {
  each((steps, { level }) => { for (const op of steps.flat()) { assert.ok(op.seconds >= C.SECONDS.byLevel[level] && op.seconds <= 45, op.text); assert.equal(C.secondsOf(op, true), 2 * op.seconds); } });
  assert.equal(C.bank({ n: 7, level: 1, kind: 'suma' })[0][0].seconds, 30);
});
test('trucos: cortos, y cada igualdad que escriben es verdad; la última da el resultado', () => {
  let chains = 0;
  each((steps) => { for (const op of steps.flat()) {
    const text = C.trick(op);
    assert.ok(text.length <= 130, `${text.length}: ${text}`);
    assert.doesNotMatch(text, /undefined|NaN|\d\.\d/);
    const found = [...text.matchAll(/(\d+) ([+−×:]) (\d+) = (\d+)/g)];
    for (const [all, a, s, b, r] of found) { assert.equal({ '+': +a + +b, '−': a - b, '×': a * b, ':': a / b }[s], +r, `${op.text} → ${all}`); }
    if (found.length) { chains++; const last = found.at(-1).slice(1).map(Number); assert.ok(+last[3] === op.result || text.includes(`la mitad es ${op.result}`), `${op.text} = ${op.result} → ${text}`); }
    else assert.ok(new RegExp(`\\b${op.result}\\b`).test(text), `${op.text} → ${text}`);
  } });
  assert.ok(chains > 20_000);
});
test('makeOp: del curso y del peldaño, sin repetir las que ya tiene, y siempre da una', () => {
  const rnd = rng(1);
  for (const level of C.LEVELS) for (const n of DIGITS) for (const step of [1, 2, 3]) for (let k = 0; k < 40; k++) {
    const op = C.makeOp({ n, level, step }, rnd);
    assert.equal(op.n, n); assert.equal(op.level, level); assert.equal(op.step, step); assert.ok(op.kind in C.MIX[level]);
  }
  const hand = [];
  for (let k = 0; k < 6; k++) hand.push(C.makeOp({ n: 7, level: 3, kinds: ['tablas'], avoid: hand.map((o) => o.key) }, rnd));
  assert.equal(new Set(hand.map((o) => o.key)).size, 6);
  const all = C.bank({ n: 7, level: 2, kind: 'tablas', tables: [3] }).flat().map((o) => o.key);
  assert.ok(C.makeOp({ n: 7, level: 2, kinds: ['tablas'], tables: [3], avoid: all }, rnd));      // no queda otra: repite, no se cuelga
});
test('makeOp: no repite mientras quede alguna, aunque sea de otro tipo o de otro peldaño', () => {
  const rnd = rng(11);
  for (const level of C.LEVELS) for (const kinds of [null, ['suma', 'dobles'], ['retos', 'division']]) for (const n of [1, 5, 9]) {
    const all = new Set((kinds ? C.kindsAt(kinds, level) : Object.keys(C.MIX[level])).flatMap((kind) => C.bank({ n, level, kind }).flat().map((o) => o.key))), had = new Set();
    for (let k = 0; k < Math.min(all.size, 60); k++) { const { key, text } = C.makeOp({ n, level, kinds, step: 1 + (k % 3), avoid: had }, rnd); assert.ok(!had.has(key), `${level}.º, el ${n}: ${text} otra vez, y quedaban ${all.size - had.size}`); had.add(key); }
  }
});
test('con divisiones elegidas, a 1.º y 2.º les salen dobles y mitades; con retos, a 4.º tablas', () => {
  const rnd = rng(2);
  for (const level of [1, 2]) for (const n of DIGITS) assert.equal(C.makeOp({ n, level, kinds: ['division'] }, rnd).kind, 'dobles');
  assert.equal(C.makeOp({ n: 4, level: 1, kinds: ['tablas'] }, rnd).kind, 'dobles');
  assert.equal(C.makeOp({ n: 4, level: 4, kinds: ['retos'] }, rnd).kind, 'tablas');
});
test('con varios tipos elegidos, quien baja de curso sigue con lo elegido que ya se da: ni un doble con tablas y divisiones', () => {
  const rnd = rng(21), kinds = ['tablas', 'division'], tables = [7, 8], low = C.nextStep(C.startTrack(3, 1), false, { kinds });
  assert.equal(low.level, 2, 'en 3.º, un fallo en el peldaño fácil baja a 2.º');
  for (let k = 0; k < 600; k++) { const op = C.makeOp({ n: k % 10, level: low.level, step: low.step, kinds, tables, again: ['7x8', '80/2'], avoid: [] }, rnd); assert.ok(op.kind === 'tablas' && [op.a, op.b].some((x) => tables.includes(x)), op.text); }
  for (let k = 0; k < 200; k++) assert.equal(C.makeOp({ n: k % 10, level: 1, kinds: ['suma', 'tablas'] }, rnd).kind, 'suma', 'a 1.º le salen las sumas elegidas');
  assert.deepEqual([C.kindsAt(kinds, 2), C.kindsAt(kinds, 3), C.kindsAt(kinds, 1), C.kindsAt(['retos'], 4)], [['tablas'], kinds, ['dobles'], ['tablas']]);
});
test('con tablas elegidas, cada operación lleva el curso en el que se da: 2 × 3 no es de 6.º', () => {
  const course = (level, kind, text, tables) => C.bank({ n: Number(text.match(/\d+/g).at(-1)) % 10, level, kind, tables }).flat().find((o) => o.text === text)?.course;
  assert.equal(course(6, 'tablas', '2 × 3', [2]), 2); assert.equal(course(6, 'tablas', '7 × 8', [7]), 3); assert.equal(course(2, 'tablas', '7 × 8', [7]), 2);
  for (const level of C.LEVELS) for (const kind of C.KIND_IDS) for (const n of DIGITS) {
    for (const op of C.bank({ n, level, kind }).flat()) assert.equal(op.course, level, op.text);
    for (const op of C.bank({ n, level, kind, tables: [2, 7] }).flat()) assert.ok(op.course >= 1 && op.course <= level, op.text);
  }
});
test('lo que se resistió vuelve, pero no siempre', () => {
  const rnd = rng(3); let back = 0;
  for (let k = 0; k < 2000; k++) if (C.makeOp({ n: 7, level: 3, again: ['7x8'] }, rnd).key === '7x8') back++;
  assert.ok(back > 700 && back < 1100, `${back}`);
  assert.ok(C.makeOp({ n: 3, level: 3, again: ['7x8'] }, rnd));                                   // el 3 no puede llevarla
});
test('check: solo números, con espacios o ceros delante', () => {
  const op = C.bank({ n: 7, level: 3, kind: 'tablas' }).flat().find((o) => o.key === '7x8');
  for (const good of ['56', ' 56 ', '056', 56]) assert.equal(C.check(op, good), true, good);
  for (const bad of ['', null, undefined, '55', '5 6', '56.0', '5.6e1', 'cincuenta', '-56', {}, []]) assert.equal(C.check(op, bad), false, String(bad));
  assert.deepEqual(Object.keys(C.publicOp(op)).sort(), ['mark', 'seconds', 'short', 'shortMark', 'text']);
});
test('el peldaño: baja con un fallo, sube con tres seguidas, no pasa de su curso ni baja más de dos', () => {
  const run = (t, oks, o) => [...oks].reduce((x, ok) => C.nextStep(x, ok === '1', o), t), at = (t) => `${t.level}.${t.step}`;
  const t = C.startTrack(4); assert.equal(at(t), '4.2');
  assert.equal(at(run(t, '0')), '4.1'); assert.equal(at(run(t, '00')), '3.2'); assert.equal(at(run(t, '0000000000')), '2.1');
  assert.equal(at(run(t, '110111')), '4.2'); assert.equal(at(run(t, '111')), '4.3'); assert.equal(at(run(t, '111111111111')), '4.3');
  assert.equal(at(run(t, '00111')), '4.1'); assert.equal(at(run(t, '00111111')), '4.2');
  assert.equal(at(run(C.startTrack(3), '0000000', { kinds: ['tablas'] })), '2.1'); assert.equal(at(run(C.startTrack(1), '00000')), '1.1');
  assert.equal(at(run(C.startTrack(2), '00000', { kinds: ['division'] })), '2.1');
  assert.deepEqual(C.resumeTrack({ base: 4, level: 3, step: 1, run: 2 }, 4), { base: 4, level: 3, step: 1, run: 0 }); assert.equal(at(C.resumeTrack({ base: 3, level: 3, step: 3 }, 4)), '4.2'); assert.equal(at(C.resumeTrack(null, 5)), '5.2');
});
test('«¿Y tú?»: siempre una suya, de su nivel y su peldaño, con el mismo número de carta', () => {
  const rnd = rng(4);
  for (const level of C.LEVELS) for (const step of [1, 2, 3]) { const op = C.sideOp(7, { level, step }, rnd); assert.equal(op.level, level); assert.equal(op.step, step); assert.equal(op.n, 7); }
});
test('las tablas elegidas se practican tal cual de 2.º a 6.º: la del 7 en el 8 es 7 × 8, también en 6.º', () => {
  for (const level of [2, 3, 4, 5, 6]) for (const t of C.TABLES) for (const n of DIGITS) {
    const other = n === 0 ? 10 : n === 1 ? 11 : n, want = [...new Set([`${other} × ${t}`, `${t} × ${other}`])].sort();
    for (const step of [0, 1]) assert.deepEqual(C.bank({ n, level, kind: 'tablas', tables: [t] })[step].map((o) => o.text).sort(), want, `${level}.º, carta ${n}, tabla del ${t}`);
  }
  const facts = new Set(DIGITS.flatMap((n) => C.bank({ n, level: 6, kind: 'tablas', tables: [...C.TABLES] })[1]).map((o) => o.fact).filter(Boolean)); assert.equal(facts.size, 44, 'en 6.º salen todas las casillas, menos la de 10 × 10');
});
test('en 1.º, lo que cuesta es pasar de diez, no lo del curso', () => {
  const carry = (step) => { const list = DIGITS.flatMap((n) => C.bank({ n, level: 1, kind: 'suma' })[step]); return list.filter((o) => (o.a % 10) + (o.b % 10) > 9 && o.a % 10 && o.b % 10).length / list.length; };
  assert.ok(carry(0) < carry(2) && carry(1) < carry(2) && carry(1) < 0.2 && carry(2) > 0.6, `${[0, 1, 2].map(carry)}`);
});
test('repartos: hasta 4.º, el peldaño fácil sale de una tabla; en 3.º, tampoco hay que repartir por partes en el del curso', () => {
  const hard = (o) => o.result > 10 && o.result % 10 !== 0;
  for (const level of [3, 4]) for (const n of DIGITS) assert.ok(!C.bank({ n, level, kind: 'division' })[0].some(hard), `${level}.º, carta ${n}`);
  for (const n of DIGITS) assert.ok(!C.bank({ n, level: 3, kind: 'division' })[1].some(hard), `carta ${n}`);
});
test('los tiempos: 48 × 6 y 114 : 6 llevan más; y la misma operación no pierde más de cinco segundos en un curso más alto', () => {
  assert.equal(C.bank({ n: 8, level: 6, kind: 'tablas' })[1].find((o) => o.text === '48 × 6').seconds, 30);
  const seen = new Map();
  for (const level of [3, 4, 5, 6]) for (const kind of C.KIND_IDS) { if (C.kindFor(kind, level) !== kind) continue; for (const n of DIGITS) for (const op of C.bank({ n, level, kind }).flat()) { assert.ok(op.seconds >= (seen.get(op.text) ?? 0) - C.SECONDS.hardStep, op.text); seen.set(op.text, Math.max(op.seconds, seen.get(op.text) ?? 0)); } }
});
test('los trucos de 1.º y 2.º no usan la división, que se da en 3.º', () => {
  for (const level of [1, 2]) for (const kind of C.KIND_IDS) for (const n of DIGITS) for (const tables of [null, [5]]) for (const op of C.bank({ n, level, kind, tables }).flat()) assert.doesNotMatch(C.trick(op), / : \d/, op.text);
});
test('de septiembre a diciembre se empieza por lo fácil', () => {
  assert.deepEqual([1, 6, 8, 9, 12].map(C.firstStep), [2, 2, 2, 1, 1]);
  assert.equal(C.startTrack(3, C.firstStep(10)).step, 1); assert.equal(C.resumeTrack({ base: 2, level: 2, step: 3 }, 3, 1).step, 1); assert.equal(C.resumeTrack({ base: 3, level: 3, step: 3 }, 3, 1).step, 3, 'mismo curso: donde iba');
});
test('la lista del final: sin repetir, la última primero, con su truco', () => {
  const ops = ['7x8', '6x7', '7x8'].map((key) => C.bank({ n: 7, level: 3, kind: 'tablas' }).flat().find((o) => o.key === key));
  assert.deepEqual(C.resisted(ops).map((o) => o.key), ['7x8', '6x7']); assert.match(C.resisted(ops)[0].trick, /56/);
});
