// Salas privadas con varios clientes WebSocket reales: partida completa, sala de espera,
// reconexión, traspaso de anfitrión, expulsión, comodines, emotes y limpieza de memoria.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY, EMOTES, POWERUP_LIMITS, QUICK_PHRASES, pointsForAnswer } from '../../shared/constants.js';
import { correctAnswerFor } from '../helpers.js';
import { answer, assertNoLeaks, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

const tick = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('sala privada: partida completa de 3 jugadores', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const [ana, beto, caro] = [await srv.player({ grade: 3 }), await srv.player({ grade: 4 }), await srv.player({ grade: 3 })];
  assert.deepEqual(ana.session.room, null);
  assert.equal(ana.session.canQuick, true);

  const code = await privateRoom(ana, [beto, caro], { questionCount: 5, seconds: 10, powerups: false });
  assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/);
  const lobby = await waitRoom(ana.ws, (room) => room.players.length === 3);
  assert.equal(lobby.room.phase, 'lobby');
  assert.equal(lobby.room.mode, 'private');
  assert.equal(lobby.room.hostId, 'p1');
  assert.deepEqual(lobby.room.players.map((p) => [p.id, p.name, p.isHost, p.isGuest, p.connected]), [
    ['p1', ana.username, true, false, true], ['p2', beto.username, false, false, true], ['p3', caro.username, false, false, true],
  ]);
  assert.deepEqual(lobby.room.config.packs.map((p) => p.id), ['alfa', 'beta']);
  assert.equal(lobby.you.isHost, true);

  // No se puede empezar hasta que todos estén listos (salvo que el anfitrión lo fuerce).
  ana.ws.send({ t: 'room_start' });
  const notReady = await waitError(ana.ws, 'not_ready');
  assert.deepEqual(notReady.details.players, ['p2', 'p3']);
  beto.ws.send({ t: 'room_start' });
  await waitError(beto.ws, 'not_host');

  await readyAndStart(ana, [beto, caro]);
  const countdown = await waitPhase(caro.ws, 'countdown');
  assert.equal(countdown.room.round, null);
  assert.equal(countdown.room.difficulty, 2, 'dificultad automática = media de los cursos (3.º-4.º)');
  assert.equal(countdown.room.phaseEndsAt - countdown.room.phaseStartedAt, srv.online.timings.countdownMs);

  // Ana acierta todo, Beto alterna y Caro falla todo.
  const finals = await playMatch([ana, beto, caro], (index, i) => (i === 0 ? true : i === 1 ? index % 2 === 0 : false));
  const { results } = finals[0].room;
  assert.equal(results.ended, 'completed');
  assert.equal(results.questionsPlayed, 5);
  assert.deepEqual(results.ranking.map((line) => [line.place, line.name, line.correctCount]), [[1, ana.username, 5], [2, beto.username, 3], [3, caro.username, 0]]);
  assert.deepEqual(results.podium, ['p1', 'p2', 'p3']);
  assert.ok(results.ranking[0].score > results.ranking[1].score && results.ranking[1].score > 0);
  assert.equal(results.ranking[2].score, 0);
  for (const final of finals) assert.deepEqual(final.room.results, results, 'todos ven los mismos resultados');

  // Recompensas por jugador (rewards.grant) y registro en activity.
  const [first, second, third] = finals.map((final) => final.you.outcome);
  assert.deepEqual([first.place, first.won, second.won, third.won], [1, true, false, false]);
  const perCorrect = Math.round(ECONOMY.coinsPerCorrect * 1.5);
  assert.ok(first.rewards.coins >= 5 * perCorrect + ECONOMY.coinsOnlinePlay + ECONOMY.coinsOnlineWin);
  assert.ok(first.rewards.xp >= 5 * ECONOMY.xpPerCorrect * 1.5 + ECONOMY.xpGameCompleted);
  assert.equal(first.wallet.coins, srv.services.users.getWallet(ana.id).coins);
  assert.equal(first.trophies, null, 'las salas privadas no dan trofeos');
  assert.ok(third.rewards.coins >= ECONOMY.coinsOnlinePlay && third.rewards.coins < first.rewards.coins);
  const counters = srv.services.activity.getCounters(ana.id);
  assert.deepEqual([counters.answers, counters.correct, counters.online_games, counters.online_wins, counters['games:private']], [5, 5, 1, 1, 1]);
  assert.equal(srv.services.activity.getCounters(caro.id).online_wins ?? 0, 0);
  const history = srv.db.prepare("SELECT mode, online, correct, total, place, players, won FROM game_history WHERE user_id = ?").get(beto.id);
  assert.deepEqual(history, { mode: 'private', online: 1, correct: 3, total: 5, place: 2, players: 3, won: 0 });

  // Historial de partidas online por REST.
  const { body } = await ana.client.get('/api/online/history');
  assert.equal(body.matches.length, 1);
  assert.deepEqual([body.matches[0].mode, body.matches[0].roomCode, body.matches[0].place, body.matches[0].won, body.matches[0].playerCount, body.matches[0].questionCount], ['private', code, 1, true, 3, 5]);
  assert.deepEqual(body.matches[0].ranking.map((line) => line.name), [ana.username, beto.username, caro.username]);

  // Ninguna instantánea ha filtrado respuestas antes de tiempo.
  for (const [i, p] of [ana, beto, caro].entries()) assertNoLeaks(p.ws.messages, `p${i + 1}`);

  // Revancha: el anfitrión devuelve la sala a la espera con los marcadores a cero.
  beto.ws.send({ t: 'room_again' });
  await waitError(beto.ws, 'not_host');
  ana.ws.send({ t: 'room_again' });
  const again = await waitPhase(beto.ws, 'lobby');
  assert.deepEqual(again.room.players.map((p) => [p.score, p.ready]), [[0, false], [0, false], [0, false]]);
  assert.equal(again.room.results, null);
});

