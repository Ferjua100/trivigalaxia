// El Camino Francés, de cerca: el norte de España y quince paradas con su concha. De Santiago a Finisterre, a rayas: es una prolongación.
import { geoConicConformal } from 'd3-geo';
import { compassRose, flatAtlas, outline } from './_base.mjs';
import { COAST, ES_ATLAS, OUTSIDE, fit, sea, sprite, trazo } from './_geo.mjs';
import { smooth } from './espana-rios.mjs';
import { PLAIN, atlas, joined, sayAll, spots } from './_europa2.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const W = 640, project = geoConicConformal().parallels([41.5, 43.5]).rotate([5, 0]);
const H = fit(project, [[-9.75, 42.6], [-0.55, 42.6], [-5, 44.45], [-5, 40.3]], W, 4), STOPS = SITIOS['camino-de-santiago'];
const SAY = sayAll({ 'una parada, junto a las montañas de la frontera': 'roncesvalles', 'una parada, junto al mar': 'finisterre' });
/** Una concha de peregrino: cinco rayas en abanico. */
const shell = ([x, y], r) => `M${[-0.72, -0.4, 0, 0.4, 0.72].map((k) => `${(x + k * r).toFixed(1)},${(y - r * (0.72 - 0.28 * k * k)).toFixed(1)}L${x.toFixed(1)},${(y + r * 0.62).toFixed(1)}`).join('M')}M${(x - r * 0.34).toFixed(1)},${(y + r * 0.66).toFixed(1)}h${(r * 0.68).toFixed(1)}`;
export default () => {
  const O = { w: W, h: H, project, scale: '10m', tol: 0.8, specks: 4 }, regions = ES_ATLAS.objects.autonomous_regions.geometries.filter((g) => g.id !== '05'), spain = flatAtlas(ES_ATLAS, project, { tol: 0.6, specks: 3, clip: [-16, -16, W + 16, H + 16] });
  const others = atlas(O).rings((g) => ['620', '250', '020', '724'].includes(g.id)), land = [...others, ...spain.rings(regions)], keys = Object.keys(STOPS), at = keys.map((key) => project(STOPS[key])), whole = smooth(at, 6), cut = (keys.length - 2) * 6;
  const road = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, line = outline(whole.slice(0, cut + 1), false), end = outline(whole.slice(cut), false);
  const deco = [['velero', 300, 26, 34], ['ballena-echando-agua', 40, 44, 38]];
  return {
    w: W, h: H, project, alt: 'Mapa del norte de España con un camino que lo cruza de lado a lado y una concha en cada parada, sin nombres.',
    under: [
      sea('peregrinos', W, H, { land, deco, boxes: [[W - 66, 8, 60, 60]] }), trazo(joined(others), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1 }), trazo(spain.d(regions), { ...PLAIN, stroke: '#7D8FA3', 'stroke-width': 1.3 }), trazo(spain.borders(regions), { fill: 'none', stroke: '#CDB98A', 'stroke-width': 1.1 }),
      [['montana', -0.95, 42.55, 34], ['abeto', -6.2, 43.05, 26], ['montana', -4.85, 43.08, 34], ['espiga-de-trigo', -4.9, 41.75, 28], ['bota-de-montana', -3.1, 41.55, 34], ['abeto', -8.05, 42.45, 26], ['mochila', -6.3, 41.55, 34]].map(([name, lon, lat, size]) => sprite(name, ...project([lon, lat]), size)),
      trazo(line, { ...road, stroke: '#fff', 'stroke-width': 9 }), trazo(line, { ...road, stroke: '#C77B2B', 'stroke-width': 5 }), trazo(end, { ...road, stroke: '#fff', 'stroke-width': 9 }), trazo(end, { ...road, stroke: '#C77B2B', 'stroke-width': 5, 'stroke-dasharray': '7 8' }),
    ],
    over: [trazo(at.map((p) => shell(p, 10.5)).join(''), { fill: 'none', stroke: '#7A3E12', 'stroke-width': 1.7, 'stroke-linecap': 'round' }), compassRose(W - 36, 38, 26)],
    zones: spots('camino-de-santiago', project, { r: 12, ring: false, fill: '#FFD45E', says: SAY, other: 'una parada del camino' }),
  };
};
