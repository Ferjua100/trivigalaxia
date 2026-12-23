// Las clases no se cortan al actualizar (docs/AULA.md §4): reinicio de verdad del servidor, con la misma carpeta de datos, en
// cada fase y en cada modo. La partida sigue donde estaba, y los premios, el historial y el informe salen una sola vez.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ONLINE_MODES } from '../../shared/constants.js';
import { makeFormatQuestion } from '../fixtures/packs.js';
import { FAST_TIMINGS, answer, assertNoLeaks, waitError, waitPhase, waitRoom } from '../rt-kit.js';
import { assertNotice, essence, finishMatch, openRoom, quickBattle, restartable, sleep } from '../restart-kit.js';

/** Fases con margen para apagar dentro de la que se prueba, sin que las demás tarden. */
const LONG = { countdown: { countdownMs: 900, quickCountdownMs: 900 }, question: { secondMs: 200 }, reveal: { revealMs: 900 }, scoreboard: { scoreboardMs: 900 }, finished: {}, lobby: {} };
/** Las de tests/rt-kit.js, para acabar la partida deprisa. */
const { countdownMs, quickCountdownMs, secondMs, revealMs, scoreboardMs } = FAST_TIMINGS;
const NORMAL = { countdownMs, quickCountdownMs, secondMs, revealMs, scoreboardMs };
const PHASES = Object.keys(LONG);

/** Monta una partida del modo y la lleva a esa fase (en la segunda pregunta si es de las de jugar). */
async function setUp(game, mode, phase) {
  const people = mode === 'class'
    ? { leader: await game.player({ teacher: true }), players: [await game.player()] }
    : { leader: null, players: [await game.player(), await game.player()] };
  const { players } = people;
  let code;
  if (mode === 'quick') code = await quickBattle(players);
  else {
    const [first, ...rest] = people.leader ? [people.leader, ...players] : players;
    code = await openRoom(game, mode, first, rest);
    if (mode === 'class') players.push(await game.guest(code, 'Lucía'));
    if (phase !== 'lobby') first.ws.send({ t: 'room_start', force: true });
  }
  const everyone = people.leader ? [people.leader, ...players] : players;
  if (phase === 'finished') await finishMatch(players);
  else if (['question', 'reveal', 'scoreboard'].includes(phase)) {
    const q0 = await Promise.all(players.map((who) => waitPhase(who.ws, 'question', 0)));
    q0.forEach((snapshot, i) => answer(players[i].ws, snapshot, i === 0));
    const q1 = await Promise.all(players.map((who) => waitPhase(who.ws, 'question', 1)));
    answer(players[0].ws, q1[0], true);
    await players[1].ws.waitFor('answered');
    if (phase !== 'question') answer(players[1].ws, q1[1], false);
  }
  if (phase === 'reveal' || phase === 'scoreboard') await Promise.all(everyone.map((who) => waitPhase(who.ws, phase, 1)));
  if (phase === 'countdown' && mode !== 'quick') await Promise.all(everyone.map((who) => waitPhase(who.ws, phase)));
  await sleep(20);
  // La última instantánea de todos es la misma: se pide otra vez para tener también lo que solo llega como aviso («ha contestado»).
  for (const who of everyone) { who.ws.drain(); who.ws.send({ t: 'room_resume' }); who.before = await waitRoom(who.ws); }
  return { ...people, everyone, code };
}

