// El globo de la clase (docs/DEBERES.md §11): cuándo empieza el día y cuántos hacen falta cuando alguien se va.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goalOf, stageOf } from '../../shared/assignments.js';
import { gameDay } from '../../server/lib/dates.js';
import { needNow, startOf } from '../../server/services/assignments/goal.js';

test('el día empieza a medianoche de España, también con los cambios de hora', () => {
  assert.equal(new Date(startOf('2027-01-11')).toISOString(), '2027-01-10T23:00:00.000Z');
  assert.equal(new Date(startOf('2027-07-05')).toISOString(), '2027-07-04T22:00:00.000Z');
  for (const day of ['2027-03-28', '2027-03-29', '2027-10-31', '2027-11-01', '2027-01-01', '2028-02-29']) {
    const at = startOf(day);
    assert.deepEqual([gameDay(at), gameDay(at - 1) < day], [day, true], day);
  }
});

test('la meta solo baja, y solo si se va gente', () => {
  assert.equal(needNow(18, 24), 18);
  assert.equal(needNow(18, 30), 18, 'entra alguien: no sube');
  assert.equal(needNow(18, 20), 15);
  assert.equal(needNow(10, 24), 10, 'una clase que termina poco se queda con la suya');
  assert.equal(needNow(9, 0), 1);
});

test('una persona sola no mueve el globo, y con menos de 8 no hay', () => {
  assert.equal(goalOf(7), null);
  for (let active = 8; active <= 60; active += 1) assert.equal(stageOf(1, goalOf(active)), 0, `${active}`);
  assert.equal(stageOf(goalOf(24), goalOf(24)), 4);
});
