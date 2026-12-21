// Dificultad Experto (d = 4, decisión del dueño) en las partidas individuales: cada modo que deja elegir
// dificultad, la Automática que sube (y baja) de Experto, puntos y premios con ×2,5, el jefe de Campaña,
// el repaso, la prueba del día, el reto diario (que no cambia) y una partida guardada con el contenido real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIFFICULTIES, ECONOMY, pointsForAnswer } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const EXPERT_MS = DIFFICULTIES[4].seconds * 1000;

async function setup(t, { grade = 3, config } = {}) {
  const srv = await startTestServer(config ? { config } : undefined);
  t.after(() => srv.close());
  const clock = installFakeClock(srv.ctx);
  const player = await srv.registerUser({ grade });
  return { srv, clock, ...player };
}

test('Partida rápida en Experto: preguntas de d = 4, 20 s, puntos y premios ×2,5, y se recuerda', async (t) => {
  const { client } = await setup(t);
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa', 'beta'], difficulty: 4 });
  assert.deepEqual([created.game.difficulty, created.game.currentDifficulty], [4, 4]);
  assert.equal(created.question.d, 4);
  assert.equal(created.question.timeLimitMs, EXPERT_MS);
  // Primer acierto al instante (el reloj del servidor no avanza): 100 × 2,5 × 1,5 = 375.
  const first = await ok(sendAnswer(client, created.question, true, { advance: true }));
  assert.equal(first.result.points, pointsForAnswer({ difficulty: 4, remainingRatio: 1, streak: 1 }));
  assert.equal(first.result.points, 375);
  const { end, questions } = await playToEnd(client, first.question);
  assert.ok(questions.every((q) => q.d === 4 && q.timeLimitMs === EXPERT_MS), 'las 10 de Experto');
  assert.equal(end.summary.finalDifficulty, 4);
  assert.equal(end.summary.correct, 10);
  assert.ok(end.summary.answers.every((a) => a.d === 4));
  assert.deepEqual([end.summary.earnings.answerCoins, end.summary.earnings.answerXp],
    [10 * Math.round(ECONOMY.coinsPerCorrect * 2.5), 10 * Math.round(ECONOMY.xpPerCorrect * 2.5)]);
  assert.equal((await ok(client.get('/api/me'))).user.settings.difficulty, 4, 'Experto queda como dificultad elegida');
  // Sin indicar dificultad, la siguiente vuelve a ser de Experto.
  const next = await startGame(client, { mode: 'classic', packIds: ['alfa'] });
  assert.deepEqual([next.game.difficulty, next.question.d], [4, 4]);
});

test('Automática: sube hasta Experto tras 3 aciertos seguidos en Difícil y baja tras 2 fallos', async (t) => {
  const { client } = await setup(t, { grade: 6 });
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 'auto' });
  assert.deepEqual([created.game.currentDifficulty, created.question.d], [3, 3], 'con 6.º empieza en Difícil, nunca en Experto');
  let q = created.question;
  const changes = [];
  for (let i = 0; i < 3; i++) {
    const body = await ok(sendAnswer(client, q, true, { advance: true }));
    changes.push(body.result.difficultyChange);
    q = body.question;
  }
  assert.deepEqual(changes, [0, 0, 1]);
  assert.equal(q.d, 4, 'la siguiente ya es de Experto');
  assert.equal(q.timeLimitMs, EXPERT_MS);
  const now = await ok(client.get('/api/games/current'));
  assert.equal(now.game.currentDifficulty, 4);
  // En Experto no sube más: tres aciertos más y sigue en 4.
  for (let i = 0; i < 3; i++) {
    const body = await ok(sendAnswer(client, q, true, { advance: true }));
    assert.equal(body.result.difficultyChange, 0);
    q = body.question;
    assert.equal(q.d, 4);
  }
  // Dos fallos: vuelve a Difícil.
  const miss1 = await ok(sendAnswer(client, q, false, { advance: true }));
  const miss2 = await ok(sendAnswer(client, miss1.question, false, { advance: true }));
  assert.deepEqual([miss1.result.difficultyChange, miss2.result.difficultyChange], [0, -1]);
  assert.equal(miss2.question.d, 3);
  assert.equal(miss2.game.currentDifficulty, 3);
});

