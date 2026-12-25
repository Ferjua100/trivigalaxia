// Unir, ordenar y escribir en el juego online (docs/FORMATOS.md §4): sala privada, batalla rápida y modo clase. Tiempos,
// puntos por partes, reparto, privacidad de lo escrito, pestañas de la versión anterior, reconexión e informe del profe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partialPoints } from '../../shared/constants.js';
import { answerText, isNewFormat } from '../../shared/formats.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { makeFormatQuestion, makeQuestions } from '../fixtures/packs.js';
import { answer, assertNoLeaks, formatsQuery, playMatch, privateRoom, readyAndStart, startOnlineServer, waitError, waitPhase, waitRoom } from '../rt-kit.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const WITH_FORMATS = [{ id: 'alfa', formatQuestions: true }, { id: 'beta', formatQuestions: true }];
const inAlfa = (list) => list.map((q) => ({ ...q, packId: 'alfa' }));
const MATCH = makeFormatQuestion('alfa', 1, 201, 'match', { pictures: true });   // 4 parejas, dibujos a la izquierda
const ORDER = makeFormatQuestion('alfa', 1, 211, 'order', { pictures: true });   // 4 tarjetas con dibujo y rótulos
const NUMBER = makeFormatQuestion('alfa', 1, 217, 'write');                      // 217 cm
const WORD = makeFormatQuestion('alfa', 1, 218, 'write');                        // camión (también vale autobús)
const CLASSIC = makeQuestions('alfa').find((q) => q.t === 'multiple');

/** Servidor donde las partidas llevan justo estas preguntas (sin las nuevas si no se piden), empezando por la última. */
async function fixedServer(t, list, opts = {}) {
  const srv = await startOnlineServer({ packs: WITH_FORMATS, ...opts });
  t.after(() => srv.close());
  const fixed = inAlfa(list);
  srv.services.questions.pickQuestions = ({ formats }) => fixed.filter((q) => formats || !isNewFormat(q.t));
  srv.online.rng.shuffle = (items) => [...items].reverse(); // orden servido conocido: al revés del bueno
  return srv;
}

const newPlayer = (srv, opts = {}) => srv.player({ formats: true, ...opts });
async function classRoom(srv, config = {}, opts = {}) {
  const teacher = await newPlayer(srv, { teacher: true, ...opts });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 10, ...config } });
  const { room } = await waitRoom(teacher.ws, (r) => r.phase === 'lobby');
  return { teacher, code: room.code };
}
async function joinGuest(srv, code, name, formats = true) {
  const guest = await srv.guest(true, { formats });
  guest.ws.send({ t: 'room_join', code, name });
  const joined = await waitRoom(guest.ws, (room) => room.code === code);
  return { ...guest, id: joined.you.id };
}
const send = (player, snapshot, value) => player.ws.send({ t: 'answer', index: snapshot.room.round.index, answer: value });
const at = (players, phase, index) => Promise.all(players.map((p) => waitPhase(p.ws, phase, index)));
const lineOf = (snapshot, id) => snapshot.room.round.reveal.results.find((r) => r.playerId === id);
const reportOf = async (teacher, final) => (await teacher.client.get(`/api/class-reports/${final.you.reportId}`)).body.report;
/** Intercambia dos: con 4, quedan 2 bien. */
const halfRight = ([a, b, ...rest]) => [b, a, ...rest];

