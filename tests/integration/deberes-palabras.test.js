// Crucigramas con tus palabras, de punta a punta (docs/DEBERES.md §4.4, §13.7 y §21, integración 18): se mandan, se hacen sin gastar nada, los resultados dicen
// cuáles se resisten, se vuelven a usar y salen en la pizarra solo para su docente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { dayIn, newClass, putAssignment, workRows } from '../deberes-kit.js';
import { check, startReview } from '../deberes-jugar.js';

const WORDS = [['meseta', 'llanura elevada'], ['valle', 'terreno bajo entre montañas'], ['afluente', 'río que desemboca en otro'], ['cabo', 'tierra que entra en el mar'], ['isla', 'tierra rodeada de agua'], ['volcán', 'echa lava']].map(([word, clue]) => ({ word, clue }));
const TASK = { kind: 'crossword', words: WORDS, secret: '', auto: false, map: 'barrio', clues: 'auto', seed: 5 };
const ok = async (request, status = 200) => { const res = await request; assert.equal(res.status, status, res.text); return res.body; };
const fails = async (request, status, code) => { const { error } = await ok(request, status); if (code) assert.equal(error.code, code); return error; };
let requests = 0;
async function setup(t, people = 2) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people }), api = klass.teacher.client;
  const recipe = (task = TASK, more = {}) => ({ groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks: [task], ...more });
  const send = async (task, more) => {
    const { assignments: [{ id }] } = await ok(api.post('/api/assignments', { recipe: recipe(task, more), requestId: `palabras-${requests += 1}` }), 201);
    srv.db.prepare('UPDATE assignments SET visible_at = 0 WHERE id = ?').run(id);
    return { id, task: srv.db.prepare('SELECT id FROM assignment_tasks WHERE assignment_id = ?').get(id) };
  };
  return { srv, klass, api, recipe, send };
}
const open = (who, task, extra) => who.client.post('/api/crosswords/plays', { play: `h-${task.id}`, ...extra });
const word = (who, task, row, text) => who.client.post(`/api/crosswords/plays/h-${task.id}/word`, { row, word: text });
const help = (who, task, kind, row, seen) => who.client.post(`/api/crosswords/plays/h-${task.id}/help`, { kind, row, seen });

test('se manda, se hace sin palabra secreta y sin gastar ayudas, y los resultados dicen cuáles se resisten', async (t) => {
  const { srv, klass, api, send } = await setup(t), [ana, leo] = klass.students, { id, task } = await send(), outside = async () => JSON.stringify((await ok(ana.client.get('/api/crosswords'))).bag), bag = await outside();
  let view = check(await ok(open(ana, task)));
  assert.deepEqual([view.board.secret, view.board.col, view.board.rows.length, view.map], [null, null, 6, 'barrio']);
  assert.deepEqual([view.board.rows[0].clue, view.board.rows[0].gift], ['llanura elevada', { clue: false, letter: true, word: false }]);
  for (const { word: w } of WORDS) assert.ok(!new RegExp(`"${w}"`, 'i').test(JSON.stringify(view)), `${w} no viaja sin hacer`);
  assert.equal(check(await ok(help(ana, task, 'clue', 0, 0))).outcome.status, 'useless', 'no hay otra pista que dar');
  view = check(await ok(help(ana, task, 'letter', 0, 0)));
  view = check(await ok(help(ana, task, 'letter', 0, 1)));
  assert.deepEqual(view.board.rows[0].gift, { clue: false, letter: false, word: true });
  view = check(await ok(help(ana, task, 'word', 0, 2)));
  assert.equal(view.board.rows[0].word, 'MESETA');
  assert.equal(check(await ok(ana.client.post(`/api/crosswords/plays/h-${task.id}/secret`, { word: 'ALGO' }))).outcome.status, 'known', 'no hay secreta: no rompe nada');
  for (let i = 1; i < 6; i += 1) view = check(await ok(word(ana, task, i, WORDS[i].word)));
  assert.deepEqual([view.finished.own, view.finished.told, view.finished.assignment.right, view.finished.assignment.secret], [5, 1, 5, null]);
  assert.equal(await outside(), bag);
  assert.equal(JSON.parse(workRows(srv, task, ana)[0].result).rows[0].told, true);

  await ok(open(leo, task));
  for (let i = 0; i < 4; i += 1) await ok(word(leo, task, 0, 'mesura'));
  for (let i = 0; i < 6; i += 1) await ok(word(leo, task, i, WORDS[i].word));
  const { stops } = await ok(api.get(`/api/assignments/${id}`)), hard = stops[0].words[0];
  assert.deepEqual([hard.word, hard.clue, hard.resisted, hard.people], ['MESETA', 'llanura elevada', 2, 2]);
  assert.match((await api.get(`/api/assignments/${id}/csv`)).text, /MESETA;?.*llanura elevada/);
  // «Repasar mis fallos» también la trae
  assert.match((await startReview(ana, { id })).question.q, /llanura elevada/i);
});

