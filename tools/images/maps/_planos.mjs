// Lo común de los planos inventados: sitios con su dibujo y su rótulo, habitaciones con paredes y puertas, y adornos.
// Cada plano dice qué hay y dónde (docs/MAPAS.md §4); aquí, cómo se pinta.
import { INK, art, circulo, el, grupo, line, rect, shape, tag, texto, trazo } from './_dibujos.mjs';
import { MAPS, outline, rectPoints } from './_base.mjs';
import { random } from './_geo.mjs';

export const WALL = { fill: 'none', stroke: INK, 'stroke-width': 3.5, 'stroke-linejoin': 'round' };
export const GRASS = '#DDEFC4', GROUND = '#F2E3BF', PATH = '#EBD6A4', GAP = '#FFFFFF';

/** Sitios redondos en el campo: clave → [x, y, radio, color, rótulo, dibujo, tamaño]. */
export function spots(list, { font = 19 } = {}) {
  const zones = {}, over = [], labels = [];
  for (const [key, [x, y, r, fill, label, icon, size = r * 1.15]] of Object.entries(list)) {
    zones[key] = { circle: [x, y, r], fill, say: `pone «${label}»`, ring: false };
    over.push(art(icon, x, y - r * 0.16, size));
    labels.push(tag(label, x, y + r * 0.68, font));
  }
  return { zones, over, labels };
}
/** Habitaciones: clave → [x, y, ancho, alto, color, rótulo, dibujo, tamaño]. Las paredes van encima de la zona; las puertas las abren `doors`. */
export function rooms(list, { font = 19, wall = true } = {}) {
  const zones = {}, over = [], labels = [];
  for (const [key, [x, y, w, h, fill, label, icon, size = Math.min(w, h) * 0.46]] of Object.entries(list)) {
    zones[key] = { rect: [x, y, w, h], fill, say: `pone «${label}»` };
    if (wall) over.push(trazo(outline(rectPoints(x, y, w, h)), WALL));
    if (icon) over.push(art(icon, x + w / 2, y + h / 2 - font * 0.72, size));
    labels.push(texto(label, x + w / 2, icon ? y + h / 2 - font * 0.72 + size / 2 + font * 0.85 : y + h / 2, font, { color: INK }));
  }
  return { zones, over, labels };
}
/** Huecos en las paredes: [x, y, ¿en una pared tumbada?, largo]. */
export const doors = (list) => list.map(([x, y, flat, long = 30]) => [rect(x - (flat ? long / 2 : 3.5), y - (flat ? 3.5 : long / 2), flat ? long : 7, flat ? 7 : long, { fill: GAP }), flat ? line(`M${x - long / 2},${y - 5}v10M${x + long / 2},${y - 5}v10`, INK, 2.5) : line(`M${x - 5},${y - long / 2}h10M${x - 5},${y + long / 2}h10`, INK, 2.5)]);

/** Matas de hierba y flores repartidas, siempre iguales, lejos de lo que ya hay. @param {[number, number, number][]} busy círculos que se respetan */
export function meadow(seed, w, h, busy, many = 60) {
  const next = random(seed), tufts = [], flowers = [], taken = busy.map((p) => [...p]);
  for (let i = 0; i < many * 6 && tufts.length + flowers.length < many; i += 1) {
    const x = 12 + next() * (w - 24), y = 12 + next() * (h - 24);
    if (taken.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) < r + 12)) continue;
    taken.push([x, y, 14]);
    if (next() < 0.7) tufts.push(`M${(x - 5).toFixed(0)},${y.toFixed(0)}l-2,-7m7,7v-9m5,9l3,-7`); else flowers.push([x, y, ['#fff', '#FFD5E3', '#FFF3AE'][Math.floor(next() * 3)]]);
  }
  return [line(tufts.join(''), '#A5CC83', 2.2), flowers.map(([x, y, fill]) => [circulo(x, y, 4.2, { fill, stroke: '#A5CC83', 'stroke-width': 1 }), circulo(x, y, 1.5, { fill: '#F2B632' })])];
}
export const road = (d, width = 24, color = PATH) => [line(d, '#D8BF86', width + 4), line(d, color, width)];
/** Barra de escala con dos tramos. */
export const scaleBar = (x, y, long, label) => [rect(x, y, long / 2, 8, { fill: INK, stroke: INK, 'stroke-width': 1.6 }), rect(x + long / 2, y, long / 2, 8, { fill: '#fff', stroke: INK, 'stroke-width': 1.6 }), texto('0', x, y + 22, 15, { color: INK }), texto(label, x + long, y + 22, 15, { color: INK })];
export const labelled = (id) => Object.keys(MAPS[id].zones);
export { INK, art, circulo, el, grupo, line, rect, shape, tag, texto, trazo };
