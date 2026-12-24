// Escalera estelar: lo que se arregló tras revisar la unión con la versión publicada (docs/ESCALERA.md §10.4).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LADDER, ladderCoins } from '../../shared/constants.js';
import { MISSIONS_BY_ID } from '../../server/data/missions.js';
import { createServer } from '../../server/index.js';
import { startTestServer } from '../helpers.js';
import { newTeacher } from '../clases-kit.js';
import { uploadOk } from '../imagenes-kit.js';
import { JPEG } from '../fixtures/photos.js';
import { customQuestions, newPack } from '../paquetes-kit.js';
import { fails, installFakeClock, ok } from '../solo-kit.js';
import { CURRENT, LEAVE, climb, coinsLogged, confirm, ladderSetup, lifeline, startLadder } from '../escalera-kit.js';

const DAY = 24 * 60 * 60_000;
const left = (body) => LADDER.lifelines.filter((id) => body.game.ladder.lifelines[id]);
const leave = (client) => ok(client.post('/api/games/current/abandon', LEAVE));
const count = (srv, sql, ...args) => srv.db.prepare(sql).get(...args).n;

test('los comodines gastados en una Escalera que se deja sin subir ningún peldaño siguen gastados en la siguiente', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  let game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['half', 'crowd', 'lumi'], []]);

  // ver la pregunta, llamar a Lumi, salir y empezar otra ya no enseña respuestas gratis: Lumi sigue gastada
  await lifeline(client, game.question, 'lumi');
  const out = await leave(client);
  assert.deepEqual([out.abandoned, out.summary.counted], [true, false], 'sin peldaños, salir sigue siendo cerrar sin premio y sin contar');
  game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['half', 'crowd'], ['lumi']]);
  const again = await fails(client.post('/api/games/current/lifeline', { lifeline: 'lumi', seq: game.question.seq }), 409, 'conflict');
  assert.equal(again.details.reason, 'lifeline_used');
  assert.deepEqual((await ok(client.get(CURRENT))).game.ladder.carried, ['lumi'], 'al recargar se sigue sabiendo cuáles venían gastados');

  // se acumulan: gastar otro y volver a salir deja dos gastados (y dejarla sin gastar nada no devuelve ninguno)
  await lifeline(client, game.question, 'half');
  await leave(client);
  game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['crowd'], ['half', 'lumi']]);
  await leave(client);
  game = await startLadder(client);
  assert.deepEqual(left(game), ['crowd']);

  // nada de eso ha dejado rastro de partida jugada: por eso no se devuelven
  assert.equal(count(srv, 'SELECT COUNT(*) AS n FROM game_history WHERE user_id = ?', id), 0);

  // en cuanto una Escalera cuenta (aquí, un peldaño y plantarse), la siguiente trae los tres
  const up = await climb(client, game, 1);
  assert.equal(up.game.ladder.step, 1);
  const end = await ok(client.post('/api/games/current/finish'));
  assert.deepEqual([end.summary.counted, end.summary.ladder.lifelinesUsed], [true, ['half', 'lumi']], 'el resumen dice los que no tenía');
  game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['half', 'crowd', 'lumi'], []]);
  await leave(client);
});

test('…también si caduca sola; caer en la primera (que cuenta como jugada) los devuelve, y al día siguiente vuelven todos', async (t) => {
  const { srv, clock, client } = await ladderSetup(t);
  clock.set('2026-03-10T10:00:00');
  let game = await startLadder(client);
  await lifeline(client, game.question, 'crowd');
  clock.advance(31 * 60_000);
  assert.equal(srv.services.games.sweep(), 1, 'media hora parada: se cierra sola, sin peldaños y sin premio');
  game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['half', 'lumi'], ['crowd']]);

  // caer en la primera pregunta cuenta como partida (historial, estadísticas y Repaso): la siguiente empieza con los tres
  await lifeline(client, game.question, 'half');
  const fell = await confirm(client, (await ok(client.get(CURRENT))).question, false);
  assert.deepEqual([fell.finished, fell.summary.counted, fell.summary.ladder.outcome], [true, true, 'fell']);
  game = await startLadder(client);
  assert.deepEqual(left(game), ['half', 'crowd', 'lumi']);

  // lo gastado y dejado hoy no se arrastra a mañana
  await lifeline(client, game.question, 'lumi');
  await leave(client);
  assert.deepEqual(left(await startLadder(client)), ['half', 'crowd']);
  await leave(client);
  clock.advance(DAY);
  game = await startLadder(client);
  assert.deepEqual([left(game), game.game.ladder.carried], [['half', 'crowd', 'lumi'], []]);
});

