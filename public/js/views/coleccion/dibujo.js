// TriviGalaxia — el dibujo de un emote fuera de las partidas (Mi colección, tienda, cofres, niveles, ayuda): el de art/emotes y, si no llega, su emoji
// de siempre en el mismo sitio y con el mismo tamaño. Así nunca queda un hueco vacío (docs/EMOTES.md §6).
import { emoteEl, emoteStill } from '/js/art/emotes/index.js';
import { EMOTES as EMOJIS } from '/shared/constants.js';
import { findEmote } from '/shared/emotes.js';

const emoji = (id) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="50" font-size="68" text-anchor="middle" dominant-baseline="central">${EMOJIS[findEmote(id)?.viejo ?? 0]}</text></svg>`)}`;

/** Quieto: la misma <img> que emoteStill(). @param {string} id @param {{ size?: number|null, title?: string }} [o] */
export function emoteQuieto(id, o) {
  const img = emoteStill(id, o);
  img.ready.then((bien) => { if (!bien) img.src = emoji(id); });
  return img;
}
/** Moviéndose, con los mismos mandos que emoteEl(): quien lo pone llama a su destroy(). */
export function emoteMovido(id, o) {
  const svg = emoteEl(id, o);
  svg.ready.then((bien) => { if (!bien && svg.isConnected) svg.replaceWith(emoteQuieto(id, o)); });
  return svg;
}
