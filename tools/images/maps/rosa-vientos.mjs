// La rosa de los vientos de ocho rumbos. Solo se lee la N. `rosa-16` usa la misma pieza.
import { INK, circulo, grupo, line, rect, texto, trazo } from './_planos.mjs';
import { outline } from './_base.mjs';

const SIZE = 480, C = SIZE / 2, FILLS = ['#FFE08A', '#CFE8FB', '#FFD3DF', '#D9F0C4'];
const polar = (angle, r) => [C + r * Math.sin((angle * Math.PI) / 180), C - r * Math.cos((angle * Math.PI) / 180)];
export function rose(keys, { inner, say }) {
  const step = 360 / keys.length, R = 226, arc = (from, to, r, n = 8) => Array.from({ length: n + 1 }, (_, i) => polar(from + ((to - from) * i) / n, r));
  const zones = Object.fromEntries(keys.map((key, i) => [key, { polygon: [...arc(i * step - step / 2, i * step + step / 2, R), ...arc(i * step + step / 2, i * step - step / 2, inner)], fill: FILLS[i % (keys.length === 8 ? 2 : 4)], say: say(i), at: polar(i * step, (R + inner) / 2 + 14) }]));
  // La estrella: puntas largas en los cuatro lados y cortas en medio, mitad clara y mitad oscura.
  const spike = (angle, long, wide, light, dark) => { const tip = polar(angle, long), a = polar(angle - 45, wide), b = polar(angle + 45, wide), o = [C, C]; return [trazo(outline([o, a, tip]), { fill: light }), trazo(outline([o, tip, b]), { fill: dark }), trazo(outline([o, a, tip, b]), { fill: 'none', stroke: INK, 'stroke-width': 1.6, 'stroke-linejoin': 'round' })]; };
  const star = [45, 135, 225, 315].map((angle) => spike(angle, inner * 0.8, inner * 0.2, '#FFE9B8', '#F2B84B')).concat([0, 90, 180, 270].map((angle) => spike(angle, inner * 1.02, inner * 0.24, angle ? '#F5F7FC' : '#FF9BAA', angle ? '#7F8CB8' : '#D9304A')));
  const ticks = keys.map((_, i) => { const [a, b] = [polar(i * step, R - 9), polar(i * step, R - 1)]; return `M${a.map((v) => v.toFixed(1))}L${b.map((v) => v.toFixed(1))}`; }).join('');
  return {
    w: SIZE, h: SIZE, alt: 'Una rosa de los vientos con la letra N escrita arriba y el resto de las puntas sin letra.', under: [rect(0, 0, SIZE, SIZE, { fill: '#EAF6FD' }), circulo(C, C, 234, { fill: '#C98B4F', stroke: INK, 'stroke-width': 2.5 }), circulo(C, C, 228, { fill: '#FFF6DC' })],
    over: [line(ticks, INK, 3), circulo(C, C, inner - 2, { fill: '#FFFDF4', stroke: INK, 'stroke-width': 2 }), grupo(star), circulo(C, C, 9, { fill: '#FFC93C', stroke: INK, 'stroke-width': 2 }), texto('N', C, 40, 40, { color: '#C22338', peso: 700 })], zones,
  };
}
const SAYS = ['arriba, donde está la N', 'arriba a la derecha', 'a la derecha', 'abajo a la derecha', 'abajo', 'abajo a la izquierda', 'a la izquierda', 'arriba a la izquierda'];
export default () => rose(['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'], { inner: 112, say: (i) => SAYS[i] });