test('sala privada: revelación con solución, puntos, explicación y distribución; clasificación parcial', async (t) => {
  const srv = await startOnlineServer({ timings: { revealMs: 150, scoreboardMs: 100 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10, difficulty: 2, powerups: false });
  await readyAndStart(ana, [beto]);

  const q0 = await waitPhase(ana.ws, 'question', 0);
  const { round } = q0.room;
  assert.equal(round.total, 5);
  assert.equal(round.durationMs, 10 * srv.online.timings.secondMs);
  assert.equal(round.endsAt - round.startedAt, round.durationMs);
  assert.ok(Math.abs(q0.now - round.startedAt) < 100, 'las marcas de tiempo son del reloj del servidor');
  assert.equal(q0.you.deadline, round.endsAt);

  answer(ana.ws, q0, true);
  const ack = await ana.ws.waitFor('answer_ack');
  assert.deepEqual(Object.keys(ack).sort(), ['answer', 'index', 'ms', 't'], 'la confirmación no dice si has acertado');
  const notice = await beto.ws.waitFor('answered');
  assert.deepEqual(notice, { t: 'answered', index: 0, playerId: 'p1', answeredCount: 1, playerCount: 2 });
  ana.ws.send({ t: 'answer', index: 0, answer: 0 });
  await waitError(ana.ws, 'already_answered');
  beto.ws.send({ t: 'answer', index: 3, answer: 0 });
  await waitError(beto.ws, 'stale_question');
  beto.ws.send({ t: 'answer', index: 0, answer: 9 });
  await waitError(beto.ws, 'validation');
  beto.ws.send({ t: 'answer', index: 0, answer: round.question.t === 'truefalse' ? 2 : true });
  await waitError(beto.ws, 'validation');
  answer(beto.ws, await waitPhase(beto.ws, 'question', 0), false);

  // Al contestar todos se revela sin esperar al reloj.
  const reveal = await waitPhase(beto.ws, 'reveal', 0);
  const shown = reveal.room.round.reveal;
  assert.equal(shown.correctAnswer, correctAnswerFor(round.question));
  assert.match(shown.explanation, /^Explicación de la pregunta/);
  const [mine, theirs] = [shown.results.find((r) => r.playerId === 'p2'), shown.results.find((r) => r.playerId === 'p1')];
  assert.deepEqual([mine.correct, mine.points, mine.streak], [false, 0, 0]);
  assert.equal(theirs.correct, true);
  assert.equal(theirs.points, pointsForAnswer({ difficulty: round.question.d, remainingRatio: 1 - theirs.ms / round.durationMs, streak: 1 }));
  assert.equal(theirs.answer, shown.correctAnswer);
  const votes = Array.isArray(shown.distribution.counts) ? shown.distribution.counts.reduce((a, b) => a + b, 0) : shown.distribution.counts.true + shown.distribution.counts.false;
  assert.deepEqual([votes, shown.distribution.none], [2, 0]);
  assert.deepEqual(reveal.room.players.map((p) => [p.id, p.score, p.lastPoints, p.place]), [['p1', theirs.points, theirs.points, 1], ['p2', 0, 0, 2]]);
  assert.equal(reveal.room.phaseEndsAt - reveal.room.phaseStartedAt, 150);

  const board = await waitPhase(ana.ws, 'scoreboard', 0);
  assert.equal(board.room.phaseDurationMs, 100);
  assert.equal(board.room.players[0].score, theirs.points);

  // Segunda pregunta: nadie contesta y la cierra el reloj del servidor.
  const q1 = await waitPhase(ana.ws, 'question', 1);
  ana.ws.send({ t: 'answer', index: 0, answer: 0 });
  await waitError(ana.ws, 'stale_question');
  const timeout = await waitPhase(ana.ws, 'reveal', 1);
  assert.ok(timeout.now >= q1.room.round.endsAt, 'la pregunta dura hasta su hora límite');
  assert.deepEqual(timeout.room.round.reveal.results.map((r) => [r.answer, r.correct, r.points, r.ms]), [[null, false, 0, null], [null, false, 0, null]]);
  assert.equal(timeout.room.round.reveal.distribution.none, 2);
  ana.ws.send({ t: 'answer', index: 1, answer: 0 });
  await waitError(ana.ws, 'wrong_phase');
});

test('sala privada: configuración, validación y permisos de anfitrión', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  const code = await privateRoom(ana, [beto]);

  ana.ws.send({ t: 'room_config', config: { questionCount: 7, seconds: 15, difficulty: 1, teams: true, teamCount: 2, powerups: false } });
  const changed = await waitRoom(beto.ws, (room) => room.config.questionCount === 7);
  assert.deepEqual([changed.room.config.seconds, changed.room.config.difficulty, changed.room.config.teams, changed.room.config.powerups], [15, 1, true, false]);
  beto.ws.send({ t: 'room_config', config: { questionCount: 5 } });
  await waitError(beto.ws, 'not_host');
  for (const bad of [{ questionCount: 3 }, { seconds: 99 }, { packIds: ['gamma'] }, { packIds: 'alfa' }, 'x', null]) {
    ana.ws.send({ t: 'room_config', config: bad });
    const error = await ana.ws.waitFor('error');
    assert.ok(['validation', 'locked'].includes(error.code), JSON.stringify(bad));
  }

  // Mensajes mal formados: nunca tumban nada, siempre devuelven un error con código.
  for (const [msg, expected] of [
    [{ t: 'room_join', code: 'nope' }, 'validation'], [{ t: 'room_join', code: 'ZZZZZ' }, 'room_not_found'], [{ t: 'room_join' }, 'validation'],
    [{ t: 'room_create', mode: 'quick' }, 'validation'], [{ t: 'room_kick', playerId: 'p9' }, 'not_found'], [{ t: 'room_kick' }, 'validation'],
    [{ t: 'room_ready', ready: 'si' }, 'validation'], [{ t: 'answer', index: 0, answer: 1 }, 'wrong_phase'], [{ t: 'answer', index: 'a' }, 'validation'],
    [{ t: 'powerup', index: 0, id: 'shield' }, 'validation'], [{ t: 'emote', i: 99 }, 'validation'], [{ t: 'emote', kind: 'texto', i: 0 }, 'validation'],
    [{ t: 'host_next' }, 'wrong_phase'], [{ t: 'invite_send', userId: 'x' }, 'validation'], [{ t: 'invite_reply', inviteId: 'nada', accept: true }, 'invite_expired'],
    [{ t: 'room_host', playerId: 'p7' }, 'not_found'], [{ t: 'room_again' }, 'wrong_phase'],
  ]) {
    ana.ws.send(msg);
    const error = await ana.ws.waitFor('error');
    assert.equal(error.code, expected, JSON.stringify(msg));
    assert.equal(error.re, msg.t);
  }

  // Equipos: al empezar se reparten solos y la puntuación del equipo es la media de sus miembros.
  const caro = await srv.player();
  const dani = await srv.player();
  for (const p of [caro, dani]) {
    p.ws.send({ t: 'room_join', code });
    await waitRoom(p.ws, (room) => room.code === code);
  }
  await readyAndStart(ana, [beto, caro, dani]);
  const finals = await playMatch([ana, beto, caro, dani], (index, i) => i < 2);
  const { teams, ranking, winnerTeam } = finals[0].room.results;
  assert.deepEqual(teams.map((team) => team.members), [2, 2], 'reparto equilibrado');
  for (const team of teams) {
    const members = finals[0].room.players.filter((p) => p.team === team.id);
    assert.equal(team.score, Math.round(members.reduce((sum, p) => sum + p.score, 0) / members.length));
  }
  assert.equal(teams.find((team) => team.place === 1).id, winnerTeam);
  const winners = ranking.filter((line) => line.team === winnerTeam).map((line) => line.playerId);
  for (const [i, final] of finals.entries()) assert.equal(final.you.outcome.won, winners.includes(`p${i + 1}`), 'gana todo el equipo ganador');
});

