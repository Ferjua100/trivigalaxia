// El Ártico visto desde encima del polo Norte: el polo en el centro y Europa abajo. Desde aquí, todos los caminos van al sur: no lleva
// rosa de los vientos. El océano llega hasta el círculo polar, como en el mapa de los continentes.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { flatAtlas, outline, trazo } from './_base.mjs';
import { OUTSIDE, sprite, TINTS } from './_geo.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { DOT, pathOf, physical } from './_mundo2.mjs';
import { mundo } from '../families/_mapas.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const W = 680, H = 620, SCALE = 560, CENTRE = [345, 290], project = geoAzimuthalEqualArea().rotate([0, -90]).scale(SCALE).translate(CENTRE), map = { w: W, h: H, project };
const PLACES = SITIOS['polo-norte'], CIRCLE = 2 * Math.sin(((90 - 66.56) * Math.PI) / 360) * SCALE;
const LANDS = { groenlandia: ['304', TINTS[1], 'una isla enorme'], islandia: ['352', TINTS[3], 'una isla mediana'], canada: ['124', TINTS[0], 'tierra con muchas islas'], alaska: ['840', TINTS[2], 'tierra al borde del mapa'], rusia: ['643', TINTS[5], 'la tierra más grande, de lado a lado'], noruega: ['578', TINTS[0], 'tierra alargada, junto al agua'], suecia: ['752', TINTS[4], 'tierra alargada'], finlandia: ['246', TINTS[3], 'tierra entre otras tres'] };
const middle = (ring) => project.invert([ring.reduce((sum, p) => sum + p[0], 0) / ring.length, ring.reduce((sum, p) => sum + p[1], 0) / ring.length]);
export default () => {
  const { topo, geoms } = mundo('50m'), flat = flatAtlas(topo, project, { tol: 0.9, specks: 5, clip: [-16, -16, W + 16, H + 16] }), seen = geoms.filter((g) => '304 352 124 840 643 578 752 246 208 233 428 440 616 112 826 372 234 276 804 398 528 056 250'.split(' ').includes(g.id));
  const land = flat.rings(seen), step = 1 / 3, cols = Math.round(W / step), rings = {};
  for (const [key, [num]] of Object.entries(LANDS)) rings[key] = flat.rings(seen.filter((g) => g.id === num));
  rings.alaska = rings.alaska.filter((ring) => { const [lon, lat] = middle(ring); return lon < -128 && lat > 52; });
  rings['islas-svalbard'] = rings.noruega.filter((ring) => middle(ring)[1] > 76); // Jan Mayen es de Noruega, y tan pequeña que no se dibuja
  rings.noruega = rings.noruega.filter((ring) => middle(ring)[1] <= 72);
  const pole = [...project(PLACES['polo-norte']), 9], strait = [...project(PLACES['estrecho-de-bering']), 7], near = ([a, b, r], x, y) => Math.hypot(x - a, y - b) < r + 0.8;
  const at = Object.entries(rings).map(([key, list]) => [key, mask(list, W, H, step)]), all = mask(land, W, H, step);
  const areas = traceAreas(W, H, (x, y, c, r) => {
    const i = r * cols + c;
    if (near(pole, x, y) || near(strait, x, y)) return '';
    return at.find(([, in_]) => in_[i])?.[0] ?? (!all[i] && Math.hypot(x - CENTRE[0], y - CENTRE[1]) < CIRCLE ? 'oceano-artico' : '');
  }, { step, tol: 0.8, specks: 8 });
  const deco = [['velero', 205, 560, 36], ['ballena', 92, 578, 40]];
  // El hielo que flota alrededor del polo, y dos placas sueltas.
  const floe = (cx, cy, r, seed) => outline(Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * 2 * Math.PI, k = r * (1 + 0.07 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + 2 * seed)); return [cx + k * Math.cos(a), cy + k * Math.sin(a)]; }));
  const hole = outline(Array.from({ length: 24 }, (_, i) => { const a = (-i / 24) * 2 * Math.PI; return [pole[0] + 17 * Math.cos(a), pole[1] + 17 * Math.sin(a)]; }));
  return {
    w: W, h: H, project, alt: 'El mar helado de arriba del mundo, visto desde encima, con las tierras que lo rodean y un punto en el centro. Sin nombres.',
    under: [physical('polo-norte', map, land, { deco, fill: OUTSIDE, edge: '#A9B4AE', gap: 70 })],
    zones: {
      ...Object.fromEntries(Object.entries(LANDS).map(([key, [, fill, say]]) => [key, { d: pathOf(areas[key]), fill, say }])),
      'islas-svalbard': { d: pathOf(areas['islas-svalbard']), fill: '#FFB84D', at: project([18.5, 78.7]), ring: 25, say: 'islas en medio del agua helada' }, 'oceano-artico': { d: pathOf(areas['oceano-artico']), fill: '#A9DBEF', say: 'agua, casi toda helada', at: [CENTRE[0] + 60, CENTRE[1] - 95] },
      'polo-norte': { circle: pole, fill: DOT, ring: 16, say: 'un punto, justo en el centro' }, 'estrecho-de-bering': { circle: strait, fill: DOT, ring: 14, say: 'un punto en un paso de agua entre dos tierras' },
    },
    over: [trazo([floe(CENTRE[0] + 10, CENTRE[1] - 30, 74, 1), hole, floe(CENTRE[0] + 92, CENTRE[1] - 88, 13, 2), floe(CENTRE[0] + 102, CENTRE[1] + 30, 10, 4), floe(CENTRE[0] - 40, CENTRE[1] - 128, 11, 5), floe(CENTRE[0] + 40, CENTRE[1] - 130, 9, 3)].join(''), { 'fill-rule': 'evenodd', fill: '#fff', 'fill-opacity': 0.72, stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }), sprite('oso-polar', CENTRE[0] - 14, CENTRE[1] - 60, 36)],
  };
};
