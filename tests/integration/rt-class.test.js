// Modo clase: el profesor dirige y no juega; alumnos con cuenta e invitados; ritmo automático o
// manual, pausa, saltar, terminar, equipos, caída del profesor e informe final (JSON y CSV).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY, ONLINE_MODES } from '../../shared/constants.js';
import { startOnlineServer, waitRoom, waitPhase, waitError, answer, assertNoLeaks } from '../rt-kit.js';

/** Crea una sala de clase y devuelve su instantánea inicial (vista del profesor). */
async function classRoom(teacher, config = {}) {
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_create', mode: 'class', config });
  return waitRoom(teacher.ws, (room) => room.phase === 'lobby');
}

/** Un invitado entra en la sala con ese nombre. */
async function joinGuest(srv, code, name) {
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name });
  guest.joined = await waitRoom(guest.ws, (room) => room.code === code);
  return guest;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Suma de una distribución de respuestas (array por opción, o { true, false } en verdadero/falso). */
const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

test('modo clase: invitados y alumnos con cuenta, controles del profesor e informe final', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 150 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true, username: 'ProfeMarta' });
  const lobby = await classRoom(teacher, { questionCount: 5, seconds: 10, title: 'Repaso del martes' });
  const { code } = lobby.room;
  assert.deepEqual(lobby.you, { role: 'host', id: 'host', isHost: true, reportId: null });
  assert.deepEqual([lobby.room.mode, lobby.room.hostId, lobby.room.players.length, lobby.room.maxPlayers], ['class', 'host', 0, 40]);
  assert.deepEqual(lobby.room.host, { name: 'ProfeMarta', connected: true });
  assert.deepEqual([lobby.room.config.title, lobby.room.config.powerups, lobby.room.config.pace], ['Repaso del martes', false, 'auto']);

  // La pantalla «unirse» puede comprobar el código sin cuenta.
  const check = await srv.client().get(`/api/online/rooms/${code.toLowerCase()}`);
  assert.equal(check.status, 200);
  assert.deepEqual(check.body.room, { code, mode: 'class', phase: 'lobby', title: 'Repaso del martes', hostName: 'ProfeMarta', players: 0, maxPlayers: 40, guestsAllowed: true, joinable: true, reason: null });
  assert.equal((await srv.client().get('/api/online/rooms/ZZZZZ')).status, 404);
  assert.equal((await srv.client().get('/api/online/rooms/no')).status, 400);

  // Sin alumnos no se puede empezar.
  teacher.ws.send({ t: 'room_start' });
  await waitError(teacher.ws, 'not_enough_players');

  // Entran dos invitados y una alumna con cuenta.
  const lucia = await joinGuest(srv, code, '  Lucía   G ');
  assert.deepEqual([lucia.joined.you.role, lucia.joined.you.id, lucia.joined.you.powerups], ['player', 'p1', null]);
  assert.deepEqual([lucia.joined.room.players[0].name, lucia.joined.room.players[0].isGuest, lucia.joined.room.players[0].userId], ['Lucía G', true, null]);
  const marcos = await joinGuest(srv, code, 'Marcos');
  const nora = await srv.player({ username: 'NoraConCuenta' });
  nora.ws.send({ t: 'room_join', code });
  await waitRoom(nora.ws, (room) => room.players.length === 3);
  const coinsBefore = srv.services.users.getWallet(nora.id).coins;

  // Nombres de invitado: obligatorio, sin palabrotas, sin símbolos y único en la sala.
  const intruder = await srv.guest();
  const tryName = async (name, errorCode) => {
    intruder.ws.send({ t: 'room_join', code, name });
    return waitError(intruder.ws, errorCode);
  };
  await tryName(undefined, 'validation');
  await tryName('X', 'validation');
  assert.equal((await tryName('Caca de vaca', 'bad_name')).details.field, 'name');
  await tryName('<b>Leo</b>', 'bad_name');
  await tryName('marcos', 'name_taken');
  await tryName('NORACONCUENTA', 'name_taken');
  // Un invitado no puede crear salas, entrar en cola ni usar los controles.
  for (const type of ['room_create', 'queue_join', 'host_next', 'room_start']) {
    intruder.ws.send({ t: type, mode: 'class' });
    assert.equal((await intruder.ws.waitFor('error')).code, 'unauthorized');
  }

  // El profesor no juega y los alumnos no mandan.
  teacher.ws.send({ t: 'room_ready', ready: true });
  await waitError(teacher.ws, 'not_player');
  nora.ws.send({ t: 'host_pause' });
  await waitError(nora.ws, 'not_host');
  nora.ws.send({ t: 'room_start' });
  await waitError(nora.ws, 'not_host');
  teacher.ws.send({ t: 'room_config', config: { powerups: true } });
  await waitError(teacher.ws, 'validation');
  teacher.ws.send({ t: 'host_next' });
  await waitError(teacher.ws, 'wrong_phase');

  // Empieza sin que nadie tenga que marcarse «listo».
  const students = [lucia, marcos, nora];
  teacher.ws.send({ t: 'room_start' });
  const everyone = [teacher, ...students];

  // Pregunta 0: Lucía y Nora aciertan, Marcos falla. El profesor ve cuántos han contestado, no qué.
  const q0 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 0)));
  assert.deepEqual(q0[0].room.round.question, q0[1].room.round.question, 'el profesor ve la misma pregunta (para proyectarla)');
  teacher.ws.send({ t: 'answer', index: 0, answer: 0 });
  await waitError(teacher.ws, 'not_player');
  teacher.ws.drain();
  answer(lucia.ws, q0[1], true);
  const progress = await teacher.ws.waitFor('answered');
  assert.deepEqual(progress, { t: 'answered', index: 0, playerId: 'p1', answeredCount: 1, playerCount: 3 });
  answer(marcos.ws, q0[2], false);
  answer(nora.ws, q0[3], true);
  const reveal0 = await waitPhase(teacher.ws, 'reveal', 0);
  const { reveal } = reveal0.room.round;
  assert.deepEqual(reveal.results.map((r) => [r.playerId, r.correct]), [['p1', true], ['p2', false], ['p3', true]]);
  assert.equal(reveal.distribution.none, 0);
  assert.equal(sum(reveal.distribution.counts), 3);
  assert.equal(reveal.distribution.counts[String(reveal.correctAnswer)], 2, 'dos han marcado la correcta');
  assert.deepEqual(reveal0.room.players.map((p) => p.place).sort(), [1, 2, 3], 'clasificación en vivo');

  // Pregunta 1: pausa a mitad; en pausa no se puede contestar; al reanudar la hora límite se desplaza.
  const q1 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 1)));
  answer(lucia.ws, q1[1], true);
  await lucia.ws.waitFor('answer_ack', { where: (m) => m.index === 1 });
  teacher.ws.send({ t: 'host_pause' });
  const paused = await waitRoom(marcos.ws, (room) => room.paused);
  assert.deepEqual([paused.room.phase, paused.room.pausedReason, paused.room.round.answeredCount], ['question', 'host', 1]);
  assert.ok(paused.room.pauseRemainingMs > 0 && paused.room.pauseRemainingMs <= 1500 + 20);
  answer(marcos.ws, paused, true);
  await waitError(marcos.ws, 'paused');
  teacher.ws.send({ t: 'host_pause' });
  await waitError(teacher.ws, 'paused');
  teacher.ws.send({ t: 'host_next' });
  await waitError(teacher.ws, 'paused');
  await sleep(200);
  marcos.ws.drain();
  teacher.ws.send({ t: 'host_resume' });
  const resumed = await waitRoom(marcos.ws, (room) => !room.paused);
  assert.equal(resumed.room.phase, 'question');
  assert.ok(resumed.room.round.endsAt >= q1[2].room.round.endsAt + 200, 'la pausa no le quita tiempo a nadie');
  assert.equal(resumed.you.deadline, resumed.room.round.endsAt);
  teacher.ws.send({ t: 'host_resume' });
  await waitError(teacher.ws, 'wrong_phase');
  answer(marcos.ws, resumed, true);
  // Nora no contesta: el profesor cierra la pregunta con «siguiente».
  await marcos.ws.waitFor('answer_ack', { where: (m) => m.index === 1 });
  teacher.ws.send({ t: 'host_next' });
  const reveal1 = await waitPhase(teacher.ws, 'reveal', 1);
  assert.deepEqual(reveal1.room.round.reveal.results.map((r) => r.correct), [true, true, false]);
  assert.equal(reveal1.room.round.reveal.distribution.none, 1);
  assert.equal(reveal1.room.round.reveal.results[2].answer, null);
  // «Siguiente» también acorta la revelación y la clasificación.
  teacher.ws.send({ t: 'host_next' });
  await waitPhase(teacher.ws, 'scoreboard', 1);
  teacher.ws.send({ t: 'host_next' });

  // Pregunta 2: se salta (no puntúa, queda en el informe como saltada).
  const q2 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 2)));
  answer(lucia.ws, q2[1], true);
  await lucia.ws.waitFor('answer_ack', { where: (m) => m.index === 2 });
  const scoreBefore = q2[0].room.players[0].score;
  teacher.ws.send({ t: 'host_skip' });

  // Pregunta 3: todos aciertan; pregunta 4: el profesor termina antes de tiempo.
  const q3 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 3)));
  assert.equal(q3[0].room.players[0].score, scoreBefore, 'la pregunta saltada no da puntos');
  students.forEach((p, i) => answer(p.ws, q3[i + 1], true));
  const q4 = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'question', 4)));
  assert.equal(q4[0].room.round.isLast, true);
  teacher.ws.send({ t: 'host_end' });
  const finals = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'finished')));

  // Resultados: 3 preguntas jugadas (0, 1 y 3); Lucía 3 aciertos, Marcos 2, Nora 2.
  const { results } = finals[0].room;
  assert.deepEqual([results.ended, results.questionsPlayed, results.questionsTotal], ['ended_by_host', 3, 5]);
  assert.deepEqual(results.ranking.map((line) => [line.name, line.correctCount]).sort(), [['Lucía G', 3], ['Marcos', 2], ['NoraConCuenta', 2]]);
  assert.equal(results.ranking[0].name, 'Lucía G');
  const reportId = finals[0].you.reportId;
  assert.ok(Number.isInteger(reportId));

  // Recompensas: pequeña para la alumna con cuenta, nada para los invitados.
  assert.equal(finals[1].you.outcome, null);
  assert.equal(finals[2].you.outcome, null);
  const { outcome } = finals[3].you;
  assert.equal(outcome.won, false, 'en clase no hay «ganador» para logros');
  const paid = srv.db.prepare("SELECT COALESCE(SUM(delta), 0) AS n FROM wallet_log WHERE user_id = ? AND reason = 'online_class'").get(nora.id).n;
  assert.equal(paid, ECONOMY.coinsOnlinePlay + 2);
  assert.ok(srv.services.users.getWallet(nora.id).coins >= coinsBefore + paid);
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM wallet_log WHERE user_id = ? AND reason = 'online_class'").get(teacher.id).n, 0, 'el profesor no cobra');
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE mode = 'class'").get().n, 1, 'solo la alumna con cuenta queda en el historial');

  // Nadie ha visto la solución antes de tiempo: ni los alumnos ni la pantalla del profesor.
  assertNoLeaks(teacher.ws.messages, null);
  assertNoLeaks(lucia.ws.messages, 'p1');
  assertNoLeaks(nora.ws.messages, 'p3');

  // Informe por REST: solo su autor.
  const list = await teacher.client.get('/api/class-reports');
  assert.equal(list.status, 200);
  assert.deepEqual([list.body.total, list.body.reports.length, list.body.reports[0].id, list.body.reports[0].title, list.body.reports[0].playerCount, list.body.reports[0].questionCount],
    [1, 1, reportId, 'Repaso del martes', 3, 3]);
  const full = (await teacher.client.get(`/api/class-reports/${reportId}`)).body.report;
  assert.deepEqual([full.roomCode, full.ended, full.summary.players, full.summary.questions], [code, 'ended_by_host', 3, 3]);
  const byName = Object.fromEntries(full.players.map((p) => [p.name, p]));
  assert.deepEqual([byName['Lucía G'].correct, byName['Lucía G'].answered, byName['Lucía G'].total, byName['Lucía G'].correctPct, byName['Lucía G'].isGuest], [3, 3, 3, 100, true]);
  assert.deepEqual([byName.Marcos.correct, byName.Marcos.correctPct], [2, 66.7]);
  assert.deepEqual([byName.NoraConCuenta.correct, byName.NoraConCuenta.answered, byName.NoraConCuenta.isGuest, byName.NoraConCuenta.userId], [2, 2, false, nora.id]);
  assert.ok(byName.Marcos.avgMs >= 0 && byName.Marcos.score > 0);
  assert.deepEqual(full.questions.map((q) => [q.index, q.skipped, q.correct, q.answers, q.noAnswer, q.correctPct]),
    [[0, false, 2, 3, 0, 66.7], [1, false, 2, 2, 1, 66.7], [2, true, 1, 1, 2, 33.3], [3, false, 3, 3, 0, 100], [4, true, 0, 0, 3, 0]]);
  assert.equal(full.questions[0].q, q0[0].room.round.question.q);
  assert.equal(sum(full.questions[0].distribution), 3);
  assert.equal(full.questions[0].distribution[String(full.questions[0].correctAnswer)], 2);

  const csv = await teacher.client.get(`/api/class-reports/${reportId}/csv`);
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.match(csv.headers.get('content-disposition'), new RegExp(`attachment; filename="informe-clase-${code}-${reportId}\\.csv"`));
  assert.ok(csv.text.includes('Lucía G') && csv.text.includes('Marcos') && csv.text.includes(q0[0].room.round.question.q.replaceAll('"', '""')));
  const onlyStudents = await teacher.client.get(`/api/class-reports/${reportId}/csv?section=students`);
  assert.ok(onlyStudents.text.includes('Marcos') && !onlyStudents.text.includes(full.questions[3].q));
  assert.equal((await teacher.client.get(`/api/class-reports/${reportId}/csv?section=todo`)).status, 400);

  assert.equal((await nora.client.get(`/api/class-reports/${reportId}`)).status, 404, 'otra cuenta no lo ve');
  assert.equal((await nora.client.get(`/api/class-reports/${reportId}/csv`)).status, 404);
  assert.equal((await nora.client.delete(`/api/class-reports/${reportId}`)).status, 404);
  assert.equal((await nora.client.get('/api/class-reports')).body.total, 0);
  assert.equal((await srv.client().get('/api/class-reports')).status, 401);
  assert.equal((await srv.client().get(`/api/class-reports/${reportId}`)).status, 401);

  // Otra partida con la misma sala y los mismos alumnos.
  lucia.ws.drain();
  teacher.ws.send({ t: 'room_again' });
  const again = await waitRoom(lucia.ws, (room) => room.phase === 'lobby');
  assert.deepEqual(again.room.players.map((p) => [p.name, p.score]), [['Lucía G', 0], ['Marcos', 0], ['NoraConCuenta', 0]]);

  assert.deepEqual((await teacher.client.delete(`/api/class-reports/${reportId}`)).body, { ok: true });
  assert.equal((await teacher.client.get(`/api/class-reports/${reportId}`)).status, 404);
});

