// Operation Royale en la cuenta (docs/ROYALE.md §4): guardar, traer, dos ordenadores, topes, lo que pone el profe, y que se va y se descarga con la cuenta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { ORDENES, PARTIDA } from '../../shared/royale/contrato.js';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { addStudent, newClass } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { W1, W2, completa, manda, partida } from '../royale-kit.js';

const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const trae = async (client) => { const { rev, save, clase } = (await client.get('/api/royale/save')).body; return { rev, save, clase }; }, NADA = { rev: 0, save: null, clase: null };
/** De lo guardado, lo que manda el ordenador: lo demás lo pone el servidor (royale-monedas.test.js). */
const suyas = ({ wallet, cards, chests, pendingChests, shop, trophies, towerTroops, cosmetics, arenas, touchdown, stats: { highestTrophies, ...stats }, profile, ...resto }) => ({ ...resto, stats, nombre: profile.name });
const marca = (save) => save.stats.marca;

test('cada cuenta, la suya: se guarda, vuelve igual y sin sesión no hay nada', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), leo = await srv.registerUser(), mia = partida('Ana', 120, { loQueSea: { 'á': 'ñ' } });
  assert.deepEqual(await trae(ana.client), NADA);
  assert.equal((await manda(ana.client, mia)).body.rev, 1);
  const vuelve = await trae(ana.client); assert.equal(vuelve.rev, 1); assert.deepEqual(suyas(vuelve.save), suyas(mia));
  assert.deepEqual(await trae(leo.client), NADA);
  assert.equal((await srv.client().get('/api/royale/save')).status, 401); assert.equal((await manda(srv.client(), mia)).status, 401);
  // en otra pestaña del mismo ordenador ha entrado Leo: lo que mande el juego de Ana lleva la sesión de él
  const cruzada = await leo.client.put(`/api/royale/save?user=${ana.id}&rev=0&writer=${W1}&seq=3`, gzipSync(JSON.stringify(mia)), { headers: { 'content-type': 'application/octet-stream' } });
  assert.equal(cruzada.status, 401); assert.deepEqual(await trae(leo.client), NADA, 'no le cae la partida de otra');
});

test('dos ordenadores: no se pisa una partida más nueva, ni la degrada un juego de antes', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser();
  await manda(client, partida('Ana', 1)); assert.equal((await manda(client, partida('Ana', 50), { rev: 1, writer: W2 })).body.rev, 2);
  const tarde = await manda(client, partida('Ana', 4), { rev: 1, writer: W1, seq: 2 });
  assert.equal(tarde.status, 409); assert.deepEqual(tarde.body.error.details, { reason: 'newer', rev: 2 }); assert.equal(marca((await trae(client)).save), 50);
  srv.db.prepare('UPDATE royale_saves SET version = version + 1').run();
  assert.equal((await manda(client, partida('Ana', 51), { rev: 2, writer: W2, seq: 2 })).status, 409);
});

test('tope de tamaño y forma: la más llena entra, y lo que no es una partida, no', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser(), mala = async (save, o) => (await manda(client, save, o)).status;
  assert.equal(await mala({ hola: 1 }), 400); assert.equal(await mala(null, { crudo: Buffer.from('esto no es') }), 400); assert.equal(await mala({ ...partida(), schemaVersion: PARTIDA.version + 1 }), 400);
  assert.equal(await mala(null, { crudo: Buffer.alloc(ORDENES.maxZip + 1, 120) }), 413, 'demasiado grande como viaja');
  assert.equal(await mala(null, { crudo: gzipSync(Buffer.alloc(40_000_000, 32)) }), 413, 'una bomba: pequeña por fuera y enorme por dentro');
  assert.deepEqual(await trae(client), NADA, 'nada de eso se ha guardado');
  const llena = completa(); assert.ok(gzipSync(JSON.stringify(llena)).length < PARTIDA.maxZip / 2);
  assert.equal(await mala(llena), 200); assert.deepEqual(suyas((await trae(client)).save), suyas(JSON.parse(JSON.stringify(llena))));
});

