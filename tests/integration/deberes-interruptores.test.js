// «Deberes que salen solos» y «El globo de la clase»: dos interruptores del Panel del profe que salen apagados (docs/DEBERES.md §11.1 y §12, docs/CONTROL.md §1.2).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { dayIn, finishAll, newClass, putAssignment, putPlan } from '../deberes-kit.js';
import { agenda, atHour } from '../deberes-jugar.js';

const API = '/api/assignments';
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const stop = (more = {}) => ({ kind: 'questions', packIds: ['alfa'], count: 10, ...more });
const coins = (srv, who) => srv.services.users.getWallet(who.id).coins;

/** Domingo 10 de enero de 2027, 18:00 de España. */
async function setup(t, { people = 3 } = {}) {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  srv.setNow('2027-01-10T17:00:00Z');
  const klass = await newClass(srv, { people }), { client } = klass.teacher, { parts } = srv.services.assignments, { group } = klass;
  const panel = async (body) => ok(await client.patch('/api/teacher/control', body)), at = (iso) => { srv.setNow(iso); parts.plans.tick(); };
  const program = (more = {}) => client.post(`${API}/plans`, { kind: 'schedule', repeat: 'week', days: [1], at: '14:00', recipe: { groupIds: [group.id], due: { weekday: 5 }, tasks: [stop()] }, ...more });
  const days = () => srv.db.prepare('SELECT plan_day FROM assignments ORDER BY id').pluck().all(), rows = () => srv.db.prepare('SELECT id, state, next_at AS nextAt, problem FROM assignment_plans ORDER BY id').all();
  return { srv, klass, client, parts, group, panel, at, program, days, rows };
}

test('recién publicado los dos están apagados: ni se ve ni corre nada, y lo demás de los deberes va igual', async (t) => {
  const { srv, klass, client, group, program, at, days } = await setup(t, { people: 12 }), [ana] = klass.students;
  const me = ok(await ana.client.get('/api/me')).control;
  assert.deepEqual([me.plansOn, me.globeOn], [false, false]);
  const refused = await program();
  assert.deepEqual([refused.status, refused.body.error.details?.reason ?? refused.body.error.code], [403, 'plans_off']);
  assert.match(refused.body.error.message, /Panel del profe/, 'al docente se le dice dónde se enciende');
  // Uno que ya estuviera en la base ni sale ni se ve
  putPlan(srv, klass, { recipe: { groupIds: [group.id], audience: { kind: 'class' }, due: { weekday: 5 }, tasks: [stop()] }, repeat: 'week', days: '1', at_time: '14:00', next_at: '2027-01-11 14:00', until_day: '2027-06-20' });
  at('2027-01-11T13:00:20Z');
  assert.deepEqual(days(), []);
  const seen = ok(await client.get(`${API}?groupId=${group.id}`));
  assert.deepEqual([seen.plans, seen.globe], [[], null]);
  // Mandar, hacerlos, guardar y los borradores: como siempre
  const sent = ok(await client.post(API, { recipe: { groupIds: [group.id], due: { day: dayIn(srv, 4) }, tasks: [stop()] }, requestId: 'uno-corriente' }), 201).assignments[0];
  assert.equal(srv.db.prepare('SELECT goal FROM assignment_batches').pluck().get(), 0, 'lo mandado con el globo apagado no lleva globo');
  ok(await client.post(`${API}/plans`, { kind: 'kept', recipe: { groupIds: [group.id], tasks: [stop()] }, title: 'Para otro día' }));
  srv.advanceTime(11_000);
  const mine = await agenda(ana);
  assert.deepEqual([mine.cards.map(({ id }) => id), mine.globes], [[sent.id], []]);
});

