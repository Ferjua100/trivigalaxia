import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCoreTestContext as createTestContext } from '../helpers.js';
import { gameDay, isoWeek } from '../../server/lib/dates.js';
import { emptyRewards } from '../../server/services/rewards.js';

const answer = (userId, n, extra = {}) => ({ userId, questionId: `alfa-1-${String(n).padStart(3, '0')}`, packId: 'alfa', difficulty: 1, correct: true, ms: 2000, streak: 1, mode: 'classic', ...extra });

test('recordAnswer alimenta estadísticas del día, vistas, contadores y emite answer', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity, events } = tc.services;
  const user = tc.createUser();
  const emitted = [];
  events.on('answer', (userId, data) => { emitted.push(data); return { missions: [{ id: 'aciertos' }] }; });
  const first = activity.recordAnswer(answer(user.id, 1, { streak: 1 }));
  assert.deepEqual(first, { cleared: false, rewards: { ...emptyRewards(), missions: [{ id: 'aciertos' }] } });
  activity.recordAnswer(answer(user.id, 2, { correct: false, ms: 4000.4, streak: 0 }));
  activity.recordAnswer(answer(user.id, 3, { streak: 5, packId: 'beta', questionId: 'beta-2-010', difficulty: 2, online: true, mode: 'quick' }));
  const day = gameDay(tc.ctx.now());
  assert.deepEqual(tc.db.prepare('SELECT pack_id, difficulty, day, answers, correct, total_ms FROM answer_stats WHERE user_id = ? ORDER BY pack_id').all(user.id), [
    { pack_id: 'alfa', difficulty: 1, day, answers: 2, correct: 1, total_ms: 6000 },
    { pack_id: 'beta', difficulty: 2, day, answers: 1, correct: 1, total_ms: 2000 },
  ]);
  assert.equal(tc.db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE user_id = ?').get(user.id).n, 3);
  assert.deepEqual(activity.getCounters(user.id), { answers: 3, best_streak: 5, correct: 2 });
  assert.deepEqual(emitted[2], { packId: 'beta', difficulty: 2, correct: true, ms: 2000, streak: 5, mode: 'quick', online: true });
  assert.equal(emitted.length, 3);
});

test('repaso: un fallo entra en la lista y sale tras dos aciertos seguidos', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity } = tc.services;
  const user = tc.createUser();
  activity.recordAnswer(answer(user.id, 1, { correct: false }));
  activity.recordAnswer(answer(user.id, 1, { correct: false }));
  activity.recordAnswer(answer(user.id, 2, { correct: false }));
  assert.equal(activity.wrongCount(user.id), 2);
  assert.deepEqual(activity.listWrong(user.id).find((w) => w.questionId === 'alfa-1-001'), { questionId: 'alfa-1-001', packId: 'alfa', difficulty: 1, wrongCount: 2, correctStreak: 0 });
  assert.equal(activity.recordAnswer(answer(user.id, 1)).cleared, false, 'primer acierto: sigue pendiente');
  activity.recordAnswer(answer(user.id, 1, { correct: false }));
  assert.equal(activity.listWrong(user.id).find((w) => w.questionId === 'alfa-1-001').correctStreak, 0, 'un fallo reinicia la cuenta');
  assert.equal(activity.recordAnswer(answer(user.id, 1)).cleared, false);
  assert.equal(activity.recordAnswer(answer(user.id, 1)).cleared, true, 'segundo acierto seguido: fuera');
  assert.equal(activity.wrongCount(user.id), 1);
  assert.equal(activity.recordAnswer(answer(user.id, 5)).cleared, false, 'acertar una que no estaba pendiente no hace nada');
  assert.throws(() => activity.listWrong(user.id, 0), (err) => err.code === 'validation');
});

test('recordAnswer: invitados, paquetes propios y datos inválidos', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity, questions } = tc.services;
  const user = tc.createUser();
  assert.deepEqual(activity.recordAnswer(answer(null, 1)), { cleared: false, rewards: emptyRewards() });
  assert.equal(tc.db.prepare('SELECT COUNT(*) AS n FROM answer_stats').get().n, 0);
  questions.registerProvider('custom', { getQuestions: () => [] });
  activity.recordAnswer({ userId: user.id, questionId: 'custom:1:1', packId: 'custom:1', difficulty: 1, correct: false, ms: 100, mode: 'private', online: true });
  assert.equal(tc.db.prepare('SELECT COUNT(*) AS n FROM answer_stats').get().n, 0, 'los paquetes propios no entran en estadísticas');
  assert.equal(activity.wrongCount(user.id), 0, 'ni en el repaso');
  assert.equal(activity.getCounter(user.id, 'answers'), 1, 'pero sí cuentan en los contadores');
  assert.throws(() => activity.recordAnswer(answer(user.id, 1, { difficulty: 5 })), TypeError);
  assert.throws(() => activity.recordAnswer(answer(user.id, 1, { questionId: 7 })), TypeError);
  activity.recordAnswer(answer(user.id, 1, { ms: -50 }));
  activity.recordAnswer(answer(user.id, 2, { ms: 'abc' }));
  assert.equal(tc.db.prepare('SELECT total_ms FROM answer_stats').get().total_ms, 0, 'tiempos absurdos se sanean');
});

