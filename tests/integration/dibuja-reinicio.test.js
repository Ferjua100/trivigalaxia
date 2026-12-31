// Dibuja y adivina · una mesa de clase sobrevive a una actualización del servidor (docs/DIBUJA.md §6): se apaga de verdad y se vuelve a encender con la misma base. Vuelven su clase, su
// nombre, su gente apuntada, la palabra, el dibujo y la parada del profe; y quien ya no es de la clase no vuelve a entrar.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { SLOW, act, fails, last, ok, startTableServer, until } from '../mesas-kit.js';

let dir, srv;
const servers = [], start = async () => { srv = await startTableServer({ timings: { ...SLOW, restartWaitMs: 300 }, config: { DATA_DIR: dir } }); servers.push(srv); };
before(async () => { dir = mkdtempSync(join(tmpdir(), 'tg-dibuja-')); await start(); });
after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });

test('la mesa vuelve entera, y con su clase', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(5), late = await srv.player();
  const id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, '4.º B', 'azul', 'AAAAAA', 0, 0)").run(teacher.id).lastInsertRowid);
  for (const who of [...people, late]) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(id, who.id);
  const { codes: [code, empty] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', config: { teams: 2, length: 'short' }, tables: [people.map((p) => p.id), [late.id]] });
  for (const who of people) await ok(who, C2S.join, { code });
  await ok(teacher, C2S.classDo, { group: id, code, do: 'start' });
  const at = (seat) => people.find((p) => last(p).you.seat === seat), pen = createWriter(), { n, drawers, card } = srv.room(code).engine.t.state, [seat] = drawers, sheet = `${n}.${seat}`, ink = pen.begin(0, 0, 100, 100);
  for (const d of drawers) await act(at(d), { type: 'ready', n });                                 // en la salida dibujan dos, y empiezan a la vez
  at(seat).ws.send({ t: 'tb_ink', sheet, at: 0, d: ink });
  assert.equal((await until(at(seat), (m) => m.sheet === sheet, { t: 'tb_inked' })).no, undefined);
  await ok(teacher, C2S.classDo, { group: id, code, do: 'pause' });

  const gone = people.find((p) => last(p).you.seat !== seat), back = people.filter((p) => p !== gone), were = new Map(people.map((p) => [p, last(p).you.seat]));
  await srv.stop();
  assert.deepEqual(srv.warnings, []);
  const db = new Database(join(dir, 'trivigalaxia.db'));
  db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(gone.id); db.close();
  await start();

  const room = srv.room(code);
  assert.deepEqual([room.group, room.sign, Boolean(room.byTeacher), room.engine.t.state.card.w, room.ink.sheets[sheet].log], [id, 'cohete', true, card.w, ink]);
  assert.deepEqual([srv.room(empty).sign, srv.room(empty).reserved], ['planeta', [late.id]]);
  for (const who of [teacher, late, ...people]) await srv.connect(who);
  assert.equal((await until(late, (m) => m.called, { t: S2C.session })).called.code, empty);
  assert.equal((await until(gone, (m) => m.code === code, { t: S2C.left })).reason, 'class');
  for (const who of back) assert.equal((await until(who, (m) => m.code === code)).you.seat, were.get(who));
  const drawer = back.find((p) => were.get(p) === seat);
  assert.deepEqual([last(drawer).state.word.w, last(drawer).draw.stopped, last(drawer).phase], [card.w, true, 'paused'], 'sigue parada hasta que el profe la suelte');
  await fails(gone, C2S.resume, { code }, 'not_in_room');
  // el profe la vuelve a mirar, que es cosa de su pantalla pedirlo, y la suelta
  const all = await ok(teacher, C2S.class, { group: id });
  assert.deepEqual(all.tables.map((t) => [t.sign, t.stopped]), [['cohete', true], ['planeta', false]]);
  await ok(teacher, C2S.classDo, { group: id, code, do: 'resume' });
  assert.equal(last(drawer).phase, 'playing');
  drawer.ws.send({ t: 'tb_ink_get', sheet });
  assert.equal((await until(drawer, (m) => m.sheet === sheet, { t: 'tb_ink' })).d, ink);
});
