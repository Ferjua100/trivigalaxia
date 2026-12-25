// Tocar el mapa en «El Gran Viaje» (docs/TABLERO-ONLINE.md §3.3 y docs/MAPAS.md §7): cuándo sale, qué ve cada uno y cuándo, la solución con lo que ha
// tocado cada cual, pasar cuando el mapa no baja, volver a media pregunta y seguir tras una actualización del juego.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BOARD_TIMES, answerMs } from '../../shared/tablero/online.js';
import { answerText } from '../../shared/formats.js';
import { correctAnswerFor } from '../helpers.js';
import { MAP_NAME } from '../fixtures/maps.js';
import { assertNoNames, isTap, nameOf } from '../mapas-kit.js';
import { FAST, SLOW, TEST_PACKS, act, fails, fakeMinis, inspectAll, last, onTurn, phaseIs, rig, robot, sleep, startBoardServer, startMatch, until } from '../tablero-kit.js';

const RUMBO = { id: 'rumbo', imageOnly: true, maps: true, formatQuestions: true, mapQuestions: true };
const PACKS = [...TEST_PACKS, RUMBO];
const ISLET = 10;                    // el islote no vale nunca (wrongAnswerFor)
const SLOWER = { ...SLOW, othersMs: 60_000 };
async function board(t, opts = {}) {
  const srv = await startBoardServer({ packs: PACKS, timings: SLOWER, minis: fakeMinis(), ...opts });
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
const wrongZone = (q, taken = []) => { const right = [correctAnswerFor(q)].flat(); return [ISLET, 7, 8, 5].find((n) => !right.includes(n) && !taken.includes(n)); };
/** Los nombres de zonas solo pueden viajar en la solución. */
function assertSecret(people) {
  for (const who of people) for (const messages of who.log) for (const msg of messages) {
    if (msg.t !== 'bd_room') { assertNoNames(msg, msg.t); continue; }
    const { you, ...rest } = msg;
    assertNoNames(rest, `${msg.game?.phase}: lo que ven todos`);
    if (you.question && !you.question.solution) assertNoNames(you, `${msg.game.phase}: lo suyo, sin corregir`);
  }
}

test('en su estación sale tocar el mapa: nada antes de tiempo, tiempo ×1,5 y a cada uno cómo se llama lo que ha tocado él', async (t) => {
  const srv = await board(t), it = await match(srv), { actor, others } = await station(srv, it), { people } = it;
  const [a] = people.map(mine);
  assert.ok(people.every((who) => isTap(mine(who).q)), 'la primera de un planeta de mapas es de tocar');
  assert.equal(a.q.map.src, `/maps/${MAP_NAME}`);
  const { game } = last(actor);
  assert.equal(game.ms, answerMs(srv.hub.questions.levelOf([...srv.room(it.code).players.values()][0]), 'tap'));
  assert.ok(game.ms >= answerMs(3, 'multiple') * 1.5);
  for (const bad of ['roca', 0, 99, 1.5, [1], true]) await fails(others[0], 'bd_answer', { seq: game.seq, answer: bad }, 'validation');
  const hit = [correctAnswerFor(a.q)].flat()[0], miss = wrongZone(mine(others[0]).q), other = wrongZone(mine(others[1]).q, [miss]);
  await act(others[0], 'bd_answer', { answer: miss });
  // que otro haya contestado se sabe; qué ha tocado, no
  const heard = await others[1].ws.waitFor('bd_answered');
  assert.deepEqual(Object.keys(heard).sort(), ['answered', 'closing', 'endsAt', 'seq', 't']);
  await act(others[1], 'bd_answer', { answer: other });
  await act(actor, 'bd_answer', { answer: hit });
  await Promise.all(people.map((who) => until(who, phaseIs('solucion'))));
  for (const [who, given, correct] of [[actor, hit, true], [others[0], miss, false], [others[1], other, false]]) {
    const { answer, solution, correct: ok } = mine(who);
    assert.deepEqual([answer, ok], [given, correct]);
    assert.equal(solution.texts[given], nameOf(given));
    const known = Object.keys(solution.texts).map(Number).sort((x, y) => x - y);
    assert.deepEqual(known, [...new Set([...[solution.correctAnswer].flat(), given])].sort((x, y) => x - y), 'lo que han tocado los demás no se cuenta');
  }
  assert.equal(last(actor).game.question.right, true);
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
  for (let i = 0; i < 6; i++) for (const [id, { q }] of srv.hub.questions.forTurn(room, 'rumbo')) { got[id].push(q); ids.push(q.id); assert.equal(q.packId, 'rumbo'); }
  assert.equal(new Set(ids).size, 12);
  for (const list of Object.values(got)) { const taps = list.filter(isTap).length; assert.ok(taps === 3, `${taps} de 6`); assert.ok(isTap(list[0]) && !isTap(list[1])); }
  assert.deepEqual(got[one.id].map((q) => q.d), Array(6).fill(1));
  assert.equal(JSON.stringify(room.game.mapTypes).includes('tap'), true, 'sobrevive a guardarse');
});

test('si el mapa no baja se puede pasar: no se espera al reloj, no cuenta como contestada y hay otra oportunidad', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2]), { actor, others: [other] } = await station(srv, it);
  await act(actor, 'bd_answer', { answer: null });
  const seen = await other.ws.waitFor('bd_answered');
  assert.equal(seen.answered.length, 1);
  await actor.ws.close(); await srv.connect(actor, { formats: '2' });        // al volver sigue estando pasada
  const back = await until(actor, phaseIs('pregunta'));
  assert.deepEqual([back.you.question.taken, back.you.question.answer], [true, null]);
  await act(other, 'bd_answer', { answer: [correctAnswerFor(mine(other).q)].flat()[0] });
  const end = await until(actor, phaseIs('solucion'));
  assert.deepEqual([end.you.question.correct, end.game.question.right, end.game.question.next], [false, false, 'segunda']);
  assert.deepEqual(Object.keys(end.you.question.solution.texts).map(Number), [end.you.question.solution.correctAnswer].flat());
  const stats = (who) => [...srv.room(it.code).players.values()].find((p) => p.userId === who.id).stats;
  assert.deepEqual([stats(actor).asked, stats(actor).answered, stats(other).answered], [1, 0, 1]);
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