test('Contrarreloj y Supervivencia en Experto; la Supervivencia sube hasta Experto', async (t) => {
  const { client } = await setup(t, { grade: 5 });
  const ta = await startGame(client, { mode: 'timeattack', packIds: ['alfa'], difficulty: 4 });
  let q = ta.question;
  for (let i = 0; i < 6; i++) {
    assert.equal(q.d, 4);
    const body = await ok(sendAnswer(client, q, i % 2 === 0, { advance: true }));
    q = body.question;
  }
  const finished = await ok(client.post('/api/games/current/finish'));
  assert.equal(finished.summary.finalDifficulty, 4);

  const sv = await startGame(client, { mode: 'survival', packIds: ['alfa', 'beta'], difficulty: 4 });
  assert.deepEqual([sv.question.d, sv.game.lives], [4, 3]);
  let sq = sv.question;
  for (let i = 0; i < 6; i++) { const body = await ok(sendAnswer(client, sq, true, { advance: true })); sq = body.question; assert.equal(sq.d, 4, 'Experto es el tope'); }
  await ok(client.post('/api/games/current/finish'));

  // Supervivencia en Automática (5.º → Difícil): a los 5 aciertos sube a Experto.
  const auto = await startGame(client, { mode: 'survival', packIds: ['alfa'], difficulty: 'auto' });
  let aq = auto.question;
  const levels = [];
  for (let i = 0; i < 6; i++) { levels.push(aq.d); const body = await ok(sendAnswer(client, aq, true, { advance: true })); aq = body.question; }
  levels.push(aq.d);
  assert.deepEqual(levels, [3, 3, 3, 3, 3, 4, 4]);
});

test('De 1.º a 4.º ni la Automática ni la Supervivencia suben a Experto, pero sí se puede elegir', async (t) => {
  const { client } = await setup(t, { grade: 4 });
  const play = async (mode, difficulty, n) => {
    const { question } = await startGame(client, { mode, packIds: ['alfa', 'beta'], difficulty });
    const ds = [question.d];
    const changes = [];
    let q = question;
    for (let i = 0; i < n; i++) {
      const body = await ok(sendAnswer(client, q, true, { advance: true }));
      changes.push(body.result.difficultyChange);
      q = body.question;
      ds.push(q.d);
    }
    await ok(client.post('/api/games/current/finish'));
    return { ds, changes };
  };
  const auto = await play('timeattack', 'auto', 12);
  assert.deepEqual(auto.ds, [2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
  assert.equal(auto.changes.filter((c) => c === 1).length, 1, 'solo se anuncia la subida a Difícil');
  assert.equal(Math.max(...(await play('survival', 'auto', 16)).ds), 3);
  assert.equal(Math.max(...(await play('survival', 1, 16)).ds), 3);
  assert.deepEqual([...new Set((await play('survival', 4, 6)).ds)], [4], 'elegido a mano, sí');
});

test('Campaña en Experto: niveles normales de d = 4; el jefe solo entra en Experto si se eligió Experto', async (t) => {
  const { srv, client, id } = await setup(t, { grade: 6 });
  const level = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 1, difficulty: 4 });
  assert.deepEqual([level.game.difficulty, level.question.d], [4, 4]);
  const { end } = await playToEnd(client, level.question);
  assert.ok(end.summary.answers.every((a) => a.d === 4));
  assert.equal(end.summary.stars, 3);

  const insert = srv.db.prepare(`INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at)
    VALUES (?, 'alfa', ?, 1, 500, 5, 1, ?, ?) ON CONFLICT DO NOTHING`);
  for (let lv = 2; lv <= 9; lv++) insert.run(id, lv, srv.ctx.now(), srv.ctx.now());
  const bossDs = async (difficulty) => {
    const boss = await startGame(client, { mode: 'adventure', packId: 'alfa', level: 10, difficulty });
    assert.equal(boss.game.adventure.boss, true);
    const { end: bossEnd } = await playToEnd(client, boss.question);
    return bossEnd.summary.answers.map((a) => a.d);
  };
  assert.deepEqual(await bossDs(4), [3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4], 'jefe en Experto: 3 → 4 → 4');
  assert.deepEqual(await bossDs(3), [2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3], 'jefe en Difícil: no hay preguntas de Experto');
  assert.deepEqual(await bossDs('auto'), [2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3], 'jefe en Automática con 6.º: igual que Difícil');
});

test('Repaso con fallos de Experto y prueba del día en Experto', async (t) => {
  const { client } = await setup(t);
  const created = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 4 });
  const { questions } = await playToEnd(client, created.question, (n) => n > 3); // falla las 3 primeras
  const failed = questions.slice(0, 3).map((q) => q.id);
  const review = await ok(client.get('/api/review'));
  assert.equal(review.pending, 3);
  const rv = await startGame(client, { mode: 'review' });
  assert.equal(rv.question.d, 4);
  assert.equal(rv.question.timeLimitMs, EXPERT_MS);
  const { end } = await playToEnd(client, rv.question);
  assert.deepEqual(end.summary.answers.map((a) => a.id).sort(), [...failed].sort());

  const trial = await startGame(client, { mode: 'classic', packIds: ['gamma'], difficulty: 4, trial: true });
  assert.deepEqual([trial.game.trial, trial.question.d, trial.question.packId], [true, 4, 'gamma']);
});

