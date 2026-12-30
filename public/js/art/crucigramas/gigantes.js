// TriviGalaxia · Arte — CRUCIGRAMAS: el sitio del gigante en cada mapa (docs/CRUCIGRAMAS.md §13 y «Arte de los gigantes y del nivel experto»).
// Un hito grande dentro de la ilustración, junto al final del camino y sin pisar ninguna de las veinte paradas. Cuatro estados que se
// distinguen por la forma y el texto, no solo por el color:
//   cerrado    su hueco en gris con un candado · nuevo  abierto y sin empezar: a todo color, con borde dorado y destellos
//   a-medias   pintado hasta la mitad · hecho  a todo color, con su escarapela y sus estrellas
// Muestra: /dev/gigantes.html. Estilos: ./gigantes.css (CRU_GIANT_CSS). Cada dibujo vive en ./gigantes/<mapa>.js y se pide al usarlo.
import { h } from '../../core/dom.js';
import { root, defs, P, C, E, R, g, starD, spark, stroke, f } from '../core.js';
import { icon } from '../icons.js';
import { kit, W, H } from './kit.js';
import { mapInfo } from './mapas.js';
import './gigantes/piezas.js';      // lo usan todos: aquí baja con esta hoja; pedido por cada gigante era otra espera más

export const CRU_GIANT_CSS = '/js/art/crucigramas/gigantes.css';
/** Dónde se apoya cada hito, en el lienzo de 2400 × 1240: [x del centro, y del suelo, escala, y cuánto cuelga la chapa si hay
 *  sitio debajo (en tanto por ciento de su alto)]. Por encima de y = 1010: en el móvil, más abajo está el botón de jugar. */
export const GIANT_SPOTS = Object.freeze({
  barrio: [1870, 742, 0.8], campamento: [1880, 985, 0.8, 15], atracciones: [2254, 912, 0.9], pirata: [1826, 956, 0.75, 15], abuela: [2120, 880, 0.95], hotel: [2286, 970, 0.79],
  teatro: [2264, 850, 0.88], detectives: [2016, 903, 0.71, 50], puerto: [1915, 766, 0.8, 35], jardin: [2252, 914, 0.88], jugueteria: [2268, 972, 1.02], robots: [1956, 990, 0.82],
  castillo: [1985, 1000, 0.86], pasteleria: [1924, 985, 0.9], nieve: [1800, 968, 0.88], oeste: [1965, 985, 1], tren: [1782, 1005, 0.8], aeropuerto: [1690, 560, 1.05], magia: [2215, 988, 0.72], granja: [1738, 962, 0.9],
});
/** Qué es el hito de cada mapa, para quien no ve el dibujo. */
export const GIANT_NAMES = Object.freeze({
  barrio: 'el quiosco de música', campamento: 'la casa del árbol', atracciones: 'la gran carpa', pirata: 'la tortuga gigante', abuela: 'la casa de muñecas', hotel: 'la tarta de cinco pisos',
  teatro: 'el piano de cola', detectives: 'la caja fuerte', puerto: 'el submarino', jardin: 'el invernadero', jugueteria: 'la jirafa de peluche', robots: 'el robot más grande',
  castillo: 'el trono', pasteleria: 'la casa de jengibre', nieve: 'el muñeco de nieve', oeste: 'el depósito de agua', tren: 'el baúl de viaje', aeropuerto: 'el globo', magia: 'el gran caldero', granja: 'el espantapájaros',
});
const CAJA = { x: -165, y: -356, w: 330, h: 376 };

/** De los datos de la API (`giant` de GET /crosswords) al estado del dibujo. */
export const giantState = ({ open, started, stars } = {}) => (stars ? 'hecho' : !open ? 'cerrado' : started ? 'a-medias' : 'nuevo');

const HITOS = new Map(), pedir = (map) => import(`./gigantes/${map}.js`).then((mod) => { HITOS.set(map, mod); return mod; });
/**
 * El hito como <svg>, sin botón ni textos: para el álbum, la portada o el final. Se devuelve al momento y el dibujo llega enseguida (`svg.listo`,
 * una promesa); la segunda vez ya está. Sin `size`, lo mide su contenedor.
 * @param {string} map
 * @param {'cerrado'|'nuevo'|'a-medias'|'hecho'} [state]
 * @param {{ size?: number|string|null, title?: string, animated?: boolean }} [o]
 * @returns {SVGSVGElement & { listo: Promise<void> }}
 */