test('modo clase: ritmo manual, equipos equilibrados, alumno que llega tarde e invitado que se reconecta', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 100 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const lobby = await classRoom(teacher, { questionCount: 5, seconds: 10, pace: 'manual', teams: true, teamCount: 2 });
  const { code } = lobby.room;
  const guests = [];
  for (const name of ['Ada', 'Blas', 'Cloe', 'Dani', 'Eva']) guests.push(await joinGuest(srv, code, name));
  teacher.ws.send({ t: 'room_start' });

  const q0 = await Promise.all(guests.map((g) => waitPhase(g.ws, 'question', 0)));
  const { teams, players } = q0[0].room;
  assert.equal(teams.length, 2);
  assert.deepEqual(teams.map((team) => team.members).sort(), [2, 3], 'reparto equilibrado');
  assert.deepEqual(teams.map((team) => [team.id, team.name]), [[1, 'Equipo Cometa'], [2, 'Equipo Nebulosa']]);
  assert.ok(players.every((p) => p.team === 1 || p.team === 2));
  for (const team of teams) assert.equal(players.filter((p) => p.team === team.id).length, team.members);
  assert.equal(q0[0].you.team, players[0].team);

  // Ada, Blas y Cloe aciertan; Dani y Eva fallan. Con todos contestados se revela sola…
  guests.forEach((g, i) => answer(g.ws, q0[i], i < 3));
  const reveal0 = await waitPhase(teacher.ws, 'reveal', 0);
  assert.deepEqual([reveal0.room.phaseEndsAt, reveal0.room.phaseDurationMs], [null, null], '…pero con ritmo manual la revelación no tiene fin');
  await sleep(250);
  assert.equal(srv.online.seatOfKey(`u${teacher.id}`).room.phase, 'reveal', 'sigue esperando al profesor');

  // La puntuación de un equipo es la media de sus miembros.
  for (const team of reveal0.room.teams) {
    const members = reveal0.room.players.filter((p) => p.team === team.id);
    assert.equal(team.score, Math.round(members.reduce((sum, p) => sum + p.score, 0) / members.length));
  }
  teacher.ws.send({ t: 'host_next' });
  await waitPhase(teacher.ws, 'scoreboard', 0);
  teacher.ws.send({ t: 'host_next' });
  const q1 = await Promise.all(guests.map((g) => waitPhase(g.ws, 'question', 1)));

  // Fran llega tarde: entra en la pregunta en curso, en el equipo con menos gente.
  const fran = await joinGuest(srv, code, 'Fran');
  assert.deepEqual([fran.joined.room.phase, fran.joined.room.round.index, fran.joined.you.answered], ['question', 1, false]);
  const small = teams.find((team) => team.members === 2).id;
  assert.equal(fran.joined.you.team, small);
  answer(fran.ws, fran.joined, true);
  assert.equal((await fran.ws.waitFor('answer_ack')).index, 1);

  // A Ada se le cierra la pestaña: vuelve con su token de invitada y recupera sitio y puntos.
  const adaScore = reveal0.room.players[0].score;
  teacher.ws.drain();
  await guests[0].ws.close();
  await waitRoom(teacher.ws, (room) => room.players[0].connected === false);
  const adaBack = await srv.guest(guests[0].token);
  assert.deepEqual(adaBack.session.room, { code, mode: 'class', phase: 'question', role: 'player', here: true });
  const adaSnapshot = await waitRoom(adaBack.ws);
  assert.deepEqual([adaSnapshot.you.id, adaSnapshot.room.players[0].score, adaSnapshot.room.players[0].connected], ['p1', adaScore, true]);
  // A Blas se le ha borrado el token: entra otra vez con su nombre y recupera su sitio.
  teacher.ws.drain();
  await guests[1].ws.close();
  await waitRoom(teacher.ws, (room) => room.players[1].connected === false);
  const blasBack = await joinGuest(srv, code, 'blas');
  assert.deepEqual([blasBack.joined.you.id, blasBack.joined.room.players.length], ['p2', 6]);

  // El profesor termina: gana el equipo con mejor media y el informe trae los equipos.
  answer(adaBack.ws, adaSnapshot, true);
  await adaBack.ws.waitFor('answer_ack');
  teacher.ws.send({ t: 'host_next' });
  await waitPhase(teacher.ws, 'reveal', 1);
  teacher.ws.send({ t: 'host_end' });
  const final = await waitPhase(teacher.ws, 'finished');
  const { results } = final.room;
  assert.equal(results.questionsPlayed, 2);
  assert.equal(results.teams.length, 2);
  assert.equal(results.winnerTeam, results.teams.find((team) => team.place === 1).id);
  assert.ok(results.teams[0].score >= results.teams[1].score || results.teams[0].place > results.teams[1].place);
  const report = (await teacher.client.get(`/api/class-reports/${final.you.reportId}`)).body.report;
  assert.equal(report.teams.length, 2);
  assert.equal(report.players.length, 6);
  assert.equal(report.pace, 'manual');
  const csv = (await teacher.client.get(`/api/class-reports/${final.you.reportId}/csv`)).text;
  assert.ok(csv.includes('Fran'));
});