test('recordGame guarda el historial, suma a la clasificación semanal, cuenta y emite game_end', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity, events } = tc.services;
  const user = tc.createUser();
  const emitted = [];
  events.on('game_end', (userId, data) => { emitted.push(data); return { achievements: [{ id: 'primera-partida', name: 'Primera', icon: '🎉', tier: 1 }] }; });
  tc.setNow('2026-12-20T12:00:00Z');
  const result = activity.recordGame({ userId: user.id, mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 'auto', correct: 10, total: 10, score: 1450, maxStreak: 10, coins: 55, xp: 120, durationMs: 61_000, meta: { foo: 1 } });
  assert.equal(result.weeklyPoints, 1450);
  assert.deepEqual(result.rewards.achievements.map((a) => a.id), ['primera-partida']);
  const row = tc.db.prepare('SELECT * FROM game_history WHERE id = ?').get(result.gameId);
  assert.deepEqual({ ...row, id: 0, finished_at: 0 }, {
    id: 0, user_id: user.id, mode: 'classic', online: 0, pack_ids: '["alfa","beta"]', difficulty: 'auto', correct: 10, total: 10, score: 1450,
    max_streak: 10, perfect: 1, place: null, players: null, won: 0, coins: 55, xp: 120, duration_ms: 61000, meta: '{"foo":1}', day: '2026-12-20', finished_at: 0,
  });
  assert.deepEqual(emitted[0], { mode: 'classic', online: false, packIds: ['alfa', 'beta'], difficulty: 'auto', correct: 10, total: 10, perfect: true, score: 1450, maxStreak: 10, place: null, players: null, won: false });

  const online = activity.recordGame({ userId: user.id, mode: 'quick', online: true, packIds: ['alfa'], difficulty: 2, correct: 5, total: 7, score: 600, maxStreak: 3, place: 1, players: 4, won: true });
  assert.equal(online.weeklyPoints, 2050);
  assert.deepEqual(emitted[1], { mode: 'quick', online: true, packIds: ['alfa'], difficulty: 2, correct: 5, total: 7, perfect: false, score: 600, maxStreak: 3, place: 1, players: 4, won: true });
  assert.deepEqual(activity.getCounters(user.id), {
    'best_correct:classic': 10, 'best_correct:quick': 5, 'best_score:classic': 1450, 'best_score:quick': 600,
    games: 2, 'games:classic': 1, 'games:quick': 1, online_games: 1, online_wins: 1, perfect_games: 1,
  });
  assert.deepEqual(tc.db.prepare('SELECT week, points FROM leaderboard_weekly WHERE user_id = ?').all(user.id), [{ week: isoWeek('2026-12-20'), points: 2050 }]);

  // La semana siguiente empieza de cero; weeklyPoints: 0 no puntúa.
  tc.setNow('2026-12-21T12:00:00Z');
  assert.equal(activity.recordGame({ userId: user.id, mode: 'survival', packIds: ['alfa'], difficulty: 1, correct: 3, total: 6, score: 300 }).weeklyPoints, 300);
  assert.equal(activity.recordGame({ userId: user.id, mode: 'class', online: true, packIds: ['alfa'], difficulty: 1, correct: 3, total: 6, score: 300, weeklyPoints: 0 }).weeklyPoints, 0);
  assert.equal(tc.db.prepare('SELECT COUNT(*) AS n FROM leaderboard_weekly WHERE user_id = ?').get(user.id).n, 2);
});

