// AJUSTES DE MATEMÁTICAS POR CLASE (design/math_class/SPEC.md §2–§5). Puro, sin DOM ni red.
// Un documento con el mismo formato sirve para la CLASE (Firebase classMath/$code, caché save.math.classMath) y para
// «Este ordenador (sin clase)» (save.math.settings.deviceMath). Sin `p` en una operación = «Como el nivel de dificultad»
// (exactamente el juego de hoy); con `p` = «Personalizar» (cifras, llevadas, tablas…).
//
// Las tablas de rangos (P_FIELDS, OP_FIELDS, G_FIELDS) son las MISMAS que usan las reglas del servidor
// (tools/rules/mathClass.mjs las genera desde aquí), así cliente y servidor no se separan.
import { digitCount, minWithDigits } from './digits.js';

export const CLASS_MATH_VERSION = 1;
/** Tamaño máximo (JSON) de un documento que se acepta. */
export const CLASS_MATH_MAX_BYTES = 8192;
/** Claves de operación (= prefijos de las claves de hechos), en el orden de la pantalla y de los avisos. */
export const OP_KEYS = ['mul', 'add', 'sub', 'div', 'men', 'cmb', 'fra', 'dec', 'wp'];
export const KEY_TYPE = { mul: 'multiplication', add: 'addition', sub: 'subtraction', div: 'division', men: 'mental', cmb: 'combined', fra: 'fractions', dec: 'decimals', wp: 'word_problem' };
export const TYPE_KEY = Object.fromEntries(Object.entries(KEY_TYPE).map(([k, t]) => [t, k]));
export const OP_NAMES = { mul: 'Multiplicaciones', add: 'Sumas', sub: 'Restas', div: 'Divisiones', men: 'Cálculo mental', cmb: 'Operaciones combinadas', fra: 'Fracciones', dec: 'Decimales', wp: 'Problemas' };
/** Contextos y su bit en `in` (§2.3). «Batalla» = desplegar | poderes | jefes. */
export const CONTEXT_BITS = { deploy: 1, ability: 2, boss: 4, chest: 8, challenge: 16, training: 32, mission: 64, daily: 128 };
export const CONTEXTS = Object.keys(CONTEXT_BITS);
export const BATTLE_CONTEXTS = ['deploy', 'ability', 'boss'];
export const BATTLE_MASK = 7;
export const ALL_CONTEXTS_MASK = 255;
/** Peso: Poco (× 0,5) · Normal (× 1) · Mucho (× 2). */
export const WEIGHT_MULT = { 1: 0.5, 2: 1, 3: 2 };
export const LEVELS = ['free', 'easy', 'normal', 'hard'];
export const ADAPT = ['free', 'on', 'off'];
export const ANSWER = ['free', 'auto', 'choices', 'keypad'];
export const TIME_PCT = [100, 150, 200];
// Listas con nombre (bit i = elemento i).
export const MENTAL_LIST = ['double', 'half', 'times10', 'times100', 'plus9', 'minus9'];
export const CMB_FORMS = ['mulAdd', 'mulSub', 'parenMul'];
export const WP_TEMPLATES = ['boxes', 'dragons', 'rows', 'share', 'groups', 'potions', 'goblins'];
export const DENOMINATORS = [2, 3, 4, 5, 6, 8, 10];
const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
const ONE_DIGIT = range(2, 9);

// ---------------------------------------------------------------------------------------------------- máscaras
/** Máscara de números: bit n = número n (tablas 1–12 → 2..8190). */
export const numMask = (list) => (list || []).reduce((m, n) => (Number.isInteger(n) && n >= 0 && n <= 30 ? m | (1 << n) : m), 0);
export const maskNums = (mask, allowed = range(1, 12)) => allowed.filter((n) => (Number(mask) >> n) & 1);
/** Máscara de una lista con nombre (bit i = names[i]). */
export const listMask = (list, names) => (list || []).reduce((m, x) => { const i = names.indexOf(x); return i >= 0 ? m | (1 << i) : m; }, 0);
export const maskList = (mask, names) => names.filter((_, i) => (Number(mask) >> i) & 1);
export const contextsMask = (list) => listMask(list, CONTEXTS);
export const maskContexts = (mask) => maskList(mask, CONTEXTS);

