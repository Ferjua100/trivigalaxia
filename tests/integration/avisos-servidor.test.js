// «Esta pregunta está mal» por la API (docs/AVISOS.md §4): avisar, topes, interruptor, lo que ve y hace el profe, cada error y quien intenta colarse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_LIMITS, REPORT_TEXTS, reportsText } from '../../shared/question-reports.js';
import { answerText, rightAnswer } from '../../shared/formats.js';
import { conflict, fails, ok, report, revNow, setup, teacherApi } from '../avisos-kit.js';
import { newPack } from '../paquetes-kit.js';
import { newClass } from '../deberes-kit.js';
import { sendAnswer, startGame } from '../solo-kit.js';

// ───────────────────────── avisar ─────────────────────────

test('avisar: una vez por persona y pregunta, sin devolver nada de la pregunta', async (t) => {
  const { srv, pupil, teacher, panel, one } = await setup(t), q = one('multiple');
  const first = await report(pupil, q.id);
  assert.deepEqual([first.status, first.body], [200, { ok: true, already: false }]);
  assert.deepEqual((await ok(report(pupil, q.id, 'otra'))), { ok: true, already: true });
  assert.deepEqual((await ok(report(teacher, q.id, 'no-entiendo'))), { ok: true, already: false });
  const { reports } = await panel.item(q.id);
  assert.deepEqual([reports.open, reports.reasons], [2, { 'respuesta-mal': 1, 'no-entiendo': 1 }], 'el segundo aviso de la misma persona no cambia el motivo');
  // Ya vista por el profe, la misma persona no la reabre; si la pregunta cambia, sí puede.
  await ok(panel.fine(q.id));
  assert.equal((await ok(report(pupil, q.id))).already, true);
  assert.equal((await panel.item(q.id)).reports.open, 0);
  await ok(panel.edit(q.id, { x: 'Una explicación nueva.' }));
  assert.equal((await ok(report(pupil, q.id, 'otra', revNow(srv, q.id)))).already, false);
  const again = (await panel.item(q.id)).reports;
  assert.deepEqual([again.open, again.before, again.reasons], [1, 1, { otra: 1 }]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM question_reports').pluck().get(), 2);
});

test('quien aún ve la de antes no reabre la ya arreglada, y puede avisar de la nueva', async (t) => {
  const { srv, pupil, panel, one } = await setup(t), leo = await srv.registerUser(), mia = await srv.registerUser(), q = one('multiple'), open = async () => (await panel.item(q.id)).reports.open;
  await ok(report(pupil, q.id));
  await ok(panel.edit(q.id, { a: (q.a + 1) % 4 }));
  const first = revNow(srv, q.id);
  assert.match(first, /^[0-9a-f]{12}$/);
  // Unos deberes ya mandados, o una partida empezada: la publicada, sin marca.
  for (const already of [false, true]) assert.equal((await ok(report(leo, q.id))).already, already);
  assert.deepEqual([await open(), srv.services.questionReports.pendingCount(srv.db.prepare('SELECT id FROM users WHERE is_teacher = 1').pluck().get())], [0, 0]);
  assert.equal((await ok(report(leo, q.id, 'otra', first))).already, false, 'de la nueva sí');
  assert.equal(await open(), 1);
  assert.equal((await ok(report(leo, q.id))).already, true, 'y volver a la de antes no lo quita');
  assert.equal(await open(), 1);
  // Otro cambio: la primera versión del profe también es ya de antes. Si no se sabe cuál vio, cuenta.
  await ok(panel.edit(q.id, { x: 'Una explicación nueva.' }));
  await ok(report(mia, q.id, 'otra', first)); assert.equal(await open(), 0);
  await ok(report(pupil, q.id, 'otra', '?')); assert.equal(await open(), 1);
  // Apagada: ya se sabe. Al encenderla se puede avisar.
  await ok(panel.off(q.id));
  await ok(report(mia, q.id, 'otra', revNow(srv, q.id))); assert.equal(await open(), 0);
  await ok(panel.off(q.id, false));
  await ok(report(mia, q.id, 'otra', revNow(srv, q.id))); assert.equal(await open(), 1);
  assert.equal((await fails(pupil.client.post('/api/question-reports', { questionId: q.id, reason: 'otra', rev: 7 }), 400, 'validation')).details.field, 'rev');
});

test('la versión que se ha visto viaja solo con la solución, y solo si no es la publicada', async (t) => {
  const { srv, pupil, panel } = await setup(t), { packs, questions } = srv.services;
  let { question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  const plain = await ok(sendAnswer(pupil.client, question, true));
  assert.ok(!('reportRev' in plain.result) && !('reportId' in plain.result));
  // Todas, tal como salen de la base o de unos deberes, tienen la marca de la publicada; las cambiadas, la suya.
  for (const q of packs.get('alfa').questions) assert.deepEqual(questions.reportFields(JSON.parse(JSON.stringify({ ...q, d: 1, real: q.d, hushed: true }))), {}, q.id);
  for (const q of packs.get('alfa').questions.filter(({ d }) => d === 1)) await ok(panel.edit(q.id, { x: 'Una explicación nueva.' }));
  await ok(pupil.client.post('/api/games/current/abandon'));
  ({ question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 }));
  assert.ok(!JSON.stringify(question).includes('report'));
  const { result } = await ok(sendAnswer(pupil.client, question, true));
  assert.equal(result.reportRev, revNow(srv, question.id));
  assert.equal(questions.reportFields({ ...packs.published()[0].questions.find((q) => q.t === 'match'), l: ['a'] }).reportRev, '?', 'un minijuego con solo algunas parejas');
});

test('avisar: cada error, con su motivo', async (t) => {
  const { srv, pupil, teacher, panel, one } = await setup(t), { id } = one('multiple');
  await fails(srv.client().post('/api/question-reports', { questionId: id, reason: 'otra' }), 401, 'unauthorized');
  for (const [body, field] of [[{ reason: 'otra' }, 'questionId'], [{ questionId: '', reason: 'otra' }, 'questionId'], [{ questionId: 7, reason: 'otra' }, 'questionId'], [{ questionId: 'a'.repeat(81), reason: 'otra' }, 'questionId'], [{ questionId: id }, 'reason'], [{ questionId: id, reason: 'porque sí' }, 'reason']]) {
    assert.equal((await fails(pupil.client.post('/api/question-reports', body), 400, 'validation')).details.field, field);
  }
  for (const gone of ['alfa-1-999', '__proto__']) await fails(report(pupil, gone), 404, 'not_found');

  await ok(teacher.client.patch('/api/teacher/control', { reports: false }));
  const off = await fails(report(pupil, id), 403, 'locked');
  assert.deepEqual([off.details.reason, off.message], ['reports_off', REPORT_TEXTS.off]);
  await fails(report(pupil, 'alfa-1-999'), 403, 'locked');
  assert.equal((await ok(report(teacher, id))).already, false, 'el profe sigue pudiendo');
  assert.equal((await panel.list()).on, false);
  assert.equal((await panel.list()).counts.open, 1, 'los avisos que había se quedan');
  await ok(panel.edit(id, { x: 'Una explicación nueva.' }));
  await ok(panel.off(id));
});

test('tope del día: el que ya había avisado no choca, el profe no tiene y mañana se puede otra vez', async (t) => {
  const { srv, pupil, teacher, one } = await setup(t), ids = Array.from({ length: REPORT_LIMITS.perDay + 1 }, (_, i) => one('multiple', 1, i).id);
  for (const id of ids.slice(0, -1)) await ok(report(pupil, id));
  const full = await fails(report(pupil, ids.at(-1)), 429, 'rate_limited');
  assert.deepEqual([full.details.reason, full.message], ['daily_limit', REPORT_TEXTS.limit]);
  assert.equal((await ok(report(pupil, ids[0]))).already, true);
  for (const id of ids) await ok(report(teacher, id));
  srv.advanceDays(1);
  assert.equal((await ok(report(pupil, ids.at(-1)))).already, false);
});

test('demasiadas peticiones por minuto, y lo que está mal se sigue diciendo con su motivo', async (t) => {
  const { pupil, one } = await setup(t, { rateLimits: true }), { id } = one('multiple');
  for (let i = 0; i < REPORT_LIMITS.perMinute; i += 1) await ok(report(pupil, id));
  const error = await fails(report(pupil, id), 429, 'rate_limited');
  assert.equal(error.details.reason, undefined);
  assert.ok(error.details.retryAfterSeconds > 0);
  await fails(report(pupil, 'alfa-1-999'), 404, 'not_found');
});

// ───────────────────────── interruptor y número ─────────────────────────

test('interruptor y número en el Panel: en vivo para todos, y a la alumna no se le dice nada', async (t) => {
  const { srv, pupil, teacher, one, panel } = await setup(t), get = (who) => ok(who.client.get('/api/me'));
  assert.equal((await get(pupil)).control.reportsOff, false);
  assert.equal((await ok(teacher.client.get('/api/teacher/control'))).reports, true);
  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  assert.equal((await ok(teacher.client.patch('/api/teacher/control', { reports: false }))).reports, false);
  assert.equal((await ws.waitFor('control_changed')).control.reportsOff, true);
  await fails(teacher.client.patch('/api/teacher/control', { reports: 'no' }), 400, 'validation');
  await ok(teacher.client.patch('/api/teacher/control', { reports: true }));
  assert.equal((await ws.waitFor('control_changed')).control.reportsOff, false);

  assert.deepEqual([(await get(teacher)).notices.questionReports, (await get(pupil)).notices.questionReports], [0, null]);
  await ok(report(pupil, one('multiple').id)); await ok(report(teacher, one('multiple').id)); await ok(report(pupil, one('truefalse').id));
  assert.deepEqual([(await get(teacher)).notices.questionReports, (await get(pupil)).notices.questionReports], [2, null], 'cuenta preguntas, no avisos');
  ws.drain();
  await ok(panel.fine(one('multiple').id));
  await ok(panel.edit(one('truefalse').id, { x: 'Una explicación nueva.' }));
  assert.equal((await get(teacher)).notices.questionReports, 0);
  assert.deepEqual(ws.messages.filter(({ t: type }) => /report|question/.test(type)), []);
});

// ───────────────────────── lo que ve el profe ─────────────────────────

test('la lista: por mirar, de más a menos avisos, con quién y por qué; y las editadas y apagadas, por fecha', async (t) => {
  const { srv, panel, one, teacher } = await setup(t), klass = await newClass(srv, { people: 3, teacher }), [ana, leo, nora] = klass.students;
  const [popular, late, early] = [one('multiple'), one('write', 2), one('tap', 3)];
  await ok(report(ana, early.id)); srv.advanceTime(1000);
  for (const who of [ana, leo, nora]) await ok(report(who, popular.id, who === ana ? 'otra' : 'respuesta-mal'));
  srv.advanceTime(1000);
  await ok(report(leo, late.id, 'no-entiendo'));
  const outsider = await srv.registerUser();
  await ok(report(outsider, popular.id));

  const open = await panel.list();
  assert.deepEqual([open.on, open.counts, open.next, open.items.map(({ id }) => id)], [true, { open: 3, fixed: 0 }, null, [popular.id, late.id, early.id]]);
  const [item, , tap] = open.items;
  assert.deepEqual(Object.keys(item), ['id', 'packId', 'packName', 'emoji', 'colors', 'style', 't', 'd', 'custom', 'editPath', 'state', 'stale', 'version', 'question', 'original', 'mine', 'editable', 'notes', 'zones', 'text', 'options', 'answer', 'explanation', 'reports', 'lastAt', 'changedAt', 'changedBy']);
  assert.deepEqual([item.packId, item.packName, item.custom, item.editPath, item.state, item.stale, item.original, item.mine, item.zones], ['alfa', 'Planeta alfa', false, null, 'original', false, null, null, null]);
  assert.deepEqual([item.text, item.options, item.answer, item.explanation], [popular.q, popular.o, popular.o[popular.a], popular.x]);
  assert.deepEqual([item.question.id, item.question.o, item.question.a, item.question.t, item.editable, item.notes], [popular.id, popular.o, popular.a, 'multiple', ['q', 'o', 'a', 'x'], []]);
  assert.deepEqual([item.reports.open, item.reports.reasons], [4, { otra: 1, 'respuesta-mal': 3 }]);
  assert.deepEqual(new Map(item.reports.people.map(({ username, alias }) => [username, alias])), new Map([[ana.username, 'Ana'], [leo.username, 'Leo'], [nora.username, 'Nora'], [outsider.username, null]]));
  assert.ok(!/"(?:userId|user_id)"/.test(JSON.stringify(open)), 'nunca va el id de nadie');
  assert.deepEqual([tap.zones.length, tap.zones[0], tap.answer], [11, { key: 'roca', n: 1, name: 'Roca' }, 'Roca']);
  // Otro profe ve los mismos avisos, pero no el nombre en clase de quien no es alumno suyo.
  const other = teacherApi(await srv.registerUser({ teacher: true }));
  assert.ok((await other.list()).items[0].reports.people.every(({ alias }) => alias === null));

  const text = reportsText(open.items);
  assert.ok(text.includes(popular.id) && text.includes('4 avisos') && ![ana, leo, nora].some(({ username }) => text.includes(username)));

  await ok(panel.edit(early.id, { q: 'Toca otro sitio de la prueba.' })); srv.advanceTime(1000);
  await ok(panel.off(popular.id));
  const fixed = await panel.list('fixed');
  assert.deepEqual([fixed.counts, fixed.items.map(({ id, state, changedBy }) => [id, state, changedBy])], [{ open: 1, fixed: 2 }, [[popular.id, 'off', teacher.username], [early.id, 'changed', teacher.username]]]);
  assert.deepEqual([fixed.items[0].reports.open, fixed.items[0].reports.before, fixed.items[0].reports.people], [0, 4, []]);
  assert.deepEqual([fixed.items[1].question.q, fixed.items[1].original.q], ['Toca otro sitio de la prueba.', early.q]);
  await fails(teacher.client.get('/api/teacher/questions?list=todas'), 400, 'validation');
  await fails(teacher.client.get('/api/teacher/questions?after=-1'), 400, 'validation');
});

test('500 avisos: por páginas, y en menos de 100 ms', async (t) => {
  const { srv, teacher, pupil } = await setup(t), now = srv.ctx.now();
  const people = [pupil.id, teacher.id]; for (let i = 0; i < 8; i += 1) people.push((await srv.registerUser()).id);
  const ids = srv.services.packs.get('beta').questions.slice(0, 120).map(({ id }) => id);
  const add = srv.db.prepare("INSERT INTO question_reports (user_id, question_id, pack_id, reason, content_hash, day, created_at) VALUES (?, ?, 'beta', 'otra', 'x', '2031-03-10', ?)");
  srv.db.transaction(() => { for (let i = 0; i < 500; i += 1) add.run(people[i % 10], ids[Math.floor(i / 10) + (i % 2 ? 0 : 60)], now + i); })();
  const get = async (after) => { const at = performance.now(), body = await ok(teacher.client.get(`/api/teacher/questions?after=${after}`)); return { ms: performance.now() - at, body }; };
  await get(0);
  const times = [], seen = [];
  for (let after = 0; after !== null;) { const { ms, body } = await get(after); times.push(ms); seen.push(...body.items.map(({ id }) => id)); assert.ok(body.items.length <= REPORT_LIMITS.listed); after = body.next; }
  assert.deepEqual([seen.length, new Set(seen).size], [100, 100]);
  assert.ok(Math.min(...times) < 100, `${times}`);
});

// ───────────────────────── editar, apagar, volver ─────────────────────────

test('editar los ocho tipos: se sirve y se corrige con la respuesta nueva', async (t) => {
  const { srv, panel, one, pupil } = await setup(t), { questions, packs } = srv.services, swap = (list) => [list[1], list[0], ...list.slice(2)];
  const changes = {
    multiple: (q) => ({ q: '¿Cuál es la buena de verdad?', o: ['Una', 'Dos', 'Tres', 'Cuatro'], a: (q.a + 1) % 4 }), truefalse: (q) => ({ a: !q.a }), match: (q) => ({ r: swap(q.r) }), order: (q) => ({ o: swap(q.o) }),
    write: () => ({ a: '77', unit: null, ok: ['78'] }), tap: () => ({ a: ['lago', 'vega'] }), clock: () => ({ a: ['4:00'] }), pay: () => ({ a: 640 }),
  };
  for (const [type, change] of Object.entries(changes)) {
    const old = one(type, 1), wanted = change(old), item = (await ok(panel.edit(old.id, wanted))).item;
    assert.equal(item.state, 'changed', type);
    const now = packs.get('alfa').questions.find(({ id }) => id === old.id);
    for (const [key, value] of Object.entries(wanted)) assert.deepEqual(now[key] ?? null, value, `${type}.${key}`);
    const { question, key } = questions.toPublicQuestion(now);
    const right = Array.isArray(key.correct) && type !== 'match' && type !== 'order' && type !== 'pay' ? key.correct[0] : key.correct;
    assert.equal(questions.checkAnswer(now, key, right).correct, true, type);
    assert.equal(item.answer, answerText(srv.services.maps.named(now), rightAnswer(now)));
    assert.ok(item.answer.length > 0);
    // Lo que valía antes ya no vale.
    const was = { multiple: () => key.order.indexOf(old.a), truefalse: () => old.a, write: () => old.a, tap: () => 1, clock: () => rightAnswer(old)[0], pay: () => rightAnswer(old) }[type]?.();
    if (was !== undefined) assert.equal(questions.checkAnswer(now, key, was).correct, false, type);
    assert.ok(!JSON.stringify(question).includes('"x"'));
  }
  assert.equal((await panel.list('fixed')).counts.fixed, 8);
  const game = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, formats: 9 });
  assert.ok(game.question);
});

