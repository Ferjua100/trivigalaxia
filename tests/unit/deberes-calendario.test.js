// Días sin clase y salida de los programados (docs/DEBERES.md §12.2, §12.3 y §21, 3). Lo de guardar y mandar, en tests/integration/deberes-programados.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultHolidays, dueOf, easter, isSchool, nextRun, outDay, plus, schoolYear, weekday } from '../../server/services/assignments/calendar.js';
import { spainTime } from '../../server/services/assignments/plans.js';

const H = defaultHolidays(2026);

test('Semana Santa y el curso de cada día', () => {
  assert.deepEqual([2026, 2027, 2028, 2030].map(easter), ['2026-04-05', '2027-03-28', '2028-04-16', '2030-04-21']);
  assert.deepEqual(H.find(({ name }) => name === 'Semana Santa'), { from: '2027-03-19', to: '2027-03-29', name: 'Semana Santa' });
  assert.deepEqual(['2026-08-31', '2026-09-01', '2027-01-10'].map(schoolYear), [2025, 2026, 2026]);
  assert.deepEqual(['2027-01-11', '2027-01-17'].map(weekday), [1, 7]);
});

test('lunes y martes con el lunes fiesta: sale la del martes y la otra se salta', () => {
  assert.equal(outDay('2026-10-12', [1, 2], H), null);
  assert.equal(outDay('2026-10-13', [1, 2], H), '2026-10-13');
  assert.equal(outDay('2026-10-12', [1], H), '2026-10-13');
  assert.equal(outDay('2026-12-28', [1], H), null, 'una semana entera de vacaciones');
});

test('la entrega es siempre posterior a la salida, también si cae en la fiesta del día siguiente', () => {
  const holidays = [...H, { from: '2027-01-12', to: '2027-01-12', name: 'x' }];
  assert.equal(dueOf('2027-01-11', 2, holidays), '2027-01-13');
  for (let i = 0; i < 280; i += 1) {
    const out = plus('2026-09-14', i);
    if (!isSchool(out, holidays)) continue;
    for (let day = 1; day <= 5; day += 1) { const due = dueOf(out, day, holidays); assert.ok(due > out && isSchool(due, holidays), `${out} ${day} ${due}`); }
  }
});

test('reanudar un miércoles no manda el lunes pasado; el mismo día, antes y después de la hora', () => {
  assert.deepEqual(nextRun({ days: [1], at: '14:00' }, '2027-01-13 09:00', H), { planDay: '2027-01-18', nextAt: '2027-01-18 14:00' });
  assert.equal(nextRun({ days: [1], at: '14:00' }, '2027-01-11 13:59', H).nextAt, '2027-01-11 14:00');
  assert.equal(nextRun({ days: [1], at: '14:00' }, '2027-01-11 14:01', H).nextAt, '2027-01-18 14:00');
});

test('un curso entero, todas las combinaciones de días: nunca dos el mismo día, ni en fiesta, ni hacia atrás', () => {
  let count = 0;
  for (let mask = 1; mask < 32; mask += 1) {
    const days = [1, 2, 3, 4, 5].filter((d) => mask & (1 << (d - 1))), seen = new Set();
    for (let now = '2026-09-14 00:00', after = null, run; (run = nextRun({ days, at: '14:00', until: '2027-06-19' }, now, H, after)); after = run.planDay, now = run.nextAt) {
      const out = run.nextAt.slice(0, 10);
      assert.ok(!seen.has(out) && isSchool(out, H) && out >= run.planDay && run.nextAt >= now, `${days} ${JSON.stringify(run)}`);
      seen.add(out);
      count += 1;
    }
  }
  assert.ok(count > 2500, `${count} salidas miradas`);
});

test('los dos cambios de hora: a las 8:00 de España, una vez cada semana', () => {
  for (const [from, to, hours] of [['2026-10-17T00:00Z', '2026-11-07T00:00Z', ['06:00', '07:00', '07:00']], ['2027-03-20T00:00Z', '2027-04-10T00:00Z', ['07:00', '06:00', '06:00']]]) {
    const fired = [], plan = { days: [1], at: '08:00' };
    let next = nextRun(plan, spainTime(Date.parse(from)), []);
    for (let at = Date.parse(from); at < Date.parse(to); at += 30_000) {
      if (next.nextAt > spainTime(at)) continue;
      fired.push([next.nextAt.slice(11), new Date(at).toISOString().slice(11, 16)]);
      next = nextRun(plan, spainTime(at), [], next.planDay);
    }
    assert.deepEqual(fired, hours.map((utc) => ['08:00', utc]));
  }
});