// ---------------------------------------------------------------------------------------------------- campos
// kind: int (min..max, opcional zero = admite 0) · bool · enum (values) · mask (bits permitidos; nunca 0) · str (values)
const TABLE_BITS = range(1, 12);
const DIVISOR_BITS = range(2, 12);
export const G_FIELDS = {
  diff: { kind: 'str', values: LEVELS, def: 'free' },
  adapt: { kind: 'str', values: ADAPT, def: 'free' },
  ans: { kind: 'str', values: ANSWER, def: 'free' },
  tm: { kind: 'enum', values: TIME_PCT, def: 100 },
};
export const OP_FIELDS = {
  on: { kind: 'bool' },
  w: { kind: 'int', min: 1, max: 3, def: 2 },
  lv: { kind: 'str', values: LEVELS, def: 'free' },
  time: { kind: 'int', min: 5, max: 90, zero: true, def: 0 },
  in: { kind: 'int', min: 0, max: 255 },
  fb: { kind: 'bool', def: false },
};
/** Personalización `p` de cada operación (§3.3), con el valor que pone «Personalizar» si no hay preset. */
export const P_FIELDS = {
  mul: { t: { kind: 'mask', bits: TABLE_BITS, def: numMask(range(1, 10)) }, f: { kind: 'int', min: 1, max: 12, def: 10 }, a: { kind: 'int', min: 1, max: 3, def: 1 }, b: { kind: 'int', min: 1, max: 2, def: 1 }, c: { kind: 'int', min: 0, max: 2, def: 0 } },
  add: { a: { kind: 'int', min: 1, max: 4, def: 2 }, b: { kind: 'int', min: 1, max: 4, def: 2 }, c: { kind: 'int', min: 0, max: 2, def: 0 }, max: { kind: 'int', min: 2, max: 19998, zero: true, def: 100 } },
  sub: { a: { kind: 'int', min: 1, max: 4, def: 2 }, b: { kind: 'int', min: 1, max: 4, def: 2 }, c: { kind: 'int', min: 0, max: 2, def: 0 } },
  div: { k: { kind: 'enum', values: [0, 2, 3], def: 0 }, t: { kind: 'mask', bits: DIVISOR_BITS, def: numMask(range(2, 10)) }, q: { kind: 'int', min: 1, max: 12, def: 10 } },
  men: { k: { kind: 'mask', bits: range(0, MENTAL_LIST.length - 1), def: listMask(['double', 'half', 'times10', 'plus9'], MENTAL_LIST) }, max: { kind: 'int', min: 20, max: 1000, def: 100 } },
  cmb: { f: { kind: 'mask', bits: range(0, CMB_FORMS.length - 1), def: listMask(['mulAdd', 'mulSub'], CMB_FORMS) }, t: { kind: 'mask', bits: TABLE_BITS, def: numMask([2, 3, 4, 5]) }, m: { kind: 'int', min: 2, max: 10, def: 6 }, s: { kind: 'int', min: 1, max: 99, def: 9 } },
  fra: { d: { kind: 'mask', bits: DENOMINATORS, def: numMask([2, 3, 4, 5, 10]) }, u: { kind: 'bool', def: true }, g: { kind: 'int', min: 2, max: 20, def: 10 } },
  dec: { n: { kind: 'int', min: 1, max: 2, def: 1 }, max: { kind: 'int', min: 1, max: 100, def: 10 }, s: { kind: 'bool', def: true } },
  wp: { k: { kind: 'mask', bits: range(0, WP_TEMPLATES.length - 1), def: listMask(['boxes', 'dragons', 'rows', 'potions', 'goblins'], WP_TEMPLATES) }, t: { kind: 'mask', bits: TABLE_BITS, def: numMask(range(2, 6)) }, m: { kind: 'int', min: 2, max: 10, def: 10 }, s: { kind: 'int', min: 10, max: 999, def: 50 } },
};
/** Máscara con todos los bits permitidos de un campo `mask`. */
export const fullMask = (f) => (f.bits || []).reduce((m, b) => m | (1 << b), 0);

/** Valor de un campo dentro de su rango (o null si no se puede aprovechar). */
function fieldValue(f, v) {
  switch (f.kind) {
    case 'bool': return typeof v === 'boolean' ? v : null;
    case 'str': return typeof v === 'string' && f.values.includes(v) ? v : null;
    case 'enum': return f.values.includes(Number(v)) && typeof v === 'number' ? v : null;
    case 'int': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      const n = Math.trunc(v);
      if (f.zero && n === 0) return 0;
      if (f.zero && n > 0 && n < f.min) return f.min;
      return Math.max(f.min, Math.min(f.max, n));
    }
    case 'mask': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return null;
      const m = Math.trunc(v) & fullMask(f);
      return m > 0 ? m : null;
    }
    default: return null;
  }
}

