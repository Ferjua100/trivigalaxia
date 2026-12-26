// TriviGalaxia · Arte — EMOTES: los dibujos animados que se mandan en las partidas (docs/EMOTES.md; cómo se usan, docs/CLIENT.md §9.4 bis).
//   emoteEl(id, { size, moving, title })   → <svg> con .play(), .still(), .destroy() y .ready (promesa: ¿ha salido el dibujo?)
//   emoteStill(id, { size, title })        → <img> quieta, para la rueda y la mochila: una sola pieza, que se dibuja una vez y se guarda
//   hasEmote(id) · emoteMs(id) · loadEmote(id) · drawEmote(id) · EMOTE_IDS
//
// Aquí no hay ningún dibujo: los suyos, los de los guías que salen en ellos y /css/emotes.css se piden al usar el primero. El nodo se
// devuelve al momento y se rellena al llegar. Si algo falla, `ready` da false y no salta nada: quien lo usa pone el emoji de siempre.
import { root, uid } from '../core.js';

// En qué archivo está cada uno y lo que dura una vuelta: el mismo número que su --t en emotes.css (lo vigila el test)
const EMOTES = {
  hola: ['primeros', 4000], ostras: ['primeros', 3600], pienso: ['primeros', 4400], encanta: ['primeros', 4000], uf: ['primeros', 4600], calma: ['primeros', 5000],
  choca: ['gente', 1600], chocados: ['gente', 2400], risa: ['gente', 3800], llanto: ['gente', 3200], baile: ['gente', 2400], aplauso: ['gente', 2800], piedra: ['gente', 4600], sueno: ['gente', 4000], fiesta: ['gente', 4000], animo: ['gente', 1800],
  jaque: ['juegos', 3600], mascuatro: ['juegos', 4000], lapiz: ['juegos', 3600], despegue: ['juegos', 4400], hula: ['juegos', 1400], escalera: ['juegos', 3600], globo: ['juegos', 4000],
};
const ARCHIVO = { primeros: () => import('./primeros.js'), gente: () => import('./gente.js'), juegos: () => import('./juegos.js') };
const CSS = '/css/emotes.css', QUIETO_MS = 2500;

/** Los que ya están dibujados. `chocados` es el choque entre dos: no se manda, sale cuando alguien contesta a `choca`. */
export const EMOTE_IDS = Object.keys(EMOTES);
export const hasEmote = (id) => Object.hasOwn(EMOTES, id);

/** «Menos movimiento», el del juego o el del aparato: lo mismo que mira ../art.css. */
const sinMoverse = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Lo que tiene que estar en pantalla para que el chiste acabe: las vueltas enteras que más se acerquen a 4 segundos (salen de 2,8 a 5). Quieto, 2,5 s. */
export function emoteMs(id, { moving = true } = {}) {
  if (!hasEmote(id) || !moving || sinMoverse()) return QUIETO_MS;
  const vuelta = EMOTES[id][1];
  return vuelta * Math.max(1, Math.round(4000 / vuelta));
}

let hoja = null;
const estilos = async () => { const { useCss } = await import('../../core/dom.js'), l = await useCss(CSS); if (!l.sheet?.cssRules.length) throw new Error('falta emotes.css'); };
/** Un <svg> nuevo, con los movimientos en marcha y sin tope: para la galería, las láminas y quien vaya a guardarlo. En las pantallas, emoteEl(). */
export async function drawEmote(id) {
  if (!hasEmote(id)) throw new Error(`emote desconocido: ${id}`);
  const [dibujos] = await Promise.all([ARCHIVO[EMOTES[id][0]](), hoja ??= estilos().catch((e) => { hoja = null; throw e; })]);
  return dibujos[id]();
}

const moldes = new Map();
/** El molde de cada uno se dibuja una vez. Si no ha llegado, la próxima vez se vuelve a pedir (Safari no lo hace hasta que se recarga la página: docs/CLIENT.md §4.10 ter). */
function molde(id) {
  if (!moldes.has(id)) moldes.set(id, drawEmote(id).catch((e) => { moldes.delete(id); throw e; }));
  return moldes.get(id);
}
/** Lo va pidiendo sin pintar nada: true cuando se puede usar, false si no existe o no ha llegado. Nunca falla. */
export const loadEmote = (id) => molde(id).then(() => true, (e) => { console.warn('[emotes]', id, e); return false; });

