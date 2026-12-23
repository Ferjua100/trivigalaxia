// Auditoría «Despliegue, datos y rendimiento»: regresiones de las herramientas y de la base de datos.
//   DEP-1 restaurar una copia como root dejaba el servidor sin arrancar · DEP-2 copias de seguridad
//   que no terminaban (y copias a medias con nombre de copia buena) · DEP-3 límites ajustables por
//   entorno · DEP-7 claves foráneas sin índice (borrar una cuenta recorría tablas enteras)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, chownSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { DB_FILENAME, RESTORE_FILENAME, openDatabase } from '../../server/db/index.js';
import { DEFAULT_RATE_LIMIT_RULES, ROOT_DIR, loadConfig } from '../../server/config.js';
import { backupDatabase, pruneBackups } from '../../tools/backup-db.mjs';

const silent = { info() {}, warn() {}, error() {}, debug() {} };
const ENTRYPOINT = join(ROOT_DIR, 'tools', 'docker-entrypoint.sh');

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-audit-dep-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Espera una promesa como mucho `ms`; si no llega, falla con `label`. */
function within(promise, ms, label) {
  let timer;
  const timeout = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error(label)), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// ───────────── DEP-1 ─────────────

/** Usuario sin privilegios para simular el «node» de la imagen Docker (solo si los tests corren como root). */
function unprivilegedUser() {
  if (typeof process.getuid !== 'function' || process.getuid() !== 0) return null;
  const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
  if (run('sh', ['-c', 'command -v setpriv && command -v find']).status !== 0) return null;
  const uid = run('id', ['-u', 'nobody']);
  const gid = run('id', ['-g', 'nobody']);
  if (uid.status !== 0 || gid.status !== 0) return null;
  return { name: 'nobody', uid: Number(uid.stdout), gid: Number(gid.stdout) };
}

/**
 * Carpeta de datos «del usuario de la app» con un trivigalaxia.db de root (0644): lo que queda al
 * restaurar una copia desde una consola de root. Devuelve null si ese usuario no llega a la carpeta.
 */
function restoredAsRoot(t, user) {
  const root = tempDir(t);
  chmodSync(root, 0o755);
  const dataDir = join(root, 'data');
  mkdirSync(dataDir);
  chownSync(dataDir, user.uid, user.gid);
  const db = new Database(join(dataDir, DB_FILENAME));
  db.exec('CREATE TABLE t (x)');
  db.close();
  chmodSync(join(dataDir, DB_FILENAME), 0o644);
  const reachable = spawnSync('setpriv', [`--reuid=${user.uid}`, `--regid=${user.gid}`, '--clear-groups', 'test', '-x', dataDir]).status === 0;
  return reachable ? dataDir : null;
}

test('DEP-1: el script de entrada devuelve al usuario de la app los archivos de dentro de la carpeta de datos', (t) => {
  const user = unprivilegedUser();
  if (!user) return t.skip('hace falta ejecutar los tests como root, con setpriv y el usuario nobody');
  const dataDir = restoredAsRoot(t, user);
  if (!dataDir) return t.skip('el usuario sin privilegios no llega a la carpeta temporal');
  const file = join(dataDir, DB_FILENAME);
  // La carpeta ya es del usuario de la app: antes el script no tocaba nada y el archivo seguía siendo de root.
  const res = spawnSync('sh', [ENTRYPOINT, 'sh', '-c', 'stat -c %U "$0"; test -w "$0" && echo escribible', file], {
    encoding: 'utf8', env: { ...process.env, DATA_DIR: dataDir, APP_USER: user.name },
  });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(res.stdout.trim().split('\n'), [user.name, 'escribible']);
});

