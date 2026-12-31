// Dibuja y adivina · LOS DIBUJOS AVISADOS (docs/DIBUJA.md §8.5, §9.3 y §9.4), de la mesa al profe: qué le llega, con quién, `now` mientras se juega y después, «Visto. Borrar el aviso», quién no los ve, los 15 días y
// lo que pasa al borrar cuentas.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createWriter, drawingFrom } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, act, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

const DAY = 86_400_000;
let srv, teacher, other, ana, leo, eva, group, at;
const say = (o = {}) => srv.services.draw.report({ group, user: ana.id, by: leo.id, game: 'vieja', sheet: '1.0', sign: 'cohete', word: 'seta', log: createWriter().begin(0, 0, 100, 100), ...o });
const notes = async () => (await teacher.client.get(`${at}/notes`)).body, clear = () => srv.db.prepare('DELETE FROM draw_reports').run();

before(async () => {
  srv = await startTableServer({ timings: SLOW, classics: 'real' });
  [teacher, other] = [await srv.player({ teacher: true }), await srv.player({ teacher: true })]; [ana, leo, eva] = await srv.players(3);
  group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, '3.º A', 'azul', 'TERCER', 3, 0, 0)").run(teacher.id).lastInsertRowid); at = `/api/draw/groups/${group}`;
  for (const { id } of [ana, leo, eva]) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')").run(group, id);
  srv.db.prepare("UPDATE class_group_members SET alias = 'Ana P.' WHERE user_id = ?").run(ana.id);
});
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

test('avisan en la mesa, y el profe lo ve: el dibujo, la palabra, quién, y dónde está mientras se juega', async () => {
  await ok(teacher, C2S.class, { group });
  const { codes: [code] } = await ok(teacher, C2S.classDo, { group, do: 'open', config: { mode: 'duo' }, tables: [[ana.id, leo.id]] });
  await ok(ana, C2S.join, { code }); await ok(leo, C2S.join, { code }); await ok(teacher, C2S.classDo, { group, code, do: 'start' });
  const room = srv.room(code), { state } = last(ana), hand = [ana, leo].find((p) => state.drawers.includes(last(p).you.seat)), mate = hand === ana ? leo : ana, sheet = `${state.n}.${last(hand).you.seat}`, d = createWriter().begin(3, 1, 200, 200);
  await act(hand, { type: 'ready', n: state.n }); hand.ws.send({ t: 'tb_ink', sheet, at: 0, d }); await sleep(20);
  await ok(mate, C2S.tell, { sheet });
  const { total, notes: [note, ...more] } = await notes();
  assert.deepEqual([total, more], [1, []]);
  const { id, at: when, log, ...rest } = note, name = (p) => (p === ana ? 'Ana P.' : p.username), { avatar, frame } = srv.services.users.getById(hand.id).equipped;
  assert.ok(Number.isInteger(id) && Math.abs(when - Date.now()) < 60_000); assert.ok(drawingFrom(log).ops.length > 0, 'es un dibujo');
  const word = room.engine.t.state.card.w;
  assert.deepEqual(rest, { word, sign: room.sign, author: { id: hand.id, name: name(hand), avatar, frame }, by: { id: mate.id, name: name(mate) }, now: { code, sheet, member: last(hand).you.id } }, 'quien dibuja, con su ficha de la mesa');
  assert.match(rest.now.member, /^p\d+$/);
  assert.equal((await teacher.client.get(at)).body.notes, 1);
  // con lo que dice `now` se puede borrar la lámina y quitar el lápiz
  await ok(teacher, C2S.classDo, { group, code, do: 'wipe', sheet: rest.now.sheet }); assert.equal(srv.hub.ink.log(room, sheet), '');
  assert.equal((await notes()).notes[0].log, log, 'el aviso guarda lo que había');
  await ok(teacher, C2S.classDo, { group, code, do: 'pencil', id: rest.now.member, on: false });
  assert.equal((await until(teacher, (m) => m.table?.notes === 1 && m.table.people.some((p) => !p.pencil), { t: S2C.classOne })).table.people.find((p) => !p.pencil).userId, hand.id);
  // «Visto»: se borra, y la mesa pierde la marca en la pantalla del profe
  assert.deepEqual((await teacher.client.delete(`${at}/notes/${id}`)).body, { notes: 0 });
  await until(teacher, (m) => m.table?.notes === 0, { t: S2C.classOne });
  assert.deepEqual([await notes(), (await teacher.client.get(at)).body.notes], [{ total: 0, notes: [] }, 0]);
  assert.deepEqual((await teacher.client.delete(`${at}/notes/${id}`)).body, { notes: 0 }, 'dos veces, desde otra pestaña: no es un fallo');

  // acabada la partida: la lámina de la galería se puede borrar, y ya no hay lápiz que quitar; cerrada la mesa, nada
  say({ user: hand.id, by: mate.id, game: room.gameId, sheet });
  srv.hub.run(room, () => room.engine.finish());
  assert.equal(room.phase, 'finished');
  assert.deepEqual((await notes()).notes[0].now, { code, sheet, member: null });
  await ok(teacher, C2S.classDo, { group, code, do: 'close' });
  assert.deepEqual((await notes()).notes[0].now, null);
  clear();
});