test('Reto diario: sigue igual para todos (4 fáciles, 3 medias y 3 difíciles), sin preguntas de Experto', async (t) => {
  const { srv, client } = await setup(t);
  await ok(client.patch('/api/me/settings', { difficulty: 4 }));
  const daily = await startGame(client, { mode: 'daily', difficulty: 4 });
  const { end } = await playToEnd(client, daily.question);
  assert.deepEqual(end.summary.answers.map((a) => a.d), [1, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  assert.ok(srv.services.dailyChallenge.questionsFor().every((q) => q.d <= 3));
});

test('validación: Experto (4) vale en todos los modos que eligen dificultad; 5, 0 y "4" no', async (t) => {
  const { client } = await setup(t);
  for (const bad of [5, 0, '4', 4.5, 'experto']) {
    assert.equal((await fails(client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: bad }), 400, 'validation')).details.field, 'difficulty', String(bad));
  }
  assert.equal((await fails(client.patch('/api/me/settings', { difficulty: 5 }), 400, 'validation')).details.field, 'difficulty');
  assert.equal((await ok(client.patch('/api/me/settings', { difficulty: 4 }))).settings.difficulty, 4);
  for (const mode of ['classic', 'timeattack', 'survival']) {
    const game = await startGame(client, { mode, packIds: ['beta'], difficulty: 4 });
    assert.deepEqual([game.game.difficulty, game.question.d], [4, 4], mode);
    await ok(client.post('/api/games/current/abandon'));
  }
  const overview = await ok(client.get('/api/games/overview'));
  assert.equal(overview.preferences.difficulty, 4);
});

test('contenido real: una partida guardada con preguntas de antes de Experto sigue tras reiniciar el servidor', async (t) => {
  const CONTENT_DIR = fileURLToPath(new URL('../../content/', import.meta.url));
  const root = mkdtempSync(join(tmpdir(), 'tg-experto-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = { CONTENT_DIR, DATA_DIR: join(root, 'data') };
  // Oráculo con el contenido real: la opción servida que coincide con la correcta del planeta.
  const correctFor = (srv, question) => {
    const q = srv.services.questions.getQuestion(question.id);
    return q.t === 'truefalse' ? q.a : question.options.indexOf(q.o[q.a]);
  };

  const first = await startTestServer({ config });
  installFakeClock(first.ctx);
  const ana = await first.registerUser({ username: 'AnaDeAntes', grade: 4 });
  assert.equal(first.services.packs.list().length, 22);
  // Fallos guardados ANTES de que existiera Experto (ids de entonces: d 1-3, del 001 al 030).
  const oldIds = ['mates-1-001', 'mates-2-017', 'lengua-3-024', 'naturaleza-2-030'];
  for (const questionId of oldIds) {
    const [packId, d] = questionId.split('-');
    first.services.activity.recordAnswer({ userId: ana.id, questionId, packId, difficulty: Number(d), correct: false, ms: 3000, mode: 'classic' });
  }
  const created = await startGame(ana.client, { mode: 'review' });
  assert.equal(created.game.total, 4);
  const firstAnswer = await ok(ana.client.post('/api/games/current/answer', { seq: created.question.seq, answer: correctFor(first, created.question), advance: true }));
  assert.equal(firstAnswer.result.correct, true);
  await first.close();

  // Mismo DATA_DIR, servidor nuevo: la partida a medias se reanuda y se termina.
  const second = await startTestServer({ config });
  t.after(() => second.close());
  const client = await second.login('AnaDeAntes');
  const current = await ok(client.get('/api/games/current'));
  assert.equal(current.game.id, created.game.id);
  assert.equal(current.game.answered, 1);
  let q = current.question;
  let body;
  do {
    assert.ok(oldIds.includes(q.id));
    body = await ok(client.post('/api/games/current/answer', { seq: q.seq, answer: correctFor(second, q), advance: true }));
    q = body.question;
  } while (!body.finished);
  assert.equal(body.summary.correct, 4);
  assert.deepEqual(body.summary.answers.map((a) => a.id).sort(), [...oldIds].sort());
  // Y una partida nueva con el contenido real en Experto.
  const expert = await startGame(client, { mode: 'classic', packIds: ['mates'], difficulty: 4 });
  assert.match(expert.question.id, /^mates-4-\d{3}$/);
});
