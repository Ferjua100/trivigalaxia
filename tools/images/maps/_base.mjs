// Lo común de los mapas de «tocar» (docs/MAPAS.md §3 y §5): de la descripción de un mapa (tools/images/maps/<id>.mjs) a sus dos
// mitades, el archivo que baja el navegador (sin nombres) y la ficha del catálogo (con ellos, solo para el servidor).
//
// Un mapa exporta por defecto una función que devuelve:
//   { w, h, alt, under, over, labels, points, zones: { <clave>: { d | polygon | rect | circle | line, … } } }
// Los de geografía devuelven también `project`, que pasa [lon, lat] a puntos del dibujo: las pruebas miran que cada ciudad caiga en su zona.
// `labels` son los rótulos: van encima de `over`, y la familia «plano» los quita con «mudo».
// La lista de claves y los nombres están en claves.mjs: si falta o sobra alguna zona, no se construye.
import { createHash } from 'node:crypto';
import { merge, mesh, transform } from 'topojson-client';
import { optimize } from 'svgo';
import { MAP_FILE_VERSION, MAP_LIMITS, linkZones, mapFileErrors, mapPairErrors, parseOutline, placeOf, readingOrder } from '../../../shared/maps.js';
import { C, circulo, el, grupo, incrustar, lienzo, n as short, texto, trazo } from '../families/_comun.mjs';
import { MAPS } from './claves.mjs';

export { MAPS };
const one = (x) => String(Math.round(x * 10) / 10);