test('recordGame: invitados y datos inválidos', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity } = tc.services;
  assert.deepEqual(activity.recordGame({ userId: null, mode: 'class', packIds: [], difficulty: 1, correct: 1, total: 1 }), { gameId: null, weeklyPoints: 0, rewards: emptyRewards() });
  const user = tc.createUser();
  assert.throws(() => activity.recordGame({ userId: user.id, packIds: ['alfa'] }), TypeError);
  assert.throws(() => activity.recordGame({ userId: user.id, mode: 'classic' }), TypeError);
  const sane = activity.recordGame({ userId: user.id, mode: 'classic', packIds: ['alfa'], difficulty: 1, correct: -5, total: 'x', score: 12.6 });
  assert.deepEqual(tc.db.prepare('SELECT correct, total, score, perfect FROM game_history WHERE id = ?').get(sane.gameId), { correct: 0, total: 0, score: 13, perfect: 0 });
});

test('contadores: incr, max y lectura', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { activity } = tc.services;
  const user = tc.createUser();
  assert.equal(activity.getCounter(user.id, 'ach:x'), 0);
  assert.equal(activity.incrCounter(user.id, 'ach:x'), 1);
  assert.equal(activity.incrCounter(user.id, 'ach:x', 4), 5);
  assert.equal(activity.maxCounter(user.id, 'ach:best', 7), 7);
  assert.equal(activity.maxCounter(user.id, 'ach:best', 3), 7);
  assert.equal(activity.maxCounter(user.id, 'ach:best', 9), 9);
  assert.deepEqual(activity.getCounters(user.id), { 'ach:best': 9, 'ach:x': 5 });
});

test('inventario: cosméticos, equipar, comodines y cofres', async (t) => {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const { inventory, users } = tc.services;
  const user = tc.createUser();
  const hasCode = (code) => (err) => err.code === code;
  assert.equal(inventory.ownsItem(user.id, 'avatar', 'lumi'), true);
  assert.equal(inventory.ownsItem(user.id, 'avatar', 'fenix'), false);
  assert.equal(inventory.grantItem(user.id, 'avatar', 'fenix', 'chest'), true);
  assert.equal(inventory.grantItem(user.id, 'avatar', 'fenix', 'chest'), false);
  assert.throws(() => inventory.grantItem(user.id, 'avatar', 'nope'), hasCode('not_found'));
  assert.throws(() => inventory.grantItem(user.id, 'sombrero', 'lumi'), hasCode('not_found'));
  assert.ok(inventory.itemsByKind(user.id).avatar.includes('fenix'));
  assert.deepEqual(Object.keys(inventory.itemsByKind(user.id)), ['avatar', 'frame', 'theme', 'title']);
  assert.deepEqual(inventory.equip(user.id, 'avatar', 'fenix'), { avatar: 'fenix', frame: 'basico', theme: 'galaxia', title: 'novato', guide: 'lumi' });
  assert.throws(() => inventory.equip(user.id, 'theme', 'volcan'), hasCode('locked'));
  assert.throws(() => inventory.equip(user.id, 'theme', 'nope'), hasCode('not_found'));
  assert.equal(users.getById(user.id).equipped.avatar, 'fenix');

  assert.equal(inventory.addPowerup(user.id, 'skip', 2), 2);
  assert.equal(inventory.addPowerup(user.id, 'fifty'), 3);
  assert.equal(inventory.consumePowerup(user.id, 'skip'), 1);
  assert.equal(inventory.consumePowerup(user.id, 'skip'), 0);
  assert.throws(() => inventory.consumePowerup(user.id, 'skip'), hasCode('conflict'));
  assert.throws(() => inventory.consumePowerup(user.id, 'double'), hasCode('conflict'));
  assert.throws(() => inventory.addPowerup(user.id, 'laser'), hasCode('not_found'));
  assert.throws(() => inventory.addPowerup(user.id, 'skip', 0), TypeError);
  assert.deepEqual(inventory.getPowerups(user.id), { fifty: 3, freeze: 2, double: 0, shield: 1, skip: 0 });

  const woodId = inventory.addChest(user.id, 'wood', 'missions');
  const goldId = inventory.addChest(user.id, 'gold');
  assert.throws(() => inventory.addChest(user.id, 'diamond'), hasCode('not_found'));
  assert.deepEqual(inventory.listChests(user.id).map((c) => [c.id, c.type, c.source]), [[woodId, 'wood', 'missions'], [goldId, 'gold', 'grant']]);
  assert.equal(inventory.countChests(user.id), 2);
  const other = tc.createUser();
  assert.throws(() => inventory.removeChest(other.id, woodId), hasCode('not_found'), 'no se puede abrir el cofre de otro');
  assert.equal(inventory.getChest(other.id, woodId), null);
  assert.equal(inventory.removeChest(user.id, woodId).type, 'wood');
  assert.throws(() => inventory.removeChest(user.id, woodId), hasCode('not_found'), 'no se abre dos veces');
  assert.equal(inventory.countChests(user.id), 1);
});