for (const mode of ['class', 'private', 'quick']) {
  for (const phase of PHASES.filter((id) => id !== 'lobby' || mode !== 'quick')) {
    test(`reinicio con ${ONLINE_MODES[mode].name} en ${phase}: mismo código, mismos asientos, misma partida, y todo se cobra una vez`, async (t) => {
      const game = await restartable(t, { timings: LONG[phase] });
      const { leader, players, everyone, code } = await setUp(game, mode, phase);
      assert.equal(players[0].before.room.phase, phase);
      const settled = { matches: game.count('online_matches'), reports: game.count('class_reports') };
      assert.deepEqual(settled, phase === 'finished' ? { matches: 1, reports: mode === 'class' ? 1 : 0 } : { matches: 0, reports: 0 });
      const wallets = () => players.filter((who) => who.id).map((who) => game.srv.services.users.getWallet(who.id));
      const before = wallets();

      await game.stop();
      for (const who of everyone) await assertNotice(who, { code, queue: false });
      const srv = await game.boot({ timings: NORMAL });
      assert.deepEqual(game.rows(), [], 'lo guardado se borra al recuperarlo');
      assert.deepEqual({ matches: game.count('online_matches'), reports: game.count('class_reports') }, settled, 'ni al apagar ni al arrancar se cobra nada');
      assert.deepEqual(wallets(), before);
      assert.equal(srv.online.stats().rooms, 1);

      const playing = !['lobby', 'finished'].includes(phase);
      for (const [i, who] of everyone.entries()) {
        const seen = await game.rejoin(who);
        assert.equal(who.ws.messages.find((msg) => msg.t === 'session').room.code, code);
        const left = i < everyone.length - 1 || mode === 'class';
        if (playing && left) assert.deepEqual([seen.room.paused, seen.room.pausedReason], [true, 'server_restarted']);
        else assert.equal(seen.room.paused, false);
        if (playing && left) assert.deepEqual(essence(seen), essence(who.before), 'todo sigue como estaba');
        assert.deepEqual({ ...seen.you, deadline: 0 }, { ...who.before.you, deadline: 0 });
        if (left && playing) {
          const back = everyone.slice(0, i + 1).filter((other) => other !== leader).length;
          const { at, until, resumesAt, ...counts } = seen.room.restart;
          assert.deepEqual(counts, { expected: 2, back });
          assert.equal(until - at, mode === 'class' ? 1500 : 400);
          assert.equal(resumesAt, mode === 'class' ? null : at + 500);
        }
      }
      if (!playing) for (const who of everyone) {
        who.ws.send({ t: 'room_resume' });
        const seen = await waitRoom(who.ws, (room) => room.restart === null && room.players.every((p) => p.connected));
        assert.deepEqual(essence(seen), essence(who.before));
      }

      if (phase === 'finished') { // otra partida (o irse) funciona como siempre
        if (mode === 'quick') return;
        (leader ?? players[0]).ws.send({ t: 'room_again' });
        await Promise.all(everyone.map((who) => waitRoom(who.ws, (room) => room.phase === 'lobby')));
      }
      if (!playing) (leader ?? players[0]).ws.send({ t: 'room_start', force: true });
      if (playing && mode === 'class') { // sin el profe no avanza nada
        await sleep(150);
        const [room] = [...srv.online.rooms.values()];
        assert.deepEqual([room.phase, Boolean(room.paused), room.restart !== null], [phase, true, true]);
        leader.ws.send({ t: 'host_resume' });
        const resumed = await waitRoom(leader.ws, (r) => !r.paused);
        assert.equal(resumed.room.restart, null);
      }
      const finals = await finishMatch(players);
      const { results } = finals[0].room;
      assert.equal(results.questionsPlayed, ONLINE_MODES[mode].questions ?? 5);
      const scored = results.ranking.map((line) => line.correctCount).sort((a, b) => b - a);
      const total = results.questionsPlayed;
      const missed = { question: 1, reveal: 2, scoreboard: 2 }[phase] ?? 0;
      assert.deepEqual(scored, [total, total - missed], 'cuenta lo de antes y lo de después');
      const extra = phase === 'finished' ? 2 : 1;
      assert.equal(game.count('online_matches'), extra);
      assert.equal(game.count('class_reports'), mode === 'class' ? extra : 0);
      assert.equal(game.count('online_match_players'), extra * (mode === 'class' ? 1 : 2));
      if (mode === 'class') {
        const { report } = (await game.get(leader, `/api/class-reports/${srv.online.rooms.get(code).reportId}`)).body;
        assert.deepEqual([report.questions.length, report.players.length], [5, 2]);
        for (const line of report.questions) assert.equal(line.answers, 2);
      }
      for (const who of players) assertNoLeaks(who.ws.messages);
    });
  }
}

