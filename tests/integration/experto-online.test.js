// Dificultad Experto (d = 4, decisión del dueño) en el juego online: sala privada y modo clase en Experto
// (preguntas, puntos ×2,5, recompensas, historial e informe del profe), y la Automática de sala sin Experto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY } from '../../shared/constants.js';
import { answer, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

test('sala privada en Experto: todas las preguntas de d = 4, puntos ×2,5 y premios de Experto', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 200 } }); // 10 «segundos» = 2 s por pregunta
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player({ grade: 2 }), await srv.player({ grade: 2 })];
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10, powerups: false, difficulty: 4 });
  const lobby = await waitRoom(ana.ws, (room) => room.players.length === 2);
  assert.equal(lobby.room.config.difficulty, 4);

  // Un invitado de la sala no puede cambiarla; el anfitrión sí, y 5 no vale.
  beto.ws.send({ t: 'room_config', config: { difficulty: 3 } });
  await waitError(beto.ws, 'not_host');
  ana.ws.send({ t: 'room_config', config: { difficulty: 5 } });
  await waitError(ana.ws, 'validation');

  await readyAndStart(ana, [beto]);
  const countdown = await waitPhase(ana.ws, 'countdown');
  assert.equal(countdown.room.difficulty, 4, 'con niños de 2.º, Experto si el anfitrión lo elige');
  const q0 = await waitPhase(ana.ws, 'question', 0);
  assert.equal(q0.room.round.question.d, 4);
  answer(ana.ws, q0, true);
  answer(beto.ws, await waitPhase(beto.ws, 'question', 0), false);
  const reveal = await waitRoom(ana.ws, (room) => room.phase === 'reveal' && room.round.index === 0);
  const mine = reveal.room.round.reveal.results.find((r) => r.playerId === 'p1');
  // Primer acierto: entre 250 (sin tiempo) y 375 (al instante); en Difícil el máximo sería 300.
  assert.ok(mine.points > 300 && mine.points <= 375, `puntos de Experto: ${mine.points}`);

  const finals = await playMatch([ana, beto], (index, i) => i === 0, 1);
  const { results } = finals[0].room;
  assert.equal(results.questionsPlayed, 5);
  assert.equal(results.ranking[0].correctCount, 5);
  const outcome = finals[0].you.outcome;
  assert.ok(outcome.rewards.coins >= 5 * Math.round(ECONOMY.coinsPerCorrect * 2.5) + ECONOMY.coinsOnlinePlay + ECONOMY.coinsOnlineWin);
  assert.ok(outcome.rewards.xp >= 5 * ECONOMY.xpPerCorrect * 2.5);
  // Las estadísticas de Ana guardan sus 5 respuestas (y aciertos) como Experto: las 5 preguntas eran de d = 4.
  const stats = (await ana.client.get('/api/stats')).body;
  assert.deepEqual(stats.byDifficulty.map((d) => [d.difficulty, d.answers, d.correct]), [[1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 5, 5]]);
  // Y el historial de partidas online dice Experto.
  const history = (await ana.client.get('/api/online/history')).body;
  assert.equal(history.matches[0].difficulty, 4);
});

test('Automática en una sala: por el curso medio, nunca Experto', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player({ grade: 6 }), await srv.player({ grade: 6 })];
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10, powerups: false, difficulty: 'auto' });
  await readyAndStart(ana, [beto]);
  const countdown = await waitPhase(ana.ws, 'countdown');
  assert.equal(countdown.room.difficulty, 3);
});

test('modo clase en Experto: el profe lo elige, los alumnos juegan preguntas de d = 4 y el informe lo dice', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 150 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true, username: 'ProfeExperta' });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, difficulty: 4, title: 'Reto de Experto' } });
  const lobby = await waitRoom(teacher.ws, (room) => room.phase === 'lobby');
  assert.equal(lobby.room.config.difficulty, 4);
  const { code } = lobby.room;

  // El profe puede cambiarla en el vestíbulo (y volver a Experto).
  teacher.ws.send({ t: 'room_config', config: { difficulty: 2 } });
  await waitRoom(teacher.ws, (room) => room.config.difficulty === 2);
  teacher.ws.send({ t: 'room_config', config: { difficulty: 4 } });
  await waitRoom(teacher.ws, (room) => room.config.difficulty === 4);

  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name: 'Leo' });
  await waitRoom(guest.ws, (room) => room.code === code);
  const nora = await srv.player({ username: 'NoraExperta', grade: 1 });
  nora.ws.send({ t: 'room_join', code });
  await waitRoom(teacher.ws, (room) => room.players.length === 2);

  teacher.ws.send({ t: 'room_start' });
  const countdown = await waitPhase(teacher.ws, 'countdown');
  assert.equal(countdown.room.difficulty, 4);
  const students = [guest, nora];
  const finals = await playMatch(students, (index, i) => (i === 0 ? true : index % 2 === 0));
  assert.equal(finals[0].room.results.questionsPlayed, 5);
  const teacherFinal = await waitPhase(teacher.ws, 'finished');
  const reportId = teacherFinal.you.reportId;
  assert.ok(Number.isInteger(reportId));
  const report = (await teacher.client.get(`/api/class-reports/${reportId}`)).body.report;
  assert.equal(report.difficulty, 4);
  assert.equal(report.summary.questions, 5);
  const csv = await teacher.client.get(`/api/class-reports/${reportId}/csv`);
  assert.equal(csv.status, 200);
  // Los aciertos de la alumna con cuenta cuentan como Experto en sus estadísticas.
  const st = (await nora.client.get('/api/stats')).body;
  assert.equal(st.byDifficulty.find((d) => d.difficulty === 4).answers, 5);
});