export function giantEl(map, state = 'nuevo', { size = null, title, animated = false } = {}) {
  if (!GIANT_SPOTS[map]) throw new Error(`Mapa sin gigante: ${map}`);
  const s = root(`${CAJA.x} ${CAJA.y} ${CAJA.w} ${CAJA.h}`, { size, title, cls: `cru-hito cruc-gig es-${state}` });
  const pon = (mod) => pintar(s, map, mod, state, animated);
  s.listo = HITOS.has(map) ? Promise.resolve(pon(HITOS.get(map))) : pedir(map).then(pon).catch(() => {});
  return s;
}
function pintar(s, map, { silueta, hito, enElAire = false }, state, animated) {
  const d = defs(), k = kit(d);
  const borde = (c, w, more) => P(silueta, c, { ...stroke(c, w), ...more });
  const gris = () => P(silueta, k.vv('#97A0BE', '#5E6786'), stroke('#454D6B', 5));
  const nodos = enElAire ? [] : [E(0, 2, 138, 15, '#12142E', { opacity: 0.3 })];
  if (state === 'cerrado') nodos.push(borde('#454D6B', 24), borde('#E6EAF6', 18), gris(), P(silueta, null, stroke('#FFFFFF', 3, { 'stroke-dasharray': '2 13', opacity: 0.55, transform: 'translate(0 -8) scale(.92)' })));
  else {
    if (state === 'nuevo') nodos.push(g({ class: animated ? 'cru-hito__brillo' : null }, [borde('#FFE27A', 34, { opacity: 0.45 })]));
    nodos.push(borde('#7A4300', 23), borde(state === 'a-medias' ? '#FFFFFF' : '#FFD23F', 17));
    if (state === 'a-medias') {
      // por abajo ya tiene color; por arriba sigue el hueco. El corte es una onda, como la pintura a medio dar.
      const onda = 'M-170-168Q-142-190-114-168T-58-168T-2-168T54-168T110-168T166-168', clip = d.clip(P(`${onda}V30H-170Z`));
      nodos.push(gris(), g({ 'clip-path': clip }, plano(hito(k))), g({ 'clip-path': d.clip(P(silueta)) }, [P(onda, null, stroke('#7A4300', 12)), P(onda, null, stroke('#FFFFFF', 7))]));
    } else nodos.push(hito(k));
    if (state === 'nuevo') nodos.push(g({ fill: '#FFFFFF', stroke: '#9A5A00', 'stroke-width': 2 }, [[-128, -300, 19], [134, -250, 15], [-146, -120, 12], [146, -96, 11]].map(([x, y, r], i) => g({ class: animated ? `tga-twinkle tga-d${i + 1}` : null }, [spark(x, y, r, false)]))));
    if (state === 'hecho') nodos.push(medallon(k, map === 'robots' ? -126 : 118));
  }
  s.append(d.el, ...plano(nodos));
}
const plano = (n) => (Array.isArray(n) ? n.flat(9).filter(Boolean) : [n]);
/** Escarapela de «hecho», en la esquina que quede libre: cinta roja y una marca. */
function medallon(k, x) {
  return g({ transform: `translate(${x} -292)` }, [P('M-16 22L-26 62L-8 52L0 66L4 24ZM16 22L28 58L10 52L4 66L-2 24Z', k.v('#E2402F'), stroke('#7F1D1D', 4)), P(starD(0, 0, 38, 32, 14), k.r('#FFD23F', 0.45, 0.2), stroke('#8A5200', 5)), C(0, 0, 24, '#1F8A5B', stroke('#0C4A30', 4)), P('M-11 0L-3 9L12-9', null, stroke('#FFFFFF', 7))]);
}
/** Tres casillas, la del medio dorada: el dibujito de la chapa. */
const mini = () => { const s = root('0 0 18 50', { cls: 'cru-gigante__mini' }); s.append(...[0, 1, 2].map((i) => R(1.5, 1.5 + i * 16, 15, 15, 3.4, i === 1 ? '#FFC22E' : '#FFFFFF', stroke('#7A4A1E', 2.4)))); return s; };
const estrella = (si) => { const s = root('0 0 24 24', { cls: 'cru-gigante__estrella' }); s.append(P(starD(12, 12.6, 10.4, 5), si ? '#FFD23F' : '#FFF6E0', stroke(si ? '#9A5A00' : '#B99B74', 2.4))); return s; };