test('DEP-1: si la base no se puede escribir, el arranque lo explica en vez de «attempt to write a readonly database»', (t) => {
  const user = unprivilegedUser();
  if (!user) return t.skip('hace falta ejecutar los tests como root, con setpriv y el usuario nobody');
  const dataDir = restoredAsRoot(t, user);
  if (!dataDir) return t.skip('el usuario sin privilegios no llega a la carpeta temporal');
  const script = `import { openDatabase } from ${JSON.stringify(join(ROOT_DIR, 'server', 'db', 'index.js'))};
    try { await openDatabase({ DATA_DIR: process.argv[1] }, { info() {}, warn() {} }); console.log('abierta'); }
    catch (err) { console.log(err.message); }`;
  const res = spawnSync('setpriv', [`--reuid=${user.uid}`, `--regid=${user.gid}`, '--clear-groups', process.execPath, '--input-type=module', '-e', script, dataDir], { encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /no se puede escribir en .*trivigalaxia\.db.*\(chown\)/);
});

/** Abre (con migraciones) la base de `dataDir`, ejecuta fn(db) y la cierra. */
async function withDatabase(dataDir, fn, log = silent) {
  const db = await openDatabase({ DATA_DIR: dataDir }, log);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const setMark = (db, value) => db.prepare("INSERT OR REPLACE INTO app_kv (key, value, updated_at) VALUES ('marca', ?, 0)").run(JSON.stringify(value));
const getMark = (db) => JSON.parse(db.prepare("SELECT value FROM app_kv WHERE key = 'marca'").get()?.value ?? 'null');

test('DEP-1: una copia dejada como restaurar.db se restaura al arrancar, sin copiar nada con el juego apagado', async (t) => {
  const dataDir = tempDir(t);
  const otherDir = tempDir(t);
  await withDatabase(otherDir, (db) => setMark(db, 'copia'));
  const backup = await backupDatabase({ dataDir: otherDir, keep: 0 });

  // El juego está en marcha con sus datos (y una escritura que aún vive en el -wal).
  const running = await openDatabase({ DATA_DIR: dataDir }, silent);
  setMark(running, 'actual');
  // Desde la consola de la plataforma: copiar la copia como restaurar.db... y la plataforma reinicia.
  copyFileSync(backup.file, join(dataDir, RESTORE_FILENAME));
  const crashedCopy = join(tempDir(t), 'estado-al-caer');
  mkdirSync(crashedCopy);
  for (const name of readdirSync(dataDir)) copyFileSync(join(dataDir, name), join(crashedCopy, name)); // como si se cortase sin cerrar
  running.close();

  for (const dir of [dataDir, crashedCopy]) {
    const warnings = [];
    assert.equal(await withDatabase(dir, getMark, { ...silent, warn: (msg) => warnings.push(msg) }), 'copia', dir);
    assert.match(warnings.join('\n'), /restaurada/);
    const files = readdirSync(dir);
    assert.ok(!files.includes(RESTORE_FILENAME), 'restaurar.db ya no está');
    const aside = files.find((name) => /^trivigalaxia-antes-de-restaurar-\d{8}-\d{6}\.db$/.test(name));
    assert.ok(aside, `la base anterior queda apartada: ${files.join(', ')}`);
    const old = new Database(join(dir, aside));
    assert.equal(getMark(old), 'actual', 'con lo que tenía en su -wal');
    old.close();
  }
});

test('DEP-1: un restaurar.db roto no deja el servidor sin arrancar: se aparta y se sigue con la base de siempre', async (t) => {
  const dataDir = tempDir(t);
  await withDatabase(dataDir, (db) => setMark(db, 'actual'));
  writeFileSync(join(dataDir, RESTORE_FILENAME), 'esto no es una base de datos'.repeat(200));
  const errors = [];
  assert.equal(await withDatabase(dataDir, getMark, { ...silent, error: (msg) => errors.push(msg) }), 'actual');
  assert.match(errors.join('\n'), /no es una copia válida/);
  assert.ok(existsSync(join(dataDir, `${RESTORE_FILENAME}.no-valida`)));
  assert.equal(existsSync(join(dataDir, RESTORE_FILENAME)), false);
});

// ───────────── DEP-2 ─────────────

/** Base de datos real (esquema completo) de unas 3000 páginas. */
async function seededDatabase(t) {
  const dataDir = tempDir(t);
  const db = await openDatabase({ DATA_DIR: dataDir }, silent);
  const insert = db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, 0)');
  db.transaction(() => { for (let i = 0; i < 3000; i++) insert.run(`relleno-${i}`, JSON.stringify('x'.repeat(4000))); })();
  db.close();
  return dataDir;
}

test('DEP-2: la copia de seguridad termina aunque el servidor escriba sin parar mientras se hace', async (t) => {
  const dataDir = await seededDatabase(t);
  // Otra conexión (como el servidor) escribe en cada vuelta del bucle de eventos. Copiando a trozos,
  // SQLite volvía a empezar la copia tras cada escritura y no terminaba nunca.
  const writer = new Database(join(dataDir, DB_FILENAME));
  writer.pragma('journal_mode = WAL');
  const write = writer.prepare("INSERT INTO app_kv (key, value, updated_at) VALUES (?, '1', 0)");
  let running = true;
  let writes = 0;
  const loop = () => { if (!running) return; write.run(`w-${writes++}`); setImmediate(loop); };
  setImmediate(loop);
  t.after(() => { running = false; writer.close(); });

  const outDir = join(dataDir, 'copias');
  const result = await within(backupDatabase({ dataDir, outDir, keep: 0 }), 15_000, 'la copia no ha terminado en 15 s con escrituras continuas');
  running = false;
  assert.ok(writes > 0, 'el escritor ha llegado a escribir');
  assert.equal(result.users, 0);
  assert.deepEqual(readdirSync(outDir), [result.file.slice(outDir.length + 1)], 'solo queda la copia comprobada');
  const copy = new Database(result.file, { readonly: true });
  t.after(() => copy.close());
  assert.equal(copy.pragma('integrity_check', { simple: true }), 'ok');
  assert.ok(copy.prepare("SELECT COUNT(*) AS n FROM app_kv WHERE key LIKE 'relleno-%'").get().n === 3000);
});

test('DEP-2: una copia que no pasa la comprobación no deja ningún archivo con nombre de copia', async (t) => {
  const dataDir = tempDir(t);
  // Sin tabla users, verify() falla DESPUÉS de copiar (igual que si la copia saliera dañada).
  const db = new Database(join(dataDir, DB_FILENAME));
  db.exec('CREATE TABLE otra (x)');
  db.close();
  const outDir = join(dataDir, 'copias');
  await assert.rejects(backupDatabase({ dataDir, outDir, keep: 0 }), /users/);
  assert.deepEqual(readdirSync(outDir), [], 'ni la copia a medias ni sus -journal/-wal/-shm');
});

test('copia de seguridad: si no cabe en el disco lo dice claro y no deja nada a medias', async (t) => {
  const dataDir = await seededDatabase(t);
  const outDir = join(dataDir, 'copias');
  const size = statSync(join(dataDir, DB_FILENAME)).size;
  const RESERVE = 20 * 1024 * 1024;
  const old = 'trivigalaxia-20261218-030000.db';
  mkdirSync(outDir);
  writeFileSync(join(outDir, old), '');
  let asked;
  await assert.rejects(backupDatabase({ dataDir, outDir, freeSpace: (dir) => { asked = dir; return size + RESERVE - 1; } }), (err) => {
    assert.match(err.message, /no hay sitio en el disco: la copia ocupa [\d,]+ MB y quedan [\d,]+ MB libres/);
    assert.match(err.message, /No se ha copiado nada/);
    assert.match(err.message, /--out/);
    return true;
  });
  assert.equal(asked, outDir, 'mira el disco donde va la copia');
  assert.deepEqual(readdirSync(outDir), [old], 'ni copia nueva ni a medias, y las de antes siguen');
  const { file } = await backupDatabase({ dataDir, outDir, freeSpace: () => size + RESERVE });
  assert.ok(existsSync(file), 'justo, pero cabe');
});

test('copia de seguridad: se quita lo que dejó otra cortada de golpe, pero no la que se está haciendo ahora', async (t) => {
  const dataDir = await seededDatabase(t);
  const outDir = join(dataDir, 'copias');
  mkdirSync(outDir);
  const stale = ['trivigalaxia-20261218-030000.db.partial', 'trivigalaxia-20261218-030000.db.partial-journal'];
  const kept = ['trivigalaxia-20261217-030000.db', 'trivigalaxia-20261219-030000.db.partial', 'otra-cosa.partial'];
  for (const name of [...stale, ...kept]) writeFileSync(join(outDir, name), 'x');
  const yesterday = new Date(Date.now() - 86_400_000);
  for (const name of [...stale, kept[0], kept[2]]) utimesSync(join(outDir, name), yesterday, yesterday);
  await assert.rejects(backupDatabase({ dataDir, outDir, freeSpace: () => 0 }), /no hay sitio/);
  assert.deepEqual(readdirSync(outDir).sort(), [...kept].sort());
});

test('DEP-2: al podar copias antiguas también se borra su -journal', (t) => {
  const dir = tempDir(t);
  const names = ['trivigalaxia-20261218-030000.db', 'trivigalaxia-20261219-030000.db', 'trivigalaxia-20261220-030000.db'];
  for (const name of names) writeFileSync(join(dir, name), '');
  writeFileSync(join(dir, `${names[0]}-journal`), '');
  writeFileSync(join(dir, 'trivigalaxia-20261221-030000.db.partial'), '');
  assert.deepEqual(pruneBackups(dir, 2), [names[0]]);
  assert.equal(existsSync(join(dir, `${names[0]}-journal`)), false);
  assert.deepEqual(readdirSync(dir).sort(), [names[1], names[2], 'trivigalaxia-20261221-030000.db.partial']);
});

// ───────────── DEP-3 ─────────────

test('DEP-3: los máximos de los límites de frecuencia se pueden ajustar con variables de entorno', () => {
  const env = { RATE_LIMIT_API_IP: '20000', RATE_LIMIT_LOGIN_IP: ' 400 ', RATE_LIMIT_REGISTER_IP: 'muchos', RATE_LIMIT_LOGIN_USER_ALL: '0' };
  const rules = loadConfig({}, env).RATE_LIMIT_RULES;
  assert.deepEqual(rules.apiIp, { windowMs: DEFAULT_RATE_LIMIT_RULES.apiIp.windowMs, max: 20000 });
  assert.equal(rules.loginIp.max, 400);
  assert.deepEqual(rules.registerIp, DEFAULT_RATE_LIMIT_RULES.registerIp, 'un valor que no es un número se ignora');
  assert.deepEqual(rules.loginUserAll, DEFAULT_RATE_LIMIT_RULES.loginUserAll, '0 se ignora');
  const fromOptions = loadConfig({ RATE_LIMIT_RULES: { apiIp: { windowMs: 1000, max: 7 } } }, env).RATE_LIMIT_RULES;
  assert.deepEqual(fromOptions.apiIp, { windowMs: 1000, max: 7 }, 'options manda sobre el entorno');
});

// ───────────── DEP-7 ─────────────

test('DEP-7: borrar una cuenta y contar solicitudes de amistad no recorren tablas enteras', async (t) => {
  const db = await openDatabase({ DATA_DIR: ':memory:' }, silent);
  t.after(() => db.close());
  const scans = (sql) => db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((row) => row.detail).filter((detail) => /^SCAN /.test(detail));
  // Con foreign_keys=ON, el DELETE también busca las filas hijas de cada clave foránea hacia users.
  assert.deepEqual(scans('DELETE FROM users WHERE id = 1'), []);
  assert.deepEqual(scans("SELECT COUNT(*) AS n FROM friends WHERE status IN ('pending', 'hidden') AND requested_by = 1"), []);
});