test('reinicio con la clase en pausa y con el profe caído: vuelve en pausa y sigue solo cuando él lo dice', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 200 } });
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher);
  const lucia = await game.guest(code, 'Lucía');
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(lucia.ws, 'question', 0);
  teacher.ws.send({ t: 'host_pause' });
  await waitRoom(lucia.ws, (room) => room.paused);
  await game.restart();
  assert.equal((await game.rejoin(teacher)).room.pausedReason, 'server_restarted');
  await game.rejoin(lucia);
  teacher.ws.send({ t: 'host_resume' });
  const open = await waitRoom(lucia.ws, (room) => !room.paused);
  assert.ok(open.room.round.endsAt > open.now);

  await teacher.ws.close();
  await waitRoom(lucia.ws, (room) => room.pausedReason === 'host_disconnected');
  await game.restart();
  await game.rejoin(lucia);
  const seen = await game.rejoin(teacher);
  assert.deepEqual([seen.room.paused, seen.room.pausedReason], [true, 'server_restarted'], 'aunque la pausa fuera por su caída, ahora manda él');
  lucia.ws.send({ t: 'answer', index: 0, answer: 0 });
  await waitError(lucia.ws, 'paused');
  teacher.ws.send({ t: 'host_resume' });
  await finishMatch([lucia]);
  assert.equal(game.count('class_reports'), 1);
});

test('los formatos nuevos a medias: mismas tarjetas en el mismo orden, respuestas dadas, lo escrito y el informe', async (t) => {
  const packs = [{ id: 'alfa', formatQuestions: true }, { id: 'beta', formatQuestions: true }];
  const list = [['match', 201], ['order', 211], ['write', 217]].map(([type, n]) => ({ ...makeFormatQuestion('alfa', 1, n, type, { pictures: type !== 'write' }), packId: 'alfa' }));
  const game = await restartable(t, { packs, timings: { secondMs: 200 } });
  game.srv.services.questions.pickQuestions = () => list;
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher, [], { pace: 'manual' });
  const students = [await game.guest(code, 'Lucía'), await game.guest(code, 'Marcos')];
  teacher.ws.send({ t: 'room_start' });
  for (let index = 0; index < 3; index++) {
    const open = await Promise.all(students.map((who) => waitRoom(who.ws, (room, you) => room.phase === 'question' && room.round.index === index && !room.paused && !you.answered)));
    answer(students[0].ws, open[0], true);
    await students[1].ws.waitFor('answered', { where: (msg) => msg.index === index });
    students[0].ws.send({ t: 'room_resume' });
    const mine = await waitRoom(students[0].ws, (room, you) => room.phase === 'question' && room.round.index === index && you.answered);
    // Reinicio con uno contestado y el otro no…
    await game.restart();
    const [lucia] = [await game.rejoin(students[0]), await game.rejoin(students[1]), await game.rejoin(teacher)];
    assert.deepEqual(lucia.room.round.question, open[0].room.round.question);
    assert.deepEqual([lucia.you.answered, lucia.you.answer], [true, mine.you.answer]);
    teacher.ws.send({ t: 'host_resume' });
    const again = await waitRoom(students[1].ws, (room) => !room.paused);
    answer(students[1].ws, again, true);
    const reveal = await waitPhase(students[1].ws, 'reveal', index);
    assert.deepEqual(reveal.room.round.reveal.results.map((line) => line.correct), [true, true]);
    // … y otro con la solución a la vista (ritmo manual: sin reloj).
    await game.restart();
    const shown = await game.rejoin(students[1]);
    assert.deepEqual(shown.room.round.reveal, reveal.room.round.reveal);
    assert.deepEqual(shown.you.answer, reveal.you.answer);
    await game.rejoin(students[0]);
    await game.rejoin(teacher);
    teacher.ws.send({ t: 'host_resume' });
    await waitRoom(teacher.ws, (room) => !room.paused);
    teacher.ws.send({ t: 'host_next' });
    if (index < 2) { await waitPhase(teacher.ws, 'scoreboard'); teacher.ws.send({ t: 'host_next' }); }
  }
  const final = await waitPhase(teacher.ws, 'finished');
  const { report } = (await game.get(teacher, `/api/class-reports/${final.you.reportId}`)).body;
  assert.deepEqual(report.questions.map((line) => [line.t, line.answers, line.correct]).sort(), [['match', 2, 2], ['order', 2, 2], ['write', 2, 2]]);
  assert.deepEqual(report.players.map((line) => line.correct), [3, 3]);
});

