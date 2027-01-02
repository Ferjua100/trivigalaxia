// El horario del chat del clan: el anexo C de docs/CLAN.md, a cualquier hora y a mano. Las vacaciones de prueba van del 22 de diciembre al 7 de enero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatState, closeNow, courseDays, parseHours, saysOf, spainMs } from '../../server/services/clanHours.js';

const at = spainMs, HOUR = 3_600_000, hol = [{ from: '2026-12-22', to: '2027-01-07' }];
const slots = (...list) => ({ kind: 'slots', holidays: false, slots: list.map(([days, from, to]) => ({ days, from, to })) });
const tardes = slots([[1, 2, 3, 4, 5], '17:00', '20:00']), siempre = { kind: 'always', holidays: false, slots: [] }, mano = { kind: 'manual', holidays: false, slots: [] }, every = [1, 2, 3, 4, 5, 6, 7];
const is = (hours, when, hand = null) => chatState(hours, hand, typeof when === 'string' ? at(when) : when, hol);

test('anexo C: por las tardes, en invierno, en verano y en vacaciones', () => {
  assert.equal(is(tardes, '2027-01-11 16:59').open, false); assert.equal(is(tardes, '2027-01-11 17:00').open, true);
  assert.equal(is(tardes, '2027-06-07 17:00').open, true); assert.equal(is(tardes, '2027-06-07 20:00').open, false);
  assert.equal(is(tardes, '2027-01-11 17:00').until, at('2027-01-11 20:00'));
  assert.deepEqual(is(tardes, '2027-01-15 20:30'), { open: false, by: 'hours', until: null, next: at('2027-01-18 17:00') });
  assert.equal(is(tardes, '2026-12-26 12:00').next, at('2027-01-08 17:00'));
  assert.equal(is({ ...tardes, holidays: true }, '2026-12-26 12:00').next, at('2026-12-28 17:00'));
  assert.equal(is(siempre, '2026-12-26 03:00').open, true, 'siempre es siempre, también en vacaciones');
});

test('de noche, pasando de día, ratos que se tocan y las 24:00', () => {
  const noche = slots([[5], '22:00', '02:00'], [[6], '02:00', '04:00']);
  assert.deepEqual(is(noche, '2027-01-16 00:30'), { open: true, by: 'hours', until: at('2027-01-16 04:00'), next: null });
  for (const end of ['00:00', '24:00']) for (const when of ['2027-01-15 00:00', '2027-01-16 03:33', '2027-01-17 23:59']) assert.equal(is(slots([every, '00:00', end]), when).open, true);
  assert.equal(is(slots([[3], '21:00', '24:00']), '2027-01-13 23:59').open, true); assert.equal(is(slots([[3], '21:00', '24:00']), '2027-01-14 00:00').open, false);
  const open = (from, hours) => { let n = 0; for (let t = from; t < from + hours * HOUR; t += 60_000) if (is(slots([[7], '02:30', '03:30']), t).open) n++; return n; };
  assert.deepEqual([open(Date.parse('2027-03-27T23:00Z'), 10), open(Date.parse('2027-10-30T22:00Z'), 10)], [30, 90], 'en los cambios de hora');
  assert.equal(is(slots(), '2027-01-11 17:00').next, null);
});

test('abrir a mano, a cualquier hora, y cerrar', () => {
  const sat = '2027-01-16 23:00', hand = { open: true, until: at(sat) + HOUR };
  assert.equal(is(tardes, sat, { open: true, until: null }).open, true); assert.equal(is(tardes, '2026-12-26 03:00', { open: true, until: null }).open, true);
  assert.deepEqual([is(tardes, sat, hand).open, is(tardes, sat, hand).until, is(tardes, '2027-01-17 00:00', hand).open], [true, at('2027-01-17 00:00'), false]);
  const early = { open: true, until: at('2027-01-11 17:30') };
  assert.equal(is(tardes, '2027-01-11 16:30', early).until, at('2027-01-11 20:00'), 'si acaba dentro de un rato del horario, sigue abierto');

  const mon = '2027-01-11 18:00', shut = closeNow(tardes, at(mon), hol);
  assert.deepEqual([is(tardes, mon, shut).open, is(tardes, mon, shut).next, is(tardes, '2027-01-12 17:00', shut).open], [false, at('2027-01-12 17:00'), true]);
  assert.deepEqual(closeNow(tardes, at(mon), hol, { stay: true }), { open: false, until: null });
  assert.deepEqual(closeNow(siempre, at(mon), hol), { open: false, until: null }); assert.equal(closeNow(mano, at(mon), hol), null);
});

test('lo que lee el profe', () => {
  const says = (hours, when, hand) => saysOf(is(hours, when, hand), at(when));
  assert.equal(says(tardes, '2027-01-11 18:00'), 'Abierto ahora, hasta las 20:00.');
  assert.equal(says(siempre, '2027-01-11 18:00'), 'Abierto ahora. Se queda abierto.');
  assert.equal(says(slots([[5], '21:30', '01:00']), '2027-01-12 18:00'), 'Cerrado ahora. Se abre el viernes a las 21:30.');
  assert.equal(says(slots([[5], '21:30', '01:00']), '2027-01-15 22:00'), 'Abierto ahora, hasta mañana a la 1:00.');
  assert.equal(says(tardes, '2026-12-26 12:00'), 'Cerrado ahora. Se abre el 8 de enero a las 17:00.');
  assert.equal(says(mano, '2027-01-11 18:00'), 'Cerrado. Lo abres tú, cuando quieras.');
});

test('el horario que manda el profe: cualquier hora vale, de cuarto en cuarto y hasta seis ratos', () => {
  assert.deepEqual(parseHours({ kind: 'always' }), { kind: 'always', holidays: false, slots: [] });
  const night = { days: [6, 5], from: '23:45', to: '05:15' };
  assert.deepEqual(parseHours({ kind: 'slots', holidays: true, slots: [night] }).slots, [{ ...night, days: [5, 6] }]);
  for (const bad of [{ kind: 'x' }, {}, { kind: 'slots', slots: [{ ...night, from: '23:40' }] }, { kind: 'slots', slots: [{ ...night, from: '24:00' }] }, { kind: 'slots', slots: [{ ...night, to: '24:15' }] }, { kind: 'slots', slots: [{ ...night, to: '23:45' }] },
    { kind: 'slots', slots: [{ ...night, days: [] }] }, { kind: 'slots', slots: [{ ...night, days: [8] }] }, { kind: 'slots', slots: Array(7).fill(night) }, { kind: 'slots', slots: 'no' }]) assert.throws(() => parseHours(bad), { code: 'validation' }, JSON.stringify(bad));
});

test('la semana sin mirar cuenta días de curso', () => {
  assert.equal(courseDays(at('2027-01-11 23:59'), at('2027-01-12 00:01'), hol), 1);
  assert.equal(courseDays(at('2027-01-11 17:00'), at('2027-01-18 19:00'), hol), 7);
  assert.equal(courseDays(at('2026-12-18 17:00'), at('2027-01-08 17:00'), hol), 4, 'las vacaciones no cuentan; el fin de semana, sí');
});
