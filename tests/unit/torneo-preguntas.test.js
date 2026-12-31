// Las preguntas del torneo (docs/TORNEO.md §4.2, §5.4 y §5.5): tandas, largas, reservas, Dos rumbos, cada cual a su nivel, Cazaluces y el desquite.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORMATS_VERSION, isNewFormat } from '../../shared/formats.js';
import { createRng } from '../../server/lib/rng.js';
import { createExtras } from '../../server/realtime/tournament-lib/extras.js';
import { createQuestions } from '../../server/realtime/tournament-lib/questions.js';
import { createTestContext, makeQuestions } from '../helpers.js';

const LONG = { formatQuestions: true };
/** Un planeta con las justas, sin pasar por el validador de contenido: `counts`, cortas por dificultad. */
const SMALL = 'pocas:1';
const small = (counts, only = () => true) => Object.entries(counts).flatMap(([d, count]) => makeQuestions('alfa').filter((q) => q.d === Number(d)).slice(0, count)).filter(only).map((q) => ({ ...q, id: `${SMALL}-${q.id}`, packId: SMALL }));

async function setup(t, { few = null, packs = [{ id: 'alfa', ...LONG }, { id: 'beta', ...LONG }, { id: 'gamma', ...LONG }], packIds = few ? [SMALL] : packs.map(({ id }) => id), kind = 'class', difficulty = 2, grades = [], people = 25, plan = {}, ownLevel = false, formats = FORMATS_VERSION, seed = 1 } = {}) {
  const context = await createTestContext({ packs });
  t.after(() => context.close());
  if (few) context.services.questions.registerProvider('pocas', { getQuestions: () => few, getQuestion: (id) => few.find((q) => q.id === id) ?? null });
  const hub = { ctx: context.ctx, rng: createRng(seed) };
  hub.questions = createQuestions(hub); hub.extras = createExtras(hub);
  const tour = {
    kind, difficulty, ownLevel, config: { packIds }, plan: { roundsLeague: 3, roundsCup: 3, cups: 3, questions: 5, ...plan }, round: 0, phase: 'duels', used: new Set(), bank: null, extras: null,
    people: new Map(Array.from({ length: grades.length || people }, (_, i) => [`t${i + 1}`, { id: `t${i + 1}`, grade: grades[i] ?? null, formats, conn: null, left: false, picked: null }])),
  };
  tour.capacity = hub.questions.capacity(tour, { people: [...tour.people.values()], plan: tour.plan, difficulty });
  const round = (step = {}, offer = null) => { tour.round += 1; return hub.questions.forRound({ tour, step: { kind: 'league', special: null, ...step }, duels: [], used: tour.used, offer }); };
  return { ...context, hub, tour, round, ...hub.questions, ids: (slots) => slots.flatMap(({ q, by }) => (by ? Object.values(by) : [q])).map(({ id }) => id) };
}
const slotsOf = (round) => [...round.batches.flatMap(({ shorts, longs }) => [...shorts, ...longs]), ...round.spare, ...(round.rumbos ?? []).flatMap(({ packs, common }) => [...Object.values(packs).flat(), ...common])];

test('Dos rumbos solo ofrece planetas con preguntas cortas: un paquete de profe puede ser todo de reloj, de pagar o de tocar', async (t) => {
  const few = makeQuestions('alfa').slice(0, 9).map((q, i) => ({ id: `${SMALL}-r${i}`, packId: SMALL, d: 2, t: 'clock', q: `Pon las ${i + 1} en punto`, a: `${i + 1}:00`, x: q.x }));
  const { tour, offerable, capacity, round } = await setup(t, { few, packs: [{ id: 'alfa' }, { id: 'beta' }], packIds: ['alfa', 'beta', SMALL] });
  assert.deepEqual(offerable(tour), ['alfa', 'beta']);
  assert.deepEqual(round({}).batches.map(({ longs }) => longs[0].q.packId), [SMALL, SMALL, SMALL].slice(0, tour.capacity.batches), 'las suyas van en medio de los duelos');
  tour.config.packIds = [SMALL];
  assert.deepEqual([offerable(tour), capacity(tour, { people: [...tour.people.values()], plan: tour.plan }).batches], [[], 0], 'y con ese solo no hay torneo');
});