test('apagar con programados los para sin perderlos; al encender, ninguno atrasado de golpe', async (t) => {
  const { client, group, panel, program, at, days, rows, srv } = await setup(t);
  assert.deepEqual(await panel({ plans: true }).then(({ plans, globe }) => [plans, globe]), [true, false], 'cada uno va por su lado');
  const week = ok(await program()).plan, once = ok(await program({ repeat: 'once', days: [3] })).plan;
  at('2027-01-11T13:00:20Z');
  assert.deepEqual(days(), ['2027-01-11']);
  await panel({ plans: false });
  for (const day of ['13', '18', '25']) at(`2027-01-${day}T13:00:20Z`);
  assert.deepEqual(days(), ['2027-01-11'], 'apagado no sale nada');
  assert.deepEqual(ok(await client.get(`${API}?groupId=${group.id}`)).plans, [], 'ni se ve');
  assert.deepEqual(rows().map(({ id }) => id), [week.id, once.id], 'pero siguen guardados');
  assert.equal((await client.patch(`${API}/plans/${week.id}`, { paused: true })).status, 403);

  srv.setNow('2027-01-27T09:00:00Z');
  await panel({ plans: true });
  at('2027-01-27T09:00:40Z');
  assert.deepEqual(days(), ['2027-01-11'], 'ni el 13, ni el 18, ni el 25');
  const plans = ok(await client.get(`${API}?groupId=${group.id}`)).plans, [weekly, single] = [week.id, once.id].map((id) => plans.find((plan) => plan.id === id));
  assert.deepEqual([weekly.state, weekly.nextAt], ['on', '2027-02-01 14:00']);
  assert.deepEqual([single.state, single.problem.code], ['stuck', 'switched_off']);
  assert.match(single.problem.text, /están parados/);
  at('2027-02-01T13:00:20Z');
  assert.deepEqual(days(), ['2027-01-11', '2027-02-01']);
});

test('apagado y encendido entre medias, o el servidor caído justo al encender: tampoco sale lo atrasado', async (t) => {
  const { srv, panel, program, at, days } = await setup(t);
  await panel({ plans: true });
  ok(await program());
  await panel({ plans: false });
  srv.setNow('2027-01-11T15:00:00Z');                              // el lunes a las 16:00: el de las 14:00 pasó con el interruptor apagado
  // El interruptor cambia, pero quien tenía que moverlos se cae: se queda en la base como estaba
  const before = srv.db.prepare('SELECT * FROM assignment_plans').get();
  await panel({ plans: true });
  srv.db.prepare('UPDATE assignment_plans SET next_at = ?, prepared = ?, state = ? WHERE id = ?').run(before.next_at, before.prepared, 'on', before.id);
  at('2027-01-11T15:00:30Z');
  assert.deepEqual(days(), []);
  at('2027-01-18T13:00:20Z');
  assert.deepEqual(days(), ['2027-01-18']);
});

test('el globo: encenderlo lo enseña, apagarlo a medias lo esconde y no paga; lo ya cobrado se queda', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  atHour(srv, 17);
  const klass = await newClass(srv, { people: 12 }), { students } = klass, { goal } = srv.services.assignments.parts, control = (globe) => srv.services.control.update(null, { globe });
  const night = () => { srv.advanceDays(1); goal.tick(dayIn(srv)); }, seen = async () => (await agenda(students[0])).globes;
  control(true);
  const first = putAssignment(srv, klass, { tasks: [stop()], goal: true, goalNeed: 9 });
  for (const who of students.slice(0, 9)) finishAll(srv, first, who);
  const quiet = students.slice(1), wallets = quiet.map((who) => coins(srv, who));
  night();
  const paid = quiet.map((who, i) => coins(srv, who) - wallets[i]);
  assert.ok(paid.every((n) => n === paid[0] && n > 0));
  const half = putAssignment(srv, klass, { tasks: [stop()], goal: true, goalNeed: 9 });
  for (const who of students.slice(0, 5)) finishAll(srv, half, who);
  night();
  assert.equal((await seen())[0].stage > 0, true);

  control(false);
  for (const who of students.slice(5, 9)) finishAll(srv, half, who);
  night(); night();
  const { globes, notice } = await agenda(students[0]);
  assert.deepEqual([globes, notice?.kind === 'globe'], [[], false]);
  assert.deepEqual(quiet.map((who, i) => coins(srv, who) - wallets[i]), paid, 'ni se paga más ni se quita lo cobrado');
  control(true);
  assert.equal((await seen())[0].flown, 1, 'vuelve donde estaba');
});
