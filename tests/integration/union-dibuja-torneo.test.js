// Unión · LAS MESAS QUE REPARTE EL PROFE (`byTeacher`, docs/DIBUJA.md §8) y LAS DE UN TORNEO DE AJEDREZ (`batch`, docs/TORNEO-AJEDREZ.md §7.1) en el mismo
// servidor. No son lo mismo: las primeras esperan a su gente, tienen «¡Otra!» y sobreviven a un reinicio; las segundas las lleva el torneo, que las rehace él.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { SLOW, fails, last, ok, startTableServer, until } from '../mesas-kit.js';

let dir, srv;
const servers = [];
async function start() {
  srv = await startTableServer({ timings: { ...SLOW, restartWaitMs: 300, batchFinishedMs: 200 }, config: { DATA_DIR: dir } }); servers.push(srv);
  const { connect } = srv; srv.connect = (who, query = {}) => connect(who, { ajedrez: '1', ...query });
}
before(async () => { dir = mkdtempSync(join(tmpdir(), 'tg-union-')); await start(); });
after(async () => { for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });

test('una clase con mesas de dibujar y otra con el torneo, a la vez: ninguna se comporta como la otra', { timeout: 60_000 }, async () => {
  const teacher = await srv.player({ teacher: true }), draws = await srv.players(4), [ana, leo] = await srv.players(2), ended = [], { hub } = srv;
  const id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, '4.º B', 'azul', 'AAAAAA', 0, 0)").run(teacher.id).lastInsertRowid);
  for (const who of [...draws, ana]) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(id, who.id);
  hub.batches.set('ct1', { ended: (room, data) => ended.push([room.code, data.won, data.reason]), tables: 1 });
  const { code: chess } = hub.startBatch({ batch: 'ct1', game: 'chess', config: { time: '7+0' }, users: [ana.id, leo.id] });
  for (const who of [ana, leo]) await ok(who, C2S.resume, { code: chess });

  const { codes: [code, waiting] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', config: { teams: 2, length: 'short' }, tables: [draws.map((p) => p.id), [ana.id]] });
  for (const who of draws) await ok(who, C2S.join, { code });
  assert.deepEqual([last(draws[0]).batch, last(draws[0]).draw.batch, last(ana).batch, last(ana).draw], [undefined, true, true, undefined]);
  await fails(draws[0], C2S.start, {}, 'not_host');                                    // empieza su profe
  await ok(teacher, C2S.classDo, { group: id, code, do: 'start' });
  assert.ok(srv.room(waiting), 'la que espera a su gente sigue abierta, y no cuenta como de ningún lote');
  assert.equal((await ok(teacher, C2S.class, { group: id })).people.find((p) => p.id === ana.id).table, null, 'la del torneo no sale entre las de su clase de dibujo');
  assert.equal(hub.seats.get(`u${ana.id}`).room.code, chess);

  // la pausa de cada cual para solo la suya, y no se confunden
  await ok(teacher, C2S.classDo, { group: id, do: 'pause' });
  await until(draws[0], (m) => m.draw?.stopped);
  assert.deepEqual([srv.room(code).engine.phase(), srv.room(chess).engine.phase()], ['paused', 'playing']);
  assert.equal(hub.batchPause(chess), true); assert.equal(hub.batchPause(chess), false); assert.equal(hub.batchPause(code), false);
  await ok(teacher, C2S.classDo, { group: id, do: 'resume' });
  assert.deepEqual([srv.room(code).engine.phase(), srv.room(chess).engine.phase()], ['playing', 'paused']);
  assert.equal(hub.batchResume(chess), true); assert.equal(hub.batchResume(chess), false);

  hub.batchEnd(chess, 'w'); assert.deepEqual(ended, [[chess, 'w', 'host']]);
  await until(ana, (m) => m.code === chess, { t: S2C.left });
  assert.ok(srv.room(code) && srv.room(waiting), 'al cerrarse la del torneo, las de la clase siguen');

  const other = hub.startBatch({ batch: 'ct1', game: 'chess', config: { time: '7+0' }, users: [leo.id, ana.id] }).code;
  await srv.stop(); assert.deepEqual(srv.warnings, []);
  // y una guardada con el nombre de antes (`batch`) también vuelve como repartida por el profe
  const db = new Database(join(dir, 'trivigalaxia.db'));
  assert.equal(db.prepare("UPDATE classic_saved_tables SET state = json_remove(json_set(state, '$.room.batch', 'abc'), '$.room.byTeacher') WHERE json_extract(state, '$.room.code') = ?").run(waiting).changes, 1); db.close();
  await start();
  assert.equal(srv.room(other), undefined, 'la del torneo la rehace el torneo');
  assert.deepEqual([code, waiting].map((c) => [srv.room(c).byTeacher, srv.room(c).batch]), [[true, null], [true, null]]);
  assert.deepEqual(srv.room(waiting).reserved, [ana.id]);
});
