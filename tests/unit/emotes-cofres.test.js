// Los emotes en los cofres (docs/EMOTES.md §6): un sorteo aparte y al final. Lo de siempre sale IGUAL que en la versión publicada, con las mismas semillas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHEST_EMOTE_CHANCE } from '../../shared/emotes.js';
import { createRng } from '../../server/lib/rng.js';
import { drawAll, openChests } from '../emotes-kit.js';
import { createTestContext } from '../helpers.js';

const { version, chests: CHESTS, loot, levels } = JSON.parse(readFileSync(new URL('../fixtures/emotes-publicada.json', import.meta.url), 'utf8'));
const HERE = new URL('../../', import.meta.url);
const POOL = ['cactus', 'papel', 'pinguino', 'pompas', 'sueno'];

async function setup(t) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const open = (userId, type, rng) => tc.services.chests.open(userId, tc.services.inventory.addChest(userId, type, 'test'), rng && { rng });
  return { ...tc, open, drawn: () => drawAll(tc), forget: (userId) => tc.db.prepare('DELETE FROM owned_emotes WHERE user_id = ?').run(userId) };
}

test('240 cofres con las semillas de la versión publicada: monedas, gemas, comodines, objetos, ayudas, logros y cuenta, iguales uno a uno', async () => {
  for (const prepare of [() => {}, drawAll]) {      // con los que se sale y con los 50
    const now = await openChests(HERE, { prepare });
    for (const [who, list] of Object.entries(CHESTS)) for (const [i, line] of list.entries()) assert.equal(now.chests[who][i], line, `${who}, cofre ${i + 1}`);
    assert.deepEqual([now.loot, now.levels], [loot, levels], 'los porcentajes que se enseñan y la tabla de niveles');
  }
  assert.ok(CHESTS.crucigramas.some((line) => line.includes('help.')) && CHESTS.completa.some((line) => line.includes('.true.')), 'la muestra lleva ayudas y repetidos');
});

test('y contra la versión publicada de verdad, si se dice dónde está (TG_PUBLICADA)', { skip: !process.env.TG_PUBLICADA && 'sin TG_PUBLICADA' }, async () => {
  assert.deepEqual({ version, ...await openChests(`file://${process.env.TG_PUBLICADA}/`) }, { version, chests: CHESTS, loot, levels });
});

test('sale con la probabilidad de cada cofre, y los cinco por igual', async (t) => {
  const { services, forget, drawn, createUser } = await setup(t), { id } = createUser(), { emotes } = services, seen = {};
  drawn();
  for (const [type, chance] of Object.entries(CHEST_EMOTE_CHANCE)) {
    let n = 0;
    for (let i = 0; i < 6000; i += 1) {
      const got = emotes.fromChest(id, { type }, createRng(`${type}-${i}`));
      if (got) { n += 1; seen[got.id] = (seen[got.id] ?? 0) + 1; forget(id); }
    }
    assert.ok(Math.abs(n / 6000 - chance) < 0.02, `${type}: ${n / 60} %`);
  }
  assert.deepEqual(Object.keys(seen).toSorted(), POOL);
  const total = Object.values(seen).reduce((a, b) => a + b);
  for (const [emote, n] of Object.entries(seen)) assert.ok(Math.abs(n / total - 0.2) < 0.03, `${emote}: ${(100 * n) / total} %`);
  assert.equal(emotes.fromChest(id, { type: 'del-futuro' }, createRng('x')), null);
});

test('nunca uno repetido, y con todos conseguidos ni se sortea; lo que sale es suyo, se ve en el cofre y se celebra ahí', async (t) => {
  const { services, open, drawn, createUser } = await setup(t), ana = createUser(), { emotes } = services;
  const lucky = (seed) => Object.assign(createRng(seed), { chance: () => true });
  const only = open(ana.id, 'wood', lucky('a'));
  assert.deepEqual([only.contents.at(-1), only.rewards.emotes], [{ type: 'emote', id: 'sueno', name: 'Qué sueñito', rarity: 'raro' }, ['sueno']], 'de los dibujados, por ahora solo ese');
  assert.deepEqual(emotes.pending(ana.id), { ids: ['sueno'], before: false });
  assert.deepEqual([open(ana.id, 'gold', lucky('b')).rewards.emotes, emotes.fromChest(ana.id, { type: 'gold' }, { chance: () => assert.fail('no hay nada que sortear') })], [undefined, null]);
  drawn();
  const got = Array.from({ length: 6 }, (_, i) => open(ana.id, 'gold', lucky(`c${i}`)).rewards.emotes?.[0]);
  assert.deepEqual([got.slice(0, 4).toSorted(), got.slice(4)], [POOL.filter((id) => id !== 'sueno'), [undefined, undefined]]);
  assert.equal(emotes.list(services.users.getById(ana.id)).emotes.filter(({ id, owned }) => POOL.includes(id) && owned).length, 5);
  // Comprado en la tienda, ya no sale: y al revés, el del cofre ya no se vende.
  const leo = createUser();
  for (const id of POOL.slice(1)) emotes.grant(leo.id, id, 'tienda');
  assert.deepEqual(open(leo.id, 'wood', lucky('d')).rewards.emotes, ['cactus']);
  assert.throws(() => services.shop.buy(leo.id, { kind: 'emote', id: 'cactus' }), { code: 'already_owned' });
});
