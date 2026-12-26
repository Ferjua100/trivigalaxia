// Fallos encontrados al usar los deberes como un colegio durante un curso y al buscarles las vueltas. Cada prueba lleva uno, para que no vuelva.
import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { startTestServer } from '../helpers.js';
import { dayIn, finishAll, newClass, personRow, putAssignment } from '../deberes-kit.js';
import { agenda, answerAll, atHour, play, startTask } from '../deberes-jugar.js';

const API = '/api/assignments';
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const stop = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, ...more }), QUESTIONS = stop({ count: 5 });
const coins = (srv, who) => srv.services.users.getWallet(who.id).coins, xp = (srv, who) => srv.services.users.getById(who.id).xp;

async function setup(t, { people = 3, grade = 3, now = '2027-01-10T17:00:00Z' } = {}) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  srv.setNow(now);
  srv.services.control.update(null, { plans: true, globe: true });
  const klass = await newClass(srv, { people, grade }), { client } = klass.teacher, { parts } = srv.services.assignments;
  let n = 0;
  const recipe = (tasks = [stop()], more = {}) => ({ groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks, ...more });
  const post = (given) => client.post(API, { recipe: given, requestId: `cierre-${String(n += 1).padStart(4, '0')}` }), send = async (...given) => ok(await post(recipe(...given)), 201).assignments[0];
  const program = async (tasks = [stop()], more = {}) => ok(await client.post(`${API}/plans`, { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: recipe(tasks, { due: { weekday: 5 } }), ...more })).plan;
  const at = (iso) => { srv.setNow(iso); parts.plans.tick(); };
  return { srv, klass, client, parts, recipe, post, send, program, at };
}

test('el crucigrama de cada semana no es siempre el mismo', async (t) => {
  const { srv, program, at } = await setup(t), seen = new Set();
  await program([{ kind: 'crossword', secret: 'SOL', clues: 'auto' }]);
  for (const day of ['11', '18', '25']) at(`2027-01-${day}T13:00:20Z`);
  const boards = srv.db.prepare("SELECT content FROM assignment_tasks WHERE kind = 'crossword' ORDER BY id").pluck().all();
  for (const board of boards) seen.add(board);
  assert.deepEqual([boards.length, seen.size], [3, 3]);
});

test('«Ahora» se vacía sola a los 14 días, y quien quiera aún puede hacerlos', async (t) => {
  const { srv, klass, client } = await setup(t, { people: 1 }), [ana] = klass.students, put = (dueIn) => putAssignment(srv, klass, { tasks: [QUESTIONS], dueDay: dayIn(srv, dueIn) }).id;
  const old = put(-15), edge = put(-14), week = put(-7), next = put(4), list = ok(await client.get(`${API}?groupId=${klass.group.id}`));
  assert.deepEqual(Object.fromEntries([...list.now, ...list.past].map(({ id, when }) => [id, when])), { [old]: 'past', [edge]: 'late', [week]: 'late', [next]: 'now' }, 'la pantalla los reparte por «when» (deberes-mandar-lista)');
  assert.ok((await agenda(ana)).cards.some(({ id }) => id === old));
});

test('los resultados de unos deberes acabados no cambian con el tiempo', async (t) => {
  const { srv, klass, client } = await setup(t, { people: 6 }), SUBS = { kind: 'calc', ops: ['resta'], tables: [], count: 5 };
  const homework = putAssignment(srv, klass, { tasks: [SUBS], dueDay: dayIn(srv, 2) }), get = async () => ok(await client.get(`${API}/${homework.id}`)).says;
  for (const who of klass.students) finishAll(srv, homework, who, { right: 1 });
  srv.advanceDays(3);
  const before = await get();
  srv.advanceDays(25);
  // Casi un mes después fallan otra cosa: es de otros deberes
  const later = putAssignment(srv, klass, { tasks: [{ kind: 'calc', ops: ['tablas'], tables: [7], count: 5 }], dueDay: dayIn(srv, 2) });
  for (const who of klass.students) finishAll(srv, later, who, { right: 0 });
  assert.deepEqual(await get(), before);
});

