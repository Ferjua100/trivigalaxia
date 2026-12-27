// Piezas de los mapas del mundo de la segunda tanda (docs/MAPAS.md §4): tierra sin fronteras para lo físico, países en un solo color para
// las capitales, y los contornos de Natural Earth (datos/natural-earth.json, dominio público) recortados por la costa.
import { readFileSync } from 'node:fs';
import { neighbors } from 'topojson-client';
import { circlePoints, flatAtlas, outline, trazo } from './_base.mjs';
import { COAST, OUTSIDE, SEA, SHALLOW, countryOf, el, sayLand, sea, sprite, tintsFor, waves, zonesOf } from './_geo.mjs';
import { areaOf, mask, traceAreas } from './_raster.mjs';
import { antarctica, world } from './_mundo.mjs';
import { mundo } from '../families/_mapas.mjs';
import { SITIOS } from '../datos/sitios.mjs';

export const NE = JSON.parse(readFileSync(new URL('../datos/natural-earth.json', import.meta.url), 'utf8'));
export const LAND = '#E3EFBF', LAND_EDGE = '#93AB7E', WATER = '#7CC3EA', DOT = '#FF9A4D';
/** Más fuertes que TINTS: para zonas que a esta escala son muy pequeñas. Igual de lejos del verde, el rojo y el azul del juego. */
export const BRIGHT = ['#FFB84D', '#FF9CC0', '#BBA0F7', '#F7DC4A', '#FF9F73', '#C3E06E'];
/** El mundo de casi todos: sin la Antártida, que aquí no dice nada. */
export const wide = (w = 760, north = 81, south = -56) => world(w, north, south);
const boxesOf = (deco) => deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size]);
const round = { 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };

/** Toda la tierra, sin fronteras: trozos ya proyectados. `south` = con la Antártida. */
export function coast(map, { scale = '50m', tol = 0.55, specks = 2, south = false } = {}) {
  const { topo, geoms } = mundo(scale), rings = flatAtlas(topo, map.project, { tol, specks, jump: map.jump, clip: [-16, -16, map.w + 16, map.h + 16] }).rings(geoms.filter((g) => g.id !== '010'));
  return south ? [...rings, antarctica(map)] : rings;
}
const pathOf = (rings) => rings.map((ring) => outline(ring)).join('');
/** Lagos que se ven a esta escala. */
export const lakes = (map, keys = ['superior', 'michigan', 'huron', 'erie', 'ontario', 'winnipeg', 'gran-lago-del-oso', 'gran-lago-del-esclavo', 'victoria', 'tanganica', 'malaui', 'baikal', 'ladoga', 'onega'], least = 3) => trazo(pathOf(keys.flatMap((key) => NE.lagos[key].map((ring) => ring[0].map((p) => map.project(p)))).filter((ring) => Math.abs(areaOf(ring)) > least)), { fill: '#BFE6F8', stroke: '#8CC4DF', 'stroke-width': 0.8, ...round });
/** Mar con olas, orilla clara, tierra de un solo color y adornos. */
export function physical(seed, map, rings, { deco = [], gap = 62, halo = 9, fill = LAND, edge = LAND_EDGE, water = '', boxes = [], calm = false } = {}) {
  const d = pathOf(rings);
  return [el('rect', { width: map.w, height: map.h, fill: SEA }), trazo(d, { fill: 'none', stroke: SHALLOW, 'stroke-width': halo, 'stroke-linejoin': 'round' }), calm ? '' : waves(seed, map.w, map.h, rings, { gap, boxes: [...boxesOf(deco), ...boxes] }),
    trazo(d, { 'fill-rule': 'evenodd', fill, stroke: edge, 'stroke-width': 0.9, 'stroke-linejoin': 'round' }), water, deco.map(([name, x, y, size]) => sprite(name, x, y, size))];
}

/** Caja de latitudes, para cortar una zona por arriba o por abajo: [['', band(…)], …] delante en clipped(). */
export const band = (west, east, south, north) => [[[[west, south], [east, south], [east, north], [west, north]]]];

// ───────── contornos de Natural Earth recortados por la costa ─────────
/** Lista de polígonos [[aro, agujero, …], …] en grados → trozos proyectados, metiendo puntos en los lados largos y sin cruzar el corte. */
export const flatten = (map, polygons) => polygons.flatMap((polygon) => polygon.map((ring) => {
  const points = ring.map((p) => map.project(p)), back = (x, prev) => (map.jump && Math.abs(x - prev) > map.jump ? x + (x < prev ? 2 : -2) * map.jump : x);
  for (let i = 1; i < points.length; i += 1) points[i] = [back(points[i][0], points[i - 1][0]), points[i][1]];
  return points;
}));
/** Máscara de unos polígonos; lo que se sale por un lado del mundo vuelve a entrar por el otro. */
export function maskOf(map, polygons, step) {
  const rings = flatten(map, polygons), all = mask(rings, map.w, map.h, step);
  if (map.jump) for (const shift of [-2 * map.jump, 2 * map.jump]) { const more = mask(rings.map((ring) => ring.map(([x, y]) => [x + shift, y])), map.w, map.h, step); more.forEach((v, i) => { if (v) all[i] = 1; }); }
  return all;
}
/**
 * Zonas sacadas de polígonos, cada una hasta la costa: la primera que contiene un punto se lo queda.
 * @param {[string, number[][][][]][]} areas clave ('' = de nadie) → polígonos  @param {'land'|'sea'} on
 */