test('modo clase: los tres formatos, con su tiempo, puntos por partes, reparto, privacidad, informe y CSV', async (t) => {
  const srv = await fixedServer(t, [MATCH, ORDER, WORD, NUMBER, CLASSIC], { timings: { secondMs: 60 } });
  const { teacher, code } = await classRoom(srv);
  const lucia = await joinGuest(srv, code, 'Lucía');
  const marcos = await joinGuest(srv, code, 'Marcos');
  const nora = await newPlayer(srv, { username: 'NoraConCuenta' });
  nora.ws.send({ t: 'room_join', code });
  nora.id = (await waitRoom(nora.ws, (room) => room.players.length === 3)).you.id;
  const everyone = [teacher, lucia, marcos, nora];
  teacher.ws.send({ t: 'room_start' });

  const seen = {};
  // Que no puedan salir por azar en un id o una hora: «caca» son cifras hexadecimales, y «99887», las de un momento cualquiera.
  const secret = { near: 'camiom', rude: 'mierda', number: '99.887' };
  for (let index = 0; index < 5; index++) {
    const [board, l, m, n] = await at(everyone, 'question', index);
    const { round } = board.room;
    const { question } = round;
    assert.deepEqual([l, m, n].map((s) => s.room.round.question), [question, question, question], 'todos ven lo mismo, en el mismo orden');
    assert.equal(round.durationMs, { match: 1200, order: 1200, write: 900, multiple: 600 }[question.t], question.t);
    assert.equal(l.you.deadline, round.endsAt);
    const right = correctAnswerFor(question);
    if (question.t === 'match') {
      assert.deepEqual([question.left.length, question.right.length, question.options, question.items], [4, 4, null, undefined]);
      assert.ok(question.left.every((card) => card.image.src) && question.right.every((card) => card.image === null));
      send(lucia, l, right);
      send(marcos, m, halfRight(right));
      send(nora, n, [null, right[1], null, null]);
    } else if (question.t === 'order') {
      assert.deepEqual(question.ends, ['Primero', 'Último']);
      send(lucia, l, right);
      send(marcos, m, halfRight(right));
      send(nora, n, [right[0], null, null, null]);
    } else if (question.t === 'write') {
      assert.deepEqual([question.maxLength, question.unit], question.kind === 'number' ? [12, 'cm'] : [30, null]);
      send(lucia, l, question.kind === 'number' ? ' 217,0 cm ' : 'EL CAMION');
      send(marcos, m, question.kind === 'number' ? secret.number : secret.near);
      send(nora, n, question.kind === 'number' ? '=1+1' : secret.rude);
    } else [[lucia, l], [marcos, m], [nora, n]].forEach(([p, s]) => answer(p.ws, s, true));
    seen[question.t === 'write' ? question.kind : question.t] = { question, reveals: await at(everyone, 'reveal', index) };
  }
  const finals = await Promise.all(everyone.map((p) => waitPhase(p.ws, 'finished')));

  // Unir: Lucía todo, Marcos 2 de 4, Nora 1 de 4.
  {
    const [board] = seen.match.reveals;
    const { reveal } = board.room.round;
    assert.deepEqual(reveal.correctAnswer, correctAnswerFor(seen.match.question));
    assert.deepEqual([lucia, marcos, nora].map((p) => { const { correct, share, answered } = lineOf(board, p.id); return [correct, share, answered]; }), [[true, 1, true], [false, 0.5, true], [false, 0.25, true]]);
    assert.deepEqual([marcos, nora].map((p) => lineOf(board, p.id).points), [partialPoints({ difficulty: 1, share: 0.5 }), partialPoints({ difficulty: 1, share: 0.25 })]);
    assert.ok(lineOf(board, lucia.id).points > 100, 'quien acierta sí tiene bono de rapidez');
    assert.equal(lineOf(board, marcos.id).streak, 0, 'a medias es fallo: la racha se pierde');
    assert.deepEqual(reveal.distribution, { counts: [1, 2, 2, 2], none: 0 }, 'aciertos de cada tarjeta servida a la izquierda');
    assert.equal(board.room.players.find((p) => p.id === marcos.id).lastPoints, 50);
  }
  // Ordenar: por puestos.
  assert.deepEqual(seen.order.reveals[0].room.round.reveal.distribution, { counts: [2, 1, 2, 2], none: 0 });

  // Escribir: los demás y la pizarra solo saben quién ha acertado.
  for (const kind of ['text', 'number']) {
    const [board, l, m, n] = seen[kind].reveals;
    assert.deepEqual(board.room.round.reveal.distribution, { counts: { right: 1, wrong: 2 }, none: 0 });
    assert.ok(board.room.round.reveal.results.every((r) => r.answer === null && r.answered && !('near' in r)));
    assert.deepEqual([l, m, n].map((s) => s.you.near), [false, kind === 'text', false]);
    assert.equal(m.you.answer, kind === 'text' ? secret.near : secret.number, 'lo suyo sí lo ve');
  }
  for (const [name, text] of Object.entries(secret)) {
    for (const player of everyone.filter((p) => p !== marcos && !(name === 'rude' && p === nora))) {
      assert.ok(!JSON.stringify(player.ws.messages).includes(text), `«${text}» no sale de quien lo ha escrito`);
    }
  }
  for (const player of everyone) assertNoLeaks(player.ws.messages, player.id ?? null);

  // Informe: respuestas en índices originales, tarjetas en su orden bueno, cuentas que cuadran.
  const report = await reportOf(teacher, finals[0]);
  const line = (key) => report.questions.find((q) => q.id === { match: MATCH, order: ORDER, text: WORD, number: NUMBER, multiple: CLASSIC }[key].id);
  assert.deepEqual([line('match').left.map((c) => c.text), line('match').right.map((c) => c.text), line('match').correctAnswer], [MATCH.l, MATCH.r, [0, 1, 2, 3]]);
  assert.ok(line('match').left.every((card) => card.image.src.startsWith('/img/q/')));
  assert.ok(!JSON.stringify(report).includes('figura:'), 'las referencias de los dibujos no salen');
  // Servidas al revés: la primera de la pantalla es la última pareja; Marcos falló la 1.ª y la 2.ª servidas; Nora solo unió la 2.ª.
  assert.deepEqual([line('match').distribution, line('match').answers, line('match').correct, line('match').noAnswer], [[2, 2, 2, 1], 3, 1, 0]);
  assert.deepEqual([line('order').items.map((c) => c.text), line('order').ends, line('order').distribution], [ORDER.o, ['Primero', 'Último'], [2, 1, 2, 2]]);
  assert.deepEqual(line('text').distribution, [{ text: '(texto oculto)', count: 1 }, { text: 'camiom', count: 1 }]);
  assert.deepEqual([line('text').kind, line('text').ok, line('text').correctAnswer, line('text').correctPct], ['text', ['autobús'], 'camión', 33.3]);
  assert.equal(answerText(line('number'), line('number').correctAnswer), '217 cm');
  assert.equal(line('multiple').distribution[line('multiple').correctAnswer], 3);
  for (const q of report.questions) assert.equal(q.answers + q.noAnswer, 3);

  const csv = (await teacher.client.get(`/api/class-reports/${finals[0].you.reportId}/csv?section=questions`)).text;
  assert.match(csv, /Izquierda 1 → Derecha 1 · Izquierda 2 → Derecha 2/);
  assert.match(csv, /;1\.º Paso 1;2;2\.º Paso 2;1;/);
  assert.match(csv, /;Fallo: \(texto oculto\);1;Fallo: camiom;1/);
  assert.match(csv, /;Fallo: =1\+1;1/);
  assert.ok(!/(^|;)"?[=+@]/m.test(csv), 'ninguna celda empieza como una fórmula');
  assert.ok(!csv.includes('undefined'));

  // Con cuenta, cada respuesta cuenta en sus estadísticas.
  assert.deepEqual(srv.db.prepare('SELECT SUM(answers) AS n, SUM(correct) AS ok FROM answer_stats WHERE user_id = ?').get(nora.id && nora.user.id), { n: 5, ok: 1 });
});

test('expulsar a un alumno: el informe cuadra en los tres formatos', async (t) => {
  const srv = await fixedServer(t, [MATCH, ORDER, WORD]);
  const { teacher, code } = await classRoom(srv, { pace: 'manual' });
  const lucia = await joinGuest(srv, code, 'Lucía');
  const marcos = await joinGuest(srv, code, 'Marcos');
  const troll = await joinGuest(srv, code, 'Bromista');
  teacher.ws.send({ t: 'room_start' });
  for (let index = 0; index < 3; index++) {
    const [board, l, , x] = await at([teacher, lucia, marcos, troll], 'question', index);
    answer(lucia.ws, l, true);                                       // Marcos no contesta nunca
    send(troll, x, board.room.round.question.t === 'write' ? 'mentira' : wrongAnswerFor(board.room.round.question));
    await teacher.ws.waitFor('answered', { where: (m) => m.index === index && m.answeredCount === 2 });
    teacher.ws.send({ t: 'host_next' });
    await waitPhase(teacher.ws, 'reveal', index);
    if (index === 2) teacher.ws.send({ t: 'room_kick', playerId: troll.id });
    teacher.ws.send({ t: 'host_next' });
    if (index < 2) { await waitPhase(teacher.ws, 'scoreboard', index); teacher.ws.send({ t: 'host_next' }); }
  }
  const report = await reportOf(teacher, await waitPhase(teacher.ws, 'finished'));
  assert.deepEqual(report.players.map((p) => p.name), ['Lucía', 'Marcos']);
  for (const q of report.questions) {
    assert.deepEqual([q.answers, q.correct, q.noAnswer, q.correctPct], [1, 1, 1, 50], q.t);
    assert.deepEqual(q.distribution, { match: [1, 1, 1, 1], order: [1, 1, 1, 1], write: [] }[q.t]);
  }
});

test('informes guardados con la versión anterior: se leen y se descargan junto a los nuevos', async (t) => {
  const srv = await startOnlineServer();
  t.after(() => srv.close());
  const teacher = await srv.player({ teacher: true });
  const report = {
    title: 'Vieja', roomCode: 'AB2CD', summary: { players: 1, questions: 2, avgCorrectPct: 50, avgScore: 1 }, teams: null, players: [],
    questions: [
      { index: 0, id: 'x', packId: 'alfa', d: 1, t: 'multiple', q: 'Una', options: ['a', 'b', 'c', 'd'], correctAnswer: 2, answers: 3, correct: 1, noAnswer: 0, correctPct: 33.3, distribution: [1, 0, 1, 1], avgMs: 1000, skipped: false },
      { index: 1, id: 'y', packId: 'alfa', d: 1, t: 'truefalse', q: 'Dos', options: null, correctAnswer: false, answers: 0, correct: 0, noAnswer: 3, correctPct: 0, distribution: { true: 0, false: 0 }, avgMs: null, skipped: true },
    ],
  };
  const id = srv.services.classReports.save({ hostUserId: teacher.id, roomCode: 'AB2CD', packIds: ['alfa'], report });
  const read = (await teacher.client.get(`/api/class-reports/${id}`)).body.report;
  assert.deepEqual(read.questions.map((q) => [q.options, q.correctAnswer, q.distribution, q.image, q.left]), [[['a', 'b', 'c', 'd'], 2, [1, 0, 1, 1], null, undefined], [null, false, { true: 0, false: 0 }, null, undefined]]);
  const lines = (await teacher.client.get(`/api/class-reports/${id}/csv?section=questions`)).text.trim().split('\r\n');
  assert.ok(lines[0].endsWith('Opción D;Votos D'));
  assert.deepEqual(lines.slice(1), ['1;Una;c;33;1;3;0;1,0;a;1;b;0;c;1;d;1', '2;Dos;Falso;Saltada;0;0;3;;Verdadero;0;Falso;0']);
});

test('sala privada: 50/50 sin gastar, Doble a medias, una sola respuesta y reconexión en cada fase', async (t) => {
  const srv = await fixedServer(t, [WORD, MATCH], { timings: { secondMs: 150, revealMs: 500, scoreboardMs: 400, reconnectGraceMs: 3000 } });
  const [ana, beto] = [await newPlayer(srv), await newPlayer(srv)];
  for (const id of ['fifty', 'double', 'freeze']) srv.services.inventory.addPowerup(ana.id, id, 5);
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [beto]);
  const stock = () => srv.services.inventory.getPowerups(ana.id);
  const back = async () => {
    await ana.ws.close();
    ana.ws = await srv.connectWs({ client: ana.client, query: formatsQuery(true) });
    return waitRoom(ana.ws);
  };

  const first = await waitPhase(ana.ws, 'question', 0);
  assert.equal(first.room.round.question.t, 'match');
  const before = stock();
  ana.ws.send({ t: 'powerup', index: 0, id: 'fifty' });
  assert.match((await waitError(ana.ws, 'validation')).message, /unir, ordenar, escribir o tocar/);
  assert.deepEqual(stock(), before, 'el 50/50 no se gasta');
  ana.ws.send({ t: 'powerup', index: 0, id: 'double' });
  await ana.ws.waitFor('powerup_result');
  const half = halfRight(correctAnswerFor(first.room.round.question));
  send(ana, first, half);
  const ack = await ana.ws.waitFor('answer_ack');
  assert.deepEqual(ack.answer, half);
  send(ana, first, correctAnswerFor(first.room.round.question));
  await waitError(ana.ws, 'already_answered');

  // En la pregunta, tras contestar: mismas tarjetas en el mismo orden y lo que había mandado.
  const again = await back();
  assert.deepEqual([again.room.phase, again.you.answered, again.you.answer, again.you.powerups.double], ['question', true, half, true]);
  assert.deepEqual(again.room.round.question, first.room.round.question);
  answer(beto.ws, await waitPhase(beto.ws, 'question', 0), true);
  await waitPhase(ana.ws, 'reveal', 0);
  const revealed = await back();
  assert.deepEqual([revealed.room.phase, revealed.you.answer], ['reveal', half]);
  assert.deepEqual([lineOf(revealed, 'p1').points, lineOf(revealed, 'p1').share, lineOf(revealed, 'p1').double], [partialPoints({ difficulty: 1, share: 0.5, doublePoints: true }), 0.5, true]);
  await waitPhase(ana.ws, 'scoreboard', 0);
  assert.equal((await back()).room.phase, 'scoreboard');

  // Escribir: se cae antes de contestar y vuelve a tiempo; en la revelación solo ella ve lo suyo.
  await waitPhase(ana.ws, 'question', 1);
  const word = await back();
  assert.deepEqual([word.room.phase, word.you.answered, word.you.near], ['question', false, false]);
  send(ana, word, 'camlón');
  assert.equal((await ana.ws.waitFor('answer_ack')).answer, 'camlón');
  assert.deepEqual([(await back()).you.answer], ['camlón']);
  answer(beto.ws, await waitPhase(beto.ws, 'question', 1), true);
  await waitPhase(ana.ws, 'reveal', 1);
  const end = await back();
  assert.deepEqual([end.you.answer, end.you.near, lineOf(end, 'p1').points, lineOf(end, 'p1').share], ['camlón', true, 0, 0]);
  const other = await waitPhase(beto.ws, 'reveal', 1);
  assert.equal(other.you.near, false);
  assert.ok(!JSON.stringify(beto.ws.messages).includes('camlón'));
  assert.equal((await waitPhase(ana.ws, 'finished')).room.phase, 'finished');
});

