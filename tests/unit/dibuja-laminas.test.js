// «Dibuja y adivina»: lo que guarda el servidor de cada lámina (shared/clasicos/dibuja/laminas.js): quién dibuja, quién ve, qué se admite y qué se olvida.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawsOn, newInk, read, readId, sees, take, wipe } from '../../shared/clasicos/dibuja/laminas.js';
import { LIMITS, createWriter, drawingFrom, sheetId } from '../../shared/clasicos/dibuja/tinta.js';

/** Lo que estas funciones miran del estado de una partida (reglas.js): dos equipos de dos. */
const state = (more = {}) => ({ n: 4, phase: 'draw', all: false, drawers: [2], teams: [{ queue: [0, 2] }, { queue: [1, 3] }], log: [{ n: 1, drawers: [0] }, { n: 3, drawers: [1, 2] }], aside: [], end: null, ...more });
const w = createWriter(), stroke = (x = 100) => w.begin(3, 1, x, 100) + w.point(x + 20, 110) + w.point(x + 30, 130) + w.lift();
const NOW = 1_800_000_000_000;

test('solo dibuja quien tiene el lápiz, y solo mientras se dibuja', () => {
  assert.equal(drawsOn(state(), 2), '4.2');
  for (const seat of [0, 1, 3, 7, null, undefined]) assert.equal(drawsOn(state(), seat), null);
  for (const phase of ['look', 'roll', 'show', 'end']) assert.equal(drawsOn(state({ phase }), 2), null);
  assert.equal(drawsOn(state({ end: { winners: [] } }), 2), null);
  const all = state({ all: true, drawers: [2, 1] });
  assert.deepEqual([0, 1, 2, 3].map((seat) => drawsOn(all, seat)), [null, '4.1', '4.2', null]);
});

test('quién ve cada lámina', () => {
  for (const seat of [0, 1, 2, 3, null]) assert.ok(sees(state(), '4.2', seat), 'la de ahora, toda la mesa y quien mira');
  assert.ok(!sees(state(), '4.0', 1)); assert.ok(!sees(state(), '3.1', 1), 'las de antes, no'); assert.ok(!sees(state(), '5.2', 1));
  const all = state({ all: true, drawers: [2, 1] });
  assert.deepEqual([0, 2, 1, 3, null].map((seat) => sees(all, '4.2', seat)), [true, true, false, false, true], '«¡Todos a la vez!»: cada equipo la suya');
  assert.ok(sees({ ...all, phase: 'show' }, '4.2', 3), 'al enseñarlas, todas');
  const end = state({ phase: 'end', end: { winners: [0] } });
  assert.ok(sees(end, '1.0', 3)); assert.ok(sees(end, '3.2', null));
  assert.ok(!sees(end, '2.1', 0), 'una que paró el profe no se vuelve a ver'); assert.ok(!sees(end, '4.2', 0));
  for (const id of ['', '4', '4.2.1', '04.2', '4.-1', '4.02', '__proto__', '4.2 ', 'constructor', null, 4.2, {}, ['4.2']]) { assert.equal(readId(id), null); assert.equal(sees(state(), id, 0), false); }
  assert.deepEqual(readId(sheetId(12, 29)), { n: 12, who: 29 });
});

test('lo nuevo entra, lo repetido se salta y lo que falta se nota', () => {
  const ink = newInk('g'), s = state(), one = stroke(), two = stroke(200), put = (at, d, v) => take(ink, s, '4.2', { v, at, d }, NOW);
  assert.deepEqual(put(0, one), { at: 0, d: one });
  assert.deepEqual(put(0, one), { at: one.length, d: '' }, 'dos veces, una');
  assert.deepEqual(put(one.length + 5, two), { no: 'gap', at: one.length });
  assert.deepEqual(put(0, one + two), { at: one.length, d: two }, 'al volver de un corte manda de más: se queda con lo nuevo');
  assert.deepEqual(put(3, (one + two).slice(3) + one), { at: one.length + two.length, d: one });
  assert.equal(ink.sheets['4.2'].log, one + two + one);
  assert.deepEqual(put(0, two + one), { no: 'again', at: 3 * one.length }, 'lo suyo no es lo de aquí');
  assert.equal(drawingFrom(ink.sheets['4.2'].log).ops.length, 3);
});

test('lo que no vale se dice, sin guardar nada', () => {
  const ink = newInk('g'), s = state(), put = (msg) => take(ink, s, '4.2', msg, NOW);
  for (const at of [undefined, null, -1, 1.5, '0', NaN, 2 ** 60]) assert.equal(put({ at, d: stroke() }).no, 'bad');
  for (const d of [undefined, null, 5, '', [], {}, 'x'.repeat(LIMITS.batch + 1), 'hhh', 'ñandú', '<', '%']) assert.equal(put({ at: 0, d }).no, 'bad', String(d).slice(0, 9));
  assert.equal(put({ at: 0, d: stroke(), v: 3 }).no, 'again');
  assert.equal(ink.sheets['4.2'].log, '');
});

