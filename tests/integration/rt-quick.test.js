// Batalla rápida: cola de emparejamiento SOLO entre personas (sin bots, decisión del dueño), trofeos, ligas,
// abandono e historial.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TROPHY_DELTAS, ECONOMY, ONLINE_MODES, DIFFICULTIES, gradeToDifficulty, leagueFor } from '../../shared/constants.js';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer, playMatch, assertNoLeaks } from '../rt-kit.js';

const expectedDelta = (players, place) => TROPHY_DELTAS[players][place - 1];
const matched = (ws) => ws.waitFor('queue', { where: (m) => m.status === 'matched' });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** En la Batalla rápida solo hay personas: cada jugador es una cuenta (decisión del dueño, sin bots). */
const assertOnlyPeople = (players, accounts) => {
  assert.deepEqual(players.map((p) => p.userId).sort((a, b) => a - b), accounts.map((a) => a.id).sort((a, b) => a - b));
  for (const p of players) assert.equal('isBot' in p, false, 'las instantáneas ya no llevan marca de bot');
};

test('batalla rápida: quien busca solo espera sin límite y nunca recibe bots, aunque pase el tiempo', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 12, matchmakingWaitMs: 60 } });
  t.after(() => srv.close());
  const ana = await srv.player({ grade: 3 });
  assert.deepEqual([ana.session.canQuick, ana.session.queue, ana.session.room], [true, null, null]);

  ana.ws.send({ t: 'queue_join' });
  const waiting = await ana.ws.waitFor('queue');
  assert.deepEqual([waiting.status, waiting.waiting, waiting.startsAt, waiting.fillAt], ['waiting', 1, null, null], 'sola: sin hora de inicio');
  assert.ok(Math.abs(waiting.now - Date.now()) < 5000, 'lleva la hora del servidor');

  // Pasa muchas veces la espera de la cola: no se forma ninguna sala ni llega ningún rival inventado.
  await sleep(600);
  assert.equal(ana.ws.messages.some((m) => m.t === 'room' || (m.t === 'queue' && m.status === 'matched')), false, 'sigue esperando');
  const stats = srv.online.stats();
  assert.deepEqual([stats.queue, stats.rooms, stats.seats, stats.timers], [1, 0, 0, 0], 'en cola, sin sala y sin temporizador de relleno');
  ana.ws.send({ t: 'session_get' });
  const session = await ana.ws.waitFor('session');
  assert.deepEqual([session.queue.status, session.queue.waiting, session.queue.startsAt, session.room], ['waiting', 1, null, null]);
  assert.deepEqual((await ana.client.get('/api/online')).body.inQueue, true);

  // Cancelar: sale de la cola y no queda nada colgando.
  ana.ws.send({ t: 'queue_leave' });
  assert.equal((await ana.ws.waitFor('queue', { where: (m) => m.status === 'left' })).reason, 'left');
  assert.deepEqual([srv.online.stats().queue, srv.online.stats().timers], [0, 0]);
});

