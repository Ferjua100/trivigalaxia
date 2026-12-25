// Contestar haciendo en «El Gran Viaje» (docs/HACER.md y docs/TABLERO-ONLINE.md §3.3): casilla, estación y ballena, qué ve cada uno y cuándo, con qué
// pestañas sale, volver a media pregunta y seguir tras una actualización.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { handsVerdict } from '../../shared/hands.js';
import { BOARD_TIMES, answerMs } from '../../shared/tablero/online.js';
import { HAND_MADE, ODD, assertSealed, isHands } from '../hacer-kit.js';
import { FAST, SLOW, TEST_PACKS, act, fails, fakeMinis, inspectAll, last, onTurn, phaseIs, reach, rig, robot, sleep, startBoardServer, startMatch, until } from '../tablero-kit.js';

const PACKS = [...TEST_PACKS, { id: 'manos', hands: true, unlock: { type: 'free' }, handsQuestions: true }];
const FIXED = [...TEST_PACKS, { id: 'manos', hands: true, unlock: { type: 'free' }, handsQuestions: HAND_MADE.map((q) => ({ ...q, id: q.id.replace('alfa', 'manos') })) }];
const [CLOCK, PAY] = ['manos-1-501', 'manos-1-502'];
const SLOWER = { ...SLOW, othersMs: 60_000 };
async function board(t, opts = {}) {
  const srv = await startBoardServer({ packs: FIXED, timings: SLOWER, minis: fakeMinis(), ...opts });
  t.after(() => srv.close());
  return srv;
}
/** Partida con el planeta de contestar haciendo. `levels`: qué sabe enseñar la pestaña de cada uno. */
async function match(srv, levels = [3, 3, 3], more = {}) {
  const people = [];
  for (const formats of levels) people.push(await srv.connect(await srv.registerUser(), { formats: String(formats) }));
  return { people, code: await startMatch(people[0], people.slice(1), { packs: ['manos', 'uno', 'dos'], ...more }) };
}
/** A partir de ahora sale esta pregunta, si las pestañas saben enseñarla. */
function force(srv, id) {
  const { questions } = srv.services, pick = questions.pickQuestions;
  questions.pickQuestions = (o) => (o.formats >= 3 && o.packIds.includes('manos') ? [questions.getQuestion(id)] : pick(o));
  return () => { questions.pickQuestions = pick; };
}
/** Quien juega tiene pendiente el emblema de ese planeta: se la juega sin tirar. */
async function station(srv, { people, code }, pack = 'manos') {
  await rig(srv, code, (game) => { Object.assign(game, { phase: 'turno' }); game.now = { ...game.now, retry: pack }; });
  const actor = onTurn(people);
  await act(actor, 'bd_retry');
  await Promise.all(people.map((who) => until(who, phaseIs('pregunta'))));
  return { actor, others: people.filter((who) => who !== actor) };
}
const mine = (who) => last(who).you.question;
/** Sin corregir, nadie recibe cómo se contesta; y nunca, lo que ha puesto otro. */
function assertSecret(people) {
  for (const who of people) for (const messages of who.log) for (const msg of messages) {
    if (msg.t === 'bd_room' && msg.you?.question && !msg.you.question.solution && isHands(msg.you.question.q)) assertSealed(msg.you.question.q, msg.game.phase);
    if (msg.t === 'bd_answered') assert.deepEqual(Object.keys(msg).sort(), ['answered', 'closing', 'endsAt', 'seq', 't']);
  }
}

