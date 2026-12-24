// Escalera estelar: lo que se arregló tras las pruebas de juego (docs/ESCALERA.md §9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS_BY_ID } from '../../server/data/missions.js';
import { startTestServer } from '../helpers.js';
import { newTeacher } from '../clases-kit.js';
import { customQuestions, newPack } from '../paquetes-kit.js';
import { fails, ok } from '../solo-kit.js';
import { CURRENT, LEAVE, climb, confirm, ladderSetup, startLadder } from '../escalera-kit.js';

const tiers = (plan) => [plan[0], plan[5], plan[10]];

async function classroom(t, grade) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await newTeacher(srv);
  const pupil = await srv.registerUser({ grade });
  const set = (patch) => ok(teacher.client.patch('/api/teacher/control', patch));
  return { srv, teacher, pupil, set };
}

test('ladderCount solo cuenta las dificultades encendidas: avisa de lo mismo que luego dice «empezar»', async (t) => {
  const { teacher, set } = await classroom(t, 3);
  const mix = await newPack(teacher, { name: 'Mezcla', questions: [...customQuestions(10), ...customQuestions(5, { d: 2, from: 11 })] });
  const count = async () => (await ok(teacher.client.get('/api/packs'))).teacherPacks.find((pack) => pack.name === 'Mezcla').ladderCount;
  assert.equal(await count(), 15);
  await startLadder(teacher.client, { packIds: [mix.packId], difficulty: 1 });
  await ok(teacher.client.post('/api/games/current/abandon', LEAVE));

  await set({ difficulties: { 2: false } });
  assert.equal(await count(), 10, 'con Media apagada, sus 5 preguntas de Media no se pueden servir');
  const few = await fails(teacher.client.post('/api/games', { mode: 'ladder', packIds: [mix.packId], difficulty: 1 }), 409, 'conflict');
  assert.deepEqual([few.details.reason, few.details.available], ['ladder_few_questions', await count()], 'el recuento previo y el de empezar coinciden');

  await set({ difficulties: { 2: true } });
  assert.equal(await count(), 15);
});

test('Automática con su nivel de salida apagado: juega el plan de la tabla a la que baja, el mismo que eligiéndola a mano', async (t) => {
  for (const [grade, off, table, plan] of [[5, 3, 2, [2, 2, 4]], [3, 2, 1, [1, 1, 3]], [6, 3, 2, [2, 2, 4]]]) {
    const { pupil, set } = await classroom(t, grade);
    await set({ difficulties: { [off]: false } });
    const planOf = async (difficulty) => {
      const started = await startLadder(pupil.client, { difficulty });
      await ok(pupil.client.post('/api/games/current/abandon', LEAVE));
      return [started.game.ladder.table, tiers(started.game.ladder.plan)];
    };
    assert.deepEqual(await planOf('auto'), [table, plan], `curso ${grade}, sin la dificultad ${off}`);
    assert.deepEqual(await planOf(table), [table, plan], 'a mano, lo mismo: nadie juega más difícil por el mismo premio');
  }
  // sin nada apagado, la Automática no cambia (5.º: Difícil, Experto, Experto)
  const { pupil } = await classroom(t, 5);
  const started = await startLadder(pupil.client, { difficulty: 'auto' });
  assert.deepEqual([started.game.ladder.table, tiers(started.game.ladder.plan)], [3, [3, 4, 4]]);
});

