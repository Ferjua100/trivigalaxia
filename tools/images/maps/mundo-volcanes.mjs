// Quince volcanes en el mapa del mundo, sin fronteras: cada uno, un cono con su lava.
import { flatAtlas, outline } from './_base.mjs';
import { sea, trazo } from './_geo.mjs';
import { antarctica, world } from './_mundo.mjs';
import { PLAIN, joined, sayAll } from './_europa2.mjs';
import { SITIOS } from '../datos/sitios.mjs';
import { mundo } from '../families/_mapas.mjs';

const map = world(760, 77, -81.4), { project, w: W, h: H } = map, f = (v) => v.toFixed(1);
const SAY = sayAll({ 'un volcán en una isla': 'teide etna hekla krakatoa pinatubo fuji ruapehu mauna-loa', 'un volcán junto al hielo': 'erebus' });
const cone = ([x, y]) => [[x - 11, y + 7], [x - 4, y - 8], [x + 4, y - 8], [x + 11, y + 7]];
const lava = ([x, y]) => `M${f(x - 4.4)},${f(y - 8.6)}L${f(x + 4.4)},${f(y - 8.6)}L${f(x + 5.6)},${f(y - 3.6)}L${f(x + 2.6)},${f(y - 5)}L${f(x + 1.4)},${f(y + 1)}L${f(x - 0.8)},${f(y - 4.4)}L${f(x - 3)},${f(y - 1.4)}L${f(x - 5.8)},${f(y - 4)}Z`;
export default () => {
  const { topo, geoms } = mundo('110m'), ice = antarctica(map), dry = flatAtlas(topo, project, { tol: 0.7, specks: 2.5, jump: map.jump }).rings(geoms.filter((g) => g.id !== '010')), land = [...dry, ice], at = Object.entries(SITIOS['mundo-volcanes']).map(([key, place]) => [key, project(place)]);
  return {
    w: W, h: H, project, alt: 'Mapa del mundo con un volcán dibujado en cada sitio donde hay uno famoso, sin nombres.',
    under: [sea('conos', W, H, { land, halo: 9, gap: 62, boxes: at.map(([, [x, y]]) => [x - 14, y - 14, 28, 28]), deco: [['ballena', 60, 330, 38], ['velero', 300, 330, 34], ['delfin', 560, 330, 28]] }), trazo(joined(dry), { ...PLAIN, fill: '#DCEBB4', stroke: '#8DA57A' }), trazo(joined([ice]), { fill: '#fff', stroke: '#A9C3D3', 'stroke-width': 1 })],
    // El cono va otra vez encima del aro, que es un velo blanco y lo dejaría pálido.
    over: [trazo(at.map(([, p]) => outline(cone(p))).join(''), { fill: '#B87B4E', stroke: '#6B4A2E', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }), trazo(at.map(([, p]) => lava(p)).join(''), { fill: '#FF5A2B', stroke: '#fff', 'stroke-width': 0.8, 'stroke-linejoin': 'round' })],
    zones: Object.fromEntries(at.map(([key, p]) => [key, { polygon: cone(p), fill: '#B87B4E', ring: 15, say: SAY[key] ?? 'un volcán en un continente' }])),
  };
};