test('cuando contesta quien juega, a quien le falta tocar el mapa le quedan 9 segundos; si es de elegir y sin dibujo, 5', async (t) => {
  for (const [type, pack, seconds] of [['tap', 'rumbo', 9], ['multiple', 'uno', 5]]) {
    const srv = await board(t, { timings: { ...SLOW, othersMs: BOARD_TIMES.othersMs, othersHandsMs: BOARD_TIMES.othersHandsMs } }), it = await match(srv, [2, 2]);
    const { questions } = srv.services, pick = questions.pickQuestions;
    questions.pickQuestions = (o) => pick({ ...o, type, mix: false });
    const { actor, others: [other] } = await station(srv, it, pack), { q } = mine(actor), before = last(actor).game.endsAt;
    assert.deepEqual([q.t, q.image ?? null], [type, null]);
    await act(actor, 'bd_answer', { answer: [correctAnswerFor(q)].flat()[0] });
    const { endsAt, closing } = await other.ws.waitFor('bd_answered');
    assert.ok(closing && endsAt < before);
    const left = (endsAt - Date.now()) / 1000;
    assert.ok(left > seconds - 1.5 && left <= seconds + 0.1, `${type}: quedan ${left} s`);
  }
});

test('volver a media pregunta: la misma, con lo contestado; y si nadie contesta, el reloj sigue solo', async (t) => {
  const srv = await board(t), it = await match(srv, [2, 2, 2]);
  srv.hub.questions.ms = () => 2500;
  const { actor, others } = await station(srv, it), { q } = mine(others[0]);
  await act(others[0], 'bd_answer', { answer: ISLET });
  await others[0].ws.close(); await srv.connect(others[0], { formats: '2' });
  const back = await until(others[0], phaseIs('pregunta'));
  assert.deepEqual([back.you.question.q, back.you.question.answer, back.you.question.solution], [q, ISLET, null]);
  // con una pestaña de antes también se vuelve (la suya dice que hay que recargar) y, desde entonces, ya no salen más de tocar
  await others[1].ws.close(); await srv.connect(others[1], { formats: '1' });
  await until(others[1], phaseIs('pregunta'));
  assert.ok(![...srv.hub.questions.forTurn(srv.room(it.code), 'rumbo').values()].some((one) => isTap(one.q)));
  const end = await until(actor, phaseIs('solucion'), { timeout: 9000 });
  assert.deepEqual([end.you.question.answer, end.you.question.correct], [null, false]);
  assert.ok(answerText({ t: 'tap', names: end.you.question.solution.texts }, end.you.question.solution.correctAnswer));
  assertSecret(it.people); inspectAll(it.people);
});

test('una actualización a media pregunta de tocar: la misma, contestada por quien ya había contestado; y el mapa, el de ahora', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-mapas-')), config = { DATA_DIR: join(root, 'data') }, servers = [];
  t.after(async () => { for (const srv of servers) await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const boot = async () => { const srv = await startBoardServer({ packs: PACKS, timings: { ...SLOWER, restartWaitMs: 5000, reconnectGraceMs: 5000 }, minis: fakeMinis(), config }); servers.push(srv); return srv; };
  let srv = await boot();
  const it = await match(srv), { actor, others } = await station(srv, it), before = mine(actor).q;
  await act(others[0], 'bd_answer', { answer: ISLET });
  // lo guardado apunta a un dibujo de antes: el archivo cambia de nombre cuando el mapa se vuelve a hacer
  for (const one of Object.values(srv.room(it.code).game.question.served)) one.question = { ...one.question, map: { ...one.question.map, src: '/maps/000000000000.json' } };
  await srv.stop();
  srv = await boot();
  await Promise.all(it.people.map((who) => srv.connect(who, { formats: '2' })));
  const now = await until(actor, (msg) => msg.room.phase === 'playing');
  assert.equal(now.game.phase, 'pregunta');
  assert.deepEqual(now.you.question.q, before);
  assert.deepEqual([mine(others[0]).answer, mine(others[0]).taken, now.you.question.taken], [ISLET, true, false]);
  await act(others[1], 'bd_answer', { answer: ISLET });
  await act(actor, 'bd_answer', { answer: [correctAnswerFor(before)].flat()[0] });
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
