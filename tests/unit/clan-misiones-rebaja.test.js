// La rebaja de los lunes de las misiones del clan (docs/CLAN.md §6) y que cada una sea siempre posible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAN } from '../../shared/clan.js';
import { addDays, weekdayOf } from '../../server/lib/dates.js';
import { CLAN_MISSIONS, MISSION_SLOTS } from '../../server/data/clanMissions.js';
import { ease } from '../../server/services/clanMissions.js';

const START = '2027-01-13';      // miércoles
const after = (goal, progress, days, easedDay = null) => ease({ a: goal }, { a: progress }, { startedDay: START, easedDay, today: addDays(START, days) });

test('antes de dos semanas no baja; el primer lunes con dos semanas cumplidas, una cuarta parte', () => {
  assert.deepEqual(after(40, 0, 18), { goal: { a: 40 }, easedDay: null });      // domingo 31
  assert.equal(weekdayOf(addDays(START, 19)), 1);
  assert.deepEqual(after(40, 0, 19), { goal: { a: 30 }, easedDay: '2027-02-01' });
  assert.deepEqual(after(30, 0, 21, '2027-02-01').goal, { a: 30 }, 'una vez por lunes');
});

test('de golpe o lunes a lunes da lo mismo; de 40 a 0, en 9 lunes como mucho; de 1, 2 y 3 también se llega a 0', () => {
  for (const goal of [1, 2, 3, 19, 40, 140]) {
    let step = { goal: { a: goal }, easedDay: null }, mondays = 0;
    for (let days = 0; step.goal.a > 0; days++) {
      const next = ease(step.goal, { a: 0 }, { startedDay: START, easedDay: step.easedDay, today: addDays(START, days) });
      if (next.easedDay !== step.easedDay) mondays++;
      step = next;
      assert.deepEqual(ease({ a: goal }, { a: 0 }, { startedDay: START, easedDay: null, today: addDays(START, days) }), step);
    }
    if (goal <= 40) assert.ok(mondays <= 9, `${goal}: ${mondays}`);
  }
});

test('baja lo que falta, no lo hecho, y una parte completa no se toca', () => {
  assert.equal(after(40, 20, 19).goal.a, 35);
  assert.equal(after(40, 40, 60).goal.a, 40);
});

test('hay dos por hueco, con su tope por persona, y nadie puede hacerla en solitario en una clase de cuatro', () => {
  for (const slot of MISSION_SLOTS) assert.equal(CLAN_MISSIONS.filter((one) => one.slot === slot).length, 2);
  for (const { per } of CLAN_MISSIONS) assert.ok(Math.ceil(per * CLAN.missions.shareTimes) < per * CLAN.energy.minPeople);
});
