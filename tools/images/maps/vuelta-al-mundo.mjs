// La primera vuelta al mundo: tres océanos, once sitios y la línea del viaje con sus flechas. Al llegar al borde sigue por el otro lado.
import { flatAtlas, outline } from './_base.mjs';
import { SEA, el, sprite, trazo } from './_geo.mjs';
import { world } from './_mundo.mjs';
import { clearOf, foam, joined, sayAll, spots, together } from './_europa2.mjs';
import { mask } from './_raster.mjs';
import { smooth } from './espana-rios.mjs';
import { RUTA_VUELTA } from '../datos/sitios.mjs';
import { mundo } from '../families/_mapas.mjs';

const map = world(760, 66, -59), { project, w: W, h: H } = map;
/** Hasta dónde llega cada océano, a la escala de una lámina escolar; la tierra se quita sola. El Pacífico es lo que queda. Ni el Ártico ni el Antártico salen en el marco. */
const NONE = [[[27, 40.3], [42.5, 40.3], [42.5, 48], [27, 48]], [[45, 35], [57, 35], [57, 49], [45, 49]], [[30, 62], [45, 62], [45, 67], [30, 67]]]; // el mar Negro, el Caspio y el Blanco
const INDIAN = [[20, -60], [20, -30], [36, 0], [36, 14], [32, 30.2], [45, 32], [66, 27], [78, 25], [88, 25], [98.5, 18], [98.5, 8], [103.5, 1.2], [105.5, -6], [120, -9], [130, -11], [141.8, -9.5], [142.5, -11], [145, -37], [147, -43], [147, -60]];
const ATLANTIC = [[-67, -60], [-67, -56], [-69, -52], [-69, -45], [-64, -38], [-60, -35], [-45, -15], [-50, -5], [-65, 0], [-76, 5], [-79.5, 9], [-84, 11.5], [-92, 16], [-100, 20], [-100, 30], [-88, 34], [-80, 42], [-96, 58], [-96, 66.5], [30, 66.5], [30, 54], [42, 44], [42, 40], [37, 38], [37, 31.5], [31, 30.5], [16, 15], [20, -20], [20, -60]];
const SAY = sayAll({
  'un punto en unas islas': 'islas-canarias islas-filipinas islas-molucas islas-de-cabo-verde', 'un punto en una isla': 'isla-de-guam isla-de-timor', 'un punto en la costa': 'sanlucar-de-barrameda bahia-de-rio-de-janeiro rio-de-la-plata', 'un punto en la punta de un continente': 'estrecho-de-magallanes cabo-de-buena-esperanza',
});
/** La línea del viaje, partida en el borde del mapa y con huecos en los sitios. */
function voyage(dots) {
  const flat = smooth(RUTA_VUELTA, 8).map(([lon, lat]) => project([lon, lat])), fine = flat.flatMap((p, i) => { const q = flat[i + 1]; if (!q || Math.abs(q[0] - p[0]) > W / 2) return [p, null]; const k = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2)); return Array.from({ length: k }, (_, j) => [p[0] + ((q[0] - p[0]) * j) / k, p[1] + ((q[1] - p[1]) * j) / k]); });
  const pieces = [[]];
  for (const p of fine) if (!p || dots.some(([x, y, r]) => Math.hypot(p[0] - x, p[1] - y) < r + 2)) { if (pieces.at(-1).length) pieces.push([]); } else pieces.at(-1).push(p);
  return pieces.filter((piece) => piece.length > 3);
}
/** Puntas de flecha cada `gap` unidades de línea. */
function arrows(pieces, gap = 62) {
  let left = gap * 0.5;
  return pieces.flatMap((points) => points.flatMap((p, i) => {
    if (!i) return [];
    left -= Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
    if (left > 0 || i < 5 || i > points.length - 5) return [];
    left = gap;
    const a = points[i - 4], long = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, [ux, uy] = [(p[0] - a[0]) / long, (p[1] - a[1]) / long];
    return [outline([[p[0] + ux * 7, p[1] + uy * 7], [p[0] - ux * 4 - uy * 6, p[1] - uy * 4 + ux * 6], [p[0] - ux * 4 + uy * 6, p[1] - uy * 4 - ux * 6]])];
  })).join('');
}
export default () => {
  const O = { w: W, h: H, project, tol: 0.6, specks: 6, step: 0.5 }, { topo, geoms } = mundo('110m'), rings = flatAtlas(topo, project, { tol: 0.6, specks: 2.5, jump: map.jump }).rings(geoms.filter((g) => g.id !== '010')), land = mask(rings, W, H, O.step);
  const sites = spots('vuelta-al-mundo', project, { r: 8, ring: 13, says: SAY }), dots = Object.values(sites).map(({ circle }) => circle), holes = dots.map(([x, y, r]) => [x, y, r + 1.5]), on = (points) => { const area = mask([points.map((p) => project(p))], W, H, O.step); return clearOf(holes, (x, y, i) => area[i]); };
  const areas = together(O, [['', (x, y, i) => land[i] || holes.some(([a, b, r]) => Math.hypot(x - a, y - b) <= r)], ...NONE.map((points) => ['', on(points)]), ['oceano-indico', on(INDIAN)], ['oceano-atlantico', on(ATLANTIC)], ['oceano-pacifico', () => true]], []);
  const pieces = voyage(dots), d = pieces.map((piece) => outline(piece, false)).join(''), line = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, heads = arrows(pieces), deco = [['velero', ...project([-46, 31]), 38], ['ballena', ...project([-140, -42]), 36], ['delfin', ...project([82, -14]), 28]];
  const near = [...rings, ...pieces.map((piece) => [...piece.map(([x, y]) => [x, y - 6]), ...piece.map(([x, y]) => [x, y + 6]).reverse()])];
  const DRESS = { 'oceano-atlantico': ['#B4E0F6', 'agua entre dos continentes'], 'oceano-pacifico': ['#CDE9F2', 'agua, la zona más grande, partida en los dos lados del mapa'], 'oceano-indico': ['#A5D8E6', 'agua'] };
  return {
    w: W, h: H, project, alt: 'Mapa del mundo con la línea de un viaje en barco y sus flechas, un punto en cada parada y los mares en azules distintos. Sin nombres.',
    under: [el('rect', { width: W, height: H, fill: SEA }), trazo(joined(rings), { fill: '#F3E7BE', stroke: '#B8A878', 'stroke-width': 1, 'stroke-linejoin': 'round' })],
    over: [foam('viaje', O, near, deco, 66), trazo(d, { ...line, stroke: '#fff', 'stroke-width': 6 }), trazo(d, { ...line, stroke: '#6B3FA0', 'stroke-width': 3, 'stroke-dasharray': '8 5' }), trazo(heads, { fill: '#6B3FA0', stroke: '#fff', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }), deco.map(([name, x, y, size]) => sprite(name, x, y, size))],
    zones: { ...Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: joined(areas[key]), fill, say }])), ...sites },
  };
};