test('una apagada y editada: guardar la enciende; encender conserva lo editado; volver a la original', async (t) => {
  const { panel, one, served, pupil } = await setup(t), q = one('multiple'), { id } = q;
  await ok(report(pupil, id));
  const off = (await ok(panel.off(id))).item;
  assert.deepEqual([off.state, off.reports.open, off.reports.before, served().has(id)], ['off', 0, 1, false]);
  const edited = (await ok(panel.edit(id, { x: 'Una explicación nueva.' }))).item;
  assert.deepEqual([edited.state, served().has(id)], ['changed', true]);
  const both = (await ok(panel.off(id))).item;
  assert.deepEqual([both.state, both.question.x, both.original.x], ['off', 'Una explicación nueva.', q.x]);
  assert.equal((await ok(panel.off(id, false))).item.state, 'changed');
  await ok(panel.edit(id, { q: '¿Cuál es la buena de verdad?' }));
  assert.equal((await panel.item(id)).question.x, 'Una explicación nueva.', 'lo que no se manda se queda como estaba');
  await ok(panel.off(id));
  const back = (await ok(panel.restore(id))).item;
  assert.deepEqual([back.state, back.question.q, back.question.x, back.original, back.changedAt, served().has(id)], ['original', q.q, q.x, null, null, true]);
  await ok(panel.edit(id, { x: 'Una explicación nueva.' }));
  assert.equal((await ok(panel.edit(id, { x: q.x }))).item.state, 'original', 'guardar justo lo publicado borra el cambio');
  assert.equal((await panel.list('fixed')).counts.fixed, 0);
});

