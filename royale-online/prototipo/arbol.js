// El árbol de datos, compartido por el navegador y el servidor. Nunca se cambia un nodo: se copia el camino, así comparar «antes» y «después» es gratis.
export const partes = (p) => String(p ?? '').split('/').filter(Boolean);
export const esNodo = (v) => v !== null && typeof v === 'object';
export const en = (v, ps, i = 0) => { for (; i < ps.length; i++) { if (!esNodo(v)) return null; v = Object.hasOwn(v, ps[i]) ? v[ps[i]] : null; } return v ?? null; };
/** Limpia lo que llega: sin nulos ni nodos vacíos, sin claves raras; { '.sv': 'timestamp' } → hora. */
export function normal(v, hora, hondo = 0) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') { if (!Number.isFinite(v)) throw new Error('número no válido'); return v; }
  if (typeof v !== 'object') { if (typeof v !== 'string' && typeof v !== 'boolean') throw new Error('valor no válido'); return v; }
  if (hondo > 32) throw new Error('demasiado hondo');
  if (v['.sv'] === 'timestamp') return hora;
  const o = Object.create(null); let n = 0;
  for (const k of Object.keys(v)) {
    if (!k || k.length > 768 || /[.$#[\]/\x00-\x1f\x7f]/.test(k)) throw new Error(`clave no válida: ${k}`);
    const x = normal(v[k], hora, hondo + 1); if (x !== null) { o[k] = x; n++; }
  }
  return n ? o : null;
}
export function pon(raiz, ps, v, i = 0) {
  if (i === ps.length) return v;
  const o = Object.assign(Object.create(null), esNodo(raiz) ? raiz : null), x = pon(o[ps[i]] ?? null, ps, v, i + 1);
  if (x === null) delete o[ps[i]]; else o[ps[i]] = x;
  for (const _ in o) return o;
  return null;
}
export function igual(a, b) {
  if (a === b) return true;
  if (!esNodo(a) || !esNodo(b)) return false;
  let n = 0;
  for (const k in a) { n++; if (!igual(a[k], b[k])) return false; }
  for (const _ in b) n--;
  return n === 0;
}
const ENT = /^(0|-?[1-9]\d{0,9})$/;
export const ordenClave = (a, b) => { const x = ENT.test(a), y = ENT.test(b); return x && y ? a - b : x ? -1 : y ? 1 : a < b ? -1 : a > b ? 1 : 0; };
export const claves = (v) => (esNodo(v) ? Object.keys(v).sort(ordenClave) : []);
/** Como val() de Firebase: las claves 0, 1, 2… vuelven a ser una lista. */
export function fuera(v) {
  if (!esNodo(v)) return v ?? null;
  const ks = claves(v); let max = -1;
  for (const k of ks) if (/^(0|[1-9]\d*)$/.test(k)) max = Math.max(max, +k); else { max = Infinity; break; }
  const r = max < 2 * ks.length ? [] : {};
  for (const k of ks) r[k] = fuera(v[k]);
  return r;
}
const rango = (v) => (v === null || v === undefined ? 0 : v === false ? 1 : v === true ? 2 : typeof v === 'number' ? 3 : typeof v === 'string' ? 4 : 5);
export const ordenValor = (a, b) => rango(a) - rango(b) || (rango(a) > 2 && rango(a) < 5 && a !== b ? (a < b ? -1 : 1) : 0);
/** q: { o: 'k' | 'v' | 'c:hijo', s: desde, e: hasta, f: primeros, l: últimos } → [claves], en orden. */
export function consulta(v, q) {
  const de = q.o === 'k' ? (k) => k : q.o === 'v' ? (k) => v[k] : q.o ? (k) => en(v[k], partes(q.o.slice(2))) : (k) => k, cmp = !q.o || q.o === 'k' ? ordenClave : ordenValor;
  let ks = claves(v).sort((a, b) => cmp(de(a), de(b)) || ordenClave(a, b));
  if ('s' in q) ks = ks.filter((k) => cmp(de(k), q.s) >= 0);
  if ('e' in q) ks = ks.filter((k) => cmp(de(k), q.e) <= 0);
  if (q.f) ks = ks.slice(0, q.f);
  if (q.l) ks = ks.slice(-q.l);
  return ks;
}
