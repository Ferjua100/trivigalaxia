// TriviGalaxia — las cuentas del mapa que se toca (js/ui/map.js): qué trozo se ve, qué se ha tocado y dónde caben los nombres.
// Funciones puras, sin página: las prueba tests/unit/mapas-pantallas.test.js.
//
// Una «vista» es el trozo del dibujo que se ve: { x, y, w, h, zoom }, con zoom 1 = entero. Siempre tiene la forma del dibujo.

import { MAP_LIMITS, distanceTo, fingerSize, inRing, touchAt } from '/shared/maps.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const wholeView = ({ w, h }) => ({ x: 0, y: 0, w, h, zoom: 1 });

/** Vista con ese zoom centrada en (cx, cy), sin salirse del dibujo. */
export function viewAt(map, zoom, cx, cy) {
  const z = clamp(zoom, 1, MAP_LIMITS.zoom), w = map.w / z, h = map.h / z;
  return { x: clamp(cx - w / 2, 0, map.w - w), y: clamp(cy - h / 2, 0, map.h - h), w, h, zoom: z };
}

/** Acerca o aleja dejando el punto (x, y) del dibujo bajo el dedo: `fx`, `fy` = en qué parte del marco está, de 0 a 1. */
export function zoomAround(map, zoom, x, y, fx, fy) {
  const z = clamp(zoom, 1, MAP_LIMITS.zoom), w = map.w / z, h = map.h / z;
  return viewAt(map, z, x - (fx - 0.5) * w, y - (fy - 0.5) * h);
}

/** De una vista a otra, sin tirones: el zoom crece por igual (multiplicando). `t` de 0 a 1. */
export function between(from, to, t) {
  if (t >= 1) return to;
  const zoom = from.zoom * (to.zoom / from.zoom) ** t;
  const k = Math.abs(to.zoom - from.zoom) < 1e-6 ? t : (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
  const mix = (a, b) => a + (b - a) * k;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), w: mix(from.w, to.w), h: mix(from.h, to.h), zoom };
}

/** ¿Se ve ese punto (con un margen, en partes del marco)? */
export const isInView = (view, x, y, margin = 0.04) => x >= view.x + view.w * margin && x <= view.x + view.w * (1 - margin) && y >= view.y + view.h * margin && y <= view.y + view.h * (1 - margin);

const LABEL = 52;     // unidades del dibujo: lo que ocupan el símbolo y el rótulo de un archipiélago
const SURE = 12;      // píxeles hasta la zona vecina: por debajo, el dedo podía querer decir la otra
const EASY = 30;      // una zona así de grande, en píxeles, se ve y se acierta sin acercar nada
const TINY = 28;      // y por debajo de esto tampoco se acierta con el ratón, y menos con un panel táctil: Moldavia mide 11

/** Nada debajo del dedo, pero sí el centro de unas islas, donde va su símbolo (la tormenta de Baleares en el mapa del tiempo): vale por ellas. */
const onLabel = (map, x, y) => map.zones.find((zone) => !zone.line && Math.hypot(x - zone.x, y - zone.y) <= LABEL && distanceTo(zone, zone.x, zone.y) > 0)?.n ?? null;

/**
 * Qué hace un toque. Con el ratón (o el panel táctil) la zona ya se ilumina antes de pulsar: vale la que hay debajo. Si es diminuta, o
 * la hay pegada al puntero, además se acerca el mapa: queda elegida y se ve si era esa. Con el dedo manda
 * touchAt(): si es una zona pequeña con vecinas al lado, el mapa se acerca (`zoom`). Lo que se ha tocado DENTRO de una zona se elige
 * ya, para que se vea cuál es y haya que tocar otra vez solo si no era esa; y si esa zona ya es cómoda, el mapa ni se mueve.
 * @returns {{ zone: number|null, zoom: number }} zoom = por cuánto multiplicar el de ahora (1 = no hace falta)
 */
export function readTouch(map, x, y, scale, { precise = false, canZoom = true } = {}) {
  const hit = touchAt(map, x, y, scale, { canZoom });
  if (precise) {
    const tiny = hit.doubt.map((n) => map.byNumber.get(n)).some((zone) => fingerSize(zone) * scale < TINY && distanceTo(zone, x, y) * scale < SURE);
    return { zone: touchAt(map, x, y, scale, { canZoom: false }).zone ?? onLabel(map, x, y), zoom: tiny ? hit.zoom : 1 };
  }
  if (hit.zone !== null || !hit.doubt.length) return { zone: hit.zone ?? onLabel(map, x, y), zoom: 1 };
  const near = hit.doubt.map((n) => map.byNumber.get(n)).map((zone) => ({ zone, far: distanceTo(zone, x, y) * scale }));
  const [first, second] = near;                          // touchAt() ya las da de más cerca a más lejos
  const inside = first.far === 0 && (second.far > 0 || inRing(first.zone, x, y) || inRing(second.zone, x, y));
  return { zone: inside ? first.zone.n : null, zoom: inside && (second.far >= SURE || fingerSize(first.zone) * scale >= EASY) ? 1 : hit.zoom };
}

