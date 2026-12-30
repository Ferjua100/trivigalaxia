// Dibuja y adivina · LO QUE SE GUARDA (docs/DIBUJA.md §9): un dibujo avisado no sale en la descarga de nadie ni va en ninguna copia, y se va con quien lo hizo o con la clase; lo demás, con la clase.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import Database from 'better-sqlite3';
import { makeCleanCopy } from '../../server/lib/dbCopy.js';
import { startTestServer } from '../helpers.js';

let srv, dir, teacher, author, other, group;
before(async () => {
  srv = await startTestServer({ rateLimits: false }); dir = mkdtempSync(join(tmpdir(), 'dibuja-datos-'));
  [teacher, author, other] = [await srv.registerUser({ teacher: true }), await srv.registerUser(), await srv.registerUser()].map(({ user }) => user);
  group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'Clase', 'azul', 'AAAAAA', 0, 0)").run(teacher.id).lastInsertRowid);
});
after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });
const avisar = (sheet, user = author.id, by = other.id) => srv.services.draw.report({ group, user, by, game: 'partida-1', sheet, sign: 'cohete', word: 'seta', log: 'trazos' });
const rows = (db = srv.db) => db.prepare('SELECT COUNT(*) FROM draw_reports').pluck().get();

test('un dibujo se avisa una vez, y no sale en la descarga de quien lo hizo, de quien avisa ni del profe', () => {
  assert.equal(avisar('3.1'), 'new'); assert.equal(avisar('3.1', author.id, teacher.id), 'twice', 'a quien avisa después también se le dan las gracias');
  assert.equal(rows(), 1, 'dos personas avisan de lo mismo: una fila');
  for (const { id } of [author, other, teacher]) { const { tables } = srv.services.accountData.exportUser(id); assert.equal('draw_reports' in tables, false); assert.ok(!JSON.stringify(tables).includes('trazos')); }
});
test('ninguna copia lo lleva', () => {
  const target = join(dir, 'copia.db');
  srv.db.pragma('wal_checkpoint(TRUNCATE)');
  makeCleanCopy({ source: srv.db.name, target, dir });
  const copy = new Database(target, { readonly: true });
  try { assert.equal(rows(copy), 0); } finally { copy.close(); }
  assert.equal(rows(), 1, 'en el juego sigue');
});
test('quien avisa sin parar no lo llena todo: diez sin mirar por persona y clase', () => {
  for (let i = 0; i < 12; i++) avisar(`${100 + i}.1`);
  assert.equal(avisar('200.1'), 'full');
  assert.equal(rows(), 10);
  srv.db.prepare("DELETE FROM draw_reports WHERE sheet <> '3.1'").run();                      // el profe los ha mirado
  assert.equal(avisar('201.1'), 'new');
  srv.db.prepare("DELETE FROM draw_reports WHERE sheet = '201.1'").run();
});
test('«Como la última vez»: lo que repartió, sin quien ya no está en la clase', () => {
  const { draw } = srv.services, join = (user) => srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(group, user.id);
  assert.equal(draw.lastOf(group), null);
  join(author); join(other);
  draw.remember(group, { config: { length: 'short' }, tables: [[author.id, 999_999], [888_888], [other.id]] });
  assert.deepEqual(draw.lastOf(group), { config: { length: 'short' }, tables: [[author.id], [other.id]] });
  assert.equal(draw.playOf(group), 'always', 'cuándo se juega sigue igual');
});
test('las listas del profe: se guardan, se cambian y se borran; una mala no entra y dice por qué', () => {
  const { lists } = srv.services.draw, text = 'volcán, meseta, valle, río, isla, cabo, golfo, playa, llanura, lago', { list, dropped } = lists.save(teacher.id, { name: '  El   relieve ', text: `${text}, Volcán, 3 kg` });
  assert.deepEqual([list.name, list.words.length, dropped.map((x) => x.why)], ['El relieve', 10, ['twice', 'signs']]);
  assert.throws(() => lists.save(teacher.id, { name: 'Corta', text: 'río, mar' }), (err) => err.code === 'validation' && err.details.field === 'text');
  assert.throws(() => lists.save(teacher.id, { name: ' ', text }), (err) => err.details.field === 'name');
  assert.throws(() => lists.save(teacher.id, { id: 77, name: 'Otra', text }), (err) => err.code === 'not_found');
  assert.equal(lists.save(teacher.id, { id: list.id, name: 'Relieve', text: `${text}, delta` }).list.words.length, 11);
  assert.equal(lists.save(teacher.id, { name: 'Con una fea', text: `${text}, puta` }).dropped[0].why, 'rude');
  assert.deepEqual(lists.list(teacher.id).map((x) => [x.id, x.name]), [[2, 'Con una fea'], [1, 'Relieve']]);
  assert.equal(lists.wordsOf(author.id, list.id), null, 'son de quien las hizo');
  for (let i = 0; i < 28; i++) lists.save(teacher.id, { name: `Lista ${i}`, text });
  assert.throws(() => lists.save(teacher.id, { name: 'Una más', text }), (err) => err.code === 'conflict');
  lists.remove(teacher.id, 1);
  assert.equal(lists.wordsOf(teacher.id, 1), null);
  assert.equal(lists.save(teacher.id, { name: 'Una más', text }).list.id, 31, 'un número no se repite: una mesa abierta no coge otra lista');
});
test('se va con quien lo hizo; si se va quien avisó, se queda sin su nombre; y con la clase se va todo', () => {
  avisar('4.1', other.id, author.id);
  srv.services.accountData.deleteUser(author.id);
  assert.deepEqual(srv.db.prepare('SELECT user_id, by_id FROM draw_reports').all(), [{ user_id: other.id, by_id: null }]);
  srv.services.draw.noteWords(group, { words: 'class', english: 'off', list: null }, [{ w: 'raíz', type: 'naturales', ok: true }]);
  srv.services.groups.remove(teacher.id, group);
  assert.deepEqual([rows(), srv.db.prepare('SELECT COUNT(*) FROM draw_words').pluck().get()], [0, 0]);
});
