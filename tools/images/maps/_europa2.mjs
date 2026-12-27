// Lo que comparten los mapas nuevos de España y de Europa (y los dos del mundo con sitios sueltos): sitios como puntos, volcanes y cumbres, montañas
// por una línea, tierra de un solo color, y países y mares trazados a la vez para que encajen sin rendijas.
import { SITIOS } from '../datos/sitios.mjs';
import { mundo } from '../families/_mapas.mjs';
import { flatAtlas, outline, trazo } from './_base.mjs';
import { among, countryOf, sea, waves } from './_geo.mjs';
import { mask, traceAreas } from './_raster.mjs';

export const PLAIN = { fill: '#FFF3CF', stroke: '#C2BD9E', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }; // tierra del tema, en un color
export const PEAK = { fill: '#A5774F', stroke: '#6B4A2E', 'stroke-width': 1.4, 'stroke-linejoin': 'round' };
const f = (v) => v.toFixed(1);

// ───────── sitios sueltos ─────────
/** Cada sitio de datos/sitios.mjs, un redondel con aro. says = { clave: lo que se oye }; `other` = lo que se oye en las demás. */
export function spots(id, project, { r = 7, ring = 13, fill = '#FF9A4D', says = {}, other = 'un punto' } = {}) {
  return Object.fromEntries(Object.entries(SITIOS[id]).map(([key, place]) => [key, { circle: [...project(place), r], ring, fill: typeof fill === 'function' ? fill(key) : fill, say: says[key] ?? other }]));
}
/** { clave: texto } para varias claves con lo mismo: sayAll({ 'en la costa': 'oslo riga' }). */
export const sayAll = (groups) => Object.fromEntries(Object.entries(groups).flatMap(([say, keys]) => keys.split(' ').map((key) => [key, say])));

// ───────── montañas ─────────
/** Triángulo con la punta nevada: { polygon } para la zona y `snow` para la capa de encima. */
export function summit([x, y], size) {
  const h = size * 1.15, a = size * 0.86, top = y - h * 0.62, base = y + h * 0.38;
  return { polygon: [[x - a, base], [x, top], [x + a, base]], snow: `M${f(x - a * 0.36)},${f(top + h * 0.36)}L${f(x)},${f(top)}L${f(x + a * 0.36)},${f(top + h * 0.36)}L${f(x + a * 0.12)},${f(top + h * 0.29)}L${f(x - a * 0.1)},${f(top + h * 0.42)}Z` };
}
/** Montañitas repartidas por unas líneas ya proyectadas. */
export function peaks(lines, size) {
  const list = lines.flatMap((points) => {
    const long = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1])), total = long.reduce((a, b) => a + b, 0), many = Math.max(1, Math.round(total / (size * 1.5)));
    const at = (t) => { let i = 0; while (i < long.length - 1 && t > long[i]) t -= long[i++]; const k = Math.min(1, t / long[i]); return [0, 1].map((n) => points[i][n] + (points[i + 1][n] - points[i][n]) * k); };
    return Array.from({ length: many }, (_, i) => summit(at((total * (i + 0.5)) / many), size * (i % 2 ? 0.86 : 1.06)));
  }).sort((a, b) => a.polygon[0][1] - b.polygon[0][1]);
  return list.length ? [trazo(list.map(({ polygon }) => outline(polygon)).join(''), PEAK), trazo(list.map(({ snow }) => snow).join(''), { fill: '#fff' })] : '';
}
/** Distancia de (x, y) a una línea de puntos. */
export function awayFrom(points, x, y) {
  let best = Infinity;
  for (let i = 1; i < points.length; i += 1) {
    const [ax, ay] = points[i - 1], dx = points[i][0] - ax, dy = points[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
}

// ───────── tierra y mar ─────────
/** Lo que se ve alrededor de Europa. Lo de la otra punta del mundo da la vuelta al proyectarlo y taparía el marco entero. */
export const AROUND = among(['europa', 'africa', 'asia'], ['Kosovo', 'Palestine', 'W. Sahara', 'Isle of Man', 'Jersey', 'Guernsey', 'Faeroe Is.', 'Åland']);
/** El atlas del mundo ya proyectado y recortado al marco: { rings(filtro), borders(filtro) }. */
export function atlas({ w, h, project, sees = AROUND, scale = '50m', tol = 0.8, specks = 2.5, jump }) {
  const { topo, geoms: all } = mundo(scale), geoms = all.filter(sees), flat = flatAtlas(topo, project, { tol, specks, jump, clip: [-16, -16, w + 16, h + 16] });
  const seen = (line) => line.slice(1).split('L').some((p) => { const [x, y] = p.split(',').map(Number); return x > -16 && x < w + 16 && y > -16 && y < h + 16; }); // las fronteras no se recortan: fuera las que no se ven
  return { rings: (keep = () => true) => flat.rings(geoms.filter(keep)), borders: (keep = () => true) => flat.borders(geoms.filter(keep)).split(/(?=M)/).filter(seen).join('') };
}
/** Fondo de los mapas de sitios: mar, y toda la tierra en un color. `lines` = con las fronteras, finas. */
export function plainLand(seed, o, { keep = () => true, deco = [], boxes = [], lines = true, gap, halo } = {}) {
  const flat = atlas(o), land = flat.rings(keep), d = land.map((ring) => outline(ring)).join('');
  return { land, layer: [sea(seed, o.w, o.h, { land, deco, boxes, gap, halo }), trazo(d, { ...PLAIN, stroke: '#8FA9BD' }), lines ? trazo(flat.borders(keep), { fill: 'none', stroke: '#CDB98A', 'stroke-width': 1 }) : ''] };
}
/** Quita unos redondeles [x, y, r] de una máscara: un punto encima de una zona grande no la pisa. */
export const clearOf = (dots, inside) => (x, y, i) => inside(x, y, i) && dots.every(([a, b, r]) => Math.hypot(x - a, y - b) > r);
/** Los lados de un contorno en [lon, lat], con más puntos: así siguen la curva de los paralelos. */
export const dense = (points, project) => points.flatMap((a, i) => { const b = points[(i + 1) % points.length], k = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 2)); return Array.from({ length: k }, (_, j) => project([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k])); });
/**
 * Tierras y mares trazados a la vez. Gana la primera máscara que contiene el punto.
 * @param {[string, [number, number][][]][]} lands clave (o '' = se ve y no se toca) → trozos ya proyectados, o una función (x, y) → ¿está dentro?
 * @param {[string, [number, number][]][]} seas clave (o '') → contorno en [lon, lat]; la tierra se quita sola
 * @returns {Record<string, [number, number][][]>}
 */
export function together({ w, h, project, step = 0.5, tol = 0.6, specks = 8 }, lands, seas) {
  const cols = Math.round(w / step), over = (rings) => { const on = mask(rings, w, h, step); return (x, y, i) => on[i]; };
  const layers = [...lands.map(([key, rings]) => [key, typeof rings === 'function' ? rings : over(rings)]), ...seas.map(([key, points]) => [key, over([dense(points, project)])])];
  return traceAreas(w, h, (x, y, c, r) => layers.find(([, has]) => has(x, y, r * cols + c))?.[0] ?? '', { step, tol, specks });
}
export const joined = (rings) => rings.map((ring) => outline(ring)).join('');
export const numOf = (key) => countryOf(key).num;
/** Olas que solo caen en el agua, por encima de las zonas de mar. */
export const foam = (seed, o, land, deco = [], gap = 60) => waves(seed, o.w, o.h, land, { gap, opacity: 0.85, boxes: deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size]) });
