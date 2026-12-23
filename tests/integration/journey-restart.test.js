// Ciclo de vida con todas las áreas cargadas: arranque desde cero (sin carpeta de datos), cierre
// ordenado con jugadores conectados y reinicio conservando TODO lo que es de la cuenta (monedas,
// compras, cofres, misiones, logros, amigos, paquetes propios, historial online e informes).
// Las salas online también vuelven (docs/AULA.md §4). La sesión de adulto vive solo en memoria y se pierde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { correctAnswerFor, openWs } from '../helpers.js';
import { startOnlineServer } from '../rt-kit.js';
import { createJourney, expectError, expectOk, JOURNEY_TIMINGS } from '../journey-kit.js';

/** Lo que tiene que sobrevivir a un reinicio, leído solo por la API. */
async function accountSnapshot(client) {
  const pick = async (path, select) => select(expectOk(await client.get(path), path));
  return {
    user: await pick('/api/me', (b) => ({ ...b.user, lastSeenAt: undefined })),
    notices: await pick('/api/me', (b) => b.notices),
    inventory: await pick('/api/inventory', (b) => ({ equipped: b.equipped, powerups: b.powerups, chests: b.chests })),
    missions: await pick('/api/missions', (b) => [...b.daily.missions, ...b.weekly.missions].map((m) => [m.id, m.progress, m.claimed])),
    achievements: await pick('/api/achievements', (b) => b.achievements.map((a) => [a.id, a.tier, a.progress])),
    friends: await pick('/api/friends', (b) => b.friends.map((f) => f.id)),
    customPacks: await pick('/api/custom-packs', (b) => b.packs.map((p) => [p.packId, p.questionCount, p.playable])),
    adventure: await pick('/api/adventure', (b) => b.totals),
    history: await pick('/api/online/history', (b) => b.matches.map((m) => [m.id, m.mode, m.place])),
    reports: await pick('/api/class-reports', (b) => b.reports.map((r) => r.id)),
    stats: await pick('/api/stats', (b) => b.totals),
  };
}

test('ciclo de vida: arranque desde cero, cierre ordenado y reinicio sin perder nada de la cuenta', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-journey-restart-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dataDir = join(root, 'aun-no-existe', 'data');
  assert.equal(existsSync(dataDir), false);

  // ── primer arranque: no hay carpeta de datos ──
  const first = await startOnlineServer({ timings: JOURNEY_TIMINGS, config: { DATA_DIR: dataDir } });
  let firstClosed = false;
  t.after(() => (firstClosed ? null : first.close()));
  assert.equal(existsSync(dataDir), true, 'el servidor crea su carpeta de datos');
  const journey = createJourney({ newClient: () => first.client(), openWs: (opts) => first.connectWs(opts), oracle: correctAnswerFor });
  const ana = await journey.register('Ana');
  const beto = await journey.register('Beto');
  await journey.classicGame(ana, ['alfa', 'beta']);
  await journey.shop(ana, ['alfa', 'beta']);
  await journey.chest(ana, ['alfa', 'beta']);
  await journey.dailyRewardAndWheel(ana);
  await journey.adventureLevelOne(ana, 'alfa');
  await journey.connect(ana);
  await journey.connect(beto);
  await journey.friends(ana, beto);
  await journey.privateRoom(ana, beto, null);
  const { adultToken } = await journey.adults(ana);   // activa la cuenta de profe: sobrevive al reinicio (accountSnapshot)
  await journey.customPack(ana);
  await journey.classRoom(ana, beto);
  await ana.ws.close();
  await beto.ws.close();
  // una partida a medias y una sala abierta en el momento del cierre
  const pending = expectOk(await ana.client.post('/api/games', { mode: 'survival', packIds: ['alfa'], difficulty: 1 }));
  const socket = await openWs(first.wsUrl, { client: ana.client }); // fuera del registro del helper: lo cierra el servidor
  await socket.waitFor('hello');
  socket.send({ t: 'room_create', mode: 'private' });
  const { room } = await socket.waitFor('room');
  const before = await accountSnapshot(ana.client);
  assert.equal(before.notices.soloGame.id, pending.game.id);

  // ── cierre ordenado ──
  const closing = first.close();
  const closed = await socket.closed;
  await closing;
  firstClosed = true;
  assert.equal(closed.code, 1001, 'a los conectados se les avisa con el código «el servidor se va»');

  // ── segundo arranque sobre los mismos datos ──
  const second = await startOnlineServer({ timings: JOURNEY_TIMINGS, config: { DATA_DIR: dataDir } });
  t.after(() => second.close());
  const again = second.client({ headers: { cookie: ana.client.cookieHeader() } });
  const after = await accountSnapshot(again);
  assert.deepEqual(after, before, 'la cuenta está exactamente igual tras reiniciar');
  const resumed = expectOk(await again.get('/api/games/current'));
  assert.deepEqual([resumed.game.id, resumed.question.id], [pending.game.id, pending.question.id]);
  // la sala en espera vuelve con el mismo código (docs/AULA.md §4); la sesión de adulto, no
  const online = expectOk(await again.get('/api/online'));
  assert.deepEqual([online.room, online.inQueue], [{ code: room.code, mode: 'private', phase: 'lobby', role: 'player' }, false]);
  const adult = expectError(await again.get('/api/adults/overview', { headers: { 'x-adult-token': adultToken } }), 403, 'adult_required');
  assert.equal(adult.details.reason, 'invalid');
  // y se puede seguir jugando y entrando con normalidad
  const relogin = expectOk(await second.client().post('/api/auth/login', { username: ana.username, password: ana.password }));
  assert.equal(relogin.user.id, ana.id);
  const answer = expectOk(await again.post('/api/games/current/answer', { seq: resumed.question.seq, answer: correctAnswerFor(resumed.question), advance: true }));
  assert.equal(answer.result.correct, true);
});