test('sala privada: reconexión a mitad de pregunta recuperando sitio, puntos y pregunta', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 150, reconnectGraceMs: 2000, disconnectHoldMs: 1000 } });
  t.after(() => srv.close());
  const [ana, beto, caro] = [await srv.player(), await srv.player(), await srv.player()];
  await privateRoom(ana, [beto, caro], { questionCount: 5, seconds: 10, powerups: false });
  await readyAndStart(ana, [beto, caro]);

  // Pregunta 0: Caro acierta (tendrá puntos que conservar).
  const first = await Promise.all([ana, beto, caro].map((p) => waitPhase(p.ws, 'question', 0)));
  first.forEach((snapshot, i) => answer([ana, beto, caro][i].ws, snapshot, true));
  const reveal0 = await waitPhase(caro.ws, 'reveal', 0);
  const caroScore = reveal0.room.players.find((p) => p.id === 'p3').score;
  assert.ok(caroScore > 0);

  // Pregunta 1: Caro contesta y se le cae la conexión; Ana contesta; Beto todavía no.
  const q1 = await waitPhase(caro.ws, 'question', 1);
  answer(caro.ws, q1, true);
  const caroAnswer = (await caro.ws.waitFor('answer_ack', { where: (m) => m.index === 1 })).answer;
  ana.ws.drain();
  await caro.ws.close();
  const gone = await waitRoom(ana.ws, (room) => room.players[2].connected === false);
  assert.equal(gone.room.phase, 'question');
  assert.equal(gone.room.players[2].answered, true);
  answer(ana.ws, gone, true);

  // Vuelve con una conexión nueva (misma sesión): el servidor le devuelve su sitio sin pedirlo.
  const back = await srv.connectWs({ client: caro.client });
  const session = await back.waitFor('session');
  assert.deepEqual(session.room, { code: gone.room.code, mode: 'private', phase: 'question', role: 'player', here: true });
  const resumed = await waitRoom(back);
  assert.equal(resumed.room.phase, 'question');
  assert.equal(resumed.room.round.index, 1);
  assert.deepEqual(resumed.room.round.question, q1.room.round.question, 'recupera la pregunta en curso');
  assert.equal(resumed.room.round.endsAt, q1.room.round.endsAt, 'con la misma hora límite');
  assert.deepEqual([resumed.you.id, resumed.you.answered, resumed.you.answer], ['p3', true, caroAnswer]);
  assert.equal(resumed.room.players[2].score, caroScore, 'y su puntuación');
  assert.equal(resumed.room.players[2].connected, true);
  back.send({ t: 'answer', index: 1, answer: caroAnswer });
  await waitError(back, 'already_answered');

  // Beto se cae SIN contestar y vuelve a tiempo para hacerlo.
  ana.ws.drain();
  await beto.ws.close();
  await waitRoom(ana.ws, (room) => room.players[1].connected === false);
  const betoBack = await srv.connectWs({ client: beto.client });
  const betoResumed = await waitRoom(betoBack);
  assert.deepEqual([betoResumed.room.phase, betoResumed.room.round.index, betoResumed.you.answered], ['question', 1, false]);
  answer(betoBack, betoResumed, true);
  const reveal1 = await waitPhase(back, 'reveal', 1);
  assert.deepEqual(reveal1.room.round.reveal.results.map((r) => r.correct), [true, true, true]);
  assert.ok(reveal1.room.players[2].score > caroScore);

  // Termina la partida con las conexiones nuevas.
  caro.ws = back;
  beto.ws = betoBack;
  const finals = await playMatch([ana, beto, caro].map((p) => ({ ws: p.ws })), () => true, 2);
  assert.equal(finals[2].you.outcome.rewards.xp > 0, true);
  assertNoLeaks(back.messages, 'p3');
});