test('un torneo entero: tres tandas, una larga en el medio, del mismo tipo en toda la ronda, y ninguna pregunta repetida', async (t) => {
  const { tour, round, forDuel, ids } = await setup(t);
  assert.deepEqual([tour.capacity.batches, tour.capacity.fill, tour.capacity.longs], [3, null, 2]);
  const seen = [], types = [];
  for (let n = 1; n <= 5; n++) {
    const now = round({ kind: n <= 3 ? 'league' : 'cup' });
    assert.equal(now.batches.length, 3);
    assert.deepEqual([now.longAt, now.spare.length], [[2], 2]);
    seen.push(...ids(slotsOf(now)));
    const kinds = now.batches.map(({ longs }) => longs[0].q.t);
    assert.equal(new Set(kinds).size, 1, 'las largas, del mismo tipo');
    types.push(kinds[0]);
    const lists = [0, 1, 2, 3].map((at) => forDuel(tour, now, { at, who: ['t1', 't2'], r: createRng(at + 1), questions: 5 }).list.map(({ q }) => q));
    for (const list of lists) assert.deepEqual(list.map(({ t: type }) => isNewFormat(type)), [false, false, true, false, false]);
    assert.notDeepEqual(lists[0].map(({ id }) => id), lists[1].map(({ id }) => id), 'la mesa de al lado lleva otras');
    assert.deepEqual(lists[0].map(({ id }) => id).sort(), lists[3].map(({ id }) => id).sort(), 'la cuarta, las de la primera');
    assert.notDeepEqual(lists[0].map(({ id }) => id), lists[3].map(({ id }) => id), 'en otro orden');
    assert.ok(lists.flat().every(({ d }) => d === 2));
  }
  assert.ok(types.every((type, i) => type !== types[i - 1]), 'no se repite el tipo dos rondas seguidas si hay otro');
  const final = round({ kind: 'final' });
  assert.deepEqual([final.batches.length, final.batches[0].shorts.length, final.batches[0].longs.length, final.spare.length], [1, 5, 0, 2]);
  seen.push(...ids(slotsOf(final)), ...tour.bank.hunt[2].map(({ id }) => id));
  assert.equal(tour.bank.hunt[2].length, 6);
  assert.equal(new Set(seen).size, seen.length, 'ninguna se repite');
  assert.deepEqual(new Set(seen), new Set(tour.used));
  assert.ok(final.batches[0].shorts.every(({ q }) => !isNewFormat(q.t)));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(tour.bank))), JSON.stringify(tour.bank), 'se puede guardar');
});

test('en Corto, la larga es la 2.ª de 3; en Manos a la obra, la 2.ª y la 4.ª de 5', async (t) => {
  const short = await setup(t, { plan: { questions: 3, roundsLeague: 2, roundsCup: 2 } }), now = short.round();
  assert.deepEqual(short.forDuel(short.tour, now, { who: ['t1', 't2'], questions: 3 }).list.map(({ q }) => isNewFormat(q.t)), [false, true, false]);
  const hands = await setup(t), list = hands.round({ special: 'manos' });
  for (const at of [0, 1, 2]) assert.deepEqual(hands.forDuel(hands.tour, list, { at, who: ['t1', 't2'], questions: 5 }).list.map(({ q }) => isNewFormat(q.t)), [false, true, false, true, false]);
});

test('las largas, solo las que saben pintar todas las pestañas; «unir», ni en Difícil ni en Experto; y si no hay, todas cortas', async (t) => {
  const old = await setup(t, { formats: 0 });
  assert.deepEqual([old.tour.capacity.longs, old.round().batches[0].longs.length], [0, 0]);
  const one = await setup(t); one.tour.people.get('t9').conn = { formats: 0 };
  assert.equal(one.round().batches[0].shorts.length, 5, 'una sola pestaña antigua basta');
  for (const difficulty of [3, 4]) { const hard = await setup(t, { difficulty }); for (let i = 0; i < 5; i++) assert.notEqual(hard.round().batches[0].longs[0].q.t, 'match'); }
  const easy = await setup(t, { difficulty: 1 }), types = new Set(); for (let i = 0; i < 5; i++) types.add(easy.round().batches[0].longs[0].q.t);
  assert.ok(types.has('match'));
});