export function clipped(map, rings, areas, { on = 'land', step = 0.4, tol = 0.6, specks = 10, holes = [] } = {}) {
  const land = mask(rings, map.w, map.h, step), cols = Math.round(map.w / step), want = on === 'land' ? 1 : 0, masks = areas.map(([key, polygons]) => [key, maskOf(map, polygons, step)]);
  return traceAreas(map.w, map.h, (x, y, c, r) => { const i = r * cols + c; return land[i] !== want || holes.some(([a, b, m]) => Math.hypot(x - a, y - b) < m) ? '' : masks.find(([, in_]) => in_[i])?.[0] ?? ''; }, { step, tol, specks });
}
export { pathOf };

// ───────── capitales ─────────
/** Un color aclarado con blanco. */
const pale = (color, k = 0.4) => `#${[1, 3, 5].map((i) => { const v = parseInt(color.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, '0'); }).join('')}`;
/** Todos los países que se ven, cada uno de un color: { under, land, colors: [[trazado, color], …] }. */
export function painted(id, { w, h, project, sees, plain = [], tol = 0.8, specks = 3, deco = [], gap }) {
  const { topo, geoms } = mundo('50m'), seen = geoms.filter(sees), flat = flatAtlas(topo, project, { tol, specks, clip: [-16, -16, w + 16, h + 16] }), land = flat.rings(seen), tints = tintsFor(neighbors(seen));
  return { land, under: sea(id, w, h, { land, deco, gap }), colors: seen.map((g, i) => [pathOf(flat.rings([g])), plain.includes(g.id) ? OUTSIDE : tints[i]]) };
}
/** Un punto en cada capital de SITIOS, sobre los países en colores claros. `base` = lo que devuelve painted(), o un countryMap() de _geo.mjs. */
export function capitals(id, { w, h, project, base, alt }) {
  const step = 1, land = mask(base.land, w, h, step), colors = base.colors ?? Object.values(base.zones).map((zone) => [zone.d, zone.fill]);
  const wet = (x, y) => [0, 45, 90, 135, 180, 225, 270, 315].some((turn) => { const c = Math.floor(x + 9 * Math.cos((turn * Math.PI) / 180)), r = Math.floor(y + 9 * Math.sin((turn * Math.PI) / 180)); return c >= 0 && r >= 0 && c < w && r < h && !land[r * Math.round(w) + c]; });
  return {
    w, h, project, alt, under: [base.under, colors.filter(([d]) => d).map(([d, fill]) => trazo(d, { 'fill-rule': 'evenodd', fill: fill === OUTSIDE ? fill : pale(fill), stroke: COAST, 'stroke-width': 0.9, 'stroke-linejoin': 'round' }))],
    zones: Object.fromEntries(zonesOf(id).map((key) => { const [x, y] = project(SITIOS[id][key]); return [key, { circle: [x, y, (6.5 * w) / 640], fill: DOT, ring: (13 * w) / 640, say: wet(x, y) ? 'un punto junto al mar' : 'un punto en el interior' }]; })),
  };
}

// ───────── países ─────────
/**
 * Como countryMap() de _geo.mjs, para mapas con islas sueltas y trozos que no están en paises.txt.
 * @param {object} o w, h, project, sees; nums: { clave: '630' } para las que no son un país de la lista;
 *   dots: { clave: [[lon, lat], …] } países que casi no se dibujan: un punto por isla, con el aro en la primera
 */
export function islands(id, { w, h, project, sees = () => true, nums = {}, dots = {}, tol = 0.6, specks = 2, deco = [], gap, halo, noRing = [], over = '', alt }) {
  const { topo, geoms } = mundo('50m'), keys = zonesOf(id), seen = geoms.filter(sees), flat = flatAtlas(topo, project, { tol, specks, clip: [-16, -16, w + 16, h + 16] }), size = (g) => g.arcs.flat(3).length;
  const mine = keys.map((key) => { const num = nums[key] ?? countryOf(key).num; return seen.filter((g) => g.id === num).sort((a, b) => size(b) - size(a))[0]; }), near = neighbors(seen);
  const next = mine.map((g) => (g ? near[seen.indexOf(g)] : [])), uses = new Map();
  for (const g of geoms) for (const arc of new Set(g.arcs.flat(3).map((a) => (a < 0 ? ~a : a)))) uses.set(arc, (uses.get(arc) ?? 0) + 1);
  const tints = tintsFor(next.map((list) => list.map((j) => mine.indexOf(seen[j])).filter((j) => j >= 0))), others = seen.filter((g) => !mine.includes(g)), land = flat.rings(seen);
  const zones = Object.fromEntries(keys.map((key, i) => {
    if (dots[key]) { const at = dots[key].map((p) => project(p)); return [key, { d: at.map(([x, y], j) => outline(circlePoints(x, y, j ? 3 : 3.6, 14))).join(''), at: at[0], ring: (13 * w) / 640, fill: DOT, say: at.length > 1 ? 'islas muy pequeñas, separadas' : 'una isla muy pequeña' }]; }
    const g = mine[i], rings = g ? flat.rings([g]) : [];
    if (!rings.length) throw new Error(`${id}: «${key}» no se ve en este marco`);
    return [key, { d: pathOf(rings), fill: tints[i], say: sayLand(g.arcs.flat(3).some((a) => uses.get(a < 0 ? ~a : a) === 1), next[i].length), ...(noRing.includes(key) && { ring: false }) }];
  }));
  return { w, h, project, alt, zones, land, under: sea(id, w, h, { land, outside: others.length ? flat.rings(others) : [], borders: others.length ? flat.borders(others) : '', deco, gap, halo, boxes: Object.values(dots).flat().map((p) => { const [x, y] = project(p); return [x - 12, y - 12, 24, 24]; }) }), over };
}