test('batalla rápida: al llegar otra persona se emparejan (sin bots) y juegan hasta el final', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 12, matchmakingWaitMs: 80 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player({ grade: 3 }), await srv.player({ grade: 3 })];

  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue', { where: (m) => m.status === 'waiting' && m.waiting === 1 });
  await sleep(250); // más que la espera de la cola: sola no pasa nada
  beto.ws.send({ t: 'queue_join' });
  const both = await ana.ws.waitFor('queue', { where: (m) => m.waiting === 2 });
  assert.equal(both.status, 'waiting');
  assert.ok(Number.isInteger(both.startsAt), 'con dos ya hay hora de inicio');
  assert.equal(both.fillAt, both.startsAt, 'fillAt se mantiene como nombre antiguo del mismo dato');
  assert.ok(both.startsAt - both.now <= 80 && both.startsAt >= both.now - 5, 'empieza a los ROOM.matchmakingWaitMs de juntarse dos');
  assert.equal((await srv.online.stats()).queue, 2);

  const [match, other] = await Promise.all([matched(ana.ws), matched(beto.ws)]);
  assert.equal(match.code, other.code);
  const start = await waitPhase(ana.ws, 'countdown');
  assert.equal(start.room.code, match.code);
  assert.equal(start.room.mode, 'quick');
  assert.equal(start.room.hostId, null, 'en la batalla rápida no manda nadie');
  assert.deepEqual(start.room.config.packIds, srv.services.packs.freeIds(), 'solo planetas gratuitos (no tienen más)');
  assert.equal(start.room.difficulty, gradeToDifficulty(3));
  assert.equal(start.room.config.seconds, DIFFICULTIES[gradeToDifficulty(3)].seconds);
  assert.equal(start.room.config.powerups, false);
  assert.equal(start.room.phaseDurationMs, 30);
  assert.equal(start.room.phaseEndsAt, start.room.phaseStartedAt + 30, 'hora límite = marca del servidor + duración');

  const { players } = start.room;
  assert.equal(players.length, 2, 'los dos, y nadie más');
  assertOnlyPeople(players, [ana, beto]);
  assert.deepEqual([start.you.id, players[0].name], ['p1', ana.username]);
  assert.ok(players.every((p) => p.connected && !p.isGuest));

  // En batalla rápida no hay comodines ni controles de anfitrión.
  ana.ws.send({ t: 'room_start' });
  await waitError(ana.ws, 'not_host');

  // Ana acierta todo y Beto falla todo.
  const [final] = await playMatch([ana, beto], (index, i) => i === 0);
  const { results } = final.room;
  assert.equal(results.ended, 'completed');
  assert.equal(results.questionsPlayed, ONLINE_MODES.quick.questions);
  assert.equal(results.ranking.length, 2);
  assert.ok(results.ranking.every((line) => !('isBot' in line) && Number.isInteger(line.userId) && line.answeredCount === 7));
  const mine = results.ranking.find((line) => line.playerId === 'p1');
  assert.deepEqual([mine.correctCount, mine.place], [7, 1]);

  // Trofeos según el puesto y el número de jugadores; nunca por debajo de 0.
  const { outcome } = final.you;
  assert.equal(outcome.place, 1);
  assert.equal(outcome.trophies.delta, expectedDelta(2, 1));
  assert.equal(outcome.trophies.total, expectedDelta(2, 1));
  assert.equal(outcome.trophies.league.id, leagueFor(outcome.trophies.total).id);
  assert.equal(srv.services.users.getById(ana.id).trophies, outcome.trophies.total);
  assert.equal(srv.services.users.getById(beto.id).trophies, 0, 'con 0 trofeos no se puede bajar');
  assert.equal(outcome.won, true);
  assert.ok(outcome.rewards.coins >= 7 * 3 + 10, 'monedas por aciertos + participación');
  assert.equal(outcome.wallet.coins, srv.services.users.getWallet(ana.id).coins);
  assertNoLeaks(ana.ws.messages, 'p1');

  // Historial por REST.
  const history = await ana.client.get('/api/online/history');
  assert.equal(history.status, 200);
  assert.equal(history.body.matches.length, 1);
  const [entry] = history.body.matches;
  assert.deepEqual([entry.mode, entry.roomCode, entry.place, entry.correct, entry.questionCount, entry.playerCount, entry.ended],
    ['quick', match.code, 1, 7, 7, 2, 'completed']);
  assert.equal(entry.trophiesDelta, outcome.trophies.delta);
  assert.deepEqual(entry.ranking.map((line) => line.userId), [ana.id, beto.id]);

  // Las partidas quedan en las estadísticas generales como online.
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND mode = 'quick' AND online = 1").get(ana.id).n, 1);

  // No hay revancha en batalla rápida; al irse los dos la sala desaparece.
  ana.ws.send({ t: 'room_again' });
  await waitError(ana.ws, 'not_host');
  for (const p of [ana, beto]) {
    p.ws.send({ t: 'room_leave' });
    assert.deepEqual(await p.ws.waitFor('room_left'), { t: 'room_left', code: match.code, reason: 'left' });
  }
  const stats = srv.online.stats();
  assert.deepEqual([stats.rooms, stats.seats, stats.queue, stats.timers], [0, 0, 0, 0], 'sin salas ni temporizadores colgando');
});

