// La pieza de cálculo de los deberes (docs/DEBERES.md §4.3 y §21, unitaria 4): contra la cuenta hecha, una a una.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, check, trick } from '../../shared/clasicos/calculo.js';
import { again, carries, conceptOf, mistakeOf, pick, stepsOf } from '../../server/services/assignments/calc.js';
import { createTestContext } from '../helpers.js';

const op = (kind, a, b, extra = {}) => ({ kind, skill: kind, a, b, level: 3, step: 2, text: `${a} ${kind === 'suma' ? '+' : '−'} ${b}`, result: kind === 'suma' ? a + b : a - b, key: `${a}${kind}${b}`, ...extra });
const mul = (a, b, extra) => ({ kind: 'tablas', skill: 'tablas', a, b, level: 3, step: 2, text: `${a} × ${b}`, result: a * b, key: `${a}x${b}`, ...extra });
const div = (a, b) => ({ kind: 'division', skill: 'division', a, b, level: 3, step: 2, text: `${a} : ${b}`, result: a / b, key: `${a}:${b}` });

test('carries mira todas las cifras, contra la cuenta hecha', () => {
  for (let a = 1; a < 600; a++) {
    for (let b = 1; b < 600; b++) {
      const s = String(a).padStart(3, '0'), t = String(b).padStart(3, '0');
      const sum = [0, 1, 2].some((i) => Number(s.slice(i)) + Number(t.slice(i)) >= 10 ** (3 - i));
      if (carries({ kind: 'suma', a, b }) !== sum) assert.fail(`${a} + ${b}`);
      if (a > b && carries({ kind: 'resta', a, b }) !== [1, 2].some((i) => Number(s.slice(i)) < Number(t.slice(i)))) assert.fail(`${a} − ${b}`);
    }
  }
  assert.ok(carries({ kind: 'resta', a: 430, b: 170 }));
  assert.equal(carries(mul(7, 8)), false);
});

/** Todas las igualdades que escribe un texto, hechas: «12 − 7 = 5». */
const checkSums = (line) => {
  for (const [, left, right] of line.matchAll(/((?:\d+ [+−] )+\d+) = (\d+)/g)) {
    const [first, ...rest] = left.split(' ');
    let total = Number(first);
    for (let i = 0; i < rest.length; i += 2) total += (rest[i] === '+' ? 1 : -1) * Number(rest[i + 1]);
    assert.equal(total, Number(right), line);
  }
};
test('todas las sumas y restas de dos cifras: concepto, pasos y error típico', () => {
  let steps = 0;
  for (let a = 1; a < 100; a++) {
    for (let b = 1; b < 100; b++) {
      for (const kind of a > b ? ['suma', 'resta'] : ['suma']) {
        const o = op(kind, a, b), units = kind === 'suma' ? (a % 10) + (b % 10) > 9 : a % 10 < b % 10, carried = kind === 'suma' ? units || a + b > 99 : units;
        assert.equal(conceptOf(o).id, carried ? `${kind}-llevando` : kind, o.text);
        const s = stepsOf(o);
        assert.equal(Boolean(s), units && Math.max(a, b) > 9, o.text);
        assert.equal(mistakeOf(o, o.result), null);
        if (!s) continue;
        steps += 1;
        assert.equal(s.lines.length, 3);
        s.lines.forEach(checkSums);
        assert.equal(s.kind, kind);
        assert.deepEqual([s.tens[0] * 10 + s.ones[0], s.tens[1] * 10 + s.ones[1]], [a, b]);
        // con los números de sus tres líneas sale el resultado
        const last = (line) => Number(line.match(/(\d+)\.?$/)?.[1]);
        if (kind === 'suma') assert.equal(last(s.lines[2]) * 10 + last(s.lines[0]) - 10, o.result);
        else assert.equal(/ = /.test(s.lines[2]) ? last(s.lines[2]) * 10 + last(s.lines[1]) : last(s.lines[2]), o.result, o.text);
        // no quitar la decena que se abre (o no sumar la que se lleva) deja 10 de diferencia
        const typed = kind === 'suma' ? o.result - 10 : o.result + 10;
        assert.equal(mistakeOf(o, String(typed)).id, kind === 'suma' ? 'suma-decena' : 'resta-decena', o.text);
      }
    }
  }
  assert.ok(steps > 5000);
  assert.deepEqual(stepsOf(op('resta', 42, 17)), {
    kind: 'resta', tens: [4, 1], ones: [2, 7], opened: true,
    lines: ['A 2 no le puedes quitar 7. Abre una decena.', 'Ahora sí: 12 − 7 = 5', 'Te quedaban 3 decenas: 3 − 1 = 2'],
  });
  assert.equal(stepsOf(op('resta', 430, 170)), null, 'de tres cifras, solo el truco');
});