test('con comodines que venían gastados no se consigue «sin gastar ningún comodín», y los demás modos no se enteran', async (t) => {
  const { srv, client, id } = await ladderSetup(t);
  let game = await startLadder(client);
  await lifeline(client, game.question, 'half');
  await leave(client);
  // otra partida entre medias no devuelve nada ni se lleva nada
  const quick = await ok(client.post('/api/games', { mode: 'classic', packIds: ['alfa'] }));
  assert.equal(quick.game.ladder, undefined);
  await ok(client.post('/api/games/current/abandon'));
  game = await startLadder(client);
  assert.deepEqual(left(game), ['crowd', 'lumi']);
  const up = await climb(client, game, 10);
  assert.equal(up.game.ladder.step, 10);
  await ok(client.post('/api/games/current/finish'));
  assert.equal(srv.services.activity.getCounter(id, 'ach:ladder_clean'), 0, 'gastó «Mitad» para ver la primera pregunta de la que dejó');
});

test('ladderCount: si TODAS las preguntas del paquete son de una dificultad apagada cuentan igual, que es lo que hace «empezar»', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await newTeacher(srv);
  const hard = await newPack(teacher, { name: 'Todo difícil', questions: customQuestions(16, { d: 3 }) });
  const mix = await newPack(teacher, { name: 'Mezcla', questions: [...customQuestions(10), ...customQuestions(6, { d: 3, from: 11 })] });
  const counts = async () => Object.fromEntries((await ok(teacher.client.get('/api/packs'))).teacherPacks.map((pack) => [pack.name, pack.ladderCount]));
  assert.deepEqual(await counts(), { 'Todo difícil': 16, Mezcla: 16 });
  await ok(teacher.client.patch('/api/teacher/control', { difficulties: { 3: false } }));
  assert.deepEqual(await counts(), { 'Todo difícil': 16, Mezcla: 10 }, 'el que no tiene ninguna encendida se juega con lo que hay; el otro, solo con las encendidas');
  const started = await startLadder(teacher.client, { packIds: [hard.packId], difficulty: 2 });
  assert.equal(started.question.d, 3);
  await leave(teacher.client);
  const few = await fails(teacher.client.post('/api/games', { mode: 'ladder', packIds: [mix.packId], difficulty: 1 }), 409, 'conflict');
  assert.deepEqual([few.details.reason, few.details.available], ['ladder_few_questions', 10]);
});

test('«Juega al menos una partida 4 días distintos»: una Escalera cuenta desde el primer peldaño, como en «Juega N partidas»', () => {
  const day = MISSIONS_BY_ID.get('w-dias-4').events.game_end;
  const info = { day: '2026-03-10' };
  assert.ok(!day({ mode: 'ladder', total: 1, correct: 0 }, info), 'caer en la primera es un solo toque');
  assert.equal(day({ mode: 'ladder', total: 2, correct: 1 }, info), info.day);
  assert.equal(day({ mode: 'classic', total: 10, correct: 0 }, info), info.day, 'los demás modos, como siempre');
  assert.equal(day({ mode: 'survival', total: 1, correct: 0 }, info), info.day);
});

// ───────────────────────── vuelta atrás: las Escaleras a medias se apartan al apagar ─────────────────────────

const soloRows = (db) => db.prepare('SELECT user_id AS userId, mode FROM solo_games ORDER BY user_id').all();
const parkedOf = (db) => JSON.parse(db.prepare("SELECT value FROM app_kv WHERE key = 'solo:parked'").get()?.value ?? '{}');
/** Abre la base de datos con el servidor apagado (lo que encontraría la versión anterior al arrancar). */
async function offline(dataDir, work) {
  const { default: Database } = await import('better-sqlite3');
  const db = new Database(join(dataDir, 'trivigalaxia.db'));
  try { return work(db); } finally { db.close(); }
}