test('«Ya mandaste esto» solo si parece un descuido, no al domingo siguiente', async (t) => {
  const { srv, client, recipe, send } = await setup(t), warnings = async (more) => ok(await client.post(`${API}/preview`, { recipe: recipe([stop({ packIds: ['beta'] })], more) })).warnings.map(({ code }) => code);
  await send([stop({ packIds: ['beta'] })]);
  srv.advanceDays(1);
  assert.ok((await warnings()).includes('sent_before'));
  srv.advanceDays(6);
  assert.ok(!(await warnings()).includes('sent_before'));
});

test('en 1.º, «Fácil» no saca números de más de 99', async () => {
    const { fitsGrade } = await import('../../server/services/assignments/build.js');
  assert.equal(fitsGrade({ packId: 'mates', q: '¿Cuánto es 200 + 300?', o: ['500', '100', '600', '400'] }, 1), false);
  assert.equal(fitsGrade({ packId: 'mates', q: '¿Cuánto es 20 + 30?', o: ['50', '10', '60', '40'] }, 1), true);
  assert.equal(fitsGrade({ packId: 'mates', q: '¿Cuánto es 200 + 300?', o: ['500'] }, 2), true);
});

test('dos servidores a la vez: cada programado sale una vez y ninguno se queda parado por el otro', async (t) => {
  const { srv, program, parts } = await setup(t), plans = [];
  for (let i = 0; i < 4; i += 1) plans.push(await program());
  srv.setNow('2027-01-11T13:00:20Z');
  // El otro servidor manda el primero mientras este ya ha hecho su lista, y al cuarto lo pilla escribiendo
  const send = parts.manage.sendTo, file = srv.db.name, other = file && file !== ':memory:' ? new Database(file, { timeout: 0 }) : null;
  t.after(() => { other?.close(); parts.manage.sendTo = send; });
  let calls = 0;
  parts.manage.sendTo = (...args) => { calls += 1; if (calls === 2) throw Object.assign(new Error('database is locked'), { code: 'SQLITE_BUSY' }); return send(...args); };
  parts.plans.tick();
  const rows = () => srv.db.prepare('SELECT state, next_at AS nextAt, problem FROM assignment_plans ORDER BY id').all();
  assert.deepEqual(rows().map(({ state, problem }) => [state, problem]), plans.map(() => ['on', null]), 'ocupado no es un fallo');
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), 3);
  parts.plans.tick();
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), 4, 'en el siguiente repaso sale el que faltaba');
  // Y si esa tanda ya la mandó el otro, se pasa a la siguiente
  srv.db.prepare("UPDATE assignment_plans SET next_at = '2027-01-11 14:00', prepared = NULL WHERE id = ?").run(plans[0].id);
  parts.plans.tick();
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), 4);
  assert.deepEqual(rows().map(({ state, nextAt }) => [state, nextAt]), plans.map(() => ['on', '2027-01-18 14:00']));
});

test('borrar los deberes no hace que el Repaso diga cómo eran sus preguntas', async (t) => {
  const { srv, klass, client, send } = await setup(t, { people: 2 }), [ana] = klass.students;
  const one = await send([stop()], { tailored: true });
  srv.advanceTime(11_000);
  await answerAll(srv, ana, await startTask(ana, one.stops[0]), { right: () => false });
  const levels = async () => ok(await ana.client.get('/api/review')).questions?.map((q) => q.difficulty ?? q.d ?? null) ?? [];
  const before = await levels();
  ok(await client.delete(`${API}/${one.id}`));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignment_tasks').pluck().get(), 0);
  assert.deepEqual(await levels(), before);
  const ids = srv.db.prepare('SELECT question_id AS id FROM wrong_answers WHERE user_id = ?').all(ana.id);
  assert.ok(ids.length > 0);
  assert.equal(Object.keys(srv.services.assignments.parts.play.hushed(ana.id, ids)).length, ids.length);
});

