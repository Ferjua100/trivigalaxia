// La receta (docs/DEBERES.md §6): qué se acepta al mandar, en un borrador, con la estrella y en un programado. Y los contenidos de Mates y Lengua (§23.1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { ASSIGNMENTS, conceptCounts } from '../../shared/assignments.js';
import { startTestServer } from '../helpers.js';
import { dayIn, newClass, putAssignment, putSubgroup } from '../deberes-kit.js';

const stop = { kind: 'questions', packIds: ['alfa'], count: 10 };
async function setup(t, options = {}) {
  const srv = await startTestServer({ crosswords: true, ...options });
  t.after(() => srv.close());
  const klass = await newClass(srv), user = srv.services.users.getById(klass.teacher.id), { recipe } = srv.services.assignments.parts;
  const base = (more = {}) => ({ groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks: [stop], ...more });
  /** El motivo (o el campo) por el que no vale; null si vale. */
  const why = (given, how) => { try { recipe.check(user, given, how); return null; } catch (err) { return `${err.status} ${err.details?.reason ?? err.details?.field ?? err.code}`; } };
  return { srv, klass, user, recipe, base, why, task: (one) => base({ tasks: [one] }) };
}

test('lo que falta se pone solo, con los valores de siempre', async (t) => {
  const { recipe, user, base, klass, srv } = await setup(t), { seed, ...clean } = recipe.check(user, base());
  assert.ok(Number.isInteger(seed));
  assert.deepEqual(clean, {
    v: 1, title: '', note: '', groupIds: [klass.group.id], audience: { kind: 'class' }, due: { day: dayIn(srv, 5) }, tailored: false, repeatable: true, fixes: true, goal: true, turns: false,
    tasks: [{ kind: 'questions', packIds: ['alfa'], concept: null, difficulty: null, count: 10, shift: 0, sounds: false, fixed: [], pool: null }], people: {},
  });
  assert.equal(recipe.check(user, base({ tailored: true, tasks: [{ ...stop, difficulty: [1] }] })).tasks[0].difficulty, null, 'a medida no lleva dificultad');
  assert.deepEqual(recipe.check(user, base({ people: { 12: { shift: 1 }, 13: { shift: 0 }, nada: { shift: 1 } } })).people, { 12: { shift: 1 } });
});

test('topes: paradas, preguntas, crucigramas, cantidades y fechas', async (t) => {
  const { base, why, task, srv } = await setup(t), one = (count) => ({ ...stop, count }), cross = { kind: 'crossword', secret: 'sol' };
  assert.equal(why(base({ tasks: Array(6).fill(one(5)) })), '400 too_much');
  assert.equal(why(base({ tasks: [one(20), one(20), one(5)] })), '400 too_much');
  assert.equal(why(base({ tasks: [cross, cross] })), '400 too_much');
  assert.equal(why(base({ tasks: [one(20), one(15), one(5), cross] })), null, '40 justas y un crucigrama');
  assert.equal(why(base({ tasks: [] })), '400 tasks');
  for (const count of [0, 7, 25]) assert.equal(why(task(one(count))), '400 count', String(count));
  assert.equal(why(task({ kind: 'mistakes', count: 15 })), '400 count');
  assert.equal(why(task({ ...stop, packIds: [] })), '400 packIds');
  assert.equal(why(task({ ...stop, difficulty: [1, 2, 3, 4] })), '400 difficulty');
  for (const [day, bad] of [[dayIn(srv), null], [dayIn(srv, ASSIGNMENTS.maxDays), null], [dayIn(srv, -1), '400 due'], [dayIn(srv, ASSIGNMENTS.maxDays + 1), '400 due'], ['2027-02-31', '400 due'], [undefined, '400 due']]) assert.equal(why(base({ due: { day } })), bad, String(day));
  assert.equal(why(base({ groupIds: [] })), '400 groupIds');
  assert.equal(why(base({ groupIds: [999] })), '404 not_found');
  assert.ok(why(task({ ...stop, packIds: ['nada'] })), 'un tema que no existe');
});

