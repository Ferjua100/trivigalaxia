import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCoreTestContext as createTestContext, makeQuestions, writeContentDir, DEFAULT_TEST_PACKS } from '../helpers.js';
import { loadPacks } from '../../server/services/packs.js';
import { validatePack } from '../../tools/validate-packs.mjs';

const silent = { warn() {}, info() {} };

function withContent(defs, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-packs-'));
  try {
    return fn(writeContentDir(dir, defs));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('los paquetes de prueba generados pasan el validador oficial', () => {
  const { errors, warnings } = validatePack({ id: 'alfa', questions: makeQuestions('alfa') }, 'alfa');
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
});

test('loadPacks carga los válidos en el orden del manifiesto y congela los datos', () => {
  withContent(DEFAULT_TEST_PACKS, (dir) => {
    const { packs, skipped } = loadPacks(dir, silent);
    assert.deepEqual(packs.map((p) => p.id), DEFAULT_TEST_PACKS.map((p) => p.id));
    assert.deepEqual(skipped, []);
    const alfa = packs[0];
    assert.equal(alfa.questions.length, 400);
    assert.deepEqual(alfa.questionCounts, { 1: 100, 2: 100, 3: 100, 4: 100 });
    assert.equal(alfa.byDifficulty[2].length, 100);
    assert.ok(alfa.byDifficulty[4].every((q) => q.d === 4));
    assert.ok(alfa.questions.every((q) => q.packId === 'alfa'));
    assert.ok(Object.isFrozen(alfa) && Object.isFrozen(alfa.questions) && Object.isFrozen(alfa.questions[0]) && Object.isFrozen(alfa.unlock));
  });
});

test('loadPacks omite con aviso los que faltan o son inválidos', () => {
  const broken = makeQuestions('rota');
  broken[10] = { ...broken[10], o: ['Solo', 'tres', 'opciones'] };
  const short = makeQuestions('corta').slice(0, 350); // le faltan 50 de Experto
  const warnings = [];
  withContent([
    { id: 'buena', unlock: { type: 'free' } },
    { id: 'falta', unlock: { type: 'free' }, missing: true },
    { id: 'json-roto', unlock: { type: 'free' }, raw: '{ "id": "json-roto", "questions": [' },
    { id: 'rota', unlock: { type: 'free' }, questions: broken },
    { id: 'corta', unlock: { type: 'free' }, questions: short },
    { id: 'otro-id', unlock: { type: 'free' }, raw: JSON.stringify({ id: 'distinto', questions: makeQuestions('distinto') }) },
    { id: 'sin-precio', unlock: { type: 'coins' } },
    { id: 'tipo-raro', unlock: { type: 'regalo' } },
    { id: 'ID Malo!', unlock: { type: 'free' }, missing: true },
    { id: 'buena', unlock: { type: 'free' }, missing: true },
    { id: 'tambien-buena', unlock: { type: 'coins', price: 10 }, order: 0 },
  ], (dir) => {
    const { packs, skipped } = loadPacks(dir, { warn: (m) => warnings.push(m), info() {} });
    assert.deepEqual(packs.map((p) => p.id), ['tambien-buena', 'buena'], 'ordenados por order');
    assert.deepEqual(skipped.map((s) => s.id).sort(), ['ID Malo!', 'buena', 'corta', 'falta', 'json-roto', 'otro-id', 'rota', 'sin-precio', 'tipo-raro'].sort());
    assert.equal(warnings.length, 9);
    assert.match(skipped.find((s) => s.id === 'falta').reason, /no existe/);
    assert.match(skipped.find((s) => s.id === 'json-roto').reason, /JSON inválido/);
    assert.match(skipped.find((s) => s.id === 'rota').reason, /validación/);
  });
});

test('sin manifiesto (o con uno roto) el servidor arranca sin planetas', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-packs-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(loadPacks(join(dir, 'no-existe'), silent), { packs: [], skipped: [] });
  const tc = await createTestContext({ packs: [] });
  t.after(() => tc.close());
  assert.deepEqual(tc.services.packs.list(), []);
  const user = tc.createUser();
  assert.deepEqual(tc.services.packs.ownedIds(user.id), []);
  assert.deepEqual(tc.services.packs.listForUser(user), []);
});

test('propiedad: los gratuitos siempre, el resto al concederlos', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { packs } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(packs.ownedIds(user.id), ['alfa', 'beta']);
  assert.deepEqual(packs.freeIds(), ['alfa', 'beta']);
  assert.equal(packs.owns(user.id, 'alfa'), true);
  assert.equal(packs.owns(user.id, 'gamma'), false);
  assert.equal(packs.owns(user.id, 'no-existe'), false);
  assert.equal(packs.addOwned(user.id, 'gamma', 'purchase'), true);
  assert.equal(packs.addOwned(user.id, 'gamma', 'purchase'), false, 'repetido');
  assert.equal(packs.addOwned(user.id, 'alfa', 'free'), false, 'un gratuito nunca es «nuevo»');
  assert.throws(() => packs.addOwned(user.id, 'no-existe'), (err) => err.code === 'not_found');
  assert.deepEqual(packs.ownedIds(user.id), ['alfa', 'beta', 'gamma']);
  // Un usuario sin filas en owned_packs (planeta gratuito añadido después de registrarse) también lo tiene.
  tc.db.prepare('DELETE FROM owned_packs WHERE user_id = ?').run(user.id);
  assert.deepEqual(packs.ownedIds(user.id), ['alfa', 'beta']);
  assert.equal(packs.get('gamma').name, 'Planeta gamma');
  assert.equal(packs.get('nope'), null);
  assert.throws(() => packs.getOrThrow('nope'), (err) => err.code === 'not_found');
  assert.deepEqual(Object.keys(packs.toPublic(packs.get('alfa'))), ['id', 'order', 'name', 'subject', 'description', 'emoji', 'colors', 'style', 'unlock', 'questionCounts']);
});

