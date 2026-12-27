// Clásicos · DIBUJA Y ADIVINA: los marcos de la galería del final (docs/DIBUJA.md).
//
//   cuadroEl(i, dibujo, { word, note, mine, onClick })   un dibujo colgado, con su cartelito. `i`: qué marco le toca, dando la vuelta a MARCOS
//     dibujo   lo que va dentro, de 4 × 3: una miniatura (thumbEl) o el hueco de una lámina (mountLamina)
//     note     una línea debajo: «¡La pillaron!» · `mine`: lleva la etiqueta «El tuyo» · con `onClick`, es un botón: se repite el dibujo
//   MARCOS                                               los nombres, por si se quiere uno en concreto
import { P, C, E, R, g, root, defs, stroke, starD } from '../core.js';
import { kit } from '../crucigramas/kit.js';
import { h } from '/js/core/dom.js';

/** La lámina va siempre en el mismo sitio: 22, 24 y 216 × 162 dentro de 260 × 210 (dibuja-arte.css). */
const X = 22, Y = 24, W = 216, H = 162, HUECO = `M${X} ${Y}V${Y + H}H${X + W}V${Y}Z`, marco = (k, c, edge, light) => [P(`M17 13H243Q256 13 256 26V200Q256 213 243 213H17Q4 213 4 200V26Q4 13 17 13Z${HUECO}`, '#0B0620', { opacity: 0.32, 'fill-rule': 'evenodd' }), P(`M17 5H243Q256 5 256 18V192Q256 205 243 205H17Q4 205 4 192V18Q4 5 17 5Z${HUECO}`, k.v(c, 0.18, 0.2), stroke(edge, 4, { 'fill-rule': 'evenodd' })), P('M12 15H248', null, stroke(light, 3.4, { opacity: 0.75 })), R(X - 2, Y - 2, W + 4, H + 4, 2, null, { stroke: edge, 'stroke-width': 3, opacity: 0.55 })];
const papel = () => [P(`M14 21H252V204H14Z${HUECO}`, '#0B0620', { opacity: 0.34, 'fill-rule': 'evenodd' }), P(`M12 13H248V197H12Z${HUECO}`, '#FFFFFF', { 'fill-rule': 'evenodd' })];
const DIBUJO = {
  madera: (k) => [marco(k, '#C98545', '#6E3F16', '#F3C793'), P('M8 8L22 24M252 8L238 24M8 202L22 186M252 202L238 186', null, stroke('#6E3F16', 3, { opacity: 0.7 })), P('M40 10Q90 15 140 10T232 11M34 197Q90 193 150 198T228 196M10 50Q15 90 10 140M250 60Q245 100 250 150', null, stroke('#8E5526', 2, { opacity: 0.6 }))],
  celo: () => [papel(), ...[[24, 18, -40, '#FF9DC2'], [236, 18, 40, '#7FD8FF']].map(([x, y, a, c]) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-28, -9.500, 56, 19, 1.5, c, { opacity: 0.94 }), P('M-16 -9.500L-25 8M-2 -9.500L-12 9.500M12 -9.500L2 9.500M25 -8L16 9.500', null, stroke('#FFFFFF', 3.4, { opacity: 0.5, 'stroke-linecap': 'butt' }))]))],
  dorado: (k) => [marco(k, '#FFC23C', '#8A5200', '#FFF3C4'), ...[[15, 16], [245, 16], [15, 194], [245, 194]].map(([x, y]) => P(starD(x, y, 10, 5, 6), '#FFF6D0', stroke('#A86A00', 2.6)))],
  pinza: (k) => [P('M-4 9Q130 19 264 9', null, stroke('#D9C9A3', 4)), papel(), ...[66, 194].map((x) => g({ transform: `translate(${x} 14) rotate(${x < 100 ? -4 : 5})` }, [P('M-7 -14Q0 -18 7 -14L5 16H-5Z', k.v('#E9B26C', 0.2, 0.16), stroke('#8E5526', 2.6)), P('M-6 -2H6', null, stroke('#8C93AE', 4)), P('M0 -12V14', null, stroke('#8E5526', 1.6, { opacity: 0.7 }))]))],
  rayas: (k) => { const c = ['#FF6F91', '#FFC928', '#3ED38A', '#45C1FF', '#A67BFF']; return [marco(k, '#FFF6EA', '#4A2A8C', '#FFFFFF'), ...Array.from({ length: 11 }, (_, i) => [C(20 + i * 22, 14.5, 5, c[i % 5]), C(20 + i * 22, 195.500, 5, c[(i + 2) % 5])]).flat(), ...Array.from({ length: 6 }, (_, i) => [C(13, 42 + i * 25, 5, c[(i + 3) % 5]), C(247, 42 + i * 25, 5, c[(i + 1) % 5])]).flat()]; },
  chincheta: (k) => [papel(), ...[[34, 19, '#E8415F'], [226, 19, '#2F78E6']].map(([x, y, c]) => [E(x + 3, y + 7, 7, 3.4, '#0B0620', { opacity: 0.3 }), C(x, y, 8.4, k.r(c, 0.34, 0.2), k.o(c, 2.4)), C(x - 2.6, y - 2.8, 2.4, '#FFFFFF', { opacity: 0.85 })])],
};
export const MARCOS = Object.freeze(Object.keys(DIBUJO));

export function cuadroEl(i, dibujo, { word = '', note = '', mine = false, onClick = null, label = null } = {}) {
  const id = MARCOS[((i % MARCOS.length) + MARCOS.length) % MARCOS.length], d = defs(), s = root('0 0 260 210', { cls: 'dib-cuadro__marco' });
  s.append(d.el, ...DIBUJO[id](kit(d)).flat(3));
  const inside = [h('span.dib-cuadro__dibujo', dibujo), s, onClick ? h('span.dib-cuadro__otra', { aria: { hidden: 'true' } }) : null, mine ? h('span.dib-cuadro__tuyo', 'El tuyo') : null];
  return h(`figure.dib-cuadro.es-${id}`, onClick ? h('button.dib-cuadro__caja', { type: 'button', aria: { label: label ?? `${word}: ver cómo se dibujó` }, 'on:click': onClick }, inside) : h('span.dib-cuadro__caja', inside), h('figcaption', h('b', word), note ? h('small', note) : null));
}
