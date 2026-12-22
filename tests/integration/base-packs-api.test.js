import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, DEFAULT_TEST_PACKS } from '../helpers.js';

test('GET /api/packs: lista con estado, desbloqueo, aventura y nº de preguntas', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client, id } = await srv.registerUser();
  const res = await client.get('/api/packs');
  assert.equal(res.status, 200);
  assert.deepEqual(Object.keys(res.body), ['packs', 'teacherPacks', 'totals', 'trial']);
  assert.deepEqual(res.body.packs.map((p) => p.id), DEFAULT_TEST_PACKS.map((p) => p.id));
  const byId = Object.fromEntries(res.body.packs.map((p) => [p.id, p]));
  assert.deepEqual(byId.alfa, {
    id: 'alfa', order: 1, name: 'Planeta alfa', subject: 'Asignatura alfa', description: 'Planeta de prueba alfa.', emoji: '🪐',
    colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings', unlock: { type: 'free' }, questionCounts: { 1: 100, 2: 100, 3: 100, 4: 100 },
    owned: true, off: false, unlockProgress: { type: 'free', owned: true, current: 1, target: 1, done: true },
    adventure: { stars: 0, maxStars: 30, levelsCleared: 0, levels: 10, bossBeaten: false },
  });
  assert.deepEqual(byId.gamma.unlock, { type: 'coins', price: 100 });
  assert.deepEqual(byId.gamma.unlockProgress, { type: 'coins', owned: false, current: 150, target: 100, done: true, price: 100 });
  assert.deepEqual(byId.delta.unlockProgress, { type: 'gems', owned: false, current: 5, target: 5, done: true, price: 5 });
  assert.deepEqual(byId.nivel.unlockProgress, { type: 'level', owned: false, current: 1, target: 2, done: false, value: 2 });
  assert.deepEqual(byId.estrellas.unlockProgress, { type: 'stars', owned: false, current: 0, target: 3, done: false, value: 3 });
  assert.deepEqual(byId.racha.unlockProgress, { type: 'streak', owned: false, current: 1, target: 2, done: false, value: 2 });
  assert.deepEqual(byId.logro.unlockProgress, { type: 'achievement', owned: false, current: 0, target: 1, done: false, value: 'aciertos-500' });
  assert.deepEqual(res.body.totals, { total: 8, owned: 2, stars: 0, maxStars: 240 });
  assert.deepEqual(res.body.trial, { available: true, usedPackId: null });
  assert.doesNotMatch(res.text, /"questions"|Correcta|Explicación/, 'nunca se filtran preguntas ni respuestas');

  // El estado cambia al conseguir cosas.
  srv.services.rewards.grant(id, { packs: ['gamma'], xp: 100 }, { reason: 'test' });
  srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, 1, 3, 0)').run(id, 'gamma');
  srv.db.prepare("INSERT INTO daily_state (user_id, day, trial_pack_id) VALUES (?, ?, 'delta')").run(id, (await client.get('/api/me')).body.day);
  const after = (await client.get('/api/packs')).body;
  const afterById = Object.fromEntries(after.packs.map((p) => [p.id, p]));
  assert.equal(afterById.gamma.owned, true);
  assert.equal(afterById.gamma.unlockProgress.owned, true);
  assert.equal(afterById.gamma.adventure.stars, 3);
  assert.equal(afterById.nivel.owned, true, 'desbloqueado al subir a nivel 2');
  assert.deepEqual(after.totals, { total: 8, owned: 4, stars: 3, maxStars: 240 });
  assert.deepEqual(after.trial, { available: false, usedPackId: 'delta' });
});

test('GET /api/packs sin sesión: solo metadatos públicos', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const res = await srv.client().get('/api/packs');
  assert.equal(res.status, 200);
  assert.equal(res.body.packs.length, 8);
  assert.deepEqual(res.body.packs[2], {
    id: 'gamma', order: 3, name: 'Planeta gamma', subject: 'Asignatura gamma', description: 'Planeta de prueba gamma.', emoji: '🪐',
    colors: ['#4CC9F0', '#4361EE', '#B5E48C'], style: 'rings', unlock: { type: 'coins', price: 100 }, questionCounts: { 1: 100, 2: 100, 3: 100, 4: 100 },
    owned: false, off: false, unlockProgress: null, adventure: null,
  });
  assert.equal(res.body.totals, null);
  assert.equal(res.body.trial, null);
});

test('GET /api/packs/:id', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { client } = await srv.registerUser();
  const res = await client.get('/api/packs/beta');
  assert.equal(res.status, 200);
  assert.equal(res.body.pack.id, 'beta');
  assert.equal(res.body.pack.owned, true);
  assert.equal((await srv.client().get('/api/packs/beta')).body.pack.unlockProgress, null);
  const missing = await client.get('/api/packs/no-existe');
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, { error: { code: 'not_found', message: 'Ese planeta no existe.' } });
  assert.equal((await client.get(`/api/packs/${'x'.repeat(60)}`)).status, 400);
});

test('con paquetes inválidos el juego funciona con los que haya', async (t) => {
  const srv = await startTestServer({ packs: [
    { id: 'uno', unlock: { type: 'free' } },
    { id: 'roto', unlock: { type: 'free' }, raw: 'esto no es json' },
    { id: 'ausente', unlock: { type: 'coins', price: 50 }, missing: true },
    { id: 'dos', unlock: { type: 'coins', price: 50 } },
  ] });
  t.after(() => srv.close());
  const { client, user } = await srv.registerUser();
  assert.deepEqual(user.ownedPacks, ['uno']);
  const res = await client.get('/api/packs');
  assert.deepEqual(res.body.packs.map((p) => p.id), ['uno', 'dos']);
  assert.deepEqual(srv.services.packs.skipped().map((s) => s.id), ['roto', 'ausente']);
  assert.equal((await client.get('/healthz')).body.packs, 2);
  assert.equal((await client.get('/api/packs/roto')).status, 404);
});
