// Planeta Banderas con el contenido de verdad: solo tiene preguntas en image-questions y tiene que valer en todas partes como los demás.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { get } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startOnlineServer, waitRoom } from '../rt-kit.js';
import { answerSome, newGroup, newStudent, newTeacher, sendHomework, startHomework } from '../clases-kit.js';
import { assertNoRefs } from '../imagenes-kit.js';
import { fails, ok } from '../solo-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(ROOT, 'content', 'packs.manifest.json'), 'utf8')).packs;
const OLD = manifest.filter((p) => p.order < 23).map((p) => p.id);
const COUNT = manifest.filter((p) => p.unlock.type !== 'season').length; // 23, y los que vengan después (los de temporada esperan escondidos)

async function setup(t) {
  const srv = await startOnlineServer({ config: { CONTENT_DIR: join(ROOT, 'content'), PUBLIC_DIR: join(ROOT, 'public') } });
  t.after(() => srv.close());
  const own = (id, packIds) => { for (const pack of packIds) srv.services.packs.addOwned(id, pack, 'test'); };
  /** Juega hasta el final acertando todo y devuelve { end, questions }. */
  async function play(client, body) {
    let { question } = await ok(client.post('/api/games', body));
    const questions = [];
    for (;;) {
      const q = srv.services.questions.getQuestion(question.id);
      const key = q.t === 'truefalse' ? q.a : question.options.indexOf(q.o[q.a]);
      assertNoRefs(question);
      questions.push(question);
      const next = await ok(client.post('/api/games/current/answer', { seq: question.seq, answer: key, advance: true }));
      assert.equal(next.result.correct, true, question.id);
      if (next.finished) return { end: next, questions };
      ({ question } = next);
    }
  }
  return { srv, own, play };
}

test('tienda y totales: es el planeta 23, cuesta 600 monedas y se compra como los demás', async (t) => {
  const { srv } = await setup(t);
  assert.deepEqual(srv.services.packs.skipped(), []);
  assert.equal(OLD.length, 22);
  const { client, id } = await srv.registerUser();
  const before = await ok(client.get('/api/packs'));
  assert.deepEqual([before.totals.total, before.totals.maxStars], [COUNT, COUNT * 30]);
  const banderas = ({ packs }) => packs.find((p) => p.id === 'banderas');
  const pack = banderas(before);
  assert.deepEqual([pack.id, pack.order, pack.unlock, pack.owned], ['banderas', 23, { type: 'coins', price: 600 }, false]);
  assert.ok([1, 2, 3, 4].every((d) => pack.questionCounts[d] >= 120), JSON.stringify(pack.questionCounts));      // las tandas nuevas solo suman
  assert.ok(!('imageOnly' in pack));
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['banderas'], difficulty: 1 }), 403, 'locked');
  srv.services.wallet.addCoins(id, 600, 'test');
  await ok(client.post('/api/shop/buy', { kind: 'pack', id: 'banderas' }));
  assert.equal(banderas(await ok(client.get('/api/packs'))).owned, true);
});

test('campaña: 10 niveles por planeta; los de Banderas, con su jefe, dan 30 estrellas', async (t) => {
  const { srv, own, play } = await setup(t);
  const { client, id } = await srv.registerUser();
  own(id, ['banderas']);
  const seen = new Set();
  for (let level = 1; level <= 10; level++) {
    const { end, questions } = await play(client, { mode: 'adventure', packId: 'banderas', level });
    assert.equal(end.summary.stars, 3, `nivel ${level}`);
    for (const q of questions) { assert.equal(q.packId, 'banderas'); seen.add(q.id); }
  }
  assert.ok(seen.size >= 80, `casi sin repetir: ${seen.size}`);
  const { totals, planets } = await ok(client.get('/api/adventure'));
  assert.deepEqual([totals.planets, totals.levelCount, totals.maxStars, totals.stars, totals.bossesBeaten, totals.planetsCompleted], [COUNT, COUNT * 10, COUNT * 30, 30, 1, 1]);
  const { stars, bossBeaten, completed } = planets.find((p) => p.packId === 'banderas');
  assert.deepEqual([stars, bossBeaten, completed], [30, true, true]);
});

