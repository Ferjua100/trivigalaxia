// Paquetes de los profes en la tienda (docs/CONTROL.md §1.3): quién los crea, publicarlos, comprarlos, jugarlos, apagarlos,
// cambiarlos, borrarlos con devolución, y lo que dejan en estadísticas, Repaso y Seguimiento.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer, TEST_ADULT_PASSWORD } from '../helpers.js';
import { answerSome, newGroup, newStudent, newTeacher, sendHomework, startHomework } from '../clases-kit.js';
import { captureEvents, fails, ok, sendAnswer } from '../solo-kit.js';
import { buyPack, customQuestions, finishGame, newPack, packOnSale, setStore, startWith, withCoins } from '../paquetes-kit.js';

async function setup(t, opts) {
  const srv = await startTestServer(opts);
  t.after(() => srv.close());
  const teacher = await newTeacher(srv);
  const pupil = withCoins(srv, await srv.registerUser({ grade: 3 }));
  await ok(pupil.client.post('/api/shop/buy', { kind: 'powerup', id: 'fifty', qty: 1 })); // el logro de la primera compra da monedas: que no estorbe
  const get = (path, who = pupil) => ok(who.client.get(path));
  const coins = (who = pupil) => srv.services.users.getWallet(who.id).coins;
  /** Filas que quedan de un paquete en lo que se guarda de los alumnos. */
  const traces = (pack) => ['answer_stats', 'wrong_answers', 'owned_custom_packs'].map((table) => srv.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE pack_id = ?`).get(table === 'owned_custom_packs' ? pack.id : pack.packId).n)
    .concat(srv.db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE question_id GLOB ?').get(`${pack.packId}:*`).n);
  return { srv, teacher, pupil, get, coins, traces };
}
const reason = async (promise, status, code, expected) => {
  const error = await fails(promise, status, code);
  assert.equal(error.details?.reason, expected);
  return error;
};
const classic = (pack, extra = {}) => ({ mode: 'classic', packIds: [pack.packId], ...extra });
const abandon = (who) => ok(who.client.post('/api/games/current/abandon'));

// ───────────────────────── quién los crea ─────────────────────────

test('solo los profes crean y cambian paquetes; un alumno con paquetes de antes los ve, los descarga y los borra', async (t) => {
  const { srv, pupil, get } = await setup(t);
  // De cuando los hacía cualquiera: se crea siendo profe y se le quita.
  srv.services.users.setTeacher(pupil.id, true);
  const pack = await newPack(pupil, { name: 'El de antes' });
  srv.services.users.setTeacher(pupil.id, false);
  const base = `/api/custom-packs/${pack.id}`;
  const list = await get('/api/custom-packs');
  assert.deepEqual([list.canEdit, list.packs.map((p) => [p.id, p.playable, p.store.canPublish])], [false, [[pack.id, false, false]]]);
  const { questions } = (await get(base)).pack;
  assert.equal(questions.length, 12);
  assert.equal((await pupil.client.get(`${base}/export`)).status, 200);
  assert.equal((await pupil.client.get(`${base}/export?format=csv`)).status, 200);
  const [question] = customQuestions(1, { from: 50 });
  for (const call of [
    pupil.client.post('/api/custom-packs', { name: 'Otro' }),
    pupil.client.post('/api/custom-packs/import', { data: { name: 'Otro', questions: [question] } }),
    pupil.client.patch(base, { name: 'Otro' }),
    pupil.client.put(`${base}/store`, { on: true, price: 0 }),
    pupil.client.post(`${base}/duplicate`),
    pupil.client.post(`${base}/questions`, question),
    pupil.client.put(`${base}/questions/${questions[0].id}`, question),
    pupil.client.delete(`${base}/questions/${questions[0].id}`),
    pupil.client.post(`${base}/questions/reorder`, { order: questions.map((q) => q.id) }),
    pupil.client.post(`${base}/import`, { format: 'json', data: [question] }),
  ]) await fails(call, 403, 'teacher_required');
  await reason(pupil.client.post('/api/games', classic(pack)), 403, 'locked', 'teacher_only');
  assert.deepEqual([(await get('/api/packs')).teacherPacks, (await get('/api/shop')).teacherPacks, (await get('/api/online')).customPacks], [[], [], []]);
  assert.deepEqual(await ok(pupil.client.delete(base)), { ok: true, refunded: 0 });
  assert.deepEqual((await get('/api/custom-packs')).packs, []);
});

// ───────────────────────── publicar ─────────────────────────

test('ponerlo en la tienda: mínimo de preguntas, precio, filtro de palabras y solo su autor', async (t) => {
  const { srv, teacher, get } = await setup(t);
  const other = await newTeacher(srv);
  const pack = await newPack(teacher, { questions: customQuestions(9) });
  const url = `/api/custom-packs/${pack.id}/store`;
  const short = await reason(teacher.client.put(url, { on: true, price: 50 }), 409, 'not_enough_questions', 'not_enough_questions');
  assert.deepEqual([short.details.min, short.details.count, short.details.missing], [10, 9, 1]);
  assert.match(short.message, /falta 1 pregunta/);
  const { store } = (await get(`/api/custom-packs/${pack.id}`, teacher)).pack;
  assert.deepEqual(store, { on: false, price: 500, owners: 0, since: null, canPublish: false, missing: 1 });
  await ok(teacher.client.post(`/api/custom-packs/${pack.id}/questions`, customQuestions(1, { from: 10 })[0]));
  for (const price of [-1, 5001, 1.5, 'gratis']) await fails(teacher.client.put(url, { on: true, price }), 400, 'validation');
  await fails(teacher.client.put(url, { on: 'sí' }), 400, 'validation');
  await fails(other.client.put(url, { on: true, price: 1 }), 404, 'not_found');
  srv.db.prepare("UPDATE custom_packs SET description = 'para idiotas' WHERE id = ?").run(pack.id); // de antes de un filtro más estricto
  assert.equal((await fails(teacher.client.put(url, { on: true, price: 50 }), 400, 'validation')).details.field, 'description');
  await ok(teacher.client.patch(`/api/custom-packs/${pack.id}`, { description: 'Para 3.º' }));
  // Solo el precio: no lo enciende. Y encenderlo sin precio usa el que tenía.
  assert.deepEqual((({ on, price }) => [on, price])((await setStore(teacher, pack, { price: 0 })).store), [false, 0]);
  const on = (await setStore(teacher, pack, { on: true })).store;
  assert.deepEqual([on.on, on.price, on.canPublish, on.missing], [true, 0, true, 0]);
  assert.match(on.since, /^\d{4}-/);
  assert.equal((await get('/api/shop')).teacherPacks.length, 1);

  // Encendido no puede bajar de 10, ni borrando ni sustituyendo; apagado, sí.
  const { questions } = (await get(`/api/custom-packs/${pack.id}`, teacher)).pack;
  const removeOne = () => teacher.client.delete(`/api/custom-packs/${pack.id}/questions/${questions[0].id}`);
  await reason(removeOne(), 409, 'conflict', 'store_min_questions');
  await reason(teacher.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: customQuestions(4), mode: 'replace' }), 409, 'conflict', 'store_min_questions');
  assert.deepEqual((await get(`/api/custom-packs/${pack.id}`, teacher)).pack.questions, questions, 'no se ha tocado nada');
  await setStore(teacher, pack, { on: false });
  await ok(removeOne());
  assert.equal((await get('/api/shop')).teacherPacks.length, 0);
});

test('panel: todos los profes ven y cambian el interruptor, pero ni editan, ni ven las respuestas, ni ponen el precio', async (t) => {
  const { srv, teacher, pupil, get } = await setup(t);
  const other = await newTeacher(srv);
  const pack = await packOnSale(teacher);
  const hidden = await newPack(teacher, { name: 'Sin publicar' });
  await ok(buyPack(pupil, pack));
  const [seen, ...rest] = (await get('/api/teacher/control', other)).storePacks;
  assert.deepEqual(rest, [], 'los que nunca se han puesto en la tienda son cosa de su autor');
  assert.deepEqual(seen, {
    id: pack.id, packId: pack.packId, name: 'Nuestro pueblo', description: '', emoji: pack.emoji, colors: pack.colors, style: pack.style,
    questionCount: 12, questionCounts: { 1: 12, 2: 0, 3: 0 }, soundCount: 0, price: 100, on: true, owners: 1, author: teacher.username, mine: false,
  });
  assert.equal((await get('/api/teacher/control', teacher)).storePacks[0].mine, true);
  const flip = (who, on, id = pack.id) => who.client.patch(`/api/teacher/store-packs/${id}`, { on });
  await fails(flip(pupil, false), 403, 'teacher_required');
  await fails(flip(other, true, hidden.id), 404, 'not_found');
  await fails(flip(other, 'no'), 400, 'validation');

  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  assert.equal((await ok(flip(other, false))).pack.on, false);
  await ws.waitFor('control_changed');
  await ok(flip(other, false)); // sin cambios: no avisa
  assert.equal((await ok(flip(other, true))).pack.on, true);
  await ws.waitFor('control_changed');
  ws.send({ t: 'ping' });
  await ws.waitFor('pong');
  assert.equal(ws.messages.filter((m) => m.t === 'control_changed').length, 2);

  for (const path of ['', '/export']) await fails(other.client.get(`/api/custom-packs/${pack.id}${path}`), 404, 'not_found');
  await fails(other.client.patch(`/api/custom-packs/${pack.id}`, { name: 'Mío' }), 404, 'not_found');
  await fails(other.client.put(`/api/custom-packs/${pack.id}/store`, { price: 1 }), 404, 'not_found');
  // Lo usa sin comprarlo; el que no se ha publicado, no.
  assert.equal((await fails(buyPack(other, pack), 409, 'already_owned')).message, 'A los profes no les hace falta comprar paquetes.');
  await startWith(other, classic(pack));
  await abandon(other);
  await fails(other.client.post('/api/games', classic(hidden)), 404, 'not_found');
});

// ───────────────────────── comprar ─────────────────────────

test('comprar: monedas, historial, evento, una sola vez, y no cuenta como planeta', async (t) => {
  const { srv, teacher, pupil, get, coins } = await setup(t);
  const pack = await packOnSale(teacher, { price: 300 });
  const events = captureEvents(srv, ['purchase', 'pack_owned']);
  const before = coins();
  const planets = (await get('/api/packs')).totals;
  const [card] = (await get('/api/shop')).teacherPacks;
  assert.deepEqual([card.packId, card.price, card.canAfford, card.state, card.owned, card.off, card.author], [pack.packId, 300, true, 'buyable', false, false, teacher.username]);
  assert.equal('owners' in card, false, 'cuántos lo tienen es cosa de los profes');
  await fails(pupil.client.post('/api/games', classic(pack)), 403, 'locked');

  const poor = await srv.registerUser();
  srv.db.prepare('UPDATE users SET coins = 299 WHERE id = ?').run(poor.id);
  assert.equal((await get('/api/shop', poor)).teacherPacks[0].canAfford, false);
  await fails(buyPack(poor, pack), 400, 'not_enough_coins');
  assert.equal((await get('/api/packs', poor)).teacherPacks[0].owned, false);
  await fails(pupil.client.post('/api/shop/buy', { kind: 'pack', id: pack.packId, qty: 2 }), 400, 'validation');
  for (const id of ['custom:999', 'custom:', 'custom:1e1', `${pack.packId}:1`, 'custom:-1']) await fails(pupil.client.post('/api/shop/buy', { kind: 'pack', id }), 404, 'not_found');

  // Dos clics a la vez: se cobra una vez.
  const results = await Promise.all([buyPack(pupil, pack), buyPack(pupil, pack)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(coins(), before - 300);
  assert.deepEqual(srv.db.prepare('SELECT kind, item_id AS id, qty, currency, price FROM purchases WHERE user_id = ? AND kind = \'pack\'').all(pupil.id), [{ kind: 'pack', id: pack.packId, qty: 1, currency: 'coins', price: 300 }]);
  assert.deepEqual(events.map((e) => [e.type, e.userId]), [['purchase', pupil.id]]);
  assert.deepEqual((await get('/api/packs')).totals, planets, 'la colección de planetas no se mueve');
  const owned = (await get('/api/shop')).teacherPacks[0];
  assert.deepEqual([owned.state, owned.canAfford, owned.owned], ['owned', false, true]);
  await fails(buyPack(pupil, pack), 409, 'already_owned');

  // Cambiar el precio solo cambia lo que pagan los siguientes. Gratis también vale.
  await setStore(teacher, pack, { price: 0 });
  await ok(buyPack(poor, pack));
  assert.ok(coins(poor) >= 299);
  assert.deepEqual(srv.db.prepare('SELECT price_paid AS paid FROM owned_custom_packs ORDER BY paid').all(), [{ paid: 0 }, { paid: 300 }]);
  // Uno que nunca se ha puesto en la tienda no existe para los alumnos.
  await fails(buyPack(pupil, await newPack(teacher, { name: 'Borrador' })), 404, 'not_found');
  assert.equal((await srv.client().get('/api/packs')).body.teacherPacks.length, 0, 'sin sesión no salen');
});

// ───────────────────────── jugar ─────────────────────────

test('se juega en Partida rápida, Contrarreloj y Supervivencia sin repetir preguntas ni enseñar la solución', async (t) => {
  const { srv, teacher, pupil, get } = await setup(t);
  const pack = await packOnSale(teacher, { questions: [...customQuestions(8), ...customQuestions(4, { d: 3, from: 9 })] });
  await ok(buyPack(pupil, pack));

  // Pide Media y no hay ninguna: se completa con las otras del paquete.
  const started = await startWith(pupil, classic(pack, { difficulty: 2 }));
  assert.equal(started.game.total, 10);
  assert.deepEqual(started.game.teacherPacks.map((p) => [p.id, p.name]), [[pack.packId, 'Nuestro pueblo']]);
  const { end, ids } = await finishGame(pupil, started, (n) => n !== 1);
  assert.deepEqual([ids.length, new Set(ids).size, end.summary.correct, end.summary.total], [10, 10, 9, 10]);
  assert.deepEqual(end.summary.teacherPacks.map((p) => p.name), ['Nuestro pueblo']);

  for (const mode of ['timeattack', 'survival']) {
    const game = await finishGame(pupil, await startWith(pupil, { mode, packIds: [pack.packId] }));
    assert.deepEqual([game.ids.length, new Set(game.ids).size, game.end.summary.correct], [12, 12, 12], `${mode} termina al acabarse el paquete`);
    assert.deepEqual([game.end.summary.outOfQuestions, game.end.summary.maxTime], [true, false]);
  }
  // Su autor puede probar uno a medias: con 6 preguntas, la partida es de 6. Y si salta una y no hay otra, de 5.
  const small = await newPack(teacher, { name: 'A medias', questions: customQuestions(6) });
  const short = await startWith(teacher, classic(small));
  assert.equal(short.game.total, 6);
  srv.services.inventory.addPowerup(teacher.id, 'skip', 1);
  const skipped = await ok(teacher.client.post('/api/games/current/powerup', { powerup: 'skip' }));
  assert.equal(skipped.game.total, 5);
  const rest = await finishGame(teacher, { ...skipped, question: skipped.question ?? (await ok(teacher.client.get('/api/games/current'))).question });
  assert.deepEqual([rest.ids.length, rest.end.summary.total], [5, 5]);
  // Mezclado con un planeta no se queda corto.
  const mixed = await finishGame(pupil, await startWith(pupil, { mode: 'classic', packIds: ['alfa', pack.packId] }));
  assert.equal(mixed.ids.length, 10);

  // Donde no vale: Campaña, prueba del día y como planeta de nada.
  await fails(pupil.client.post('/api/games', { mode: 'adventure', packId: pack.packId, level: 1 }), 404, 'not_found');
  assert.equal((await fails(pupil.client.post('/api/games', { mode: 'classic', packIds: ['custom:999'] }), 404, 'not_found')).message, 'No encontramos ese paquete.');
  // Las estadísticas por planeta, el perfil y la zona de adultos no lo cuentan como planeta, y no se rompen.
  const stats = await get('/api/stats');
  assert.deepEqual(stats.byPack.map((p) => p.packId), ['alfa']);
  assert.equal(stats.totals.answers, 44);
  await get(`/api/profile/${encodeURIComponent(pupil.username)}`);
  await get('/api/achievements');
  await get('/api/missions');
  const { adultToken } = await ok(pupil.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const headers = { headers: { 'x-adult-token': adultToken } };
  const learning = await ok(pupil.client.get('/api/adults/learning', headers));
  assert.deepEqual(learning.byPack.map((p) => p.packId), ['alfa']);
  const exported = await ok(pupil.client.get('/api/adults/export', headers));
  assert.deepEqual(exported.tables.owned_custom_packs.map((row) => row.pack_id), [pack.id]);
  assert.equal(JSON.stringify(exported).includes('Explicación del pueblo'), false, 'la copia de sus datos no lleva las respuestas del profe');
  assert.deepEqual(srv.ctx.loader.errors, []);
});

test('Repaso: los fallos salen, se esconden al apagarlo, vuelven al encenderlo y no salen mezclados con nada más', async (t) => {
  const { teacher, pupil, get } = await setup(t);
  const pack = await packOnSale(teacher);
  await ok(buyPack(pupil, pack));
  await finishGame(pupil, await startWith(pupil, classic(pack)), (n) => n > 6);
  const review = await get('/api/review');
  assert.equal(review.pending, 6);
  const entry = review.byPack.find((p) => p.packId === pack.packId);
  assert.deepEqual([entry.name, entry.custom], ['Nuestro pueblo', true]);
  assert.equal((await get('/api/me')).notices.review, 6);

  await setStore(teacher, pack, { on: false });
  assert.deepEqual([(await get('/api/review')).pending, (await get('/api/me')).notices.review], [0, 0]);
  assert.equal((await pupil.client.post('/api/games', { mode: 'review' })).status >= 400, true);
  await setStore(teacher, pack, { on: true });
  assert.equal((await get('/api/review')).pending, 6);
  const { end } = await finishGame(pupil, await startWith(pupil, { mode: 'review' }));
  assert.equal(end.summary.total, 6);
});

test('apagarlo: no se ve ni se juega, lo empezado termina, y quien lo compró lo recupera al encenderlo', async (t) => {
  const { srv, teacher, pupil, get } = await setup(t);
  const late = withCoins(srv, await srv.registerUser());
  const pack = await packOnSale(teacher);
  await ok(buyPack(pupil, pack));
  const playing = await startWith(pupil, classic(pack));
  await setStore(teacher, pack, { on: false });

  assert.deepEqual((await get('/api/packs')).teacherPacks.map((p) => [p.owned, p.off]), [[true, true]], 'quien lo tiene lo ve apagado');
  assert.deepEqual([(await get('/api/packs', late)).teacherPacks, (await get('/api/shop', late)).teacherPacks], [[], []]);
  await reason(buyPack(late, pack), 403, 'locked', 'pack_off');
  assert.equal((await get('/api/online')).customPacks.length, 0);
  assert.equal((await finishGame(pupil, playing)).ids.length, 10, 'la partida empezada termina');
  assert.equal((await reason(pupil.client.post('/api/games', classic(pack)), 403, 'locked', 'pack_off')).message, 'Tu profe ha apagado este paquete por ahora.');
  // Su autor lo usa siempre.
  await startWith(teacher, classic(pack));
  assert.equal((await get('/api/packs', teacher)).teacherPacks[0].off, false);
  await setStore(teacher, pack, { on: true });
  await startWith(pupil, classic(pack));
});

test('si el autor deja de ser profe, sus paquetes se quedan apagados hasta que vuelva a serlo', async (t) => {
  const { srv, teacher, pupil, get } = await setup(t);
  const boss = await newTeacher(srv);
  const pack = await packOnSale(teacher);
  await ok(buyPack(pupil, pack));
  const token = async (who) => ({ headers: { 'x-adult-token': (await ok(who.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }))).adultToken } });
  const adult = await token(teacher);
  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  await ok(teacher.client.patch('/api/adults/teacher', { enabled: false }, adult));
  await ws.waitFor('control_changed');
  assert.deepEqual((await get('/api/packs')).teacherPacks.map((p) => p.off), [true]);
  await reason(pupil.client.post('/api/games', classic(pack)), 403, 'locked', 'pack_off');
  assert.deepEqual((await get('/api/teacher/control', boss)).storePacks, []);
  await fails(boss.client.patch(`/api/teacher/store-packs/${pack.id}`, { on: true }), 404, 'not_found');
  await ok(teacher.client.patch('/api/adults/teacher', { enabled: true }, adult));
  await ws.waitFor('control_changed');
  await startWith(pupil, classic(pack));
});

// ───────────────────────── cambiar y borrar ─────────────────────────

test('editarlo a mitad de una partida: esa termina con las preguntas que tenía; las nuevas, con las de ahora', async (t) => {
  const { teacher, pupil, get } = await setup(t);
  const pack = await packOnSale(teacher);
  await ok(buyPack(pupil, pack));
  const playing = await startWith(pupil, classic(pack));
  await ok(teacher.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: customQuestions(10, { label: 'castillo' }), mode: 'replace' }));
  let body = playing;
  for (let n = 0; body.question; n++) {
    assert.ok(n < 10);
    assert.match(body.question.q, /del pueblo/);
    body = await ok(sendAnswer(pupil.client, body.question, n % 2 === 0, { advance: true }));
  }
  assert.deepEqual([body.summary.total, body.summary.correct], [10, 5]);
  assert.equal((await get('/api/review')).pending, 0, 'una pregunta que ya no existe no se guarda para repasar');
  assert.match((await startWith(pupil, classic(pack))).question.q, /del castillo/);
});

test('un cambio rechazado, otro que sí vale y un reinicio: la partida en marcha conserva sus preguntas', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-reinicio-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const { srv, teacher, pupil } = await setup(t, { config: { DATA_DIR: dataDir } });
  const pack = await packOnSale(teacher, { questions: customQuestions(10) });
  await ok(buyPack(pupil, pack));
  const { question } = await startWith(pupil, classic(pack));
  const path = `/api/custom-packs/${pack.id}/questions/${question.id.split(':')[2]}`;
  await reason(teacher.client.delete(path), 409, 'conflict', 'store_min_questions');
  await setStore(teacher, pack, { on: false });
  await ok(teacher.client.delete(path));
  await srv.close();

  const again = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => again.close());
  const who = { client: await again.login(pupil.username) };
  const resumed = await ok(who.client.get('/api/games/current'));
  assert.equal(resumed.question.id, question.id);
  assert.equal((await finishGame(who, resumed)).end.summary.total, 10);
});

test('borrar un paquete no toca lo guardado de otro cuyo número empieza igual', async (t) => {
  const { srv, teacher, pupil, traces } = await setup(t);
  const pack = await packOnSale(teacher);
  const near = { id: pack.id * 10 + 2, packId: `custom:${pack.id}2` };
  srv.db.prepare('INSERT INTO custom_packs (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, 0, 0)').run(near.id, teacher.id, 'Vecino');
  for (const { packId } of [pack, near]) {
    srv.db.prepare('INSERT INTO seen_questions (user_id, question_id, seen_at) VALUES (?, ?, 0)').run(pupil.id, `${packId}:7`);
    srv.db.prepare('INSERT INTO wrong_answers (user_id, question_id, pack_id, difficulty, wrong_count, correct_streak, last_wrong_at, updated_at) VALUES (?, ?, ?, 1, 1, 0, 0, 0)').run(pupil.id, `${packId}:7`, packId);
    srv.db.prepare("INSERT INTO answer_stats (user_id, pack_id, difficulty, day, answers, correct, total_ms) VALUES (?, ?, 1, '2031-01-01', 1, 0, 0)").run(pupil.id, packId);
  }
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));
  assert.deepEqual([traces(pack), traces(near)], [[0, 0, 0, 0], [1, 1, 0, 1]]);
});

test('borrarlo devuelve a cada uno lo que pagó, limpia sus restos y deja acabar las partidas', async (t) => {
  const { srv, teacher, pupil, get, coins, traces } = await setup(t);
  const second = withCoins(srv, await srv.registerUser());
  const free = await srv.registerUser();
  const pack = await packOnSale(teacher, { price: 300 });
  await ok(buyPack(pupil, pack));
  await setStore(teacher, pack, { price: 40 });
  await ok(buyPack(second, pack));
  await setStore(teacher, pack, { price: 0 });
  await ok(buyPack(free, pack));
  await finishGame(second, await startWith(second, classic(pack)), () => false);
  const playing = await startWith(pupil, classic(pack));
  await ok(sendAnswer(pupil.client, playing.question, false));
  assert.ok(traces(pack).every((n) => n > 0));
  assert.equal((await get('/api/custom-packs', teacher)).packs[0].store.owners, 3);
  const before = [coins(), coins(second), coins(free)];

  assert.deepEqual(await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`)), { ok: true, refunded: 2 });
  assert.deepEqual([coins(), coins(second), coins(free)], [before[0] + 300, before[1] + 40, before[2]]);
  assert.deepEqual(traces(pack), [0, 0, 0, 0]);
  await fails(teacher.client.delete(`/api/custom-packs/${pack.id}`), 404, 'not_found');
  assert.equal(coins(), before[0] + 300, 'no se devuelve dos veces');
  const resumed = await ok(pupil.client.post('/api/games/current/next'));
  const { ids, end } = await finishGame(pupil, resumed, () => false);
  assert.deepEqual([ids.length, end.summary.total], [9, 10], 'la partida en marcha termina');
  assert.deepEqual(traces(pack), [0, 0, 0, 0], 'y no vuelve a dejar restos');
  assert.equal((await get('/api/review')).pending, 0);
  assert.equal((await get('/api/packs')).teacherPacks.length, 0);
  await fails(pupil.client.post('/api/games', classic(pack)), 404, 'not_found');
});