test('sala privada: quien no vuelve a tiempo pierde el sitio y una conexión nueva sustituye a la vieja', async (t) => {
  const srv = await startOnlineServer({ timings: { reconnectGraceMs: 120, secondMs: 100 } });
  t.after(() => srv.close());
  const [ana, beto, caro] = [await srv.player(), await srv.player(), await srv.player()];
  const code = await privateRoom(ana, [beto, caro], { questionCount: 5, seconds: 10 });

  // Otra pestaña de Beto entra en la misma sala: se queda con el sitio y la vieja recibe el aviso.
  const second = await srv.connectWs({ client: beto.client });
  const session = await second.waitFor('session');
  assert.deepEqual(session.room, { code, mode: 'private', phase: 'lobby', role: 'player', here: false }, 'el asiento lo tiene la otra pestaña');
  second.send({ t: 'room_ready', ready: true });
  await waitError(second, 'not_in_room');
  second.send({ t: 'room_resume' });
  await waitRoom(second, (room) => room.code === code);
  assert.deepEqual(await beto.ws.waitFor('room_left'), { t: 'room_left', code, reason: 'replaced' });
  beto.ws.send({ t: 'room_ready', ready: true });
  await waitError(beto.ws, 'not_in_room');
  assert.equal((await waitRoom(ana.ws, (room) => room.players.length === 3)).room.players.length, 3, 'sigue habiendo un solo Beto');

  // En espera: Caro se desconecta y, pasado el tiempo de gracia, desaparece de la sala.
  ana.ws.drain();
  await caro.ws.close();
  await waitRoom(ana.ws, (room) => room.players.length === 3 && !room.players[2].connected);
  await waitRoom(ana.ws, (room) => room.players.length === 2);

  // En partida: Beto se desconecta y no vuelve → queda como abandono y la partida termina por falta de rivales.
  second.send({ t: 'room_ready', ready: true });
  await waitRoom(ana.ws, (room) => room.players[1].ready);
  ana.ws.send({ t: 'room_start' });
  await waitPhase(ana.ws, 'question', 0);
  await second.close();
  const final = await waitPhase(ana.ws, 'finished');
  assert.equal(final.room.results.ended, 'opponents_left');
  assert.deepEqual(final.room.results.ranking.map((line) => [line.name, line.left]), [[ana.username, false], [beto.username, true]]);
  assert.equal(final.you.outcome.rewards.coins, 0, 'sin ninguna pregunta jugada no hay premio');
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM game_history').get().n, 0);
});