test('un alumno no puede leer ni borrar ninguno, ni el que ha puesto; otro profe, tampoco; y en lo suyo no aparece por ningún sitio', async () => {
  say(); const [{ id }] = (await notes()).notes;
  for (const who of [ana, leo]) { assert.equal((await who.client.get(`${at}/notes`)).status, 403); assert.equal((await who.client.delete(`${at}/notes/${id}`)).status, 403); }
  assert.equal((await other.client.get(`${at}/notes`)).status, 404); assert.equal((await other.client.delete(`${at}/notes/${id}`)).status, 404);
  // con una clase suya, el aviso de otra no se deja borrar
  const mine = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'Otra', 'azul', 'OTRAAA', 0, 0)").run(other.id).lastInsertRowid);
  assert.deepEqual((await other.client.delete(`/api/draw/groups/${mine}/notes/${id}`)).body, { notes: 0 }); assert.equal((await notes()).total, 1);
  for (const who of [ana, leo]) { const text = JSON.stringify((await who.client.get('/api/draw')).body); assert.ok(!/seta|notes|aviso/.test(text)); }
  clear();
});

test('los 20 más nuevos, y cuántos hay; el nombre de clase, y el suyo si ya no está en ella', async () => {
  const people = await srv.players(3);
  for (let i = 0; i < 24; i++) assert.equal(say({ user: i === 23 ? eva.id : ana.id, by: people[i % 3].id, sheet: `${i}.0`, sign: null }), 'new');
  const { total, notes: list } = await notes();
  assert.deepEqual([total, list.length], [24, 20]);
  assert.deepEqual([list[0].author.name, list[0].by.name, list[1].author.name, list[0].sign], [eva.username, people[2].username, 'Ana P.', null]);
  assert.deepEqual(list.map((n) => n.id), list.map((n) => n.id).sort((a, b) => b - a));
  clear();
});

test('con el juego apagado se siguen viendo, y las listas también', async () => {
  say(); srv.services.control.update(teacher.id, { modes: { classics: true, draw: false } });
  assert.equal((await notes()).total, 1); assert.equal((await teacher.client.get(at)).status, 200); assert.equal((await teacher.client.get(`${at}/words`)).status, 200); assert.equal((await teacher.client.get('/api/draw/lists')).status, 200);
  await fails(ana, C2S.create, { game: 'draw' }, 'locked');
  srv.services.control.update(teacher.id, { modes: { classics: false } }); assert.equal((await notes()).total, 1);
  srv.services.control.update(teacher.id, { modes: { classics: true, draw: true } }); clear();
});

