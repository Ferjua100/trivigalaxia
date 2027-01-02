// Planeta Fiesta (37), el de la temporada de Carnaval (docs/TEMPORADAS.md §2): está en el contenido, pero para el juego no existe hasta que se abre su temporada.
// Abierta, se ve y no se compra: se gana. Quien lo gana lo juega como los demás, hasta el jefe, y con sonidos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPacks } from '../../server/services/packs.js';
import { startTestServer } from '../helpers.js';
import { fails, ok, sendAnswer } from '../solo-kit.js';

const CONTENT = fileURLToPath(new URL('../../content/', import.meta.url));
const manifest = JSON.parse(readFileSync(`${CONTENT}packs.manifest.json`, 'utf8')).packs;
const SHOWN = manifest.filter((p) => p.unlock.type !== 'season').length;
const NOW = { formats: 2, sounds: 1 };

async function setup(t) {
  const srv = await startTestServer({ config: { CONTENT_DIR: CONTENT } });
  t.after(() => srv.close());
  return srv;
}
const has = (body) => JSON.stringify(body).includes('Planeta Fiesta');

/** La respuesta buena, en las posiciones servidas. */
const rightAnswer = (srv, question) => {
  const q = srv.services.questions.getQuestion(question.id);
  if (q.t === 'multiple') return question.options.indexOf(q.o[q.a]);
  if (q.t === 'match') return question.left.map((card) => question.right.findIndex((other) => other.text === q.r[q.l.indexOf(card.text)]));
  if (q.t === 'order') return q.o.map((text) => question.items.findIndex((item) => item.text === text));
  return q.a;
};

test('contenido: 600 preguntas, sin errores, y el último del manifiesto', () => {
  const { packs, skipped } = loadPacks(CONTENT, { info() {}, warn() {}, error() {} });
  assert.deepEqual(skipped, []);
  const pack = packs.at(-1);
  assert.deepEqual([pack.id, pack.name, pack.order, pack.unlock, pack.questions.length], ['fiesta', 'Planeta Fiesta', 37, { type: 'season', value: 'carnaval' }, 600]);
});

test('antes de su temporada no existe: ni se ve, ni se cuenta, ni se compra, ni se regala, ni se juega; tampoco para el profe', async (t) => {
  const srv = await setup(t), { packs, wallet, rewards, control } = srv.services;
  const { client, id } = await srv.registerUser();
  const { packs: list, totals } = await ok(client.get('/api/packs'));
  assert.deepEqual([list.length, totals.total, totals.maxStars, has(list)], [SHOWN, SHOWN, SHOWN * 30, false]);
  for (const path of ['/api/shop', '/api/adventure', '/api/online']) assert.ok(!has(await ok(client.get(path))), path);
  assert.equal(packs.get('fiesta'), null);
  assert.ok(!packs.published().some((p) => p.id === 'fiesta'));
  wallet.addCoins(id, 50000, 'test');
  await fails(client.post('/api/shop/buy', { kind: 'pack', id: 'fiesta' }), 404, 'not_found');
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['fiesta'], difficulty: 1 }), 404, 'not_found');
  assert.throws(() => rewards.grant(id, { packs: ['fiesta'] }));
  assert.throws(() => packs.addOwned(id, 'fiesta', 'gift'));
  assert.ok(!packs.ownedIds(id).includes('fiesta') && !packs.owns(id, 'fiesta'));
  srv.db.prepare('UPDATE users SET is_teacher = 1 WHERE id = ?').run(id);
  assert.ok(!has((await ok(client.get('/api/packs'))).packs));
  assert.ok(!has(control.panel()));
});

test('abierta: se ve, no se vende, lo da el premio y se juega hasta ganar al jefe; al cerrarla no se pierde nada', async (t) => {
  const srv = await setup(t), { packs, rewards, wallet, control } = srv.services;
  const { client, id } = await srv.registerUser();
  const before = packs.revision();
  assert.equal(packs.openSeasons(['carnaval']), true);
  assert.equal(packs.openSeasons(['carnaval']), false, 'abrirla dos veces no cambia nada');
  assert.ok(packs.revision() > before);
  const mine = async () => (await ok(client.get('/api/packs'))).packs.find((p) => p.id === 'fiesta');
  const pack = await mine();
  assert.deepEqual([pack.owned, pack.unlockProgress.type, pack.unlockProgress.current, pack.unlockProgress.done], [false, 'season', 0, false]);
  wallet.addCoins(id, 50000, 'test');
  const bought = await client.post('/api/shop/buy', { kind: 'pack', id: 'fiesta' });
  assert.ok(bought.status >= 400 && bought.status < 500, String(bought.status));
  const card = (await ok(client.get('/api/shop'))).packs.find((p) => p.id === 'fiesta');
  assert.deepEqual([card.state, card.price, card.howTo], ['locked', null, 'Se gana jugando en su temporada.']);
  await fails(client.post('/api/games', { mode: 'classic', packIds: ['fiesta'], difficulty: 1 }), 403, 'locked');
  rewards.grant(id, { packs: ['fiesta'] });
  assert.equal((await mine()).owned, true);

  for (let level = 1; level <= 10; level += 1) {
    let { question } = await ok(client.post('/api/games', { mode: 'adventure', packId: 'fiesta', level, ...NOW }));
    while (question) {
      assert.equal(question.packId, 'fiesta');
      const next = await ok(sendAnswer(client, question, { answer: rightAnswer(srv, question) }, { advance: true }));
      assert.equal(next.result.correct, true, question.id);
      ({ question } = next);
    }
  }
  const planet = (await ok(client.get('/api/adventure'))).planets.find((p) => p.packId === 'fiesta');
  assert.deepEqual([planet.levelsCleared, planet.bossBeaten], [10, true]);

  control.update(id, { packs: { fiesta: false } });
  assert.equal(control.isPackOn('fiesta'), false);
  packs.openSeasons([]);
  assert.equal(await mine(), undefined);
  packs.openSeasons(['carnaval']);
  assert.deepEqual([packs.owns(id, 'fiesta'), control.isPackOn('fiesta')], [true, false], 'sigue siendo suyo, y apagado si estaba apagado');
});