test('modo clase: si el profesor se cae la sala se pausa; si vuelve, sigue; si no, se cierra y guarda el informe', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 100, classHostGraceMs: 300, reconnectGraceMs: 2000 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const { room } = await classRoom(teacher, { questionCount: 5, seconds: 10 });
  const [ada, blas] = [await joinGuest(srv, room.code, 'Ada'), await joinGuest(srv, room.code, 'Blas')];
  teacher.ws.send({ t: 'room_start' });
  const q0 = await Promise.all([ada, blas].map((g) => waitPhase(g.ws, 'question', 0)));
  answer(ada.ws, q0[0], true);
  await ada.ws.waitFor('answer_ack');

  // Se cae el profesor: pausa automática (y nadie contesta mientras tanto).
  blas.ws.drain();
  await teacher.ws.close();
  const paused = await waitRoom(blas.ws, (r) => r.paused);
  assert.deepEqual([paused.room.pausedReason, paused.room.host.connected, paused.room.phase], ['host_disconnected', false, 'question']);
  answer(blas.ws, paused, true);
  await waitError(blas.ws, 'paused');

  // Vuelve a tiempo: recupera el mando sin pedirlo y la partida sigue sola.
  blas.ws.drain();
  const back = await srv.connectWs({ client: teacher.client });
  const session = await back.waitFor('session');
  assert.deepEqual(session.room, { code: room.code, mode: 'class', phase: 'question', role: 'host', here: true });
  const resumed = await waitRoom(blas.ws, (r) => !r.paused);
  assert.equal(resumed.room.host.connected, true);
  answer(blas.ws, resumed, false);
  await waitPhase(back, 'reveal', 0);
  await waitPhase(back, 'question', 1);

  // Se cae otra vez y no vuelve: pasado el margen la partida termina con lo jugado y el informe queda guardado.
  ada.ws.drain();
  await back.close();
  await waitRoom(ada.ws, (r) => r.paused);
  const final = await waitRoom(ada.ws, (r) => r.phase === 'finished' && r.host === null);
  assert.deepEqual([final.room.results.ended, final.room.results.questionsPlayed, final.room.hostId], ['host_left', 1, null]);
  const reports = (await teacher.client.get('/api/class-reports')).body.reports;
  assert.equal(reports.length, 1);
  const report = (await teacher.client.get(`/api/class-reports/${reports[0].id}`)).body.report;
  assert.deepEqual([report.ended, report.players.length, report.questions.length], ['host_left', 2, 2]);
  assert.deepEqual(report.questions.map((q) => q.skipped), [false, true]);

  // Cuando se van los alumnos, la sala desaparece.
  ada.ws.send({ t: 'room_leave' });
  blas.ws.send({ t: 'room_leave' });
  await blas.ws.waitFor('room_left');
  const stats = srv.online.stats();
  assert.deepEqual([stats.rooms, stats.seats, stats.timers], [0, 0, 0]);
});

