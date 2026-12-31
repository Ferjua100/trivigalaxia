// Instantáneas del combate (design/online/ARCHITECTURE.md §7): convierte el estado del motor (un grafo de objetos con
// referencias compartidas: entidades que se apuntan entre sí, estados de habilidad, marcas…) en JSON y al revés,
// conservando las identidades. Lo usan las partidas online para recuperarse de una desincronización (el anfitrión envía
// su estado y los dos clientes lo restauran desde el mismo texto) y para la suma de control.
//
// Formato: { r: <valor raíz>, t: [<objetos>] }. Un valor es:
//   número/cadena/booleano/null tal cual · { $n: '-0'|'inf'|'-inf'|'nan' } · { $u: 1 } (undefined)
//   { $r: i } → objeto i de la tabla · { $s: [claves] } → objeto del contenido del juego (o de otra raíz fija)
// Objetos de la tabla: { o: {clave: valor} } · { a: [valores] } · { set: [valores] } · { map: [[k, v], ...] }.
// Las funciones NO se pueden guardar: en modo estricto (tests) se lanza un error con la ruta; si no, se omiten.

const STATIC_CACHE = new WeakMap();

/**
 * Índice objeto → ruta para todo lo alcanzable desde las raíces fijas (contenido, reglas, campo…). Orden determinista.
 * Devuelve { get(obj) → [raíz, ...claves] | undefined } (el recorrido del contenido se guarda en caché).
 */
export function buildStaticIndex(roots) {
  const subs = [];
  for (const [name, root] of Object.entries(roots)) {
    if (!root || typeof root !== 'object') continue;
    let sub = STATIC_CACHE.get(root);
    if (!sub) { sub = walkStatics(root); STATIC_CACHE.set(root, sub); }
    subs.push([name, sub]);
  }
  return {
    get(obj) {
      for (const [name, sub] of subs) { const p = sub.get(obj); if (p) return [name, ...p]; }
      return undefined;
    },
  };
}

function walkStatics(root) {
  const out = new Map();
  const stack = [[root, []]];
  while (stack.length) {
    const [obj, path] = stack.pop();
    if (out.has(obj)) continue;
    out.set(obj, path);
    const keys = Array.isArray(obj) ? obj.map((_, i) => i) : Object.keys(obj);
    for (let i = keys.length - 1; i >= 0; i--) {
      const k = keys[i];
      const v = obj[k];
      if (v && typeof v === 'object' && !(v instanceof Map) && !(v instanceof Set) && !ArrayBuffer.isView(v) && !out.has(v)) stack.push([v, [...path, String(k)]]);
    }
  }
  return out;
}

function resolveStatic(roots, path) {
  let o = roots[path[0]];
  for (let i = 1; i < path.length && o != null; i++) o = o[path[i]];
  if (o == null) throw new Error(`instantánea: referencia fija desconocida ${path.join('.')}`);
  return o;
}

function encNum(v) {
  if (Number.isNaN(v)) return { $n: 'nan' };
  if (v === Infinity) return { $n: 'inf' };
  if (v === -Infinity) return { $n: '-inf' };
  if (v === 0 && Object.is(v, -0)) return { $n: '-0' };
  return v;
}

/**
 * Codifica un grafo. opts: { statics: Map(obj → ruta), strict: bool, skip: (obj, key, value) → bool }.
 * Devuelve un objeto apto para JSON.stringify.
 */
export function encodeGraph(root, { statics = new Map(), strict = false, skip = null } = {}) {
  const ids = new Map();
  const table = [];
  const path = [];
  const enc = (v) => {
    if (v === null) return null;
    switch (typeof v) {
      case 'number': return encNum(v);
      case 'string': case 'boolean': return v;
      case 'undefined': return { $u: 1 };
      case 'function':
        if (strict) throw new Error(`instantánea: función en el estado (${path.join('.')})`);
        return { $u: 1 };
      case 'bigint': case 'symbol':
        throw new Error(`instantánea: tipo no soportado (${path.join('.')})`);
      default: break;
    }
    const st = statics.get(v);
    if (st) return { $s: st };
    if (ids.has(v)) return { $r: ids.get(v) };
    const i = table.length;
    ids.set(v, i);
    table.push(null);
    let entry;
    if (Array.isArray(v)) {
      const a = new Array(v.length);
      for (let k = 0; k < v.length; k++) { path.push(k); a[k] = enc(v[k]); path.pop(); }
      entry = { a };
    } else if (v instanceof Set) {
      const a = []; let k = 0;
      for (const x of v) { path.push(`set${k++}`); a.push(enc(x)); path.pop(); }
      entry = { set: a };
    } else if (v instanceof Map) {
      const a = []; let k = 0;
      for (const [mk, mv] of v) { path.push(`map${k++}`); a.push([enc(mk), enc(mv)]); path.pop(); }
      entry = { map: a };
    } else {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) throw new Error(`instantánea: objeto no plano (${path.join('.')})`);
      const o = {};
      for (const k of Object.keys(v)) {
        const val = v[k];
        if (skip && skip(v, k, val)) continue;
        if (typeof val === 'function' && !strict) continue;   // producción: se omite (los dos clientes restauran igual)
        path.push(k); o[k] = enc(val); path.pop();
      }
      entry = { o };
    }
    table[i] = entry;
    return { $r: i };
  };
  const r = enc(root);
  return { r, t: table };
}

/** Decodifica lo que produjo encodeGraph. roots: las mismas raíces fijas (contenido, reglas…) que al codificar. */
export function decodeGraph(data, roots = {}) {
  const table = data.t || [];
  const objs = table.map((e) => (e.a ? new Array(e.a.length) : e.set ? new Set() : e.map ? new Map() : {}));
  const dec = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if ('$r' in v) return objs[v.$r];
    if ('$n' in v) return v.$n === 'nan' ? NaN : v.$n === 'inf' ? Infinity : v.$n === '-inf' ? -Infinity : -0;
    if ('$u' in v) return undefined;
    if ('$s' in v) return resolveStatic(roots, v.$s);
    throw new Error('instantánea: valor desconocido');
  };
  table.forEach((e, i) => {
    const o = objs[i];
    if (e.a) for (let k = 0; k < e.a.length; k++) o[k] = dec(e.a[k]);
    else if (e.set) for (const x of e.set) o.add(dec(x));
    else if (e.map) for (const [k, v] of e.map) o.set(dec(k), dec(v));
    else for (const k of Object.keys(e.o)) o[k] = dec(e.o[k]);
  });
  return dec(data.r);
}

/** FNV-1a de 32 bits de una cadena → 8 cifras hexadecimales. */
export function fnv32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