test('dos profes a la vez, y repetir lo mismo', async (t) => {
  const { srv, panel, one } = await setup(t), other = teacherApi(await srv.registerUser({ teacher: true })), { id } = one('multiple');
  const { version } = await panel.item(id);
  await ok(panel.edit(id, { x: 'La del primer profe.' }, version));
  assert.equal((await ok(panel.edit(id, { x: 'La del primer profe.' }, version))).item.state, 'changed', 'la misma petición otra vez no choca');
  const { item } = await conflict(other.edit(id, { x: 'La del segundo profe.' }, version), 'changed_meanwhile');
  assert.equal(item.question.x, 'La del primer profe.');
  await conflict(other.off(id, true, version), 'changed_meanwhile');
  await conflict(other.restore(id, version), 'changed_meanwhile');
  await conflict(other.edit(id, { x: '' }, version), 'changed_meanwhile');
  await ok(other.edit(id, { x: 'La del segundo profe.' }, item.version));
  const last = (await ok(other.off(id))).item;
  assert.equal((await ok(panel.off(id, true, version))).item.state, 'off', 'ya estaba apagada');
  await conflict(panel.edit(id, { x: 'Otra más, la tercera.' }, item.version), 'changed_meanwhile');
  await ok(panel.restore(id, last.version));
  assert.equal((await ok(panel.restore(id, last.version))).item.state, 'original');
});

