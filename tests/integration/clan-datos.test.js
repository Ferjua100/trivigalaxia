// Los datos del clan de la clase (docs/CLAN.md §15 y §22): las migraciones 590 y 610, la descarga y el borrado de la cuenta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from '../helpers.js';
import { fill, setup, watch } from '../clan-kit.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';

const TABLES = ['clan_chat', 'clan_messages', 'clan_reports', 'clan_limits', 'clan_reads', 'clans', 'clan_people', 'clan_days', 'clan_step_share', 'clan_missions', 'clan_mission_share', 'clan_rewards', 'clan_votes'];
const people = (db) => db.prepare("SELECT m.name FROM sqlite_master m WHERE m.type = 'table' AND m.name LIKE 'clan%'").pluck().all().filter((table) => db.pragma(`table_info(${table})`).some((c) => c.name === 'user_id'));

test('la descarga trae lo suyo, y ni lo que decidió su profe, ni lo de otra persona, ni los topes', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await setup(t, { n: 2 });
  fill(srv.db, clase.id, ana.id, beto.id);
  const text = JSON.stringify(srv.services.accountData.exportUser(ana.id));
  for (const yes of ['hola clase', 'clan_days', 'clan_rewards', 'clan_people', 'clan_votes']) assert.match(text, new RegExp(yes));
  for (const no of ['lo de otra persona', 'clan_step_share', 'clan_mission_share', 'quits_seen', '"rude"', '"alta"', 'reviewed_at']) assert.equal(text.includes(no) && text.slice(text.indexOf(no) - 200, text.indexOf(no) + 60), false, no);
});

test('al borrar la cuenta no queda nada suyo, y su mensaje se va de la pantalla de los demás', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await setup(t, { n: 2 });
  const { mid } = fill(srv.db, clase.id, ana.id, beto.id), ws = await watch(srv, beto, clase);
  srv.services.accountData.deleteUser(ana.id);
  assert.deepEqual((await ws.waitFor('clan_gone')).ids, [Number(mid)]);
  assert.equal(people(srv.db).length, 10);
  for (const table of people(srv.db)) assert.equal(srv.db.prepare(`SELECT COUNT(*) FROM ${table} WHERE user_id = ?`).pluck().get(ana.id), 0, table);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clans').pluck().get(), 1, 'el clan sigue');
});

test('ida y vuelta: con las tablas de ayer, sin ellas y otra vez; repetir las migraciones no hace nada', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-clan-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const boot = () => startTestServer({ config: { DATA_DIR: dataDir } });
  let srv = await boot();
  t.after(() => srv?.close());
  const profe = await newTeacher(srv), clase = await newGroup(profe), ana = await newStudent(srv, clase), beto = await newStudent(srv, clase);
  const table = srv.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '%migrations%'").pluck().get();
  const again = async () => { srv.db.prepare(`DELETE FROM "${table}" WHERE name LIKE '590%' OR name LIKE '610%'`).run(); await srv.close(); srv = await boot(); assert.deepEqual(srv.ctx.loader.errors, []); };
  // la base de la versión publicada hoy, que no las tiene
  srv.db.pragma('foreign_keys = OFF');
  for (const name of [...TABLES].reverse()) srv.db.exec(`DROP TABLE ${name}`);
  await again();
  for (const name of TABLES) assert.equal(srv.db.prepare(`SELECT COUNT(*) FROM ${name}`).pluck().get(), 0, name);
  srv.services.clan.prepare(profe.id, clase.id, { approve: [ana.id, beto.id] });
  fill(srv.db, clase.id, ana.id, beto.id);
  const count = () => TABLES.map((name) => srv.db.prepare(`SELECT COUNT(*) FROM ${name}`).pluck().get()), before = count();
  await again();
  assert.deepEqual(count(), before);
  // en la versión de ayer se borra una cuenta, que no sabe de estas tablas: se va igual
  srv.db.prepare('DELETE FROM users WHERE id = ?').run(ana.id);
  for (const name of people(srv.db)) assert.equal(srv.db.prepare(`SELECT COUNT(*) FROM ${name} WHERE user_id = ?`).pluck().get(ana.id), 0, name);
});
