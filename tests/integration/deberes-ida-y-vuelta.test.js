// Deberes nuevos: la migración 580 (docs/DEBERES.md §5 y §21, 12). Que solo añade, que se puede repetir, que da igual si la 570 (ajedrez) llega
// antes o después, y que con datos nuevos dentro lo de siempre sigue igual y borrar una cuenta lo limpia todo.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { checkAssignments } from '../../tools/comprobar-deberes.mjs';
import { startTestServer } from '../helpers.js';
import * as school from '../clases-kit.js';
import { finishAll, newClass, putAssignment, putPlan, putSubgroup, putText, putWork, questionsOf, setPerson } from '../deberes-kit.js';

const silent = { info() {}, warn() {}, error() {} }, NAME = '580_assignments';
const TABLES = ['class_subgroups', 'class_subgroup_members', 'class_member_prefs', 'assignment_plans', 'assignment_texts', 'assignment_batches', 'assignments', 'assignment_tasks', 'assignment_people', 'assignment_answered', 'assignment_work', 'assignment_levels'];
const tablesOf = (db) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '%migrations%' ORDER BY name").pluck().all();

/** Una base como la publicada, con un docente, una clase, una alumna y unos deberes de los de antes. */
async function oldBase() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter(({ name }) => name < NAME), log: silent });
  const user = (name, teacher) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, is_teacher, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, 99, ?, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run(name, name.toLowerCase(), teacher).lastInsertRowid);
  const [profe, nina] = [user('ProfeAntigua', 1), user('NinaAntigua', 0)];
  const group = Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', '#fff', 'ABCDEF', 0, 0)").run(profe).lastInsertRowid);
  db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')").run(group, nina);
  db.prepare("INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions) VALUES (?, 'T', 1, 5, '2026-01-01', 0, '[]', '[]', '[]', '[]')").run(group);
  return { db, all, profe, nina, group };
}

test('migración 580: doce tablas nuevas, sin tocar nada de lo que había; repetirla no hace nada', async () => {
  const { db, all, group, nina } = await oldBase(), before = tablesOf(db), dump = () => before.map((name) => db.prepare(`SELECT * FROM "${name}"`).all()), saved = dump();
  const shape = () => before.map((name) => db.pragma(`table_info("${name}")`)), columns = shape();
  const mine = all.filter(({ name }) => name <= NAME), migration = all.find(({ name }) => name === NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(tablesOf(db).filter((name) => !before.includes(name)).sort(), [...TABLES].sort());
  assert.deepEqual([dump(), shape()], [saved, columns]);

  // Otra vez, con datos nuevos dentro: suelta y como si volviera de la versión anterior.
  const batch = Number(db.prepare('INSERT INTO assignment_batches (group_id, created_at) VALUES (?, 1)').run(group).lastInsertRowid);
  const send = db.prepare("INSERT INTO assignments (batch_id, group_id, title, audience, due_day, visible_at, created_at, request_key, recipe) VALUES (?, ?, 'Restas', 'class', '2027-01-15', 1, 1, 'toque-1', '{}')");
  const id = Number(send.run(batch, group).lastInsertRowid);
  db.prepare('INSERT INTO assignment_people (assignment_id, user_id) VALUES (?, ?)').run(id, nina);
  assert.doesNotThrow(() => { db.exec(migration.sql); migration.up(db); });
  db.prepare('DELETE FROM schema_migrations WHERE name = ?').run(NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [NAME]);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), []);
  assert.equal(db.prepare('SELECT COUNT(*) FROM assignment_people').pluck().get(), 1);
  assert.throws(() => send.run(batch, group), /UNIQUE/, 'el mismo toque dos veces no manda dos');

  // Cada clave ajena tiene un índice que empieza por ella: si no, los borrados en cascada recorren la tabla entera.
  for (const table of TABLES) {
    const first = db.pragma(`index_list(${table})`).map((index) => db.pragma(`index_info("${index.name}")`)[0].name);
    for (const { from } of db.pragma(`foreign_key_list(${table})`)) assert.ok(first.includes(from), `${table}.${from} sin índice`);
  }
  assert.deepEqual([db.pragma('foreign_key_check'), db.pragma('integrity_check', { simple: true })], [[], 'ok']);
  db.close();
});