test('errores al escribir: en su campo y todos a la vez', async (t) => {
  const { teacher, panel, one } = await setup(t), q = one('multiple'), path = `/api/teacher/questions/${q.id}`, { version } = await panel.item(q.id);
  const { details } = await fails(panel.edit(q.id, { q: '', o: ['Uno', 'Dos', 'Tres', ''], a: 9, x: 'a'.repeat(181) }), 400, 'validation');
  assert.deepEqual(new Set(details.errors.map(({ field, index }) => `${field}${index ?? ''}`)), new Set(['q', 'o3', 'a', 'x']));
  assert.ok(details.errors.every(({ message }) => message) && details.field === details.errors[0].field);
  for (const [body, field] of [[{ change: {} }, 'version'], [{ version }, 'change'], [{ version, change: [] }, 'change'], [{ version, change: 'x' }, 'change']]) assert.equal((await fails(teacher.client.put(path, body), 400, 'validation')).details.field, field);
  assert.equal((await fails(teacher.client.put(`${path}/off`, { version }), 400, 'validation')).details.field, 'off');
  assert.equal((await fails(teacher.client.delete(`${path}/fix`), 400, 'validation')).details.field, 'version');
  await fails(teacher.client.get('/api/teacher/questions/alfa-1-999'), 404, 'not_found');
  await fails(teacher.client.put('/api/teacher/questions/alfa-1-999', { version, change: {} }), 404, 'not_found');
  assert.equal((await panel.list('fixed')).counts.fixed, 0);
});

