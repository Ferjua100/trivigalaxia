// TriviGalaxia — el mapa de juguete de «Pruébalo aquí» (y de #/dev/kit): una isla con cinco sitios. Vive aquí, sin pedir nada al servidor.
//
//   import { ISLA } from './ayuda/mapa.js';      // { q, correct, texts }: una pregunta de tocar, como la mandaría el servidor (docs/MAPAS.md)

import { keepMap } from '/js/core/maps.js';
import { linkZones } from '/shared/maps.js';

const SRC = 'ayuda:isla';
const tree = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-3 4h6v14h-6z" fill="#8A5A2B"/><path d="M0-26L15 6H-15z" fill="#2E8B57"/><path d="M0-26L15 6H0z" fill="#23724A"/></g>`;
const peak = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-30L26 14H-26z" fill="#8C8FA8"/><path d="M0-30L26 14H4z" fill="#6F7290"/><path d="M0-30L9-14 3-9-3-14-8-10z" fill="#fff"/></g>`;
/** Las curvas (C) pasadas a tramos rectos: los contornos de las zonas solo llevan M, L y Z. */
const pairs = (p) => p.map((v, i) => (i % 2 ? `,${v}` : `${i ? 'L' : ''}${v}`)).join('');
const flat = (d) => {
  let from = [0, 0];
  return d.replace(/([MLC])([^MLCZ]+)/g, (_, kind, text) => {
    const p = text.trim().split(/[ ,]+/).map(Number), out = [];
    if (kind !== 'C') { from = p.slice(-2); return kind + pairs(p); }
    for (let i = 0; i < p.length; i += 6) {
      const [x0, y0] = from, [x1, y1, x2, y2, x3, y3] = p.slice(i, i + 6);
      for (let k = 1; k <= 10; k += 1) { const t = k / 10, u = 1 - t, mix = (a, b, c, e) => (u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * e).toFixed(1); out.push(`L${mix(x0, x1, x2, x3)},${mix(y0, y1, y2, y3)}`); }
      from = [x3, y3];
    }
    return out.join('');
  });
};
const zones = [
  { n: 1, d: 'M240,40C300,28 356,46 388,84L300,140C282,122 262,116 240,116C218,116 198,122 180,140L92,84C124,46 180,28 240,40Z', x: 240, y: 78, r: 36, fill: '#A7DDA0', say: 'zona al norte, junto al mar' },
  { n: 2, d: 'M92,84L180,140C166,152 166,184 180,196L96,262C52,226 40,132 92,84Z', x: 118, y: 172, r: 42, fill: '#F6E3A1', say: 'zona al oeste, junto al mar' },
  { n: 3, d: 'M240,116C284,116 318,138 318,168C318,198 284,220 240,220C196,220 162,198 162,168C162,138 196,116 240,116Z', x: 240, y: 168, r: 46, fill: '#8CCBF2', say: 'zona en el centro' },
  { n: 4, d: 'M388,84C444,130 430,226 384,262L300,196C314,184 314,152 300,140Z', x: 362, y: 172, r: 42, fill: '#D3D5E4', say: 'zona al este, junto al mar' },
  { n: 5, d: 'M96,262L180,196C198,214 218,220 240,220C262,220 282,214 300,196L384,262C340,300 146,300 96,262Z', x: 240, y: 256, r: 30, fill: '#FFE9BD', say: 'zona al sur, junto al mar' },
].map((zone) => ({ ...zone, d: flat(zone.d) }));
const links = linkZones(zones);
keepMap(SRC, {
  v: 1, w: 480, h: 330, compass: true, alt: 'Mapa de una isla con cinco sitios.',
  under: '<path fill="#BFE6F7" d="M0 0h480v330H0z"/><path d="M240 24C330 10 410 50 430 110C456 190 420 262 390 280C340 316 140 316 90 280C40 250 24 150 60 90C90 40 170 14 240 24Z" fill="#E4F6FC"/>',
  over: `${tree(190, 78)}${tree(225, 66, .9)}${tree(262, 74)}${tree(296, 70, .85)}<path d="M96 190v-24l22-18 22 18v24z" fill="#E2674A"/><path d="M90 168l28-24 28 24" fill="none" stroke="#7A3B22" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M110 190v-14h15v14z" fill="#7A3B22"/>
<path d="M208 162q8-8 16 0t16 0 16 0 16 0M216 180q8-8 16 0t16 0 16 0" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>${peak(348, 178)}${peak(378, 184, .8)}
<path d="M240 274v-34" stroke="#8A5A2B" stroke-width="4"/><path d="M212 246a28 22 0 0 1 56 0z" fill="#FF7A59"/><path d="M230 246a10 22 0 0 1 20 0z" fill="#fff"/>
<g transform="translate(440 44)"><circle r="26" fill="#fff" stroke="#1D1747" stroke-width="3"/><path d="M0-12L6 4H-6z" fill="#E03A54"/><path d="M0 18L5 4H-5z" fill="#4F4A7D"/><path d="M-3.500-14v-7l7 7v-7" fill="none" stroke="#1D1747" stroke-width="2.400" stroke-linejoin="round" stroke-linecap="round" transform="translate(0 .5)"/></g>`,
  zones: zones.map((zone) => ({ ...zone, to: links.get(zone.n) })),
});

export const ISLA = Object.freeze({
  q: { t: 'tap', q: 'Sales del lago y caminas hacia el norte. ¿Adónde llegas?', map: { src: SRC, w: 480, h: 330, pin: null } },
  correct: [1], texts: { 1: 'el bosque', 2: 'la cabaña', 3: 'el lago', 4: 'las montañas', 5: 'la playa' },
});