/** Copia de un molde con sus propios ids: si dos compartieran degradados, al irse uno el otro se quedaría sin color. */
function copia(svg) {
  const c = svg.cloneNode(true), nuevos = new Map();
  for (const n of c.querySelectorAll('[id]')) { const id = uid(); nuevos.set(n.id, id); n.id = id; }
  for (const n of c.querySelectorAll('*')) for (const a of ['fill', 'stroke', 'clip-path', 'href']) { const m = /^(?:url\()?#([^)]+)/.exec(n.getAttribute(a) ?? ''); if (nuevos.has(m?.[1])) n.setAttribute(a, m[0].replace(m[1], nuevos.get(m[1])) + (a === 'href' ? '' : ')')); }
  return [...c.children].filter((n) => n.tagName !== 'title');
}

// Como mucho cuatro moviéndose a la vez, tres en pantallas pequeñas (docs/EMOTES.md §10). Los demás salen quietos.
const vivos = new Map(), chica = '(max-width: 599px), (max-height: 499px)';
function cabe(svg) {
  const ahora = performance.now();
  for (const [n, desde] of vivos) if (!n.isConnected && ahora - desde > 1000) vivos.delete(n);      // se fue de la página sin despedirse
  return [...vivos.keys()].filter((n) => n !== svg).length < (matchMedia(chica).matches ? 3 : 4);
}

/**
 * Un emote. Nace en su postura quieta y, con `moving`, se pone en marcha en cuanto está dibujado.
 *   play()     empieza desde el principio, sin parar. Devuelve false si se queda quieto: «menos movimiento», o ya hay cuatro moviéndose
 *   still()    su postura clave        destroy()  se quita de la página y deja su sitio a otro
 * `size`: lado en px, cadena CSS o null (lo dimensiona tu CSS). `title`: con él, se anuncia; sin él, es un adorno.
 * @param {string} id @param {{size?:number|string|null, moving?:boolean, title?:string}} o
 */
export function emoteEl(id, { size = 130, moving = true, title } = {}) {
  const svg = root('0 0 260 260', { size, title, cls: `em em--${id} em--quieto` });
  let dibujado = false, quiere = moving, fuera = false;
  svg.play = () => {
    quiere = true;
    if (!dibujado || fuera || sinMoverse() || !cabe(svg)) return false;
    svg.classList.add('em--quieto'); svg.getBoundingClientRect(); svg.classList.remove('em--quieto');      // desde el principio
    vivos.set(svg, performance.now());
    return true;
  };
  svg.still = () => { quiere = false; vivos.delete(svg); svg.classList.add('em--quieto'); };
  svg.destroy = () => { fuera = true; svg.still(); svg.remove(); };
  svg.ready = molde(id).then((m) => {
    if (fuera) return false;
    svg.append(...copia(m)); dibujado = true;
    if (quiere) svg.play();
    return true;
  }).catch((e) => { console.warn('[emotes]', id, e); return false; });
  return svg;
}

const fotos = new Map(), hechas = new Map();
/** La postura quieta en una sola imagen: se le pregunta al navegador dónde queda cada pieza y se escribe en el propio dibujo, ya sin hoja de estilos. */
async function foto(id) {
  const svg = root('0 0 260 260', { size: 260, cls: `em em--${id} em--quieto` }), cuarto = document.createElement('div');
  svg.append(...copia(await molde(id)));
  cuarto.setAttribute('aria-hidden', 'true');
  Object.assign(cuarto.style, { position: 'fixed', left: '-300px', top: '0', width: '260px', height: '260px', visibility: 'hidden', pointerEvents: 'none' });
  cuarto.append(svg); document.body.append(cuarto);
  try {
    const piezas = [...svg.querySelectorAll('*')].filter((n) => !n.closest('defs'));
    const pose = piezas.map((n) => { const s = getComputedStyle(n); return [s.opacity, n.hasAttribute('transform') ? 'none' : s.transform, s.transformOrigin]; });
    piezas.forEach((n, i) => {
      const [opacity, matriz, centro] = pose[i];
      if (+opacity === 0) { n.remove(); return; }
      if (+opacity < 1) n.setAttribute('opacity', opacity);
      if (matriz !== 'none') { const [x, y] = centro.split(' ').map(parseFloat); n.setAttribute('transform', x || y ? `translate(${x} ${y}) ${matriz} translate(${-x} ${-y})` : matriz); }
      n.removeAttribute('class'); n.removeAttribute('style');
    });
    svg.removeAttribute('class');
    return URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
  } finally { cuarto.remove(); }
}
/**
 * Un emote quieto y barato: una <img>. La segunda vez que se pide ya está hecha y sale al momento. `ready`, como en emoteEl().
 * @param {string} id @param {{size?:number|null, title?:string}} o
 */
export function emoteStill(id, { size = 48, title = '' } = {}) {
  const img = new Image();
  img.className = 'em-foto'; img.alt = title; img.draggable = false;
  if (size != null) img.width = img.height = size;
  const pon = (url) => { img.src = url; return true; };
  if (hechas.has(id)) { img.ready = Promise.resolve(pon(hechas.get(id))); return img; }
  if (!fotos.has(id)) fotos.set(id, foto(id).then((url) => { hechas.set(id, url); return url; }).finally(() => fotos.delete(id)));
  img.ready = fotos.get(id).then(pon).catch((e) => { console.warn('[emotes]', id, e); return false; });
  return img;
}