test('un planeta no se queda sin preguntas: al llegar al mínimo no deja apagar más, pero sí editar', async (t) => {
  const { srv, panel } = await setup(t), beta = srv.services.packs.published().find(({ id }) => id === 'beta').byDifficulty[2];
  for (const { id } of beta.slice(0, 20)) await ok(panel.off(id));
  const { message } = await fails(panel.off(beta[20].id), 409, 'conflict');
  assert.equal(message, 'No se puede apagar: a este planeta le quedarían muy pocas preguntas de esta dificultad. Puedes editarla.');
  await conflict(panel.off(beta[20].id), 'too_few');
  await ok(panel.edit(beta[20].id, { x: 'Una explicación nueva.' }));
  await ok(panel.off(beta[0].id, false));
  await ok(panel.off(beta[20].id));
  assert.equal(srv.services.packs.get('beta').questionCounts[2], 80);
});

// ───────────────────────── paquetes de profe ─────────────────────────

test('paquetes de profe: el aviso solo lo ve su autor y se arregla en su editor', async (t) => {
  const { srv, teacher, pupil, panel } = await setup(t), other = teacherApi(await srv.registerUser({ teacher: true })), pack = await newPack(teacher);
  const { questions } = (await ok(teacher.client.get(`/api/custom-packs/${pack.id}`))).pack, id = `custom:${pack.id}:${questions[0].id}`;
  // Quien no ha podido verla no la apunta, y no se le dice si existe. Vale con ser de una clase del autor, o con haberla contestado.
  const stranger = await srv.registerUser();
  for (const any of [id, 'custom:1:1', `custom:${pack.id}:999999`]) assert.deepEqual(await ok(report(stranger, any)), { ok: true, already: false });
  assert.equal((await panel.list()).counts.open, 0);
  srv.services.questions.markSeen(stranger.id, [id]);
  await ok(report(stranger, id));
  assert.equal((await panel.list()).counts.open, 1);
  srv.db.prepare('DELETE FROM question_reports').run();
  await newClass(srv, { people: 0, teacher }).then(({ group }) => srv.db.prepare('INSERT INTO class_group_members (group_id, user_id, joined_day, joined_at) VALUES (?, ?, ?, ?)').run(group.id, pupil.id, '2031-03-10', srv.ctx.now()));
  await ok(report(pupil, id));
  const { items: [item], counts } = await panel.list();
  assert.deepEqual([counts.open, item.id, item.custom, item.editPath, item.editable, item.state], [1, id, true, `#/paquetes/${pack.id}?pregunta=${questions[0].id}`, [], 'original']);
  assert.deepEqual([item.packName, item.text], [pack.name, questions[0].q]);
  assert.deepEqual({ ...item.question, id: null, position: null }, { ...questions[0], id: null, position: null }, 'la misma forma que en su editor');
  for (const write of [panel.edit(id, { x: 'Una explicación nueva.' }), panel.off(id), panel.restore(id)]) assert.equal((await conflict(write, 'use_editor')).editPath, item.editPath);

  // Para otro profe no existe, ni en la lista, ni en el número, ni por su id.
  assert.deepEqual((await other.list()).counts, { open: 0, fixed: 0 });
  for (const ask of [other.off(id, true, 'x'), other.edit(id, {}, 'x'), other.restore(id, 'x'), other.fine(id)]) await fails(ask, 404, 'not_found');

  assert.equal((await ok(panel.fine(id))).item.reports.open, 0);
  assert.equal((await ok(teacher.client.get('/api/me'))).notices.questionReports, 0);
  // Editarla en su editor la da por vista, y deja avisar otra vez. Si se borra, sus avisos se van.
  const next = `custom:${pack.id}:${questions[1].id}`, { d, t: type, q, o, a } = questions[1];
  await ok(report(pupil, next));
  await ok(teacher.client.put(`/api/custom-packs/${pack.id}/questions/${questions[1].id}`, { d, t: type, q, o, a, x: 'Ahora con explicación.' }));
  assert.equal((await panel.list()).counts.open, 0);
  assert.equal((await ok(report(pupil, next))).already, false);
  const left = () => srv.db.prepare('SELECT COUNT(*) FROM question_reports').pluck().get();
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}/questions/${questions[1].id}`));
  assert.equal(left(), 1);
  // Si deja de ser profe, el aviso se guarda y no lo ve nadie.
  await ok(report(teacher, id));
  srv.services.users.setTeacher(teacher.id, false);
  assert.equal(srv.services.questionReports.pendingCount(teacher.id), 0);
  assert.deepEqual([left(), (await other.list()).counts.open], [2, 0]);
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));
  assert.equal(left(), 0);
});

// ───────────────────────── quien intenta colarse ─────────────────────────

test('una alumna contra todas las rutas del profe, y quien deja de serlo', async (t) => {
  const { srv, teacher, pupil, panel, one } = await setup(t), { id } = one('multiple'), { version } = await panel.item(id), before = srv.services.packs.revision();
  const routes = (client) => [
    client.get('/api/teacher/questions'), client.get('/api/teacher/questions?list=fixed'), client.get(`/api/teacher/questions/${id}`), client.put(`/api/teacher/questions/${id}`, { version, change: { x: 'Una explicación nueva.' } }),
    client.put(`/api/teacher/questions/${id}/off`, { version, off: true }), client.delete(`/api/teacher/questions/${id}/fix`, { version }), client.post(`/api/teacher/questions/${id}/ok`), client.patch('/api/teacher/control', { reports: false }),
  ];
  for (const ask of routes(pupil.client)) { const res = await ask; assert.deepEqual([res.status, res.body.error.code], [403, 'teacher_required']); assert.ok(!res.text.includes('Correcta')); }
  for (const ask of routes(srv.client())) assert.equal((await ask).status, 401);
  srv.services.users.setTeacher(teacher.id, false);
  for (const ask of routes(teacher.client)) assert.equal((await ask).status, 403);
  assert.equal(srv.services.packs.revision(), before);
  // Lo que recibe la alumna de una pregunta avisada, cambiada o apagada es lo de siempre: startGame mira que no viaje nada de más.
  await ok(report(pupil, id));
  const { question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 });
  assert.ok(!/report|aviso|version|fix/i.test(JSON.stringify(question)));
});

test('si la base falla al guardar, no cambia nada', async (t) => {
  const { srv, panel, one, served } = await setup(t), { id } = one('multiple'), item = await panel.item(id);
  srv.db.exec("CREATE TEMP TRIGGER roto BEFORE INSERT ON question_fixes BEGIN SELECT RAISE(ABORT, 'roto'); END");
  await fails(panel.off(id), 500, 'internal');
  assert.ok(served().has(id));
  assert.equal((await panel.item(id)).version, item.version);
  srv.db.exec('DROP TRIGGER roto');
  await ok(panel.off(id));
});

