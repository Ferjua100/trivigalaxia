// Zona de adultos sin HTTP: resumen de aprendizaje de reserva, tablas con datos de usuario y sesión de adulto
// (abierta con la contraseña de adultos de la instalación).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_RULES, learningFromAnswerStats } from '../../server/services/adults.js';
import { userTables } from '../../server/services/accountData.js';
import { addDays, gameDay } from '../../server/lib/dates.js';
import { ADULT_PASSWORD_RULES } from '../../server/auth/adultPassword.js';
import { createTestContext, TEST_ADULT_PASSWORD } from '../helpers.js';

async function context(t) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  return tc;
}

test('las reglas de la zona de adultos son las de la SPEC', () => {
  assert.equal(ADULT_RULES.sessionMs, 10 * 60_000);
  assert.deepEqual([ADULT_RULES.breakMin, ADULT_RULES.breakMax], [15, 120]);
  assert.ok(ADULT_PASSWORD_RULES.accountMaxFails >= 3 && ADULT_PASSWORD_RULES.ipMaxFails >= ADULT_PASSWORD_RULES.accountMaxFails);
  assert.ok(ADULT_PASSWORD_RULES.globalMaxFails > ADULT_PASSWORD_RULES.ipMaxFails);
  assert.equal('gateAttempts' in ADULT_RULES || 'pinLength' in ADULT_RULES, false, 'sin puerta ni PIN');
});

test('learningFromAnswerStats (plan B sin servicio de estadísticas) da lo mismo que stats.forUser', async (t) => {
  const { ctx, services, createUser, advanceDays } = await context(t);
  const user = createUser();
  const answer = (packId, difficulty, correct, ms, n) => services.activity.recordAnswer({ userId: user.id, questionId: `${packId}-${difficulty}-${String(n).padStart(3, '0')}`, packId, difficulty, correct, ms, streak: 0, mode: 'classic', online: false });
  for (let n = 1; n <= 10; n++) answer('alfa', 1, n <= 8, 3000, n);
  advanceDays(2);
  for (let n = 1; n <= 12; n++) answer('beta', 3, n <= 3, 5000, n);
  for (let n = 1; n <= 4; n++) answer('gamma', 2, true, 1000, n);

  const fallback = learningFromAnswerStats(ctx, user);
  const today = gameDay(ctx.now());
  assert.deepEqual(fallback.totals, { answers: 26, correct: 15, accuracy: 58, avgMs: Math.round((30_000 + 60_000 + 4000) / 26), daysPlayed: 2 });
  assert.deepEqual(fallback.byPack.map((p) => [p.packId, p.answers, p.accuracy]), [['alfa', 10, 80], ['beta', 12, 25], ['gamma', 4, 100]]);
  assert.deepEqual([fallback.bestPack, fallback.weakestPack], ['alfa', 'beta'], 'gamma no cuenta: menos de 10 respuestas');
  assert.deepEqual(fallback.byDifficulty.map((d) => [d.difficulty, d.answers, d.correct]), [[1, 10, 8], [2, 4, 4], [3, 12, 3], [4, 0, 0]]);
  assert.equal(fallback.days.length, 14);
  assert.deepEqual(fallback.days.slice(-3).map((d) => [d.day, d.answers]), [[addDays(today, -2), 10], [addDays(today, -1), 0], [today, 16]]);

  // Mismas cifras que el servicio de estadísticas en las claves comunes.
  const stats = services.stats.forUser(services.users.getById(user.id));
  assert.deepEqual(fallback.byPack, stats.byPack);
  assert.deepEqual(fallback.byDifficulty, stats.byDifficulty);
  assert.deepEqual([fallback.bestPack, fallback.weakestPack], [stats.bestPack, stats.weakestPack]);
  assert.deepEqual(fallback.days, stats.days.map(({ day, answers, correct, accuracy, avgMs }) => ({ day, answers, correct, accuracy, avgMs })));
  for (const key of ['answers', 'correct', 'accuracy', 'avgMs', 'daysPlayed']) assert.equal(fallback.totals[key], stats.totals[key], key);

  // learning() usa el servicio si está, y el plan B si no.
  assert.equal(services.adults.learning(user).source, 'stats');
  const saved = services.stats;
  delete services.stats;
  t.after(() => { services.stats = saved; });
  const learning = services.adults.learning(user);
  assert.deepEqual([learning.source, learning.totals.answers, learning.reviewPending], ['answer_stats', 26, 11]);
});