test('mezclado con otros planetas salen de texto y de imagen, en las cuatro dificultades', async (t) => {
  const { srv } = await setup(t);
  for (const difficulty of [1, 2, 3, 4]) {
    const picked = srv.services.questions.pickQuestions({ packIds: ['mates', 'banderas'], difficulty, count: 200, seed: 7 });
    const count = (fn) => picked.filter(fn).length;
    assert.equal(picked.length, 200);
    // Cada planeta sale según las preguntas que tiene en ese nivel: ninguno se queda en menos de tres cuartos de lo que le toca
    const inBank = (id) => srv.services.packs.list().find((pack) => pack.id === id).questions.filter((q) => q.d === difficulty).length;
    for (const id of ['mates', 'banderas']) {
      const fair = (200 * inBank(id)) / (inBank('mates') + inBank('banderas'));
      assert.ok(count((q) => q.packId === id) > 0.75 * fair, `dificultad ${difficulty}, ${id}: ${count((q) => q.packId === id)}, y le tocan ${Math.round(fair)}`);
    }
    assert.ok(count((q) => q.img || q.oi) > 30 && count((q) => !q.img && !q.oi) > 30, `dificultad ${difficulty}`);
    const only = srv.services.questions.pickQuestions({ packIds: ['banderas'], difficulty, count: 100, seed: 7 });
    assert.equal(new Set(only.map((q) => q.id)).size, 100);
  }
});

test('deberes, clase y panel del profe, también para quien no lo tiene', async (t) => {
  const { srv } = await setup(t);
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const ana = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group, { packIds: ['banderas'], count: 10 });
  const { ids } = await answerSome(ana, await startHomework(ana, homework), { decide: () => false });
  assert.equal(ids.length, 10);
  assert.ok(ids.every((id) => id.startsWith('banderas-1-')));
  const detail = await ok(profe.client.get(`/api/groups/homework/${homework.id}`));
  assertNoRefs(detail);
  const { hardest } = await ok(profe.client.get(`/api/groups/${group.id}/members/${ana.id}?days=all`));
  assert.ok(hardest.length > 0 && hardest.every((q) => q.packId === 'banderas'));

  const { ws } = await srv.player({ teacher: true });
  ws.send({ t: 'room_create', mode: 'class', config: { questionCount: 5, seconds: 20, packIds: ['banderas'] } });
  const { room: { code } } = await waitRoom(ws, (room) => room.phase === 'lobby');
  const guest = await srv.guest();
  guest.ws.send({ t: 'room_join', code, name: 'Leo' });
  await waitRoom(ws, (room) => room.players.length === 1);
  ws.send({ t: 'room_start' });
  const { room } = await waitRoom(guest.ws, (r) => r.phase === 'question');
  assert.match(room.round.question.id, /^banderas-/);
  assertNoRefs(guest.ws.messages);

  // Se apaga y se enciende como cualquiera.
  assert.equal((await profe.client.patch('/api/teacher/control', { packs: { banderas: false } })).status, 200);
  assert.equal((await ok(ana.client.get('/api/packs'))).packs.some((p) => p.id === 'banderas'), false, 'apagado y sin comprar no se ve');
  assert.equal((await profe.client.patch('/api/teacher/control', { packs: { banderas: true } })).status, 200);
});

