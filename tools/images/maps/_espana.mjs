// Lo común de los mapas de España: proyección, Canarias en su recuadro, mar, vecinos y colores.
// Límites de es-atlas (IGN, CC BY 4.0) y países vecinos de world-atlas.
import { geoConicConformal } from 'd3-geo';
import { neighbors } from 'topojson-client';
import { flatAtlas, outline } from './_base.mjs';
import { C, COAST, ES_ATLAS, OUTSIDE, SEA, SHALLOW, el, sayLand, sprite, tintsFor, trazo, waves } from './_geo.mjs';
import { mundo } from '../families/_mapas.mjs';

export const W = 640, H = 520;
export const BOX = [408, 404, 220, 104]; // recuadro de Canarias: x, y, ancho, alto
export const mainland = geoConicConformal().parallels([37, 43]).rotate([3, 0]).fitExtent([[12, 14], [W - 10, H - 12]], { type: 'MultiPoint', coordinates: [[-9.4, 43.8], [4.4, 40.1], [-9.6, 38.7], [3.35, 42.4], [-3, 35.15]] });
export const canaries = geoConicConformal().parallels([27, 30]).rotate([16, 0]).fitExtent([[BOX[0] + 8, BOX[1] + 6], [BOX[0] + BOX[2] - 8, BOX[1] + BOX[3] - 6]], { type: 'MultiPoint', coordinates: [[-18.2, 27.6], [-13.4, 29.3]] });
export const project = (point) => (point[0] < -12 ? canaries : mainland)(point);
export const { autonomous_regions: { geometries: REGIONS }, provinces: { geometries: PROVINCES } } = ES_ATLAS.objects;
export const flat = flatAtlas(ES_ATLAS, project, { tol: 0.6, specks: 1.6 });

/** Identificador del atlas de cada comunidad y de cada provincia. */
export const REGION_IDS = {
  andalucia: '01', aragon: '02', asturias: '03', 'islas-baleares': '04', canarias: '05', cantabria: '06', 'castilla-y-leon': '07', 'castilla-la-mancha': '08', cataluna: '09', 'comunidad-valenciana': '10',
  extremadura: '11', galicia: '12', madrid: '13', murcia: '14', navarra: '15', 'pais-vasco': '16', 'la-rioja': '17', ceuta: '18', melilla: '19',
};
export const PROVINCE_IDS = Object.fromEntries(['alava', 'albacete', 'alicante', 'almeria', 'avila', 'badajoz', 'islas-baleares', 'barcelona', 'burgos', 'caceres', 'cadiz', 'castellon', 'ciudad-real', 'cordoba', 'a-coruna', 'cuenca', 'girona', 'granada', 'guadalajara', 'gipuzkoa',
  'huelva', 'huesca', 'jaen', 'leon', 'lleida', 'la-rioja', 'lugo', 'madrid', 'malaga', 'murcia', 'navarra', 'ourense', 'asturias', 'palencia', 'las-palmas', 'pontevedra', 'salamanca', 'santa-cruz-de-tenerife', 'cantabria', 'segovia', 'sevilla', 'soria', 'tarragona', 'teruel',
  'toledo', 'valencia', 'valladolid', 'bizkaia', 'zamora', 'zaragoza'].map((key, i) => [key, String(i + 1).padStart(2, '0')]));

/** Zonas de unas geometrías del atlas: { clave: { d, fill, say } }, con colores que no se repiten entre vecinas. @param {Set<string>} sea claves con costa */
export function areas(geometries, ids, sea, islands) {
  const keys = Object.keys(ids), shapes = keys.map((key) => geometries.find((g) => g.id === ids[key])), near = neighbors(geometries);
  const touching = shapes.map((g) => near[geometries.indexOf(g)].map((j) => shapes.indexOf(geometries[j])).filter((j) => j >= 0)), tints = tintsFor(touching);
  return Object.fromEntries(keys.map((key, i) => [key, { d: flat.d([shapes[i]]), fill: tints[i], say: islands[key] ?? sayLand(sea.has(key), touching[i].length) }]));
}
/** Mar, países vecinos y recuadro. `deco` cambia los animales: [dibujo, x, y, lado]. */
export function backdrop(seed, deco = [['velero', 34, 120, 38], ['delfin', 560, 330, 32], ['ballena-echando-agua', 40, 470, 40]]) {
  const { topo, geoms } = mundo('10m'), ids = ['620', '250', '504', '012', '020', '724'], near = geoms.filter((g) => ids.includes(g.id));
  // La España del atlas del mundo va debajo, del color de los vecinos: tapa las rendijas entre los dos atlas. Los islotes de Canarias, fuera.
  const around = flatAtlas(topo, (point) => (point[0] < -12 ? [-900, -900] : mainland(point)), { tol: 1, specks: 6, clip: [-16, -16, W + 16, H + 16] }), rings = around.rings(near), land = [...rings, ...flat.rings(REGIONS)];
  const canariesBox = [el('rect', { x: BOX[0], y: BOX[1], width: BOX[2], height: BOX[3], rx: 10, fill: SEA, stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 }),
    trazo(flat.d(REGIONS.filter((g) => g.id === '05')), { fill: 'none', stroke: SHALLOW, 'stroke-width': 9, 'stroke-linejoin': 'round' })];
  return [
    el('rect', { width: W, height: H, fill: SEA }), trazo(rings.map((ring) => outline(ring)).join(''), { fill: 'none', stroke: SHALLOW, 'stroke-width': 16, 'stroke-linejoin': 'round' }),
    trazo(flat.d(REGIONS.filter((g) => g.id === '04')), { fill: 'none', stroke: SHALLOW, 'stroke-width': 12, 'stroke-linejoin': 'round' }),
    waves(seed, W, H, land, { boxes: [BOX, ...deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size])] }),
    trazo(rings.map((ring) => outline(ring)).join(''), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1 }), trazo(around.borders(near.filter((g) => g.id !== '724')), { fill: 'none', stroke: COAST, 'stroke-width': 1 }),
    canariesBox, deco.map(([name, x, y, size]) => sprite(name, x, y, size)),
  ];
}
/** España de un solo color, con las comunidades en línea fina: fondo de los mapas de ríos, relieve y ciudades. */
export const plainSpain = (fill = '#FFF3CF', lines = true) => [trazo(flat.d(REGIONS), { fill, stroke: '#7D8FA3', 'stroke-width': 1.3, 'stroke-linejoin': 'round' }), lines ? trazo(flat.borders(REGIONS), { fill: 'none', stroke: '#CDB98A', 'stroke-width': 1.1 }) : ''];
export const BOX_SAY = 'unas islas dentro de un recuadro';