test('con palabra secreta: la que propone el juego es la que se ve y la que se manda; la suya, si sale', async (t) => {
  const { klass, api, recipe, send } = await setup(t, 1), [ana] = klass.students;
  const seen = await ok(api.post('/api/assignments/preview', { recipe: recipe({ ...TASK, auto: true }) })), [task] = seen.recipe.tasks;
  assert.equal([...task.secret].length, 6);
  assert.equal(seen.tasks[0].letters, 6);
  const alone = await ok(api.post('/api/assignments/words/preview', { ...TASK, auto: true }));
  assert.deepEqual([alone.task.secret, alone.board.secret, alone.board.rows.map((row) => row.word)], [task.secret, task.secret, seen.tasks[0].rows.map((row) => row.word)], 'la pantalla y el envío montan lo mismo');
  const { task: stop } = await send(task), view = await ok(open(ana, stop));
  assert.deepEqual([view.board.secret.len, view.board.secret.word], [6, null]);
  const body = await ok(ana.client.post(`/api/crosswords/plays/h-${stop.id}/secret`, { word: task.secret }));
  assert.equal(body.outcome.status, 'right');
  const no = await fails(api.post('/api/assignments/words/preview', { ...TASK, secret: 'montañ' }), 409, 'secret_not_possible');
  assert.deepEqual([no.details.letter, /Falta la Ñ/.test(no.message)], ['Ñ', true]);
  const bad = await fails(api.post('/api/assignments/words/preview', { ...TASK, words: [...WORDS, { word: 'Valle', clue: 'otra vez' }] }), 400, 'validation');
  assert.deepEqual([bad.details.row, bad.details.rows[6]], [6, 'Ya está en la fila 2.']);
});

test('a medio escribir se guarda como borrador; «Otra vez» y los guardados lo traen entero', async (t) => {
  const { klass, api, recipe, send } = await setup(t, 1), half = { ...TASK, words: [{ word: 'meseta', clue: '' }] };
  const { plan } = await ok(api.post('/api/assignments/plans', { kind: 'draft', recipe: recipe(half) }));
  const { plans } = await ok(api.get(`/api/assignments/plans?groupId=${klass.group.id}`));
  assert.deepEqual(plans.find((one) => one.id === plan.id).recipe.tasks[0].words, [{ word: 'MESETA', clue: '' }]);
  await fails(api.post('/api/assignments', { recipe: recipe(half), requestId: 'a-medias-no' }), 400, 'validation');
  const { id } = await send(), again = await ok(api.get(`/api/assignments/${id}/recipe?groupId=${klass.group.id}`));
  assert.deepEqual(again.recipe.tasks[0].words.map((one) => one.word), ['MESETA', 'VALLE', 'AFLUENTE', 'CABO', 'ISLA', 'VOLCÁN']);
  await ok(api.post('/api/assignments/plans', { kind: 'kept', title: 'Relieve', recipe: again.recipe }));
});

