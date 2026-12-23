// Contraseñas puestas por un adulto (docs/CONTROL.md §1.5): migración 470, cifrado y contraseñas propuestas.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { ACCOUNT } from '../../shared/constants.js';
import { PASSWORD_ADJECTIVES, PASSWORD_NOUNS, proposePassword } from '../../shared/passwords.js';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { containsProfanity } from '../../server/lib/profanity.js';
import { createTestContext } from '../helpers.js';

const MIGRATION = '470_adult_set_passwords';

test('migración 470: solo añade, repetirla no hace nada y la base misma borra la copia al cambiar el hash', async () => {
  const db = new Database(':memory:');
  const log = { info() {}, warn() {} };
  db.pragma('foreign_keys = ON');
  const all = (await loadMigrations()).filter((m) => m.name <= MIGRATION);
  await runMigrations(db, { migrations: all.filter((m) => m.name < MIGRATION), log });
  const user = (name) => Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame,
    equipped_theme, equipped_title, created_at, updated_at, last_seen_at) VALUES (?, ?, 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 0, 0, 0)`).run(name, name.toLowerCase()).lastInsertRowid);
  const [ana, leo] = [user('AnaAntigua'), user('LeoAntiguo')];
  const before = db.prepare('SELECT * FROM users').all();
  assert.deepEqual(await runMigrations(db, { migrations: all, log }), [MIGRATION]);
  assert.deepEqual(db.prepare('SELECT * FROM users').all(), before);
  assert.doesNotThrow(() => db.exec(all.find((m) => m.name === MIGRATION).sql), 'se puede repetir');
  assert.deepEqual(await runMigrations(db, { migrations: all, log }), []);

  const left = () => db.prepare('SELECT user_id AS id FROM adult_set_passwords ORDER BY user_id').all().map((row) => row.id);
  const put = (id) => db.prepare("INSERT INTO adult_set_passwords (user_id, sealed, key_id, created_at) VALUES (?, x'00', 'k', 0)").run(id);
  put(ana); put(leo);
  db.prepare("UPDATE users SET recovery_hash = 'y', grade = 4, is_teacher = 0 WHERE id = ?").run(ana);
  assert.deepEqual(left(), [ana, leo], 'lo demás no la toca');
  db.prepare("UPDATE users SET password_hash = 'y' WHERE id = ?").run(ana);
  assert.deepEqual(left(), [leo]);
  db.prepare('UPDATE users SET is_teacher = 1 WHERE id = ?').run(leo);
  assert.deepEqual(left(), []);
  put(ana);
  db.prepare('DELETE FROM users WHERE id = ?').run(ana);
  assert.deepEqual(left(), []);
  db.close();
});

test('cifrado: cada copia es distinta, solo se abre en su cuenta y un dato tocado no se enseña', async (t) => {
  const { ctx, db, createUser, close } = await createTestContext();
  t.after(close);
  const { visiblePasswords } = ctx.auth;
  const [ana, leo] = [createUser(), createUser()];
  const text = 'Ñandú con espacios 🚀';
  for (const user of [ana, leo]) assert.equal(visiblePasswords.save(user.id, text), true);
  assert.equal(visiblePasswords.read(ana.id), text);
  assert.equal(visiblePasswords.read(99999), null);
  const sealed = (id) => db.prepare('SELECT sealed FROM adult_set_passwords WHERE user_id = ?').get(id).sealed;
  const put = db.prepare('UPDATE adult_set_passwords SET sealed = ? WHERE user_id = ?');
  const original = sealed(ana.id);
  assert.notDeepEqual(original, sealed(leo.id), 'la misma contraseña no se nota en la base');
  assert.equal(original.includes(Buffer.from('espacios')), false);
  put.run(original, leo.id);
  assert.equal(visiblePasswords.read(leo.id), null, 'la copia de otra cuenta no vale');
  for (const at of [0, 12, original.length - 1]) {
    const touched = Buffer.from(original);
    touched[at] ^= 1;
    put.run(touched, ana.id);
    assert.equal(visiblePasswords.read(ana.id), null);
  }
  for (const broken of [Buffer.alloc(0), original.subarray(0, 20)]) {
    put.run(broken, ana.id);
    assert.equal(visiblePasswords.read(ana.id), null);
  }
});

test('contraseñas propuestas: cumplen las reglas, no se repiten, sin cifras que se confundan ni palabras feas', () => {
  for (const list of [PASSWORD_NOUNS, PASSWORD_ADJECTIVES]) {
    assert.equal(new Set(list).size, list.length);
    for (const word of list) assert.match(word, /^[a-z]{3,10}$/);
  }
  for (const noun of PASSWORD_NOUNS) {
    for (const adjective of PASSWORD_ADJECTIVES) {
      for (const text of [`${noun}-${adjective}-47`, `${noun} ${adjective}`, noun + adjective]) assert.equal(containsProfanity(text), false, text);
    }
  }
  const taken = new Set();
  for (let i = 0; i < 2000; i++) {
    const password = proposePassword(taken);
    assert.equal(taken.has(password), false);
    assert.match(password, /^[a-z]+-[a-z]+-[2-9]{2}$/);
    assert.ok(password.length >= ACCOUNT.passwordMin && password.length <= ACCOUNT.passwordMax);
    taken.add(password);
  }
});
