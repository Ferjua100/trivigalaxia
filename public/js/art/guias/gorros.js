// TriviGalaxia · Arte — los gorros de los mapas, puestos en la cabeza de cada guía.
//   guideMapEl('pirata', { guide, size, mood, animated })     como lumiMapEl(), con el guía elegido si no se dice otro
//
// Los gorros están dibujados una sola vez, para la cabeza de Lumi (../crucigramas/iconos.js). Cada guía dice en `gorro` dónde va:
//   gorro: {
//     x, y            punto de SU dibujo donde cae el centro del ala o visera (en Lumi, el punto 120, 96)
//     giro, escala    grados y tamaño (número, o [ancho, alto])
//     mapas: { pirata: { dx, dy, giro, escala }, … }    retoque de un gorro: se suma, y la escala multiplica
//     piezas: { gafas, panuelo, correa }                lo que no va en la cabeza: { x, y, giro, escala } o null para no ponerlo.
//                                                       El pañuelo admite `colores` [luz, tono, borde], si el rojo se pierde en el cuerpo
//   }
// El gorro se cuelga del hueco sitioGorro() del dibujo y el pañuelo, de sitioCuello(). El <svg> lleva además las clases
// `gu-con-gorro` y `gu-gorro-<mapa>`, por si hay que apartar una oreja o un tupé (en <id>.css).
import { defs, g, P, C, stroke } from '../core.js';
import * as iconos from '../crucigramas/iconos.js';       // entero: en una pestaña de la versión anterior no trae gorroEl
import { guideEl } from './index.js';

const ANCLA = { gorro: [120, 96], gafas: [120, 142], panuelo: [120, 203], correa: [88, 96] };   // en el dibujo de Lumi
/** El pañuelo de campamento de los guías. El de Lumi cae a los pies y es un pico suelto; en un cuello, bajo la boca, parecía una lengua. */
const panuelo = (d, [luz, tono, borde] = ['#F4705C', '#D23F3A', '#8E2430']) => { const c = d.lin([[0, luz], [1, tono]]); return g(null, [
  P('M90 204Q120 216 150 204C146 218 134 230 124 236Q120 238 116 236C106 230 94 218 90 204Z', c, stroke(borde, 3.2)), g({ fill: '#FFE9D6' }, [C(106, 215, 2.5), C(120, 219, 2.5), C(134, 215, 2.5), C(113, 226, 2.2), C(127, 226, 2.2)]),
  P('M82 194Q80 190 85 190Q120 209 155 190Q160 190 158 194L156 202Q120 221 84 202Z', c, stroke(borde, 3.2)), P('M89 197Q103 204 118 205', null, stroke('#FFFFFF', 2.4, { opacity: 0.55 })),
]); };
/** Las gafas de la abuela, con un filo oscuro por debajo: el dorado solo se perdía sobre el coral de Brasa y el violeta de Tinta. */
const conFilo = (n) => { const filo = n.cloneNode(true); for (const x of filo.children) { x.setAttribute('stroke', '#6E3F12'); x.setAttribute('stroke-width', 7.4); } n.prepend(filo); return n; };
const par = (e = 1) => (Array.isArray(e) ? e : [e, e]);
const pon = (n, [ax, ay], { x, y, giro = 0, escala = 1 }) => n.setAttribute('transform', `translate(${x} ${y}) rotate(${giro}) scale(${par(escala).join(' ')}) translate(${-ax} ${-ay})`);

function viste(map, svg, guide) {
  const d = defs(), caja = iconos.gorroEl(map, d);
  if (!caja) return;
  svg.prepend(d.el);
  const G = guide?.gorro;
  if (!G) { svg.querySelector('.lm-move').append(caja); return; }          // Lumi
  const sitio = svg.querySelector('.gu-gorro'), cuello = svg.querySelector('.gu-cuello') ?? sitio;
  const { dx = 0, dy = 0, giro = 0, escala = 1 } = G.mapas?.[map] ?? {}, a = par(G.escala), b = par(escala);
  for (const n of [...caja.querySelectorAll('[data-pieza]')]) {
    const nombre = n.getAttribute('data-pieza'), donde = G.piezas?.[nombre], alCuello = nombre === 'panuelo';
    n.remove();
    if (!donde) continue;
    const p = alCuello ? panuelo(d, donde.colores) : nombre === 'gafas' ? conFilo(n) : n;
    pon(p, ANCLA[nombre], donde); (alCuello ? cuello : sitio).append(p);
  }
  pon(caja, ANCLA.gorro, { x: G.x + dx, y: G.y + dy, giro: (G.giro ?? 0) + giro, escala: [a[0] * b[0], a[1] * b[1]] });
  sitio.append(caja);
  svg.classList.add('gu-con-gorro', `gu-gorro-${map}`);
}
export const guideMapEl = (map, opts = {}) => (!iconos.gorroEl ? iconos.lumiMapEl(map, opts) : guideEl({ ...opts, dress: (svg, guide) => viste(map, svg, guide) }));