test('nombres de concepto y errores que se reconocen', () => {
  assert.deepEqual(conceptOf(op('suma', 8, 5, { level: 1 })), { id: 'suma-llevando', label: 'sumar pasando por el 10' });
  assert.deepEqual(conceptOf(op('resta', 42, 17)), { id: 'resta-llevando', label: 'restar llevando' });
  assert.deepEqual(conceptOf(mul(7, 3)), { id: 'tabla-7', label: 'la tabla del 7' });
  assert.equal(conceptOf(mul(7, 8, { table: 8 })).id, 'tabla-8', 'manda la que se eligió');
  assert.equal(conceptOf(mul(70, 4)).id, 'tabla-7');
  assert.equal(conceptOf(mul(14, 6)).id, 'multiplicar');
  assert.deepEqual(conceptOf(div(56, 7)), { id: 'division-7', label: 'dividir entre 7' });
  assert.equal(conceptOf(div(114, 6)).id, 'dividir');
  assert.equal(conceptOf({ kind: 'dobles', a: 14 }).id, 'dobles');
  assert.equal(conceptOf({ kind: 'retos', args: [1, 2] }).id, 'retos');

  assert.equal(mistakeOf(op('resta', 63, 28), 45).id, 'resta-decena');
  assert.equal(mistakeOf(op('resta', 64, 28), 44).id, 'resta-reves');
  assert.equal(mistakeOf(op('suma', 27, 15), '32').id, 'suma-decena');
  assert.equal(mistakeOf(op('resta', 430, 170), 340).id, 'resta-reves');
  for (const typed of [49, 63, 48, 64]) assert.equal(mistakeOf(mul(7, 8), typed).id, 'tabla-vecina');
  for (const typed of [null, '', 'hola', 56, 12]) assert.equal(mistakeOf(mul(7, 8), typed), null);
});

test('pick: cada curso, peldaño y operación, con y sin llevar, 5, 10, 15 y 20', () => {
  for (let grade = 1; grade <= 6; grade++) {
    const kinds = Object.keys(KINDS).filter((k) => KINDS[k].from <= grade).map((k) => [k]);
    for (const step of [1, 2, 3]) for (const count of [5, 10, 15, 20]) for (const carry of [false, true]) for (const ops of [[], ...kinds, ['suma', 'resta']]) {
      const list = pick({ ops, grade, step, count, carry, seed: grade * 100 + step * 10 + count }), name = JSON.stringify({ grade, step, ops, carry, count });
      assert.equal(list?.length, count, name);
      assert.equal(new Set(list.map((o) => o.text)).size, count, name);
      for (const o of list) {
        if (carry && (o.kind === 'suma' || o.kind === 'resta')) assert.ok(carries(o), name);
        assert.ok(trick(o) && check(o, String(o.result)) && conceptOf(o).label, name);
      }
    }
  }
  assert.equal(pick({ ops: ['division'], grade: 1, count: 5 }), null, 'lo que no se da en ese curso no sale');
});
test('pick: una tabla sola es solo esa tabla, también con 20, y las iguales van separadas', () => {
  for (let grade = 2; grade <= 6; grade++) for (let t = 2; t <= 9; t++) for (const count of [5, 10, 15, 20]) for (const step of [1, 2, 3]) {
    const list = pick({ ops: ['tablas'], tables: [t], grade, step, count, seed: t * 7 + count });
    assert.equal(list?.length, count);
    assert.ok(list.every((o) => (o.a === t || o.b === t) && o.table === t && conceptOf(o).id === `tabla-${t}`));
    list.forEach((o, i) => assert.ok(!list.slice(Math.max(0, i - 3), i).some((x) => x.key === o.key)));
  }
  const same = () => pick({ ops: ['resta'], carry: true, grade: 3, count: 10, seed: 5 });
  assert.deepEqual(same(), same(), 'misma semilla, misma lista');
});

test('again: otra distinta, del mismo concepto y nunca más difícil', () => {
  let alone = 0, all = 0;
  for (let grade = 1; grade <= 6; grade++) for (const seed of [1, 2, 3, 4]) for (const ops of [[], ['resta'], ['suma'], ...(grade > 1 ? [['tablas']] : [])]) {
    for (const o of pick({ ops, grade, count: 10, seed })) {
      const other = again(o);
      all += 1;
      if (!other) { alone += 1; continue; }
      assert.notEqual(other.key, o.key);
      assert.equal(conceptOf(other).id, conceptOf(o).id);
      assert.ok(other.level < o.level || (other.level === o.level && other.step <= o.step));
    }
  }
  assert.ok(alone / all < 0.02, `sin otra: ${alone} de ${all}`);
  const [first] = pick({ ops: ['tablas'], tables: [7], grade: 3, count: 5, seed: 1 });
  const seen = [first.key];
  for (let i = 0; i < 9; i++) { const other = again(first, seen); assert.ok(other && !seen.includes(other.key)); seen.push(other.key); }
  assert.equal(again(first, seen), null, 'la tabla se acaba: no se inventa otra cosa');
});

test('con Clásicos: hay cuentas, se sabe por dónde va y cada respuesta queda apuntada sin mover su peldaño', async (t) => {
  const { services, db, createUser, close } = await createTestContext();
  t.after(close);
  const { calc } = services.assignments, user = createUser({ grade: 3 });
  assert.equal(calc.available(), true);
  assert.equal(calc.levelOf(user.id), null);
  assert.equal(calc.trackOf(user.id, 3).level, 3);
  services.classics.saveTrack(user.id, { base: 3, level: 2, step: 3 });
  assert.deepEqual([calc.trackOf(user.id, 3), calc.levelOf(user.id)], [{ level: 2, step: 3 }, 2]);
  const [o] = pick({ ops: ['tablas'], tables: [7], grade: 3, count: 5, seed: 2 });
  calc.note(user.id, o, { ok: false, ms: 4000 });
  assert.deepEqual(db.prepare('SELECT skill, level, answers, correct FROM calc_stats WHERE user_id = ?').all(user.id), [{ skill: 'tablas', level: 3, answers: 1, correct: 0 }]);
  assert.equal(services.classics.resistedOf(user.id)[0].text, o.text);
  assert.deepEqual(calc.trackOf(user.id, 3), { level: 2, step: 3 });
  // Sin Clásicos no hay cuentas, y nada más cambia
  const { classics } = services;
  delete services.classics;
  assert.equal(calc.available(), false);
  services.classics = classics;
});
