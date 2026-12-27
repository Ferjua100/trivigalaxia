// Trece desiertos. La Antártida también lo es: casi no nieva ni llueve. Con ella, el mapa llega hasta abajo del todo.
import { outline, trazo } from './_base.mjs';
import { NE, band, clipped, coast, pathOf, physical, wide } from './_mundo2.mjs';
import { mask } from './_raster.mjs';
import { antarctica } from './_mundo.mjs';
import { random, zonesOf } from './_geo.mjs';

const map = wide(740, 76, -84), { project, w, h } = map;
const FILLS = ['#FFD27F', '#FFC46B', '#FFDD98'];
const SMALL = ['namib', 'taklamakan', 'desierto-de-thar', 'desierto-de-arabia', 'gran-desierto-de-victoria', 'desierto-de-sonora', 'desierto-de-atacama', 'desierto-de-karakum'];
/** El del atlas es una rendija: aquí, la franja de la costa hasta los montes del interior. */
const NAMIB = [[[[11, -15.5], [12.8, -15.5], [14.2, -19], [15.4, -22], [16.4, -25], [17.2, -28.6], [15, -28.8], [12, -20]]]];
/** El Sáhara acaba donde empieza el Sahel; el de la Patagonia, entre el río Colorado y el estrecho de Magallanes. */
const NOBODY = [[[[-20, 16.4], [-12, 17.6], [-5, 16.8], [1, 17.7], [7, 17.4], [13, 16], [18, 15.2], [24, 15.8], [30, 17.2], [34, 18], [40, 18.2], [40, 5], [-20, 5]]], ...band(-78, -60, -38, -30), ...band(-78, -60, -60, -52), ...band(12, 18.6, -33, -14)];
const SAY = {
  sahara: 'mancha enorme, de costa a costa', kalahari: 'mancha en el interior', namib: 'tira estrecha junto al mar', 'desierto-de-arabia': 'mancha en una tierra entre dos mares', 'desierto-de-karakum': 'mancha entre un lago enorme y las montañas', taklamakan: 'mancha pequeña, en el interior', 'desierto-de-gobi': 'mancha grande, en el interior',
  'desierto-de-thar': 'mancha pequeña', 'gran-desierto-de-victoria': 'mancha en el interior de una isla enorme', 'desierto-de-sonora': 'mancha junto a un golfo estrecho', 'desierto-de-atacama': 'tira muy estrecha junto al mar', 'desierto-de-la-patagonia': 'mancha alargada, cerca de la punta sur', antartida: 'tierra blanca, abajo del todo',
};
/** Rayitas de duna por dentro de las manchas. */
function dunes(rings, seed) {
  const inside = mask(rings, w, h, 1), next = random(seed), put = [], at = (x, y) => inside[Math.floor(y) * Math.round(w) + Math.floor(x)];
  for (let i = 0; i < 6000; i += 1) { const x = next() * (w - 12) + 1, y = next() * (h - 6) + 3; if ([0, 4, 9].every((d) => at(x + d, y) && at(x + d, y + 3)) && put.every(([a, b]) => Math.hypot(a - x, (b - y) * 1.7) > 15)) put.push([x, y]); }
  return trazo(put.map(([x, y]) => `M${x.toFixed(1)},${y.toFixed(1)}q2.5-3 5 0q2 2.4 4.5 0`).join(''), { fill: 'none', stroke: '#C98A2E', 'stroke-width': 1.3, 'stroke-linecap': 'round' });
}
export default () => {
  const rings = coast(map, { south: true }), keys = zonesOf('mundo-desiertos'), hot = keys.filter((key) => key !== 'antartida'), areas = clipped(map, rings, [['namib', NAMIB], ['', NOBODY], ...hot.filter((key) => key !== 'namib').map((key) => [key, NE.desiertos[key]])], { tol: 0.6, specks: 8 });
  return {
    w, h, project, alt: 'Mapa del mundo con trece desiertos: doce manchas de arena y una tierra blanca de hielo. Sin nombres ni fronteras.',
    under: physical('mundo-desiertos', map, rings, { deco: [['ballena', 70, 320, 38], ['velero', 315, 265, 32], ['tortuga', 530, 310, 28], ['pinguino', 470, h - 78, 24]] }),
    zones: { ...Object.fromEntries(hot.map((key, i) => [key, { d: pathOf(areas[key]), fill: FILLS[i % FILLS.length], say: SAY[key], ...(!SMALL.includes(key) && { ring: false }) }])), antartida: { d: outline(antarctica(map).map(([x, y]) => [Math.max(0, Math.min(w, x)), Math.min(h, y)])), fill: '#FFFFFF', say: SAY.antartida } },
    over: dunes(hot.flatMap((key) => areas[key]), 'dunas'),
  };
};
