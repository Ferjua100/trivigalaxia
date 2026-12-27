// Tocar el mapa en «El Gran Viaje» (docs/TABLERO-ONLINE.md §3.3 y docs/MAPAS.md §7): cuándo sale, qué ve cada uno y cuándo, la solución con lo que ha
// tocado quien juega, pasar cuando el mapa no baja, volver a media pregunta y seguir tras una actualización del juego.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { answerMs } from '../../shared/tablero/online.js';
import { answerText } from '../../shared/formats.js';
import { correctAnswerFor } from '../helpers.js';
import { MAP_NAME } from '../fixtures/maps.js';
import { assertNoNames, isTap, nameOf } from '../mapas-kit.js';
import { FAST, SLOW, TEST_PACKS, act, fails, fakeMinis, inspectAll, last, onTurn, phaseIs, rig, robot, sleep, startBoardServer, startMatch, until } from '../tablero-kit.js';

const RUMBO = { id: 'rumbo', imageOnly: true, maps: true, formatQuestions: true, mapQuestions: true };
const PACKS = [...TEST_PACKS, RUMBO];
const ISLET = 10;                    // el islote no vale nunca (wrongAnswerFor)
async function board(t, opts = {}) {
  const srv = await startBoardServer({ packs: PACKS, timings: SLOW, minis: fakeMinis(), ...opts });
  t.after(() => srv.close());
  return srv;
}
/** Partida con el planeta de los mapas. `levels`: qué sabe enseñar la pestaña de cada uno. */
async function match(srv, levels = [2, 2, 2], more = {}) {
  const people = [];
  for (const formats of levels) people.push(await srv.connect(await srv.registerUser(), { formats: String(formats) }));
  const code = await startMatch(people[0], people.slice(1), { packs: ['rumbo', 'uno', 'dos'], ...more });
  return { people, code };
}
/** Quien juega tiene pendiente el emblema del planeta de los mapas: se la juega sin tirar. Devuelve { actor, others }. */
async function station(srv, { people, code }, pack = 'rumbo') {
  await rig(srv, code, (game) => { Object.assign(game, { phase: 'turno' }); game.now = { ...game.now, retry: pack }; });
  const actor = onTurn(people);
  await act(actor, 'bd_retry');
  await Promise.all(people.map((who) => until(who, phaseIs('pregunta'))));
  return { actor, others: people.filter((who) => who !== actor) };
}
const mine = (who) => last(who).you.question;
const wrongZone = (q) => [ISLET, 7, 8, 5].find((n) => ![correctAnswerFor(q)].flat().includes(n));
/** Los nombres de zonas solo pueden viajar en la solución. */
function assertSecret(people) {
  for (const who of people) for (const messages of who.log) for (const msg of messages) {
    if (msg.t !== 'bd_room') { assertNoNames(msg, msg.t); continue; }
    const { you, ...rest } = msg;
    assertNoNames(rest, `${msg.game?.phase}: lo que ven todos`);
    if (you.question && !you.question.solution) assertNoNames(you, `${msg.game.phase}: lo suyo, sin corregir`);
  }
}

test('en su estación sale tocar el mapa: nada antes de tiempo, tiempo ×1,5 y a todos cómo se llama lo que se ha tocado', async (t) => {
  const srv = await board(t), it = await match(srv), { actor } = await station(srv, it), { people } = it, a = mine(actor);
  assert.ok(people.every((who) => isTap(mine(who).q)), 'la primera de un planeta de mapas es de tocar');
  assert.equal(a.q.map.src, `/maps/${MAP_NAME}`);
  const { game } = last(actor);
  assert.equal(game.ms, answerMs(srv.hub.questions.levelOf([...srv.room(it.code).players.values()].find((p) => p.userId === actor.id)), 'tap'));
  assert.ok(game.ms >= answerMs(3, 'multiple') * 1.5);
  for (const bad of ['roca', 0, 99, 1.5, [1], true]) await fails(actor, 'bd_answer', { seq: game.seq, answer: bad }, 'validation');
  const miss = wrongZone(a.q);
  await act(actor, 'bd_answer', { answer: miss });
  await Promise.all(people.map((who) => until(who, phaseIs('solucion'))));
  for (const { answer, solution, correct } of people.map(mine)) {
    assert.deepEqual([answer, correct, solution.texts[miss]], [miss, false, nameOf(miss)]);
    assert.deepEqual(Object.keys(solution.texts).map(Number).sort((x, y) => x - y), [...[solution.correctAnswer].flat(), miss].sort((x, y) => x - y));
  }
  assertSecret(people); inspectAll(people);
  assert.deepEqual(srv.warnings, []);
});

