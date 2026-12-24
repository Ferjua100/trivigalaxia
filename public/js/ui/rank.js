// TriviGalaxia — insignia de rango junto al nombre de un jugador (docs/NIVELES.md §2.3).
//
//   import { RankBadge, rankLabel } from '/js/ui/index.js';        // en una vista: '/js/ui/rank.js' (ver más abajo)
//   h('span.fila__avatar', avatarEl(...), RankBadge(user.level, { pin: true }))   // prendida en la esquina del avatar
//   RankBadge(level, { size: 'sm', number: false, animated: false, class })       // suelta, en una línea de texto
//
// Junto a un nombre va PRENDIDA EN SU AVATAR (`pin`): así nunca desplaza ni recorta un nombre largo y se ve siempre,
// también en el móvil y en la pizarra con 30 alumnos. La caja del avatar tiene que ser `position: relative` (game.css).
//
// El rango no viaja por la red: sale del nivel (`rankFor(level)`, shared/levels.js) y lo dibuja `rankEl` (art/ranks.js).
// Sin nivel no hay insignia: los invitados (`level: null`) y las respuestas de antes del Camino (`level` ausente)
// devuelven `null`, que `h()` ignora, así que se puede poner siempre sin preguntar.
//
// Las VISTAS lo importan de '/js/ui/rank.js' y no de la puerta '/js/ui/index.js': una pestaña que se quedó abierta con
// la versión anterior ya tiene cargada su puerta, sin esta pieza, y una vista nueva que se la pidiera no arrancaría.
// Por lo mismo aquí no se importa de forma fija ni la tabla de niveles ni el dibujo: en esa pestaña
// `/shared/levels.js` no casa con su catálogo y `rankEl` no existe; allí, sencillamente, no hay insignias.

import * as art from '../art/index.js';

let levels = null;       // /shared/levels.js en cuanto carga; false si no puede (pestaña de la versión anterior)
const waiting = [];      // insignias pedidas antes de que cargue (solo en el arranque): se rellenan al llegar
import('/shared/levels.js').then((m) => { levels = m; }, () => { levels = false; }).then(() => { for (const fill of waiting.splice(0)) fill(); });

const SIZES = { sm: '1.25rem', md: '1.5rem', lg: '2rem', xl: '2.75rem' };
const cssSize = (size) => (size == null ? null : typeof size === 'number' ? `${Math.round(size / 16 * 1000) / 1000}rem` : SIZES[size] ?? size);

/** Lo que dice un lector de pantalla: «rango Explorador, nivel 12». '' si no hay nivel o la tabla de niveles no ha cargado. */
export function rankLabel(level) {
  const rank = Number.isFinite(level) && levels ? levels.rankFor(level) : null;
  return rank ? `rango ${rank.name}, nivel ${Math.floor(level)}` : '';
}

function draw(level, o) {
  const title = rankLabel(level);
  if (!title || typeof art.rankEl !== 'function') return null;
  const el = art.rankEl(level, { size: null, level: o.number === true, animated: o.animated === true, title });
  if (!el) return null;
  const size = o.pin ? null : cssSize(o.size === undefined ? 'sm' : o.size);
  if (size) { el.setAttribute('width', size); el.setAttribute('height', size); }
  el.classList.add('rank-badge', ...(o.pin ? ['rank-pin'] : []), ...String(o.class ?? '').split(/\s+/).filter(Boolean));
  el.dataset.rank = levels.rankFor(level).id;
  return el;
}

/**
 * Insignia de rango de un nivel, para ponerla junto al nombre. Devuelve el <svg> de `rankEl` con la clase
 * `.rank-badge` (no se encoge en una fila flex y no parte la línea) o `null` si no hay nivel.
 * o: { pin: true → prendida en la esquina del avatar (`.rank-pin`, game.css): es hija de la caja del avatar y su tamaño
 *            sale de ella (el 42 %, nunca menos de 20 px),
 *      size (sin `pin`): 'sm' (20 px, por defecto) | 'md' (24) | 'lg' (32) | 'xl' (44) | px | medida CSS | null (lo
 *            dimensiona tu CSS). Va en rem: crece con «texto grande»,
 *      number: true → con la chapa del número de nivel (solo donde la insignia mide 32 px o más; más pequeña no se lee),
 *      animated, class }
 * Con lector de pantalla dice «rango Explorador, nivel 12» (`rankLabel`).
 */
export function RankBadge(level, o = {}) {
  if (!Number.isFinite(level) || levels === false) return null;
  if (levels) return draw(level, o);
  // la tabla de niveles aún está cargando (solo pasa en el arranque): un hueco que no ocupa nada y se rellena solo
  const hole = document.createComment('rango');
  waiting.push(() => { const el = hole.parentNode ? draw(level, o) : null; if (el) hole.replaceWith(el); else hole.remove(); });
  return hole;
}