test('al acabarse el tiempo vale lo que haya hecho; no haber hecho nada es no contestar', async (t) => {
  const srv = await fixedServer(t, [WORD, MATCH], { timings: { secondMs: 20, answerGraceMs: 300 } });
  const [ana, beto] = [await newPlayer(srv), await newPlayer(srv)];
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [beto]);
  const [a, b] = await at([ana, beto], 'question', 0);
  const { question, endsAt, durationMs } = a.room.round;
  // Antes de tiempo, una lista vacía no cuenta ni gasta la respuesta.
  send(beto, b, [null, null, null, null]);
  assert.deepEqual(await beto.ws.waitFor('answer_ack'), { t: 'answer_ack', index: 0, ms: null, answer: null });
  await sleep(endsAt - Date.now() + 40);
  const right = correctAnswerFor(question);
  send(ana, a, [right[0], null, null, right[3]]);
  const ack = await ana.ws.waitFor('answer_ack');
  assert.deepEqual([ack.answer, ack.ms], [[right[0], null, null, right[3]], durationMs]);
  send(beto, b, null);
  assert.equal((await beto.ws.waitFor('answer_ack')).answer, null);
  const { room } = await waitPhase(ana.ws, 'reveal', 0);
  assert.deepEqual(room.round.reveal.results.map((r) => [r.answered, r.share, r.points, r.ms]), [[true, 0.5, 50, durationMs], [false, 0, 0, null]]);
  assert.equal(room.round.reveal.distribution.none, 1);
  assert.ok(!beto.ws.messages.some((m) => m.t === 'answered' && m.playerId === 'p2'), 'no contestar no se anuncia');

  // Escribir: solo espacios es no contestar; a medias, se corrige lo que haya.
  const [c, d] = await at([ana, beto], 'question', 1);
  send(beto, d, '  \u200b ');
  assert.equal((await beto.ws.waitFor('answer_ack')).answer, null);
  send(beto, d, 'autobus');
  assert.equal((await beto.ws.waitFor('answer_ack')).answer, 'autobus');
  await sleep(c.room.round.endsAt - Date.now() + 40);
  send(ana, c, 'cam');
  assert.equal((await ana.ws.waitFor('answer_ack')).answer, 'cam');
  assert.deepEqual((await waitPhase(ana.ws, 'reveal', 1)).room.round.reveal.results.map((r) => r.correct), [false, true]);
});

