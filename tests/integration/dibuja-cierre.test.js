// Dibuja y adivina · LO QUE SALIÓ AL INTENTAR ROMPERLO, por el cable y con el servidor de verdad (docs/DIBUJA.md §6, §7 y §8): empezar con gente sin conexión, órdenes repetidas tras un corte,
// quien se va o llega tarde, «hasta aquí por hoy», fichas de letras y un reinicio con la clase parada.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, act, ask, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

let srv, groups = 0;
before(async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 60, againStayMs: 60, againAllMs: 60 } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

function clase(server, teacher, students) {
  const id = Number(server.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, ?, 'azul', ?, ?, ?)").run(teacher.id, `Clase ${++groups}`, `CL${String(groups).padStart(4, 'C')}`, Date.now(), Date.now()).lastInsertRowid);
  for (const who of students) server.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(id, who.id, Date.now());
  return id;
}
const nueva = async (n, grade = 3, server = srv) => { const teacher = await server.player({ teacher: true }), kids = await server.players(n, { grade }); return { teacher, kids, group: clase(server, teacher, kids) }; };
const manda = (teacher, group, what, more = {}) => ask(teacher, C2S.classDo, { group, do: what, ...more });
const bien = async (...args) => { const r = await manda(...args); assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const mesaDe = async ({ teacher, kids, group }, config = {}) => { const { codes: [code] } = await bien(teacher, group, 'open', { config, tables: [kids.map((w) => w.id)] }); return code; };
const foto = async (teacher, group, code) => (await ok(teacher, C2S.class, { group })).tables.find((t) => t.code === code);
const seatOf = (who) => last(who).you.seat, stateOf = (code) => srv.room(code).engine.t.state;

test('«¡Empezar!» con cuatro sentadas y dos sin conexión: a dúo, de dos; las otras, al volver, miran y entran en la siguiente', async () => {
  const c = await nueva(4), { teacher, kids, group } = c, code = await mesaDe(c);
  for (const who of kids) await ok(who, C2S.join, { code });
  await srv.drop(kids[2]); await srv.drop(kids[3]); await sleep(40);
  await bien(teacher, group, 'start');
  assert.deepEqual([srv.room(code).config.mode, stateOf(code).people.length], ['duo', 2]);
  await srv.connect(kids[2]);
  const back = await until(kids[2], (m) => m.code === code && m.phase === 'playing');
  assert.equal(back.you.seat, null); assert.equal(back.watching.find((w) => w.id === back.you.id).again, true, 'juega en la siguiente');
  assert.deepEqual((await foto(teacher, group, code)).watching.includes(kids[2].id), true);
});

test('con tres sentadas y una sin conexión, a dúo las dos que están; y quien lleva una sala de alumnos puede tocar el botón que se le ofrece', async () => {
  const c = await nueva(3), code = await mesaDe(c, { mode: 'all' });
  for (const who of c.kids) await ok(who, C2S.join, { code });
  await srv.drop(c.kids[2]); await sleep(40); await bien(c.teacher, c.group, 'start', { code });
  assert.deepEqual([srv.room(code).config.mode, stateOf(code).people.length], ['duo', 2]);
  const d = await nueva(4), sala = (await ok(d.kids[0], C2S.create, { game: 'draw' })).code;
  for (const who of d.kids.slice(1)) await ok(who, C2S.join, { code: sala });
  await srv.drop(d.kids[2]); await srv.drop(d.kids[3]); await sleep(40);
  const no = await ask(d.kids[0], C2S.start); assert.equal(no.code, 'not_enough_players');
  await ok(d.kids[0], C2S.config, { patch: no.details.patch }); await ok(d.kids[0], C2S.start);
  assert.deepEqual([stateOf(sala).config.mode, stateOf(sala).people.length], ['duo', 2]);
});

test('una orden repetida con el mismo número, también desde otra conexión, no se hace dos veces', async () => {
  const { teacher, kids, group } = await nueva(4), msg = { group, do: 'open', tables: [kids.map((w) => w.id)], rid: 'trepite-1' };
  const one = await ask(teacher, C2S.classDo, msg); await srv.drop(teacher); await srv.connect(teacher); const two = await ask(teacher, C2S.classDo, msg);
  assert.deepEqual(two.codes, one.codes); assert.equal(two.rid, 'trepite-1');
  assert.equal((await ok(teacher, C2S.class, { group })).tables.length, 1);
  const other = await nueva(4); assert.notDeepEqual((await ask(other.teacher, C2S.classDo, { ...msg, group: other.group, tables: [other.kids.map((w) => w.id)] })).codes, one.codes, 'la de otro profe es otra');
});

test('repartir: ni mesas vacías, ni nadie dos veces; y «Cambiar» no deja fuera a quien aún no ha entrado', async () => {
  const c = await nueva(5), { teacher, kids, group } = c, [a, b] = kids.map((w) => w.id);
  for (const tables of [[[]], [[a, a]], [[a, b], [b, kids[2].id]]]) assert.equal((await manda(teacher, group, 'open', { tables })).code, 'validation');
  const code = await mesaDe(c); await ok(kids[0], C2S.join, { code }); await ok(kids[1], C2S.join, { code });
  const no = await manda(teacher, group, 'config', { code, patch: { mode: 'duo' } }); assert.equal(no.code, 'validation'); assert.match(no.message, /hay 5/);
  assert.equal(srv.room(code).config.mode, 'teams');
});

test('quien se sale de la mesa repartida se le ve sin mesa, y al volver a ponerle entra; quien se cae, no pierde su sitio', async () => {
  const c = await nueva(5), { teacher, kids, group } = c, code = await mesaDe(c);
  for (const who of kids) await ok(who, C2S.join, { code });
  await bien(teacher, group, 'start');
  await ok(kids[0], C2S.leave); await srv.drop(kids[1]); await sleep(30);
  let t = await foto(teacher, group, code);
  assert.deepEqual([t.missing, t.watching, t.people.find((p) => p.userId === kids[0].id).left], [[], [], true], 'ni falta ni está: es de los que no tienen mesa');
  await fails(kids[0], C2S.join, { code }, 'other_table');
  await bien(teacher, group, 'call', { code, user: kids[0].id });
  assert.equal((await until(kids[0], () => true, { t: S2C.called })).called.code, code);
  await ok(kids[0], C2S.join, { code });
  t = await foto(teacher, group, code); assert.deepEqual([t.missing, t.watching], [[], [kids[0].id]], 'mirando, con su sitio para la siguiente');
  await srv.connect(kids[1]); assert.equal((await until(kids[1], (m) => m.code === code)).you.seat !== null, true);
});

test('«Ir acabando»: última vuelta y, al acabar, sin «¡Otra!» hasta que el profe deje otra', async () => {
  const c = await nueva(2), { teacher, kids, group } = c, code = await mesaDe(c, { mode: 'duo' });
  for (const who of kids) await ok(who, C2S.join, { code });
  await bien(teacher, group, 'start'); await bien(teacher, group, 'bell');
  assert.deepEqual([last(kids[0]).draw.enough, (await foto(teacher, group, code)).enough], [true, true]);
  for (let k = 0; k < 2; k++) { const s = stateOf(code); await act(kids.find((w) => seatOf(w) === s.drawers[0]), { type: 'ready', n: s.n }); const { hub } = srv, room = srv.room(code); hub.play(room, () => room.engine.command((st, rnd) => hub.gameOf(room).timeout(st, { seat: st.drawers[0] }, rnd))); if (stateOf(code).phase === 'show') hub.play(room, () => room.engine.command((st, rnd) => hub.gameOf(room).timeout(st, { seat: null }, rnd))); }
  await until(kids[0], (m) => m.phase === 'finished');
  assert.equal((await ask(kids[0], C2S.again, { yes: true })).code, 'not_now');
  await sleep(150); assert.equal(srv.room(code).phase, 'finished');
  await bien(teacher, group, 'more', { code }); assert.equal(last(kids[0]).draw.enough, false);
  for (const who of kids) await ask(who, C2S.again, { yes: true });
  await until(kids[0], (m) => m.phase === 'playing'); assert.equal(srv.room(code).enough, false);
});

test('«Acabar todas a la vez»: la hora es una para toda la clase, y cuando ya no da tiempo no hay otra', async () => {
  const c = await nueva(2), code = await mesaDe(c, { mode: 'all', minutes: 10 }), room = srv.room(code), { extras } = srv.hub;
  assert.equal(extras.draw.timed(srv.hub, room).minutes, 10);
  room.until -= 4 * 60_000; assert.ok(Math.abs(extras.draw.timed(srv.hub, room).minutes - 6) < 0.1); assert.equal(extras.draw.late(srv.hub, room), false);
  room.until -= 4 * 60_000; assert.equal(extras.draw.late(srv.hub, room), true);
});

test('las fichas de letras: con ayudas de su curso, o si se las ha puesto su profe; si no, ni en la espera ni jugando', async () => {
  const c = await nueva(4, 6), { teacher, kids, group } = c, code = (await ok(kids[0], C2S.create, { game: 'draw' })).code;
  for (const who of kids.slice(1)) await ok(who, C2S.join, { code });
  assert.equal(last(kids[0]).draw.you.tiles, false); await fails(kids[0], C2S.me, { how: 'tiles' }, 'not_now');
  srv.services.users.setData(kids[1].id, 'draw:how', 'tiles'); await ok(kids[1], C2S.me, { draws: true });
  assert.deepEqual([last(kids[1]).draw.you.tiles, last(kids[1]).draw.you.how], [true, 'tiles']); await ok(kids[1], C2S.me, { how: 'write' }); await ok(kids[1], C2S.me, { how: 'tiles' });
  await ok(kids[0], C2S.config, { patch: { help: 'on' } }); await ok(kids[0], C2S.me, { how: 'tiles' });
  await ok(kids[0], C2S.config, { patch: { help: 'off' } }); await ok(kids[0], C2S.start);
  assert.deepEqual(kids.map((w) => stateOf(code).people[seatOf(w)].how), ['write', 'tiles', 'write', 'write'], 'al quitar las ayudas, se le quitan las fichas');
  assert.ok(teacher && group);
});

test('preguntar por el código de una mesa repartida en la que no juegas: que no es la tuya, y nada más', async () => {
  const c = await nueva(5), code = await mesaDe({ ...c, kids: c.kids.slice(0, 4) }); await ok(c.kids[0], C2S.join, { code });
  const { body } = await c.kids[4].client.get(`/api/online/rooms/${code}?juegos=1&mesas=1`), room = body.room ?? body;
  assert.equal(room.closed, 'other_table'); assert.equal(JSON.stringify(room).includes(c.kids[0].username), false); assert.equal(room.seats, undefined);
});

test('a quien deja de ser profe no le sigue llegando la tinta', async () => {
  const c = await nueva(2), { teacher, kids, group } = c, code = await mesaDe(c, { mode: 'duo' });
  for (const who of kids) await ok(who, C2S.join, { code });
  await bien(teacher, group, 'start'); await ok(teacher, C2S.class, { group });
  const s = stateOf(code), who = kids.find((w) => seatOf(w) === s.drawers[0]); await act(who, { type: 'ready', n: s.n });
  const sheet = `${s.n}.${s.drawers[0]}`, w = createWriter(), got = () => teacher.ws.messages.filter((m) => m.t === 'tb_ink').length, one = w.begin(3, 1, 200, 200), two = w.point(260, 260);
  who.ws.send({ t: 'tb_ink', sheet, at: 0, d: one }); await sleep(100); assert.equal(got(), 1, 'siendo profe, sí');
  srv.db.prepare('UPDATE users SET is_teacher = 0 WHERE id = ?').run(teacher.id); await sleep(1100);
  who.ws.send({ t: 'tb_ink', sheet, at: one.length, d: two }); await sleep(100); assert.equal(got(), 1);
  srv.db.prepare('UPDATE users SET is_teacher = 1 WHERE id = ?').run(teacher.id);
});

test('«¡Mirad al profe!» a toda la clase y se actualiza el servidor: sigue parada, también para las que empiecen después', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dib-cierre-')), opts = { timings: { ...SLOW, restartWaitMs: 200 }, config: { DATA_DIR: dir } };
  let other = await startTableServer(opts);
  const teacher = await other.player({ teacher: true }), kids = await other.players(8), group = clase(other, teacher, kids);
  const { codes } = await bien(teacher, group, 'open', { tables: [kids.slice(0, 4).map((w) => w.id), kids.slice(4).map((w) => w.id)] });
  for (const [i, who] of kids.entries()) await ok(who, C2S.join, { code: codes[i < 4 ? 0 : 1] });
  await bien(teacher, group, 'start', { code: codes[0] }); await bien(teacher, group, 'pause');
  await other.stop(); other = await startTableServer(opts); for (const who of [teacher, ...kids]) await other.connect(who); await sleep(150);
  assert.equal((await ok(teacher, C2S.class, { group })).stopped, true);
  await bien(teacher, group, 'start', { code: codes[1] }); assert.ok(other.room(codes[1]).engine.t.stopped);
  await bien(teacher, group, 'resume'); assert.equal((await ok(teacher, C2S.class, { group })).stopped, false); assert.ok(codes.every((code) => !other.room(code).engine.t.stopped));
  assert.deepEqual(other.warnings, []); await other.close(); rmSync(dir, { recursive: true, force: true });
});