// ---------------------------------------------------------------------------------------------------- por defecto
/** Primera operación del contenido de cada tipo (una clave se aplica a la PRIMERA de ese tipo). */
export function contentOpsByKey(content) {
  const out = {};
  for (const op of content?.math?.operations || content?.operations || []) {
    const k = TYPE_KEY[op?.type];
    if (k && !out[k]) out[k] = op;
  }
  return out;
}
function defaultOpEntry(op) {
  return { on: op.enabled !== false, w: 2, lv: 'free', time: 0, in: op.contexts?.length ? contextsMask(op.contexts) : ALL_CONTEXTS_MASK, fb: false };
}
/** Por defecto de cada operación sin contenido a mano (servidor, pruebas): los de content/math_operations.json (§3.2). */
export const BUILTIN_DEFAULTS = { mul: [true, 255], add: [false, 255], sub: [false, 255], div: [false, 247], men: [false, 241], cmb: [false, 240], fra: [false, 240], dec: [false, 240], wp: [false, 240] };
/** Documento por defecto = el juego de hoy (solo las operaciones que hay en el contenido; sin contenido, las nueve). */
export function defaultClassMath(content) {
  const byKey = contentOpsByKey(content);
  const ops = {};
  const none = !Object.keys(byKey).length;
  for (const k of OP_KEYS) {
    if (byKey[k]) ops[k] = defaultOpEntry(byKey[k]);
    else if (none) ops[k] = { on: BUILTIN_DEFAULTS[k][0], w: 2, lv: 'free', time: 0, in: BUILTIN_DEFAULTS[k][1], fb: false };
  }
  return { v: CLASS_MATH_VERSION, g: { diff: 'free', adapt: 'free', ans: 'free', tm: 100 }, ops };
}

// ---------------------------------------------------------------------------------------------------- normalizar
/**
 * Corrige un documento (de la clase, del ordenador o de la pantalla): rellena con los valores por defecto, recorta cada número
 * a su rango, cambia máscaras vacías por las de por defecto y arregla las combinaciones imposibles.
 * → { ok, doc, warnings: [{ key, text }] }. ok = false (doc = null) si no es un objeto o pasa de CLASS_MATH_MAX_BYTES.
 */
export function normalizeClassMath(raw, content) {
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, doc: null, warnings };
  let size = 0;
  try { size = JSON.stringify(raw).length; } catch { return { ok: false, doc: null, warnings }; }
  if (size > CLASS_MATH_MAX_BYTES) return { ok: false, doc: null, warnings };
  const def = defaultClassMath(content);
  const doc = { v: CLASS_MATH_VERSION, g: {}, ops: {} };
  if (Number.isInteger(raw.rev) && raw.rev > 0) doc.rev = raw.rev;
  if (Number.isFinite(raw.at) && raw.at > 0) doc.at = raw.at;
  if (typeof raw.by === 'string' && raw.by.length <= 128) doc.by = raw.by;
  const g = raw.g && typeof raw.g === 'object' ? raw.g : {};
  for (const [k, f] of Object.entries(G_FIELDS)) doc.g[k] = fieldValue(f, g[k]) ?? f.def;
  const ops = raw.ops && typeof raw.ops === 'object' ? raw.ops : {};
  for (const k of OP_KEYS) {
    if (!def.ops[k]) continue;   // el contenido no tiene esa operación
    const src = ops[k] && typeof ops[k] === 'object' ? ops[k] : {};
    const e = {};
    for (const [f, spec] of Object.entries(OP_FIELDS)) e[f] = fieldValue(spec, src[f]) ?? def.ops[k][f];
    if (src.p && typeof src.p === 'object') e.p = normalizeCustom(k, src.p, warnings);
    doc.ops[k] = e;
  }
  if (!OP_KEYS.some((k) => doc.ops[k]?.on)) warnings.push({ key: null, text: 'Activa al menos una operación.' });
  return { ok: true, doc, warnings };
}