test('mensajes raros: siempre un error claro, y la partida sigue', async (t) => {
  const srv = await fixedServer(t, [MATCH, ORDER, WORD, NUMBER, CLASSIC], { timings: { secondMs: 400 } });
  const [ana, beto] = [await newPlayer(srv), await newPlayer(srv)];
  const failures = [];
  srv.ctx.log.error = (...args) => failures.push(args.map(String).join(' '));
  await privateRoom(ana, [beto], { questionCount: 5, seconds: 10 });
  await readyAndStart(ana, [beto]);
  const huge = Array.from({ length: 3000 }, (_, i) => i % 4);
  const always = ['{}', '{"length":4,"0":0}', '[[0],[1],[2],[3]]', '["0","1","2","3"]', '[0,1,2,1e999]', '[0,1,2,-1]', '[0,1,2,4]', '[0,0,1,2]', '[0,1,2]', '[0,1,2,3,null]',
    '[0.5,1,2,3]', '[true,false,null,null]', '[]', '-1', '99', '1.5', '1e400', JSON.stringify(huge), '{"__proto__":{"length":4}}', '[{"toString":1},1,2,3]'];
  const perType = { match: ['"hola"', 'true', '0'], order: ['"hola"', 'false', '0', '[null,0,1,2]', '[0,null,1,2]'], write: [JSON.stringify('x'.repeat(41)), '""', '5', 'true', JSON.stringify('😀'.repeat(21))], multiple: ['"0"', 'true', '[0]', '4'] };
  for (let index = 0; index < 5; index++) {
    const [a, b] = await at([ana, beto], 'question', index);
    const { question } = a.room.round;
    const list = [...always, ...perType[question.t]];
    for (let i = 0; i < list.length; i += 20) {
      for (const raw of list.slice(i, i + 20)) {
        ana.ws.send(`{"t":"answer","index":${index},"answer":${raw}}`);
        const err = await ana.ws.waitFor('error');
        assert.deepEqual([err.re, err.code, err.details], ['answer', 'validation', { field: 'answer' }], `${question.t}: ${raw.slice(0, 60)}`);
      }
      srv.ctx.limiter.reset('ws-msg', srv.ctx.gateway.connectionsOfUser(ana.id)[0].id);
    }
    ana.ws.send({ t: 'answer', index });                                // sin respuesta
    await waitError(ana.ws, 'validation');
    for (const bad of ['0', [], {}, null, 1.5, -1, 9]) {
      ana.ws.send({ t: 'answer', index: bad, answer: correctAnswerFor(question) });
      assert.ok(['validation', 'stale_question'].includes((await ana.ws.waitFor('error')).code));
    }
    if (question.t === 'write') { // letras sueltas, de derecha a izquierda, enormes al normalizar…: es un fallo y ya está
      ana.ws.send(`{"t":"answer","index":${index},"answer":"\\ud83d\\u202e\\u0000\\ufdfa${'\\ufdfa'.repeat(20)}"}`);
      assert.equal(typeof (await ana.ws.waitFor('answer_ack', { where: (m) => m.index === index })).answer, 'string');
    } else answer(ana.ws, a, true);
    answer(beto.ws, b, true);
    await waitPhase(ana.ws, 'reveal', index);
    srv.ctx.limiter.reset('ws-msg', srv.ctx.gateway.connectionsOfUser(ana.id)[0].id);
  }
  const final = await waitPhase(ana.ws, 'finished');
  assert.deepEqual(final.room.results.ranking.map((r) => r.correctCount).sort(), [3, 5]);
  assert.deepEqual(failures, [], 'nada acaba en un fallo interno');
  assert.equal((await srv.client().get('/healthz')).status, 200);
});