test('quien ya tenía los 22 planetas y sus logros los conserva todos', async (t) => {
  const { srv, own } = await setup(t);
  const { client, id } = await srv.registerUser();
  own(id, OLD);
  const insert = srv.db.prepare(`INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at) VALUES (?, ?, ?, 3, 900, 8, 1, ?, ?)`);
  for (const pack of OLD) for (let level = 1; level <= 10; level++) insert.run(id, pack, level, srv.ctx.now(), srv.ctx.now());
  srv.services.achievements.evaluateAll(id);
  const { achievements } = await ok(client.get('/api/achievements'));
  // Ningún logro exige tener o completar «todos»: con los 22 de antes se llega al último nivel de los que cuentan planetas.
  for (const key of ['planetas-10', 'aventura-5-jefes', 'aventura-completa', 'estrellas-30', 'niveles-20']) {
    const { tiers } = achievements.find((x) => x.id === key);
    assert.ok(tiers.every((x) => x.achieved), key);
  }
  const { totals } = await ok(client.get('/api/adventure'));
  assert.deepEqual([totals.ownedPlanets, totals.planets, totals.stars, totals.maxStars, totals.planetsCompleted], [22, COUNT, 660, COUNT * 30, 22]);
});

test('nada público dice qué es cada dibujo; la biblioteca con nombres, solo para profes', async (t) => {
  const { srv } = await setup(t);
  const profe = await newTeacher(srv);
  const nino = await srv.registerUser();
  const url = '/api/custom-images/library';
  await fails(srv.client().get(url), 401, 'unauthorized');
  await fails(nino.client.get(url), 403, 'teacher_required');
  const res = await profe.client.get(url);
  assert.equal(res.status, 200);
  const flag = res.body.library.find((x) => x.ref === 'bandera:it');
  assert.deepEqual([flag.name, Object.keys(flag)], ['Bandera de Italia', ['ref', 'src', 'name', 'tags', 'cat']]);
  assert.equal(res.headers.get('cache-control'), 'private, no-cache');
  // Con http y no con fetch, que al poner If-None-Match a mano añade «Cache-Control: no-cache» y entonces no hay 304.
  const again = await new Promise((resolve, reject) => {
    get(srv.url + url, { headers: { cookie: profe.client.cookieHeader(), 'if-none-match': res.headers.get('etag') } }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject);
  });
  assert.equal(again, 304);
  for (const path of ['/img/biblioteca.json', '/content/biblioteca.json', '/biblioteca.json', '/images.json']) assert.equal((await fetch(srv.url + path)).status, 404, path);

  // Ningún fichero de texto de public/ nombra un dibujo por su hash, ni una referencia de bandera.
  const hashes = new Set(Object.values(JSON.parse(readFileSync(join(ROOT, 'content', 'images.json'), 'utf8'))).map((x) => x.f.slice(0, 12)));
  for (const file of readdirSync(join(ROOT, 'public'), { recursive: true })) {
    if (!/\.(js|mjs|json|html|css|webmanifest|txt|md|map)$/.test(file)) continue;
    const text = readFileSync(join(ROOT, 'public', file), 'utf8');
    if (file === join('img', 'fotos.json')) {                   // de quién es cada foto, que se enseña al corregir: nombra el fichero, pero nada más que autor y licencia
      for (const [name, value] of Object.entries(JSON.parse(text))) assert.ok(/^[0-9a-f]{12}r\.webp$/.test(name) && value.length === 2 && /^CC(0| BY| BY-SA)$/.test(value[1]), name);
      continue;
    }
    assert.ok(!(text.match(/[0-9a-f]{12}/g) ?? []).some((x) => hashes.has(x)), `${file} nombra un dibujo`);
    assert.doesNotMatch(text, /bandera:[a-z]{2}\b/, file);
  }
});