/** Al corregir, en una pantalla pequeña: se acerca un poco para que lo tocado y la buena no queden uno encima de otro. null = se ven bien así. */
export function closerLook(map, a, b, scale, gap = 72) {
  const far = Math.hypot(a.x - b.x, a.y - b.y) * scale;
  if (far >= gap) return null;
  const view = viewAt(map, Math.min(1.7, gap / Math.max(far, 1)), (a.x + b.x) / 2, (a.y + b.y) / 2);
  const fits = ({ box }) => !box || (box[0] >= view.x && box[1] >= view.y && box[2] <= view.x + view.w && box[3] <= view.y + view.h);
  return fits(a) && fits(b) ? view : null;      // si una de las dos se quedara cortada, mejor el mapa entero
}

/** ¿Hay zonas en las que no cabe un dedo a ese tamaño? Entonces hacen falta los botones de acercar. */
export const hasSmall = (map, scale) => map.zones.some((zone) => fingerSize(zone) * scale < MAP_LIMITS.touch - 0.5);

/** La zona por la que se empieza con el teclado: la más cercana al centro. */
export function middleZone(map, view = wholeView(map)) {
  const cx = view.x + view.w / 2, cy = view.y + view.h / 2;
  return [...map.zones].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))[0].n;
}

const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/**
 * Sitio de cada etiqueta alrededor de su marca, sin salirse del marco ni pisarse. Las primeras de la lista eligen antes.
 * @param {Array<{ x: number, y: number, w: number, h: number, up: number, side: number, right?: number, down?: number, must?: boolean }>} tags punto (x, y) en
 *        píxeles, tamaño de la etiqueta y lo que ocupa su marca hacia arriba (`up`), hacia abajo (`down`) y a cada lado (`side`, y `right` si es distinto); `must` = se enseña aunque
 *        pise algo. Sin marca (todo a cero), el nombre va en el centro
 * @param {{ w: number, h: number }} frame
 * @param {Array<{ x: number, y: number, w: number, h: number }>} [soft] lo que es mejor no tapar, si se puede (las zonas corregidas)
 * @returns {Array<{ x: number, y: number }|null>} esquina de arriba a la izquierda, o null si no cabe sin pisar a otra
 */
export function placeTags(tags, frame, soft = [], pad = 4) {
  const marks = tags.map(({ x, y, up, side, right = side, down = 0 }) => ({ x: x - side, y: y - up, w: side + right, h: up + down }));
  const taken = [];
  /** Lo que tapa: los nombres ya puestos (lo peor), todas las marcas y, de los que aún no tienen sitio, el centro de su zona. */
  const sum = (box, others) => others.reduce((total, other) => total + overlap(box, other), 0);
  const covered = (box, own) => sum(box, taken) * 3 + sum(box, marks) + sum(box, tags.slice(own + 1).map(({ x, y }) => ({ x: x - 14, y: y - 14, w: 28, h: 28 })));
  return tags.map(({ x, y, w, h, up, side, right = side, down = 0, must }, i) => {
    const spots = [[x - w / 2, side ? y + down + 6 : y - h / 2], [x - w / 2, y - up - h - 4], [x + right + 4, y - up / 2 - h / 2], [x - side - 4 - w, y - up / 2 - h / 2], [x - w / 2, y - h - 16], [x - w / 2, y + 16],
      [x + right + 4, y + down + 2], [x - side - 4 - w, y + down + 2], [x + right + 4, y - up - h], [x - side - 4 - w, y - up - h], [x - w / 2, y + down + h + 14], [x - w / 2, y - up - h * 2 - 12]];
    let best = null;
    spots.forEach(([left, top], k) => {
      const box = { x: clamp(left, pad, Math.max(pad, frame.w - w - pad)), y: clamp(top, pad, Math.max(pad, frame.h - h - pad)), w, h };
      const hidden = covered(box, i);
      const cost = hidden * 10 + sum(box, soft) * 0.06 + Math.hypot(box.x - left, box.y - top) + k * 3;
      if (!best || cost < best.cost) best = { box, cost, hidden };
    });
    if (!must && best.hidden > w * h * 0.12) return null;
    taken.push(best.box);
    return { x: best.box.x, y: best.box.y };
  });
}
