// Tocar el mapa, poner el reloj y pagar de un paquete de profe, jugando juntos (docs/FORMATOS.md §5): modo clase con pizarra e informe, sala privada y
// El Gran Viaje, con paquetes en los que no hay de otra cosa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAP_PACKS, TYPES, assertClosed, packOf, questionsOf, rightFor, sources, wrongFor } from '../editor-kit.js';
import { newTeacher } from '../clases-kit.js';
import { buyPack, setStore } from '../paquetes-kit.js';
import { assertNoLeaks, formatsQuery, privateRoom, readyAndStart, startOnlineServer, waitPhase, waitRoom } from '../rt-kit.js';
import { ok } from '../solo-kit.js';
import { FAST, TEST_PACKS, fakeMinis, inspectAll, robot, startBoardServer, startMatch, until } from '../tablero-kit.js';

const online = async (t) => { const srv = await startOnlineServer({ packs: MAP_PACKS }); t.after(() => srv.close()); return srv; };

test('modo clase: los tres tipos, la pizarra sin la respuesta hasta corregir, y el informe', async (t) => {
  const srv = await online(t), profe = await newTeacher(srv), pack = await packOf(profe, sources(9)), saved = await questionsOf(profe, pack);
  profe.ws = await srv.connectWs({ client: profe.client, query: formatsQuery(3) });
  profe.ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 30, packIds: [`custom:${pack.id}`] } });
  const { room: { code } } = await waitRoom(profe.ws, (room) => room.phase === 'lobby');
  const pupils = [];
  for (const name of ['Lucía', 'Marcos']) {
    const { ws } = await srv.guest(true, { formats: 3 });
    ws.send({ t: 'room_join', code, name });
    await waitRoom(ws, (room) => room.code === code);
    pupils.push(ws);
  }
  profe.ws.send({ t: 'room_start' });
  const types = new Set();
  for (let index = 0; index < 5; index++) {
    const [{ room: { round: { question } } }, board] = await Promise.all([waitPhase(pupils[0], 'question', index), waitPhase(profe.ws, 'question', index)]);
    for (const shown of [question, board.room.round.question]) assertClosed(shown);
    types.add(question.t);
    pupils[0].send({ t: 'answer', index, answer: rightFor(question, saved) });
    pupils[1].send({ t: 'answer', index, answer: wrongFor(question, saved) });
    const { room: { round: { reveal } } } = await waitPhase(profe.ws, 'reveal', index);
    assert.deepEqual(reveal.results.map((line) => line.correct).sort(), [false, true], question.q);
    assert.match(reveal.explanation, /Explicación/);
    if (question.t === 'tap') assert.ok(reveal.texts[rightFor(question, saved)], 'al corregir, el nombre del sitio');
    else assert.equal(reveal.texts.t, question.t);
    profe.ws.send({ t: 'host_next' });
  }
  assert.ok(types.size >= 2);
  const final = await waitPhase(profe.ws, 'finished');
  const { report } = await ok(profe.client.get(`/api/class-reports/${final.you.reportId}`));
  assert.ok(report.questions.length === 5 && report.questions.every((q) => q.packId === `custom:${pack.id}` && types.has(q.t)));
  assert.equal((await profe.client.get(`/api/class-reports/${final.you.reportId}/csv`)).status, 200);
});

test('sala privada con paquetes todos del mismo tipo: se juega entera y nadie recibe la respuesta antes', async (t) => {
  const srv = await online(t);
  for (const type of TYPES) {
    const host = await srv.player({ formats: 3 }), guest = await srv.player({ formats: 3 });
    srv.makeTeacher(host);
    const pack = await packOf(host, sources(11, [type])), saved = await questionsOf(host, pack);
    await privateRoom(host, [guest], { packIds: [`custom:${pack.id}`], questionCount: 5 });
    await readyAndStart(host, [guest]);
    for (let index = 0; index < 5; index++) {
      const [{ room }] = await Promise.all([host, guest].map((who) => waitPhase(who.ws, 'question', index)));
      const { question } = room.round;
      assert.equal(question.t, type);
      assertClosed(question);
      host.ws.send({ t: 'answer', index, answer: rightFor(question, saved) });
      guest.ws.send({ t: 'answer', index, answer: wrongFor(question, saved) });
    }
    const { room } = await waitPhase(host.ws, 'finished');
    assert.equal(room.phase, 'finished');
    assertNoLeaks(guest.ws.messages, null);
  }
});

test('El Gran Viaje con tres paquetes que solo tienen de estos: se pueden elegir, salen y se llega al final', async (t) => {
  const srv = await startBoardServer({ packs: [...TEST_PACKS, { id: 'plano', unlock: { type: 'free' }, mapQuestions: true }], minis: fakeMinis(), timings: FAST });
  t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), other = await srv.registerUser(), saved = [], packs = [];
  for (const type of TYPES) {
    const pack = await packOf(profe, sources(11, [type]), `Todo ${type}`);
    await setStore(profe, pack, { on: true, price: 0 });
    await ok(buyPack(other, pack));
    packs.push(`custom:${pack.id}`);
    saved.push(...await questionsOf(profe, pack));
  }
  const people = [await srv.connect(profe, { formats: '3' }), await srv.connect(other, { formats: '3' })], types = new Set();
  const byHand = (msg, who) => {
    const mine = msg.you?.question;
    if (!mine || mine.taken || !['pregunta', 'ballena-pregunta', 'ballena-segunda'].includes(msg.game?.phase)) return false;
    assertClosed(mine.q);
    if (![null, msg.you.index].includes(msg.game.turn)) return false;             // en el turno de otra persona, solo mira
    types.add(mine.q.t);
    who.ws.send({ t: 'bd_answer', rid: `x${msg.game.seq}`, seq: msg.game.seq, answer: rightFor(mine.q, saved) });
    return true;
  };
  await startMatch(people[0], people.slice(1), { packs });
  for (const who of people) robot(srv, who, { on: byHand });
  await until(people[0], (msg) => msg.room.phase === 'finished' || msg.game?.phase === 'final', { timeout: 60_000, label: 'acabar' });
  assert.deepEqual([...types].sort(), [...TYPES].sort());
  inspectAll(people);
  assert.deepEqual(srv.warnings, []);
});