test('dos globos por semana, también si se borran los deberes entre medias', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2027-01-11T17:00:00Z');
  srv.services.control.update(null, { globe: true });
  const klass = await newClass(srv, { people: 9 }), { goal } = srv.services.assignments.parts, [ana] = klass.students, got = [];
  for (let day = 0; day < 4; day += 1) {
    const homework = putAssignment(srv, klass, { tasks: [QUESTIONS], goal: true, goalNeed: 7 }), before = coins(srv, ana);
    for (const who of klass.students) finishAll(srv, homework, who);
    srv.advanceDays(1);
    goal.tick(dayIn(srv));
    got.push(coins(srv, ana) - before);
    ok(await klass.teacher.client.delete(`${API}/${homework.id}`));
  }
  assert.deepEqual(got, [40, 40, 0, 0]);
});

test('las preguntas elegidas a mano pagan por lo que son', async (t) => {
  const { srv, klass, client, recipe, post } = await setup(t, { people: 2 }), [ana, leo] = klass.students;
  const { pack } = ok(await client.post('/api/custom-packs', { name: 'Di que sí' })), packId = `custom:${pack.id}`;
  ok(await client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: Array.from({ length: 10 }, (_, i) => ({ t: 'truefalse', d: 1, q: `Di que sí, la número ${i + 1}.`, a: true })) }));
  const ids = ok(await client.get(`${API}/questions?groupId=${klass.group.id}&packIds=${packId}`)).questions.map(({ id }) => id);
  const picked = (difficulty) => post(recipe([{ kind: 'questions', packIds: [packId], count: ids.length, difficulty: [difficulty], fixed: ids }], { audience: { kind: 'some', userIds: [difficulty === 4 ? ana.id : leo.id], subgroupIds: [] } }));
  const [hard, easy] = [ok(await picked(4), 201).assignments[0], ok(await picked(1), 201).assignments[0]];
  srv.advanceTime(11_000);
  const rewards = [];
  for (const [who, one] of [[ana, hard], [leo, easy]]) rewards.push((await play(srv, who, one.stops[0])).summary.assignment);
  assert.deepEqual([rewards[0].coins, rewards[0].xp], [rewards[1].coins, rewards[1].xp], 'poner «Experto» a preguntas de verdadero o falso no paga más');
});

test('la experiencia de los deberes tiene tope al día, y al pasarlo se sigue jugando igual', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  atHour(srv, 17);
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, { play: game } = srv.services.assignments.parts, start = xp(srv, ana);
  for (let i = 0; i < 5; i += 1) game.pay(ana.id, { xp: ASSIGNMENTS.xpPerDay / 4 }, 'homework');
  assert.equal(xp(srv, ana) - start, ASSIGNMENTS.xpPerDay);
  const homework = putAssignment(srv, klass, { tasks: [QUESTIONS] }), { assignment } = (await play(srv, ana, homework.tasks.questions)).summary;
  assert.deepEqual([assignment.xp, assignment.right, assignment.chest], [0, 5, 'wood']);
  srv.advanceDays(1);
  const other = putAssignment(srv, klass, { tasks: [QUESTIONS] });
  assert.ok((await play(srv, ana, other.tasks.questions)).summary.assignment.xp > 0);
});

test('retirar a la vez dos envíos distintos no los junta', async (t) => {
  const { srv, client, send } = await setup(t), one = await send([stop()], { title: 'Uno' }), two = await send([stop({ packIds: ['beta'] })], { title: 'Dos' });
  const res = await client.post(`${API}/withdraw`, { ids: [one.id, two.id] });
  assert.ok(res.status >= 400 && res.status < 500, JSON.stringify(res.body));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), 2, 'no se pierde ninguno');
});