test('en su estación: el tiempo de su tipo, nada antes de corregir, ninguna respuesta rara gasta el intento, y a cada uno lo suyo', async (t) => {
  for (const [id, type, good, other, bad] of [[CLOCK, 'clock', 320, 320, 265], [PAY, 'pay', [200, 100, 20, 20], [200, 100, 20, 10, 10], [200, 100]]]) {
    const srv = await board(t);
    force(srv, id);
    const it = await match(srv), { actor, others } = await station(srv, it), { game } = last(actor);
    assert.ok(it.people.every((who) => mine(who).q.id === id));
    assert.equal(game.ms, answerMs(1, type));
    assert.equal(game.ms, type === 'clock' ? answerMs(1, 'multiple') * 2.5 : answerMs(1, 'multiple') * 3);
    for (const odd of [...ODD, null, []]) await fails(others[0], 'bd_answer', { seq: game.seq, answer: odd }, 'validation');
    await fails(others[0], 'bd_answer', { seq: game.seq }, 'validation');
    assert.equal(mine(others[0]).taken, false);
    await act(others[0], 'bd_answer', { answer: bad });
    await act(others[1], 'bd_answer', { answer: other });
    await act(actor, 'bd_answer', { answer: good });
    await Promise.all(it.people.map((who) => until(who, phaseIs('solucion'))));
    for (const [who, answer, correct] of [[actor, good, true], [others[0], bad, false], [others[1], other, true]]) {
      const got = mine(who);
      assert.deepEqual([got.answer, got.correct, got.solution.texts.t], [answer, correct, type]);
      assert.equal(handsVerdict(got.solution.texts, got.answer).right, correct);
    }
    assert.equal(last(actor).game.question.right, true);
    assertSecret(it.people); inspectAll(it.people);
    assert.deepEqual(srv.warnings, []);
  }
});

test('manda la pestaña que menos sabe: con una de antes no salen, y vuelven en cuanto recarga', async (t) => {
  const srv = await board(t, { packs: PACKS }), it = await match(srv, [3, 3, 2]), room = srv.room(it.code), { questions } = srv.hub;
  const some = (n = 60) => Array.from({ length: n }, () => [...questions.forTurn(room, 'manos').values(), ...questions.forWhale(room, [...room.players.values()]).values()].map(({ q }) => q)).flat().some(isHands);
  assert.ok(!some());
  await it.people[2].ws.close();
  await srv.connect(it.people[2], { formats: '3' });
  await until(it.people[2], (msg) => msg.room.players.every((p) => p.connected));
  room.game.asked = [];
  assert.ok(some());
  const [one] = room.players.values(), { formats } = one;
  delete one.formats; // una sala guardada por una versión que no lo apuntaba
  assert.ok(!some());
  one.formats = formats;
});

test('en su casilla, como en cualquier mezcla: ni 4 de cada 10 ni ninguna (docs/HACER.md §6)', async (t) => {
  const srv = await board(t, { packs: PACKS }), it = await match(srv, [3, 3]), room = srv.room(it.code), { questions } = srv.services, pick = questions.pickQuestions, asked = [];
  questions.pickQuestions = (o) => { asked.push(o); return pick(o); };
  let seen = 0;
  for (let i = 0; i < 300; i++) { room.game.asked = []; seen += [...new Set(srv.hub.questions.forTurn(room, 'manos').values())].some(({ q }) => isHands(q)); }
  assert.ok(asked.length && asked.every((o) => o.own === null));
  // 10 de 110: lo normal son 27 de 300 por cada nivel que juega
  assert.ok(seen >= 5 && seen <= 100, `${seen} de 300`);
});

test('cuando contesta quien juega, a los demás les quedan los segundos de contestar haciendo: 15', async (t) => {
  const srv = await board(t, { timings: { ...SLOW, othersMs: BOARD_TIMES.othersMs, othersHandsMs: BOARD_TIMES.othersHandsMs, othersDoingMs: BOARD_TIMES.othersDoingMs } });
  force(srv, PAY);
  const { actor, others: [other] } = await station(srv, await match(srv, [3, 3]));
  await act(actor, 'bd_answer', { answer: [200, 100, 20, 20] });
  const { endsAt, closing } = await other.ws.waitFor('bd_answered'), left = endsAt - Date.now();
  assert.ok(closing && left > BOARD_TIMES.othersDoingMs - 1500 && left <= BOARD_TIMES.othersDoingMs + 100, `quedan ${left} ms`);
});

