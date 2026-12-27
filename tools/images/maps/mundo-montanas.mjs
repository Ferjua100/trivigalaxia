// Trece cordilleras y macizos del mundo, como manchas marrones con sus picos. Los puntos son cumbres para poner la chincheta.
import { outline, trazo } from './_base.mjs';
import { NE, clipped, coast, pathOf, physical, wide } from './_mundo2.mjs';
import { mask } from './_raster.mjs';
import { SITIOS } from '../datos/sitios.mjs';
import { zonesOf } from './_geo.mjs';

const map = wide(760, 79, -56), { project, w, h } = map;
const FILLS = ['#D9AE82', '#E3BD93', '#CFA27A'];
const SMALL = ['alpes', 'caucaso', 'drakensberg']; // las únicas con aro: las demás son largas y se tocan bien
const SAY = {
  andes: 'mancha muy larga, de arriba abajo, pegada a la costa', 'montanas-rocosas': 'mancha larga, de arriba abajo', apalaches: 'mancha cerca de la costa este', alpes: 'mancha pequeña', 'alpes-escandinavos': 'mancha alargada junto al mar', urales: 'mancha estrecha, de arriba abajo', caucaso: 'mancha pequeña entre dos mares',
  atlas: 'mancha junto a la costa norte', 'macizo-etiope': 'mancha redonda', drakensberg: 'mancha cerca de la punta sur', himalaya: 'mancha alargada, en arco', altai: 'mancha en el centro de una tierra enorme', 'gran-cordillera-divisoria': 'mancha a lo largo de la costa este',
};
/** Picos repartidos por dentro de una mancha, de atrás hacia delante. */
export function peaks(rings, width, height, { gap = 15, size = 7 } = {}) {
  const step = 1, inside = mask(rings, width, height, step), cols = Math.round(width / step), at = (x, y) => x > 0 && y > 0 && x < width && y < height && inside[Math.floor(y) * cols + Math.floor(x)], put = [];
  for (const [edge, room] of [[2.6, gap], [0.6, gap * 0.9]]) for (let y = 4; y < height; y += 2) for (let x = 4 + (y % 4); x < width; x += 3) if (at(x, y) && at(x - edge, y) && at(x + edge, y) && at(x, y - edge) && at(x, y + edge) && put.every(([a, b]) => Math.hypot(a - x, (b - y) * 1.25) > room)) put.push([x, y]);
  put.sort((a, b) => a[1] - b[1]);
  const s = size, look = { 'stroke-linejoin': 'round' };
  return [trazo(put.map(([x, y]) => outline([[x - s * 0.8, y + s * 0.55], [x, y - s * 0.75], [x + s * 0.8, y + s * 0.55]])).join(''), { fill: '#A9744A', stroke: '#6E4A2C', 'stroke-width': 0.9, ...look }),
    trazo(put.map(([x, y]) => outline([[x - s * 0.32, y - s * 0.23], [x, y - s * 0.75], [x + s * 0.32, y - s * 0.23], [x + s * 0.1, y - s * 0.08], [x - s * 0.1, y - s * 0.28]])).join(''), { fill: '#fff', ...look })];
}
export default () => {
  const rings = coast(map), keys = zonesOf('mundo-montanas'), areas = clipped(map, rings, keys.map((key) => [key, NE.montanas[key]]), { tol: 0.7, specks: 14 });
  return {
    w, h, project, alt: 'Mapa del mundo con trece zonas de montañas, sin nombres ni fronteras.',
    under: physical('mundo-montanas', map, rings, { deco: [['ballena', 70, 315, 38], ['velero', 320, 280, 32], ['tortuga', 545, 325, 28], ['delfin', 275, 190, 26]] }),
    zones: Object.fromEntries(keys.map((key, i) => [key, { d: pathOf(areas[key]), fill: FILLS[i % FILLS.length], say: SAY[key], ...(!SMALL.includes(key) && { ring: false }) }])),
    over: keys.map((key) => peaks(areas[key], w, h)), points: Object.fromEntries(Object.entries(SITIOS['mundo-montanas']).map(([key, p]) => [key, project(p)])),
  };
};