test('batalla rápida: salen mezcladas si todos las admiten, y ninguna si uno no', async (t) => {
  const srv = await startOnlineServer({ packs: WITH_FORMATS });
  t.after(() => srv.close());
  const battle = async (players) => {
    for (const p of players) { p.ws.drain(); p.ws.send({ t: 'queue_join' }); }
    const finals = await playMatch(players, (index, i) => i === 0);
    const types = [];
    for (const { room } of players[0].ws.messages.filter((m) => m.t === 'room')) if (room.phase === 'question') types[room.round.index] = room.round.question.t;
    for (const p of players) {
      assertNoLeaks(p.ws.messages);
      p.ws.send({ t: 'room_leave' });
      await p.ws.waitFor('room_left');
      p.ws.messages.length = 0;
    }
    return { types, finals };
  };
  const [ana, beto, old] = [await newPlayer(srv), await newPlayer(srv), await srv.player()];
  let news = 0;
  for (let i = 0; i < 6; i++) {
    const { types, finals } = await battle([ana, beto]);
    assert.equal(types.length, 7);
    const count = types.filter(isNewFormat).length;
    assert.ok(count <= 2, `como mucho el 30 %: ${types}`);
    assert.ok(!types.some((type, at) => isNewFormat(type) && isNewFormat(types[at + 1])), `nunca dos seguidas: ${types}`);
    assert.equal(finals[0].room.results.ranking[0].correctCount, 7);
    news += count;
  }
  assert.ok(news > 0, 'alguna ha salido');
  for (let i = 0; i < 3; i++) assert.ok(!(await battle([ana, old])).types.some(isNewFormat), 'una pestaña antigua basta para que no salgan');
});