test('manda la pestaña más antigua de los que siguen: ninguna de tocar, y vuelven en cuanto recarga', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2, 1]), room = srv.room(it.code), { questions } = srv.hub;
  const types = (n = 6) => Array.from({ length: n }, () => [...questions.forTurn(room, 'rumbo').values(), ...questions.forWhale(room, [...room.players.values()]).values()].map(({ q }) => q.t)).flat();
  assert.ok(!types().includes('tap'));
  await it.people[2].ws.close();
  await srv.connect(it.people[2], { formats: '2' });
  await until(it.people[2], (msg) => msg.room.players.every((p) => p.connected));
  assert.ok(types().includes('tap'));
  // una sala guardada por una versión que no lo apuntaba: como si fuera de las antiguas, hasta que vuelva cada cual
  const [one] = room.players.values(), { formats } = one;
  delete one.formats;
  assert.ok(!types().includes('tap'));
  one.formats = formats;
  assert.ok(types().includes('tap'));
  // quien se ha ido ya no cuenta
  Object.assign(one, { formats: 1, left: true });
  assert.ok(types().includes('tap'));
  one.left = false;
});

test('en un planeta de mapas, una de cada dos es de tocar; cada nivel lleva su cuenta, y no se repite ninguna', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2]), room = srv.room(it.code), [one, two] = room.players.values();
  Object.assign(one, { difficulty: 1 }); Object.assign(two, { difficulty: 3 });
  const got = { [one.id]: [], [two.id]: [] }, ids = [];
  for (let i = 0; i < 12; i++) {
    room.game.turn = i % 2;
    for (const [id, { q }] of srv.hub.questions.forTurn(room, 'rumbo')) { got[id].push(q); ids.push(q.id); assert.equal(q.packId, 'rumbo'); }
  }
  assert.equal(new Set(ids).size, 12);
  for (const list of Object.values(got)) { const taps = list.filter(isTap).length; assert.ok(taps === 3, `${taps} de 6`); assert.ok(isTap(list[0]) && !isTap(list[1])); }
  assert.deepEqual(got[one.id].map((q) => q.d), Array(6).fill(1));
  assert.equal(JSON.stringify(room.game.mapTypes).includes('tap'), true, 'sobrevive a guardarse');
});

test('si el mapa no baja se puede pasar: no se espera al reloj, no cuenta como contestada y hay otra oportunidad', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2]), { actor, others: [other] } = await station(srv, it);
  await act(actor, 'bd_answer', { answer: null });
  const end = await until(other, phaseIs('solucion'));
  assert.deepEqual([end.you.question.taken, end.you.question.answer, end.you.question.correct, end.game.question.right, end.game.question.next], [true, null, false, false, 'segunda']);
  assert.deepEqual(Object.keys(end.you.question.solution.texts).map(Number), [end.you.question.solution.correctAnswer].flat());
  const stats = (who) => [...srv.room(it.code).players.values()].find((p) => p.userId === who.id).stats;
  assert.deepEqual([stats(actor), stats(other)].map(({ asked, answered }) => [asked, answered]), [[1, 0], [0, 0]], 'y a quien mira no se le cuenta');
  // en las demás, mandar nada sigue sin valer
  await act(actor, 'bd_next');
  const next = await until(actor, (msg) => msg.game.phase === 'pregunta' && msg.game.question.try === 2);
  assert.ok(!isTap(next.you.question.q));
  await fails(actor, 'bd_answer', { seq: next.game.seq, answer: null }, 'validation');
});

