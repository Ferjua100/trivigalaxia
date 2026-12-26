// Lo que salió al usar los deberes junto a todo lo demás del juego, antes de publicarlos. Cada prueba lleva un fallo, para que no vuelva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { startTestServer } from '../helpers.js';
import { dayIn, finishAll, newClass, putAssignment, putWork } from '../deberes-kit.js';
import { play } from '../deberes-jugar.js';
import { doHomework, startHomework } from '../clases-kit.js';
import { customQuestions, newPack, packOnSale, setStore } from '../paquetes-kit.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const API = '/api/assignments';
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const stop = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, fixed: [], ...more }), CROSS = { kind: 'crossword', puzzle: 'barrio-01' };

async function setup(t, { people = 3, grade = 3, ...options } = {}) {
  const srv = await startTestServer({ crosswords: true, ...options });
  t.after(() => srv.close());
  srv.setNow('2027-01-12T10:00:00Z');
  const klass = await newClass(srv, { people, grade }), { client } = klass.teacher, g = klass.group.id;
  let n = 0;
  const recipe = (tasks = [stop()], more = {}) => ({ groupIds: [g], due: { day: dayIn(srv, 5) }, tasks, seed: 7, ...more });
  const post = (given) => client.post(API, { recipe: given, requestId: `arreglo-${String(n += 1).padStart(4, '0')}` });
  const start = async (groupId = g) => ok(await client.get(`${API}/start?groupId=${groupId}`));
  return { srv, klass, client, g, recipe, post, start };
}

test('tras mandar 8 elegidas una a una, lo siguiente sale con una cantidad que se puede mandar', async (t) => {
  const { srv, klass, recipe, post, start } = await setup(t), ids = (n) => Array.from({ length: n }, (_, i) => `alfa-2-00${i + 1}`);
  ok(await post(recipe([stop({ count: 15 })])), 201);
  assert.equal((await start()).usual.count, 15, 'lo de costumbre se recuerda');
  for (const n of [8, 3]) {
    ok(await post(recipe([stop({ count: n, fixed: ids(n) })])), 201);
    assert.equal((await start()).usual.count, 15, `las ${n} elegidas a mano no cambian la costumbre`);
  }
  // Y quien ya tuviera guardado un 8 (o un 3) también puede mandar
  for (const [kept, shown] of [[8, 10], [7, 5], [3, 5], [40, 20]]) {
    srv.services.users.setData(klass.teacher.id, 'assignments:last', { groupId: klass.group.id, count: kept, groups: {} });
    const { usual } = await start();
    assert.equal(usual.count, shown);
    assert.ok(ASSIGNMENTS.counts.includes(usual.count));
  }
  ok(await post(recipe([stop({ count: (await start()).usual.count })])), 201);
});

test('los de antes, en la lista nueva: cuántos los han acabado, cuántas preguntas y de qué asignatura', async (t) => {
  const { srv, klass, client, g } = await setup(t), ids = [1, 2, 3, 4, 5].map((n) => `alfa-2-00${n}`);
  const [old] = srv.services.homework.create(klass.teacher.id, { groupIds: [g], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: ids, dueDay: dayIn(srv, 2) });
  const item = async () => ok(await client.get(`${API}?groupId=${g}`)).now.find(({ kind }) => kind === 'classic');
  assert.deepEqual(((one) => [one.people, one.started, one.done, one.stops[0].total, one.stops[0].label, one.minutes > 0])(await item()), [3, 0, 0, 5, 'Asignatura alfa', true]);
  const [ana, leo] = klass.students;
  await doHomework(ana, old);
  await startHomework(leo, old);
  const after = await item();
  assert.deepEqual([after.people, after.started, after.done], [3, 2, 1]);
  for (const value of [after.people, after.started, after.done, after.minutes, after.stops[0].total]) assert.ok(Number.isInteger(value), JSON.stringify(after));
});