test('guardar, por sí solo, no da nada: ni monedas, ni gemas, ni experiencia, ni cartas', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser(), foto = async () => { const { user } = (await client.get('/api/me')).body; return [user.coins, user.gems, user.xp]; };
  const antes = await foto(); await manda(client, partida('Ana', 9, { wallet: { gold: 99_999, gems: 999 }, cards: { soldado: { level: 12, shards: 9 } }, trophies: 9000 })); assert.deepEqual(await foto(), antes);
  const { save } = await trae(client); assert.deepEqual([save.wallet, save.trophies], [{ gold: 0, gems: 0 }, 0]); assert.ok(Object.values(save.cards).every((c) => c.level === 1));
});

test('la Zona del profesor: solo un profe, y llega a sus alumnos y a nadie más', async (t) => {
  const srv = await abre(t), profe = await srv.registerUser({ teacher: true }), ana = await srv.registerUser(), leo = await srv.registerUser(), ajustes = { settings: { mathDifficultyLocked: true, chestTimers: 'off' }, math: { difficulty: 'easy' } };
  await addStudent(srv, await newClass(srv, { people: 0, teacher: profe }), null, ana);
  const pone = (who, x) => who.client.put(`/api/royale/clase?user=${who.id}`, x);
  assert.equal((await pone(ana, ajustes)).status, 403); assert.equal((await pone(profe, { ...ajustes, wallet: {} })).status, 400); assert.equal((await pone(profe, ajustes)).status, 200);
  assert.deepEqual((await trae(ana.client)).clase, ajustes); assert.equal((await trae(leo.client)).clase, null); assert.deepEqual((await trae(profe.client)).clase, ajustes, 'y él ve en su zona lo que tiene puesto');
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(ana.id); assert.equal((await trae(ana.client)).clase, null, 'fuera de la clase, ya no');
});

test('va en la descarga de la cuenta, sin lo de dentro, y se borra con ella', async (t) => {
  const srv = await abre(t), { client, user } = await srv.registerUser(); await manda(client, partida('Ana', 77));
  const { tables } = srv.services.accountData.exportUser(user.id);
  assert.equal(marca(tables.royale_saves[0].save), 77); assert.equal(tables.royale_cuentas.length, 1); assert.equal('semilla' in tables.royale_cuentas[0], false); assert.equal('writer' in tables.royale_saves[0] || 'seq' in tables.royale_saves[0], false);
  srv.services.accountData.deleteUser(user.id); assert.equal(srv.db.prepare('SELECT (SELECT COUNT(*) FROM royale_saves) + (SELECT COUNT(*) FROM royale_cuentas)').pluck().get(), 0);
});

test('migraciones 695 a 697: solo tablas nuevas, repetirla no las vacía, y a la versión anterior no le estorban', async () => {
  const silent = { info() {}, warn() {}, error() {} }, db = new Database(':memory:'); db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), before = all.filter(({ name }) => !['695_royale', '696_royale_monedas', '697_royale_linea'].includes(name)), tablas = () => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
  await runMigrations(db, { migrations: before, log: silent }); const old = tablas();
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), ['695_royale', '696_royale_monedas', '697_royale_linea']);
  assert.deepEqual(tablas().filter(({ name }) => !name.startsWith('royale_')), old);
  const id = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Ana', 'ana', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run().lastInsertRowid);
  db.prepare("INSERT INTO royale_saves VALUES (?, 1, 'x', 1, 19, '{}', 1)").run(id);
  for (const x of ['695_royale', '696_royale_monedas', '697_royale_linea']) db.exec(all.find(({ name }) => name === x).sql); assert.deepEqual(await runMigrations(db, { migrations: before, log: silent }), []);
  assert.equal(db.prepare('SELECT COUNT(*) FROM royale_saves').pluck().get(), 1);
});