test('pregunta abierta: lo contestado vale con su tiempo, el resto tiene su mínimo, y se espera a quien aún no ha vuelto', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 100 } });
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher);
  const [lucia, marcos, nora] = [await game.guest(code, 'Lucía'), await game.guest(code, 'Marcos'), await game.guest(code, 'Nora')];
  teacher.ws.send({ t: 'room_start' });
  const q0 = await Promise.all([lucia, marcos, nora].map((who) => waitPhase(who.ws, 'question', 0)));
  answer(lucia.ws, q0[0], true);
  const { ms } = await lucia.ws.waitFor('answer_ack');
  await sleep(500);
  await game.restart({ timings: { restartAnswerMs: 1200 } });
  for (const who of [teacher, lucia, marcos]) await game.rejoin(who);
  await sleep(100);
  teacher.ws.send({ t: 'host_resume' });
  const open = await waitRoom(marcos.ws, (room) => !room.paused);
  assert.ok(Math.abs(open.you.deadline - open.now - 1200) < 40, `quedan ${open.you.deadline - open.now} ms`);
  assert.equal(open.you.deadline, open.room.round.endsAt);
  answer(marcos.ws, open, true);
  await sleep(200);
  assert.equal([...game.srv.online.rooms.values()][0].phase, 'question', 'Nora aún no ha vuelto: su tiempo se respeta');
  const late = await game.rejoin(nora);
  assert.equal(late.you.answered, false);
  answer(nora.ws, late, true);
  const { room } = await waitPhase(teacher.ws, 'reveal', 0);
  const [first, second, third] = room.round.reveal.results;
  assert.deepEqual([first.correct, second.correct, third.correct], [true, true, true]);
  assert.equal(first.ms, ms, 'el tiempo de quien ya había contestado no cambia');
  assert.ok(first.points > second.points, 'y nadie gana puntos de velocidad con el reinicio');
});

test('clase: la puerta cerrada, los expulsados y los nombres vetados siguen igual, y un expulsado no se cuela', async (t) => {
  const game = await restartable(t);
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher);
  const [lucia, pepe] = [await game.guest(code, 'Lucía'), await game.guest(code, 'Pepe')];
  teacher.ws.send({ t: 'room_kick', playerId: 'p2' });
  await pepe.ws.waitFor('room_left');
  await game.restart();
  await game.rejoin(teacher);
  await game.rejoin(lucia);
  await game.back(pepe);
  pepe.ws.send({ t: 'room_join', code, name: 'Otro' });
  const { code: refused } = await pepe.ws.waitFor('error');
  const other = await game.back({ guest: true, formats: true });
  other.ws.send({ t: 'room_join', code, name: 'Pepe' });
  await waitError(other.ws, 'banned');
  teacher.ws.send({ t: 'host_lock', locked: true });
  await waitRoom(lucia.ws, (room) => room.locked);
  await game.restart();
  assert.equal((await game.rejoin(teacher)).room.locked, true);
  await game.back(pepe);
  pepe.ws.send({ t: 'room_join', code, name: 'Otro' });
  assert.deepEqual([refused, (await pepe.ws.waitFor('error')).code], ['banned', 'banned']);
  const nora = await game.back({ guest: true, formats: true });
  nora.ws.send({ t: 'room_join', code, name: 'Nora' });
  await waitError(nora.ws, 'room_locked');
  assert.equal((await game.rejoin(lucia)).you.id, 'p1');
});