test('al apagar, las Escaleras a medias salen de solo_games (una versión anterior no las ve ni las borra) y al arrancar vuelven tal cual', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-apartar-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const ana = await first.registerUser();
  const leo = await first.registerUser();
  const eva = await first.registerUser();
  const at = await lifeline(ana.client, (await climb(ana.client, await startLadder(ana.client, { difficulty: 2 }), 3, { ask: true })).question, 'half');
  const quick = await ok(leo.client.post('/api/games', { mode: 'classic', packIds: ['alfa'] }));
  await climb(eva.client, await startLadder(eva.client, { difficulty: 1 }), 2);
  await first.close();

  await offline(dataDir, (db) => {
    assert.deepEqual(soloRows(db), [{ userId: leo.id, mode: 'classic' }], 'las partidas de siempre se quedan donde estaban');
    assert.deepEqual(Object.keys(parkedOf(db)).map(Number).sort(), [ana.id, eva.id].sort());
    // lo que haría la versión anterior mientras está puesta: Eva empieza otra partida (y la deja a medias)
    db.prepare('INSERT INTO solo_games (user_id, game_id, mode, state, created_at, updated_at, expires_at) SELECT ?, game_id || \'x\', mode, replace(state, ?, ?), created_at, updated_at, expires_at FROM solo_games WHERE user_id = ?')
      .run(eva.id, `"userId":${leo.id}`, `"userId":${eva.id}`, leo.id);
  });

  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  const as = (who) => second.client({ headers: { cookie: who.client.cookieHeader() } });
  const resumed = await ok(as(ana).get(CURRENT));
  assert.deepEqual(resumed.question, at.question, 'la misma pregunta, con las mismas tachadas');
  assert.deepEqual({ ...resumed.game.ladder }, { ...at.game.ladder });
  assert.equal((await ok(as(leo).get('/api/games/current'))).game.id, quick.game.id);
  const end = await ok(as(ana).post('/api/games/current/finish'));
  assert.deepEqual([end.summary.ladder.finalStep, coinsLogged(second, ana.id)], [3, end.summary.ladder.coins]);

  // Eva tiene otra partida en marcha: su Escalera espera apartada, y cuando caduca se cierra como plantada y cobra
  assert.equal((await ok(as(eva).get('/api/games/current'))).game.mode, 'classic');
  assert.deepEqual(Object.keys(parkedOf(second.db)).map(Number), [eva.id]);
  assert.equal(coinsLogged(second, eva.id), 0);
  const clock = installFakeClock(second.ctx);
  clock.advance(31 * 60_000);
  second.services.games.sweep();
  assert.deepEqual(parkedOf(second.db), {});
  assert.equal(coinsLogged(second, eva.id), ladderCoins(1, 2), 'cobra el peldaño que llevaba');
  const last = await ok(as(eva).get('/api/games/last'));
  assert.deepEqual([last.result.summary.mode, last.result.summary.ladder.outcome, last.result.summary.ladder.expired], ['ladder', 'left', true]);
});

test('una Escalera apartada cuyo jugador queda libre vuelve en el siguiente barrido; la de una cuenta borrada se descarta', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-apartar-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const ana = await first.registerUser();
  const leo = await first.registerUser();
  const gone = await first.registerUser();
  await ok(leo.client.post('/api/games', { mode: 'classic', packIds: ['alfa'] }));
  await climb(ana.client, await startLadder(ana.client, { difficulty: 1 }), 4, { ask: true });
  await startLadder(gone.client);
  await first.close();
  await offline(dataDir, (db) => {
    db.pragma('foreign_keys = ON');
    db.prepare('INSERT INTO solo_games (user_id, game_id, mode, state, created_at, updated_at, expires_at) SELECT ?, game_id || \'x\', mode, replace(state, ?, ?), created_at, updated_at, expires_at FROM solo_games WHERE user_id = ?')
      .run(ana.id, `"userId":${leo.id}`, `"userId":${ana.id}`, leo.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(gone.id);
  });
  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  const client = second.client({ headers: { cookie: ana.client.cookieHeader() } });
  assert.deepEqual(Object.keys(parkedOf(second.db)).map(Number), [ana.id]);
  await ok(client.post('/api/games/current/abandon'));
  second.services.games.sweep();
  const back = await ok(client.get(CURRENT));
  assert.deepEqual([back.game.mode, back.game.ladder.step, back.game.phase], ['ladder', 4, 'question']);
  assert.deepEqual(parkedOf(second.db), {});
});

