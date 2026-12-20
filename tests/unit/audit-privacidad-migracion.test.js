// Auditoría «privacidad de menores», PRIV-1: la migración 300_class_guest_names limpia los nombres de
// invitados del modo clase que versiones anteriores dejaban en online_matches.summary.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';

const silent = { info() {}, warn() {} };
const MIGRATION = '300_class_guest_names';

test('PRIV-1: la migración borra los nombres de invitados guardados y las clases huérfanas', async () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  assert.ok(all.some((m) => m.name === MIGRATION));
  await runMigrations(db, { migrations: all.filter((m) => m.name !== MIGRATION), log: silent });

  const now = Date.now();
  const user = (name) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade,
    equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, 'lumi', 'basico', 'basico', 'novato', ?, ?, ?)`).run(name, name.toLowerCase(), now, now, now).lastInsertRowid);
  const teacher = user('ProfeVieja');
  const student = user('AlumnaVieja');
  const match = (mode, host, ranking, title) => Number(db.prepare(`INSERT INTO online_matches (mode, room_code, host_user_id, difficulty, question_count, player_count, config, summary, started_at, finished_at)
    VALUES (?, 'ABCDE', ?, '2', 1, ?, ?, ?, ?, ?)`).run(mode, host, ranking.length, JSON.stringify({ title }), JSON.stringify({ ended: 'completed', ranking }), now, now).lastInsertRowid);
  const guest = (name) => ({ name, userId: null, isGuest: true, isBot: false, score: 100 });
  const withStudent = match('class', teacher, [guest('Lucía Pérez'), { name: 'AlumnaVieja', userId: student, isGuest: false, score: 50 }], 'Clase 4B');
  db.prepare('INSERT INTO online_match_players (match_id, user_id, place) VALUES (?, ?, 2)').run(withStudent, student);
  const orphan = match('class', null, [guest('Marcos García')], 'Clase de un profe borrado');
  const orphanKept = match('class', null, [guest('Hugo Martín'), { name: 'AlumnaVieja', userId: student, isGuest: false }], 'Otra clase borrada');
  db.prepare('INSERT INTO online_match_players (match_id, user_id, place) VALUES (?, ?, 2)').run(orphanKept, student);
  const quick = match('quick', student, [{ name: 'AlumnaVieja', userId: student, isGuest: false }, { name: 'Latita 🤖', userId: null, isBot: true, isGuest: false }], '');
  db.prepare("INSERT INTO online_matches (mode, difficulty, question_count, player_count, config, summary, started_at, finished_at) VALUES ('class', '2', 1, 1, 'no es json', 'tampoco', ?, ?)").run(now, now);

  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), [MIGRATION]);

  const rows = new Map(db.prepare('SELECT id, host_user_id AS host, config, summary FROM online_matches').all().map((row) => [row.id, row]));
  assert.equal(rows.has(orphan), false, 'clase sin profesor ni alumnos con cuenta: se borra');
  assert.deepEqual(JSON.parse(rows.get(withStudent).summary).ranking.map((line) => line.name), ['Invitado', 'AlumnaVieja']);
  assert.equal(JSON.parse(rows.get(withStudent).config).title, 'Clase 4B', 'el profesor sigue existiendo: su título se queda');
  assert.deepEqual(JSON.parse(rows.get(orphanKept).summary).ranking.map((line) => line.name), ['Invitado', 'AlumnaVieja']);
  assert.equal(JSON.parse(rows.get(orphanKept).config).title, '');
  assert.equal(JSON.parse(rows.get(quick).summary).ranking[1].name, 'Latita 🤖', 'las demás partidas no se tocan');
  const everything = JSON.stringify([...rows.values()]);
  for (const name of ['Lucía Pérez', 'Marcos García', 'Hugo Martín', 'Otra clase borrada']) assert.equal(everything.includes(name), false, name);
  db.close();
});