test('sala privada: traspaso de anfitrión al irse o desconectarse y cierre por sala vacía', async (t) => {
  const srv = await startOnlineServer({ timings: { reconnectGraceMs: 150 } });
  t.after(() => srv.close());
  const [ana, beto, caro] = [await srv.player(), await srv.player(), await srv.player()];
  const code = await privateRoom(ana, [beto, caro]);

  // El anfitrión cede el mando a mano.
  ana.ws.send({ t: 'room_host', playerId: 'p3' });
  const handed = await waitRoom(beto.ws, (room) => room.hostId === 'p3');
  assert.deepEqual(handed.room.players.map((p) => p.isHost), [false, false, true]);
  ana.ws.send({ t: 'room_config', config: { questionCount: 5 } });
  await waitError(ana.ws, 'not_host');
  assert.equal((await waitRoom(caro.ws, (room) => room.hostId === 'p3')).you.isHost, true);

  // El anfitrión se desconecta: el mando pasa enseguida al siguiente jugador conectado.
  beto.ws.drain();
  await caro.ws.close();
  const passed = await waitRoom(beto.ws, (room) => room.hostId === 'p1');
  assert.equal(passed.room.players[2].connected, false);
  ana.ws.send({ t: 'room_config', config: { questionCount: 15 } });
  await waitRoom(beto.ws, (room) => room.config.questionCount === 15);

  // El anfitrión sale: manda Beto. La sala sigue existiendo mientras quede alguien.
  ana.ws.send({ t: 'room_leave' });
  assert.deepEqual(await ana.ws.waitFor('room_left'), { t: 'room_left', code, reason: 'left' });
  const alone = await waitRoom(beto.ws, (room) => room.hostId === 'p2');
  assert.equal(alone.you.isHost, true);
  assert.equal((await srv.client().get(`/api/online/rooms/${code}`)).status, 200);

  // Sale el último: la sala se cierra y no queda nada en memoria.
  beto.ws.send({ t: 'room_leave' });
  await beto.ws.waitFor('room_left');
  await tick(250); // margen para que venza la gracia de Caro (desconectada)
  assert.equal((await srv.client().get(`/api/online/rooms/${code}`)).status, 404);
  assert.deepEqual(srv.online.stats(), { rooms: 0, byMode: { quick: 0, private: 0, class: 0 }, players: 0, seats: 0, queue: 0, invites: 0, timers: 0 });
});