test('compra: sin monedas no, seis clics a la vez cobran una sola vez, y apagado ni se compra ni se juega', async (t) => {
  const { srv } = await setup(t);
  const profe = await newTeacher(srv);
  const { client, id } = await srv.registerUser();
  const setCoins = (coins) => srv.db.prepare('UPDATE users SET coins = ? WHERE id = ?').run(coins, id);
  const buy = () => client.post('/api/shop/buy', { kind: 'pack', id: 'banderas' });
  while (srv.services.shop.dailyOffer()?.id === 'banderas') srv.advanceTime(24 * 3600e3);       // el día que está de oferta cuesta menos
  setCoins(599);
  await fails(buy(), 400, 'not_enough_coins');
  setCoins(1300);
  await ok(profe.client.patch('/api/teacher/control', { packs: { banderas: false } }));
  await fails(buy(), 403, 'locked');
  assert.equal(srv.services.users.getWallet(id).coins, 1300);
  await ok(profe.client.patch('/api/teacher/control', { packs: { banderas: true } }));
  const statuses = (await Promise.all(Array.from({ length: 6 }, buy))).map((res) => res.status).sort();
  assert.deepEqual(statuses, [200, 409, 409, 409, 409, 409]);
  const paid = srv.db.prepare('SELECT delta FROM wallet_log WHERE user_id = ? AND delta < 0').all(id);
  assert.deepEqual(paid, [{ delta: -600 }], 'se cobra una sola vez');
  await ok(profe.client.patch('/api/teacher/control', { packs: { banderas: false } }));
  for (const body of [{ mode: 'classic', packIds: ['banderas'], difficulty: 1 }, { mode: 'adventure', packId: 'banderas', level: 1 }]) await fails(client.post('/api/games', body), 403, 'locked');
});

test('supervivencia: con una sola dificultad encendida se agotan las 100 y vuelve a empezar', async (t) => {
  const { srv, own, play } = await setup(t);
  const profe = await newTeacher(srv);
  await ok(profe.client.patch('/api/teacher/control', { difficulties: { 2: false, 3: false, 4: false } }));
  const { client, id } = await srv.registerUser({ grade: 6 });
  own(id, ['banderas']);
  const { end, questions } = await play(client, { mode: 'survival', packIds: ['banderas'], difficulty: 'auto' });
  const ids = questions.map((q) => q.id);
  assert.equal(new Set(ids.slice(0, 100)).size, 100, 'no se repite ninguna hasta gastarlas todas');
  assert.ok(ids.length > 100 && end.summary.correct === ids.length);
});

test('batalla rápida: Banderas entra solo si lo tienen los dos', async (t) => {
  const { srv, own } = await setup(t);
  for (const both of [false, true]) {
    const [a, b] = [await srv.player(), await srv.player()];
    own(a.id, ['banderas']);
    if (both) own(b.id, ['banderas']);
    for (const { ws } of [a, b]) ws.send({ t: 'queue_join' });
    const { room } = await waitRoom(a.ws, (r) => r.mode === 'quick' && r.phase === 'question');
    assert.equal(room.config.packIds.includes('banderas'), both);
    await Promise.all([a.ws.close(), b.ws.close()]);
  }
});

test('todas las preguntas con imagen: la corrección coincide con el dibujo de la respuesta oficial, se baraje como se baraje', async (t) => {
  const { srv } = await setup(t);
  const read = (...path) => JSON.parse(readFileSync(join(ROOT, 'content', ...path), 'utf8'));
  const images = read('images.json');
  const src = (ref) => `/img/q/${images[ref].f}`;
  const { getQuestion, toPublicQuestion, checkAnswer } = srv.services.questions;
  for (const file of readdirSync(join(ROOT, 'content', 'image-questions'))) {
    for (const official of read('image-questions', file).questions) {
      const q = getQuestion(official.id);
      const { question, key } = toPublicQuestion(q);
      assertNoRefs(question);
      assert.equal(question.image?.src ?? null, official.img ? src(official.img) : null, official.id);
      const right = official.t === 'truefalse' ? official.a
        : official.oi ? question.optionImages.findIndex((p) => p.src === src(official.oi[official.a]))
          : question.options.indexOf(official.o[official.a]);
      for (const answer of official.t === 'truefalse' ? [true, false] : [0, 1, 2, 3]) assert.equal(checkAnswer(q, key, answer).correct, answer === right, official.id);
    }
  }
});