test('clase: si otro se sienta en el sitio de un invitado con su nombre, su dueño lo recupera al volver', async (t) => {
  const game = await restartable(t);
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher);
  const lucia = await game.guest(code, 'Lucía');
  teacher.ws.send({ t: 'host_lock', locked: true });
  await waitRoom(lucia.ws, (room) => room.locked);
  await game.restart();
  const other = await game.guest(code, 'lucia');
  assert.equal((await game.rejoin(lucia)).you.id, 'p1');
  assert.equal((await other.ws.waitFor('room_left')).reason, 'replaced');
  other.ws.send({ t: 'room_join', code, name: 'lucia' });
  await waitError(other.ws, 'room_locked');
  assert.equal(lucia.seen.room.players.length, 1);
});

test('privada: comodines gastados, Congelar, equipos y el mando siguen igual', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 150, freezeMs: 800 } });
  const [ana, beto, carla] = [await game.player(), await game.player(), await game.player()];
  await openRoom(game, 'private', ana, [beto, carla], { teams: true, teamCount: 2, powerups: true });
  game.srv.services.inventory.addPowerup(beto.id, 'freeze', 3);
  ana.ws.send({ t: 'room_start', force: true });
  const q0 = await waitPhase(beto.ws, 'question', 0);
  beto.ws.send({ t: 'powerup', index: 0, id: 'freeze' });
  const used = await beto.ws.waitFor('powerup_result');
  await game.restart();
  const seen = await game.rejoin(beto);
  assert.deepEqual([seen.room.hostId, seen.room.config.teams], ['p1', true], 'aunque Beto vuelva antes, manda Ana');
  assert.deepEqual(seen.room.players.map((p) => p.team), q0.room.players.map((p) => p.team));
  assert.ok(seen.you.deadline >= used.deadline, 'el reloj congelado no se pierde');
  assert.deepEqual([seen.you.powerups.usedThisQuestion, seen.you.powerups.leftInGame, seen.you.powerups.inventory.freeze], ['freeze', used.leftInGame, used.left]);
  await game.rejoin(ana);
  await game.rejoin(carla);
  const open = await waitRoom(beto.ws, (room) => !room.paused);
  assert.ok(open.you.deadline > open.room.round.endsAt);
  beto.ws.send({ t: 'powerup', index: 0, id: 'freeze' });
  await waitError(beto.ws, 'powerup_limit');
  assert.equal(game.srv.db.prepare("SELECT qty FROM powerups WHERE user_id = ? AND powerup_id = 'freeze'").get(beto.id).qty, used.left, 'gastado una vez');
  await finishMatch([ana, beto, carla]);
});

test('privada y batalla rápida: siguen a los 30 s sin quien falta; quien no vuelve sale como siempre, sin perder trofeos', async (t) => {
  for (const mode of ['private', 'quick']) {
    const game = await restartable(t, { timings: { secondMs: 100, restartWaitMs: 300, reconnectGraceMs: 900 } });
    const [ana, beto] = [await game.player(), await game.player()];
    if (mode === 'quick') for (const who of [ana, beto]) game.srv.db.prepare('UPDATE users SET trophies = 100 WHERE id = ?').run(who.id);
    if (mode === 'quick') await quickBattle([ana, beto]);
    else { await openRoom(game, 'private', ana, [beto]); ana.ws.send({ t: 'room_start', force: true }); }
    const q0 = await Promise.all([ana, beto].map((who) => waitPhase(who.ws, 'question', 0)));
    q0.forEach((snapshot, i) => answer([ana, beto][i].ws, snapshot, true));
    await waitPhase(ana.ws, 'question', 1);
    await game.restart();
    const seen = await game.rejoin(ana);
    assert.equal(seen.room.paused, true);
    const resumed = await waitRoom(ana.ws, (room) => !room.paused);
    assert.ok(resumed.now >= seen.room.restart.resumesAt - 30 && resumed.now < seen.room.restart.resumesAt + 250);
    const final = await waitPhase(ana.ws, 'finished');
    assert.equal(final.room.results.ended, 'opponents_left');
    if (mode === 'quick') {
      const trophies = (id) => game.srv.db.prepare('SELECT trophies FROM users WHERE id = ?').get(id).trophies;
      assert.equal(trophies(beto.id), 100, 'caerse por la actualización no quita trofeos');
      assert.ok(trophies(ana.id) > 100);
    }
    assert.equal(game.count('online_matches'), 1);
    await game.back(beto);
    beto.ws.send({ t: 'session_get' });
    assert.equal((await beto.ws.waitFor('session')).room, null);
  }
});

