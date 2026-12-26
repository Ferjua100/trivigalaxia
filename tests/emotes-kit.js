// Utilidades de los tests de los emotes (tests/**/emotes-*.test.js, docs/EMOTES.md).
import { createHash } from 'node:crypto';
import { EMOTES } from '../shared/emotes.js';
import { ok } from './solo-kit.js';

/** Como si ya estuvieran dibujados los 50: así se prueban todas las formas de conseguirlos. Los del clan esperan igual. */
export const drawAll = (srv) => srv.services.emotes.setDrawn(EMOTES.map((emote) => ({ ...emote, dibujo: 1 })));
export const emotesOf = (who) => ok(who.client.get('/api/emotes'));
export const cardOf = async (who, id) => (await emotesOf(who)).emotes.find((emote) => emote.id === id);
/** Lo que queda por celebrar, como lo dice GET /api/me (que de paso da lo ya ganado). */
export const notice = async (who) => (await ok(who.client.get('/api/me'))).notices.emotes;
/** ['risa/logro', 'globo/deberes:antes'] */
export const rowsOf = (srv, who) => srv.db.prepare('SELECT emote_id AS id, source FROM owned_emotes WHERE user_id = ? ORDER BY emote_id').all(who.id).map(({ id, source }) => `${id}/${source}`);
export const give = (srv, who, ...ids) => { for (const id of ids) srv.services.emotes.grant(who.id, id, 'logro'); };
export const count = (srv, who, counters) => { for (const [key, n] of Object.entries(counters)) srv.services.activity.maxCounter(who.id, key, n); };
/** Estrellas de la Campaña: { alfa: [3, 3, 1] } = niveles 1, 2 y 3. */
export const stars = (srv, who, planets) => {
  const add = srv.db.prepare('INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, updated_at) VALUES (?, ?, ?, ?, 1, 1, 1, 1)');
  for (const [pack, list] of Object.entries(planets)) list.forEach((n, i) => { if (n) add.run(who.id, pack, i + 1, n); });
};

/**
 * Abre la misma tanda de cofres, con las mismas semillas, con el código que haya en `root` (esta versión o la publicada), y lo resume en una línea por cofre:
 * lo que sale, lo que da y cómo queda la cuenta. Quita los emotes, que es lo único que puede ser distinto.
 * `chests` y `levels` de tests/fixtures/emotes-publicada.json se hicieron con ella y la versión publicada antes de los emotes (16fbac2).
 * @param {string|URL} root carpeta del proyecto, como URL y acabada en / @param {{ prepare?: (tc: object) => void }} [o]
 */
export async function openChests(root, { prepare = () => {} } = {}) {
  const load = (file) => import(new URL(file, root).href);
  const [{ createTestContext }, { createRng }, loot, { LEVEL_TRACK }] = await Promise.all(['tests/helpers.js', 'server/lib/rng.js', 'server/data/loot.js', 'shared/levels.js'].map(load));
  const tc = await createTestContext(), { activity, inventory, chests } = tc.services;
  try {
    prepare(tc);
    tc.setNow('2026-03-02T10:00:00Z');
    const PEOPLE = {
      nueva: () => {},
      crucigramas: (id) => activity.maxCounter(id, 'cw:bar', 5),                                                              // le tocan además ayudas
      completa: (id) => { for (const item of loot.droppableItems(['comun', 'raro', 'epico', 'legendario'])) inventory.grantItem(id, item.kind, item.id, 'test'); },      // todo repetido: monedas
    };
    const opened = {};
    for (const [name, start] of Object.entries(PEOPLE)) {
      const { id } = tc.createUser({ username: `Unit${name}` });
      start(id);
      opened[name] = Array.from({ length: 80 }, (_, i) => {
        const type = ['wood', 'wood', 'silver', 'gold'][i % 4], { contents, rewards, wallet } = chests.open(id, inventory.addChest(id, type, 'test'), { rng: createRng(`${name}-${i}`) });
        const { emotes, achievements, ...rest } = rewards;
        return [type, contents.filter((entry) => entry.type !== 'emote').map(({ type: what, name: _name, emoji: _emoji, ...entry }) => [what, ...Object.values(entry)].join('.')).join(' '),
          JSON.stringify(Object.fromEntries(Object.entries(rest).filter(([, value]) => (typeof value === 'object' ? Object.keys(value).length : value)))), achievements.map((a) => `${a.id}/${a.tier}`).join(' '), wallet.coins, wallet.gems].join(' | ');
      });
    }
    return { chests: opened, loot: Object.fromEntries(['wood', 'silver', 'gold'].map((type) => [type, loot.describeLoot(type)])), levels: createHash('sha256').update(JSON.stringify(LEVEL_TRACK)).digest('hex') };
  } finally { await tc.close(); }
}