test('sala privada: expulsión (no puede volver) y sala llena', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const players = [];
  for (let i = 0; i < 9; i++) players.push(await srv.player());
  const [ana, beto, caro] = players;
  const code = await privateRoom(ana, players.slice(1, 8));
  assert.equal((await waitRoom(ana.ws, (room) => room.players.length === 8)).room.maxPlayers, 8);

  // El noveno no cabe.
  players[8].ws.send({ t: 'room_join', code });
  await waitError(players[8].ws, 'room_full');
  const full = await srv.client().get(`/api/online/rooms/${code}`);
  assert.deepEqual([full.body.room.joinable, full.body.room.reason, full.body.room.players], [false, 'full', 8]);

  // Solo el anfitrión expulsa, y no a sí mismo.
  beto.ws.send({ t: 'room_kick', playerId: 'p3' });
  await waitError(beto.ws, 'not_host');
  ana.ws.send({ t: 'room_kick', playerId: 'p1' });
  await waitError(ana.ws, 'validation');
  ana.ws.drain();
  ana.ws.send({ t: 'room_kick', playerId: 'p3' });
  assert.deepEqual(await caro.ws.waitFor('kicked'), { t: 'kicked', code });
  assert.deepEqual(await caro.ws.waitFor('room_left'), { t: 'room_left', code, reason: 'kicked' });
  const after = await waitRoom(ana.ws, (room) => room.players.length === 7);
  assert.ok(!after.room.players.some((p) => p.id === 'p3'));
  caro.ws.send({ t: 'room_join', code });
  await waitError(caro.ws, 'banned');
  caro.ws.send({ t: 'room_ready', ready: true });
  await waitError(caro.ws, 'not_in_room');

  // Ahora sí cabe el noveno; con la partida empezada ya no entra nadie.
  players[8].ws.send({ t: 'room_join', code });
  await waitRoom(players[8].ws, (room) => room.players.length === 8);
  ana.ws.send({ t: 'room_start', force: true });
  await waitPhase(ana.ws, 'countdown');
  const late = await srv.player();
  late.ws.send({ t: 'room_join', code });
  await waitError(late.ws, 'game_in_progress');

  // Expulsar en plena partida borra al jugador de la clasificación.
  await waitPhase(ana.ws, 'question', 0);
  ana.ws.drain();
  ana.ws.send({ t: 'room_kick', playerId: 'p2' });
  await beto.ws.waitFor('kicked');
  const kicked = await waitRoom(ana.ws, (room) => room.players.length === 7);
  assert.ok(!kicked.room.players.some((p) => p.id === 'p2'));
});

