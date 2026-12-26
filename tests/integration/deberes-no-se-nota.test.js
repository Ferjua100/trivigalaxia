// Deberes nuevos: no se nota (docs/DEBERES.md §3.3 y §21, 1). Dos personas de la misma tanda, una con la receta más fácil y otra con la 6, y las
// mismas respuestas: todo lo que reciben es igual campo a campo, salvo las preguntas y sus textos.
// Primero contra el ejemplo de la API; después, contra el servidor, en cuanto deje de contestar 501.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeClock, ok } from '../solo-kit.js';
import { correctAnswerFor, startTestServer } from '../helpers.js';
import { comparable, dayIn, example, hiddenKeys, itemsOf, newClass, putAssignment, sameMissions, unlisted } from '../deberes-kit.js';
import { NEW, resultOf } from '../deberes-jugar.js';
import { learningFromAnswerStats } from '../../server/services/adults.js';

const BLOCKS = ['GET /assignments/mine', 'GET /assignments/mine/:id', 'POST /games', 'POST /games (ya hay una)', 'POST /games/current/answer (bien)', 'POST /games/current/answer (mal)', 'GET /games/current', 'POST /games/current/answer (final)', 'POST /crosswords/plays', 'POST /crosswords/plays/:play/word (final)'];

test('el ejemplo: receta 0 y receta 6, iguales campo a campo salvo las preguntas', () => {
  const { easy, hard } = example().unnoticed;
  assert.deepEqual([Object.keys(easy), Object.keys(hard)], [BLOCKS, BLOCKS]);
  for (const name of BLOCKS) assert.deepEqual(comparable(easy[name]), comparable(hard[name]), name);
  assert.notEqual(easy['POST /games'].question.q, hard['POST /games'].question.q, 'las preguntas sí son otras: si no, esto no prueba nada');
});

test('y la comparación ve lo que delataría', () => {
  const differs = (name, change) => { const { easy, hard } = example().unnoticed; change(hard[name]); assert.notDeepEqual(comparable(easy[name]), comparable(hard[name]), name); };
  differs('POST /games', (body) => { body.game.difficulty = 3; });
  differs('POST /games', (body) => { body.question.d = 3; });
  differs('POST /games', (body) => { body.game.total = 9; });
  differs('POST /games/current/answer (bien)', (body) => { body.result.points = 150; });
  differs('POST /games/current/answer (final)', (body) => { body.rewards.coins += 30; });
  differs('POST /games/current/answer (final)', (body) => { body.summary.assignment.xp += 5; });
  differs('GET /assignments/mine', (body) => { body.cards[0].title = 'Matemáticas fáciles'; });
  differs('GET /assignments/mine', (body) => { delete body.cards[0].message; });
});

test('el servidor: agenda, camino y una parada entera, con los mismos aciertos', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people: 2 }), [ana, hugo] = klass.students;
  const homework = putAssignment(srv, klass, { tailored: true, levels: { [ana.id]: 0, [hugo.id]: 6 } });
  const task = homework.tasks.questions;
  assert.notDeepEqual(itemsOf(srv, homework, task, ana).map((q) => q.real), itemsOf(srv, homework, task, hugo).map((q) => q.real));

  /** Lo mismo con las dos cuentas: las respuestas tienen que ser iguales, y llevar solo lo de la lista. */
  const both = async (name, run) => {
    const [a, b] = [await run(ana), await run(hugo)];
    assert.equal(a.status, b.status, name);
    if (a.status === 501) return null;
    assert.equal(a.status, 200, `${name}: ${a.text}`);
    for (const { body } of [a, b]) assert.deepEqual([unlisted(body), hiddenKeys(body)], [[], []], name);
    assert.deepEqual(comparable(a.body), comparable(b.body), name);
    return [a.body, b.body];
  };
  /** Fuera de los deberes también: estadísticas (con «por dificultad», que resta lo de aquí), logros, misiones y la cuenta. */
  const outside = async (when) => {
    for (const url of ['/api/stats', '/api/achievements', '/api/missions', '/api/me']) {
      const own = async (who) => JSON.parse(JSON.stringify(comparable(await ok(who.client.get(url)))).replaceAll(who.username, '·').replace(/"\d{4}-\d\d-\d\dT[^"]+"/g, '"·"')); // la hora a la que cada cual jugó, no
      assert.deepEqual(await own(ana), await own(hugo), `${url}, ${when}`);
    }
  };
  await sameMissions(srv, ana, hugo);
  await outside('antes de empezar');
  const agenda = await both('la agenda', (who) => who.client.get('/api/assignments/mine'));
  const path = await both('el camino', (who) => who.client.get(`/api/assignments/mine/${homework.id}`));
  if (!agenda || !path) return t.skip('la agenda aún contesta 501 (parte 2)');
  const started = await ana.client.post('/api/games', { mode: 'assignment', taskId: task.id, ...NEW });
  if (started.status === 501 || started.body?.error?.details?.field === 'mode') return t.skip('las partidas de deberes aún no están (parte 2)');
  await ok(ana.client.post('/api/games/current/abandon', { views: '99' }));

  let now = await both('empezar', (who) => who.client.post('/api/games', { mode: 'assignment', taskId: task.id, ...NEW }));
  for (let n = 1; now[0].question; n += 1) {
    assert.ok(n <= task.total, 'no se acaba nunca');
    const asked = new Map([[ana, now[0].question], [hugo, now[1].question]]);
    now = await both(`la ${n}.ª`, (who) => {
      const question = asked.get(who), { a, o, t: type } = itemsOf(srv, homework, task, who).find((q) => q.id === question.id);
      const right = type === 'truefalse' ? a : question.options.indexOf(o[a]);
      return who.client.post('/api/games/current/answer', { seq: question.seq, answer: n % 4 ? right : type === 'truefalse' ? !a : (right + 1) % 4, advance: true });
    });
  }
  await outside('después de la parada');
});