test('carrera: borrar mientras se compra nunca pierde monedas', async (t) => {
  const { srv, teacher, coins, traces } = await setup(t);
  for (let round = 0; round < 4; round++) {
    const buyers = [withCoins(srv, await srv.registerUser()), withCoins(srv, await srv.registerUser())];
    const pack = await packOnSale(teacher, { name: `Ronda ${round}`, price: 200 });
    const before = buyers.map(coins);
    const remove = () => teacher.client.delete(`/api/custom-packs/${pack.id}`);
    const calls = buyers.map((who) => () => buyPack(who, pack));
    calls.splice(round % 3, 0, remove);
    const results = await Promise.all(calls.map((call) => call()));
    for (const res of results) assert.ok([200, 404].includes(res.status), res.text);
    assert.deepEqual(buyers.map(coins), before, 'o no se cobra o se devuelve');
    assert.deepEqual(traces(pack), [0, 0, 0, 0]);
  }
});

test('borrar la cuenta del autor también devuelve las monedas, y la partida en marcha termina', async (t) => {
  const { srv, teacher, pupil, coins, traces, get } = await setup(t);
  const pack = await packOnSale(teacher, { price: 250 });
  const before = coins();
  await ok(buyPack(pupil, pack));
  const playing = await startWith(pupil, classic(pack));
  const { adultToken } = await ok(teacher.client.post('/api/adults/unlock', { password: TEST_ADULT_PASSWORD }));
  const ws = await srv.connectWs({ client: pupil.client });
  await ws.waitFor('hello');
  await ok(teacher.client.post('/api/adults/delete-account', { password: teacher.password }, { headers: { 'x-adult-token': adultToken } }));
  await ws.waitFor('control_changed');
  assert.equal(coins(), before);
  assert.deepEqual(traces(pack), [0, 0, 0, 0]);
  assert.equal((await finishGame(pupil, playing)).ids.length, 10);
  assert.deepEqual((await get('/api/shop')).teacherPacks, []);
});

