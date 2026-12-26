// Deberes nuevos: el crucigrama (docs/DEBERES.md §4.4, §8.3 y §21, integración 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';
import { newClass, personRow, putAssignment, setPerson, workRows } from '../deberes-kit.js';
import { agenda, check, chestsOf, path, startReview } from '../deberes-jugar.js';

const CROSS = { kind: 'crossword', puzzle: 'barrio-01', clues: 'auto' };
const open = (who, task, extra) => who.client.post('/api/crosswords/plays', { play: `h-${task.id}`, ...extra });
const word = (who, task, row, text) => who.client.post(`/api/crosswords/plays/h-${task.id}/word`, { row, word: text });
const help = (who, task, kind, row, seen) => who.client.post(`/api/crosswords/plays/h-${task.id}/help`, { kind, row, seen });
const wrongOf = (text) => [...text].map((c) => (c === 'A' ? 'E' : 'A')).join('');

test('se abre aunque no tenga ese mapa, Lumi ayuda gratis y se acaba sin tocar su bolsa, su mapa ni sus marcas', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students;
  const homework = putAssignment(srv, klass, { tasks: [{ ...CROSS, puzzle: 'pirata-20' }] }), task = homework.tasks.crossword, { rows } = srv.services.crosswordContent.get('pirata-20');
  const outside = async () => { const { bag, bar, maps, done, stars, resume } = await ok(ana.client.get('/api/crosswords')); return JSON.stringify({ bag, bar, maps, done, stars, resume, counters: Object.keys(srv.services.activity.getCounters(ana.id)).filter((key) => key.startsWith('cw:')), records: srv.services.crosswords.records(ana.id) }); };
  const before = await outside();

  // La fila del trabajo nace al abrir
  await fails(ana.client.get(`/api/crosswords/plays/h-${task.id}`), 404, 'not_found');
  assert.equal(workRows(srv, task, ana).length, 0);
  let view = check(await ok(open(ana, task)));
  assert.equal(workRows(srv, task, ana).length, 1);
  assert.deepEqual([view.kind, view.puzzle, view.map, view.assignment.answered, view.assignment.total], ['task', `t-${task.id}`, 'pirata', 0, rows.length]);
  for (const key of ['stars', 'best', 'bag', 'secretPrize', 'zone', 'n', 'clues']) assert.ok(!Object.hasOwn(view, key) && !Object.hasOwn(view.board, key), key);
  assert.ok(rows.every(({ w }) => !JSON.stringify(view).includes(`"${w}"`)));
  assert.equal((await agenda(ana)).cards[0].status, 'half');

  // Otra pista: siempre, y no es un fallo. La letra, al pedir la otra pista o tras dos fallos; la palabra, con dos letras o tras cuatro
  const early = await fails(help(ana, task, 'letter', 0, 0), 409, 'not_yet');
  assert.deepEqual([early.message, early.details], ['Prueba un poco más: enseguida te ayudo.', { reason: 'not_yet' }]);
  await fails(help(ana, task, 'column', 0, 0), 400, 'validation');
  view = check(await ok(help(ana, task, 'clue', 0, 0)));
  assert.deepEqual([view.board.rows[0].clue, view.board.rows[0].tries, view.board.rows[0].gift], [rows[0].h, 0, { letter: true, word: false }]);
  view = check(await ok(help(ana, task, 'letter', 0, 0)));
  assert.equal(view.board.rows[0].cells.filter(Boolean).length, 1);
  assert.equal(check(await ok(help(ana, task, 'letter', 0, 0))).outcome.status, 'stale', 'el mismo toque dos veces no da dos letras');
  view = check(await ok(help(ana, task, 'letter', 0, 1)));
  assert.deepEqual(view.board.rows[0].gift, { letter: false, word: true });
  view = check(await ok(help(ana, task, 'word', 0, 2)));
  assert.deepEqual([view.board.rows[0].by, view.board.rows[0].word, view.board.told], ['lumi', rows[0].w, 1]);
  for (let i = 1; i <= 4; i += 1) {
    view = check(await ok(word(ana, task, 1, wrongOf(rows[1].key))));
    assert.deepEqual(view.board.rows[1].gift, { letter: i >= 2, word: i >= 4 });
  }
  assert.equal((await path(ana, homework)).stops[0].answered, 1);

  // Se acaba con Crucigramas apagado en el Panel, y aunque los cierren
  const crosswords = async (on) => ok(klass.teacher.client.patch('/api/teacher/control', { modes: { crosswords: on } }));
  await crosswords(false);
  assert.notEqual((await open(ana, { id: 'x' }, { play: 'barrio-01' })).status, 200, 'los de siempre están apagados');
  srv.db.prepare('UPDATE assignments SET closed_at = ? WHERE id = ?').run(srv.ctx.now(), homework.id);
  view = check(await ok(open(ana, task)));
  for (let i = 1; i < rows.length; i += 1) view = check(await ok(word(ana, task, i, rows[i].key)));
  await crosswords(true);
  const own = rows.length - 1, { finished } = view;
  // 3.º: 3 monedas y 17 XP por palabra no enseñada, y 20 XP por la parada
  assert.deepEqual([finished.own, finished.told, finished.assignment.right, finished.assignment.coins, finished.assignment.xp, finished.assignment.chest], [own, 1, own - 1, own * 3, own * 17 + 20, 'wood'], 'a la primera, una menos: la 2.ª se falló; pagar, se paga');
  for (const key of ['stars', 'newStars', 'helpsWon', 'bar', 'parts']) assert.ok(!Object.hasOwn(finished, key), key);
  assert.deepEqual(chestsOf(srv, ana), ['wood']);
  const [row] = workRows(srv, task, ana), result = JSON.parse(row.result);
  assert.deepEqual([row.correct, row.total, result.rows[0], result.rows[1].tries], [own, rows.length, { row: 0, word: rows[0].w, tries: 0, letters: 2, told: true, other: true }, 4]);
  assert.equal(await outside(), before);

  // Repetir la última petición no paga dos veces, y volver a entrar enseña el final
  const wallet = srv.services.users.getWallet(ana.id);
  assert.equal(check(await ok(word(ana, task, 2, rows[2].key))).finished, null);
  assert.equal(check(await ok(open(ana, task))).last.assignment.chest, 'wood');
  assert.deepEqual(srv.services.users.getWallet(ana.id), wallet);
  await fails(open(ana, task, { again: true }), 409, 'assignment_closed');

  // La palabra que le enseñaron, para escribir y con la otra pista
  srv.db.prepare('UPDATE assignments SET closed_at = NULL WHERE id = ?').run(homework.id);
  const review = await startReview(ana, homework);
  assert.deepEqual([review.question.t, review.game.assignment.review.about, review.game.assignment.kind], ['write', null, 'crossword']);
  assert.ok(review.question.q.startsWith(rows[0].h.replace(/[.]$/, '')));
  const answered = check(await ok(ana.client.post('/api/games/current/answer', { seq: review.question.seq, answer: rows[0].key, advance: true })));
  assert.deepEqual([answered.result.correct, answered.summary.assignment.xp], [true, 5]);
  assert.equal(JSON.parse(personRow(srv, homework, ana).fixes)[0].id, 'w0');
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM answer_stats WHERE user_id = ?').pluck().get(ana.id), 0);
});

