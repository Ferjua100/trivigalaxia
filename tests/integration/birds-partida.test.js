// La partida de Multiplica Birds en la cuenta (docs/BIRDS.md §4): guardar, traer, dos ordenadores, topes, y que se va y se descarga con la cuenta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import Database from 'better-sqlite3';
import { PARTIDA } from '../../shared/birds/contrato.js';
import { loadMigrations, runMigrations } from '../../server/db/migrate.js';
import { startTestServer } from '../helpers.js';
import { W1, W2, juega, manda, partida } from '../birds-kit.js';

const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const trae = async (client) => (await client.get('/api/birds/save')).body;

test('cada cuenta, la suya: se guarda, vuelve igual y sin sesión no hay nada', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), leo = await srv.registerUser();
  assert.deepEqual(await trae(ana.client), { rev: 0, save: null });
  const mia = partida('Ana', 120, { stats: { answers: [{ a: 7, b: 8, correct: true, ms: 1900, t: 1, mode: 'campaign', table: 8 }], byFact: { '7x8': { c: 1, w: 0, ms: 1900 } }, sessions: [] }, loQueSea: { 'á': 'ñ' } });
  assert.deepEqual((await manda(ana.client, mia)).body, { rev: 1 });
  assert.deepEqual(await trae(ana.client), { rev: 1, save: mia });
  assert.deepEqual(await trae(leo.client), { rev: 0, save: null });
  assert.equal((await srv.client().get('/api/birds/save')).status, 401);
  assert.equal((await manda(srv.client(), mia)).status, 401);
  assert.equal((await manda(ana.client, partida('Ana', 130), { rev: 1, seq: 2, crudo: Buffer.from(JSON.stringify(partida('Ana', 130))) })).body.rev, 2, 'sin comprimir también');
  // en otra pestaña del mismo ordenador ha entrado Leo: lo que mande el juego de Ana lleva la sesión de él
  const cruzada = await leo.client.put(`/api/birds/save?user=${ana.id}&rev=0&writer=${W1}&seq=3`, gzipSync(JSON.stringify(mia)), { headers: { 'content-type': 'application/octet-stream' } });
  assert.equal(cruzada.status, 401); assert.equal((await leo.client.get(`/api/birds/save?user=${ana.id}`)).status, 401); assert.deepEqual(await trae(leo.client), { rev: 0, save: null }, 'no le cae la partida de otra');
  assert.equal((await ana.client.get(`/api/birds/save?user=${ana.id}`)).body.rev, 2);
});

test('dos ordenadores: no se pisa una partida más nueva, y un envío repetido o que llega tarde no cuenta', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser();
  await manda(client, partida('Ana', 1)); await manda(client, partida('Ana', 2), { rev: 1, seq: 2 });
  assert.equal((await manda(client, partida('Ana', 3), { rev: 1, seq: 3 })).body.rev, 3, 'el mismo que escribió lo último, aunque no le llegara la respuesta');
  assert.equal((await manda(client, partida('Ana', 2), { rev: 1, seq: 2 })).body.rev, 3); assert.equal((await trae(client)).save.achievements.counters.correct, 3, 'el que llega tarde no lo deshace');
  // en otro ordenador se abre la partida (rev 3) y se juega
  assert.equal((await manda(client, partida('Ana', 50), { rev: 3, writer: W2 })).body.rev, 4);
  const tarde = await manda(client, partida('Ana', 4), { rev: 3, writer: W1, seq: 4 });
  assert.equal(tarde.status, 409); assert.deepEqual(tarde.body.error.details, { reason: 'newer', rev: 4 });
  assert.equal((await trae(client)).save.achievements.counters.correct, 50);
  // una pestaña con el juego de una versión anterior no degrada la guardada
  srv.db.prepare('UPDATE birds_saves SET version = version + 1').run();
  assert.equal((await manda(client, partida('Ana', 51), { rev: 4, writer: W2, seq: 2 })).status, 409);
});