// ───────────────────────── clases ─────────────────────────

test('deberes y Seguimiento: cuenta como un tema más con su nombre, y las respuestas solo las ve su autor', async (t) => {
  const { srv, teacher } = await setup(t);
  const other = await newTeacher(srv);
  const pack = await packOnSale(teacher);
  const [mine, theirs] = [await newGroup(teacher), await newGroup(other)];
  const student = await newStudent(srv, mine);
  await ok(student.client.post('/api/groups/join', { code: theirs.code }));

  // Otro profe lo manda sin comprarlo, y el alumno lo hace sin tenerlo.
  const homework = await sendHomework(srv, other, theirs, { packIds: [pack.packId], count: 10 });
  await setStore(teacher, pack, { on: false }); // lo ya mandado se puede hacer
  await reason(other.client.post('/api/groups/homework/preview', { packIds: [pack.packId], difficulty: 1, count: 5 }), 403, 'locked', 'pack_off');
  await answerSome(student, await startHomework(student, homework), { decide: (n) => n > 4 });
  await setStore(teacher, pack, { on: true });

  const seen = async (who, group) => ({
    group: await ok(who.client.get(`/api/groups/${group.id}/progress?days=all`)),
    student: await ok(who.client.get(`/api/groups/${group.id}/members/${student.id}?days=all`)),
  });
  const his = await seen(teacher, mine);
  const topic = his.group.topics[0];
  assert.deepEqual([topic.packId, topic.name, topic.subject, topic.custom, topic.answers, topic.correct, topic.students, topic.enough], [pack.packId, 'Nuestro pueblo', '', true, 10, 6, 1, true]);
  assert.deepEqual([topic.emoji, topic.colors, topic.style], [pack.emoji, pack.colors, pack.style]);
  assert.equal(his.student.hardest.length, 4);
  assert.deepEqual([his.student.hardest[0].packName, his.student.hardest[0].answer.startsWith('Correcta')], ['Nuestro pueblo', true]);
  const shared = await seen(other, theirs);
  assert.equal(shared.student.topics[0].answers, 10, 'el otro profe ve cómo va');
  assert.deepEqual(shared.student.hardest, [], 'pero no las preguntas y respuestas de un paquete que no es suyo');
  const csv = (await teacher.client.get(`/api/groups/${mine.id}/progress/csv?days=all`)).text;
  assert.match(csv, /Nuestro pueblo;Paquete del profe;60;6;10;1/);

  // Al borrarlo, el tema desaparece del Seguimiento.
  await ok(teacher.client.delete(`/api/custom-packs/${pack.id}`));
  assert.deepEqual((await seen(teacher, mine)).group.topics, []);
});