test('borrar la cuenta de un alumno lo quita también de lo mandado y lo guardado de sus docentes', async (t) => {
  const { srv, klass, client, send, recipe } = await setup(t), [ana, leo] = klass.students, more = { audience: { kind: 'some', userIds: [ana.id, leo.id], subgroupIds: [] } };
  await send([stop()], { ...more, tailored: true, people: { [ana.id]: { shift: -1 } } });
  ok(await client.post(`${API}/plans`, { kind: 'draft', auto: false, recipe: recipe([stop()], more) }));
  srv.services.accountData.deleteUser(ana.id);
  const texts = [...srv.db.prepare('SELECT recipe FROM assignments').pluck().all(), ...srv.db.prepare('SELECT recipe FROM assignment_plans').pluck().all()].map((text) => JSON.parse(text));
  for (const { audience, people = {} } of texts) assert.deepEqual([audience.userIds, Object.keys(people)], [[leo.id], []]);
});

test('un guardado con alguien que ya no está se abre sin esa persona y lo dice', async (t) => {
  const { klass, client, recipe, srv } = await setup(t), [ana, leo] = klass.students;
  const { plan } = ok(await client.post(`${API}/plans`, { kind: 'draft', auto: false, recipe: recipe([stop()], { audience: { kind: 'some', userIds: [ana.id, leo.id], subgroupIds: [] } }) }));
  srv.db.prepare('DELETE FROM class_group_members WHERE user_id = ?').run(ana.id);
  const now = ok(await client.get(`${API}/plans?groupId=${klass.group.id}`)).plans.find(({ id }) => id === plan.id);
  assert.deepEqual([now.recipe.audience.userIds, now.left], [[leo.id], 1]);
});

test('un título que no se ve es como no poner título, y ninguno le da la vuelta a lo demás', async (t) => {
  const { send } = await setup(t);
  for (const blank of ['\u2800\u2800', '\u3164', '\u00ad\u00ad']) assert.equal((await send([stop()], { title: blank })).title, 'Asignatura alfa');
  assert.equal((await send([stop()], { title: 'Mates \u202Eodreba' })).title, 'Mates odreba');
});

test('si el reloj del servidor vuelve atrás no hay otro cofre', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  atHour(srv, 17);
  const klass = await newClass(srv, { people: 1 }), [ana] = klass.students, chests = [];
  for (const step of [0, 1, -1]) {
    srv.advanceDays(step);
    const homework = putAssignment(srv, klass, { tasks: [QUESTIONS] });
    await play(srv, ana, homework.tasks.questions);
    chests.push(personRow(srv, homework, ana).chest);
  }
  assert.deepEqual(chests.map((chest) => chest === 'wood'), [true, true, false]);
});

test('dos con el mismo nombre llevan su día una sola vez, y con el mes', async (t) => {
  const { srv, klass } = await setup(t, { people: 1, now: '2027-03-01T17:00:00Z' }), [ana] = klass.students;
  for (const dueDay of ['2027-02-05', '2027-03-05']) putAssignment(srv, klass, { tasks: [QUESTIONS], title: 'Mates', dueDay });
  assert.deepEqual((await agenda(ana)).cards.map(({ title }) => title).sort(), ['Mates (del 5 de febrero)', 'Mates (del 5 de marzo)']);
});

test('buscar como habla un docente', async (t) => {
  const { client, klass } = await setup(t), found = async (q) => ok(await client.get(`${API}/questions?groupId=${klass.group.id}&q=${encodeURIComponent(q)}`)).total;
  assert.ok(await found('asignatura alfa') > 10, 'por el nombre de la asignatura');
  assert.equal(await found('xilófono volador'), 0);
});

test('«Sus fallos» dice a cuántas personas les saldrán los suyos', async (t) => {
  const { srv, klass, client } = await setup(t), [ana] = klass.students;
  const look = async () => { const [{ own, people }] = ok(await client.post(`${API}/preview`, { recipe: { groupIds: [klass.group.id], due: { day: dayIn(srv, 5) }, tasks: [{ kind: 'mistakes', packIds: ['alfa'], count: 5 }] } })).tasks; return [own, people]; };
  assert.deepEqual(await look(), [0, 3]);
  const homework = putAssignment(srv, klass, { tasks: [QUESTIONS] });
  await play(srv, ana, homework.tasks.questions, { right: () => false });
  assert.deepEqual(await look(), [1, 3]);
});