test('lo apagado en el Panel: la pantalla de mandar dice qué es, el servidor lo dice al docente y, al quitarlo, sale', async (t) => {
  const { client, recipe, post, start } = await setup(t), M = await import('../../public/js/views/mis-clases/mandar/estado.js');
  const tasks = [stop({ difficulty: [4] }), { kind: 'crossword', secret: 'SOL', map: 'barrio', clues: 'auto', seed: 1 }, stop({ packIds: ['beta'], count: 5 })];
  const control = async (body) => ok(await client.patch('/api/teacher/control', body));
  assert.deepEqual(tasks.map((task) => M.troubleOf(task, { can: { levels: [1, 2, 3, 4], crossword: true }, packs: [{ id: 'alfa' }, { id: 'beta' }], ownPacks: [], others: [] })), [null, null, null]);
  await control({ packs: { alfa: false } });
  let now = await start();
  assert.deepEqual(now.others.map(({ id, name, off }) => [id, name, off]), [['alfa', 'Asignatura alfa', true]]);
  assert.deepEqual(M.troubleOf(tasks[0], now), { text: 'Asignatura alfa está apagado en el Panel.', panel: true });
  assert.equal(M.packNames(now).get('alfa'), 'Asignatura alfa', 'y se sabe cómo se llama');
  await control({ packs: { alfa: true }, modes: { crosswords: false }, difficulties: { 4: false } });
  now = await start();
  assert.deepEqual(now.can.levels, [1, 2, 3]);
  assert.deepEqual(tasks.map((task) => M.troubleOf(task, now)?.text ?? null), ['«Experto» está apagada en el Panel.', 'Los crucigramas están apagados en el Panel.', null]);
  assert.deepEqual(((b) => [b.sub, b.disabled])(M.sendButton({ recipe: { ...now.recipe, tasks }, start: now, blocked: true })), ['Hay algo que ahora no se puede mandar', true]);
  const refused = await post(recipe([tasks[1]]));
  assert.deepEqual([refused.status, refused.body.error.details.reason], [403, 'mode_off']);
  assert.ok(/Panel/.test(refused.body.error.message) && !/Tu profe/.test(refused.body.error.message), refused.body.error.message);
  assert.equal((await post(recipe([tasks[0]]))).status, 403);
  ok(await post(recipe([tasks[2]])), 201);
});

test('un paquete propio de 8 fáciles: no se ofrecen 10, y se dice que saldrán fáciles', async (t) => {
  const { klass, start } = await setup(t), M = await import('../../public/js/views/mis-clases/mandar/estado.js');
  await newPack(klass.teacher, { name: 'Mi pueblo', questions: customQuestions(8) });
  const now = await start(), own = now.ownPacks.find(({ name }) => name === 'Mi pueblo'), task = stop({ packIds: [own.id], count: 5 });
  assert.deepEqual([own.available, M.ownMax(task, now), M.countsFor({ tasks: [task] }, 0, now)], [[null, 8, 0, 0, 0], 8, [5]]);
  assert.deepEqual([M.fitOwn({ ...task, count: 10 }, now).count, M.ownLevels(task, now)], [5, [5, 0, 0, 0]]);
  assert.equal(M.difficultyText(task, { grade: 3, tailored: false, real: M.ownLevels(task, now) }), '5 fáciles');
});

test('un planeta de otro docente que ha dejado la tienda: quien lo usa puede encenderlo en su Panel, como dice el aviso', async (t) => {
  const { srv, client, recipe, post, start } = await setup(t), author = await srv.registerUser({ teacher: true });
  const pack = await packOnSale(author, { questions: customQuestions(10, { d: 2 }) }), { packId } = pack;
  ok(await post(recipe([stop({ packIds: [packId], count: 5 })])), 201);
  await setStore(author, pack, { on: false });
  const refused = await post(recipe([stop({ packIds: [packId], count: 5 })]));
  assert.deepEqual([refused.status, refused.body.error.message], [403, 'Ese paquete está apagado. Enciéndelo en el Panel del profe.']);
  assert.deepEqual((await start()).others.map(({ id, off }) => [id, off]), [[packId, true]]);
  ok(await client.patch(`/api/teacher/store-packs/${pack.id}`, { on: true }));
  ok(await post(recipe([stop({ packIds: [packId], count: 5 })])), 201);
});

