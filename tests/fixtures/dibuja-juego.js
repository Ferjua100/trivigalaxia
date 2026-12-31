// «Dibuja y adivina» montado sobre la base de mesas SOLO PARA LOS TESTS: palabras inventadas y una comparación de texto muy simple. Enseña cómo encaja en el adaptador de
// docs/CLASICOS.md §5.1; el de verdad (server/realtime/tables-lib/games/draw.js) pondrá las palabras de content/dibuja/ y su manera de comparar.
//
//   juego({ words, judge })   el adaptador          bank(per)   tarjetas de mentira, de cada tipo
//   SERVER                    la marca de lo que dice el servidor: la primera raya la manda él, no la pantalla. Es un símbolo, así que no puede venir en un mensaje
import { GAME, LOOSE, TYPE_IDS, defaultConfig, endOf, eventMs, howFor, mergeConfig, seatsOf, variantOf } from '../../shared/clasicos/dibuja/opciones.js';
import * as R from '../../shared/clasicos/dibuja/reglas.js';

export const SERVER = Symbol('servidor');
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
export const bank = (per = 20, types = TYPE_IDS) => Object.fromEntries(types.map((type) => [type, Array.from({ length: per }, (_, i) => ({ w: `${type}${LETTERS[Math.floor(i / 26)]}${LETTERS[i % 26]}` }))]));
/** Es esa, o no. A los demás solo se les enseña si está entre las palabras del juego. */
export const exact = (words) => {
  const all = new Set(Object.values(words).flat().map((card) => card.w));
  return (card, text) => ({ verdict: text === card.w ? 'right' : 'no', word: all.has(text) ? text : null });
};
export function juego({ words = bank(), judge = exact(words) } = {}) {
  return Object.freeze({
    id: GAME.id, slug: GAME.slug, client: GAME.client, seats: Object.freeze({ min: 2, usual: 4, max: (config) => seatsOf(config).max }),
    config: Object.freeze({ defaults: defaultConfig, merge: mergeConfig }), variantOf, clock: () => ({ kind: 'turn' }), loose: LOOSE, animMs: eventMs,
    create: ({ config, seats, starter, before = null }, rnd) => R.newGame({ config, words, starter, seen: before?.seen ?? [], seats: seats.map(({ base, how, draws, team }) => ({ base, how: howFor(config, base, how ?? null), draws, team })) }, rnd),
    act(state, seat, { type, n, text, on, how, [SERVER]: trusted }, rnd) {
      if (type === 'ink' && !trusted) return { error: 'validation' };
      if (type !== 'guess') return R.act(state, seat, { type, n, on, how }, rnd);
      return typeof text === 'string' && text.length <= 40 && state.card ? R.act(state, seat, { type, n, ...judge(state.card, text) }, rnd) : { error: 'validation' };
    },
    waiting: R.waiting, windows: R.windows, timeout: R.timeout, roundKey: () => 1,
    alarmAt: ({ config }) => endOf(config), alarm: R.ring,
    leave: R.leave, rest: R.rest, unrest: R.unrest, over: R.over, view: R.viewOf, showEvent: R.showEvent, summary: R.summary, nextStarter: R.nextStarter, save: (state) => state, load: (json) => json,
  });
}