test('tope de tamaño, forma validada y sin prisas', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser(), mala = async (save, o) => (await manda(client, save, o)).status;
  assert.equal(await mala({ hola: 1 }), 400); assert.equal(await mala(null, { crudo: Buffer.from('esto no es') }), 400); assert.equal(await mala(null, { crudo: Buffer.from([0x1f, 0x8b, 1, 2, 3]) }), 400);
  assert.equal(await mala({ ...partida(), version: PARTIDA.version + 1 }), 400);
  assert.equal(await mala(null, { crudo: Buffer.alloc(PARTIDA.maxZip + 1, 120) }), 413, 'demasiado grande como viaja');
  assert.equal(await mala(null, { crudo: gzipSync(Buffer.alloc(40_000_000, 32)) }), 413, 'una bomba: pequeña por fuera y enorme por dentro');
  assert.equal(await mala(partida(), { writer: 'yo' }), 400); assert.equal(await mala(partida(), { seq: 0 }), 400); assert.equal(await mala(partida(), { rev: -1 }), 400);
  assert.equal(await mala(null, { tipo: 'application/json', crudo: JSON.stringify(partida()) }), 400);
  assert.deepEqual(await trae(client), { rev: 0, save: null }, 'nada de eso se ha guardado');
  // la más grande que puede hacer el juego: sus 5.000 respuestas y todo conseguido
  const answers = Array.from({ length: 5000 }, (_, i) => ({ a: 2 + (i % 11), b: 1 + (i % 12), correct: i % 9 > 0, ms: 900 + ((i * 7919) % 9000), t: 1.8e12 + i * 41_113, mode: 'campaign', table: 12 }));
  const grande = partida('Ana', 9, { stats: { answers, byFact: {}, sessions: [] }, progress: { levels: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`${i}-1`, { stars: 3, best: 99_999, done: true }])) } });
  assert.equal(await mala(grande), 200); assert.deepEqual((await trae(client)).save, grande);
});

test('va en la descarga de la cuenta, sin lo de dentro, y se borra con ella', async (t) => {
  const srv = await abre(t), { client, user } = await srv.registerUser();
  await manda(client, partida('Ana', 77));
  const { tables } = srv.services.accountData.exportUser(user.id);
  assert.equal(tables.birds_saves.length, 1); assert.equal(tables.birds_saves[0].save.achievements.counters.correct, 77);
  assert.equal('writer' in tables.birds_saves[0] || 'seq' in tables.birds_saves[0], false);
  srv.services.accountData.deleteUser(user.id);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM birds_saves').pluck().get(), 0);
});

test('no da nada de la web, y la economía no se guarda: ni dinero, ni nivel, ni lo que se tiene, ni lo ya cobrado', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser(), foto = async () => { const { user, notices } = (await client.get('/api/me')).body; return { coins: user.coins, gems: user.gems, xp: user.xp, chests: notices.chests }; };
  const antes = await foto();
  const limpia = partida('Ana', 7, { cosmetics: { equipped: { red: { hat: 'hat_party' } } }, birds: { unlocked: ['red', 'yellow'] }, album: { kills: { slime: 3 } }, endgame: { tower: { bestFloor: 12 } }, skins: {} });
  const trampa = { ...limpia, player: { coins: 99_999, gems: 999, level: 80 }, chests: { pending: 50 }, shop: { a: 1 }, missions: { a: 1 }, inventory: { hint: 99 }, achievements: { ...limpia.achievements, unlocked: { a: 1 } },
    cosmetics: { ...limpia.cosmetics, owned: ['hat_crown'] }, skins: { owned: ['x'] }, album: { ...limpia.album, claimed: { a: 1 } }, endgame: { tower: { bestFloor: 12, rewards: { 10: 1 } } } };
  assert.equal((await manda(client, trampa)).status, 200);
  assert.deepEqual((await trae(client)).save, limpia, 'se quitan sin queja: lo que se juega se guarda igual');
  assert.deepEqual(await foto(), antes); const { cuenta } = (await client.get('/api/birds/cuenta')).body;
  assert.deepEqual([cuenta.adornos, cuenta.estrellas, cuenta.ayudas], [[], {}, { pista: 0, pajaro: 0, escudo: 0 }]);
});

