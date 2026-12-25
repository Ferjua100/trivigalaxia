// Preguntas con imagen jugando: partida individual, repaso, reto diario, clase, informe, deberes y seguimiento, y lo guardado antes de que las hubiera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startOnlineServer, waitRoom, answer, assertNoLeaks } from '../rt-kit.js';
import { abandon, answerSome, newGroup, newStudent, newTeacher, sendHomework, startHomework } from '../clases-kit.js';
import { assertPictures, assertNoRefs, startImageServer } from '../imagenes-kit.js';
import { ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

test('partida individual: imágenes en la pregunta, al reanudar, en la corrección y en el resumen', async (t) => {
  const srv = await startImageServer(t);
  const { client, id } = await srv.registerUser();
  // Las ya vistas salen las últimas: así tocan cinco con imagen en la pregunta y cinco en las respuestas.
  const all = srv.services.packs.get('dibujos').byDifficulty[2];
  const fresh = new Set([...all.filter((q) => q.img && !q.oi).slice(0, 5), ...all.filter((q) => q.oi).slice(0, 5)]);
  srv.services.questions.markSeen(id, all.filter((q) => !fresh.has(q)).map((q) => q.id));
  let { question } = await startGame(client, { mode: 'classic', packIds: ['dibujos'], difficulty: 2 });
  const shown = [];
  for (let n = 1; question; n++) {
    assertNoRefs(question);
    assertPictures(srv, question);
    shown.push(question);
    const resumed = await ok(client.get('/api/games/current'));
    assert.deepEqual([resumed.question.options, resumed.question.image, resumed.question.optionImages], [question.options, question.image, question.optionImages], 'al reanudar no se baraja otra vez');
    const body = await ok(sendAnswer(client, question, n % 3 !== 0));
    assertNoRefs(body);
    if (body.finished) break;
    const { lastQuestion } = await ok(client.get('/api/games/current'));
    assert.deepEqual([lastQuestion.options, lastQuestion.image, lastQuestion.optionImages], [question.options, question.image, question.optionImages]);
    ({ question } = await ok(client.post('/api/games/current/next')));
  }
  const last = await client.get('/api/games/last');
  assertNoRefs(last.body);
  const { answers } = last.body.result.summary;
  assert.deepEqual(answers.map((a) => [a.id, a.options, a.image, a.optionImages]), shown.map((q) => [q.id, q.options, q.image, q.optionImages]));
  assert.ok(shown.some((q) => q.image) && shown.some((q) => q.optionImages));

  // El resumen que se guardó con la versión anterior sigue saliendo, sin imágenes.
  const old = { summary: { score: 5, answers: [{ number: 1, id: 'alfa-1-001', q: '¿?', options: null }] }, rewards: {} };
  srv.services.users.setData(id, 'solo:last', old);
  assert.deepEqual((await ok(client.get('/api/games/last'))).result.summary.answers, [{ ...old.summary.answers[0], image: null, optionImages: null, map: null, sound: null }]);
});

test('repaso y reto diario también las llevan', async (t) => {
  const srv = await startImageServer(t, { packs: [{ id: 'dibujos', imageOnly: true }] });
  const { client } = await srv.registerUser();
  const first = await startGame(client, { mode: 'classic', packIds: ['dibujos'], difficulty: 1 });
  await playToEnd(client, first.question, () => false);
  for (const mode of ['review', 'daily']) {
    const { questions, end } = await playToEnd(client, (await startGame(client, { mode })).question);
    for (const q of questions) { assertNoRefs(q); assertPictures(srv, q); }
    assert.equal(end.summary.answers.length, questions.length);
  }
});

test('clase: proyector y mandos con las mismas imágenes, precarga de la siguiente y copia en el informe', async (t) => {
  const srv = await startImageServer(t, { start: startOnlineServer });
  const teacher = await srv.player({ teacher: true });
  teacher.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 20, packIds: ['dibujos'] } });
  const { room: { code, preload } } = await waitRoom(teacher.ws, (room) => room.phase === 'lobby');
  assert.deepEqual(preload, []);
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name: 'Lucía' });
  await waitRoom(teacher.ws, (room) => room.players.length === 1);
  teacher.ws.send({ t: 'room_start' });
  const seen = [];
  for (let index = 0; index < 5; index++) {
    const board = await waitRoom(teacher.ws, (room) => room.phase === 'question' && room.round.index === index);
    const pad = await waitRoom(guest.ws, (room) => room.phase === 'question' && room.round.index === index);
    assert.deepEqual(pad.room.round.question, board.room.round.question);
    assertPictures(srv, board.room.round.question);
    seen.push(board.room.round.question);
    answer(guest.ws, pad, index % 2 === 0);
  }
  const final = await waitRoom(teacher.ws, (room) => room.phase === 'finished');
  assertNoLeaks(guest.ws.messages);
  assertNoRefs(guest.ws.messages);
  assertNoRefs(teacher.ws.messages);

  // La precarga: justo las de la pregunta que viene, en orden alfabético, y nada mientras hay una pregunta abierta.
  const rooms = guest.ws.messages.filter((m) => m.t === 'room').map((m) => m.room);
  const next = { countdown: () => 0, reveal: (r) => r.round.index + 1, scoreboard: (r) => (r.round?.index ?? 0) + 1 };
  const phases = new Set();
  for (const room of rooms) {
    const coming = seen[next[room.phase]?.(room) ?? -1];
    if (coming) phases.add(room.phase);
    assert.deepEqual(room.preload, coming ? [coming.image, ...(coming.optionImages ?? [])].filter(Boolean).map((p) => p.src).sort() : [], room.phase);
    if (coming && room.phase !== 'countdown') assert.ok(!JSON.stringify(room).includes(coming.q), 'de la siguiente pregunta no viaja nada más');
  }
  assert.ok(phases.has('countdown') && phases.has('reveal'));

  const url = `/api/class-reports/${final.you.reportId}`;
  const { report } = await ok(teacher.client.get(url));
  assertNoRefs(report);
  assert.deepEqual(report.questions.map((q) => [q.id, q.options, q.image, q.optionImages]), seen.map((q) => [q.id, q.options, q.image, q.optionImages]));

  // Un informe guardado con la versión anterior.
  const row = srv.db.prepare('SELECT report FROM class_reports WHERE id = ?').get(final.you.reportId);
  const stored = JSON.parse(row.report);
  for (const q of stored.questions) { delete q.img; delete q.alt; delete q.oi; }
  srv.db.prepare('UPDATE class_reports SET report = ? WHERE id = ?').run(JSON.stringify(stored), final.you.reportId);
  const old = (await ok(teacher.client.get(url))).report;
  assert.ok(old.questions.every((q) => q.image === null && q.optionImages === null && q.q));
  assert.equal((await teacher.client.get(`${url}/csv`)).status, 200);
});

