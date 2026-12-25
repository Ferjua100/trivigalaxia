// tools/restore-db.mjs y las piezas comunes de las copias (server/lib/dbCopy.js). docs/AULA.md §1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { ROOT_DIR } from '../../server/config.js';
import { DB_FILENAME, RESTORE_FILENAME, openDatabase } from '../../server/db/index.js';
import { RESERVE_BYTES, assertUsable, makeCleanCopy } from '../../server/lib/dbCopy.js';
import { backupDatabase } from '../../tools/backup-db.mjs';
import { restoreDatabase } from '../../tools/restore-db.mjs';

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const SESSION = 'c0de'.repeat(16);

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-restaurar-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
/** Carpeta de datos con una cuenta, una sesión abierta y una marca para reconocerla. Devuelve la carpeta. */
async function world(t, mark, { keepOpen = false } = {}) {
  const dataDir = tempDir(t);
  const db = await openDatabase({ DATA_DIR: dataDir }, silent);
  db.prepare(`INSERT INTO users (id, username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES (1, 'Nube', 'nube', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run();
  db.prepare('INSERT INTO sessions VALUES (?, 1, 1, 1, 9999999999999)').run(SESSION);
  db.prepare("INSERT INTO app_kv VALUES ('marca', ?, 0)").run(mark);
  if (!keepOpen) db.close();
  else t.after(() => db.open && db.close());
  return keepOpen ? { dataDir, db } : dataDir;
}
function look(file) {
  const db = new Database(file, { readonly: true });
  try {
    return { mark: db.prepare("SELECT value FROM app_kv WHERE key = 'marca'").pluck().get(), sessions: db.prepare('SELECT COUNT(*) FROM sessions').pluck().get() };
  } finally {
    db.close();
  }
}

test('restaurar con el juego parado: pone la copia, guarda lo que había y quita las sesiones', async (t) => {
  const { file } = await backupDatabase({ dataDir: await world(t, 'copia') });
  const dataDir = await world(t, 'actual');
  const original = readFileSync(file);
  const { users, aside, pending } = await restoreDatabase({ dataDir, file });
  assert.equal(users, 1);
  assert.equal(pending, false);
  assert.deepEqual(look(join(dataDir, DB_FILENAME)), { mark: 'copia', sessions: 0 });
  assert.equal(readFileSync(join(dataDir, DB_FILENAME)).includes(SESSION), false);
  assert.deepEqual(look(aside), { mark: 'actual', sessions: 1 });
  assert.ok(readFileSync(file).equals(original), 'el archivo de la copia no se toca');
  assert.deepEqual(readdirSync(dataDir).sort(), [aside.split('/').at(-1), DB_FILENAME].sort());

  // Arrepentirse: la base apartada también se puede restaurar, y nada pisa a nada.
  const second = await restoreDatabase({ dataDir, file: aside });
  assert.notEqual(second.aside, aside);
  assert.equal(look(join(dataDir, DB_FILENAME)).mark, 'actual');
  assert.equal(look(second.aside).mark, 'copia');
});

test('con el juego encendido no toca nada; con --al-reiniciar la deja preparada para el próximo arranque', async (t) => {
  const { file } = await backupDatabase({ dataDir: await world(t, 'copia') });
  const { dataDir, db } = await world(t, 'actual', { keepOpen: true });
  await assert.rejects(restoreDatabase({ dataDir, file }), /está encendido.*--al-reiniciar/s);
  assert.equal(existsSync(join(dataDir, RESTORE_FILENAME)), false);

  assert.deepEqual(await restoreDatabase({ dataDir, file, later: true }), { users: 1, aside: null, pending: true });
  db.prepare("UPDATE app_kv SET value = 'sigue' WHERE key = 'marca'").run();     // el juego sigue funcionando
  db.prepare("INSERT INTO board_saved_rooms (version, saved_at, state) VALUES (1, 1, '{\"name\":\"Nora\"}')").run(); // y se apagó con una sala del tablero a medias
  await assert.rejects(restoreDatabase({ dataDir, file, later: true }), /ya hay una copia preparada/);
  db.close();

  (await openDatabase({ DATA_DIR: dataDir }, silent)).close();
  assert.deepEqual(look(join(dataDir, DB_FILENAME)), { mark: 'copia', sessions: 0 });
  const aside = readdirSync(dataDir).find((name) => name.startsWith('trivigalaxia-antes-de-restaurar-'));
  assert.equal(look(join(dataDir, aside)).mark, 'sigue');
  const kept = new Database(join(dataDir, aside), { readonly: true });
  assert.equal(kept.prepare('SELECT COUNT(*) FROM board_saved_rooms').pluck().get(), 0, 'la base apartada no se queda con nombres de salas a medias');
  kept.close();
});

test('acepta .gz por su contenido y rechaza lo que no vale sin cambiar nada', async (t) => {
  const { file } = await backupDatabase({ dataDir: await world(t, 'copia') });
  const dir = tempDir(t);
  const bytes = readFileSync(file);
  const zipped = gzipSync(bytes);
  const save = (name, data) => { writeFileSync(join(dir, name), data); return join(dir, name); };

  const dataDir = await world(t, 'actual');
  const before = readdirSync(dataDir);
  const newer = join(dir, 'nueva.db');
  writeFileSync(newer, bytes);
  const db = new Database(newer);
  db.prepare("INSERT INTO schema_migrations VALUES ('999_del_futuro', 1)").run();
  db.close();
  // Bases de otros programas: sin tabla de versiones, y con una que se llama igual (con otras columnas o con las mismas).
  for (const [name, versions] of [['ajena.db', ''], ['ajena-2.db', "CREATE TABLE schema_migrations (version); INSERT INTO schema_migrations VALUES ('1');"], ['ajena-3.db', "CREATE TABLE schema_migrations (name); INSERT INTO schema_migrations VALUES ('0001_init');"]]) {
    const alien = new Database(join(dir, name));
    alien.exec(`CREATE TABLE users (x); ${versions}`);
    alien.close();
  }
  for (const [bad, message] of [
    [save('cortada.db', bytes.subarray(0, bytes.length >> 1)), /incompleto o estropeado/],
    [save('casi-entera.db', bytes.subarray(0, bytes.length - 10)), /incompleto o estropeado/],
    [save('cortada.db.gz', zipped.subarray(0, zipped.length >> 1)), /incompleto o estropeado/],
    [save('foto.db', 'esto no es una copia'), /no es una copia de TriviGalaxia/],
    [save('vacia.db', ''), /no es una copia de TriviGalaxia/],
    [join(dir, 'ajena.db'), /no es una base de datos de TriviGalaxia/],
    [join(dir, 'ajena-2.db'), /no es una base de datos de TriviGalaxia/],
    [join(dir, 'ajena-3.db'), /no es una base de datos de TriviGalaxia/],
    [newer, /más nueva/],
    [join(dir, 'no-existe.db'), /no existe el archivo/],
    [join(dataDir, DB_FILENAME), /ya usa el juego/],
  ]) await assert.rejects(restoreDatabase({ dataDir, file: bad }), message, bad);
  await assert.rejects(restoreDatabase({ dataDir, file, freeSpace: () => 1000 }), /no hay sitio en el disco/);
  assert.deepEqual(readdirSync(dataDir), before);
  assert.equal(look(join(dataDir, DB_FILENAME)).mark, 'actual');

  await restoreDatabase({ dataDir, file: save('sin-extension', zipped) });
  assert.equal(look(join(dataDir, DB_FILENAME)).mark, 'copia');
});

test('al arrancar, un restaurar.db de una versión más nueva, o al que le falta el final, se aparta y se sigue con los datos de siempre', async (t) => {
  const dataDir = await world(t, 'actual');
  const { file } = await backupDatabase({ dataDir: await world(t, 'copia') });
  writeFileSync(join(dataDir, RESTORE_FILENAME), readFileSync(file));
  const db = new Database(join(dataDir, RESTORE_FILENAME));
  db.prepare("INSERT INTO schema_migrations VALUES ('999_del_futuro', 1)").run();
  db.close();
  const errors = [];
  const log = { ...silent, error: (msg) => errors.push(msg) };
  (await openDatabase({ DATA_DIR: dataDir }, log)).close();
  assert.match(errors.join('\n'), /más nueva/);
  writeFileSync(join(dataDir, RESTORE_FILENAME), readFileSync(file).subarray(0, -10));   // y a otro que llegó sin el final, igual
  (await openDatabase({ DATA_DIR: dataDir }, log)).close();
  assert.match(errors[1], /le falta el final/);
  assert.equal(look(join(dataDir, DB_FILENAME)).mark, 'actual');
  assert.ok(existsSync(join(dataDir, `${RESTORE_FILENAME}.no-valida`)));
});

test('restore-db por la terminal: dice lo que ha hecho, y sale con 1 si no ha podido', async (t) => {
  const { file } = await backupDatabase({ dataDir: await world(t, 'copia') });
  const dataDir = await world(t, 'actual');
  const run = (...args) => spawnSync(process.execPath, [join(ROOT_DIR, 'tools', 'restore-db.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, DATA_DIR: dataDir } });
  assert.equal(run().status, 1);
  const typo = run(file, '--reiniciar');
  assert.equal(typo.status, 1);
  assert.match(typo.stderr, /opción mal escrita[^]*Uso: node tools\/restore-db\.mjs/);
  const bad = run(join(dataDir, 'nada.db'));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /✗ No se ha podido restaurar: no existe el archivo/);
  const later = run(file, '--al-reiniciar');
  assert.equal(later.status, 0, later.stderr);
  assert.match(later.stdout, /REINICIA el juego/);
  rmSync(join(dataDir, RESTORE_FILENAME));
  const good = run(file);
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /1 cuenta\b/);
});

test('la copia para llevarse también sale tras volver a una versión anterior; restaurar aquí una más nueva, no', async (t) => {
  const source = join(await world(t, 'actual'), DB_FILENAME), dir = tempDir(t), target = join(dir, 'copia.db');
  const db = new Database(source);
  db.prepare("INSERT INTO schema_migrations (name, applied_at) VALUES ('990_del_futuro', 1)").run();
  db.close();
  assert.equal(makeCleanCopy({ source, target, dir }).users, 1);
  const copy = new Database(target, { readonly: true });
  t.after(() => copy.close());
  assert.throws(() => assertUsable(copy), (err) => err.reason === 'newer');
});

test('la copia para llevarse: si no cabe, no se copia nada', async (t) => {
  const source = join(await world(t, 'actual'), DB_FILENAME);
  const dir = tempDir(t);
  const target = join(dir, 'copia.db');
  const size = statSync(source).size;
  assert.throws(() => makeCleanCopy({ source, target, dir, freeSpace: () => size + RESERVE_BYTES - 1 }), (err) => err.reason === 'no_space' && err.needed === size);
  assert.deepEqual(readdirSync(dir), []);
  assert.deepEqual(makeCleanCopy({ source, target, dir, freeSpace: () => size + RESERVE_BYTES }).users, 1);
  assert.deepEqual(readdirSync(dir), ['copia.db'], 'un solo archivo');
});