test('un mensaje sin respuesta no es «pasar»: se rechaza y se puede contestar después', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2]), { actor } = await station(srv, it), { seq } = last(actor).game;
  await fails(actor, 'bd_answer', { seq }, 'validation');
  assert.equal(mine(actor).taken, false);
  const hit = [correctAnswerFor(mine(actor).q)].flat()[0];
  await act(actor, 'bd_answer', { answer: hit });
  assert.equal((await actor.ws.waitFor('bd_taken')).answer, hit);
});

test('volver a media pregunta: la misma; y si quien juega no contesta, el reloj sigue solo', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2, 2]);
  srv.hub.questions.ms = () => 2500;
  const { actor, others } = await station(srv, it), { q } = mine(others[0]);
  await others[0].ws.close(); await srv.connect(others[0], { formats: '2' });
  const back = await until(others[0], phaseIs('pregunta'));
  assert.deepEqual([back.you.question.q, back.you.question.solution], [q, null]);
  // con una pestaña de antes también se vuelve (la suya dice que hay que recargar) y, desde entonces, ya no salen más de tocar
  await others[1].ws.close(); await srv.connect(others[1], { formats: '1' });
  await until(others[1], phaseIs('pregunta'));
  assert.ok(![...srv.hub.questions.forTurn(srv.room(it.code), 'rumbo').values()].some((one) => isTap(one.q)));
  const end = await until(actor, phaseIs('solucion'), { timeout: 9000 });
  assert.deepEqual([end.you.question.answer, end.you.question.correct], [null, false]);
  assert.ok(answerText({ t: 'tap', names: end.you.question.solution.texts }, end.you.question.solution.correctAnswer));
  assertSecret(it.people); inspectAll(it.people);
});

test('una actualización a media pregunta de tocar: la misma para todos; y el mapa, el de ahora', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-mapas-')), config = { DATA_DIR: join(root, 'data') }, servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const boot = async () => { const srv = await startBoardServer({ packs: PACKS, timings: { ...SLOW, restartWaitMs: 5000, reconnectGraceMs: 5000 }, minis: fakeMinis(), config }); servers.push(srv); return srv; };
  let srv = await boot();
  const it = await match(srv), { actor, others } = await station(srv, it), before = mine(actor).q;
  // lo guardado apunta a un dibujo de antes: el archivo cambia de nombre cuando el mapa se vuelve a hacer
  for (const one of Object.values(srv.room(it.code).game.question.served)) one.question = { ...one.question, map: { ...one.question.map, src: '/maps/000000000000.json' } };
  await srv.stop();
  srv = await boot();
  await Promise.all(it.people.map((who) => srv.connect(who, { formats: '2' })));
  const now = await until(actor, (msg) => msg.room.phase === 'playing');
  assert.equal(now.game.phase, 'pregunta');
  assert.deepEqual(now.you.question.q, before);
  assert.equal(mine(others[0]).q.map.src, before.map.src);
  await act(actor, 'bd_answer', { answer: ISLET });
  const end = await until(others[0], phaseIs('solucion'));
  assert.equal(end.you.question.solution.texts[ISLET], nameOf(ISLET));
  assertSecret(it.people); inspectAll(it.people);
  assert.deepEqual(srv.warnings, []);
});

test('partidas enteras con el planeta de los mapas, también con la ballena: salen de tocar y nadie se entera de nada antes de tiempo', { timeout: 90_000 }, async (t) => {
  const srv = await board(t, { timings: FAST }), kinds = new Set();
  for (const mapa of ['estelar', 'juguete']) {
    const it = await match(srv, [2, 2, 2], { mapa, packs: ['rumbo', 'uno', 'dos'] });
    for (const who of it.people) robot(srv, who, { right: 0.5 });
    await until(it.people[0], (msg) => msg.room.phase === 'finished', { timeout: 40_000 });
    for (const who of it.people) for (const messages of who.log) for (const msg of messages) if (msg.you?.question && isTap(msg.you.question.q)) kinds.add(msg.game.question?.why);
    assertSecret(it.people); inspectAll(it.people);
    for (const who of it.people) await who.ws.close();
    await sleep(20);
  }
  assert.ok(kinds.has('emblema') || kinds.has('casilla'), [...kinds].join());
  assert.deepEqual(srv.warnings, []);
});
