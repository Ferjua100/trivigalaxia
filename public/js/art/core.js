// TriviGalaxia · Arte vectorial — núcleo compartido por todos los módulos de public/js/art/.
// Utilidades para construir SVG con document.createElementNS, colores y formas base.
// Sin dependencias externas. NUNCA se escribe el atributo style ni <style> (CSP estricta):
// las animaciones viven en public/js/art/art.css y se activan con clases `tga-*`.

const NS = 'http://www.w3.org/2000/svg';
let seq = 0;
/** Id único por instancia (para <defs>): nunca colisiona entre piezas de la misma página. */
export const uid = () => `tga${(seq++).toString(36)}`;

/** Redondea a 1 decimal (mantiene el DOM pequeño). */
export const f = (n) => Math.round(n * 10) / 10;

/** Crea un elemento SVG. attrs con valor null/false/undefined se omiten. kids admite nodos, arrays y null. */
export function el(tag, attrs, kids) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (v != null && v !== false) e.setAttribute(k, v); }
  if (kids != null) add(e, kids);
  return e;
}
export function add(parent, kids) {
  if (kids == null || kids === false) return parent;
  if (Array.isArray(kids)) { for (const k of kids) add(parent, k); return parent; }
  parent.appendChild(typeof kids === 'string' ? document.createTextNode(kids) : kids);
  return parent;
}
export const g = (attrs, kids) => el('g', attrs, kids);
// Relleno: color → tal cual · null → 'none' (solo trazo) · undefined/false → se omite (hereda del <g> padre).
const fl = (x) => (x === null ? 'none' : x);
export const P = (d, fill, more) => el('path', { d, fill: fl(fill), ...more });
export const C = (cx, cy, r, fill, more) => el('circle', { cx: f(cx), cy: f(cy), r: f(r), fill: fl(fill), ...more });
export const E = (cx, cy, rx, ry, fill, more) => el('ellipse', { cx: f(cx), cy: f(cy), rx: f(rx), ry: f(ry), fill: fl(fill), ...more });
export const R = (x, y, w, h, rx, fill, more) => el('rect', { x: f(x), y: f(y), width: f(w), height: f(h), rx, fill: fl(fill), ...more });
/** Atajo de trazo redondeado. */
export const stroke = (color, width, more) => ({ stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });

/**
 * Raíz <svg> accesible y escalable.
 * @param {string} viewBox  p. ej. '0 0 100 100'
 * @param {{size?:number|string|null, width?:number|string, height?:number|string, title?:string, cls?:string}} o
 *   size: lado en px (o cadena CSS); null = sin width/height (lo dimensiona el CSS del contenedor).
 */
export function root(viewBox, { size = null, width, height, title, cls = '' } = {}) {
  const [, , vw, vh] = viewBox.split(/\s+/).map(Number);
  const s = el('svg', { viewBox, class: `tg-art ${cls}`.trim(), focusable: 'false' });
  const w = width ?? (size != null ? size : null);
  const h = height ?? (size != null ? (typeof size === 'number' ? f(size * vh / vw) : null) : null);
  if (w != null) s.setAttribute('width', w);
  if (h != null) s.setAttribute('height', h);
  if (title) {
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', title);
    s.appendChild(el('title', null, title));
  } else s.setAttribute('aria-hidden', 'true');
  return s;
}

/** Gestor de <defs> por instancia: degradados y recortes con ids únicos. Devuelven 'url(#id)'. */
export function defs() {
  const d = el('defs');
  const stopsOf = (stops) => stops.map((s, i) => {
    const [off, color, op] = Array.isArray(s) ? s : [stops.length > 1 ? i / (stops.length - 1) : 0, s];
    return el('stop', { offset: f(off), 'stop-color': color, 'stop-opacity': op });
  });
  return {
    el: d,
    /** Degradado lineal en coordenadas relativas a la forma (0..1) o de usuario si user=true. */
    lin(stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1, user = false) {
      const id = uid();
      d.appendChild(el('linearGradient', { id, x1, y1, x2, y2, gradientUnits: user ? 'userSpaceOnUse' : null }, stopsOf(stops)));
      return `url(#${id})`;
    },
    /** Degradado radial (por defecto foco arriba-izquierda: la luz del juego viene de ahí). */
    rad(stops, cx = 0.35, cy = 0.3, r = 0.8, user = false) {
      const id = uid();
      d.appendChild(el('radialGradient', { id, cx, cy, r, gradientUnits: user ? 'userSpaceOnUse' : null }, stopsOf(stops)));
      return `url(#${id})`;
    },
    clip(shape) {
      const id = uid();
      d.appendChild(el('clipPath', { id }, shape));
      return `url(#${id})`;
    },
    /** Guarda un nodo reutilizable y devuelve su id (para <use href>). */
    sym(node) { const id = uid(); node.setAttribute('id', id); d.appendChild(node); return id; },
  };
}
export const use = (id, more) => el('use', { href: `#${id}`, ...more });

// ───────────────────────── Color ─────────────────────────
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export function rgb(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const hex2 = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
export const hex = (r, g2, b) => `#${hex2(r)}${hex2(g2)}${hex2(b)}`;
export function hsl(c) {
  const [r, g2, b] = rgb(c).map((v) => v / 255);
  const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g2 - b) / d) % 6 : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}
