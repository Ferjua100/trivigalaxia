// Deberes nuevos: la lista cerrada de campos (docs/DEBERES.md §3.3 y §21, 17). Recorre TODAS las respuestas de alumno del ejemplo de la API y
// falla si aparece un campo que no está en publicAssignment(). También que haya un ejemplo por ruta y ninguno de más, quién puede llamar a cada
// una (§7) y que escribir gasta UNA del límite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { publicAssignment } from '../../shared/assignments.js';
import { startTestServer } from '../helpers.js';
import { example, hiddenKeys, newClass, putAssignment, putPlan, putSubgroup, unlisted } from '../deberes-kit.js';

/** [nombre, cuerpo] de todo lo que en el ejemplo recibe un alumno. */
function studentBodies(api) {
  return [
    ...Object.entries(api.routes).filter(([route]) => route.includes('/assignments/mine')).map(([route, { body }]) => [route, body]),
    ...Object.entries(api.student).map(([name, { body }]) => [name, body]),
    ...Object.entries(api.unnoticed).flatMap(([who, bodies]) => Object.entries(bodies).map(([name, body]) => [`${who}: ${name}`, body])),
  ];
}

test('nada de lo que recibe un alumno lleva un campo que no esté en la lista', () => {
  const bodies = studentBodies(example());
  assert.ok(bodies.length >= 40, `solo ${bodies.length}`);
  for (const [name, body] of bodies) {
    assert.deepEqual(unlisted(body), [], name);
    assert.deepEqual(publicAssignment(body), body, name);
    assert.deepEqual(hiddenKeys(body), [], name);
  }
});

test('y si se cuela uno, se nota: en la raíz, dentro de una lista o muy adentro', () => {
  const spoil = (name, change) => { const { body } = example().student[name] ?? example().routes[name]; change(body); return unlisted(body); };
  assert.deepEqual(spoil('GET /assignments/mine', (body) => { body.tailored = true; }), ['tailored']);
  assert.deepEqual(spoil('GET /assignments/mine', (body) => { body.cards[0].stops[1].pay = 2; }), ['cards[0].stops[1].pay']);
  assert.deepEqual(spoil('GET /assignments/mine', (body) => { body.globes[0].need = 18; }), ['globes[0].need']);
  assert.deepEqual(spoil('POST /games (preguntas)', (body) => { body.question.d = 1; }), ['question.d']);
  assert.deepEqual(spoil('POST /games/current/answer (final)', (body) => { body.summary.answers[3].d = 1; body.summary.finalDifficulty = 1; }).sort(), ['summary.answers[3].d', 'summary.finalDifficulty']);
  assert.deepEqual(spoil('POST /crosswords/plays', (body) => { body.board.stars = 3; }), ['board.stars']);
  assert.deepEqual(hiddenKeys({ cards: [{ stops: [{ pay: 2 }] }] }), ['cards.0.stops.0.pay']);
});

test('ningún ejemplo de alumno enseña palabras que señalan', () => {
  for (const [name, body] of studentBodies(example())) {
    const text = JSON.stringify(body, (key, value) => (key === 'homework' ? undefined : value));
    assert.doesNotMatch(text, /a medida|refuerzo|dificultad|porcentaje|fuera de plazo|\bnota\b|ProfeEjemplo|LeoEjemplo/i, name);
  }
});

test('hay un ejemplo por ruta y ninguno de más; y en resultados no sale nadie', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const found = [];
  for (const file of ['teacher', 'report', 'student']) {
    const { path, router } = (await import(`../../server/routes/assignments-${file}.js`)).default(srv.ctx);
    assert.equal(path, '/assignments');
    for (const layer of router.stack) {
      assert.ok(layer.route, `${file}: un router.use contaría cada petición tres veces (§7)`);
      const [method] = Object.keys(layer.route.methods);
      found.push(`${method.toUpperCase()} /assignments${layer.route.path.replaceAll('(\\d+)', '').replace(/\/$/, '')}`);
    }
  }
  assert.equal(new Set(found).size, found.length, 'la misma ruta en dos archivos');
  const { routes } = example();
  assert.deepEqual(Object.keys(routes).sort(), found.sort());

  // §21, 15: en la primera pintura de resultados, ni un alias, avatar ni userId
  const people = routes['GET /assignments/:id/people'].body.people, first = JSON.stringify(routes['GET /assignments/:id'].body);
  assert.doesNotMatch(first, /"(userId|alias|username|avatar)"/);
  for (const { alias, username } of people) assert.ok(!new RegExp(`\\b(${alias}|${username})\\b`).test(first), alias);
});

