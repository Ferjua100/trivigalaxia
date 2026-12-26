// Utilidades de los tests de los emotes (tests/**/emotes-*.test.js, docs/EMOTES.md).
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