test('cuántas tandas caben en todo el torneo, contando sin relleno, y con qué se completa', async (t) => {
  // cinco rondas y la final: con 3 tandas, 5 × 17 + 7 = 92; con 2, 67; con 1, 42
  for (const [count, batches, fill] of [[92, 3, null], [91, 2, null], [67, 2, null], [66, 1, null], [42, 1, null]]) {
    const { tour } = await setup(t, { few: small({ 1: 100, 2: count, 3: 100 }) });
    assert.deepEqual([tour.capacity.batches, tour.capacity.fill], [batches, fill], `${count} cortas`);
  }
  const filled = await setup(t, { few: small({ 1: 100, 2: 41, 3: 100 }) });
  assert.equal(filled.tour.capacity.batches, 1); assert.ok([1, 3].includes(filled.tour.capacity.fill), 'la dificultad más cercana');
  for (let n = 1; n <= 5; n++) filled.round();
  const final = filled.round({ kind: 'final' }); // no se queda sin preguntas ni a la última
  assert.equal(slotsOf(final).length, 7);
  assert.equal(new Set(filled.tour.used).size, filled.tour.bank.asked.length);
  const none = await setup(t, { few: small({ 1: 10, 2: 10, 3: 10, 4: 11 }) });
  assert.deepEqual(none.tour.capacity, { batches: 0, fill: null, longs: 0 });
  const friends = await setup(t, { kind: 'friends', people: 5 });
  assert.equal(friends.tour.capacity.batches, 1, 'con amigos, las mismas para todos los duelos');
  assert.equal(friends.round().batches.length, 1);
  assert.equal(friends.tour.bank.hunt[2].length, 12);
});

test('la Copa Galaxia pide lo de otra Gran Final: cabe o no cabe, y son otras preguntas; en una Sesión, solo la segunda parte', async (t) => {
  // cinco rondas, la final y la Copa: con 3 tandas, 5 × 17 + 7 + 7 = 99; con 2, 74; con 1, 49
  for (const [count, batches, fill] of [[99, 3, null], [98, 2, null], [74, 2, null], [73, 1, null], [49, 1, null], [48, 1, 1]]) {
    const { tour, capacity } = await setup(t, { few: small({ 1: 100, 2: count }) }), of = (galaxy, leg) => { const { batches: got, fill: from } = capacity({ ...tour, leg, config: { ...tour.config, galaxy } }, { people: [...tour.people.values()], plan: tour.plan, difficulty: 2 }); return [got, from]; };
    assert.deepEqual(of(true, { n: 1, of: 1 }), [batches, fill], `${count} cortas`);
    assert.deepEqual([of(true, { n: 1, of: 2 }), of(undefined, { n: 1, of: 1 })], [[tour.capacity.batches, tour.capacity.fill], [tour.capacity.batches, tour.capacity.fill]], 'sin ella, lo de siempre');
    assert.deepEqual(of(true, { n: 2, of: 2 }), [batches, fill]);
  }
  const { tour, round, ids } = await setup(t, { few: small({ 1: 100, 2: 99 }) });
  Object.assign(tour, { leg: { n: 1, of: 1 }, capacity: { batches: 3, fill: null, longs: 0 } });
  tour.config.galaxy = true;
  const all = [...Array.from({ length: 5 }, () => round()), round({ kind: 'final' }), round({ kind: 'final' })];
  assert.deepEqual(all.map(({ batches }) => batches.length), [3, 3, 3, 3, 3, 1, 1], 'ninguna ronda pierde una tanda');
  const seen = all.flatMap((one) => ids(slotsOf(one)));
  assert.deepEqual([new Set(seen).size, seen.length], [99, 99], 'ninguna repetida');
});

test('dificultad apagada en el Panel: no sale ni de relleno', async (t) => {
  const game = await setup(t, { few: small({ 1: 100, 2: 30, 3: 100 }) });
  const { control } = game.services, teacher = game.createUser({ teacher: true });
  control.update(teacher.id, { difficulties: { 3: false } });
  for (let n = 1; n <= 5; n++) game.round();
  game.round({ kind: 'final' });
  const all = game.tour.bank.rounds.flatMap(({ slots }) => slots.map(({ q }) => q.d));
  assert.ok(all.includes(1)); assert.ok(!all.includes(3));
});

test('el planeta de un profe, aunque sea privado: se juega entero, y lo que falta sale de otro nivel suyo', async (t) => {
  const game = await setup(t), { customPacks } = game.services, teacher = game.createUser({ teacher: true });
  const { id } = customPacks.create(teacher.id, { name: 'Ríos de España', emoji: '🌊' });
  for (let i = 1; i <= 90; i++) customPacks.addQuestion(teacher.id, id, { d: (i % 3) + 1, t: 'truefalse', q: `Pregunta número ${i} es verdadera.`, a: true, x: '' });
  const pack = game.services.questions.listPacks?.(teacher.id)?.find((one) => String(one.id).endsWith(`:${id}`))?.id ?? `custom:${id}`;
  Object.assign(game.tour, { config: { packIds: [pack] }, bank: null }); // 30 de Media: ni una tanda sin relleno
  game.tour.capacity = game.capacity(game.tour, { people: [...game.tour.people.values()], plan: game.tour.plan, difficulty: 2 });
  assert.deepEqual([game.tour.capacity.batches, game.tour.capacity.longs], [1, 0]); assert.ok([1, 3].includes(game.tour.capacity.fill));
  const list = [1, 2, 3, 4, 5].flatMap(() => slotsOf(game.round())).concat(slotsOf(game.round({ kind: 'final' })));
  assert.ok(list.every(({ q }) => q.packId === pack)); assert.equal(new Set(list.map(({ q }) => q.id)).size, list.length);
});