/** Batalla rápida entre dos con 100 trofeos: el primero va ganando y la segunda pregunta está abierta. */
async function battleMidGame(game) {
  const players = [await game.player(), await game.player()];
  for (const who of players) game.srv.db.prepare('UPDATE users SET trophies = 100 WHERE id = ?').run(who.id);
  await quickBattle(players);
  const q0 = await Promise.all(players.map((who) => waitPhase(who.ws, 'question', 0)));
  q0.forEach((snapshot, i) => answer(players[i].ws, snapshot, i === 0));
  await waitPhase(players[0].ws, 'question', 1);
  return players;
}

test('batalla rápida: si el rival se rinde antes de que vuelva quien va ganando, gana sus trofeos como siempre', async (t) => {
  const game = await restartable(t);
  const [ana, beto] = await battleMidGame(game);
  const win = game.srv.services.trophies.trophyDelta(2, 1);
  await game.restart();
  await game.rejoin(beto);
  beto.ws.send({ t: 'room_leave' });
  await beto.ws.waitFor('room_left');
  const { room, you } = await game.rejoin(ana, (seen) => seen.phase === 'finished');
  assert.deepEqual([room.results.ended, you.outcome.place, you.outcome.won, you.outcome.trophies.delta], ['opponents_left', 1, true, win]);
  assert.equal(game.srv.services.users.getById(ana.id).trophies, 100 + win);
  assert.ok(game.srv.services.users.getById(beto.id).trophies < 100, 'él sí ha vuelto, y ha abandonado');
});

test('batalla rápida a la que no vuelve nadie: cuenta lo jugado, nadie pierde trofeos, y la sala desaparece', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 100, restartWaitMs: 100, reconnectGraceMs: 300 } });
  await battleMidGame(game);
  const win = game.srv.services.trophies.trophyDelta(2, 1);
  await game.restart();
  await sleep(600);
  assert.equal(game.srv.online.stats().rooms, 0);
  assert.deepEqual(game.srv.db.prepare('SELECT trophies FROM users ORDER BY id').all().map((row) => row.trophies), [100 + win, 100]);
  assert.deepEqual(game.srv.db.prepare('SELECT place, trophies_delta AS delta FROM online_match_players ORDER BY user_id').all(), [{ place: 1, delta: win }, { place: 2, delta: 0 }]);
});

test('clase a la que no vuelve el profe: a los 3 minutos termina, con informe y premios', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 100, restartClassGraceMs: 500 } });
  const teacher = await game.player({ teacher: true });
  const nora = await game.player();
  const code = await openRoom(game, 'class', teacher, [nora]);
  const lucia = await game.guest(code, 'Lucía');
  teacher.ws.send({ t: 'room_start' });
  const q0 = await waitPhase(nora.ws, 'question', 0);
  answer(nora.ws, q0, true);
  answer(lucia.ws, q0, true);
  await waitPhase(nora.ws, 'question', 1);
  await game.restart();
  await game.rejoin(nora);
  const final = await waitPhase(nora.ws, 'finished');
  assert.equal(final.room.results.ended, 'host_left');
  assert.ok(final.you.outcome.rewards.coins > 0);
  assert.equal(game.count('class_reports'), 1);
  await game.back(teacher);
  const { reports } = (await game.get(teacher, '/api/class-reports')).body;
  assert.equal(reports.length, 1);
});