test('batalla rápida: dos jugadores en cola acaban en la misma sala (planetas comunes, dificultad media)', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 12, matchmakingWaitMs: 200 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player({ grade: 2 }), await srv.player({ grade: 6 })];
  // Los dos tienen «gamma»; «delta» solo Ana: entra gamma y no delta.
  srv.services.packs.addOwned(ana.id, 'gamma');
  srv.services.packs.addOwned(beto.id, 'gamma');
  srv.services.packs.addOwned(ana.id, 'delta');

  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue', { where: (m) => m.waiting === 1 });
  beto.ws.send({ t: 'queue_join' });
  assert.equal((await ana.ws.waitFor('queue', { where: (m) => m.waiting === 2 })).status, 'waiting');
  const [a, b] = await Promise.all([matched(ana.ws), matched(beto.ws)]);
  assert.equal(a.code, b.code);

  const start = await waitPhase(ana.ws, 'countdown');
  const { room } = start;
  assert.deepEqual(room.config.packIds, [...srv.services.packs.freeIds(), 'gamma']);
  assert.ok(room.config.packs.every((pack) => pack.name), 'con el nombre de cada planeta');
  assert.equal(room.difficulty, gradeToDifficulty(4), 'media de 2.º y 6.º');
  assert.equal(room.players.length, 2);
  assertOnlyPeople(room.players, [ana, beto]);

  // La sala de batalla rápida no se puede consultar ni pisar por código.
  assert.equal((await ana.client.get(`/api/online/rooms/${room.code}`)).status, 404);
  const carla = await srv.player();
  carla.ws.send({ t: 'room_join', code: room.code });
  await waitError(carla.ws, 'room_not_found');

  // Ana acierta todo y Beto falla todo: Ana queda por delante de Beto.
  const finals = await playMatch([ana, beto], (index, i) => i === 0);
  const ranking = finals[0].room.results.ranking;
  const place = (id) => ranking.find((line) => line.playerId === id).place;
  assert.ok(place('p1') < place('p2'));
  assert.equal(finals[0].you.outcome.trophies.delta, Math.max(0, expectedDelta(room.players.length, place('p1'))));
  assert.equal(finals[1].you.outcome.trophies.total, Math.max(0, expectedDelta(room.players.length, place('p2'))));
  // Beto no acierta ninguna: de la partida solo se lleva la participación (lo demás serían logros o misiones).
  const paid = (userId) => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) AS n FROM wallet_log WHERE user_id = ? AND currency = 'coins' AND reason = 'online_quick'").get(userId).n;
  assert.equal(paid(beto.id), ECONOMY.coinsOnlinePlay);
  const perCorrect = Math.round(ECONOMY.coinsPerCorrect * DIFFICULTIES[room.difficulty].mult);
  assert.equal(paid(ana.id), 7 * perCorrect + ECONOMY.coinsOnlinePlay + (place('p1') === 1 ? ECONOMY.coinsOnlineWin : 0));
  assert.ok(finals[1].you.outcome.rewards.coins >= ECONOMY.coinsOnlinePlay);
  for (const p of [ana, beto]) assertNoLeaks(p.ws.messages, p === ana ? 'p1' : 'p2');
});

test('batalla rápida: abandonar cuenta como último puesto y el rival gana si se queda solo', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 25, matchmakingWaitMs: 200 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  srv.services.progression.addTrophies(ana.id, 100);
  srv.services.progression.addTrophies(beto.id, 100);

  ana.ws.send({ t: 'queue_join' });
  beto.ws.send({ t: 'queue_join' });
  await Promise.all([matched(ana.ws), matched(beto.ws)]);
  const q0 = await Promise.all([ana, beto].map((p) => waitPhase(p.ws, 'question', 0)));
  assert.equal(q0[0].room.players.length, 2);
  q0.forEach((snapshot, i) => answer([ana, beto][i].ws, snapshot, true));
  await waitPhase(beto.ws, 'question', 1);

  ana.ws.send({ t: 'room_leave' });
  await ana.ws.waitFor('room_left');
  assert.equal(srv.services.users.getById(ana.id).trophies, 100 + expectedDelta(2, 2), 'pierde como último en el acto');

  const final = await waitPhase(beto.ws, 'finished');
  const { results } = final.room;
  assert.equal(results.ended, 'opponents_left');
  assert.equal(results.questionsPlayed, 1);
  assert.deepEqual(results.ranking.map((line) => [line.playerId, line.place, line.left, line.trophiesDelta]),
    [['p2', 1, false, expectedDelta(2, 1)], ['p1', 2, true, expectedDelta(2, 2)]]);
  assert.deepEqual(results.podium, ['p2']);
  assert.equal(final.you.outcome.won, true);
  assert.equal(final.you.outcome.trophies.total, 100 + expectedDelta(2, 1));

  // Ana ya está libre para otra cosa y la partida abandonada sale en su historial.
  const history = (await ana.client.get('/api/online/history')).body.matches;
  assert.deepEqual([history.length, history[0].place, history[0].trophiesDelta, history[0].won], [1, 2, expectedDelta(2, 2), false]);
  const summary = (await ana.client.get('/api/online')).body;
  assert.deepEqual([summary.room, summary.inQueue, summary.trophies.trophies], [null, false, 100 + expectedDelta(2, 2)]);
});