test('se aparta al final del todo, cuando ya nadie puede jugar; y quien no ha llegado a atender (puerto ocupado) no aparta nada', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-apartar-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const ana = await first.registerUser();
  await climb(ana.client, await startLadder(ana.client, { difficulty: 1 }), 2);
  await offline(dataDir, (db) => assert.equal(soloRows(db).length, 1));

  // otro servidor lanzado por error sobre los mismos datos, con el puerto ya ocupado: se cierra sin tocar la partida
  const twin = await createServer({ ...first.config, now: undefined, log: undefined, LOG_LEVEL: 'silent' });
  await assert.rejects(twin.listen(first.port), { code: 'EADDRINUSE' });
  await twin.close();
  assert.deepEqual([soloRows(first.db).length, parkedOf(first.db)], [1, {}]);

  // mientras se apaga, el HTTP aún contesta: la partida tiene que seguir ahí
  await first.ctx.registry.runClosers();
  assert.equal((await ok(ana.client.get(CURRENT))).game.ladder.step, 2);
  await first.close();
  await offline(dataDir, (db) => assert.deepEqual([soloRows(db).length, Object.keys(parkedOf(db)).length], [0, 1]));
});

test('una foto que solo usa una Escalera apartada no se borra al arrancar, y un modo que aún no existe aquí sigue esperando', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-apartar-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  const teacher = await newTeacher(first);
  const { ref, src } = await uploadOk(teacher, JPEG);
  const pack = await newPack(teacher, { questions: customQuestions(15).map((q) => ({ ...q, img: ref })) });
  const other = await first.registerUser();
  const game = await startLadder(teacher.client, { packIds: [pack.packId], difficulty: 1 });
  assert.equal(game.question.image.src, src);
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));      // borrado el paquete, la foto solo la nombra la partida
  await startLadder(other.client);
  await first.close();
  await offline(dataDir, (db) => {
    db.prepare('UPDATE custom_images SET created_at = 0').run();
    const parked = parkedOf(db);
    parked[other.id].mode = 'de-otra-version';
    db.prepare("UPDATE app_kv SET value = ? WHERE key = 'solo:parked'").run(JSON.stringify(parked));
  });
  const second = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  assert.equal(second.db.prepare('SELECT COUNT(*) AS n FROM custom_images').get().n, 1);
  assert.equal(second.db.prepare('SELECT mode FROM solo_games WHERE user_id = ?').get(teacher.id).mode, 'ladder');
  second.services.games.sweep();
  assert.deepEqual(Object.keys(parkedOf(second.db)).map(Number), [other.id], 'ni se borra ni se devuelve');
  assert.equal((await ok(second.client({ headers: { cookie: other.client.cookieHeader() } }).get(CURRENT))).game, null);
});

test('dos servidores a la vez sobre los mismos datos: la copia que aparta el viejo no se cobra otra vez', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-escalera-apartar-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const old = await startTestServer({ config: { DATA_DIR: dataDir } });
  const ana = await old.registerUser();
  const leo = await old.registerUser();
  await climb(ana.client, await startLadder(ana.client, { difficulty: 1 }), 4);
  await climb(leo.client, await startLadder(leo.client, { difficulty: 1 }), 2);
  const fresh = await startTestServer({ config: { DATA_DIR: dataDir } });      // arranca con el viejo aún encendido
  const as = (srv, who) => srv.client({ headers: { cookie: who.client.cookieHeader() } });
  await old.close();                                                            // y el viejo, al apagarse, aparta su copia
  assert.equal(Object.keys(parkedOf(fresh.db)).length, 2);
  await ok(as(fresh, ana).post('/api/games/current/finish'));                   // Ana cobra en el nuevo
  const paid = coinsLogged(fresh, ana.id);
  assert.equal(paid, ladderCoins(1, 4));
  await climb(as(fresh, leo), await ok(as(fresh, leo).post('/api/games/current/next')), 3);      // Leo sigue jugando en el nuevo
  await fresh.close();

  const last = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => last.close());
  assert.equal((await ok(as(last, ana).get(CURRENT))).game, null, 'la de Ana ya se cobró: no vuelve');
  assert.equal(coinsLogged(last, ana.id), paid);
  assert.equal((await ok(as(last, leo).get(CURRENT))).game.ladder.step, 3, 'la de Leo es la que siguió jugando, no la copia vieja');
  assert.deepEqual(parkedOf(last.db), {});
});