/**
 * El hito como parada del mapa: un botón con su dibujo y su chapa.
 * @param {{ map: string, open: boolean, started?: boolean, stars?: number, missing?: number, onOpen?: (state) => void, animated?: boolean }} o   los campos de `giant` en la API
 * @returns {{ el: HTMLButtonElement, state: string, ready: Promise<void>, pop(): void }}
 */
export function giantSpotArt({ map, open, started = false, stars = 0, missing = 0, onOpen, animated = true }) {
  const state = giantState({ open, started, stars }), [x, y, s, cae = 0] = GIANT_SPOTS[map], pct = (v, t) => `${f(v / t * 1000) / 10}%`;
  const chapa = { cerrado: [h('span', h('b', 'El gigante'), h('small', h('span.cru-gigante__te', missing === 1 ? 'Te falta ' : 'Te faltan '), h('span', String(missing))))], nuevo: [mini(), h('span', h('b', 'El gigante'), h('small', '¡Abierto!'))], 'a-medias': [mini(), h('span', h('b', 'El gigante'), h('small', 'A medias'))],
    hecho: [h('span.cru-gigante__estrellas', [1, 2, 3].map((n) => estrella(n <= stars)))] }[state];
  const dicho = { cerrado: `cerrado. ${missing === 1 ? 'Te falta 1 crucigrama' : `Te faltan ${missing} crucigramas`} de este mapa para abrirlo`, nuevo: 'abierto y sin empezar', 'a-medias': 'a medias', hecho: `hecho, ${stars} de 3 estrellas${started ? '. Lo estás repitiendo' : ''}` }[state];
  const dibujo = h('span.cru-gigante__dibujo');
  const el = h('button.cru-gigante', { type: 'button', class: [`es-${state}`, { 'con-aviso': started && open }], data: { map }, aria: { label: `El gigante ${`de ${mapInfo(map).name}`.replace(/^de El /, 'del ').replace(/^de La /, 'de la ')}: ${GIANT_NAMES[map]}, ${dicho}` }, 'on:click': () => onOpen?.(state),
    style: { left: pct(x + CAJA.x * s, W), top: pct(y + CAJA.y * s, H), width: pct(CAJA.w * s, W), height: pct(CAJA.h * s, H), '--cae': `${cae}%` } }, dibujo, h('span.cru-gigante__chapa', { aria: { hidden: 'true' } }, chapa));
  const svg = giantEl(map, state, { animated });
  dibujo.append(svg); if (state === 'cerrado') dibujo.append(h('span.cru-gigante__candado', icon('candado', { size: null })));
  return { el, state, ready: svg.listo, pop() { el.classList.remove('da-un-bote'); void el.offsetWidth; el.classList.add('da-un-bote'); } };
}

/**
 * Pone el gigante en un mapa ya montado (el `el` de mapArt o de expertMapArt). Va detrás de las paradas en pantalla y después de ellas al
 * moverse con el tabulador. Devuelve lo de giantSpotArt y center(suave), que desliza el mapa hasta él: si no cabe entero a lo alto,
 * baja hasta el final mientras asome medio gigante, para que se vea también el camino (en el aeropuerto el globo está arriba y los niveles, debajo).
 */
export function putGiant(mapa, o) {
  const lienzo = mapa.querySelector('.cru-mapa__lienzo'), pieza = giantSpotArt(o), [x, y, s] = GIANT_SPOTS[o.map];
  lienzo.classList.add('con-gigante'); lienzo.append(pieza.el);
  return { ...pieza, center(suave = false) { mapa.scrollTo({ left: lienzo.offsetWidth * x / W - mapa.clientWidth / 2, top: mapa.scrollHeight - mapa.clientHeight > 60 ? lienzo.offsetHeight * (y - 170 * s) / H : 0, behavior: suave ? 'smooth' : 'auto' }); } };
}