test('repetir solo si se deja y sin premio; «otra vez» empieza con el tablero limpio', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 2 }), [ana, leo] = klass.students, { rows } = srv.services.crosswordContent.get('barrio-01');
  const once = putAssignment(srv, klass, { tasks: [CROSS], repeatable: false }), homework = putAssignment(srv, klass, { tasks: [CROSS] }), solve = async (who, task) => { let view; for (let i = 0; i < rows.length; i += 1) view = check(await ok(word(who, task, i, rows[i].key))); return view; };
  await ok(open(ana, once.tasks.crossword));
  await solve(ana, once.tasks.crossword);
  await fails(open(ana, once.tasks.crossword, { again: true }), 409, 'assignment_done');

  const task = homework.tasks.crossword;
  await ok(open(ana, task));
  await solve(ana, task);
  const wallet = srv.services.users.getWallet(ana.id);
  assert.equal(check(await ok(open(ana, task, { again: true }))).board.done, false);
  await ok(help(ana, task, 'clue', 0, 0));
  const { finished } = await solve(ana, task);
  assert.deepEqual([finished.first, finished.assignment.coins, finished.assignment.xp, finished.assignment.chest], [false, 0, 0, null]);
  assert.deepEqual([srv.services.users.getWallet(ana.id), workRows(srv, task, ana).length], [wallet, 2]);

  // Se los vuelven a poner con el tablero a medias
  await ok(open(leo, task));
  await ok(word(leo, task, 0, rows[0].key));
  srv.db.prepare('UPDATE assignment_work SET void = 1, finished_at = ? WHERE user_id = ?').run(srv.ctx.now(), leo.id);
  setPerson(srv, homework, leo, { finished_at: null });
  await fails(word(leo, task, 1, rows[1].key), 409, 'assignment_again');
  assert.equal(check(await ok(open(leo, task))).board.rows[0].done, false);
  assert.equal((await solve(leo, task)).finished.assignment.chest, 'wood');
});

test('con la palabra secreta del docente: se puede adivinar, no paga más y se dice al final', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, puzzle = srv.services.crosswordContent.get('barrio-02');
  // Los dos tableros, como los guarda quien manda (lib/messagePuzzle.js, withTexts)
  const board = { v: 1, m: 'barrio', s: puzzle.secret.w, h: [{ r: puzzle.rows.map(({ w, at }) => [w, at]), g: [puzzle.rows.length] }], q: puzzle.rows.map(({ e, h }) => ({ e, h })) };
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'crossword', puzzle: null, map: 'barrio', words: puzzle.rows.length, boards: { easy: board, hard: board } }] }), task = homework.tasks.crossword;
  const view = await ok(open(ana, task));
  assert.ok(!JSON.stringify(view).includes(`"${puzzle.secret.w}"`));
  let body = await ok(ana.client.post(`/api/crosswords/plays/h-${task.id}/secret`, { word: puzzle.secret.key }));
  assert.equal(body.outcome.status, 'right');
  for (let i = 0; i < puzzle.rows.length; i += 1) body = await ok(word(ana, task, i, puzzle.rows[i].key));
  assert.deepEqual([body.finished.guessed, body.finished.assignment.secret, body.finished.assignment.coins], [true, puzzle.secret.w, puzzle.rows.length * 3]);
});