test('deprisa, pero no tanto: por segundo y en total', () => {
  const ink = newInk('g'), s = state(), long = (n) => w.begin(0, 0, 400, 300) + 'hgfg'.repeat(n) + w.lift(), batch = long(700);
  let at = 0, now = NOW, took = 0;
  const put = (d) => { const got = take(ink, s, '4.2', { at, d }, now); if (got.d) at += got.d.length; return got; };
  while (!put(batch).no) took += batch.length;
  assert.ok(took <= LIMITS.burst && took > LIMITS.burst - batch.length, `de golpe, ${took}`);
  assert.equal(put(batch).no, 'fast');
  now += 1000; assert.equal(put(batch).no, 'fast');
  assert.equal(put(long(180)).no, undefined, 'lo que ha dado tiempo a juntar');
  now -= 60_000; assert.equal(put(batch).no, 'fast', 'un reloj que va hacia atrás no regala nada');
  now += 60_000;
  let got = {};
  while (!got.no) { now += 60_000; got = put(batch); }
  assert.equal(got.no, 'full');
  assert.ok(at <= LIMITS.log && at > LIMITS.log - batch.length, `un dibujo, ${at}`);
});

test('quien llega tarde, quien vuelve y quien ya lo tiene todo', () => {
  const ink = newInk('g'), s = state(), one = stroke();
  assert.deepEqual(read(ink, '4.2'), { v: 0, at: 0, d: '' }, 'aún no ha dibujado nada');
  take(ink, s, '4.2', { at: 0, d: one }, NOW);
  assert.deepEqual(read(ink, '4.2', {}), { v: 0, at: 0, d: one });
  assert.deepEqual(read(ink, '4.2', { have: 9 }), { v: 0, at: 9, d: one.slice(9) });
  assert.deepEqual(read(ink, '4.2', { have: one.length }), { v: 0, at: one.length, d: '' });
  for (const have of [one.length + 1, -1, '3', null, NaN]) assert.equal(read(ink, '4.2', { have }).at, 0, 'lo que no cuadra, entera');
});

test('el profe la borra: no vuelve ni deshaciendo, y lo que venía de camino no se cuela', () => {
  const ink = newInk('g'), s = state(), one = stroke();
  take(ink, s, '4.2', { at: 0, d: one }, NOW);
  assert.deepEqual(wipe(ink, '4.2', NOW), { v: 1, at: 0, d: '' });
  assert.equal(take(ink, s, '4.2', { at: one.length, d: one }, NOW).no, 'again');
  assert.equal(take(ink, s, '4.2', { v: 1, at: 0, d: '<' }, NOW).no, 'bad');
  assert.deepEqual(take(ink, s, '4.2', { v: 1, at: 0, d: one }, NOW), { at: 0, d: one });
  assert.deepEqual(read(ink, '4.2', { v: 0, have: one.length }), { v: 1, at: 0, d: one });
  for (const id of ['9.9', 'constructor', 'toString', '__proto__']) { assert.deepEqual([wipe(ink, id, NOW), read(ink, id)], [{ v: 0, at: 0, d: '' }, { v: 0, at: 0, d: '' }], 'si no hay lámina, nada'); assert.ok(!Object.hasOwn(ink.sheets, id)); }
});

test('se olvidan las que no va a ver nadie, y entre todas no pesan más de lo que deben', () => {
  const ink = newInk('g'), put = (s, id) => take(ink, s, id, { at: 0, d: stroke() }, NOW);
  put(state({ n: 1, drawers: [0], log: [] }), '1.0');
  put(state({ n: 2, drawers: [1], log: [{ n: 1, drawers: [0] }] }), '2.1');
  put(state(), '4.2');
  assert.deepEqual(Object.keys(ink.sheets), ['1.0', '4.2'], 'la 2 la paró el profe');
  const all = state({ all: true, drawers: [2, 1] });
  put(all, '4.1'); put({ ...all, drawers: [0, 1] }, '4.0');
  assert.deepEqual(Object.keys(ink.sheets), ['1.0', '4.1', '4.0'], 'el lápiz pasó del 2 al 0');
  put(state({ n: 5, drawers: [1], aside: [{ n: 4, seat: 1, w: 'x' }] }), '5.1');
  assert.deepEqual(Object.keys(ink.sheets), ['1.0', '4.1', '5.1'], 'la que se aparta se guarda, para el profe');
  const log = [];
  for (let n = 1; n <= 40; n += 1) { put({ ...state({ n, drawers: [0], log: [...log] }) }, `${n}.0`); ink.sheets[`${n}.0`].log = 'x'.repeat(LIMITS.log); log.push({ n, drawers: [0] }); }
  const total = Object.values(ink.sheets).reduce((sum, sheet) => sum + sheet.log.length, 0);
  assert.ok(total <= LIMITS.room && total > LIMITS.room * 0.8, `${total}`);
  assert.ok(ink.sheets['40.0'] && !ink.sheets['1.0'], 'se van las más viejas');
});

test('un reinicio a mitad: pasa por un JSON y sigue donde iba', () => {
  let ink = newInk('g');
  const s = state(), half = w.begin(8, 2, 50, 50) + w.point(60, 70);
  take(ink, s, '4.2', { at: 0, d: half }, NOW);
  ink = JSON.parse(JSON.stringify(ink));
  const rest = w.point(90, 80) + w.lift();
  assert.deepEqual(take(ink, s, '4.2', { at: half.length, d: rest }, NOW + 9000), { at: half.length, d: rest });
  assert.deepEqual(drawingFrom(ink.sheets['4.2'].log).ops, [{ k: 'stroke', c: 8, g: 2, pts: [50, 50, 60, 70, 90, 80], done: true }]);
});