test('unlockProgress para cada tipo de desbloqueo', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { packs, users } = tc.services;
  const user = tc.createUser();
  const progress = (id, u = users.getById(user.id)) => packs.unlockProgress(u, packs.get(id));
  assert.deepEqual(progress('alfa'), { type: 'free', owned: true, current: 1, target: 1, done: true });
  assert.deepEqual(progress('gamma'), { type: 'coins', owned: false, current: 150, target: 100, done: true, price: 100 });
  assert.deepEqual(progress('delta'), { type: 'gems', owned: false, current: 5, target: 5, done: true, price: 5 });
  assert.deepEqual(progress('nivel'), { type: 'level', owned: false, current: 1, target: 2, done: false, value: 2 });
  assert.deepEqual(progress('estrellas'), { type: 'stars', owned: false, current: 0, target: 3, done: false, value: 3 });
  assert.deepEqual(progress('racha'), { type: 'streak', owned: false, current: 0, target: 2, done: false, value: 2 });
  assert.deepEqual(progress('logro'), { type: 'achievement', owned: false, current: 0, target: 1, done: false, value: 'aciertos-500' });
  tc.services.wallet.spendCoins(user.id, 100, 'test');
  assert.deepEqual(progress('gamma'), { type: 'coins', owned: false, current: 50, target: 100, done: false, price: 100 });
});

test('checkAutoUnlocks concede solo lo que toca y es idempotente', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { packs } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(packs.checkAutoUnlocks(user.id).packs, []);
  tc.db.prepare('UPDATE users SET xp = 5000, best_login_streak = 2 WHERE id = ?').run(user.id);
  tc.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, 1, 3, 0)').run(user.id, 'alfa');
  const owned = [];
  tc.services.events.on('pack_owned', (userId, data) => { owned.push(data.packId); });
  assert.deepEqual(packs.checkAutoUnlocks(user.id).packs, ['nivel', 'estrellas', 'racha']);
  assert.deepEqual(owned, ['nivel', 'estrellas', 'racha']);
  assert.deepEqual(packs.checkAutoUnlocks(user.id).packs, []);
  assert.equal(packs.owns(user.id, 'gamma'), false, 'los de pago nunca se regalan solos');
  assert.equal(packs.owns(user.id, 'logro'), false);
  assert.equal(tc.db.prepare("SELECT source FROM owned_packs WHERE user_id = ? AND pack_id = 'racha'").get(user.id).source, 'streak');
  assert.deepEqual(packs.checkAutoUnlocks(999).packs, []);
});

test('listForUser: estado completo por planeta', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { packs, users } = tc.services;
  const user = tc.createUser();
  const insert = tc.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, updated_at) VALUES (?, ?, ?, ?, 0)');
  for (let level = 1; level <= 10; level++) insert.run(user.id, 'alfa', level, level === 10 ? 1 : 3);
  insert.run(user.id, 'beta', 1, 2);
  insert.run(user.id, 'beta', 2, 0);
  const list = packs.listForUser(users.getById(user.id));
  assert.equal(list.length, DEFAULT_TEST_PACKS.length);
  const byId = Object.fromEntries(list.map((p) => [p.id, p]));
  assert.deepEqual(byId.alfa.adventure, { stars: 28, maxStars: 30, levelsCleared: 10, levels: 10, bossBeaten: true });
  assert.deepEqual(byId.beta.adventure, { stars: 2, maxStars: 30, levelsCleared: 1, levels: 10, bossBeaten: false });
  assert.deepEqual(byId.gamma.adventure, { stars: 0, maxStars: 30, levelsCleared: 0, levels: 10, bossBeaten: false });
  assert.equal(byId.alfa.owned, true);
  assert.equal(byId.gamma.owned, false);
  assert.equal(byId.estrellas.unlockProgress.current, 3, 'no pasa del objetivo');
  assert.ok(list.every((p) => !('questions' in p) && !('byDifficulty' in p)), 'la lista nunca lleva preguntas');
  assert.equal(packs.trialPackToday(user.id), null);
});
