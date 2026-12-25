// Piezas de los mapas de verdad: países por su nombre, mar con olas y animales, colores alegres y lo que se dice de cada zona.
// Natural Earth por world-atlas (dominio público), con los arreglos de families/_mapas.mjs.
import { createRequire } from 'node:module';
import { geoPath } from 'd3-geo';
import { neighbors } from 'topojson-client';
import { MAPS, C, circulo, el, flatAtlas, grupo, outline, paste, trazo } from './_base.mjs';
import { mask } from './_raster.mjs';
import { mundo } from '../families/_mapas.mjs';
import { paises } from '../families/_paises.mjs';
import { render } from '../families/dibujo.mjs';
import { slug } from './claves.mjs';

export const SEA = '#BFE6F8', SHALLOW = '#DDF3FC', OUTSIDE = '#E9EBE4', COAST = '#8FA9BD';
/** Colores de las zonas: claros, distintos entre sí y lejos del azul, el verde y el rojo de «elegida», «buena» y «mala». */
export const TINTS = ['#FFDB94', '#FFF3AE', '#DDD0FF', '#FFCBDB', '#D7EEAE', '#FFCDA8'];
export const ES_ATLAS = createRequire(import.meta.url)('es-atlas/es/provinces.json');

const byKey = new Map([...paises.values()].map((country) => [slug(country.nombre.replace(/^(?:el|la|los|las) /, '')), country]));
/** ¿Es un país de esos continentes, o uno de esos códigos numéricos? */
export const among = (continents, more = []) => { const nums = new Set([...[...paises.values()].filter((country) => continents.includes(country.continente)).map((country) => country.num), ...more]); return (g) => nums.has(g.id) || nums.has(g.properties.name); };
export const countryOf = (key) => { const country = byKey.get(key); if (!country) throw new Error(`no conozco el país «${key}»`); return country; };
export const zonesOf = (id) => Object.keys(MAPS[id].zones);

/** Reparte los colores para que dos vecinas no lleven el mismo. @param {number[][]} touching vecinos de cada una */
export function tintsFor(touching) {
  const picked = [];
  touching.forEach((next, i) => { const near = new Set(next.map((j) => picked[j])), count = TINTS.map((_, t) => picked.filter((p) => p === t).length); picked.push(TINTS.map((_, t) => t).filter((t) => !near.has(t)).sort((a, b) => count[a] - count[b] || a - b)[0] ?? i % TINTS.length); });
  return picked.map((t) => TINTS[t]);
}
const NUMBERS = ['ninguna vecina', 'una vecina', 'dos vecinas', 'tres vecinas', 'cuatro vecinas', 'cinco vecinas', 'seis vecinas', 'siete vecinas', 'ocho vecinas', 'nueve vecinas', 'diez vecinas'];
/** «junto al mar, con tres vecinas». */
export const sayLand = (coast, next) => (next ? `${coast ? 'junto al mar' : 'sin mar'}, con ${NUMBERS[next] ?? `${next} vecinas`}` : 'rodeada de mar');

// ───────── mar ─────────
export function random(seed) {
  let a = [...seed].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Olitas repartidas por el mar, lejos de la costa y de las cajas [x, y, ancho, alto] que se le digan. */
export function waves(seed, w, h, land, { boxes = [], gap = 62, clear = 13, inside = () => true, color = '#fff', opacity = 0.75 } = {}) {
  const step = 4, cols = Math.round(w / step), rows = Math.round(h / step), taken = mask(land, w, h, step), next = random(seed), put = [];
  const free = (x, y) => { if (x < 4 || y < 4 || x > w - 4 || y > h - 4 || !inside(x, y)) return false; for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, 1], [0, -1]]) { const c = Math.floor((x + dx * clear) / step), r = Math.floor((y + dy * clear) / step); if (c >= 0 && r >= 0 && c < cols && r < rows && taken[r * cols + c]) return false; } return boxes.every(([a, b, c, d]) => x < a - 10 || x > a + c + 10 || y < b - 8 || y > b + d + 8); };
  for (let i = 0; i < 4000; i += 1) { const x = next() * w, y = next() * h; if ([-10, 0, 10, 20].every((d) => free(x + d, y)) && put.every(([a, b]) => Math.hypot(a - x, (b - y) * 1.6) > gap)) put.push([x, y]); }
  return put.length ? trazo(put.map(([x, y]) => `M${x.toFixed(0)},${y.toFixed(0)}q4-5 8 0t8 0`).join(''), { fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-opacity': opacity }) : '';
}
/** Un dibujo del juego, plano y pequeño. */
export const sprite = (name, x, y, size, attrs) => { const body = paste(render(name, { plano: true }), x - size / 2, y - size / 2, size); return attrs ? grupo(body, attrs) : body; };
/** Mar con orilla clara alrededor de la tierra, tierra de fuera del tema, olas y adornos [dibujo, x, y, lado]. */
export function sea(seed, w, h, { land, outside = [], borders = '', deco = [], boxes = [], gap, halo = 14 }) {
  const shore = land.map((ring) => outline(ring)).join('');
  return [
    el('rect', { width: w, height: h, fill: SEA }),
    trazo(shore, { fill: 'none', stroke: SHALLOW, 'stroke-width': halo, 'stroke-linejoin': 'round' }),
    waves(seed, w, h, [...land], { boxes: [...boxes, ...deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size])], gap }),
    outside.length ? trazo(outside.map((ring) => outline(ring)).join(''), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1, 'stroke-linejoin': 'round' }) : '',
    borders ? trazo(borders, { fill: 'none', stroke: '#BFC4BC', 'stroke-width': 0.9, 'stroke-linejoin': 'round' }) : '',
    deco.map(([name, x, y, size]) => sprite(name, x, y, size)),
  ];
}

