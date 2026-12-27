// Al mezclar planetas salen por igual, tengan las preguntas que tengan (takeTurns, en services/questions.js), en todos los modos. Y las tarjetas de
// unir y ordenar no salen nunca ya resueltas (shared/card-order.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardOrder } from '../../shared/card-order.js';
import { isNewFormat } from '../../shared/formats.js';
import { createRng } from '../../server/lib/rng.js';
import { createMaterial } from '../../server/realtime/board-lib/minis/material.js';
import { formatCap, takeTurns } from '../../server/services/questions.js';
import { createTestContext } from '../helpers.js';
import { dayIn } from '../deberes-kit.js';
import { makeImageQuestions } from '../fixtures/packs.js';
import { privateRoom, readyAndStart, startOnlineServer, waitPhase } from '../rt-kit.js';

/** «grande» tiene más del doble que los otros dos, de todos los tipos. */
const PACKS = [
  { id: 'chico' }, { id: 'otro' },
  { id: 'grande', imageQuestions: makeImageQuestions('grande', { 1: 99, 2: 99, 3: 99, 4: 99 }), formatQuestions: true, soundQuestions: true, handsQuestions: true },
];
const IDS = PACKS.map(({ id }) => id);
const context = async (t) => { const tc = await createTestContext({ packs: PACKS }); t.after(() => tc.close()); return tc; };
/** Cuántas de cada planeta, de la que menos a la que más. */
const spread = (list, ids = IDS) => ids.map((id) => list.filter((q) => (q.packId ?? q.id.split('-')[0]) === id).length).sort((a, b) => a - b);
const fair = (list, ids = IDS, note = '') => { const counts = spread(list, ids); assert.ok(list.length > 0 && counts.at(-1) - counts[0] <= 1, `${note} ${counts}`); };
const range = (n) => Array.from({ length: n }, (_, i) => i);

test('los turnos: una de cada planeta, en su orden; el que se acaba deja sitio, y si una no vale sale la siguiente del mismo', () => {
  const list = [...range(200).map((n) => ({ packId: 'a', n })), ...range(3).map((n) => ({ packId: 'b', n })), ...range(50).map((n) => ({ packId: 'c', n }))];
  const all = [...takeTurns(list, createRng(1))];
  assert.equal(all.length, 253);
  for (const n of [3, 4, 7, 9]) fair(all.slice(0, n), ['a', 'b', 'c']);
  for (const id of ['a', 'b', 'c']) assert.deepEqual(all.filter((q) => q.packId === id).map((q) => q.n), range({ a: 200, b: 3, c: 50 }[id]));
  assert.deepEqual(spread(all.slice(9, 59), ['a', 'c']), [25, 25]);

  const turns = takeTurns(list, createRng(1)), first = turns.next().value;
  assert.deepEqual(turns.next(false).value, { packId: first.packId, n: 1 });
  assert.notEqual(turns.next(true).value.packId, first.packId);

  const had = [{ packId: 'a' }, { packId: 'a' }, null, { packId: 'c' }];
  assert.deepEqual([...takeTurns(list, createRng(1), { had })].slice(0, 3).map((q) => q.packId).sort(), ['b', 'b', 'c'], 'cuenta las que ya van');
  const tiers = [...takeTurns(list, createRng(1), { tier: (q) => q.packId === 'a' })];
  assert.ok(tiers.slice(0, 200).every((q) => q.packId === 'a'), 'una tanda no empieza hasta que acaba la anterior');
});

test('elegir: por igual en una partida, con cualquier dificultad y nivel de formatos, sin pasar el tope de los nuevos ni de los sonidos', async (t) => {
  const { services: { questions } } = await context(t);
  const first = new Map(IDS.map((id) => [id, 0]));
  for (let i = 0; i < 60; i += 1) for (const formats of [0, 1, 3]) for (const difficulty of [1, 2, 3, 4, 'any', [2, 3]]) {
    const list = questions.pickQuestions({ packIds: IDS, difficulty, count: 10, formats, sounds: true });
    fair(list, IDS, `${formats} ${difficulty}`);
    assert.ok(list.filter((q) => isNewFormat(q.t)).length <= formatCap(10) && list.filter((q) => q.snd).length <= 2);
    const counts = spread(list); assert.deepEqual(counts, [3, 3, 4]);
    for (const id of IDS) if (list.filter((q) => q.packId === id).length === 4) first.set(id, first.get(id) + 1);
  }
  for (const [id, times] of first) assert.ok(times > 280 && times < 440, `la que sobra, al azar: ${id} ${times} de 1080`);
  assert.deepEqual(spread(questions.pickQuestions({ packIds: IDS, difficulty: 1, count: 260, fill: true })), [86, 87, 87], 'y al completar con otras dificultades, también');
});

test('de una en una, como en una partida suelta: en cada tramo, todos los planetas, y no siempre en el mismo orden', async (t) => {
  const { services: { questions } } = await context(t), orders = new Set();
  for (let i = 0; i < 30; i += 1) {
    const used = [], list = [];
    while (list.length < 12) { const [q] = questions.pickQuestions({ packIds: IDS, difficulty: 2, count: 1, formats: 3, excludeIds: used }); used.push(q.id); list.push(q); }
    fair(list.slice(0, 3)); fair(list.slice(0, 6)); assert.ok(spread(list)[0] >= 3, spread(list).join());
    orders.add(list.map((q) => q.packId).join());
  }
  assert.ok(orders.size > 20);
});

