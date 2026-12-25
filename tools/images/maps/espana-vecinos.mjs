// España entera, sus vecinos y los tres mares. Canarias, en su recuadro dentro del Atlántico.
import { geoConicConformal } from 'd3-geo';
import { flatAtlas, outline } from './_base.mjs';
import { C, COAST, ES_ATLAS, OUTSIDE, SEA, el, sprite, trazo, waves } from './_geo.mjs';
import { areaOf, mask, traceAreas } from './_raster.mjs';
import { mundo } from '../families/_mapas.mjs';

const W = 640, H = 520, BOX = [14, 396, 170, 92];
const mainland = geoConicConformal().parallels([36, 44]).rotate([3, 0]).fitExtent([[0, 0], [W, H]], { type: 'MultiPoint', coordinates: [[-12.6, 40], [6.6, 40], [-3, 45.6], [-3, 33]] });
const canaries = geoConicConformal().parallels([27, 30]).rotate([16, 0]).fitExtent([[BOX[0] + 8, BOX[1] + 8], [BOX[0] + BOX[2] - 8, BOX[1] + BOX[3] - 8]], { type: 'MultiPoint', coordinates: [[-18.2, 27.6], [-13.4, 29.3]] });
const REACH = [
  ['mar-cantabrico', [[-7.7, 42.8], [-7.7, 47], [2, 47], [2, 42.8]]],
  ['mar-mediterraneo', [[-5.61, 34], [-5.61, 36.4], [-2, 39], [2, 44.5], [12, 46], [12, 30], [-4, 30]]],
];
const boxed = (x, y) => x > BOX[0] && x < BOX[0] + BOX[2] && y > BOX[1] && y < BOX[1] + BOX[3];

export default () => {
  const clip = [-16, -16, W + 16, H + 16], { topo, geoms } = mundo('10m'), step = 0.5, cols = Math.round(W / step);
  const spain = flatAtlas(ES_ATLAS, (point) => (point[0] < -12 ? canaries : mainland)(point), { tol: 0.7, specks: 2 }), whole = spain.rings(ES_ATLAS.objects.autonomous_regions.geometries);
  const others = flatAtlas(topo, (point) => (point[0] < -13 ? [-900, -900] : mainland(point)), { tol: 0.9, specks: 4, clip }), of = (...ids) => others.rings(geoms.filter((g) => ids.includes(g.id)));
  // España se dibuja la última y tapa las rendijas entre los dos atlas; para tocar, los vecinos llegan hasta ella.
  const at = [['espana', whole], ['andorra', of('020')], ['portugal', of('620')], ['francia', of('250')], ['marruecos', of('504')], ['?', of('012', '380', '756', '724')]].map(([key, rings]) => [key, mask(rings, W, H, step)]);
  const reach = REACH.map(([key, points]) => [key, mask([points.map((point) => mainland(point))], W, H, step)]);
  const areas = traceAreas(W, H, (x, y, c, r) => { const i = r * cols + c, land = at.find(([, in_]) => in_[i])?.[0]; return land === '?' ? '' : land ?? (boxed(x, y) ? '' : (reach.find(([, in_]) => in_[i]) ?? ['oceano-atlantico'])[0]); }, { step, tol: 0.6, specks: 5 });
  const land = [...whole, ...of('020', '620', '250', '504', '012', '380', '756')], deco = [['ballena-echando-agua', 50, 120, 44], ['velero', 552, 268, 38], ['delfin', 300, 34, 28]];
  const d = (key, least = 5) => areas[key].filter((ring, i) => !i || Math.abs(areaOf(ring)) > least).map((ring) => outline(ring)).join('');
  const DRESS = {
    espana: ['#FFD98A', 'tierra, la zona del centro'], portugal: ['#D3EDA6', 'tierra, con una sola vecina'], francia: ['#FFC7D3', 'tierra'], andorra: ['#D9CBFF', 'muy pequeña, sin mar, entre dos tierras grandes'], marruecos: ['#FFC9A0', 'tierra, al otro lado del estrecho'],
    'mar-cantabrico': ['#9BDDE0', 'agua'], 'mar-mediterraneo': ['#A9D3F2', 'agua'], 'oceano-atlantico': ['#BFE6F8', 'agua, la zona más grande'],
  };
  return {
    w: W, h: H, project: mainland, alt: 'Mapa con varios países y mares, cada uno de un color, sin nombres. Hay unas islas en un recuadro, abajo a la izquierda.',
    under: [el('rect', { width: W, height: H, fill: SEA }), trazo(of('012', '380', '756').map((ring) => outline(ring)).join(''), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1 })],
    over: [el('rect', { x: BOX[0], y: BOX[1], width: BOX[2], height: BOX[3], fill: 'none', stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 }), waves('vecinos', W, H, land, { gap: 66, boxes: [BOX, ...deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size])] }), deco.map(([name, x, y, size]) => sprite(name, x, y, size))],
    zones: Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: d(key), fill, say, ...(key === 'espana' && { at: mainland([-3.7, 40]) }) }])),
  };
};