/** Personalización de una operación dentro de rango y sin combinaciones imposibles (añade avisos en español). */
export function normalizeCustom(key, src = {}, warnings = []) {
  const fields = P_FIELDS[key] || {};
  const p = {};
  const warn = (text) => warnings.push({ key, text });
  for (const [f, spec] of Object.entries(fields)) {
    const v = fieldValue(spec, src[f]);
    if (v == null && spec.kind === 'mask' && src[f] != null) warn(key === 'mul' || key === 'cmb' || key === 'wp' ? 'Elige al menos una tabla.' : 'Elige al menos una opción.');
    p[f] = v ?? spec.def;
  }
  if (key === 'mul') {
    const big = (p.a >= 2 && p.b === 1) || (p.a === 1 && p.b === 2);
    if (big && !maskNums(p.t).some((t) => t >= 2 && t <= 9)) warn('Para números de varias cifras se usan las tablas del 2 al 9.');
    else if (p.a >= 2 && p.b === 1 && p.c === 1 && !maskNums(p.t).some((t) => t >= 2 && t <= 4)) warn('«Sin llevar» solo tiene sentido con las tablas del 2, 3 y 4: se usan esas.');
  } else if (key === 'add') {
    const minSum = minWithDigits(p.a) + minWithDigits(p.b);
    if (p.max && p.max < minSum) { warn(`Con esas cifras el resultado es siempre mayor que ${p.max}: quito el límite.`); p.max = 0; }
    const units = (p.a === 1 ? 1 : 0) + (p.b === 1 ? 1 : 0);
    if (p.max && p.c === 2 && p.max < minSum - units + 10) { warn('Con ese resultado máximo no caben llevadas: pongo «Da igual».'); p.c = 0; }
  } else if (key === 'sub') {
    if (p.b > p.a) { warn('El número que restas no puede tener más cifras que el de arriba.'); p.b = p.a; }
    if (p.a === 1 && p.c === 2) { warn('Con números de una cifra no hay llevadas.'); p.c = 0; }
  } else if (key === 'div') {
    if (p.k !== 0 && !maskNums(p.t, DIVISOR_BITS).some((t) => t <= 9)) warn('Para dividendos de varias cifras se usan los divisores del 2 al 9.');
  }
  return p;
}

// ---------------------------------------------------------------------------------------------------- motor
/** ¿Pregunta «larga»? (no sale con el reloj de la batalla salvo «Sí, también en la batalla»). */
export function isLong(key, p = null) {
  if (key === 'cmb' || key === 'fra' || key === 'dec' || key === 'wp') return true;
  if (!p) return false;
  if (key === 'add' || key === 'sub') return (p.a || 1) >= 3 || (p.b || 1) >= 3;
  if (key === 'mul') return (p.a || 1) >= 2 || p.b === 2;
  if (key === 'div') return p.k === 3;
  return false;
}

/** Parámetros del generador a partir de la personalización `p` (se fusionan sobre params + dificultad). */
export function paramsFromCustom(key, p) {
  if (!p) return null;
  switch (key) {
    case 'mul': return { custom: true, tables: maskNums(p.t), minFactor: 1, maxFactor: p.f, digitsA: p.a, digitsB: p.b, carry: p.c };
    case 'add': return { custom: true, digitsA: p.a, digitsB: p.b, carry: p.c, maxResult: p.max };
    case 'sub': return { custom: true, digitsA: p.a, digitsB: Math.min(p.b, p.a), carry: p.c };
    case 'div': return p.k ? { custom: true, divKind: p.k, tables: maskNums(p.t, DIVISOR_BITS) } : { custom: true, divKind: 0, tables: maskNums(p.t, DIVISOR_BITS), minQuotient: 1, maxQuotient: p.q };
    case 'men': return { custom: true, kinds: maskList(p.k, MENTAL_LIST), max: p.max };
    case 'cmb': return { custom: true, forms: maskList(p.f, CMB_FORMS), tables: maskNums(p.t), maxFactor: p.m, maxAddend: p.s };
    case 'fra': return { custom: true, denominators: maskNums(p.d, DENOMINATORS), unitOnly: p.u, maxGroups: p.g };
    case 'dec': return { custom: true, places: p.n, max: p.max, subtraction: p.s };
    case 'wp': return { custom: true, templates: maskList(p.k, WP_TEMPLATES), tables: maskNums(p.t), maxFactor: p.m, maxAdd: p.s };
    default: return null;
  }
}