test('«Juega N partidas»: una Escalera cuenta desde el primer peldaño subido, no con un solo toque fallado', async (t) => {
  const played = MISSIONS_BY_ID.get('d-partidas-3').events.game_end;
  assert.ok(!played({ mode: 'ladder', total: 1, correct: 0 }));
  assert.ok(played({ mode: 'ladder', total: 2, correct: 1 }));
  assert.ok(played({ mode: 'ladder', total: 1, correct: 1 }), 'un peldaño y plantarse');
  assert.ok(played({ mode: 'classic', total: 10, correct: 0 }), 'los demás modos, como siempre');
  assert.ok(played({ mode: 'survival', total: 1, correct: 0 }));
  assert.ok(MISSIONS_BY_ID.get('w-partidas-20').events.game_end({ mode: 'ladder', total: 3, correct: 2 }));
  assert.ok(!MISSIONS_BY_ID.get('w-partidas-20').events.game_end({ mode: 'ladder', total: 1, correct: 0 }));

  const { srv, client, id } = await ladderSetup(t);
  const { day } = srv.services.missions.list(id);
  srv.db.prepare("DELETE FROM missions_state WHERE user_id = ? AND period = 'daily'").run(id);
  srv.db.prepare('INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, target) VALUES (?, ?, ?, ?, ?, ?)').run(id, 'daily', day, 'd-partidas-3', 0, 3);
  const mission = async () => (await ok(client.get('/api/missions'))).daily.missions.find((m) => m.id === 'd-partidas-3');
  for (let n = 0; n < 5; n++) {
    const end = await confirm(client, (await startLadder(client, { difficulty: 1 })).question, false);
    assert.deepEqual([end.finished, end.summary.ladder.step], [true, 0]);
  }
  assert.deepEqual([(await mission()).progress, (await mission()).completed], [0, false], 'cinco partidas de un toque fallado no avanzan la misión');
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND mode = 'ladder'").get(id).n, 5, 'pero siguen en el historial y las estadísticas');
  const one = await climb(client, await startLadder(client, { difficulty: 1 }), 1);
  await ok(client.post('/api/games/current/finish', { gameId: one.game.id }));
  assert.equal((await mission()).progress, 1, 'con un peldaño subido ya cuenta');
  assert.equal((await ok(client.get(CURRENT))).game, null);
});

test('pensar mucho rato no dispara el «tiempo medio» de las estadísticas: cada respuesta entra, como mucho, con el tiempo de una partida con reloj', async (t) => {
  const { srv, clock, client, id } = await ladderSetup(t);
  const started = await startLadder(client, { difficulty: 1 });
  clock.advance(8 * 60_000);                       // ocho minutos pensando la primera (aquí no hay reloj)
  const first = await confirm(client, started.question, true);
  assert.ok(first.result.correct);
  const totalMs = () => srv.db.prepare('SELECT COALESCE(SUM(total_ms), 0) AS n FROM answer_stats WHERE user_id = ?').get(id).n;
  assert.equal(totalMs(), 25_000, 'una pregunta fácil tiene 25 segundos en una partida con reloj');
  const second = await ok(client.post('/api/games/current/next', { gameId: started.game.id }));
  clock.advance(4000);
  await confirm(client, second.question, true);
  assert.equal(totalMs(), 29_000, 'una respuesta rápida entra con su tiempo de verdad');
});

test('las jugadas con el `gameId` de una partida que ya no es la que hay en marcha no tocan la nueva', async (t) => {
  const { client } = await ladderSetup(t);
  const old = await climb(client, await startLadder(client, { difficulty: 1 }), 3, { ask: true });
  await ok(client.post('/api/games/current/abandon', LEAVE));
  const fresh = await climb(client, await startLadder(client, { difficulty: 1 }), 6, { ask: true });
  const stale = { gameId: old.game.id };
  for (const [path, body] of [
    ['/api/games/current/finish', stale], ['/api/games/current/abandon', { ...stale, ...LEAVE }], ['/api/games/current/next', stale],
    ['/api/games/current/answer', { ...stale, seq: fresh.question.seq, answer: 0 }], ['/api/games/current/lifeline', { ...stale, seq: fresh.question.seq, lifeline: 'half' }],
  ]) {
    const error = await fails(client.post(path, body), 409, 'conflict');
    assert.equal(error.details.reason, 'not_current', path);
  }
  const now = await ok(client.get(CURRENT));
  assert.deepEqual([now.game.id, now.game.ladder.step, now.game.phase, now.game.ladder.lifelines.half], [fresh.game.id, 6, 'question', true], 'la partida nueva sigue intacta');
});
