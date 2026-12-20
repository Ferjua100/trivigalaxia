// TriviGalaxia — generador de CÓDIGOS QR en JavaScript puro (sin bibliotecas), para el enlace de unión del modo clase.
//
//   import { qrMatrix, qrSvg } from '/js/views/clase/qr.js';
//   const m = qrMatrix('https://ejemplo.es/#/unirse/AB2CD');   // { size, version, ecc, mask, get(x, y) → boolean }
//   caja.append(qrSvg(texto, { title: 'Código QR para unirse' }));   // <svg> con zona de silencio, módulos oscuros
//
// Norma ISO/IEC 18004: modo byte (UTF-8), corrección de errores M (o L si no cabe), versiones 1-10 (hasta 213 bytes
// con M), máscara elegida por penalización. Verificado con un decodificador independiente (ver informe del equipo
// «clase»): lectura del formato con BCH, síndromes Reed-Solomon a cero y texto recuperado idéntico.

import { s } from '/js/core/dom.js';

/* ---------- tablas (versiones 1-10) ---------- */
// por nivel: [códigos de corrección por bloque, [[nº bloques, datos por bloque], ...]]
const BLOCKS = {
  M: [null,
    [10, [[1, 16]]], [16, [[1, 28]]], [26, [[1, 44]]], [18, [[2, 32]]], [24, [[2, 43]]],
    [16, [[4, 27]]], [18, [[4, 31]]], [22, [[2, 38], [2, 39]]], [22, [[3, 36], [2, 37]]], [26, [[4, 43], [1, 44]]]],
  L: [null,
    [7, [[1, 19]]], [10, [[1, 34]]], [15, [[1, 55]]], [20, [[1, 80]]], [26, [[1, 108]]],
    [18, [[2, 68]]], [20, [[2, 78]]], [24, [[2, 97]]], [30, [[2, 116]]], [18, [[2, 68], [2, 69]]]],
};
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const ECC_BITS = { L: 1, M: 0 };   // bits del nivel en la información de formato

/* ---------- Reed-Solomon sobre GF(256), polinomio 0x11D ---------- */
const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
(() => { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11D; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsGenerator(degree) {
  let g = [1];
  for (let i = 0; i < degree; i++) {               // g(x) · (x − α^i)
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= mul(g[j], EXP[i]); }
    g = next;
  }
  return g;                                        // coeficientes de mayor a menor grado (g[0] = 1)
}
function rsRemainder(data, degree) {
  const gen = rsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift(); rem.push(0);
    if (f) for (let j = 0; j < degree; j++) rem[j] ^= mul(gen[j + 1], f);
  }
  return rem;
}

/* ---------- datos ---------- */
const utf8 = (text) => [...new TextEncoder().encode(String(text))];
const dataCapacity = (ver, ecc) => BLOCKS[ecc][ver][1].reduce((n, [c, d]) => n + c * d, 0);

function pickVersion(bytes, prefer = 'M') {
  for (const ecc of prefer === 'L' ? ['L'] : ['M', 'L']) {
    for (let ver = 1; ver <= 10; ver++) {
      const bits = 4 + (ver < 10 ? 8 : 16) + bytes.length * 8;
      if (bits <= dataCapacity(ver, ecc) * 8) return { ver, ecc };
    }
  }
  throw new Error('Texto demasiado largo para el código QR.');
}

function codewords(bytes, ver, ecc) {
  const cap = dataCapacity(ver, ecc);
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(0b0100, 4);                                  // modo byte
  put(bytes.length, ver < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  put(0, Math.min(4, cap * 8 - bits.length));      // terminador
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xEC; data.length < cap; pad ^= 0xEC ^ 0x11) data.push(pad);
  // bloques + corrección, intercalados
  const [ecLen, groups] = BLOCKS[ecc][ver];
  const blocks = [];
  let k = 0;
  for (const [count, len] of groups) for (let i = 0; i < count; i++) { const d = data.slice(k, k + len); k += len; blocks.push({ d, e: rsRemainder(d, ecLen) }); }
  const out = [];
  const maxD = Math.max(...blocks.map((b) => b.d.length));
  for (let i = 0; i < maxD; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.e[i]);
  return out;
}