test('en el crucigrama, «a la primera» son las que no se fallaron; las monedas y el repaso, como antes', async (t) => {
  const { srv, klass, client } = await setup(t, { people: 1 }), [ana] = klass.students, { rows } = srv.services.crosswordContent.get('barrio-01'), n = rows.length;
  const homework = putAssignment(srv, klass, { tasks: [CROSS] }), id = `h-${homework.tasks.crossword.id}`, put = (i, letters) => ana.client.post(`/api/crosswords/plays/${id}/word`, { row: i, word: letters, views: '99' });
  ok(await ana.client.post('/api/crosswords/plays', { play: id, views: '99' }));
  const wrong = [...rows[0].key].map((c) => (c === 'A' ? 'E' : 'A')).join('');
  ok(await put(0, wrong));
  let view;
  for (const [i, row] of rows.entries()) view = ok(await put(i, row.key));
  const finish = view.finished.assignment;
  assert.deepEqual([finish.right, finish.total, view.finished.own, finish.canFix, finish.coins], [n - 1, n, n, 0, n * 3], 'una fallada y corregida: paga igual y no hay nada que repasar');
  const { card } = ok(await ana.client.get(`${API}/mine/${homework.id}`));
  assert.deepEqual([card.stops[0].right, card.stops[0].total, card.canFix], [n - 1, n, 0]);
  const { people } = ok(await client.get(`${API}/${homework.id}/people`)), [row] = people;
  assert.deepEqual([row.first, row.stops[homework.tasks.crossword.id].right], [{ right: n - 1, total: n }, n - 1]);
  const T = await import('../../public/js/views/deberes/textos.js');
  assert.equal(T.finOf(finish, { kind: 'crossword', words: [] }).guide, '¡Al final las has sacado todas tú!');
  assert.equal(T.finOf({ ...finish, right: n }, { kind: 'crossword', words: [] }).guide, '¡Todas! Da gusto verte.');
  assert.equal(T.chestOf('wood', card, { today: dayIn(srv) }).title, '¡Deberes terminados!');
});

test('con palabras enseñadas por Lumi se ofrecen esas, y solo esas, para repasar', async (t) => {
  const { srv, klass } = await setup(t, { people: 1 }), [ana] = klass.students, homework = putAssignment(srv, klass, { tasks: [CROSS] });
  putWork(srv, homework, 'crossword', ana, { told: [0, 2] });
  srv.db.prepare("UPDATE assignment_work SET result = json_set(result, '$.rows[1].tries', 3)").run();
  srv.db.prepare('UPDATE assignment_people SET finished_at = ?, chest = ?').run(srv.ctx.now(), 'wood');
  const { card } = ok(await ana.client.get(`${API}/mine/${homework.id}`));
  assert.deepEqual([card.stops[0].total - card.stops[0].right, card.canFix], [3, 2]);
});

test('el cofre sin abrir se dice en el camino, también en otra pantalla, hasta que se abre', async (t) => {
  const { srv, klass } = await setup(t, { people: 2 }), [ana, leo] = klass.students, homework = putAssignment(srv, klass, { tasks: [stop({ count: 5 })] });
  const saved = async (who) => ok(await who.client.get(`${API}/mine/${homework.id}`)).card.chestSaved;
  assert.equal(await saved(ana), false);
  await play(srv, ana, homework.tasks.questions);
  assert.deepEqual([await saved(ana), await saved(leo)], [true, false]);
  const { chests } = ok(await ana.client.get('/api/inventory'));
  ok(await ana.client.post(`/api/inventory/chests/${chests[0].id}/open`));
  assert.equal(await saved(ana), false);
  finishAll(srv, homework, leo, { chest: 'coins' });
  assert.equal(await saved(leo), false, 'sin cofre de madera no se promete ninguno');
});

test('a varias clases a la vez va lo mismo que de una en una', async (t) => {
  const { srv, klass, client, recipe, post } = await setup(t, { people: 2 }), others = [];
  for (let i = 0; i < 3; i += 1) others.push((await newClass(srv, { teacher: klass.teacher, people: 2, grade: 3 + (i % 2) })).group.id);
  const groupIds = [klass.group.id, ...others], tasks = [stop(), { kind: 'mistakes', packIds: [], count: 5 }, { kind: 'crossword', secret: 'SOL', map: 'barrio', clues: 'auto', seed: 3 }];
  const contents = () => srv.db.prepare('SELECT a.group_id AS g, k.pos, k.content, k.pay FROM assignment_tasks k JOIN assignments a ON a.id = k.assignment_id ORDER BY g, pos').all();
  ok(await post({ ...recipe(tasks, { tailored: true }), groupIds }), 201);
  const together = contents();
  ok(await client.post(`${API}/withdraw`, { ids: srv.db.prepare('SELECT id FROM assignments').pluck().all() }));
  srv.db.prepare('DELETE FROM assignment_plans').run();
  // una a una, con las preguntas ya usadas a cero: cada clase por su cuenta, pero sin olvidar que el envío es de las cuatro
  const { build } = srv.services.assignments.parts, user = srv.services.users.getById(klass.teacher.id), clean = srv.services.assignments.parts.recipe.check(user, { ...recipe(tasks, { tailored: true }), groupIds });
  const alone = groupIds.flatMap((g) => build.build(user, clean, { groupId: g }).tasks.map(({ content, pay }, pos) => ({ g, pos, content: JSON.stringify(content), pay })));
  assert.deepEqual(together, alone.sort((a, b) => a.g - b.g || a.pos - b.pos));
});