test('no repetir sigue mandando: lo de hace poco no vuelve mientras quede otra cosa, y lo de hace mucho no deja a su planeta sin turno', async (t) => {
  const tc = await context(t), { questions } = tc.services, { id: userId } = tc.createUser();
  const pick = (count) => questions.pickQuestions({ userId, packIds: ['chico', 'grande'], difficulty: 2, count, formats: 0 });
  const mine = tc.services.packs.get('chico').byDifficulty[2], at = (ids, now) => { tc.ctx.setClock(() => now); questions.markSeen(userId, ids); };
  at(mine.slice(0, 95).map((q) => q.id), 1000);
  const list = pick(20), again = list.filter((q) => mine.indexOf(q) >= 0 && mine.indexOf(q) < 95);
  assert.deepEqual([again.length, spread(list, ['chico', 'grande'])], [0, [5, 15]], 'las 5 que no ha visto, y el resto del otro');
  at(mine.slice(95).map((q) => q.id), 1001);
  at(tc.services.packs.get('grande').byDifficulty[2].slice(0, 99).map((q) => q.id), 2000);
  const later = pick(2).find((q) => q.packId === 'chico');
  assert.ok(later && mine.indexOf(later) < 95, 'han pasado 99 de otras: vuelve a tocarle, con una de las más antiguas');
  assert.ok(pick(40).filter((q) => q.packId === 'grande').every((q) => !tc.services.packs.get('grande').byDifficulty[2].slice(0, 99).includes(q)), 'las últimas 99, no');
});

test('partida suelta, sala, deberes a mano, deberes a medida y minijuegos del tablero: todos por igual', async (t) => {
  const srv = await startOnlineServer({ packs: PACKS });
  t.after(() => srv.close());
  const { client } = await srv.registerUser({ teacher: true }), body = async (path, data) => { const res = await client.post(path, data); assert.ok(res.ok, `${path}: ${res.text}`); return res.body; };
  for (let i = 0; i < 6; i += 1) fair((await body('/api/groups/homework/preview', { packIds: IDS, difficulty: 2, count: 10, formats: 3 })).questions, IDS, 'deberes');

  for (let i = 0; i < 4; i += 1) {
    const { question } = await body('/api/games', { mode: 'classic', packIds: IDS, difficulty: 2, formats: 3 }), list = [question];
    while (list.length < 9) {
      await body('/api/games/current/answer', { seq: list.at(-1).seq, answer: null });
      const { question: next } = await body('/api/games/current/next');
      list.push(next);
      if (list.length <= 6) fair(list, IDS, 'suelta');
    }
    assert.ok(spread(list)[0] >= 2, `suelta ${spread(list)}`);
    await body('/api/games/current/abandon');
  }

  const [host, guest] = [await srv.player({ formats: 3 }), await srv.player({ formats: 3 })];
  const code = await privateRoom(host, [guest], { packIds: IDS, difficulty: 2, questionCount: 10 });
  await readyAndStart(host, [guest]);
  await waitPhase(host.ws, 'question');
  fair(srv.online.rooms.get(code).match.questions, IDS, 'sala');

  const { group } = await body('/api/groups', { name: '3.º B', grade: 3 });
  for (const tailored of [false, true]) for (const count of [5, 10, 20]) {
    const { recipe } = await body('/api/assignments/preview', { recipe: { groupIds: [group.id], due: { day: dayIn(srv, 5) }, tailored, tasks: [{ kind: 'questions', packIds: IDS, count }] } });
    fair(recipe.tasks[0].pool.map((id) => ({ id })), IDS, `deberes nuevos ${tailored} ${count}`);
  }

  const mini = createMaterial(srv.ctx, { packIds: IDS, asked: [], userIds: [], rng: createRng(5) });
  for (const count of [3, 6, 10]) fair(mini.pick({ mode: 'cielo', difficulty: 2, count }), IDS, 'minijuegos');
});

test('unir y ordenar: nunca salen resueltas; al unir, como mucho una enfrente de su pareja, y salen todos los demás órdenes', () => {
  const rng = createRng(3), seen = new Map();
  for (const size of [3, 4]) for (let i = 0; i < 4000; i += 1) {
    const { left, right } = cardOrder('match', size, rng.shuffle), facing = left.filter((pair, at) => right[at] === pair).length;
    assert.ok(facing <= 1, `${left} ${right}`);
    for (const side of [left, right]) assert.deepEqual([...side].sort(), range(size));
    const key = `${size}:${left.map((pair) => right.indexOf(pair))}`; seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  assert.deepEqual([3, 4].map((size) => [...seen.keys()].filter((key) => key.startsWith(size)).length), [5, 17]);
  assert.ok([...seen].every(([key, times]) => times > (key[0] === '3' ? 700 : 170)), 'y todos salen parecido: el orden no da pistas');
  for (const size of [3, 4, 5]) for (let i = 0; i < 2000; i += 1) assert.notDeepEqual(cardOrder('order', size, rng.shuffle), range(size));
  // Con un azar atascado también.
  assert.deepEqual([cardOrder('order', 3, (list) => [...list]), cardOrder('match', 3, (list) => [...list])], [[1, 2, 0], { left: [0, 1, 2], right: [1, 2, 0] }]);
});

test('unir y ordenar, tal como las sirve el servidor: ni resueltas ni con nada que lo diga', async (t) => {
  const { services: { questions, packs } } = await context(t);
  const cards = packs.get('grande').questions.filter((q) => q.t === 'match' || q.t === 'order');
  for (const q of cards) for (let i = 0; i < 25; i += 1) {
    const { question, key } = questions.toPublicQuestion(q);
    const placed = key.correct.filter((to, at) => to === at).length;
    assert.ok(q.t === 'match' ? placed <= 1 : placed < q.o.length, `${q.id}: ${key.correct}`);
    assert.ok(!('key' in question) && !('order' in question) && !('correct' in question));
    assert.equal(questions.checkAnswer(q, key, key.correct).correct, true);
  }
});