test('modo clase: si el profesor se va o no vuelve antes de empezar, la sala se cierra para todos', async (t) => {
  const srv = await startOnlineServer({ timings: { classHostGraceMs: 150 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const first = await classRoom(teacher);
  const ada = await joinGuest(srv, first.room.code, 'Ada');
  teacher.ws.send({ t: 'room_leave' });
  assert.deepEqual(await ada.ws.waitFor('room_closed'), { t: 'room_closed', code: first.room.code, reason: 'host_left' });
  assert.equal((await teacher.ws.waitFor('room_left')).code, first.room.code);
  assert.equal(srv.online.stats().rooms, 0);

  const second = await classRoom(teacher);
  ada.ws.send({ t: 'room_join', code: second.room.code, name: 'Ada' });
  await waitRoom(ada.ws, (r) => r.code === second.room.code);
  await teacher.ws.close();
  const waiting = await waitRoom(ada.ws, (r) => r.host.connected === false);
  assert.equal(waiting.room.phase, 'lobby');
  assert.equal((await ada.ws.waitFor('room_closed')).reason, 'host_left');
  assert.deepEqual([srv.online.stats().rooms, srv.online.stats().timers], [0, 0]);
  assert.equal((await teacher.client.get('/api/class-reports')).body.total, 0, 'sin partida no hay informe');
});

test('modo clase: caben 40 alumnos y ni uno más; expulsar a un alumno', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const { room } = await classRoom(teacher, { questionCount: 5, seconds: 10 });
  const max = ONLINE_MODES.class.maxPlayers;
  const guests = await Promise.all(Array.from({ length: max }, () => srv.guest()));
  guests.forEach((g, i) => g.ws.send({ t: 'room_join', code: room.code, name: `Alumno ${i + 1}` }));
  await waitRoom(teacher.ws, (r) => r.players.length === max);
  const extra = await srv.guest();
  extra.ws.send({ t: 'room_join', code: room.code, name: 'Sobrante' });
  await waitError(extra.ws, 'room_full');
  assert.equal((await srv.client().get(`/api/online/rooms/${room.code}`)).body.room.reason, 'full');

  // El profesor expulsa a uno: ese no puede volver, pero queda sitio para otro.
  const target = (await waitRoom(guests[0].ws, (r) => r.players.length === max)).you.id;
  teacher.ws.send({ t: 'room_kick', playerId: target });
  assert.deepEqual(await guests[0].ws.waitFor('kicked'), { t: 'kicked', code: room.code });
  guests[0].ws.send({ t: 'room_join', code: room.code, name: 'Otro nombre' });
  await waitError(guests[0].ws, 'banned');
  extra.ws.send({ t: 'room_join', code: room.code, name: 'Sobrante' });
  await waitRoom(extra.ws, (r) => r.players.length === max);

  // Los 40 juegan una pregunta a la vez y el profesor ve el recuento.
  teacher.ws.send({ t: 'room_start' });
  const playing = [...guests.slice(1), extra];
  const snapshots = await Promise.all(playing.map((g) => waitPhase(g.ws, 'question', 0)));
  snapshots.forEach((snapshot, i) => answer(playing[i].ws, snapshot, i % 4 !== 0));
  const reveal = await waitPhase(teacher.ws, 'reveal', 0);
  assert.equal(reveal.room.round.answeredCount, max);
  assert.equal(reveal.room.round.reveal.results.filter((r) => r.correct).length, max - 10);
  teacher.ws.send({ t: 'host_end' });
  const final = await waitPhase(teacher.ws, 'finished');
  assert.equal(final.room.results.ranking.length, max);
  assertNoLeaks(playing[0].ws.messages, snapshots[0].you.id);
});

test('modo clase: al sacar a un alumno en plena partida, sus respuestas salen también del informe', async (t) => {
  const srv = await startOnlineServer({ timings: { secondMs: 150 } });
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true, username: 'ProfeLola' });
  const { room } = await classRoom(teacher, { questionCount: 5, seconds: 10 });
  const ana = await joinGuest(srv, room.code, 'Ana');
  const bea = await joinGuest(srv, room.code, 'Bea');
  const cata = await joinGuest(srv, room.code, 'Cata');
  await waitRoom(teacher.ws, (r) => r.players.length === 3);
  teacher.ws.send({ t: 'room_start' });

  // Pregunta 0: Ana y Bea aciertan; Cata no contesta (se le acaba el tiempo).
  const q0 = await Promise.all([ana, bea, cata].map((p) => waitPhase(p.ws, 'question', 0)));
  answer(ana.ws, q0[0], true);
  answer(bea.ws, q0[1], true);
  const reveal0 = await waitPhase(teacher.ws, 'reveal', 0);
  assert.deepEqual([sum(reveal0.room.round.reveal.distribution.counts), reveal0.room.round.reveal.distribution.none], [2, 1]);

  // El profe saca a Bea (contestó) y a Cata (no contestó) durante la corrección.
  teacher.ws.send({ t: 'room_kick', playerId: bea.joined.you.id });
  await bea.ws.waitFor('kicked');
  teacher.ws.send({ t: 'room_kick', playerId: cata.joined.you.id });
  await cata.ws.waitFor('kicked');
  await waitRoom(teacher.ws, (r) => r.players.length === 1);

  // Pregunta 1: solo queda Ana, que falla; el profe termina.
  const q1 = await waitPhase(ana.ws, 'question', 1);
  answer(ana.ws, q1, false);
  await waitPhase(teacher.ws, 'reveal', 1);
  teacher.ws.send({ t: 'host_end' });
  const final = await waitPhase(teacher.ws, 'finished');
  const report = (await teacher.client.get(`/api/class-reports/${final.you.reportId}`)).body.report;

  // El informe cuadra: en cada pregunta, respuestas + sin responder = alumnos del informe.
  assert.deepEqual(report.players.map((p) => p.name), ['Ana']);
  assert.equal(report.summary.players, 1);
  const [first, second] = report.questions;
  assert.deepEqual([first.answers, first.correct, first.noAnswer, sum(first.distribution), first.correctPct], [1, 1, 0, 1, 100]);
  assert.deepEqual([second.answers, second.correct, second.noAnswer, sum(second.distribution)], [1, 0, 0, 1]);
  for (const q of report.questions) assert.equal(q.answers + q.noAnswer, report.players.length);
  assert.ok(!('votes' in first), 'el detalle interno por jugador no sale en el informe');
});