test('volver a media pregunta y una actualización del juego: la misma pregunta y lo que cada cual había puesto', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-hacer-')), config = { DATA_DIR: join(root, 'data') }, servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const boot = async () => { const srv = await startBoardServer({ packs: FIXED, timings: { ...SLOWER, restartWaitMs: 5000, reconnectGraceMs: 5000 }, minis: fakeMinis(), config }); servers.push(srv); return srv; };
  let srv = await boot();
  force(srv, PAY);
  const it = await match(srv), { actor, others } = await station(srv, it), before = mine(actor).q, put = [200, 100, 20];
  await act(others[0], 'bd_answer', { answer: [20, 100, 200] });
  await others[0].ws.close(); await srv.connect(others[0], { formats: '3' });
  const back = await until(others[0], phaseIs('pregunta'));
  assert.deepEqual([back.you.question.answer, back.you.question.solution], [put, null]);
  await srv.stop();
  srv = await boot();
  await Promise.all(it.people.map((who) => srv.connect(who, { formats: '3' })));
  const now = await until(actor, (msg) => msg.room.phase === 'playing');
  assert.deepEqual([now.game.phase, now.you.question.q, now.you.question.taken], ['pregunta', before, false]);
  assert.deepEqual([mine(others[0]).answer, mine(others[0]).taken], [put, true]);
  await act(others[1], 'bd_answer', { answer: [200, 100, 20, 10, 10] });
  await act(actor, 'bd_answer', { answer: [200, 100, 20, 20] });
  await until(others[0], phaseIs('solucion'));
  assert.deepEqual([mine(others[0]).correct, mine(others[1])?.correct ?? true, mine(others[0]).solution.texts.amount], [false, true, 340]);
  assertSecret(it.people); inspectAll(it.people);
  assert.deepEqual(srv.warnings, []);
});

test('la ballena también las pregunta: a cada uno la suya, y se contesta igual', async (t) => {
  const srv = await board(t, { packs: PACKS }), people = [];
  for (let i = 0; i < 2; i++) people.push(await srv.connect(await srv.registerUser(), { formats: '3' }));
  const { questions } = srv.services, pick = questions.pickQuestions, list = ['clock', 'pay'].flatMap((type) => questions.getQuestion ? srv.services.packs.get('manos').questions.filter((q) => q.t === type && q.d === 1) : []);
  questions.pickQuestions = (o) => (o.formats >= 3 ? [list.find((q) => !(o.excludeIds ?? []).includes(q.id)) ?? list[0]] : pick(o));
  const stage = await reach(srv, people, 'ballena-pregunta');
  const asked = people.map((who) => mine(who)?.q).filter(Boolean);
  assert.ok(asked.length && asked.every(isHands), JSON.stringify(asked.map((q) => q.t)));
  stage.go();
  await until(people[0], (msg) => msg.game.phase !== 'ballena-pregunta', { timeout: 15_000 });
  assertSecret(people); inspectAll(people);
  assert.deepEqual(srv.warnings, []);
});

test('partidas enteras con robots: salen, se contestan y nadie se entera de nada antes de tiempo', { timeout: 100_000 }, async (t) => {
  const srv = await board(t, { packs: PACKS, timings: FAST });
  let found = 0;
  for (let n = 0; n < 8 && !found; n++) {
    const it = await match(srv, [3, 3], { mapa: n % 2 ? 'estelar' : 'juguete' });
    for (const who of it.people) robot(srv, who, { right: 0.5 });
    await until(it.people[0], (msg) => msg.room.phase === 'finished', { timeout: 40_000 });
    for (const who of it.people) for (const messages of who.log) found += messages.filter((msg) => msg.you?.question && isHands(msg.you.question.q)).length;
    assertSecret(it.people); inspectAll(it.people);
    for (const who of it.people) await who.ws.close();
    await sleep(20);
  }
  assert.ok(found > 0, 'no ha salido ninguna');
  assert.deepEqual(srv.warnings, []);
});