test('Dos rumbos: de dos, una de cada cual por turnos y la última de cualquiera; de tres, una de cada cual y dos comunes', async (t) => {
  const { tour, round, forDuel, ids } = await setup(t), offer = ['alfa', 'beta', 'gamma'], now = round({ special: 'dos-rumbos' }, offer);
  assert.equal(now.rumbos.length, 3); assert.equal(new Set(ids(slotsOf(now))).size, 3 * (12 + 2) + 2);
  const pick = (id, pack) => { tour.people.get(id).picked = pack; };
  pick('t1', 'alfa'); pick('t2', 'beta'); pick('t3', 'beta');
  const two = forDuel(tour, now, { at: 0, who: ['t1', 't2'], questions: 5 });
  assert.deepEqual([two.owners, two.list.slice(0, 4).map(({ q }) => q.packId)], [['t1', 't2', 't1', 't2', null], ['alfa', 'beta', 'alfa', 'beta']]);
  const same = forDuel(tour, now, { at: 1, who: ['t2', 't3'], questions: 5 });
  assert.deepEqual(same.list.slice(0, 4).map(({ q }) => q.packId), Array(4).fill('beta')); assert.equal(new Set(ids(same.list)).size, 5, 'el mismo planeta: cuatro distintas');
  const three = forDuel(tour, now, { at: 2, who: ['t1', 't2', 't3'], questions: 5 });
  assert.deepEqual([three.owners, three.list.slice(0, 3).map(({ q }) => q.packId)], [['t1', 't2', 't3', null, null], ['alfa', 'beta', 'beta']]);
  assert.ok([...two.list, ...same.list, ...three.list].every(({ q }) => !isNewFormat(q.t)));
});

test('cada cual a su nivel: mismo planeta y mismo tipo; y si a alguien le faltan, la misma para todos', async (t) => {
  const { tour, round, forDuel, forPerson, levelOf } = await setup(t, { kind: 'friends', ownLevel: true, grades: [1, 3, 4, 6, null] });
  assert.deepEqual([...tour.people.values()].map((person) => levelOf(tour, person)), [1, 2, 2, 3, 2]);
  for (let n = 1; n <= 5; n++) {
    const { list } = forDuel(tour, round(), { who: ['t1', 't4'], questions: 5 });
    for (const slot of list) {
      const [low, high] = [forPerson(tour, slot, tour.people.get('t1')), forPerson(tour, slot, tour.people.get('t4'))];
      assert.deepEqual([low.packId, low.t], [high.packId, high.t]);
      assert.ok(slot.by ? low.d === 1 && high.d === 3 : low.id === high.id);
    }
    assert.ok(list.filter(({ by }) => by).length >= 4);
  }
  assert.equal(new Set(tour.bank.asked).size, tour.bank.asked.length);
  const only = await setup(t, { kind: 'friends', ownLevel: true, grades: [1, 6, 1, 6], plan: { roundsLeague: 1, roundsCup: 2, questions: 3 }, few: small({ 1: 100, 2: 100, 3: 100 }, (q) => q.d !== 3 || q.t === 'truefalse') });
  const { list } = only.forDuel(only.tour, only.round(), { who: ['t1', 't2'], questions: 3 });
  for (const slot of list) assert.equal(Boolean(slot.by), slot.q.t === 'truefalse', 'de Difícil solo hay de verdadero o falso');
});

test('la segunda parte de una Sesión evita las de la primera; si no llega, repite las más antiguas', async (t) => {
  const { tour, round, ids } = await setup(t), first = new Set(); for (let n = 1; n <= 5; n++) ids(slotsOf(round())).forEach((id) => first.add(id));
  Object.assign(tour, { bank: null, extras: null, round: 0 });
  for (let n = 1; n <= 2; n++) assert.ok(slotsOf(round()).filter(({ q }) => !isNewFormat(q.t)).every(({ q }) => !first.has(q.id)));
  const tight = await setup(t, { few: small({ 1: 100, 2: 50, 3: 100 }) });
  for (let n = 1; n <= 5; n++) tight.round();
  const order = [...tight.tour.used].slice(0, 10);
  Object.assign(tight.tour, { bank: null, round: 0 });
  tight.round(); const again = tight.tour.bank.asked, fresh = 50 - 35 - (order.length ? 6 : 0);
  assert.ok(again.length > fresh); assert.ok(again.filter((id) => order.includes(id)).length > 0, 'las más antiguas');
  assert.ok(tight.tour.bank.rounds[0].slots.every(({ q }) => q.d === 2), 'antes repetir que cambiar de nivel');
});