/* ---------- matriz ---------- */
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function build(ver, ecc, words, mask) {
  const size = ver * 4 + 17;
  const dark = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, v) => { dark[y][x] = !!v; fixed[y][x] = true; };

  // patrones de localización (con separador)
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      set(x, y, d !== 2 && d !== 4);
    }
  }
  // líneas de sincronización
  for (let i = 0; i < size; i++) { if (!fixed[6][i]) set(i, 6, i % 2 === 0); if (!fixed[i][6]) set(6, i, i % 2 === 0); }
  // patrones de alineación
  const al = ALIGN[ver], last = al.length - 1;
  al.forEach((ay, i) => al.forEach((ax, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  // información de formato (reserva; se escribe al final) y de versión
  const fmt = formatBits(ecc, mask);
  const bit = (v, i) => ((v >>> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(fmt, i));
  set(8, 7, bit(fmt, 6)); set(8, 8, bit(fmt, 7)); set(7, 8, bit(fmt, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(fmt, i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(fmt, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(fmt, i));
  set(8, size - 8, true);                          // módulo oscuro fijo
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const vbits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, bit(vbits, i)); set(b, a, bit(vbits, i)); }
  }
  // datos en zigzag, con la máscara
  let n = 0;
  const total = words.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const up = ((right + 1) & 2) === 0;
        const y = up ? size - 1 - vert : vert;
        if (fixed[y][x]) continue;
        let v = false;
        if (n < total) { v = ((words[n >>> 3] >>> (7 - (n & 7))) & 1) === 1; n++; }
        dark[y][x] = v !== MASKS[mask](x, y);
      }
    }
  }
  return { size, dark };
}

function formatBits(ecc, mask) {
  const data = (ECC_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** Penalización de la norma (reglas 1-4): menos es más legible. */
function penalty({ size, dark }) {
  let p = 0;
  const lines = (get) => {
    for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b <= size; b++) {
        if (b < size && get(a, b) === get(a, b - 1)) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      // patrón 1:1:3:1:1 con 4 claros a un lado
      for (let b = 0; b + 10 < size; b++) {
        const seq = [1, 0, 1, 1, 1, 0, 1].every((v, k) => get(a, b + k) === !!v);
        if (!seq) continue;
        const before = [7, 8, 9, 10].every((k) => !get(a, b + k));
        const after = b >= 4 && [1, 2, 3, 4].every((k) => !get(a, b - k));
        if (before || after) p += 40;
      }
    }
  };
  lines((a, b) => dark[a][b]);
  lines((a, b) => dark[b][a]);
  for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
    const c = dark[y][x];
    if (c === dark[y][x + 1] && c === dark[y + 1][x] && c === dark[y + 1][x + 1]) p += 3;
  }
  let black = 0;
  for (const row of dark) for (const c of row) if (c) black++;
  p += Math.floor(Math.abs(black * 20 - size * size * 10) / (size * size)) * 10;
  return p;
}

/** Matriz del código QR de `text`. o: { ecc: 'M' | 'L', mask: 0-7 (fija) } */
export function qrMatrix(text, o = {}) {
  const bytes = utf8(text);
  const { ver, ecc } = pickVersion(bytes, o.ecc);
  const words = codewords(bytes, ver, ecc);
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    if (o.mask != null && mask !== o.mask) continue;
    const m = build(ver, ecc, words, mask);
    const score = penalty(m);
    if (!best || score < best.score) best = { ...m, score, mask };
  }
  return { size: best.size, version: ver, ecc, mask: best.mask, get: (x, y) => best.dark[y]?.[x] === true, rows: best.dark };
}

/**
 * Código QR como <svg> (módulos oscuros sobre blanco, con 4 módulos de margen, que es lo que piden los lectores).
 * o: { title, class, quiet = 4, dark = '#0B1030', light = '#FFFFFF' }
 */
export function qrSvg(text, o = {}) {
  const m = qrMatrix(text, o);
  const q = o.quiet ?? 4;
  const side = m.size + q * 2;
  let d = '';
  for (let y = 0; y < m.size; y++) {
    for (let x = 0; x < m.size; x++) {
      if (!m.get(x, y)) continue;
      let w = 1;                                   // tramos horizontales: menos nodos en el trazado
      while (x + w < m.size && m.get(x + w, y)) w++;
      d += `M${x + q} ${y + q}h${w}v1h-${w}z`;
      x += w - 1;
    }
  }
  const attrs = { viewBox: `0 0 ${side} ${side}`, 'shape-rendering': 'crispEdges', class: ['clase-qr__svg', o.class], dataset: { version: String(m.version), ecc: m.ecc, mask: String(m.mask) } };
  if (o.title) { attrs.role = 'img'; attrs['aria-label'] = o.title; } else attrs['aria-hidden'] = 'true';
  return s('svg', attrs,
    o.title ? s('title', o.title) : null,
    s('rect', { width: side, height: side, fill: o.light ?? '#FFFFFF' }),
    s('path', { d, fill: o.dark ?? '#0B1030' }));
}
