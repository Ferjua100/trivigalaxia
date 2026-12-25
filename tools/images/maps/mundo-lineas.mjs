// El ecuador, los trópicos, los círculos polares y el meridiano de Greenwich, sobre el mapa del mundo.
import { MAPS } from './_base.mjs';
import { SEA, el, sprite, waves } from './_geo.mjs';
import { antarctica, world } from './_mundo.mjs';
import { flatAtlas, outline, trazo } from './_base.mjs';
import { mundo } from '../families/_mapas.mjs';

/** El mundo en un solo color, con la Antártida: fondo de este mapa y del de coordenadas. */
export function plainWorld(id, map, deco = []) {
  const { topo, geoms } = mundo('110m'), rings = [...flatAtlas(topo, map.project, { tol: 0.6, specks: 2.5, jump: map.jump }).rings(geoms.filter((g) => g.id !== '010')), antarctica(map)], d = rings.map((ring) => outline(ring)).join('');
  if (!MAPS[id]) throw new Error(id);
  return [el('rect', { width: map.w, height: map.h, fill: SEA }), trazo(d, { fill: 'none', stroke: '#DDF3FC', 'stroke-width': 9, 'stroke-linejoin': 'round' }), waves(id, map.w, map.h, rings, { gap: 70, boxes: deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size]) }),
    trazo(d, { fill: '#DCEBB4', stroke: '#8DA57A', 'stroke-width': 1, 'stroke-linejoin': 'round' }), deco.map(([name, x, y, size]) => sprite(name, x, y, size))];
}
const map = world(640, 84, -84), { project, w: W, h: H } = map;
const LINES = { 'circulo-polar-artico': [66.56, '#8E7CF0', 60], 'tropico-de-cancer': [23.44, '#F08A24', -40], ecuador: [0, '#E0559A', -30], 'tropico-de-capricornio': [-23.44, '#F08A24', -100], 'circulo-polar-antartico': [-66.56, '#8E7CF0', -80] };
const SAY = { 'circulo-polar-artico': 'línea tumbada, la primera desde arriba', 'tropico-de-cancer': 'línea tumbada, la segunda desde arriba', ecuador: 'línea tumbada, la de en medio', 'tropico-de-capricornio': 'línea tumbada, la segunda desde abajo', 'circulo-polar-antartico': 'línea tumbada, la primera desde abajo' };
export default () => ({
  w: W, h: H, project, alt: 'Mapa del mundo con cinco líneas tumbadas y una de pie, sin nombres.', under: plainWorld('mundo-lineas', map, [['ballena', 60, 300, 36], ['velero', 470, 300, 32], ['pinguino', 420, 428, 24]]),
  zones: {
    ...Object.fromEntries(Object.entries(LINES).map(([key, [lat, fill, lon]]) => { const y = project([0, lat])[1]; return [key, { line: [[0, y], [W, y]], w: 22, fill, say: SAY[key], at: project([lon, lat]) }]; })),
    'meridiano-de-greenwich': { line: [[project([0, 0])[0], 0], [project([0, 0])[0], H]], w: 22, fill: '#2C8FE0', say: 'línea de pie, de arriba abajo', at: project([0, 47]) },
  },
});