test('pestañas de la versión anterior: elegir sin formatos nuevos, avisar y no entrar a medias', async (t) => {
  const srv = await fixedServer(t, [MATCH, CLASSIC, WORD], { timings: { secondMs: 400, reconnectGraceMs: 3000, classHostGraceMs: 3000 } });
  const { teacher, code } = await classRoom(srv);
  const lucia = await joinGuest(srv, code, 'Lucía');
  const old = await joinGuest(srv, code, 'Tableta vieja', false);

  // Un invitado antiguo: la partida se queda con las de siempre.
  teacher.ws.send({ t: 'room_start' });
  const plain = await waitPhase(old.ws, 'question', 0);
  assert.deepEqual([plain.room.round.total, plain.room.round.question.t], [1, 'multiple']);
  const shorter = await waitError(teacher.ws, 'players_outdated');
  assert.deepEqual([shorter.re, shorter.details], [null, { players: [old.id], total: 1 }], 'el profe sabe por qué sale tan corta');
  assert.match(shorter.message, /solo hay 1 pregunta.*Tableta vieja/);
  teacher.ws.drain();
  teacher.ws.send({ t: 'host_end' });
  await waitPhase(teacher.ws, 'finished');
  teacher.ws.send({ t: 'room_again' });
  await waitPhase(teacher.ws, 'lobby');

  // Un paquete solo de las nuevas: no se empieza y se dice quién tiene que recargar.
  const { questions } = srv.services;
  const pick = questions.pickQuestions;
  questions.pickQuestions = (opts) => pick(opts).filter((q) => isNewFormat(q.t));
  teacher.ws.send({ t: 'room_start' });
  const blocked = await waitError(teacher.ws, 'players_outdated');
  assert.deepEqual(blocked.details, { players: [old.id] });
  assert.match(blocked.message, /recargar.*Tableta vieja/);

  // Recarga (mismo asiento, ahora con formats) y ya se puede.
  await old.ws.close();
  const reloaded = await srv.guest(old.token, { formats: true });
  assert.equal(reloaded.session.room.here, true);
  teacher.ws.drain();
  teacher.ws.send({ t: 'room_start' });
  const live = await waitPhase(reloaded.ws, 'question', 0);
  assert.equal(live.room.round.total, 2);

  // Vuelve con una pestaña antigua: ni la ve ni pierde el sitio.
  await reloaded.ws.close();
  const stale = await srv.guest(old.token, { formats: false });
  assert.deepEqual([stale.session.room.here, stale.session.room.code], [false, code]);
  const refused = await waitError(stale.ws, 'client_outdated');
  assert.deepEqual([refused.re, refused.details], [null, { reason: 'client_outdated' }]);
  for (const msg of [{ t: 'room_resume' }, { t: 'room_join', code, name: 'Tableta vieja' }]) {
    stale.ws.send(msg);
    assert.equal((await waitError(stale.ws, 'client_outdated')).re, msg.t);
  }
  answer(stale.ws, live, true);
  await waitError(stale.ws, 'not_in_room');
  const intruder = await srv.guest();
  intruder.ws.send({ t: 'room_join', code, name: 'Nuevo' });
  await waitError(intruder.ws, 'client_outdated');
  assert.ok(![...stale.ws.messages, ...intruder.ws.messages].some((m) => m.t === 'room'));
  assert.ok(!(await waitRoom(lucia.ws, (room) => room.phase === 'question')).room.players.some((p) => p.name === 'Nuevo'));
  const fresh = await srv.guest(old.token, { formats: true });
  const seat = await waitRoom(fresh.ws);
  assert.deepEqual([seat.you.id, seat.room.phase, seat.room.round.question], [old.id, 'question', live.room.round.question]);

  // El profe recarga con la pestaña antigua: la clase queda en pausa hasta que vuelva con la buena.
  await teacher.ws.close();
  const oldBoard = await srv.connectWs({ client: teacher.client });
  await waitError(oldBoard, 'client_outdated');
  assert.equal((await waitRoom(lucia.ws, (room) => room.paused)).room.pausedReason, 'host_disconnected');
  teacher.ws = await srv.connectWs({ client: teacher.client, query: formatsQuery(true) });
  assert.equal((await waitRoom(teacher.ws)).room.paused, false);
  teacher.ws.send({ t: 'host_end' });
  await waitPhase(teacher.ws, 'finished');

  // Terminada, una pestaña antigua sí puede entrar a ver el resultado.
  await fresh.ws.close();
  assert.equal((await srv.guest(old.token)).session.room.here, true);

  // Si la antigua es la del anfitrión, el aviso es para él.
  const host = await srv.player();
  const mate = await newPlayer(srv);
  await privateRoom(host, [mate]);
  await readyAndStart(host, [mate]);
  await waitError(host.ws, 'client_outdated');
});