/** Una petición que llega hasta el permiso de cada ruta: números de verdad en la dirección y cuerpos con lo justo. */
function requestFor(route, { group, homework, plan, subgroup, student }) {
  const [method, path] = route.split(' ');
  const id = path.includes('/plans/') ? plan : path.includes('/subgroups/') ? subgroup : homework;
  const url = `/api${path.replace(':groupId', group).replace(':userId', student).replace(':id', id)}`, query = (method === 'GET' || route === 'DELETE /assignments') && /(start|questions|assignments|not-yet|plans|idle)$/.test(path) ? `?groupId=${group}` : '';
  const recipe = { v: 1, groupIds: [group], audience: { kind: 'class' }, tasks: [] };
  const body = { recipe, requestId: 'toque-de-prueba', ids: path.endsWith('/withdraw') ? [homework] : ['alfa-1-001'], on: true, groupId: group, userId: student, shift: 0, dueDay: null, question: {}, id: 'new:31', kind: 'kept', name: 'Luna', userIds: [], text: '', days: [], off: [] };
  return (client) => client[method.toLowerCase()](url + query, method === 'GET' ? undefined : body);
}
async function school(srv) {
  const klass = await newClass(srv, { people: 1 }), homework = putAssignment(srv, klass);
  return { klass, ids: { group: klass.group.id, homework: homework.id, plan: putPlan(srv, klass), subgroup: putSubgroup(srv, klass, klass.students), student: klass.students[0].id } };
}

test('cada cual a lo suyo: la ruta de otro contesta 403 o 404, y sin sesión 401', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const { klass, ids } = await school(srv), [ana] = klass.students, other = await srv.registerUser({ teacher: true }), stranger = await srv.registerUser();
  const shared = /start$|own-question$|holidays$|questions$|\/plans$|\/words(\/preview)?$/;                    // de docente, y sin nada de nadie en la dirección
  for (const route of Object.keys(example().routes)) {
    const call = requestFor(route, ids), mine = route.includes('/assignments/mine');
    assert.equal((await call(srv.client())).status, 401, route);
    if (!mine) {
      const asStudent = await call(ana.client);
      assert.deepEqual([asStudent.status, asStudent.body.error.code], [403, 'teacher_required'], `${route}, como alumna`);
      const asOther = await call(other.client);
      if (!shared.test(route)) assert.equal(asOther.status, 404, `${route}, como otro docente: ${asOther.text}`);
    } else {
      const asTeacher = await call(klass.teacher.client);
      assert.deepEqual([asTeacher.status, asTeacher.body.error.code], [403, 'student_required'], `${route}, como docente`);
      if (!route.includes(':id')) continue;
      const [foreign, invented] = [await call(stranger.client), await requestFor(route, { ...ids, homework: 999_999 })(ana.client)];
      assert.equal(foreign.status, 404, `${route}, sin ser suyos`);
      assert.deepEqual(foreign.body, invented.body, 'los de otra persona contestan lo mismo que un número inventado');
    }
  }
  // un docente con la clase de otro en la receta, y unos deberes que aún no han salido o que «no hace falta que haga»
  assert.equal((await requestFor('POST /assignments/plans', ids)(other.client)).status, 404);
  const [hidden, excused] = [putAssignment(srv, klass, { hidden: true }), putAssignment(srv, klass)];
  srv.db.prepare('UPDATE assignment_people SET excused_at = 1 WHERE assignment_id = ?').run(excused.id);
  for (const { id } of [hidden, excused]) assert.equal((await ana.client.get(`/api/assignments/mine/${id}`)).status, 404);
  assert.equal((await ana.client.get('/api/assignments/mine/abc')).body.error.code, 'not_found', 'los :id solo casan con números');
});

test('una petición que escribe gasta UNA del límite de siempre, y leer no gasta', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: {} } });
  t.after(() => srv.close());
  const { klass, ids } = await school(srv), max = 120;
  const left = (bucket, who, top) => srv.ctx.limiter.peek(bucket, who.id, { max: top }).remaining;
  for (const route of Object.keys(example().routes)) {
    const who = route.includes('/assignments/mine') ? klass.students[0] : klass.teacher, before = [left('groups-write', who, max), left('assignments-search', who, 60)];
    await requestFor(route, ids)(who.client);
    const spent = [before[0] - left('groups-write', who, max), before[1] - left('assignments-search', who, 60)];
    assert.deepEqual(spent, route.startsWith('GET ') ? [0, route.endsWith('/questions') ? 1 : 0] : [1, 0], route);
  }
});