test('la 570 (ajedrez, de otra rama) puede llegar antes, después o no llegar', async () => {
  const chess = { name: '570_chess', sql: 'CREATE TABLE IF NOT EXISTS chess_prueba (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE);' };
  const schema = (db) => db.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT LIKE 'chess%' ORDER BY name").all();
  const seen = [];
  for (const order of [[NAME], [chess.name, NAME], [NAME, chess.name]]) {
    const { db, all } = await oldBase(), base = all.filter(({ name }) => name < NAME && name !== chess.name), known = new Map([[NAME, all.find(({ name }) => name === NAME)], [chess.name, chess]]);
    const ready = [...base];
    for (const name of order) {
      ready.push(known.get(name));
      ready.sort((a, b) => (a.name < b.name ? -1 : 1));
      assert.deepEqual(await runMigrations(db, { migrations: [...ready], log: silent }), [name], order.join(' → '));
    }
    assert.deepEqual(await runMigrations(db, { migrations: [...ready], log: silent }), []);
    assert.deepEqual(db.pragma('foreign_key_check'), []);
    seen.push(schema(db));
    db.close();
  }
  assert.deepEqual([seen[1], seen[2]], [seen[0], seen[0]]);
});

test('ida y vuelta: con deberes nuevos dentro, los de siempre siguen igual y borrar una cuenta lo limpia todo', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const { db, services } = srv, count = (table, where = '1') => db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${where}`).pluck().get();
  const teacher = await school.newTeacher(srv), group = await school.newGroup(teacher), ana = await school.newStudent(srv, group), leo = await school.newStudent(srv, group);
  const old = await school.sendHomework(srv, teacher, group);
  await school.doHomework(ana, old);
  /** Las pantallas de hoy. Los dos campos nuevos (§7) cuentan lo nuevo: son lo único que puede cambiar. */
  const today = async () => JSON.stringify([await school.mine(leo), await school.ok(teacher.client.get(`/api/groups/${group.id}`))], (key, value) => (['assignmentsOpen', 'assignments'].includes(key) ? undefined : value));
  const before = await today();

  const klass = { teacher, group: { id: group.id, grade: 3 }, students: [ana, leo] };
  const homework = putAssignment(srv, klass, { requestKey: 'toque-1' }), { questions, crossword } = homework.tasks;
  finishAll(srv, homework, ana);
  putWork(srv, homework, 'questions', leo, { answered: 3 });
  putSubgroup(srv, klass, [leo]);
  putPlan(srv, klass, { next_at: '2027-01-11 14:00' });
  db.prepare('INSERT INTO class_member_prefs (group_id, user_id, shift) VALUES (?, ?, -1)').run(group.id, leo.id);
  db.prepare('INSERT INTO assignment_levels (user_id, difficulty, answers, correct, total_ms) VALUES (?, 1, 10, 8, 9000)').run(leo.id);
  db.prepare('INSERT INTO crossword_plays (user_id, play, puzzle, state, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 1)').run(leo.id, `h-${crossword.id}`, `t-${crossword.id}`, JSON.stringify({ rows: [] }));
  assert.equal(await today(), before);
  assert.equal((await leo.client.get('/api/crosswords')).status, 200, 'una jugada «h-» no rompe el mapa');
  await school.doHomework(leo, old);

  // Un borrador automático por clase, que se pisa.
  const auto = db.prepare("INSERT INTO assignment_plans (teacher_id, kind, recipe, auto_group, created_at, updated_at) VALUES (?, 'draft', ?, ?, 1, 1) ON CONFLICT (teacher_id, auto_group) WHERE auto_group IS NOT NULL DO UPDATE SET recipe = excluded.recipe");
  auto.run(teacher.id, '{"a":1}', group.id); auto.run(teacher.id, '{"a":2}', group.id);
  assert.deepEqual(db.prepare('SELECT recipe FROM assignment_plans WHERE auto_group = ?').pluck().all(group.id), ['{"a":2}']);

  // «Que los haga otra vez»: solo uno abierto, y «a la primera» pasa a ser el siguiente.
  assert.throws(() => putWork(srv, homework, 'questions', leo, { number: 2, answered: 0 }), /UNIQUE/);
  db.prepare('UPDATE assignment_work SET finished_at = 1, void = 1 WHERE user_id = ?').run(leo.id);
  putWork(srv, homework, 'questions', leo, { number: 2 });
  assert.equal(db.prepare('SELECT MIN(number) FROM assignment_work WHERE task_id = ? AND user_id = ? AND void = 0').pluck().get(questions.id, leo.id), 2);
  setPerson(srv, homework, leo, { excused_at: 1 });

  // Las listas van por índice, sin leer los JSON.
  const plan = (sql, ...args) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...args).map((row) => row.detail).join();
  assert.match(plan('SELECT number, correct FROM assignment_work WHERE user_id = ? AND task_id = ? AND void = 0 ORDER BY number LIMIT 1', 1, 1), /COVERING INDEX idx_assignment_work_user/);
  assert.match(plan('SELECT user_id, number, finished_at, correct, total, late, blind FROM assignment_work WHERE task_id = ? AND void = 0', 1), /COVERING INDEX idx_assignment_work_summary/);

  // Una foto usada solo en deberes nuevos no se borra al limpiar.
  const [used, loose] = ['a', 'b'].map((letter) => letter.repeat(32));
  for (const id of [used, loose]) db.prepare("INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (?, ?, 'image/webp', 1, 1, 1, 1, x'00')").run(id, teacher.id);
  putText(srv, { ...questionsOf(srv, 'alfa', 1, 1)[0], img: `foto:${used}` }, teacher.id);
  services.images.cleanup();
  assert.deepEqual(db.prepare('SELECT id FROM custom_images').pluck().all(), [used]);

  // Se va una alumna: sus filas; se va el docente: todo, también los crucigramas a medias y sus textos.
  assert.ok(services.accountData.exportUser(ana.id));
  services.accountData.deleteUser(ana.id);
  assert.deepEqual([count('assignment_people', `user_id = ${ana.id}`), count('assignment_work', `user_id = ${ana.id}`), count('assignments')], [0, 0, 1]);
  assert.ok(services.accountData.exportUser(teacher.id));
  services.accountData.deleteUser(teacher.id);
  for (const table of TABLES.filter((name) => !['assignment_texts', 'assignment_levels'].includes(name))) assert.equal(count(table), 0, table);
  assert.equal(count('assignment_texts', 'owner_id IS NOT NULL') + count('custom_images') + count('crossword_plays', "play LIKE 'h-%'"), 0);
  assert.equal(count('assignment_levels'), 1, 'lo que ha contestado Leo es suyo');
  assert.deepEqual([db.pragma('foreign_key_check'), db.pragma('integrity_check', { simple: true })], [[], 'ok']);
});

test('tools/comprobar-deberes.mjs: ve lo que no cuadra y calla con lo que sí', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const { db } = srv, klass = await newClass(srv, { people: 3 }), [ana, leo, sol] = klass.students, later = srv.ctx.now() + 3_600_000;
  const see = (now = later) => checkAssignments(db, now).found.map(({ id, rows }) => [id, rows]);
  const homework = putAssignment(srv, klass);
  finishAll(srv, homework, ana);
  setPerson(srv, homework, ana, { finished_at: srv.ctx.now(), chest: 'wood' });
  putWork(srv, homework, 'questions', leo, { answered: 3 });
  putPlan(srv, klass, { next_at: '2199-01-11 14:00' });
  putPlan(srv, klass, { next_at: '2020-01-13 14:00', state: 'paused' });
  assert.deepEqual(see(), []);
  finishAll(srv, homework, sol);
  setPerson(srv, homework, sol, { finished_at: null, chest: '' });
  assert.deepEqual(see(srv.ctx.now()), [], 'lo que acaba de pasar aún no es un fallo');
  assert.deepEqual(see(), [['sin-cofre', [{ assignment: homework.id, person: sol.id }]]]);
  setPerson(srv, homework, sol, { finished_at: srv.ctx.now(), chest: 'look' });
  assert.deepEqual(see(), []);
  db.prepare('UPDATE assignments SET closed_at = ?').run(srv.ctx.now());
  const late = putPlan(srv, klass, { next_at: '2020-01-13 14:00' });
  assert.equal(see().some(([id]) => id === 'programado-pasado'), false, 'con el interruptor apagado es lo normal, no un fallo');
  srv.services.control.update(null, { plans: true });
  assert.equal(see().some(([id]) => id === 'programado-pasado'), false, 'al encender, el de un solo día que se pasó queda parado y lo dice: no sale atrasado');
  db.prepare("UPDATE assignment_plans SET state = 'on', problem = NULL, next_at = '2020-01-13 14:00' WHERE id = ?").run(late);
  assert.deepEqual(see(), [
    ['cofre-en-espera', [{ assignment: homework.id, person: sol.id }]], ['programado-pasado', [{ plan: late, at: '2020-01-13 14:00' }]],
    ['abierto-en-cerrados', [{ assignment: homework.id, stop: homework.tasks.questions.id, person: leo.id }]],
  ]);
  const empty = new Database(':memory:');
  assert.equal(checkAssignments(empty).ready, false);
  empty.close();
});