test('migraciones 690 y 691: solo tablas nuevas, repetirlas no las vacía, y a la versión anterior no le estorban', async () => {
  const NAMES = ['690_birds', '691_birds_cuenta'], silent = { info() {}, warn() {}, error() {} }, db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  const all = await loadMigrations(), before = all.filter(({ name }) => !NAMES.includes(name)), tablas = () => db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name").all();
  assert.equal(all.filter(({ name }) => /^69[01]/.test(name)).length, 2);
  await runMigrations(db, { migrations: before, log: silent }); const old = tablas();
  assert.deepEqual(await runMigrations(db, { migrations: all, log: silent }), NAMES);
  assert.deepEqual(tablas().filter(({ name }) => !name.startsWith('birds_')), old);
  const id = Number(db.prepare(`INSERT INTO users (username, username_norm, password_hash, recovery_hash, grade, equipped_avatar, equipped_frame, equipped_theme, equipped_title, created_at, updated_at, last_seen_at)
    VALUES ('Ana', 'ana', 'x', 'x', 3, 'lumi', 'basico', 'galaxia', 'novato', 1, 1, 1)`).run().lastInsertRowid);
  db.prepare("INSERT INTO birds_saves VALUES (?, 1, 'x', 1, 4, '{}', 1)").run(id);
  db.prepare("INSERT INTO birds_levels VALUES (?, '1-1', 1, 3, 0)").run(id);
  for (const { name, sql } of all) if (NAMES.includes(name)) db.exec(sql);
  assert.deepEqual(await runMigrations(db, { migrations: before, log: silent }), []);
  assert.equal(db.prepare('SELECT COUNT(*) FROM birds_saves').pluck().get() + db.prepare('SELECT COUNT(*) FROM birds_levels').pluck().get(), 2);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  assert.equal(db.prepare('SELECT COUNT(*) FROM birds_saves').pluck().get(), 0);
});

const { TG_PUBLICADA } = process.env;
test('nueva → publicada → nueva con los mismos datos: la publicada funciona, borra con la cuenta y al volver cada partida está donde estaba', { skip: !TG_PUBLICADA && 'sin TG_PUBLICADA' }, async (t) => {
  const older = await import(new URL('tests/helpers.js', `file://${TG_PUBLICADA}/`)), dir = mkdtempSync(join(tmpdir(), 'tg-birds-')), config = { DATA_DIR: dir };
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let srv = await startTestServer({ config });
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  const jugado = await juega(srv, ana.client, '1-1'); await leo.client.post('/api/birds/entrar');
  await manda(ana.client, partida('Ana', 321)); await manda(leo.client, partida('Leo', 5));
  srv.services.control.update(null, { modes: { birds: false } }); await srv.close();

  srv = await older.startTestServer({ config });
  try {
    const client = await srv.login(ana.user.username), me = await client.get('/api/me');
    assert.equal(me.status, 200);
    if (!('birds' in me.body.notices)) assert.equal((await manda(client, partida('Ana', 400), { rev: 1, seq: 2 })).status, 404, 'quien tenga el juego abierto: 404, y se queda esperando');
    assert.equal(srv.services.control.update(null, { modes: { wheel: false } }).modes?.wheel ?? false, false);
    srv.services.accountData.exportUser(ana.id); srv.services.accountData.deleteUser(leo.id);
  } finally { await srv.close(); }

  srv = await startTestServer({ config });
  try {
    assert.equal((await trae(await srv.login(ana.user.username))).save.achievements.counters.correct, 321);
    for (const tabla of ['birds_saves', 'birds_players', 'birds_levels', 'birds_chests']) assert.deepEqual([...new Set(srv.db.prepare(`SELECT user_id FROM ${tabla}`).pluck().all())], [ana.id], tabla);
    const { estrellas, cofres, candados, hoy } = jugado.cuenta, { cuenta } = (await (await srv.login(ana.user.username)).get('/api/birds/cuenta')).body;
    assert.deepEqual([cuenta.estrellas, cuenta.cofres, cuenta.candados, cuenta.hoy], [estrellas, cofres, candados, hoy]);
  } finally { await srv.close(); }
});