test('elegidas a mano: tantas como cuenta la parada, de 1 a 20, y con sus temas de verdad', async (t) => {
  const { recipe, user, task, why } = await setup(t), fixed = ['alfa-1-001', 'beta-2-002', 'alfa-3-003'];
  const [clean] = recipe.check(user, task({ kind: 'questions', packIds: ['gamma'], count: 3, fixed })).tasks;
  assert.deepEqual([clean.packIds, clean.count, clean.fixed], [['alfa', 'beta'], 3, fixed]);
  assert.equal(why(task({ ...stop, count: 2, fixed })), '400 count');
  assert.equal(why(task({ ...stop, count: 10, fixed })), null, '3 a mano y 7 más');
  assert.equal(why(task({ ...stop, count: 4, fixed })), '400 count');
});

test('cálculo: cada operación desde su curso y las tablas, con «Tablas»', async (t) => {
  const { srv, why, task, klass } = await setup(t), calc = (more) => task({ kind: 'calc', count: 10, ops: [], ...more });
  assert.equal(why(calc({ ops: ['tablas'], tables: [7] })), null);
  assert.equal(why(calc({ ops: ['suma'], tables: [7] })), '400 tables');
  assert.equal(why(calc({ ops: ['suma'], carry: true })), null);
  srv.db.prepare('UPDATE class_groups SET grade = 1 WHERE id = ?').run(klass.group.id);
  for (const ops of [['tablas'], ['division']]) assert.equal(why(calc({ ops })), '400 ops', ops.join());
  assert.equal(why(calc({ ops: ['suma'], carry: true })), '400 carry');
  assert.equal(why(calc({ ops: ['suma'] })), null);
});

test('crucigrama: con palabra, de un mapa o con tus palabras (tests/unit/deberes-palabras.test.js)', async (t) => {
  const { why, task, base } = await setup(t), cross = (more) => task({ kind: 'crossword', ...more });
  assert.equal(why(cross({ secret: 'volcán' })), null);
  assert.equal(why(cross({ puzzle: 'pirata-01' })), null);
  assert.equal(why(cross({ puzzle: 'pirata-99' })), '400 puzzle');
  assert.equal(why(cross({ puzzle: 'd-2027-01-15' })), '400 puzzle', 'el diario, no');
  assert.equal(why(cross({ words: [{ word: 'sol', clue: 'da luz' }] })), '400 words', 'con menos de cuatro');
  for (const [field, text] of [['title', 'El VOLCAN y la lava'], ['note', 'La palabra es volcán.']]) assert.equal(why(base({ [field]: text, tasks: [{ kind: 'crossword', secret: 'volcán' }] })), '400 secret_in_text');
  assert.equal(why(base({ title: 'Los volcanes', tasks: [{ kind: 'crossword', secret: 'volcán' }] })), null, 'palabras enteras');
});

test('a quién: gente y grupos de esa clase; «los demás» no se reutiliza', async (t) => {
  const { srv, klass, recipe, user, base, why } = await setup(t), other = await newClass(srv, { teacher: klass.teacher, people: 1 }), sub = putSubgroup(srv, other, other.students), [ana] = klass.students;
  const some = (more) => base({ audience: { kind: 'some', userIds: [], subgroupIds: [], ...more } });
  assert.equal(why(some({ userIds: [ana.id] })), null);
  assert.equal(why(some({ userIds: [ana.id, other.students[0].id] })), '400 not_member');
  assert.equal(why(some({ subgroupIds: [sub] })), '400 not_member');
  assert.equal(why(some({})), '400 audience');
  assert.equal(why({ ...some({ userIds: [ana.id] }), groupIds: [klass.group.id, other.group.id] }), '400 groupIds', 'a varias clases, solo a toda la clase');
  const sent = putAssignment(srv, klass, { audience: 'some', to: [ana] }), batch = srv.db.prepare('SELECT batch_id FROM assignments WHERE id = ?').pluck().get(sent.id), rest = base({ audience: { kind: 'rest', batchId: batch } });
  assert.equal(why(rest), null);
  assert.equal(why({ ...rest, audience: { kind: 'rest', batchId: 999 } }), '409 batch_gone');
  assert.deepEqual(recipe.check(user, rest, { draft: true }).audience, { kind: 'class' });
  assert.equal(why(rest, { kept: true }), '400 rest_not_reusable');
  assert.equal(why({ ...rest, due: { weekday: 5 } }, { schedule: true }), '400 rest_not_reusable');
});