// ───────── un mapa de países ─────────
/** Ajusta la proyección para que quepan esos puntos [lon, lat] en `w` de ancho; devuelve el alto. */
export function fit(proj, points, w, margin = 4) {
  const target = { type: 'MultiPoint', coordinates: points };
  proj.fitWidth(w - 2 * margin, target);
  const [, [, bottom]] = geoPath(proj).bounds(target), [tx, ty] = proj.translate();
  proj.translate([tx + margin, ty + margin]);
  return Math.round(bottom + 2 * margin);
}
/**
 * @param {string} id mapa de la lista cerrada; sus zonas son países
 * @param {object} o  w, h, project; scale ('50m'); sees(país) → ¿se dibuja?; tiny: { clave: [lon, lat] } países que casi no se dibujan;
 *   noRing, ringOnly: qué zonas no llevan aro, o las únicas que lo llevan si son muy pequeñas
 *   inset: { has([lon, lat]), project } islas que van en un recuadro; drop(trozo) = trozos ya proyectados que no se dibujan
 */
export function countryMap(id, { w, h, project, scale = '50m', tol = 0.7, specks = 2, jump, alt, deco = [], boxes = [], gap, halo, sees = () => true, tiny = {}, inset = null, noRing = [], ringOnly = null, over = '', under = '', drop = null }) {
  const { topo, geoms } = mundo(scale), keys = zonesOf(id), nums = new Map(keys.map((key) => [countryOf(key).num, key]));
  const inBox = new Set();
  if (inset) topo.arcs.forEach((arc, i) => { const { scale: [sx, sy], translate: [tx, ty] } = topo.transform, [x, y] = arc[0]; if (inset.has([x * sx + tx, y * sy + ty])) inBox.add(i); });
  const seen = geoms.filter((g) => sees(g)), frame = [-16, -16, w + 16, h + 16];
  const flat = flatAtlas(topo, (point, arc) => (inBox.has(arc) ? inset.project(point) : project(point)), { tol, specks, clip: frame, jump });
  const strip = (rings) => (drop ? rings.filter((ring) => !drop(ring)) : rings);
  const next = neighbors(seen), mine = keys.map((key) => { const { num } = countryOf(key); return seen.filter((g) => g.id === num).sort((a, b) => b.arcs.flat(3).length - a.arcs.flat(3).length)[0]; });
  const index = new Map(mine.map((g, i) => [g, i])), touching = mine.map((g) => (g ? next[seen.indexOf(g)].map((j) => index.get(seen[j])).filter((j) => j !== undefined) : []));
  const tints = tintsFor(touching), uses = new Map();
  for (const g of geoms) for (const arc of new Set(g.arcs.flat(3).map((a) => (a < 0 ? ~a : a)))) uses.set(arc, (uses.get(arc) ?? 0) + 1);
  // El atlas da a Marruecos parte del Sáhara Occidental: la zona acaba en el paralelo 27° 40' y lo de más abajo se ve sin zona.
  const sahara = keys.includes('marruecos') && seen.find((g) => g.properties.name === 'W. Sahara'), limit = [[-14, 27.667], [-8.67, 27.667]].map((point) => project(point));
  const north = (ring) => {
    const [[ax, ay], [bx, by]] = limit, side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    return ring.flatMap((b, i) => { const a = ring.at(i - 1), p = side(a), q = side(b), f = p / (p - q), cross = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; return p <= 0 === q <= 0 ? (q <= 0 ? [b] : []) : q <= 0 ? [cross, b] : [cross]; });
  };
  const zones = {};
  keys.forEach((key, i) => {
    const g = mine[i];
    if (!g && !tiny[key]) throw new Error(`${id}: «${key}» no está en el atlas`);
    const coast = g ? g.arcs.flat(3).some((a) => uses.get(a < 0 ? ~a : a) === 1) : false, say = sayLand(coast, g ? next[seen.indexOf(g)].length : 1), rings = g ? strip(flat.rings([g])).map((ring) => (sahara && key === 'marruecos' ? north(ring) : ring)).filter((ring) => ring.length > 2) : [];
    zones[key] = tiny[key] ? { circle: [...project(tiny[key]), 3], fill: tints[i], say: `muy pequeña, ${say}` } : { d: rings.map((ring) => outline(ring)).join(''), fill: tints[i], say, ...((noRing.includes(key) || (ringOnly && !ringOnly.includes(key))) && { ring: false }) };
    if (!tiny[key] && !rings.length) throw new Error(`${id}: «${key}» no se ve en este marco`);
  });
  const others = seen.filter((g) => !nums.has(g.id) || !mine.includes(g)), outside = others.length ? strip(flat.rings(sahara ? [...others, mine[keys.indexOf('marruecos')]] : others)) : [];
  const land = strip(flat.rings(seen)).filter((ring) => ring.length > 2);
  return {
    w, h, alt, zones, land, project,
    under: [sea(id, w, h, { land, outside, borders: others.length ? flat.borders(others) : '', deco, boxes, gap, halo }), under], over,
  };
}
export { C, circulo, el, grupo, outline, trazo };