test('batalla rápida: quien se desconecta y no vuelve pierde como último; el que se queda gana y la sala vacía se cierra', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 12, reconnectGraceMs: 100 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  srv.services.progression.addTrophies(ana.id, 50);
  ana.ws.send({ t: 'queue_join' });
  beto.ws.send({ t: 'queue_join' });
  await Promise.all([matched(ana.ws), matched(beto.ws)]);
  await Promise.all([waitPhase(ana.ws, 'question', 0), waitPhase(beto.ws, 'question', 0)]);
  await ana.ws.close();
  const final = await waitPhase(beto.ws, 'finished');
  assert.equal(final.room.results.ended, 'opponents_left');
  assert.deepEqual(final.room.results.ranking.map((line) => [line.userId, line.place, line.left]), [[beto.id, 1, false], [ana.id, 2, true]]);
  assert.equal(srv.services.users.getById(ana.id).trophies, 50 + expectedDelta(2, 2));
  beto.ws.send({ t: 'room_leave' });
  await beto.ws.waitFor('room_left');
  await assert.doesNotReject(waitUntil(() => srv.online.stats().rooms === 0));
  assert.equal(srv.online.stats().timers, 0);
});

test('batalla rápida: salir de la cola, cola sustituida por otra pestaña y cola al desconectar', async (t) => {
  const srv = await startOnlineServer({ timings: { matchmakingWaitMs: 5000 } });
  t.after(() => srv.close());
  const ana = await srv.player();
  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue', { where: (m) => m.status === 'waiting' });

  const tab = await srv.connectWs({ client: ana.client });
  const session = await tab.waitFor('session');
  assert.equal(session.queue.status, 'waiting', 'la sesión dice que está en cola');
  tab.send({ t: 'queue_join' });
  assert.deepEqual((await ana.ws.waitFor('queue', { where: (m) => m.status === 'left' })).reason, 'replaced');
  assert.equal((await tab.waitFor('queue')).status, 'waiting');
  assert.equal(srv.online.stats().queue, 1);

  tab.send({ t: 'queue_leave' });
  assert.deepEqual((await tab.waitFor('queue', { where: (m) => m.status === 'left' })).reason, 'left');
  assert.equal(srv.online.stats().queue, 0);

  tab.send({ t: 'queue_join' });
  await tab.waitFor('queue', { where: (m) => m.status === 'waiting' });
  await tab.close();
  await waitUntil(() => srv.online.stats().queue === 0);
  assert.equal(srv.online.stats().timers, 0);

  // Estar en una sala de espera y ponerse en cola: se sale de la sala.
  ana.ws.send({ t: 'room_create', mode: 'private' });
  const lobby = await waitRoom(ana.ws, (room) => room.phase === 'lobby');
  ana.ws.send({ t: 'queue_join' });
  assert.equal((await ana.ws.waitFor('room_left')).code, lobby.room.code);
  await ana.ws.waitFor('queue', { where: (m) => m.status === 'waiting' });
  assert.equal(srv.online.stats().rooms, 0);
});

test('batalla rápida: si uno de los dos cancela, el otro vuelve a esperar sin cuenta atrás y no se forma sala', async (t) => {
  const srv = await startOnlineServer({ timings: { matchmakingWaitMs: 300 } });
  t.after(() => srv.close());
  const [ana, beto] = [await srv.player(), await srv.player()];
  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue', { where: (m) => m.waiting === 1 });
  beto.ws.send({ t: 'queue_join' });
  assert.ok(Number.isInteger((await ana.ws.waitFor('queue', { where: (m) => m.waiting === 2 })).startsAt));
  assert.equal(srv.online.stats().timers, 1, 'la espera corta para juntar a más gente');
  beto.ws.send({ t: 'queue_leave' });
  await beto.ws.waitFor('queue', { where: (m) => m.status === 'left' });
  const alone = await ana.ws.waitFor('queue', { where: (m) => m.waiting === 1 });
  assert.deepEqual([alone.status, alone.startsAt], ['waiting', null]);
  assert.equal(srv.online.stats().timers, 0, 'sin temporizador: espera sin límite');
  await sleep(500);
  assert.equal(ana.ws.messages.some((m) => m.t === 'room'), false, 'sola no empieza nada');
  assert.equal(srv.online.stats().rooms, 0);

  // Si el otro cierra la pestaña en la cola pasa lo mismo.
  beto.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue', { where: (m) => m.waiting === 2 });
  await beto.ws.close();
  assert.equal((await ana.ws.waitFor('queue', { where: (m) => m.waiting === 1 })).startsAt, null);
  await sleep(450);
  assert.deepEqual([srv.online.stats().rooms, srv.online.stats().queue, srv.online.stats().timers], [0, 1, 0]);
});