test('«Tus crucigramas»: se guardan solos, sin repetirse, caben treinta y cada cual ve los suyos', async (t) => {
  const { srv, api } = await setup(t, 1), other = await srv.registerUser({ teacher: true });
  assert.deepEqual(await ok(api.get('/api/assignments/words')), { list: [], max: 30 });
  const { crossword } = await ok(api.post('/api/assignments/words', TASK));
  assert.equal((await ok(api.post('/api/assignments/words', { ...TASK, secret: '' }))).crossword.id, crossword.id, 'las mismas palabras son el mismo');
  const more = [...WORDS, { word: 'delta', clue: 'final de un río' }];
  assert.equal((await ok(api.post('/api/assignments/words', { ...TASK, id: crossword.id, words: more }))).crossword.id, crossword.id, 'cambiar el que se está haciendo no deja dos');
  let { list } = await ok(api.get('/api/assignments/words'));
  assert.deepEqual(list.map((one) => one.words.length), [7]);
  assert.deepEqual((await ok(other.client.get('/api/assignments/words'))).list, []);
  await fails(other.client.get(`/api/assignments/words/${crossword.id}/board`), 404);
  await fails(other.client.delete(`/api/assignments/words/${crossword.id}`), 404);
  const { board, groupId } = await ok(api.get(`/api/assignments/words/${crossword.id}/board`));
  assert.deepEqual([groupId, board.secret, board.rows[0].word, board.rows[0].clue, board.rows[0].other], [null, '', 'MESETA', 'llanura elevada', null]);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < 31; i += 1) srv.services.assignments.parts.words.save({ id: srv.db.prepare('SELECT teacher_id FROM class_groups').pluck().get() }, { ...TASK, words: [...WORDS, { word: `z${letters[i % 26]}${letters[Math.floor(i / 26)]}`, clue: 'inventada' }] });
  ({ list } = await ok(api.get('/api/assignments/words')));
  assert.equal(list.length, 30);
  assert.equal(new Set(list.map((one) => one.id)).size, 30);
  await ok(api.delete(`/api/assignments/words/${list[0].id}`));
  assert.equal((await ok(api.get('/api/assignments/words'))).list.length, 29);
});

test('en la pizarra: el de unos deberes, también el de un mapa, con sus soluciones y solo para su docente; no guarda nada', async (t) => {
  const { srv, klass, api, send } = await setup(t, 1), [ana] = klass.students, { id } = await send(), other = await srv.registerUser({ teacher: true });
  const everything = () => JSON.stringify(['assignment_work', 'crossword_plays', 'assignment_people', 'user_kv'].map((table) => srv.db.prepare(`SELECT * FROM ${table}`).all())), before = everything();
  const { board, groupId } = await ok(api.get(`/api/assignments/${id}/crossword`));
  assert.deepEqual([groupId, board.rows.map((row) => row.key)], [klass.group.id, ['MESETA', 'VALLE', 'AFLUENTE', 'CABO', 'ISLA', 'VOLCAN']]);
  await fails(ana.client.get(`/api/assignments/${id}/crossword`), 403, 'teacher_required');
  await fails(other.client.get(`/api/assignments/${id}/crossword`), 404);
  assert.equal(everything(), before, 'no guarda nada');
  const map = putAssignment(srv, klass, { tasks: [{ kind: 'crossword', puzzle: 'barrio-01', clues: 'auto' }] }), none = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['alfa'], count: 10 }] });
  const other1 = (await ok(api.get(`/api/assignments/${map.id}/crossword`))).board;
  assert.ok(other1.secret && other1.rows.every((row) => row.key[row.at] && row.other));
  await fails(api.get(`/api/assignments/${none.id}/crossword`), 404);
});