export function fromHsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s); l = clamp(l);
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g2, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hex((r + m) * 255, (g2 + m) * 255, (b + m) * 255);
}
/** Mezcla lineal de dos colores (t=0 → a, t=1 → b). */
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
/** Aclara hacia un blanco cálido. */
export const tint = (c, t) => mix(c, '#FFFFFF', t);
/** Oscurece SIN ensuciar: baja luz, sube saturación y enfría un poco el tono (sombra «del mismo color»). */
export function shade(c, t) {
  let [h, s, l] = hsl(c);
  if (s < 0.1) { h = 232; s = 0.12 + 0.3 * t; } else { s = clamp(s * (1 + 0.25 * t)); h += (h > 60 && h < 250 ? 14 : -10) * t; }
  return fromHsl(h, s, l * (1 - t));
}
/** Color de contorno: versión oscura del mismo tono (nunca negro). */
export function ink(c, k = 0.42) {
  let [h, s, l] = hsl(c);
  if (s < 0.1) { h = 232; s = 0.28; } else { s = clamp(s * 1.05, 0.38, 0.85); h += h > 60 && h < 250 ? 10 : -8; }
  return fromHsl(h, s, clamp(l * k, 0.11, 0.34));
}
export const lum = (c) => { const [r, g2, b] = rgb(c); return (0.299 * r + 0.587 * g2 + 0.114 * b) / 255; };
export const withL = (c, l, sMul = 1) => { const [h, s] = hsl(c); return fromHsl(h, clamp(s * sMul), l); };

// ───────────────────────── Azar con semilla ─────────────────────────
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Generador determinista: rng() ∈ [0,1). rng.r(a,b) rango, rng.i(a,b) entero inclusive, rng.pick(arr). */
export function rng(seed) {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  const fn = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  fn.r = (lo, hi) => lo + fn() * (hi - lo);
  fn.i = (lo, hi) => Math.floor(fn.r(lo, hi + 1));
  fn.pick = (arr) => arr[Math.floor(fn() * arr.length)];
  return fn;
}

// ───────────────────────── Formas firma ─────────────────────────
/** Estrella de n puntas (path d). */
export function starD(cx, cy, R0, r0 = R0 * 0.5, n = 5, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + i * 180 / n) * Math.PI / 180, r = i % 2 ? r0 : R0;
    d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`;
  }
  return d + 'Z';
}
/** Destello de 4 puntas con lados cóncavos: el «brillo» de la casa. */
export function sparkD(cx, cy, r, k = 0.22) {
  const q = f(r * k);
  return `M${f(cx)} ${f(cy - r)}Q${f(cx + q)} ${f(cy - q)} ${f(cx + r)} ${f(cy)}Q${f(cx + q)} ${f(cy + q)} ${f(cx)} ${f(cy + r)}Q${f(cx - q)} ${f(cy + q)} ${f(cx - r)} ${f(cy)}Q${f(cx - q)} ${f(cy - q)} ${f(cx)} ${f(cy - r)}Z`;
}
export const spark = (cx, cy, r, fill = '#FFFFFF', more) => P(sparkD(cx, cy, r), fill, more);
/** Punto polar. */
export const polar = (cx, cy, r, deg) => [f(cx + Math.cos(deg * Math.PI / 180) * r), f(cy + Math.sin(deg * Math.PI / 180) * r)];

/**
 * Ojo «de la casa»: óvalo oscuro con dos brillos especulares. Coherente en todas las piezas.
 * mood: 'open' | 'happy' (arco ^) | 'closed' (arco ‿) | 'x' | 'wince' (>) | 'half'
 */
export function eye(cx, cy, r, { color = '#2A2350', mood = 'open', ry = r * 1.12, look = [0, 0], side = 1 } = {}) {
  const sw = f(Math.max(1.2, r * 0.42));
  if (mood === 'happy') return P(`M${f(cx - r)} ${f(cy + r * 0.3)}Q${f(cx)} ${f(cy - r * 1.1)} ${f(cx + r)} ${f(cy + r * 0.3)}`, null, stroke(color, sw));
  if (mood === 'closed') return P(`M${f(cx - r)} ${f(cy - r * 0.1)}Q${f(cx)} ${f(cy + r * 0.9)} ${f(cx + r)} ${f(cy - r * 0.1)}`, null, stroke(color, sw));
  if (mood === 'x') return P(`M${f(cx - r * 0.8)} ${f(cy - r * 0.8)}L${f(cx + r * 0.8)} ${f(cy + r * 0.8)}M${f(cx + r * 0.8)} ${f(cy - r * 0.8)}L${f(cx - r * 0.8)} ${f(cy + r * 0.8)}`, null, stroke(color, sw));
  if (mood === 'wince') return P(`M${f(cx - side * r * 0.8)} ${f(cy - r * 0.8)}L${f(cx + side * r * 0.6)} ${f(cy)}L${f(cx - side * r * 0.8)} ${f(cy + r * 0.8)}`, null, stroke(color, sw));
  const [lx, ly] = look;
  return g(null, [
    E(cx, cy, r, ry, color),
    C(cx - r * 0.3 + lx, cy - ry * 0.36 + ly, r * 0.36, '#FFFFFF'),
    C(cx + r * 0.34 + lx, cy + ry * 0.38 + ly, r * 0.17, '#FFFFFF', { opacity: 0.85 }),
    mood === 'half' ? null : null,
  ]);
}
/** Mofletes sonrosados. */
export const cheeks = (cx, cy, dx, r, color = '#FF8FB1', op = 0.55) => g({ fill: color, opacity: op }, [E(cx - dx, cy, r * 1.25, r), E(cx + dx, cy, r * 1.25, r)]);

/** Resuelve id o definición dentro de una lista de catálogo. */
export const resolve = (list, idOrDef) => (typeof idOrDef === 'string' ? list.find((x) => x.id === idOrDef) ?? null : idOrDef ?? null);