test('learningFromAnswerStats con una cuenta sin actividad', async (t) => {
  const { ctx, createUser } = await context(t);
  const empty = learningFromAnswerStats(ctx, createUser());
  assert.deepEqual(empty.totals, { answers: 0, correct: 0, accuracy: 0, avgMs: 0, daysPlayed: 0 });
  assert.deepEqual([empty.byPack, empty.bestPack, empty.weakestPack], [[], null, null]);
  assert.equal(empty.days.every((d) => d.answers === 0), true);
});

test('userTables encuentra todas las tablas con datos de usuario leyendo el esquema', async (t) => {
  const { db } = await context(t);
  const rules = new Map(userTables(db).map((rule) => [rule.table, rule]));
  for (const table of ['users', 'sessions', 'user_kv', 'user_counters', 'owned_packs', 'owned_items', 'powerups', 'chests', 'wallet_log', 'purchases',
    'adventure_progress', 'game_history', 'solo_games', 'answer_stats', 'seen_questions', 'wrong_answers', 'missions_state', 'achievements_state',
    'daily_state', 'leaderboard_weekly', 'daily_challenge_scores', 'friends', 'custom_packs', 'custom_questions', 'online_matches',
    'online_match_players', 'class_reports']) assert.ok(rules.has(table), `falta ${table}`);
  assert.equal(rules.has('app_kv'), false);
  assert.equal(rules.has('schema_migrations'), false);
  assert.deepEqual(rules.get('users'), { table: 'users', where: 'id = ?', params: 1 });
  assert.equal(rules.get('friends').params, 3, 'user_a, user_b y requested_by');
  assert.equal(rules.get('online_match_players').where, '"user_id" = ?', 'directa: solo sus filas, no las de sus rivales');
  assert.match(rules.get('custom_questions').where, /^"pack_id" IN \(SELECT "id" FROM "custom_packs" WHERE "user_id" = \?\)$/);

  // Una tabla nueva de otra área entra sola.
  db.exec('CREATE TABLE medallas (id INTEGER PRIMARY KEY, dueno INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE)');
  assert.deepEqual(userTables(db).find((rule) => rule.table === 'medallas'), { table: 'medallas', where: '"dueno" = ?', params: 1 });
});

test('sesión de adulto: ligada al usuario y a su sesión de navegador, y caduca a los 10 minutos', async (t) => {
  const { services, createUser, advanceTime, ctx } = await context(t);
  const { adults } = services;
  const user = createUser();
  const other = createUser();
  const before = ctx.now();
  const session = await adults.unlock(user, 'sesion-1', TEST_ADULT_PASSWORD);
  // El reloj real sigue corriendo mientras se comprueba la contraseña: se comprueba el intervalo.
  const lifetime = Date.parse(session.expiresAt) - ADULT_RULES.sessionMs;
  assert.ok(lifetime >= before && lifetime <= ctx.now(), `caducidad fuera de rango: ${session.expiresAt}`);

  assert.deepEqual(adults.requireSession(user.id, 'sesion-1', session.adultToken), { expiresAt: Date.parse(session.expiresAt) });
  const denied = (userId, sessionHash, token, reason) => assert.throws(() => adults.requireSession(userId, sessionHash, token), { code: 'adult_required', status: 403, details: { reason } });
  denied(user.id, 'sesion-1', undefined, 'missing');
  denied(user.id, 'sesion-1', '', 'missing');
  denied(user.id, 'sesion-1', 42, 'invalid');
  denied(user.id, 'sesion-2', session.adultToken, 'invalid');
  denied(other.id, 'sesion-1', session.adultToken, 'invalid');

  // Como mucho 5 sesiones de adulto vivas por usuario: la más antigua se descarta.
  const fresh = services.users.getById(user.id);
  for (let i = 0; i < 5; i++) await adults.unlock(fresh, 'sesion-1', TEST_ADULT_PASSWORD);
  denied(user.id, 'sesion-1', session.adultToken, 'invalid');

  const last = await adults.unlock(fresh, 'sesion-1', TEST_ADULT_PASSWORD);
  advanceTime(ADULT_RULES.sessionMs - 1000);
  assert.ok(adults.requireSession(user.id, 'sesion-1', last.adultToken));
  advanceTime(1000);
  denied(user.id, 'sesion-1', last.adultToken, 'expired');
  adults.forgetUser(user.id);
  assert.equal(adults.status(fresh, 'sesion-1', last.adultToken).unlocked, false);
});