test('batalla rápida: con dos en cola se esperan unos segundos y el tercero que llega entra en la misma batalla', async (t) => {
  const srv = await startOnlineServer({ timings: { matchmakingWaitMs: 400, secondMs: 12 } });
  t.after(() => srv.close());
  const three = [await srv.player(), await srv.player(), await srv.player()];
  three[0].ws.send({ t: 'queue_join' });
  await three[0].ws.waitFor('queue', { where: (m) => m.waiting === 1 });
  three[1].ws.send({ t: 'queue_join' });
  const two = await three[0].ws.waitFor('queue', { where: (m) => m.waiting === 2 });
  three[2].ws.send({ t: 'queue_join' });
  const late = await three[2].ws.waitFor('queue', { where: (m) => m.status === 'waiting' });
  assert.deepEqual([late.waiting, late.startsAt], [3, two.startsAt], 'quien llega no reinicia la espera');
  const codes = await Promise.all(three.map((p) => matched(p.ws)));
  assert.equal(new Set(codes.map((m) => m.code)).size, 1, 'los tres en la misma sala');
  const start = await waitPhase(three[0].ws, 'countdown');
  assert.equal(start.room.players.length, 3);
  assertOnlyPeople(start.room.players, three);
  const finals = await playMatch(three, (index, i) => i === 0);
  assert.equal(finals[0].you.outcome.trophies.delta, expectedDelta(3, 1));
});

test('batalla rápida: cuatro jugadores llenan la sala sin esperar', async (t) => {
  const srv = await startOnlineServer({ timings: { matchmakingWaitMs: 60_000, secondMs: 12 } });
  t.after(() => srv.close());
  const four = [await srv.player(), await srv.player(), await srv.player(), await srv.player()];
  for (const p of four) p.ws.send({ t: 'queue_join' });
  const codes = await Promise.all(four.map((p) => matched(p.ws)));
  assert.equal(new Set(codes.map((m) => m.code)).size, 1);
  const start = await waitPhase(four[3].ws, 'countdown');
  assert.equal(start.room.players.length, 4);
  assertOnlyPeople(start.room.players, four);
  const finals = await playMatch(four, (index, i) => i <= 1 || index % (i + 1) === 0);
  const deltas = finals.map((final) => final.you.outcome.trophies.delta);
  const places = finals.map((final) => final.you.outcome.place);
  places.forEach((place, i) => assert.equal(deltas[i], Math.max(0, expectedDelta(4, place))));
  assert.deepEqual([...places].sort(), [1, 2, 3, 4]);
});

test('batalla rápida: con cinco buscando, los cuatro primeros juegan juntos y el quinto sigue esperando', async (t) => {
  const srv = await startOnlineServer({ timings: { matchmakingWaitMs: 60_000, secondMs: 12 } });
  t.after(() => srv.close());
  const five = [];
  for (let i = 0; i < 5; i++) five.push(await srv.player());
  for (const p of five.slice(0, 3)) {
    p.ws.send({ t: 'queue_join' });
    await p.ws.waitFor('queue', { where: (m) => m.status === 'waiting' });
  }
  five[3].ws.send({ t: 'queue_join' }); // el cuarto completa la sala: empieza al momento
  const codes = await Promise.all(five.slice(0, 4).map((p) => matched(p.ws)));
  assert.equal(new Set(codes.map((m) => m.code)).size, 1);
  five[4].ws.send({ t: 'queue_join' });
  const waiting = await five[4].ws.waitFor('queue', { where: (m) => m.status === 'waiting' });
  assert.deepEqual([waiting.waiting, waiting.startsAt], [1, null]);
  const start = await waitPhase(five[0].ws, 'countdown');
  assertOnlyPeople(start.room.players, five.slice(0, 4));
  assert.deepEqual([srv.online.stats().queue, srv.online.stats().rooms], [1, 1]);
});

/** Espera activa corta a que se cumpla una condición del servidor. */
async function waitUntil(check, timeout = 3000) {
  const limit = Date.now() + timeout;
  while (!check()) {
    if (Date.now() > limit) throw new Error('La condición no se ha cumplido a tiempo');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
