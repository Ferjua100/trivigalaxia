// Las cuatro partes del Reino Unido, Irlanda y sus mares, trazados a la vez. La isla de Man y Francia se ven, sin zona.
import { geoConicConformal } from 'd3-geo';
import { readFileSync } from 'node:fs';
import { SITIOS } from '../datos/sitios.mjs';
import { COAST, OUTSIDE, SEA, el, fit, sprite, trazo } from './_geo.mjs';
import { mask } from './_raster.mjs';
import { atlas, foam, joined, together } from './_europa2.mjs';

const { 'reino-unido': PARTS } = JSON.parse(readFileSync(new URL('../datos/natural-earth.json', import.meta.url), 'utf8'));
const W = 640, project = geoConicConformal().parallels([51, 58]).rotate([5, 0]);
const H = fit(project, [[-15.6, 54], [5.6, 54], [-5, 59.5], [-5, 48.9]], W), O = { w: W, h: H, project, scale: '10m', tol: 0.6, specks: 4 };
const UK = Object.keys(PARTS), SEAS = [
  ['mar-de-irlanda', [[-6.36, 52.17], [-5.3, 51.88], [-3.8, 52.4], [-2.5, 53.2], [-2.5, 54.4], [-3.3, 55.1], [-4.7, 55], [-4.95, 54.68], [-5.6, 54.6], [-6.7, 54.2], [-6.7, 52.5]]],
  ['canal-de-la-mancha', [[-5.71, 50.06], [-5.1, 48.45], [-4, 47.8], [-1, 48], [2, 49.8], [1.75, 50.9], [1.35, 51.15], [-1, 51.4], [-4, 51]]],
  ['mar-del-norte', [[1.35, 51.15], [1.75, 50.9], [4, 50.6], [12, 52], [12, 63], [-3, 63], [-3, 58.62], [-4.6, 57.5], [-3.6, 55.9], [-2, 54], [0, 52.4]]],
  ['oceano-atlantico', [[-30, 44], [-4, 44], [-3, 48], [-3, 63], [-30, 63]]],
];
const DRESS = {
  inglaterra: ['#FFDB94', 'tierra, la más grande de su isla'], escocia: ['#DDD0FF', 'tierra, la parte de arriba de su isla'], gales: ['#FFCBDB', 'tierra, la más pequeña de su isla'], 'irlanda-del-norte': ['#FFF3AE', 'tierra, una esquina de su isla'], irlanda: ['#D7EEAE', 'tierra, casi toda una isla'],
  'mar-de-irlanda': ['#9BDDE0', 'agua entre dos islas'], 'mar-del-norte': ['#A9CDF2', 'agua'], 'canal-de-la-mancha': ['#A6E3E4', 'agua estrecha entre una isla y el continente'], 'oceano-atlantico': ['#C9EAF7', 'agua, la zona más grande'],
};
/** Reparte la tierra del Reino Unido del atlas entre sus cuatro partes: cada punto, a la que tiene más cerca. */
function share(rings) {
  const step = 0.5, cols = Math.round(W / step), rows = Math.round(H / step), land = mask(rings, W, H, step), owner = new Int8Array(cols * rows).fill(-1);
  UK.forEach((key, i) => { const on = mask(PARTS[key].flatMap((polygon) => polygon.map((ring) => ring.map((p) => project(p)))), W, H, step); on.forEach((yes, at) => { if (yes && owner[at] < 0) owner[at] = i; }); });
  for (let round = 0, edge = [...owner.keys()].filter((at) => owner[at] >= 0); round < 40 && edge.length; round += 1) {
    const next = [];
    for (const at of edge) for (const to of [at - 1, at + 1, at - cols, at + cols]) if (land[to] && owner[to] < 0) { owner[to] = owner[at]; next.push(to); }
    edge = next;
  }
  return UK.map((key, i) => [key, (x, y) => { const at = Math.floor(y / step) * cols + Math.floor(x / step); return land[at] && owner[at] === i; }]);
}
export default () => {
  const flat = atlas(O), britain = flat.rings((g) => g.id === '826'), ireland = flat.rings((g) => g.id === '372'), others = flat.rings((g) => !['826', '372'].includes(g.id));
  const areas = together(O, [['irlanda', ireland], ...share(britain), ['', others]], SEAS), deco = [['ballena-echando-agua', 78, 130, 44], ['velero', 560, 236, 38]];
  return {
    w: W, h: H, project, alt: 'Mapa de dos islas grandes y el mar que las rodea, con cada parte de un color, sin nombres.', points: Object.fromEntries(Object.entries(SITIOS['islas-britanicas']).map(([key, place]) => [key, project(place)])),
    under: [el('rect', { width: W, height: H, fill: SEA }), trazo(joined(others), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1 }), trazo(flat.borders((g) => !['826', '372'].includes(g.id)), { fill: 'none', stroke: '#BFC4BC', 'stroke-width': 0.9 })],
    over: [foam('britanicas', O, flat.rings(), deco), deco.map(([name, x, y, size]) => sprite(name, x, y, size))],
    zones: Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: joined(areas[key]), fill, say }])),
  };
};