test('un borrador admite lo que falta y quita lo que ya no está; un programado pide el día de la semana', async (t) => {
  const { recipe, user, why, base } = await setup(t), draft = recipe.check(user, { groupIds: [999], audience: { kind: 'some', userIds: [999] } }, { draft: true });
  assert.deepEqual([draft.groupIds, draft.audience, draft.due, draft.tasks], [[], { kind: 'some', userIds: [], subgroupIds: [] }, null, []]);
  assert.equal(why({ tasks: [] }, { kept: true }), '400 tasks');
  assert.equal(why(base(), { schedule: true }), '400 due');
  assert.equal(recipe.check(user, base({ due: { weekday: 5 }, turns: true }), { schedule: true }).turns, true);
  assert.equal(recipe.check(user, base({ turns: true })).turns, false, 'por turnos solo tiene sentido en un programado');
  assert.equal(why(null), '400 recipe');
});

test('contenidos: 10 si hay 10, solo 5 si hay de 5 a 9, nada con menos, y «Otras» nunca (§23.1)', async (t) => {
  const { srv, klass, recipe, user, why, task } = await setup(t, { config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } }), { build, start } = srv.services.assignments.parts;
  const one = (more) => task({ kind: 'questions', packIds: ['mates'], concept: 'fracciones', count: 10, difficulty: [2, 3], ...more });
  assert.equal(why(one({ concept: 'otras' })), '400 concept');
  assert.equal(why(one({ concept: 'nada' })), '400 concept');
  assert.equal(why(one({ packIds: ['naturaleza'] })), '400 concept');
  assert.equal(why(one({ packIds: ['mates', 'lengua'] })), '400 concept');
  assert.equal(why(one({ count: 20 })), '400 count');
  const clean = recipe.check(user, one()), made = build.build(user, clean, { groupId: klass.group.id }), book = recipe.concepts('mates');
  assert.ok(made.texts.length === 10 && made.texts.every(({ question }) => book.of.get(question.id) === 'fracciones' && !question.snd));
  const { packs } = start.start(user, { groupId: klass.group.id }), mates = packs.find(({ id }) => id === 'mates');
  assert.ok(mates.concepts.length > 5 && !mates.concepts.some(({ id }) => id === 'otras'));
  assert.ok(packs.every(({ id, concepts }) => ['mates', 'lengua'].includes(id) || !concepts.length));
  // Lo que se ofrece con conceptCounts() se puede mandar de verdad, y con «Se ofrecen 5» no hay 10
  for (const { packId, id, available } of packs.flatMap((pack) => pack.concepts.map((concept) => ({ ...concept, packId: pack.id })))) for (const d of [1, 2, 3]) {
    const offered = conceptCounts(available[d]);
    for (const count of [5, 10]) {
      const go = () => build.build(user, recipe.check(user, one({ packIds: [packId], concept: id, difficulty: [d], count })), { groupId: klass.group.id });
      if (offered.includes(count)) assert.equal(go().tasks[0].total, count); else assert.throws(go, (err) => err.code === 'not_enough_questions' && err.details.available === available[d]);
    }
  }
  assert.ok(why({ ...one({ difficulty: null }), tailored: true }) === null, 'a medida también se puede elegir contenido');
});