test('Cazaluces: cortas que esa persona no ha visto, de rondas terminadas o de aparte; tres por rato, y sin repetir', async (t) => {
  const { tour, hub, round, forDuel, services } = await setup(t), who = tour.people.get('t1'), now = round(), mine = forDuel(tour, now, { at: 0, who: ['t1', 't2'], questions: 5 }).list.map(({ q }) => q.id);
  const others = new Set(now.batches.flatMap(({ shorts }) => shorts.map(({ q }) => q.id)).filter((id) => !mine.includes(id))), apart = new Set(tour.bank.hunt[2].map(({ id }) => id));
  const play = (person = who) => { const extra = hub.extras.nextExtra(tour, person); if (!extra) return null; const { q, key } = tour.extras[person.id].open; return { extra, id: q.id, out: hub.extras.answerExtra(tour, person, extra.id, key.correct) }; };
  const first = [play(), play(), play()];
  assert.deepEqual(first.map(({ extra }) => [extra.kind, extra.left]), [['hunt', 2], ['hunt', 1], ['hunt', 0]]);
  assert.ok(first.every(({ id, out }) => apart.has(id) && out.correct), 'mientras dura la ronda, las de aparte: las otras las está jugando alguien');
  assert.equal(play(), null, 'tres por rato');
  assert.ok(!JSON.stringify(hub.extras.nextExtra(tour, tour.people.get('t2'))).includes('"correct"'), 'sin solución');
  assert.equal(hub.extras.answerExtra(tour, who, first[0].extra.id, 0), null, 'solo una vez');
  round(); // otra ronda: ya valen las de la primera
  const next = [play(), play(), play()];
  assert.ok(next.every(({ id }) => others.has(id) && !mine.includes(id)));
  const late = { id: 't26', grade: null, formats: FORMATS_VERSION, conn: null, left: false }; tour.people.set('t26', late);
  assert.ok(play(late), 'quien llega tarde también tiene');
  const { reveal } = next[0].out;
  assert.deepEqual(Object.keys(reveal).sort(), ['correctAnswer', 'explanation', 'say', 'texts']); assert.equal(typeof reveal.explanation, 'string');
  assert.ok(services.questions);
});

test('el desquite: una del duelo que se acaba de jugar, mejor la que se contestó mal que la que se dejó en blanco, y va antes que Cazaluces', async (t) => {
  const { tour, hub, round, forDuel } = await setup(t), who = tour.people.get('t1'), { list } = forDuel(tour, round(), { who: ['t1', 't2'], questions: 5 }), { extras } = hub;
  const line = (i, more) => ({ index: i, q: list[i].q, correct: false, blank: false, ...more });
  extras.missed(tour, who, [line(0, { correct: true }), line(1, { blank: true }), line(2), line(3), line(4, { correct: true })]);
  const one = extras.nextExtra(tour, who);
  assert.deepEqual([one.kind, one.question.id, one.left], ['retry', list[2].q.id, 3]);
  assert.deepEqual(extras.nextExtra(tour, who), one, 'mientras no la conteste, es la misma');
  const { key } = tour.extras.t1.open, out = extras.answerExtra(tour, who, one.id, key.correct);
  assert.equal(out.correct, true); assert.equal(out.q.id, list[2].q.id);
  assert.equal(extras.nextExtra(tour, who).kind, 'hunt');
  const hunt = extras.nextExtra(tour, who); tour.round += 1;
  assert.equal(extras.nextExtra(tour, who).id, hunt.id, 'el «VS» la corta sin perder nada');
  extras.missed(tour, who, [line(1, { blank: true })]);
  assert.equal(extras.nextExtra(tour, who).question.id, list[1].q.id, 'la del duelo nuevo, primero');
  extras.missed(tour, who, [line(0, { correct: true })]);
  assert.equal(extras.nextExtra(tour, who).kind, 'hunt', 'un duelo sin fallos no deja ninguna');
  assert.deepEqual(extras.answerExtra(tour, who, extras.nextExtra(tour, who).id, null).correct, false, 'dejarla en blanco no enciende nada');
});
