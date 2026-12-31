// Las 24 franjas de una hora, de 15° cada una. Se corta en 172,5° O, y no por el estrecho de Bering, para que ninguna quede partida: el
// trozo de Siberia que se pasa sale por la izquierda. No es la hora oficial de cada país (docs/MAPAS.md §4).
import { INK, MAPS, circulo, el, flatAtlas, texto, trazo } from './_base.mjs';
import { LAND, LAND_EDGE, pathOf } from './_mundo2.mjs';
import { mundo } from '../families/_mapas.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const W = 912, STRIP = W / 24, TOP = 62, WEST = -172.5, RAD = Math.PI / 180, rise = (lat) => (1 + Math.SQRT1_2) * Math.tan((lat * RAD) / 2), K = W / (2 * Math.PI * Math.SQRT1_2);
const at = (lon, lat) => [((lon - WEST) / 360) * W, TOP + (rise(79) - rise(lat)) * K], H = Math.round(at(0, -57)[1]);
const project = ([lon, lat]) => at(((lon - WEST + 720) % 360) + WEST, lat);
const SEAS = ['#BFE6F8', '#DDF3FC'], HEADS = ['#FFF3AE', '#FFDB94'];
const label = (key) => (key === 'cero' ? '0' : key.replace('menos-', '−').replace('mas-', '+'));
/** Reloj con las 12 en punto. */
const clock = (x, y, r) => [circulo(x, y, r, { fill: '#fff', stroke: INK, 'stroke-width': 2.4 }), trazo([0, 90, 180, 270].map((turn) => { const a = turn * RAD; return `M${(x + Math.sin(a) * r * 0.72).toFixed(1)},${(y + Math.cos(a) * r * 0.72).toFixed(1)}L${(x + Math.sin(a) * r * 0.86).toFixed(1)},${(y + Math.cos(a) * r * 0.86).toFixed(1)}`; }).join(''), { stroke: INK, 'stroke-width': 1.6 }), trazo(`M${x - 1.2},${y}V${(y - r * 0.5).toFixed(1)}M${x + 1.2},${y}V${(y - r * 0.68).toFixed(1)}`, { stroke: '#D8344A', 'stroke-width': 2.2, 'stroke-linecap': 'round' }), circulo(x, y, 2, { fill: INK })];
export default () => {
  const { topo, geoms } = mundo('50m'), lands = geoms.filter((g) => g.id !== '010');
  // Dos copias: la del mapa y la que asoma por la izquierda. La costa se corta en 169° O; el trozo entre 172,5° O y 169° O es agua o la punta de Siberia.
  const copy = (shift) => flatAtlas(topo, ([lon, lat]) => at(((lon + 169 + 720) % 360) - 169 + shift, lat), { tol: 0.5, specks: 2.2, jump: W / 2, clip: [-12, TOP - 12, W + 12, H + 12] }).rings(lands);
  const land = pathOf([...copy(0), ...copy(-360)]), keys = Object.keys(MAPS['mundo-husos'].zones), x = (i) => i * STRIP;
  const spots = Object.fromEntries(Object.entries(SITIOS['mundo-husos']).map(([key, p]) => [key, project(p)]));
  return {
    w: W, h: H, project, alt: 'Mapa del mundo partido en 24 franjas de arriba abajo, cada una con su número. En la franja 0 hay un reloj que marca las 12.',
    under: el('rect', { width: W, height: H, fill: SEAS[0] }),
    zones: Object.fromEntries(keys.map((key, i) => [key, { polygon: [[x(i), 0], [x(i + 1), 0], [x(i + 1), H], [x(i), H]], fill: SEAS[i % 2], say: `pone ${label(key).replace('−', 'menos ').replace('+', 'más ')}`, at: [x(i) + STRIP / 2, H - 26 - (i % 2) * 20] }])),
    over: [trazo(land, { 'fill-rule': 'evenodd', fill: LAND, 'fill-opacity': 0.8, stroke: LAND_EDGE, 'stroke-width': 0.9, 'stroke-linejoin': 'round' }),
      trazo(keys.slice(1).map((_, i) => `M${x(i + 1)},${TOP - 22}V${H}`).join(''), { stroke: '#6F8498', 'stroke-width': 1, 'stroke-opacity': 0.55 }),
      keys.map((key, i) => el('rect', { x: x(i) + 1, y: 34, width: STRIP - 2, height: 30, rx: 7, fill: key === 'cero' ? '#FFFFFF' : HEADS[i % 2], stroke: INK, 'stroke-width': key === 'cero' ? 2.4 : 1.2 })),
      clock(x(11) + STRIP / 2, 17, 15.5), Object.values(spots).map(([a, b]) => circulo(a, b, 4.6, { fill: '#E0559A', stroke: '#fff', 'stroke-width': 1.8 }))],
    labels: keys.map((key, i) => texto(label(key), x(i) + STRIP / 2, 49.5, 19, { color: INK, peso: 700 })), points: spots,
  };
};