// ───────── formas → trazado (solo M, L y Z) ─────────
/** Puntos [[x, y], …] → «M…L…Z». */
export const outline = (points, closed = true) => `M${points.map(([x, y]) => `${one(x)},${one(y)}`).join('L')}${closed ? 'Z' : ''}`;
export const circlePoints = (cx, cy, r, sides = 28) => Array.from({ length: sides }, (_, i) => [cx + r * Math.cos((i / sides) * 2 * Math.PI), cy + r * Math.sin((i / sides) * 2 * Math.PI)]);
/** Rectángulo con las esquinas redondas. */
export function rectPoints(x, y, w, h, r = 0) {
  if (!r) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const corner = (cx, cy, from) => [0, 1, 2, 3].map((i) => { const a = from + (i / 3) * (Math.PI / 2); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  return [...corner(x + w - r, y + r, -Math.PI / 2), ...corner(x + w - r, y + h - r, 0), ...corner(x + r, y + h - r, Math.PI / 2), ...corner(x + r, y + r, Math.PI)];
}
function pathOf(shape) {
  if (shape.d) return shape.d;
  if (shape.line) return outline(shape.line, false);
  if (shape.circle) return outline(circlePoints(...shape.circle));
  if (shape.rect) return outline(rectPoints(...shape.rect));
  if (shape.polygon) return outline(shape.polygon);
  throw new Error('una zona necesita d, line, circle, rect o polygon');
}

// ───────── centro y tamaño para el dedo ─────────
const toSegment = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
/** El punto de dentro más lejos del borde y a cuánto está: ahí va el nombre al corregir. */
function middle(rings) {
  const inside = (x, y) => rings.reduce((odd, ring) => {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd;
    return odd;
  }, false);
  const edge = (x, y) => { let best = Infinity; for (const ring of rings) for (let i = 0; i < ring.length; i += 1) best = Math.min(best, toSegment(x, y, ring[i], ring[(i + 1) % ring.length])); return inside(x, y) ? best : -best; };
  const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  let best = { x: xs[0], y: ys[0], r: -Infinity, score: -Infinity }, [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let step = 0; step < 6; step += 1) {
    for (let i = 0; i <= 20; i += 1) for (let j = 0; j <= 20; j += 1) { const x = x0 + ((x1 - x0) * i) / 20, y = y0 + ((y1 - y0) * j) / 20, r = edge(x, y), score = r - Math.hypot(x - cx, y - cy) / 50; if (score > best.score) best = { x, y, r, score }; } // a igualdad, el más centrado
    const [w, h] = [(x1 - x0) / 8, (y1 - y0) / 8];
    [x0, x1, y0, y1] = [best.x - w, best.x + w, best.y - h, best.y + h];
  }
  return { x: best.x, y: best.y, r: Math.max(0.5, best.r) };
}
function halfway(points) {
  const long = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let left = long.reduce((a, b) => a + b, 0) / 2, i = 0;
  while (i < long.length - 1 && left > long[i]) left -= long[i++];
  const f = left / long[i];
  return { x: points[i][0] + (points[i + 1][0] - points[i][0]) * f, y: points[i][1] + (points[i + 1][1] - points[i][1]) * f };
}

// ───────── construir ─────────
/** Una capa con menos letras: sin decimales de sobra ni grupos vacíos. */
function slim(markup, w, h) {
  if (!markup) return '';
  const { data } = optimize(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${markup}</svg>`, {
    multipass: true, floatPrecision: 1, plugins: [{ name: 'preset-default', params: { overrides: { cleanupIds: false, mergePaths: false } } }],
  });
  return data.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}
/** Los id de las dos capas, renombrados con un número que solo sale en este mapa: en una página puede haber varios a la vez. */
function ownIds(id, layers) {
  const base = parseInt(createHash('sha256').update(id).digest('hex').slice(0, 5), 16) * 100, ids = new Map();
  for (const [, old] of layers.join('').matchAll(/\bid="([^"]+)"/g)) ids.set(old, `z${base + ids.size}`);
  return layers.map((layer) => layer.replace(/(\bid="|url\(#|href="#)([^")]+)/g, (_, before, old) => before + (ids.get(old) ?? old)));
}
/**
 * @param {string} id  @param {object} def lo que devuelve el módulo del mapa
 * @param {object|null} [before] la ficha que ya había: cada zona conserva SU número, que puede estar en una partida a medias
 * @returns {{ file: object, entry: object, json: string }}
 */
export function build(id, def, before = null) {
  const list = MAPS[id];
  if (!list) throw new Error(`«${id}» no está en la lista cerrada (tools/images/maps/claves.mjs)`);
  const missing = Object.keys(list.zones).filter((key) => !def.zones[key]), extra = Object.keys(def.zones).filter((key) => !list.zones[key]);
  if (missing.length || extra.length) throw new Error(`${missing.length ? `faltan las zonas ${missing.join(', ')}. ` : ''}${extra.length ? `Sobran ${extra.join(', ')}.` : ''}`);
  const noPoint = (list.points ?? []).filter((key) => !def.points?.[key]), odd = Object.keys(def.points ?? {}).filter((key) => !list.points?.includes(key));
  if (noPoint.length || odd.length) throw new Error(`los puntos no son los de la lista: ${[...noPoint, ...odd].join(', ')}`);

  const { w, h } = def, compass = Boolean(list.compass);
  const zones = Object.entries(def.zones).map(([key, shape]) => {
    const d = pathOf(shape), rings = parseOutline(d);
    const at = shape.line ? { ...halfway(rings[0]), r: (shape.w ?? 24) / 2 } : shape.circle ? { x: shape.circle[0], y: shape.circle[1], r: shape.circle[2] } : middle(rings);
    const place = placeOf({ w, h, compass }, at.x, at.y);
    return {
      key, d, x: Number(one(shape.at?.[0] ?? at.x)), y: Number(one(shape.at?.[1] ?? at.y)), r: Number(one(at.r)),
      say: shape.say ? `${shape.say}${shape.say.includes(place) ? '' : `, ${place}`}` : place,
      ...(shape.line && { line: true, w: shape.w ?? 24 }), ...(shape.ring && { ring: shape.ring }), ...(shape.fill && { fill: shape.fill }),
    };
  });
  // Aro para las que en un móvil casi no se ven (`ring: false` = sin él). Dos aros no se pisan, y el que se queda en nada se quita.
  const small = zones.filter((zone) => !zone.line && !zone.ring && def.zones[zone.key].ring !== false && (2 * zone.r * 370) / w < 7.5);
  for (const zone of small) zone.ring = (13 * w) / 640;
  const ringed = zones.filter((zone) => zone.ring);
  for (const a of ringed) for (const b of ringed) if (a !== b) { const room = Math.hypot(a.x - b.x, a.y - b.y) - 2; if (a.ring + b.ring > room) { a.ring = Math.min(a.ring, room / 2); b.ring = Math.min(b.ring, room / 2); } }
  for (const zone of ringed) { zone.ring = Number(one(zone.ring)); if (zone.ring < Math.max(4, zone.r + 2)) delete zone.ring; }
  // Los números van en orden de lectura (no dicen nada que no se vea), pero una zona que ya tenía el suyo lo conserva para siempre.
  const ordered = readingOrder(zones, h), used = new Set(Object.values(before?.zones ?? {}).map((zone) => zone.n));
  let next = 0;
  const free = () => { do next += 1; while (used.has(next)); return next; };
  for (const zone of ordered) zone.n = before?.zones?.[zone.key]?.n ?? free();
  const links = linkZones(ordered);
  for (const [from, to] of Object.entries(def.links ?? {})) links.set(ordered.find(({ key }) => key === from).n, to.map((key) => (key ? ordered.find((zone) => zone.key === key).n : 0)));

  const [under, over] = ownIds(id, [def.under ?? '', [def.over ?? '', def.labels ?? '']].map((layer) => slim([layer].flat(9).join(''), w, h)));
  const file = {
    v: MAP_FILE_VERSION, w, h, compass, alt: def.alt, under, over,
    zones: ordered.map(({ key, n, ...zone }) => ({ n, ...zone, to: links.get(n) })),
  };
  const json = JSON.stringify(file);
  const entry = {
    f: `${createHash('sha256').update(json).digest('hex').slice(0, 12)}.json`, w, h, compass, name: list.name, what: list.what, ...(list.told && { told: true }),
    zones: Object.fromEntries(Object.keys(list.zones).map((key) => { const { n, x, y } = ordered.find((zone) => zone.key === key); return [key, { n, name: list.zones[key], x, y }]; })),
    ...(list.points && { points: Object.fromEntries(list.points.map((key) => [key, def.points[key].map((v) => Number(one(v)))])) }),
  };
  const errors = [...mapFileErrors(file), ...mapPairErrors(file, entry)];
  if (json.length > MAP_LIMITS.bytes) errors.push(`pesa ${Math.round(json.length / 1024)} KB (como mucho, ${MAP_LIMITS.bytes / 1024})`);
  if (errors.length) throw new Error(errors.slice(0, 8).join('; '));
  return { file, entry, json };
}

// ───────── dibujos sueltos: vistas previas y la familia «plano» ─────────
const INK = '#26324B';
/** Chincheta «Estás aquí» en (x, y), con una flecha hacia donde se mira. */
export function pinMark(x, y, look) {
  const turn = { n: 0, ne: 45, e: 90, se: 135, s: 180, so: 225, o: 270, no: 315 }[look];
  return grupo([
    turn === undefined ? '' : el('path', { d: 'M0,-34L11,-17L4,-19L4,-10L-4,-10L-4,-19L-11,-17Z', transform: `rotate(${turn})`, fill: C.rojo, stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' }),
    circulo(0, 0, 10, { fill: C.rojo, stroke: '#fff', 'stroke-width': 3 }), circulo(0, 0, 3.6, { fill: '#fff' }),
  ], { transform: `translate(${short(x)} ${short(y)})` });
}
/**
 * El mapa entero como dibujo: { svg, w, h }.
 * @param {{ on?: string[], names?: boolean|string[], pin?: [number, number, string?], fingers?: boolean }} [o] on = zonas en rosa; fingers = el blanco de toque a 370 px de ancho
 */
export function picture({ file, entry }, { on = [], names = false, pin = null, fingers = false } = {}) {
  const keyOf = new Map(Object.entries(entry.zones).map(([key, { n }]) => [n, key]));
  const body = file.zones.map((zone) => {
    const lit = on.includes(keyOf.get(zone.n));
    const line = zone.line && { fill: 'none', stroke: lit ? C.rosa : zone.fill ?? '#1565D8', 'stroke-width': lit ? 9 : 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    return trazo(zone.d, line || { 'fill-rule': 'evenodd', fill: lit ? C.rosa : zone.fill ?? 'none', stroke: lit ? '#8E1247' : zone.fill ? '#6F8498' : 'none', 'stroke-width': lit ? 2.4 : 1.2, 'stroke-linejoin': 'round' });
  });
  const rings = file.zones.filter((zone) => zone.ring).map((zone) => { const lit = on.includes(keyOf.get(zone.n)); return circulo(zone.x, zone.y, zone.ring, { fill: 'none', stroke: lit ? C.rosa : INK, 'stroke-opacity': lit ? 1 : 0.55, 'stroke-width': lit ? 5 : 2 }); });
  const shown = names === true ? [...keyOf.values()] : names || [];
  const tags = file.zones.filter((zone) => shown.includes(keyOf.get(zone.n))).map((zone) => {
    const { name } = entry.zones[keyOf.get(zone.n)];
    return texto(name[0].toUpperCase() + name.slice(1), zone.x, zone.y, 13, { color: INK });
  });
  const dots = fingers ? file.zones.map((zone) => circulo(zone.x, zone.y, 22 / (370 / file.w), { fill: 'none', stroke: C.rojo, 'stroke-width': 1, 'stroke-dasharray': '3 3' })) : '';
  return lienzo(file.w, file.h, [file.under, body, file.over, rings, dots, tags, pin ? pinMark(...pin) : '']);
}

// ───────── piezas para dibujar ─────────
/** Un dibujo de otra familia ({ svg } de dibujar()) metido en un cuadro, con sus id cambiados para que no choquen. */
let pasted = 0;
export function paste({ svg }, x, y, w, h = w) {
  pasted += 1;
  const { caja, dentro } = incrustar(svg, `k${pasted}k`), ids = new Map();
  const clean = dentro.replace(/\bid="([^"]+)"/g, (_, old) => { ids.set(old, `z${pasted * 100 + ids.size}`); return `id="${ids.get(old)}"`; })
    .replace(/url\(#([^)]+)\)/g, (_, old) => `url(#${ids.get(old)})`).replace(/href="#([^"]+)"/g, (_, old) => `href="#${ids.get(old)}"`);
  return el('svg', { x, y, width: w, height: h, viewBox: caja.join(' ') }, clean);
}
/** Rosa de los vientos pequeña, con las letras que se pidan (en Brújula basta la N: lo demás hay que saberlo). */
export const compassRose = (x, y, r, letters = 'N') => grupo([
  circulo(0, 0, r, { fill: '#fff', 'fill-opacity': 0.92, stroke: INK, 'stroke-width': 1.6 }),
  ...[0, 90, 180, 270].map((turn) => el('path', { d: `M0,${short(-r * 0.62)}L${short(r * 0.15)},0L${short(-r * 0.15)},0Z`, transform: `rotate(${turn})`, fill: turn ? '#9AA6BF' : C.rojo })),
  ...[...'NESO'].map((letter, i) => (letters.includes(letter) ? texto(letter, [0, r * 0.8, 0, -r * 0.8][i], [-r * 0.8, 0, r * 0.8, 0][i], r * 0.36, { color: INK, peso: 700 }) : '')),
], { transform: `translate(${short(x)} ${short(y)})` });

/** Quita los puntos que se apartan menos de `tol` de la línea (Douglas-Peucker). */
function thin(points, tol) {
  if (points.length < 3) return points;
  const a = points[0], b = points.at(-1);
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i += 1) { const gap = toSegment(points[i][0], points[i][1], a, b); if (gap > far) [far, at] = [gap, i]; }
  return far <= tol ? [a, b] : [...thin(points.slice(0, at + 1), tol).slice(0, -1), ...thin(points.slice(at), tol)];
}
/** Un trozo, recortado al marco [x0, y0, x1, y1] (Sutherland-Hodgman). */
function clipTo(ring, [x0, y0, x1, y1]) {
  const sides = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]];
  return sides.reduce((points, [axis, limit, sign]) => points.flatMap((b, i) => {
    const a = points.at(i - 1), inA = (a[axis] - limit) * sign >= 0, inB = (b[axis] - limit) * sign >= 0;
    const cross = () => { const f = (limit - a[axis]) / (b[axis] - a[axis]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
    return inA === inB ? (inB ? [b] : []) : inB ? [cross(), b] : [cross()];
  }), ring);
}
/**
 * Atlas (topojson) ya proyectado y con menos puntos. Se aligera cada frontera UNA vez, así que las dos zonas que la comparten siguen
 * encajando sin rendijas. No corta en el antimeridiano: en el mapa del mundo, el corte va por el estrecho de Bering (rotate([-11, 0])) y
 * se quitan los trozos que lo cruzan (`jump`).
 * @param {object} topology  @param {(point: [number, number], arc: number) => [number, number]} project
 * @param {{ tol?: number, specks?: number, clip?: [number, number, number, number], jump?: number }} [o]
 * specks = islotes más pequeños que eso, fuera; clip = marco al que se recorta
 * @returns {{ rings: (geometries: object[]) => [number, number][][], d: (geometries: object[]) => string, borders: (geometries: object[]) => string }}
 */
export function flatAtlas(topology, project, { tol = 0.6, specks = 1.2, clip = null, jump = Infinity } = {}) {
  const move = topology.transform ? transform(topology.transform) : null;
  const flat = { type: 'Topology', objects: topology.objects, arcs: topology.arcs.map((arc, index) => thin(arc.map((point, i) => project(move ? move(point, i) : point, index)), tol)) };
  const size = (ring) => { const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]); return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
  const surface = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length][1] - y * ring[(i + 1) % ring.length][0], 0)) / 2;
  const rings = (geometries) => merge(flat, geometries).coordinates.flat().filter((ring) => ring.length > 3 && !ring.some((p, i) => i && Math.abs(p[0] - ring[i - 1][0]) > jump))
    .map((ring) => (clip ? clipTo(ring.slice(0, -1), clip) : ring.slice(0, -1))).filter((ring) => ring.length > 2).sort((a, b) => size(b) - size(a)).filter((ring, i) => i === 0 || size(ring) >= specks).filter((ring) => surface(ring) > 0.4);
  return {
    rings, d: (geometries) => rings(geometries).map((ring) => outline(ring)).join(''),
    borders: (geometries) => mesh(flat, { type: 'GeometryCollection', geometries }, (a, b) => a !== b).coordinates.filter((l) => l.length > 1).map((l) => outline(l, false)).join(''),
  };
}
export { C, INK, circulo, el, grupo, texto, thin, trazo };
