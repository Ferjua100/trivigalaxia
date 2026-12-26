// Deberes nuevos: la migración 580 (docs/DEBERES.md §5 y §21, 12). Que solo añade, que se puede repetir, que se
// llega igual desde la publicada pasando por la 570 (ajedrez) o de golpe, que se puede volver a una versión anterior sin perder nada, y que con
// datos nuevos dentro lo de siempre sigue igual y borrar una cuenta lo limpia todo.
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

/** Una base con las migraciones hasta `last` y, dentro, un docente, una clase, una alumna y unos deberes de los de antes. */
async function oldBase(last = '570_chess') {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations();
  await runMigrations(db, { migrations: all.filter(({ name }) => name <= last), log: silent });
  const user = (name, teacher) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, coins, is_teacher, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (?, ?, 'x', 'x', 3, 99, ?, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run(name, name.toLowerCase(), teacher).lastInsertRowid);
  const [profe, nina] = [user('ProfeAntigua', 1), user('NinaAntigua', 0)];
  const group = Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', '#fff', 'ABCDEF', 0, 0)").run(profe).lastInsertRowid);
  db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-01-01')").run(group, nina);
  db.prepare("INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions) VALUES (?, 'T', 1, 5, '2026-01-01', 0, '[]', '[]', '[]', '[]')").run(group);
  return { db, all, profe, nina, group };
}
/** Una partida de ajedrez de dos personas y una lección aprendida. */
function playChess(db, one, other) {
  const add = db.prepare("INSERT INTO chess_games (user_id, game_id, ended_at, rival_id, color, result, reason, time, help, plies, moves) VALUES (?, 'x1', 5, ?, ?, 'open', 'adjourned', 'none', 1, 2, 'e2e4e7e5')");
  add.run(one, other, 'w'); add.run(other, one, 'b');
  db.prepare("INSERT INTO chess_learned VALUES (?, 'torre', 7)").run(one);
}
/** Unos deberes nuevos para una alumna. → su número */
function putNew(db, group, student) {
  const batch = db.prepare('INSERT INTO assignment_batches (group_id, created_at) VALUES (?, 1)').run(group).lastInsertRowid;
  const id = Number(db.prepare("INSERT INTO assignments (batch_id, group_id, title, audience, due_day, visible_at, created_at, request_key, recipe) VALUES (?, ?, 'Restas', 'class', '2027-01-15', 1, 1, 'toque-1', '{}')").run(batch, group).lastInsertRowid);
  db.prepare('INSERT INTO assignment_people (assignment_id, user_id) VALUES (?, ?)').run(id, student);
  return id;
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

const PUBLISHED = '550_guides', CLASSICS = '565_classics', CHESS = '570_chess';
const structure = (db, but = null) => db.prepare("SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name").all().filter(({ name }) => !but?.test(name));
const content = (db) => Object.fromEntries(tablesOf(db).map((name) => [name, db.prepare(`SELECT * FROM "${name}"`).all()]));
const healthy = (db) => assert.deepEqual([db.pragma('foreign_key_check'), db.pragma('integrity_check', { simple: true })], [[], 'ok']);

test('de la publicada a los deberes: por la versión del ajedrez o de golpe, y la base queda igual', async () => {
  const { all } = await oldBase(PUBLISHED), names = all.map(({ name }) => name), upTo = (last) => all.filter(({ name }) => name <= last);
  assert.deepEqual(names.filter((name) => name > PUBLISHED && name <= NAME), ['560_tournaments', CLASSICS, CHESS, NAME], 'los números de las dos ramas, cada uno una vez y en su orden');
  const ends = [];
  for (const steps of [[CHESS, NAME], [NAME]]) {
    const { db, profe, nina, group } = await oldBase(PUBLISHED), had = content(db);
    for (const step of steps) {
      const before = new Set(db.prepare('SELECT name FROM schema_migrations').pluck().all());
      assert.deepEqual(await runMigrations(db, { migrations: upTo(step), log: silent }), upTo(step).map(({ name }) => name).filter((name) => !before.has(name)), steps.join(' → '));
      if (step === CHESS) playChess(db, nina, profe);      // el ajedrez, ya usado antes de que lleguen los deberes
    }
    if (steps.length === 1) playChess(db, nina, profe);
    putNew(db, group, nina);
    const now = content(db);
    for (const [table, rows] of Object.entries(had)) assert.deepEqual(now[table].map((row) => Object.fromEntries(Object.keys(rows[0] ?? {}).map((key) => [key, row[key]]))), rows, `${table}: lo de antes, igual`);
    healthy(db);
    ends.push([structure(db), now]);
    db.close();
  }
  assert.deepEqual(ends[0], ends[1]);
});

test('la 570 y la 580 no se necesitan: en cualquier orden, o sin el ajedrez, los deberes quedan igual', async () => {
  const seen = [];
  for (const order of [[CHESS, NAME], [NAME, CHESS], [NAME]]) {
    const { db, all } = await oldBase(CLASSICS), ready = all.filter(({ name }) => name <= CLASSICS);
    for (const name of order) {
      ready.push(all.find((one) => one.name === name));
      ready.sort((a, b) => (a.name < b.name ? -1 : 1));
      assert.deepEqual(await runMigrations(db, { migrations: [...ready], log: silent }), [name], order.join(' → '));
    }
    assert.deepEqual(await runMigrations(db, { migrations: [...ready], log: silent }), []);
    healthy(db);
    seen.push(order.includes(CHESS) ? [structure(db, /chess/), structure(db)] : [structure(db, /chess/)]);
    db.close();
  }
  assert.deepEqual([seen[1][0], seen[2][0]], [seen[0][0], seen[0][0]]);
  assert.deepEqual(seen[1][1], seen[0][1]);
});

for (const [who, last] of [['la publicada', PUBLISHED], ['la del ajedrez', CHESS]]) test(`vuelta atrás a ${who}: con datos de los dos dentro, no pierde nada; y subir otra vez, tampoco`, async () => {
  const { db, all, profe, nina, group } = await oldBase(PUBLISHED), mine = all.filter(({ name }) => name <= NAME), older = all.filter(({ name }) => name <= last);
  await runMigrations(db, { migrations: mine, log: silent });
  playChess(db, nina, profe);
  const id = putNew(db, group, nina), shape = structure(db), full = content(db);
  assert.deepEqual(await runMigrations(db, { migrations: older, log: silent }), [], 'la de antes arranca y no toca nada');
  assert.deepEqual([structure(db), content(db)], [shape, full]);
  // La de antes sigue apuntando lo suyo, y al borrar una cuenta se lleva también lo que no conoce.
  db.prepare("INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions) VALUES (?, 'Otros', 1, 5, '2026-01-02', 0, '[]', '[]', '[]', '[]')").run(group);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [], 'y al volver a subir no hay nada que hacer');
  const { homework, ...rest } = content(db), { homework: before, ...same } = full;
  assert.deepEqual([rest, homework.length, structure(db)], [same, before.length + 1, shape]);
  // Aunque se hubieran perdido las marcas, repetirlas no borra nada.
  db.prepare('DELETE FROM schema_migrations WHERE name IN (?, ?)').run(CHESS, NAME);
  assert.deepEqual(await runMigrations(db, { migrations: mine, log: silent }), [CHESS, NAME]);
  assert.deepEqual([structure(db), content(db)], [shape, { ...same, homework }]);
  db.prepare('DELETE FROM users WHERE id = ?').run(nina);
  const left = (table, where = '1') => db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${where}`).pluck().get();
  assert.deepEqual([left('assignment_people'), left('assignments', `id = ${id}`), left('chess_games'), left('chess_games', 'rival_id IS NOT NULL'), left('chess_learned')], [0, 1, 1, 0, 0]);
  healthy(db);
  db.close();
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