/** comparable(), y además sin los números de parada que van dentro de otro campo. */
const plain = (body) => JSON.parse(JSON.stringify(comparable(body)).replace(/"next":\d+/g, '"next":"·"').replace(/"([ht])-\d+"/g, '"$1-·"'));

/**
 * Dos personas con sus deberes: hacen lo mismo, con los mismos aciertos, y se compara todo lo que reciben.
 * @param {{ ana: object, hugo: object }} who @param {{ [name]: object }} homework el de cada una
 */
async function sameWay(srv, clock, [ana, hugo], [first, second], when) {
  const own = new Map([[ana, first], [hugo, second]]), tasks = (who) => own.get(who).tasks, seen = new Map([[ana, null], [hugo, null]]);
  const both = async (name, run, status = 200) => {
    clock.advance(5000);                   // las dos contestan a la vez: los puntos de la semana miran también lo que se tarda
    const [a, b] = [await run(ana), await run(hugo)];
    assert.deepEqual([a.status, b.status], [status, status], `${when}, ${name}: ${a.text} ${b.text}`);
    for (const { body } of [a, b]) assert.deepEqual([unlisted(body), hiddenKeys(body)], [[], []], `${when}, ${name}`);
    assert.deepEqual(plain(a.body), plain(b.body), `${when}, ${name}`);
    seen.set(ana, a.body); seen.set(hugo, b.body);
    return [a.body, b.body];
  };
  const answer = (n, right) => (who) => {
    const { question } = seen.get(who);
    if (question.packId === 'calculo') { const value = resultOf(question.q); return who.client.post('/api/games/current/answer', { seq: question.seq, answer: String(right ? value : value + 1), advance: true }); }
    const yes = question.t === 'truefalse' ? correctAnswerFor(question) : question.options.findIndex((option) => option.startsWith('Correcta'));
    return who.client.post('/api/games/current/answer', { seq: question.seq, answer: right ? yes : question.t === 'truefalse' ? !yes : (yes + 1) % 4, advance: true });
  };
  const start = (kind) => (who) => who.client.post('/api/games', { mode: 'assignment', taskId: tasks(who)[kind].id, ...NEW });
  const all = async (name, right) => { for (let n = 1; seen.get(ana).question; n += 1) await both(`${name}, la ${n}.ª`, answer(n, right(n))); };

  await both('la agenda', (who) => who.client.get('/api/assignments/mine'));
  await both('el camino', (who) => who.client.get(`/api/assignments/mine/${own.get(who).id}`));
  await both('las preguntas', start('questions'));
  for (let n = 1; n <= 3; n += 1) await both(`preguntas, la ${n}.ª`, answer(n, n !== 2));
  await both('ya tiene una', (who) => who.client.post('/api/games', { mode: 'assignment', taskId: tasks(who).calc.id, ...NEW }), 409);
  await both('seguir en otra pestaña', (who) => who.client.get('/api/games/current?formats=9&sounds=1&views=99'));
  await both('dejarla', (who) => who.client.post('/api/games/current/abandon', { views: '99' }));
  await both('volver', start('questions'));
  await all('preguntas', (n) => n % 3 !== 0);
  await both('las cuentas', start('calc'));
  await all('cuentas', (n) => n > 1);
  const rows = srv.services.crosswordContent.get(first.tasks.crossword.content.puzzle).rows, url = (who) => `/api/crosswords/plays/h-${tasks(who).crossword.id}`;
  await both('el crucigrama', (who) => who.client.post('/api/crosswords/plays', { play: `h-${tasks(who).crossword.id}` }));
  await both('otra pista', (who) => who.client.post(`${url(who)}/help`, { kind: 'clue', row: 0, seen: 0 }));
  await both('una letra que aún no', (who) => who.client.post(`${url(who)}/help`, { kind: 'letter', row: 1, seen: 0 }), 409);
  for (const [i, row] of rows.entries()) await both(`palabra ${i + 1}`, (who) => who.client.post(`${url(who)}/word`, { row: i, word: row.key }));
  await both('el camino, hecho', (who) => who.client.get(`/api/assignments/mine/${own.get(who).id}`));
  await both('repasar', (who) => who.client.post('/api/games', { mode: 'assignment', review: true, assignmentId: own.get(who).id, ...NEW }));
  await all('repaso', (n) => n !== 2);
  await both('nada más que repasar', (who) => who.client.post('/api/games', { mode: 'assignment', review: true, assignmentId: own.get(who).id, ...NEW }), 409);
  await both('el último resultado', async (who) => { const res = await who.client.get('/api/games/last'); return { ...res, body: res.body.result }; });
  await both('la agenda, al final', (who) => who.client.get('/api/assignments/mine'));
}
/** Fuera de los deberes: estadísticas, logros, misiones, la cuenta, lo que ve la familia y la copia de sus datos. */
async function sameOutside(srv, ana, hugo, when) {
  const clean = (who, body) => JSON.parse(JSON.stringify(comparable(body)).replaceAll(who.username, '·').replace(/"\d{4}-\d\d-\d\dT[^"]+"/g, '"·"'));
  for (const url of ['/api/stats', '/api/achievements', '/api/missions', '/api/me', '/api/adults/learning']) {
    const own = async (who) => clean(who, await ok(who.client.get(url, url.includes('adults') ? await srv.adultHeaders(who.client) : undefined)));
    assert.deepEqual(await own(ana), await own(hugo), `${when}, ${url}`);
  }
  // El repuesto de la zona de adultos, para cuando no está el servicio de estadísticas: el mismo reparto por dificultad
  const spare = [ana, hugo].map((who) => learningFromAnswerStats(srv.ctx, { id: who.id }).byDifficulty.map(({ answers, correct, avgMs }) => [answers, correct, avgMs]));
  assert.deepEqual(spare, [ana, hugo].map(() => [1, 2, 3, 4].map(() => [0, 0, 0])), `${when}, por dificultad solo están las partidas suyas`);
  // La clasificación de la semana paga lo mismo
  const points = srv.db.prepare('SELECT points FROM leaderboard_weekly WHERE user_id = ?').pluck();
  assert.ok(points.get(ana.id) > 0);
  assert.equal(points.get(ana.id), points.get(hugo.id), when);
  // De la copia, todas las tablas menos las dos que llevan la dificultad de verdad (§17). Qué pregunta fue y cuándo, sí cambia de una a otra.
  const OWN = new Set(['alias', 'question_id', 'task_id', 'user_id', 'assignment_id', 'row_id', 'answers', 'question_order', 'meta', 'started_at', 'updated_at', 'finished_at', 'duration_ms', 'last_wrong_at', 'seen_at', 'play', 'puzzle', 'result', 'fixes', 'value']);
  const copy = async (who) => {
    const { tables } = await ok(who.client.get('/api/adults/export', await srv.adultHeaders(who.client)));
    assert.ok(!Object.hasOwn(tables, 'assignment_levels') && !/"(picks|tailored|real|difficulties)":/.test(JSON.stringify(tables)), 'la copia no lleva el reparto');
    return Object.fromEntries(Object.entries(tables).filter(([name]) => !['answer_stats', 'wrong_answers', 'sessions', 'missions_state', 'login_attempts'].includes(name)).map(([name, list]) => [name,
      list.map((row) => Object.fromEntries(Object.entries(row).filter(([key, value]) => !OWN.has(key) && !(key.endsWith('_at') && value !== null)).map(([key, value]) => [key, key === 'id' ? 'number' : value === who.username ? '·' : value])))]));
  };
  assert.deepEqual(clean(ana, await copy(ana)), clean(hugo, await copy(hugo)), `${when}, la copia de sus datos`);
}

test('el servidor, todo: receta 0 y 6, a medida o no, y para toda la clase o para unos', async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const clock = installFakeClock(srv.ctx, Date.parse(`${dayIn(srv, 1)}T09:00:00Z`));
  const tasks = [{ kind: 'questions', packIds: ['alfa'], count: 10 }, { kind: 'calc', ops: ['resta'], tables: [], count: 5 }, { kind: 'crossword', puzzle: 'barrio-01', clues: 'auto' }];
  const pair = async () => { const klass = await newClass(srv, { people: 2 }); await sameMissions(srv, ...klass.students); return klass; };

  const one = await pair(), [ana, hugo] = one.students, both = putAssignment(srv, one, { tailored: true, tasks, levels: { [ana.id]: 0, [hugo.id]: 6 } });
  await sameWay(srv, clock, [ana, hugo], [both, both], 'receta 0 y receta 6');
  await sameOutside(srv, ana, hugo, 'receta 0 y receta 6');

  const two = await pair(), [vera, izan] = two.students;
  await sameWay(srv, clock, [vera, izan], [putAssignment(srv, two, { tailored: true, tasks, to: [vera], levels: { [vera.id]: 0 } }), putAssignment(srv, two, { tasks, to: [izan] })], 'a medida y sin medida');
  await sameOutside(srv, vera, izan, 'a medida y sin medida');

  const three = await pair(), [lola, bruno] = three.students;
  await sameWay(srv, clock, [lola, bruno], [putAssignment(srv, three, { tasks, audience: 'some', to: [lola] }), putAssignment(srv, three, { tasks, to: [bruno] })], 'para unos y para toda la clase');
  await sameOutside(srv, lola, bruno, 'para unos y para toda la clase');
});