test('sala privada: comodines 50/50, doble y congelar (personales, limitados y descontados del inventario)', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 60, freezeMs: 400 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  srv.services.rewards.grant(ana.id, { powerups: { double: 2, fifty: 3 } });
  await privateRoom(ana, [beto], { questionCount: 10, seconds: 10, difficulty: 1, powerups: true });
  await readyAndStart(ana, [beto]);

  /** Juega preguntas (los dos aciertan) hasta dar con una del tipo pedido y devuelve la instantánea de Ana. */
  async function nextQuestionOfType(type, from) {
    for (let index = from; ; index++) {
      const [mine, theirs] = await Promise.all([waitPhase(ana.ws, 'question', index), waitPhase(beto.ws, 'question', index)]);
      if (mine.room.round.question.t === type) return { mine, theirs, index };
      answer(ana.ws, mine, true);
      answer(beto.ws, theirs, true);
    }
  }

  // 50/50: quita dos opciones falsas solo a quien lo usa.
  const multiple = await nextQuestionOfType('multiple', 0);
  assert.deepEqual(multiple.mine.you.powerups.inventory, { fifty: 5, double: 2, freeze: 2 });
  assert.equal(multiple.mine.you.powerups.leftInGame, POWERUP_LIMITS.perGame);
  ana.ws.send({ t: 'powerup', index: multiple.index, id: 'fifty' });
  const fifty = await ana.ws.waitFor('powerup_result');
  assert.deepEqual([fifty.id, fifty.left, fifty.leftInGame, fifty.removed.length], ['fifty', 4, 2, 2]);
  const correct = correctAnswerFor(multiple.mine.room.round.question);
  assert.ok(!fifty.removed.includes(correct), 'nunca quita la correcta');
  assert.equal(srv.services.inventory.getPowerups(ana.id).fifty, 4);
  ana.ws.send({ t: 'powerup', index: multiple.index, id: 'double' });
  await waitError(ana.ws, 'powerup_limit');
  // Doble (Beto no tiene: el inventario manda) y puntos dobles en la revelación.
  beto.ws.send({ t: 'powerup', index: multiple.index, id: 'double' });
  await waitError(beto.ws, 'conflict');
  answer(ana.ws, multiple.mine, true);
  answer(beto.ws, multiple.theirs, true);
  await waitPhase(ana.ws, 'reveal', multiple.index);

  const second = await nextQuestionOfType('multiple', multiple.index + 1);
  ana.ws.send({ t: 'powerup', index: second.index, id: 'double' });
  assert.equal((await ana.ws.waitFor('powerup_result')).id, 'double');
  answer(ana.ws, second.mine, true);
  answer(beto.ws, second.theirs, true);
  const doubled = (await waitPhase(ana.ws, 'reveal', second.index)).room.round.reveal.results;
  assert.equal(doubled[0].double, true);
  assert.ok(doubled[0].points >= doubled[1].points * 1.8, `doble: ${doubled[0].points} frente a ${doubled[1].points}`);

  // Congelar: el límite personal se alarga y la pregunta espera a quien tiene el reloj parado.
  const third = await nextQuestionOfType('multiple', second.index + 1);
  ana.ws.send({ t: 'powerup', index: third.index, id: 'freeze' });
  const freeze = await ana.ws.waitFor('powerup_result');
  assert.equal(freeze.deadline, third.mine.room.round.endsAt + 400);
  assert.equal(freeze.leftInGame, 0);
  answer(beto.ws, third.theirs, true);
  await tick(third.mine.room.round.durationMs + 100);
  answer(ana.ws, third.mine, true); // ya pasó la hora general, pero su reloj estaba congelado
  const frozen = (await waitPhase(ana.ws, 'reveal', third.index)).room.round.reveal.results;
  assert.equal(frozen[0].correct, true);
  assert.ok(frozen[0].points > 0);

  // Límite por partida y 50/50 prohibido en verdadero/falso.
  const fourth = await nextQuestionOfType('multiple', third.index + 1);
  ana.ws.send({ t: 'powerup', index: fourth.index, id: 'fifty' });
  await waitError(ana.ws, 'powerup_limit');
  assert.equal(srv.services.inventory.getPowerups(ana.id).fifty, 4, 'un comodín rechazado no se gasta');
  srv.services.rewards.grant(beto.id, { powerups: { fifty: 1 } });
  answer(ana.ws, fourth.mine, true);
  answer(beto.ws, fourth.theirs, true);
});

