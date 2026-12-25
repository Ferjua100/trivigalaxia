// En una partida solo de Tictac y Hucha, 4 de cada 10 son de hacer (docs/HACER.md §6), modo a modo: partida, supervivencia, Campaña y jefe, repaso, reto diario,
// deberes, sala, batalla rápida y clase. En una mezcla con otros planetas, el tope de siempre; en Contrarreloj, en la Escalera y con una pestaña antigua, ninguna.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isNewFormat } from '../../shared/formats.js';
import { handsShare } from '../../shared/hands.js';
import { dayIn, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { BEFORE, DOING_PACKS, NOW, isHands, longestRun } from '../hacer-kit.js';
import { startTestServer } from '../helpers.js';
import { playMatch, privateRoom, readyAndStart, startOnlineServer, waitRoom } from '../rt-kit.js';
import { ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const ONLY = DOING_PACKS.slice(0, 2), OWN = ['tic', 'hucha'], MIXED = ['tic', 'hucha', 'beta'];
async function start(t, packs = DOING_PACKS) {
  const srv = await startTestServer({ packs });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  return srv;
}
const hands = (list) => list.filter(isHands).length, news = (list) => list.filter((q) => isNewFormat(q.t)).length;
/** La regla, en la lista entera de una partida: su parte justa, nunca dos de hacer seguidas y al menos 3 de cada 10 de elegir. */
function assertDoing(list, label = '') {
  const text = `${label}: ${list.map((q) => q.t)}`;
  assert.equal(hands(list), handsShare(list.length), text);
  assert.equal(longestRun(list, isHands), 1, text);
  assert.ok(list.length - news(list) >= Math.round(list.length * 0.3), text);
}
/** La de siempre: 3 de cada 10 de formato nuevo como mucho, y sin ir dos seguidas. */
function assertUsual(list, label = '') {
  const text = `${label}: ${list.map((q) => q.t)}`;
  assert.ok(news(list) <= Math.max(1, Math.floor(list.length * 0.3)), text);
  assert.ok(longestRun(list, (q) => isNewFormat(q.t)) <= 1, text);
}
const play = async (client, body) => (await playToEnd(client, (await startGame(client, body)).question)).questions;

test('partida: de Fácil a Experto y en Automática, 4 de 10; con otro planeta, el tope de siempre; con una pestaña antigua, ninguna', async (t) => {
  const srv = await start(t), { client } = await srv.registerUser({ grade: 6 });
  for (const difficulty of [1, 2, 3, 4, 'auto']) for (const packIds of [['tic'], ['hucha'], OWN]) assertDoing(await play(client, { mode: 'classic', packIds, difficulty, sounds: 1, ...NOW }), `${packIds} ${difficulty}`);
  for (let i = 0; i < 6; i++) assertUsual(await play(client, { mode: 'classic', packIds: MIXED, difficulty: 1, ...NOW }), 'mezcla');
  for (const formats of [0, 1, 2]) for (let i = 0; i < 3; i++) {
    const old = await play(client, { mode: 'classic', packIds: OWN, difficulty: 1, ...BEFORE, formats });
    assert.equal(hands(old), 0);
    assertUsual(old, `formats ${formats}`);
  }
});

test('supervivencia: 4 en cada tramo de 10, y cuando se acaban las de hacer sigue con las demás; en Contrarreloj y en la Escalera, ninguna', async (t) => {
  const srv = await start(t), { client } = await srv.registerUser();
  let { question } = await startGame(client, { mode: 'survival', packIds: OWN, difficulty: 1, ...NOW });
  const seen = [];
  while (seen.length < 100) { seen.push(question); ({ question } = await ok(sendAnswer(client, question, true, { advance: true }))); }
  await ok(client.post('/api/games/current/abandon'));
  for (let from = 0; from < 40; from += 10) assert.equal(hands(seen.slice(from, from + 10)), 4, `desde la ${from}`);
  assert.equal(new Set(seen.map((q) => q.id)).size, 100, 'ninguna se repite');
  assert.ok(longestRun(seen, isHands) === 1);
  for (const mode of ['timeattack', 'ladder']) {
    ({ question } = await ok(client.post('/api/games', { mode, packIds: OWN, difficulty: 1, views: 99, ...NOW })));
    for (let i = 0; i < 10; i++) {
      assert.ok(['multiple', 'truefalse'].includes(question.t), `${mode}: ${question.t}`);
      ({ question } = await ok(sendAnswer(client, question, true, { advance: true })));
      if (!question) ({ question } = await ok(client.post('/api/games/current/next')));
    }
    await ok(client.post('/api/games/current/abandon', { views: 99 }));
  }
});

test('Campaña: los nueve niveles y el jefe', async (t) => {
  const srv = await start(t), { client } = await srv.registerUser();
  for (let level = 1; level <= 10; level++) assertDoing(await play(client, { mode: 'adventure', packId: 'tic', level, ...NOW }), `nivel ${level}`);
  for (let level = 1; level <= 3; level++) assert.equal(hands(await play(client, { mode: 'adventure', packId: 'hucha', level, ...BEFORE })), 0);
});

test('repaso: solo con falladas de esos planetas, 4 de 10; con otras, el tope de siempre', async (t) => {
  const srv = await start(t), { client, id: userId } = await srv.registerUser();
  const fail = (packId, want) => { for (const q of srv.services.packs.get(packId).questions.filter((x) => x.d === 1 && want(x)).slice(0, 10)) srv.services.activity.recordAnswer({ userId, questionId: q.id, packId, difficulty: 1, correct: false, ms: 10, mode: 'classic' }); };
  for (const id of OWN) { fail(id, isHands); fail(id, (q) => q.t === 'multiple' && !q.snd); }
  assertDoing(srv.services.review.pick(userId, { ...NOW, count: 10 }), 'elegidas');
  assertDoing(await play(client, { mode: 'review', ...NOW }), 'repaso');
  assert.equal(hands(srv.services.review.pick(userId, { ...BEFORE, count: 10 })), 0);
  fail('beta', (q) => q.t === 'multiple');
  let mixed = 0;
  for (let i = 0; i < 30; i++) { const list = srv.services.review.pick(userId, { ...NOW, count: 10 }); if (new Set(list.map((q) => q.packId)).has('beta')) { assertUsual(list, 'repaso con otro'); mixed += 1; } }
  assert.ok(mixed > 0);
});

test('reto diario: en el juego de verdad no entran, porque se compran; si el profe dejara solo esos, 4 de 10 y las mismas para todos', async (t) => {
  const srv = await start(t, ONLY), { dailyChallenge } = srv.services;
  for (let day = 0; day < 30; day++) {
    const list = dailyChallenge.questionsFor(dayIn(srv, day));
    assert.deepEqual([list.length, hands(list), longestRun(list, isHands) <= 2], [10, 4, true]);
    assert.deepEqual(dailyChallenge.questionsFor(dayIn(srv, day)).map((q) => q.id), list.map((q) => q.id));
  }
  const ana = await srv.registerUser();
  assert.equal(hands(await play(ana.client, { mode: 'daily', ...NOW })), 4);
  const usual = await start(t, [{ ...DOING_PACKS[0], unlock: { type: 'coins', price: 500 } }, DOING_PACKS[2]]);
  for (let day = 0; day < 30; day++) assert.equal(hands(usual.services.dailyChallenge.questionsFor(dayIn(usual, day))), 0);
});

test('deberes: al proponer 5, 10, 15 o 20; al cambiar una; el orden de cada alumno; y con la pestaña antigua del profe, ninguna', async (t) => {
  const srv = await start(t), profe = await newTeacher(srv), group = await newGroup(profe);
  const preview = async (extra) => (await ok(profe.client.post('/api/groups/homework/preview', { packIds: OWN, difficulty: 1, count: 10, ...NOW, ...extra }))).questions;
  for (const count of [5, 10, 15, 20]) for (let i = 0; i < 5; i++) {
    const list = await preview({ count });
    assert.deepEqual([list.length, hands(list), list.length - news(list) >= Math.round(count * 0.3)], [count, handsShare(count), true]);
    assert.equal(hands(await preview({ count, ...BEFORE })), 0);
    const mixed = await preview({ count, packIds: MIXED });
    assert.ok(news(mixed) <= Math.max(1, Math.floor(count * 0.3)));
  }
  // cambiar una: si era de hacer sale otra de hacer, y si no, no
  const list = await preview();
  for (const want of [isHands, (q) => q.t === 'multiple']) {
    const at = list.findIndex(want), next = await preview({ keepIds: list.map((q, i) => (i === at ? null : q.id)), excludeIds: [list[at].id] });
    assert.deepEqual([isHands(next[at]), hands(next)], [isHands(list[at]), 4]);
  }
  // elegidas a mano, 6 de hacer de 10: caben sin ir tres seguidas
  const all = OWN.flatMap((id) => srv.services.packs.get(id).questions.filter((q) => q.d === 1));
  const questionIds = [...all.filter(isHands).slice(0, 6), ...all.filter((q) => q.t === 'multiple').slice(0, 4)].map((q) => q.id);
  const { homework: [homework] } = await ok(profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Reloj', packIds: OWN, difficulty: 1, questionIds, dueDay: dayIn(srv, 2) }));
  const orders = new Set();
  for (let i = 0; i < 5; i++) {
    const kid = await newStudent(srv, group), done = await play(kid.client, { mode: 'homework', homeworkId: homework.id, ...NOW });
    assert.deepEqual([hands(done), longestRun(done, isHands) <= 2], [6, true]);
    orders.add(done.map((q) => q.id).join());
  }
  assert.ok(orders.size > 1, 'cada alumno, en su orden');
});

/** Las preguntas de una partida online, tal como las ha recibido ese jugador. */
const asked = (who) => [...new Map(who.ws.messages.filter((msg) => msg.t === 'room' && msg.room.phase === 'question').map((msg) => [msg.room.round.index, msg.room.round.question])).values()];

test('sala privada y batalla rápida: 4 de 10 si solo hay de esos planetas y todas las pestañas saben enseñarlo', async (t) => {
  const srv = await startOnlineServer({ packs: ONLY }), mix = await startOnlineServer({ packs: DOING_PACKS });
  t.after(async () => { await srv.close(); await mix.close(); });
  const room = async (where, levels, config) => {
    const [ana, beto] = [await where.player({ formats: levels[0] }), await where.player({ formats: levels[1] })];
    await privateRoom(ana, [beto], { questionCount: 10, seconds: 10, ...config });
    await readyAndStart(ana, [beto]);
    await playMatch([ana, beto]);
    return asked(beto);
  };
  for (const packIds of [['tic'], ['hucha'], OWN]) assertDoing(await room(srv, [3, 3], { packIds }), `sala ${packIds}`);
  assert.equal(hands(await room(srv, [3, 2], { packIds: OWN })), 0);
  assertUsual(await room(mix, [3, 3], { packIds: MIXED }), 'sala mezclada');
  for (const [levels, own] of [[[3, 3], true], [[2, 3], false]]) {
    const pair = [];
    for (const formats of levels) pair.push(await srv.player({ formats }));
    pair.forEach((p) => p.ws.send({ t: 'queue_join' }));
    await playMatch(pair);
    const list = asked(pair[0]);
    if (own) assertDoing(list, 'batalla'); else assert.equal(hands(list), 0);
  }
});

test('clase con pizarra: 4 de 10, también en las revanchas, sin repetir mientras haya; con un alumno en una pestaña antigua, ninguna', async (t) => {
  const srv = await startOnlineServer({ packs: DOING_PACKS });
  t.after(() => srv.close());
  for (const [level, own] of [[3, true], [2, false]]) {
    const teacher = await srv.player({ teacher: true, formats: 3 });
    teacher.ws.send({ t: 'room_create', mode: 'class', config: { packIds: OWN, questionCount: 10, seconds: 10 } });
    const { code } = (await waitRoom(teacher.ws, (r) => r.phase === 'lobby')).room, kids = [];
    for (const [name, formats] of [['Lucía', 3], ['Marcos', level]]) {
      const kid = await srv.guest(true, { formats });
      kid.ws.send({ t: 'room_join', code, name });
      await waitRoom(kid.ws, (r) => r.code === code);
      kids.push(kid);
    }
    teacher.ws.send({ t: 'room_start' });
    await playMatch(kids);
    const first = asked(kids[0]);
    if (own) assertDoing(first, 'clase'); else assert.equal(hands(first), 0);
    if (!own) continue;
    // hay 20 de hacer y salen 4 cada vez: en cinco partidas no se repite ninguna, y en la sexta vuelven solo las cuatro primeras
    const { usedQuestionIds } = srv.online.rooms.get(code), before = new Set(first.map((q) => q.id));
    for (const round of [2, 3, 4, 5, 6]) {
      kids.forEach((kid) => { kid.ws.messages.length = 0; });
      teacher.ws.send({ t: 'room_again' });
      await waitRoom(kids[0].ws, (r) => r.phase === 'lobby');
      teacher.ws.send({ t: 'room_start' });
      await playMatch(kids);
      const now = asked(kids[0]);
      assertDoing(now, `revancha ${round}`);
      assert.deepEqual(now.filter((q) => before.has(q.id)).map((q) => q.id).sort(), round < 6 ? [] : first.filter(isHands).map((q) => q.id).sort());
      now.forEach((q) => before.add(q.id));
      assert.ok(now.every((q) => usedQuestionIds.has(q.id)));
    }
  }
});
