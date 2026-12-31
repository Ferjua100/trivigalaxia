// Los cinco climas, simplificados como en los libros de Primaria (docs/MAPAS.md §4). La leyenda los cuenta con dibujos: lluvia, calor, frío y nieve.
import { REGIONS, H, W, backdrop, flat, mainland, project } from './_espana.mjs';
import { C, el, sprite, trazo } from './_geo.mjs';
import { mask } from './_raster.mjs';
import { smooth } from './espana-rios.mjs';
import { awayFrom, joined, together } from './_europa2.mjs';
import { CIUDADES } from '../datos/espana.mjs';
import { MAPS, slug } from './claves.mjs';

/** Montañas: franjas alrededor de su línea, con su medio ancho. */
const HIGH = [
  [[[-1.35, 42.95], [-0.7, 42.84], [0, 42.68], [0.65, 42.64], [1.4, 42.5], [2.2, 42.38]], 13], [[[-6.9, 42.75], [-6, 43.03], [-4.9, 43.1], [-3.9, 43.05]], 9.5], [[[-3.2, 41.12], [-3.9, 40.84], [-4.6, 40.5], [-5.3, 40.28], [-6, 40.36]], 10],
  [[[-3.1, 42.2], [-2.8, 42.02], [-1.9, 41.76]], 10], [[[-2.1, 40.75], [-1.6, 40.5], [-0.75, 40.4]], 12], [[[-3.7, 37.05], [-3.1, 37.1], [-2.6, 37.25]], 9],
];
const AREAS = {
  'clima-oceanico': [[-10, 41.7], [-8.1, 41.75], [-7.5, 42.1], [-7, 42.5], [-6.6, 42.95], [-4.9, 43.05], [-3.4, 42.98], [-2.4, 42.85], [-1.5, 42.95], [-1.2, 43.6], [-3, 44], [-10, 44]],
  'clima-mediterraneo': [[3.6, 43], [2.6, 42.5], [2, 41.95], [1.2, 41.5], [0.5, 40.95], [-0.2, 40.35], [-0.75, 39.9], [-1.1, 39.4], [-1, 38.7], [-1.6, 38.35], [-2.3, 37.75], [-3.2, 37.85], [-4, 38.1], [-5, 38.08], [-6, 37.85], [-7.8, 37.7], [-7.8, 35], [6, 35], [6, 43]],
};
const DRESS = {
  'clima-oceanico': ['#A9DCC9', 'tierra junto a la costa', ['nube-con-lluvia', 'nube-con-lluvia']], 'clima-mediterraneo-de-interior': ['#FFE08A', 'tierra adentro, la zona más grande', ['sol', 'copo-de-nieve']], 'clima-de-montana': ['#CBB3E6', 'varios trozos alargados', ['nube-con-nieve', 'copo-de-nieve']],
  'clima-mediterraneo': ['#FFB98A', 'tierra junto a la costa, con unas islas', ['sol', 'sol-y-nubes']], 'clima-subtropical': ['#F7A8C4', 'unas islas dentro de un recuadro', ['sol', 'palmera']],
};
const BOX = [377, 5, 257, 67];
export default () => {
  const O = { w: W, h: H, project: mainland, tol: 0.6, specks: 5 }, step = 0.5, isles = mask(flat.rings(REGIONS.filter((g) => g.id === '05')), W, H, step), rest = mask(flat.rings(REGIONS.filter((g) => g.id !== '05')), W, H, step);
  const curves = HIGH.map(([line, half]) => [smooth(line.map((p) => mainland(p)), 5), half]), inside = Object.entries(AREAS).map(([key, points]) => { const line = smooth([...points, points[0]].map((p) => mainland(p)), 5); return [key, mask([line.slice(0, -1)], W, H, step)]; });
  const areas = together(O, [
    ['clima-subtropical', (x, y, i) => isles[i]], ['', (x, y, i) => !rest[i]], ['clima-de-montana', (x, y) => curves.some(([line, half]) => awayFrom(line, x, y) < half)],
    ...inside.map(([key, on]) => [key, (x, y, i) => on[i]]), ['clima-mediterraneo-de-interior', () => true],
  ], []);
  const places = Object.fromEntries(Object.entries(CIUDADES).map(([name, place]) => [slug(name), place]));
  const legend = Object.values(DRESS).map(([fill, , [a, b]], i) => { const x = BOX[0] + 6 + i * 49; return [el('rect', { x, y: BOX[1] + 6, width: 47, height: 55, rx: 8, fill, stroke: '#6F8498', 'stroke-width': 1.4 }), el('rect', { x: x + 2.5, y: BOX[1] + 9, width: 42, height: 26, rx: 6, fill: '#fff' }), sprite(a, x + 13, BOX[1] + 22, 21), sprite(b, x + 34, BOX[1] + 22, 21)]; });
  return {
    w: W, h: H, project, alt: 'Mapa de España con cinco colores, uno por clima, y una leyenda con dibujos de soles, nubes y copos. Sin nombres.', points: Object.fromEntries(MAPS['espana-climas'].points.map((key) => [key, project(places[key])])),
    under: [backdrop('climas'), trazo(flat.d(REGIONS), { fill: '#FFE08A', stroke: '#6F8498', 'stroke-width': 1.4 }), el('rect', { x: BOX[0], y: BOX[1], width: BOX[2], height: BOX[3], rx: 10, fill: '#fff', stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 }), legend],
    zones: Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: joined(areas[key]), fill, say }])),
  };
};
