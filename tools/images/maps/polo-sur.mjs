// La Antártida vista desde encima del polo Sur, con la punta de América. Sin rosa de los vientos: desde el polo, todos los caminos van al
// norte. No se marca qué parte reclama cada país. El mar de Weddell y el de Ross, a la escala de una lámina escolar.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { flatAtlas, trazo } from './_base.mjs';
import { sprite } from './_geo.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { DOT, LAND, LAND_EDGE, pathOf, physical } from './_mundo2.mjs';
import { mundo } from '../families/_mapas.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const W = 720, H = 600, SCALE = 505, CENTRE = [400, 318], project = geoAzimuthalEqualArea().rotate([0, 90]).scale(SCALE).translate(CENTRE), map = { w: W, h: H, project };
const PLACES = SITIOS['polo-sur'], SIXTY = 2 * Math.sin((30 * Math.PI) / 360) * SCALE;
const dense = (points) => points.flatMap((a, i) => { const b = points[(i + 1) % points.length], k = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 2)); return Array.from({ length: k }, (_, j) => project([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k])); });
const REACH = {
  'peninsula-antartica': [[-80, -72.6], [-76, -68], [-68, -64], [-61, -63.45], [-56, -61.2], [-50, -62.5], [-58, -66], [-59, -69.5], [-60.5, -73.6], [-72, -73.8]],
  'mar-de-weddell': [[-54, -63.6], [-20, -70], [-10, -71], [-14, -80], [-40, -84], [-66, -82.5], [-85, -79.5], [-84, -76.3], [-72, -75.4], [-62.5, -72], [-61, -68]], 'mar-de-ross': [[168, -70.6], [190, -70.6], [207, -73], [218, -78.5], [212, -84], [190, -86], [165, -84], [150, -78]],
};
const CIRCLES = { 'polo-sur': [9, 16, 'un punto, justo en el centro'], 'monte-erebus': [6.5, 13, 'un punto junto al mar'], 'macizo-vinson': [6.5, 13, 'un punto en el hielo'], 'base-vostok': [6.5, 13, 'un punto en el hielo'], 'bases-espanolas': [6.5, 13, 'un punto en unas islas'] };
export default () => {
  const { topo, geoms } = mundo('50m'), flat = flatAtlas(topo, project, { tol: 0.5, specks: 2, clip: [-16, -16, W + 16, H + 16] });
  const ice = flat.rings(geoms.filter((g) => g.id === '010')), america = flat.rings(geoms.filter((g) => ['032', '152'].includes(g.id))), islands = flat.rings(geoms.filter((g) => ['238', '239'].includes(g.id))), step = 1 / 3, cols = Math.round(W / step);
  const spots = Object.fromEntries(Object.entries(CIRCLES).map(([key, [r]]) => [key, [...project(PLACES[key]), r]])), [frozen, south, others] = [ice, america, islands].map((rings) => mask(rings, W, H, step)), reach = Object.fromEntries(Object.entries(REACH).map(([key, points]) => [key, mask([dense(points)], W, H, step)]));
  const areas = traceAreas(W, H, (x, y, c, r) => {
    const i = r * cols + c;
    if (Object.values(spots).some(([a, b, m]) => Math.hypot(x - a, y - b) < m + 0.8) || others[i]) return '';
    if (south[i]) return 'america-del-sur';
    if (frozen[i]) return reach['peninsula-antartica'][i] ? 'peninsula-antartica' : '';
    return ['mar-de-weddell', 'mar-de-ross'].find((key) => reach[key][i]) ?? (Math.hypot(x - CENTRE[0], y - CENTRE[1]) < SIXTY ? 'oceano-antartico' : '');
  }, { step, tol: 0.55, specks: 6 });
  return {
    w: W, h: H, project, alt: 'La tierra helada de abajo del mundo, vista desde encima, con el agua que la rodea y una punta de tierra arriba a la izquierda. Sin nombres.',
    under: [physical('polo-sur', map, [...ice, ...america, ...islands], { fill: '#FFFFFF', edge: '#8FA9BD', gap: 66, deco: [['velero', 74, 420, 40], ['ballena', 640, 540, 44]] }), trazo(pathOf(islands), { fill: LAND, stroke: LAND_EDGE, 'stroke-width': 0.9 })],
    zones: {
      'peninsula-antartica': { d: pathOf(areas['peninsula-antartica']), fill: '#BBA0F7', say: 'tierra helada, larga y fina' }, 'mar-de-weddell': { d: pathOf(areas['mar-de-weddell']), fill: '#93B9F0', say: 'agua metida en la tierra helada' }, 'mar-de-ross': { d: pathOf(areas['mar-de-ross']), fill: '#7FD6CF', say: 'agua metida en la tierra helada' },
      'oceano-antartico': { d: pathOf(areas['oceano-antartico']), fill: '#A3D7F0', say: 'agua alrededor de la tierra helada' }, 'america-del-sur': { d: pathOf(areas['america-del-sur']), fill: '#D7EEAE', say: 'la punta de otra tierra, sin hielo' },
      ...Object.fromEntries(Object.entries(CIRCLES).map(([key, [, ring, say]]) => [key, { circle: spots[key], fill: DOT, ring, say }])),
    },
    over: [trazo([[470, 250, 1], [520, 330, 2], [350, 250, 3], [455, 385, 4], [330, 330, 5], [545, 265, 6]].map(([x, y]) => `M${x},${y}q6-5 12 0t12 0`).join(''), { fill: 'none', stroke: '#B9CFDF', 'stroke-width': 2, 'stroke-linecap': 'round' }), sprite('pinguino', 440, 215, 34), sprite('pinguino', 470, 224, 24)],
  };
};