test('la cola de Batalla rápida: quien buscaba vuelve a ella solo; quien ya no puede se entera', async (t) => {
  const game = await restartable(t, { timings: { matchmakingWaitMs: 60 } });
  const ana = await game.player();
  ana.ws.send({ t: 'queue_join' });
  await ana.ws.waitFor('queue');
  await game.stop();
  await assertNotice(ana, { code: null, queue: true });
  await game.boot();
  assert.deepEqual(game.rows(), []);
  assert.equal(game.srv.online.stats().queue, 0, 'hasta que no se conecta no busca');
  await game.back(ana);
  assert.equal((await ana.ws.waitFor('queue')).status, 'waiting');
  const beto = await game.player();
  await quickBattle([beto]);
  await waitRoom(ana.ws, (room) => room.mode === 'quick');

  const carla = await game.player();
  carla.ws.send({ t: 'queue_join' });
  await carla.ws.waitFor('queue');
  await game.stop();
  await game.boot({ beforeListen: (srv) => srv.db.prepare("UPDATE users SET online_permission = 'private-only' WHERE id = ?").run(carla.id) });
  await game.back(carla);
  const told = await carla.ws.waitFor('queue');
  assert.deepEqual([told.status, told.reason], ['left', 'not_allowed']);

  // Pasado su tiempo para volver, ya no se le mete en una batalla sin pedirlo.
  const dani = await game.player();
  dani.ws.send({ t: 'queue_join' });
  await dani.ws.waitFor('queue');
  await game.restart({ timings: { reconnectGraceMs: 100 } });
  await sleep(150);
  await game.back(dani);
  await sleep(80);
  assert.equal(game.srv.online.stats().queue, 0);

  // Ni aunque el juego se actualice otra vez.
  dani.ws.send({ t: 'queue_join' });
  await dani.ws.waitFor('queue');
  await game.restart({ timings: { reconnectGraceMs: 100 } });
  await sleep(150);
  await game.restart();
  await game.back(dani);
  await sleep(80);
  assert.equal(game.srv.online.stats().queue, 0);
});

test('una clase entera que vuelve a la vez desde la misma conexión: sin límites de frecuencia ni cortes', async (t) => {
  const game = await restartable(t, { timings: { secondMs: 400, restartClassGraceMs: 8000 } });
  const teacher = await game.player({ teacher: true });
  const code = await openRoom(game, 'class', teacher);
  const students = [];
  for (let i = 0; i < 40; i++) students.push(await game.guest(code, `Alumno ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`));
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(teacher.ws, 'question', 0);
  await game.restart({ rateLimits: true });
  await Promise.all([teacher, ...students].map(async (who) => {
    await game.rejoin(who);
    who.ws.send({ t: 'session_get' }); // lo que hace cada pestaña al conectar
    who.ws.send({ t: 'room_resume' });
  }));
  await waitRoom(teacher.ws, (room) => room.restart?.back === 40);
  teacher.ws.send({ t: 'host_resume' });
  const open = await Promise.all(students.map((who) => waitRoom(who.ws, (room) => !room.paused)));
  students.forEach((who, i) => answer(who.ws, open[i], true));
  const reveal = await waitPhase(teacher.ws, 'reveal', 0);
  assert.equal(reveal.room.round.reveal.results.filter((line) => line.correct).length, 40);
  for (const who of [teacher, ...students]) assert.deepEqual(who.ws.messages.filter((msg) => msg.t === 'error'), []);
  assert.ok(teacher.ws.messages.filter((msg) => msg.t === 'room').length < 30, 'los que vuelven se juntan en pocos envíos');
});

test('una pestaña de la versión anterior (sin formatos) sigue en su sala', async (t) => {
  const game = await restartable(t, { packs: [{ id: 'alfa', formatQuestions: true }, { id: 'beta', formatQuestions: true }] });
  const teacher = await game.player({ teacher: true, formats: false });
  const code = await openRoom(game, 'class', teacher);
  const lucia = await game.guest(code, 'Lucía', { formats: false });
  teacher.ws.send({ t: 'room_start' });
  await waitPhase(lucia.ws, 'question', 0);
  await game.restart();
  await game.rejoin(teacher);
  await game.rejoin(lucia);
  teacher.ws.send({ t: 'host_resume' });
  const [final] = await finishMatch([lucia]);
  assert.equal(final.room.results.questionsPlayed, 5);
});
