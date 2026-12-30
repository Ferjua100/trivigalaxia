// «Dibuja y adivina»: la tinta sobre la base de mesas (server/realtime/tables-lib/ink.js), con el servidor de verdad: quién dibuja, quién la recibe, trampas, llegar tarde,
// una conexión atascada, el profe que borra y un reinicio a mitad. El juego es el de los tests (fixtures/dibuja-juego.js) con su `ink`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { drawsOn, sees } from '../../shared/clasicos/dibuja/laminas.js';
import { LIMITS, WIRE, createWriter, sheetId } from '../../shared/clasicos/dibuja/tinta.js';
import { SERVER, juego } from '../fixtures/dibuja-juego.js';
import { SLOW, act, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

const draw = { ...juego(), ink: { draws: drawsOn, sees, first: (state, seat) => (state.inked.includes(seat) ? null : { type: 'ink', n: state.n, [SERVER]: true }) } };
const start = async (t, opts = {}) => { const kit = await startTableServer({ timings: SLOW, games: { draw }, extras: { draw: {} }, ...opts }); t.after(() => kit.close()); kit.come = async (n) => { const list = []; for (let i = 0; i < n; i += 1) { const who = await kit.registerUser(); await kit.connect(who, { mesas: '3' }); list.push(who); } return list; }; return kit; };
const seat = (who) => last(who).you.seat, seen = (who, type = WIRE.put) => who.ws.messages.filter((m) => m.t === type), text = (who, id) => seen(who).filter((m) => m.sheet === id).map((m) => m.d ?? '').join('');
const w = createWriter(), stroke = (x = 100) => w.begin(3, 1, x, 100) + w.point(x + 20, 110) + w.point(x + 30, 130) + w.lift();
/** Empieza una partida y se ponen a dibujar. @returns quién dibuja y la lámina de cada cual */
async function play(kit, people, config = { mode: 'all' }) {
  const code = await kit.play(people[0], people.slice(1), { game: 'draw', config }), { n, drawers } = last(people[0]).state, hands = drawers.map((k) => people.find((who) => seat(who) === k));
  for (const who of hands) assert.notEqual((await act(who, { type: 'ready', n })).t, 'error');
  await until(people[0], (m) => m.state.phase === 'draw');
  return { code, n, hands, ids: drawers.map((k) => sheetId(n, k)), state: () => kit.room(code).engine.t.state, room: kit.room(code) };
}
const ink = (who, sheet, at, d, more = {}) => who.ws.send({ t: WIRE.put, sheet, at, d, ...more });
/** Da una vuelta por la red: lo que se haya mandado antes ya está contestado. */
const settle = async (...people) => { for (const who of people) await ok(who, C2S.here, {}).catch(() => {}); await sleep(15); };

test('le llega a toda la mesa menos a quien dibuja, y la mesa no se entera', async (t) => {
  const kit = await start(t), people = await kit.come(4), { hands: [hand], ids: [id], room, state } = await play(kit, people), rest = people.filter((who) => who !== hand), one = stroke(), two = stroke(300);
  ink(hand, id, 0, one); await settle(...people);
  assert.deepEqual(state().inked, [seat(hand)], 'el juego sabe que ya hay una raya');
  const { seq } = room, size = JSON.stringify(state()).length, rooms = () => seen(rest[0], S2C.room).filter((m) => !m.rid).length, before = rooms();
  ink(hand, id, one.length, two); await settle(...people);
  for (const who of rest) assert.equal(text(who, id), one + two);
  assert.equal(seen(hand).length, 0);
  assert.deepEqual(seen(hand, WIRE.got), [{ t: WIRE.got, sheet: id, at: one.length }, { t: WIRE.got, sheet: id, at: one.length + two.length }]);
  assert.equal(room.seq, seq); assert.equal(JSON.stringify(state()).length, size); assert.equal(rooms(), before, 'ni un tb_room de más');
  assert.ok(!JSON.stringify(last(rest[0])).includes(one));
  assert.deepEqual(kit.warnings, []);
});

test('«¡Todos a la vez!»: cada equipo ve lo suyo, y quien mira, todo', async (t) => {
  const kit = await start(t), people = await kit.come(5), team = people.slice(0, 4), watcher = people[4], { code, hands, ids, state } = await play(kit, team, { mode: 'teams' });
  assert.ok(state().all); assert.equal(hands.length, 2);
  await ok(watcher, C2S.watch, { code });
  hands.forEach((who, k) => ink(who, ids[k], 0, stroke(100 + 300 * k)));
  await settle(...people);
  const mates = hands.map((who) => team.find((x) => x !== who && last(x).state.you.team === last(who).state.you.team));
  mates.forEach((who, k) => { assert.equal(text(who, ids[k]), stroke(100 + 300 * k)); assert.equal(text(who, ids[1 - k]), ''); });
  hands.forEach((who, k) => assert.equal(text(who, ids[1 - k]), '', 'ni quien dibuja en el otro'));
  ids.forEach((id, k) => assert.equal(text(watcher, id), stroke(100 + 300 * k)));
  mates[0].ws.send({ t: WIRE.get, sheet: ids[1] }); await settle(mates[0]);
  assert.deepEqual(seen(mates[0]).at(-1), { t: WIRE.put, sheet: ids[1], none: true }, 'y pidiéndola, tampoco');
});

test('nadie más dibuja, venga lo que venga', async (t) => {
  const kit = await start(t, { rateLimits: false }), people = await kit.come(5), team = people.slice(0, 4), stranger = people[4], { code, hands: [hand], ids: [id], room, state } = await play(kit, team), others = team.filter((who) => who !== hand);
  for (const who of others) { ink(who, id, 0, stroke()); ink(who, sheetId(state().n, seat(who)), 0, stroke()); }
  ink(stranger, id, 0, stroke()); stranger.ws.send({ t: WIRE.get, sheet: id });
  await settle(...team, stranger);
  assert.deepEqual(others.map((who) => seen(who, WIRE.got).map((m) => m.no)), others.map(() => ['late', 'late']));
  assert.equal(stranger.ws.messages.filter((m) => m.t === WIRE.put || m.t === WIRE.got).length, 0, 'quien no está en la mesa, ni respuesta');
  await ok(stranger, C2S.watch, { code });
  ink(stranger, id, 0, stroke()); await settle(stranger);
  assert.equal(seen(stranger, WIRE.got).at(-1).no, 'late', 'mirar no es dibujar');
  const odd = [undefined, null, 5, [], {}, '', '__proto__', 'constructor', '1', '1.0.0', '9.9', 'x'.repeat(5000), [id], { toString: 1 }];
  for (const sheet of odd) { ink(hand, sheet, 0, stroke()); hand.ws.send({ t: WIRE.get, sheet }); }
  for (const at of [undefined, null, -1, 0.5, '0', [], {}, 1e300]) ink(hand, id, at, stroke());
  for (const d of [undefined, null, 0, [], {}, '', 'x', 'hgfg', '%', '~', '~ñ', '\u0000', '<', stroke().slice(0, 4), 'h'.repeat(LIMITS.batch + 1)]) ink(hand, id, 0, d);
  for (const v of [null, -1, 7, '0', {}, 1e300]) hand.ws.send({ t: WIRE.put, sheet: id, v, at: 0, d: 'hh' });
  await settle(hand);
  assert.equal(room.ink?.sheets[id]?.log ?? '', '');
  for (const who of others) assert.equal(text(who, id), '');
  ink(hand, id, 0, stroke()); await settle(...team);
  for (const who of others) assert.equal(text(who, id), stroke(), 'y lo suyo sigue yendo bien');
  assert.deepEqual(kit.warnings, []);
  assert.deepEqual(Object.keys(Object.prototype), []);
});

test('una mesa de cartas no sabe nada de esto', async (t) => {
  const kit = await start(t), people = await kit.come(3), code = await kit.play(people[0], people.slice(1), { game: 'cards' });
  for (const who of people) { ink(who, '1.0', 0, stroke()); who.ws.send({ t: WIRE.get, sheet: '1.0' }); }
  await settle(...people);
  for (const who of people) assert.equal(who.ws.messages.filter((m) => m.t === WIRE.put || m.t === WIRE.got).length, 0);
  assert.equal(kit.room(code).ink, undefined); assert.deepEqual(kit.warnings, []);
});

test('quien llega tarde o vuelve pide lo que le falta; cuando se enseña el dibujo, ya no se dibuja', async (t) => {
  const kit = await start(t), people = await kit.come(5), team = people.slice(0, 4), late = people[4], { code, hands: [hand], ids: [id], n } = await play(kit, team), one = stroke(), two = stroke(300), other = team.find((who) => who !== hand);
  ink(hand, id, 0, one); await settle(hand);
  await ok(late, C2S.watch, { code }); late.ws.send({ t: WIRE.get, sheet: id }); await settle(late);
  assert.deepEqual(seen(late).at(-1), { t: WIRE.put, sheet: id, at: 0, d: one });
  await kit.drop(other); ink(hand, id, one.length, two); await settle(hand);
  await kit.connect(other, { mesas: '3' }); await until(other, () => true);
  other.ws.send({ t: WIRE.get, sheet: id, have: one.length }); await settle(other);
  assert.deepEqual(seen(other), [{ t: WIRE.put, sheet: id, at: one.length, d: two }]);
  const word = last(hand).state.word.w;
  for (const who of team) if (who !== hand) await act(who, { type: 'guess', n, text: word });
  await until(other, (m) => m.state.phase !== 'draw');
  ink(hand, id, one.length + two.length, stroke()); await settle(hand);
  assert.equal(seen(hand, WIRE.got).at(-1).no, 'late');
});

test('a una conexión atascada no se le acumula nada: cuando respira, se le dice por dónde va', async (t) => {
  const kit = await start(t), people = await kit.come(4), { hands: [hand], ids: [id], room } = await play(kit, people), [stuck, fine] = people.filter((who) => who !== hand);
  const { ws } = [...room.members.values()].find((m) => m.seat === seat(stuck)).conn;
  let waiting = 40_000, at = 0;
  Object.defineProperty(ws, 'bufferedAmount', { configurable: true, get: () => waiting });
  for (let k = 0; k < 30; k += 1) { const d = stroke(50 + 20 * k); ink(hand, id, at, d); at += d.length; }
  await settle(hand, fine); await sleep(600);
  assert.equal(seen(stuck).length, 0); assert.equal(text(fine, id).length, at);
  waiting = 0; await sleep(600);
  assert.deepEqual(seen(stuck), [{ t: WIRE.put, sheet: id, at, d: '' }], 'una sola nota');
  stuck.ws.send({ t: WIRE.get, sheet: id }); await settle(stuck);
  assert.equal(seen(stuck).at(-1).d, text(fine, id));
  ink(hand, id, at, stroke()); await settle(hand, stuck);
  assert.deepEqual(seen(stuck).at(-1), { t: WIRE.put, sheet: id, at, d: stroke() }, 'y vuelve a recibirla al momento');
});

test('el profe la borra', async (t) => {
  const kit = await start(t), people = await kit.come(3), { hands: [hand], ids: [id], room } = await play(kit, people), others = people.filter((who) => who !== hand), one = stroke();
  ink(hand, id, 0, one); await settle(hand);
  assert.equal(kit.hub.ink.log(room, id), one, 'el panel del profe la puede leer');
  kit.hub.ink.wipe(room, id); kit.hub.ink.wipe(room, '9.9'); await settle(...people);
  for (const who of people) assert.deepEqual(seen(who).at(-1), { t: WIRE.put, sheet: id, v: 1, at: 0, d: '' });
  ink(hand, id, one.length, one); ink(hand, id, 0, one, { v: 1 }); await settle(hand, ...others);
  assert.deepEqual(seen(hand, WIRE.got).slice(-2), [{ t: WIRE.got, sheet: id, no: 'again', at: 0 }, { t: WIRE.got, sheet: id, v: 1, at: one.length }]);
  for (const who of others) assert.deepEqual(seen(who).at(-1), { t: WIRE.put, sheet: id, v: 1, at: 0, d: one });
  assert.equal(kit.hub.ink.log(room, 'x'), '');
});

test('el servidor se reinicia a mitad de un dibujo, y el dibujo sigue ahí', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-tinta-')), config = { DATA_DIR: join(root, 'data') }, one = stroke(), two = stroke(300);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const kit = await start(t, { config }), people = await kit.come(3), { code, hands: [hand], ids: [id] } = await play(kit, people);
  ink(hand, id, 0, one); await settle(hand);
  await kit.stop();
  const next = await start(t, { config }), back = [];
  assert.equal(next.room(code).ink.sheets[id].log, one);
  for (const who of people) { who.ws = null; const again = { ...who, client: Object.assign(Object.create(who.client), {}) }; await next.connect(again, { mesas: '3' }); back.push(again); }
  const drawer = back[people.indexOf(hand)], other = back.find((who) => who !== drawer);
  await until(other, (m) => m.phase === 'playing');
  other.ws.send({ t: WIRE.get, sheet: id }); ink(drawer, id, one.length, two); await settle(drawer, other);
  assert.equal(text(other, id), one + two);
  assert.deepEqual(next.warnings, []);
});