test('sala privada: sin comodines si el anfitrión los desactiva', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  await privateRoom(ana, [beto], { questionCount: 5, powerups: false });
  await readyAndStart(ana, [beto]);
  const q0 = await waitPhase(ana.ws, 'question', 0);
  assert.equal(q0.you.powerups, null);
  ana.ws.send({ t: 'powerup', index: 0, id: 'freeze' });
  await waitError(ana.ws, 'powerups_off');
  assert.equal(srv.services.inventory.getPowerups(ana.id).freeze, 2);
});

test('sala privada: emotes y frases solo con índices válidos y con límite de frecuencia', async (t) => {
  const srv = await startOnlineServer({ rateLimits: true });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  await privateRoom(ana, [beto]);

  ana.ws.send({ t: 'emote', i: 2 });
  assert.deepEqual(await beto.ws.waitFor('emote'), { t: 'emote', playerId: 'p1', kind: 'emote', i: 2 });
  beto.ws.send({ t: 'emote', kind: 'phrase', i: QUICK_PHRASES.length - 1 });
  assert.deepEqual(await ana.ws.waitFor('emote', { where: (m) => m.playerId === 'p2' }), { t: 'emote', playerId: 'p2', kind: 'phrase', i: QUICK_PHRASES.length - 1 });
  for (const bad of [{ i: EMOTES.length }, { i: -1 }, { i: 1.5 }, { i: '0' }, { kind: 'phrase', i: QUICK_PHRASES.length }, { kind: 'text', i: 0, text: 'hola' }, {}]) {
    ana.ws.send({ t: 'emote', ...bad });
    await waitError(ana.ws, 'validation');
  }
  // Solo viajan índices: ningún texto libre llega a los demás.
  ana.ws.send({ t: 'emote', i: 0, text: 'texto libre', name: 'otro' });
  assert.deepEqual(await beto.ws.waitFor('emote', { where: (m) => m.playerId === 'p1' }), { t: 'emote', playerId: 'p1', kind: 'emote', i: 0 });

  for (let n = 0; n < 6; n++) ana.ws.send({ t: 'emote', i: 1 });
  const limited = await waitError(ana.ws, 'rate_limited');
  assert.equal(limited.re, 'emote');
  await tick(50);
  assert.equal(beto.ws.messages.filter((m) => m.t === 'emote' && m.playerId === 'p1').length, 5, 'como mucho 5 cada 10 s');
});