/** Lo que rellena «Personalizar» la primera vez: lo más parecido al preset actual (op del contenido + dificultad). */
export function customFromPreset(key, op, difficulty = 'normal') {
  const cfg = { ...(op?.params || {}), ...(op?.difficulty?.[difficulty] || {}) };
  const F = P_FIELDS[key]; if (!F) return null;
  const v = (f, x) => fieldValue(F[f], x) ?? F[f].def;
  switch (key) {
    case 'mul': return { t: v('t', numMask(cfg.tables)), f: v('f', cfg.maxFactor ?? 10), a: 1, b: 1, c: 0 };
    case 'add': { const max = Number(cfg.max) || 100; return max <= 20 ? { a: 1, b: 1, c: 0, max: 0 } : { a: 2, b: 2, c: 0, max: v('max', max) }; }
    case 'sub': { const max = Number(cfg.max) || 100; return max <= 20 ? { a: 1, b: 1, c: 0 } : { a: 2, b: 2, c: 0 }; }
    case 'div': return { k: 0, t: v('t', numMask(cfg.tables)), q: v('q', cfg.maxQuotient ?? 10) };
    case 'men': return { k: v('k', listMask(cfg.kinds, MENTAL_LIST)), max: v('max', cfg.max ?? 100) };
    case 'cmb': return { f: v('f', listMask(cfg.forms, CMB_FORMS)), t: v('t', numMask(cfg.tables)), m: v('m', cfg.maxFactor ?? 6), s: v('s', cfg.maxAddend ?? 9) };
    case 'fra': return { d: v('d', numMask(cfg.denominators)), u: cfg.unitOnly !== false, g: v('g', cfg.maxGroups ?? 10) };
    case 'dec': return { n: 1, max: v('max', cfg.max ?? 10), s: cfg.subtraction !== false };
    case 'wp': return { k: v('k', listMask(cfg.templates, WP_TEMPLATES)), t: v('t', numMask(cfg.tables)), m: v('m', cfg.maxFactor ?? 10), s: v('s', cfg.maxAdd ?? 50) };
    default: return null;
  }
}

/**
 * Operación EFECTIVA del contenido `op` con la entrada `e` (ops[key]) del documento (§4.1). `source` = 'class' | 'device'.
 * Los bits de batalla de una operación larga sin «también en la batalla» se ignoran (no se borran).
 */
export function effectiveOp(op, key, e, source) {
  const long = isLong(key, e.p || null);
  let mask = Number(e.in) || 0;
  if (long && !e.fb) mask &= ~BATTLE_MASK;
  const contexts = maskContexts(mask);
  return {
    ...op,
    enabled: !!e.on,
    lockedDifficulty: e.lv && e.lv !== 'free' ? e.lv : null,
    weight: (op.weight ?? 1) * (WEIGHT_MULT[e.w] ?? 1),
    // Sin ningún contexto la operación no sale en ninguno (una lista vacía significaría «en todos»).
    contexts: contexts.length ? contexts : ['__ninguno__'],
    custom: paramsFromCustom(key, e.p || null),
    customRaw: e.p ? { ...e.p } : null,
    timeOverride: Number(e.time) > 0 ? Number(e.time) : null,
    long, forceBattle: !!e.fb, classKey: key, source, overridden: true,
  };
}

/** Operaciones activas de un documento, en orden (claves). */
export const enabledKeys = (doc) => OP_KEYS.filter((k) => doc?.ops?.[k]?.on);
/** «Sumas, Restas y Divisiones». */
export function joinNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
}
/**
 * Aviso del niño la primera vez (§5.5): → { text, seen } (text = null: no hay que avisar, pero `seen` se guarda igual).
 * `seen` = claves activas separadas por comas ("add,div,mul,sub" ordenadas).
 */
export function noticeFor(doc, prevSeen = null) {
  const keys = enabledKeys(doc);
  const seen = [...keys].sort().join(',');
  if (!keys.length || seen === prevSeen) return { text: null, seen };
  if (prevSeen == null && seen === 'mul') return { text: null, seen };
  const names = keys.map((k) => OP_NAMES[k]);
  const text = keys.length === 1 ? `👩‍🏫 Tu profe ha elegido: ${names[0]}.` : `👩‍🏫 Tu profe ha activado: ${joinNames(names)}.`;
  return { text, seen };
}

const sortKeys = (o) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  const out = {}; for (const k of Object.keys(o).sort()) out[k] = sortKeys(o[k]);
  return out;
};
/** ¿Dos documentos son iguales (sin mirar rev/at/by)? */
export function sameDoc(a, b) {
  const strip = (d) => { if (!d) return null; const { rev, at, by, ...rest } = d; return JSON.stringify(sortKeys(rest)); };
  return strip(a) === strip(b);
}

/** Número de cifras de un número (para resúmenes y pruebas). */
export { digitCount };
/** Divisores de 1 cifra de una lista (para avisos y pruebas). */
export const oneDigit = (list) => (list || []).filter((n) => ONE_DIGIT.includes(n));