test('deberes y seguimiento: copia con imágenes, y los deberes de antes siguen valiendo', async (t) => {
  const srv = await startImageServer(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const ana = await newStudent(srv, group);
  const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { packIds: ['dibujos'], difficulty: 1, count: 10 }));
  assertNoRefs(questions);
  for (const q of questions) assertPictures(srv, q);

  const homework = await sendHomework(srv, profe, group, { packIds: ['dibujos'], count: 10 });
  const { body } = await answerSome(ana, await startHomework(ana, homework), { count: 1 });
  assertNoRefs(body);
  const { question } = body;
  assertPictures(srv, question);
  const again = await ok(ana.client.get('/api/games/current'));
  assert.deepEqual([again.question.options, again.question.optionImages], [question.options, question.optionImages]);
  await answerSome(ana, again, { decide: () => false });

  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  assertNoRefs(detail);
  assert.equal(detail.questions.length, 10);
  for (const q of detail.questions) assertPictures(srv, q);
  const { hardest } = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  assertNoRefs(hardest);
  assert.ok(hardest.length > 0);
  for (const q of hardest) assert.deepEqual([q.image, q.optionImages], [detail.questions.find((x) => x.id === q.id).image, detail.questions.find((x) => x.id === q.id).optionImages]);

  // Deberes de la versión anterior: la copia no tiene imágenes, aunque el planeta ahora sí.
  const old = await sendHomework(srv, profe, group, { packIds: ['dibujos'], title: 'De antes' });
  const row = JSON.parse(srv.db.prepare('SELECT questions FROM homework WHERE id = ?').get(old.id).questions);
  assert.ok(row.some((q) => q.img) || row.some((q) => q.oi));
  srv.db.prepare('UPDATE homework SET questions = ? WHERE id = ?').run(JSON.stringify(row.map(({ img, alt, oi, ...q }) => q)), old.id);
  const played = await startHomework(ana, old);
  assert.deepEqual([played.question.image, played.question.optionImages], [null, null]);
  await abandon(ana);
  assert.ok((await ok(profe.client.get(`/api/groups/homework/${old.id}`))).questions.every((q) => q.image === null && q.optionImages === null));
});

test('partida a medias guardada con la versión anterior: se sigue por donde iba', async (t) => {
  const srv = await startImageServer(t);
  const { client, id } = await srv.registerUser();
  const { question } = await startGame(client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const stored = srv.db.prepare('SELECT state FROM solo_games WHERE user_id = ?').get(id).state;
  assert.doesNotMatch(stored, /optionImages|"image"/, 'el estado guardado no cambia de forma');
  const { question: same } = await ok(client.get('/api/games/current'));
  assert.deepEqual([same.id, same.options, same.image, same.optionImages], [question.id, question.options, null, null]);
});