test('a los 15 días se van solos, y no antes; las palabras, al año', async () => {
  say(); say({ sheet: '2.0' });
  srv.db.prepare("UPDATE draw_reports SET created_at = ? WHERE sheet = '1.0'").run(Date.now() - 15 * DAY - 60_000); srv.db.prepare("UPDATE draw_reports SET created_at = ? WHERE sheet = '2.0'").run(Date.now() - 15 * DAY + 60_000);
  const word = (day, w) => srv.db.prepare("INSERT INTO draw_words VALUES (?, date('now', ?), 'naturales', ?, 1, 1)").run(group, day, w);
  word('-368 days', 'vieja'); word('-364 days', 'reciente');
  assert.deepEqual(srv.services.draw.purge(), { notes: 1, words: 1 });
  assert.equal((await notes()).total, 1); assert.deepEqual(srv.db.prepare('SELECT word FROM draw_words').pluck().all(), ['reciente']);
  srv.db.prepare('DELETE FROM draw_words').run(); clear();
});

test('en el inicio del profe: cuántos hay entre todas sus clases y la del más nuevo; a los alumnos y a otro profe, nada', async () => {
  const told = async (p) => (await p.client.get('/api/me')).body.notices.drawReports;
  assert.equal(await told(teacher), null);
  const second = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, '4.º B', 'verde', 'CUARTO', 4, 0, 0)").run(teacher.id).lastInsertRowid);
  say({ group: second, game: 'otra' }); say();
  srv.db.prepare('UPDATE draw_reports SET created_at = created_at - 60000 WHERE group_id = ?').run(group);
  assert.deepEqual(await told(teacher), { total: 2, group: { id: second, name: '4.º B' } });
  assert.deepEqual([await told(ana), await told(leo), await told(other)], [null, null, null]);
  clear(); srv.db.prepare('DELETE FROM class_groups WHERE id = ?').run(second);
  assert.equal(await told(teacher), null);
});

test('se borra la cuenta de quien avisó: queda sin su nombre; la de quien dibujó: se va el aviso', async () => {
  const [boo, tom] = await srv.players(2);
  say({ user: tom.id, by: boo.id }); say({ user: eva.id, by: boo.id, sheet: '5.0' });
  srv.services.accountData.deleteUser(boo.id);
  const { notes: list } = await notes(); assert.deepEqual(list.map((n) => n.by), [null, null]); assert.ok(!JSON.stringify(list).includes(boo.username));
  srv.services.accountData.deleteUser(tom.id);
  assert.deepEqual((await notes()).notes.map((n) => n.author.id), [eva.id]);
  clear();
});

test('se borra la clase, o la cuenta de su profe, con una partida a medias: se cierra, se paga lo jugado y no queda nada, sin un fallo en el registro', async () => {
  for (const how of ['clase', 'profe']) {
    const boss = await srv.player({ teacher: true }), [boo, tom] = await srv.players(2), id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'B', 'azul', ?, 0, 0)").run(boss.id, how === 'clase' ? 'BORRAA' : 'BORRAB').lastInsertRowid);
    for (const p of [boo, tom]) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')").run(id, p.id);
    const { code } = await ok(boo, C2S.create, { game: 'draw', config: { mode: 'duo', words: 'class' } }); await ok(tom, C2S.join, { code }); await ok(boo, C2S.start);
    const { state } = last(boo), hand = [boo, tom].find((p) => state.drawers.includes(last(p).you.seat)); await act(hand, { type: 'ready', n: state.n });
    say({ group: id, user: boo.id, by: tom.id, game: srv.room(code).gameId });
    if (how === 'clase') srv.services.groups.remove(boss.id, id); else srv.services.accountData.deleteUser(boss.id);
    for (const p of [boo, tom]) assert.equal((await until(p, (m) => m.code === code, { t: S2C.left })).reason, 'class');
    assert.equal(srv.room(code), undefined);
    assert.deepEqual(['draw_reports', 'draw_words', 'draw_groups'].map((t) => srv.db.prepare(`SELECT COUNT(*) FROM ${t} WHERE group_id = ?`).pluck().get(id)), [0, 0, 0]);
  }
  assert.deepEqual(srv.warnings, []);
});
