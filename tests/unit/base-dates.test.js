import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, computeStreak, dayDiff, gameDay, gameWeek, isDay, isoWeek, monthOf, msUntilNextGameDay, shieldAvailable, toIso, utcDay, weekStart, weekdayOf } from '../../server/lib/dates.js';

test('gameDay usa Europe/Madrid (invierno UTC+1, verano UTC+2)', () => {
  assert.equal(gameDay(Date.parse('2026-12-20T22:59:59Z')), '2026-12-20');
  assert.equal(gameDay(Date.parse('2026-12-20T23:00:00Z')), '2026-12-21');
  assert.equal(gameDay(Date.parse('2026-07-10T21:59:59Z')), '2026-07-10');
  assert.equal(gameDay(Date.parse('2026-07-10T22:00:00Z')), '2026-07-11');
  assert.equal(gameDay(new Date('2026-01-01T00:30:00+01:00')), '2026-01-01');
  assert.equal(utcDay(Date.parse('2026-12-20T23:30:00Z')), '2026-12-20');
});

test('aritmética de días', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(dayDiff('2026-12-20', '2026-12-25'), 5);
  assert.equal(dayDiff('2026-12-25', '2026-12-20'), -5);
  assert.equal(dayDiff('2026-03-28', '2026-03-30'), 2, 'el cambio de hora no altera la cuenta');
  assert.equal(monthOf('2026-12-20'), '2026-12');
  assert.ok(isDay('2026-12-20'));
  assert.ok(!isDay('2026-13-40') && !isDay('20-12-2026') && !isDay(null));
});

test('semana ISO: empieza en lunes y cruza bien el cambio de año', () => {
  assert.equal(weekdayOf('2026-12-21'), 1);
  assert.equal(weekdayOf('2026-12-20'), 7);
  assert.equal(weekStart('2026-12-20'), '2026-12-14');
  assert.equal(weekStart('2026-12-21'), '2026-12-21');
  assert.equal(isoWeek('2026-12-20'), '2026-W51');
  assert.equal(isoWeek('2026-12-21'), '2026-W52');
  assert.equal(isoWeek('2026-12-31'), '2026-W53');
  assert.equal(isoWeek('2027-01-03'), '2026-W53');
  assert.equal(isoWeek('2027-01-04'), '2027-W01');
  assert.equal(isoWeek('2024-12-30'), '2025-W01');
  assert.equal(isoWeek('2021-01-03'), '2020-W53');
  assert.equal(gameWeek(Date.parse('2026-12-20T23:30:00Z')), '2026-W52', 'el domingo a las 00:30 de Madrid ya es lunes');
});

test('msUntilNextGameDay apunta a la medianoche de Madrid', () => {
  const at = Date.parse('2026-12-20T20:00:00Z'); // 21:00 en Madrid
  assert.equal(msUntilNextGameDay(at), 3 * 3_600_000);
  const summer = Date.parse('2026-07-10T21:30:00Z'); // 23:30 en Madrid
  assert.equal(msUntilNextGameDay(summer), 30 * 60_000);
  for (const iso of ['2026-03-28T23:30:00Z', '2026-10-24T22:30:00Z', '2026-10-25T00:30:00Z']) { // noches de cambio de hora
    const t = Date.parse(iso);
    const ms = msUntilNextGameDay(t);
    assert.ok(ms > 0 && ms <= 25 * 3_600_000);
    assert.notEqual(gameDay(t + ms), gameDay(t));
    assert.equal(gameDay(t + ms - 1), gameDay(t));
  }
});

test('toIso', () => {
  assert.equal(toIso(0), '1970-01-01T00:00:00.000Z');
  assert.equal(toIso(null), null);
  assert.equal(toIso(undefined), null);
});

test('racha: primer día, día siguiente, mismo día', () => {
  assert.deepEqual(computeStreak({ streak: 0, lastDay: null, today: '2026-12-20' }), { streak: 1, changed: true, shieldUsed: false, shieldMonth: null, reset: false });
  assert.equal(computeStreak({ streak: 4, lastDay: '2026-12-19', today: '2026-12-20' }).streak, 5);
  const same = computeStreak({ streak: 4, lastDay: '2026-12-20', today: '2026-12-20' });
  assert.equal(same.streak, 4);
  assert.equal(same.changed, false);
  assert.equal(computeStreak({ streak: 4, lastDay: '2026-12-21', today: '2026-12-20' }).changed, false, 'un reloj hacia atrás no toca la racha');
});

test('racha: el protector mensual salva UN día saltado, una vez al mes', () => {
  const saved = computeStreak({ streak: 6, lastDay: '2026-12-18', today: '2026-12-20', shieldMonth: null });
  assert.deepEqual(saved, { streak: 7, changed: true, shieldUsed: true, shieldMonth: '2026-12', reset: false });
  const again = computeStreak({ streak: 7, lastDay: '2026-12-22', today: '2026-12-24', shieldMonth: '2026-12' });
  assert.deepEqual(again, { streak: 1, changed: true, shieldUsed: false, shieldMonth: '2026-12', reset: true });
  const nextMonth = computeStreak({ streak: 9, lastDay: '2026-12-31', today: '2027-01-02', shieldMonth: '2026-12' });
  assert.equal(nextMonth.streak, 10);
  assert.equal(nextMonth.shieldMonth, '2027-01');
  const twoMissed = computeStreak({ streak: 6, lastDay: '2026-12-17', today: '2026-12-20', shieldMonth: null });
  assert.equal(twoMissed.streak, 1);
  assert.equal(twoMissed.reset, true);
  assert.equal(twoMissed.shieldUsed, false);
  assert.equal(shieldAvailable(null, '2026-12-20'), true);
  assert.equal(shieldAvailable('2026-12', '2026-12-20'), false);
  assert.equal(shieldAvailable('2026-11', '2026-12-20'), true);
});
