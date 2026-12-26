// La pieza de cálculo (docs/DEBERES.md §4.3 y §22.3): las cuentas de unos deberes, su truco, sus pasos y su concepto.
// Todo es puro menos available, trackOf, levelOf y note, que miran en Clásicos. El azar entra como semilla: misma semilla, misma lista.
// Una cuenta («operación») es el objeto entero de shared/clasicos/calculo.js y lleva el RESULTADO: solo servidor.
import { bank, firstStep, KINDS, MIX, STEPS } from '../../../shared/clasicos/calculo.js';
import { gameDay } from '../../lib/dates.js';

const NS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const { floor, abs } = Math;
const lcg = (seed) => { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

/** ¿Se lleva en ALGUNA cifra? 430 − 170 lleva en las decenas aunque las unidades no lleven. */
export function carries({ kind, a, b }) {
  if (kind !== 'suma' && kind !== 'resta') return false;
  for (let c = 0; a > 0 || b > 0; a = floor(a / 10), b = floor(b / 10)) {
    const x = a % 10, y = (b % 10) + c;
    if (kind === 'suma' ? x + y > 9 : x < y) return true;
    c = 0;
  }
  return false;
}

/** Todas las de un tipo, un curso y un peldaño, sin repetir texto. */
function pool({ kind, level, step, tables = null, carry = false }) {
  const all = new Map();
  for (const n of NS) for (const o of bank({ n, level, kind, tables })[step - 1]) if (!carry || carries(o)) all.set(o.text, o);
  return [...all.values()];
}
/** Dónde buscar si en un peldaño no hay bastantes: el suyo, el de arriba, el de abajo; luego el curso de al lado (primero el de abajo). */
function places(level, step) {
  const out = [[level, step]];
  for (const s of [step + 1, step - 1, step + 2, step - 2]) if (s >= 1 && s <= 3) out.push([level, s]);
  for (const l of [level - 1, level + 1]) if (l >= 1 && l <= 6) for (const s of l < level ? [3, 2, 1] : [1, 2, 3]) out.push([l, s]);
  return out;
}
/**
 * Las cuentas de una parada, en orden: rampa suave (el primer 30 %, un peldaño menos; el último 20 %, uno más). Con tablas elegidas no hay rampa.
 * @param {{ ops?: string[], tables?: number[], carry?: boolean, grade: number, step?: number, count: number, avoid?: string[], seed?: number }} o
 *   avoid: `key` de las que ya se han visto otras veces
 * @returns {object[]|null} `count` operaciones enteras, o null si no se puede ni buscando al lado (→ not_enough_questions)
 */
export function pick({ ops = [], tables = [], carry = false, grade, step = STEPS.start, count, avoid = [], seed = 1 }) {
  const rnd = lcg(seed), out = [], seen = new Set(avoid), fixed = tables.length > 0;
  const kinds = ops.length ? ops : Object.entries(MIX[grade]).flatMap(([k, w]) => Array(w).fill(k));
  if (kinds.some((k) => grade < KINDS[k].from)) return null;
  const start = floor(rnd() * kinds.length);
  for (let i = 0; i < count; i++) {
    const kind = kinds[(start + i) % kinds.length], hard = carry && (kind === 'suma' || kind === 'resta');
    const s = fixed ? Math.min(2, step) : Math.max(1, Math.min(3, step + (i < floor(count * 0.3) ? -1 : i >= Math.ceil(count * 0.8) ? 1 : 0)));
    const near = new Set(out.slice(-3).map((o) => o.key)), used = new Set(out.map((o) => o.text)), keys = new Set(out.map((o) => o.key));
    let found = null;
    for (const [l, st] of fixed ? [[grade, s]] : places(grade, s)) {
      if (l < KINDS[kind].from) continue;
      const all = pool({ kind, level: l, step: st, tables: fixed ? tables : null, carry: hard });
      // De mejor a peor: ni vista otras veces ni su pareja dada la vuelta; ni su pareja; ni el mismo texto. Solo una tabla suelta llega a repetir.
      for (const ok of [(o) => !seen.has(o.key) && !keys.has(o.key), (o) => !keys.has(o.key), (o) => !used.has(o.text) && !near.has(o.key), ...(fixed ? [(o) => !near.has(o.key)] : [])]) {
        const list = all.filter(ok);
        if (list.length) { found = list[floor(rnd() * list.length)]; break; }
      }
      if (found) break;
    }
    if (!found) return null;
    out.push(fixed ? { ...found, table: tableIn(found, tables) } : found);
  }
  return out;
}

// ───────── de qué va una cuenta ─────────

/** 70 × 4 es la tabla del 4 y del 7 con ceros detrás. */
const bare = (x) => { while (x > 10 && x % 10 === 0) x /= 10; return x; };
/** De más a menos difícil: 7 × 8 se dice «la tabla del 7» y 9 × 3, «la del 9», si nadie ha elegido otra. */
const HARDEST = [7, 8, 6, 9, 4, 3, 5, 2, 10];
function tableIn({ kind, a, b }, chosen = HARDEST) {
  const inside = kind === 'division' ? [b % 10 === 0 && a % 10 === 0 ? bare(b) : b, a / b] : [bare(a), bare(b)];
  return HARDEST.find((t) => chosen.includes(t) && inside.includes(t)) ?? null;
}
/**
 * De qué va, sacado de las cifras: es lo que lee el docente («Les cuesta restar llevando»). El alumno no lo ve nunca.
 * @returns {{ id: string, label: string }}
 */
export function conceptOf(op) {
  const { kind, a, b } = op;
  if (kind === 'suma' || kind === 'resta') {
    const verb = kind === 'suma' ? 'sumar' : 'restar';
    if (!carries(op)) return { id: kind, label: verb };
    return { id: `${kind}-llevando`, label: op.level === 1 ? `${verb} pasando por el 10` : `${verb} llevando` };
  }
  if (kind === 'tablas') {
    const table = bare(a) <= 11 && bare(b) <= 11 ? op.table ?? tableIn(op) : null;         // 7 × 11 también es de la del 7
    return table ? { id: `tabla-${table}`, label: `la tabla del ${table}` } : { id: 'multiplicar', label: 'multiplicar por dos cifras' };
  }
  if (kind === 'division') {
    const by = a % 10 === 0 && b % 10 === 0 ? bare(b) : b;
    return by <= 10 && a / b <= 11 ? { id: `division-${by}`, label: `dividir entre ${by}` } : { id: 'dividir', label: 'dividir por partes' };
  }
  return kind === 'dobles' ? { id: 'dobles', label: 'dobles y mitades' } : { id: 'retos', label: 'las cuentas de reto' };
}

/** Otra del mismo concepto y peldaño, para repasar. Si no quedan, de un peldaño más fácil; nunca más difícil. @returns {object|null} */
export function again(op, avoid = []) {
  const no = new Set([op.key, ...avoid]), concept = conceptOf(op).id, tables = op.table ? [op.table] : null;
  const from = KINDS[op.kind].from;
  for (let level = op.level; level >= from && level >= op.level - 1; level--) {
    for (let step = level === op.level ? op.step : 3; step >= 1; step--) {
      const list = pool({ kind: op.kind, level, step, tables }).filter((o) => !no.has(o.key)).map((o) => (tables ? { ...o, table: op.table } : o)).filter((o) => conceptOf(o).id === concept);
      if (list.length) return list[floor(lcg([...op.text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, no.size))() * list.length)];
    }
  }
  return null;
}

// ───────── los pasos y el error ─────────

const some = (n, one) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
/**
 * Los tres pasos y los bloques de una suma o una resta llevando de dos cifras (Steps, §7.2). null en las demás: basta con su truco.
 * Salen de las cifras; nadie los escribe a mano.
 */
export function stepsOf(op) {
  const { kind, a, b } = op;
  if (!carries(op) || Math.max(a, b) < 10 || a > 99 || b > 99) return null;
  const tens = [floor(a / 10), floor(b / 10)], ones = [a % 10, b % 10];
  if (kind === 'resta') {
    const left = tens[0] - 1;
    return {
      kind, tens, ones, opened: true,
      lines: [
        `A ${ones[0]} no le puedes quitar ${ones[1]}. Abre ${tens[0] === 1 ? 'la' : 'una'} decena.`,
        `Ahora sí: ${ones[0] + 10} − ${ones[1]} = ${ones[0] + 10 - ones[1]}`,
        left === 0 ? `Ya no quedan decenas: son ${a - b}` : tens[1] ? `Te queda${left === 1 ? 'ba' : 'ban'} ${some(left, 'decena')}: ${left} − ${tens[1]} = ${left - tens[1]}` : `Te queda${left === 1 ? '' : 'n'} ${some(left, 'decena')}: son ${a - b}`,
      ],
    };
  }
  const loose = ones[0] + ones[1];
  // En 58 + 67 no son las unidades las que no llevan: si solo se pasa en las decenas no hay nada que abrir
  if (loose < 10) return null;
  return {
    kind, tens, ones, opened: true,
    lines: [
      `Primero las unidades: ${ones[0]} + ${ones[1]} = ${loose}`,
      loose === 10 ? 'Con 10 haces una decena y no sobra ninguna.' : `Con 10 haces una decena y te ${loose === 11 ? 'sobra 1' : `sobran ${loose - 10}`}.`,
      `Ahora las decenas: ${[...tens.filter(Boolean), 1].join(' + ')} = ${tens[0] + tens[1] + 1}`,
    ],
  };
}

const digits = (x, n) => Array.from({ length: n }, (_, i) => floor(x / 10 ** i) % 10);           // unidades primero
const joined = (list) => list.reduce((sum, d, i) => sum + d * 10 ** i, 0);
/**
 * El error típico, si se reconoce en lo que ha escrito. @param {object} op @param {string|number|null} answer
 * @returns {{ id: string, text: string }|null}
 */
export function mistakeOf(op, answer) {
  const typed = String(answer ?? '').trim();
  if (!/^\d{1,5}$/.test(typed) || Number(typed) === op.result) return null;
  const value = Number(typed), { kind, a, b } = op;
  if (kind === 'resta' && carries(op)) {
    const n = String(a).length, x = digits(a, n), y = digits(b, n);
    if (value === joined(x.map((d, i) => (d < y[i] ? d + 10 : d) - y[i]))) return { id: 'resta-decena', text: 'Casi siempre olvidan quitar la decena que abrieron.' };
    if (value === joined(x.map((d, i) => abs(d - y[i])))) return { id: 'resta-reves', text: 'Casi siempre restan cada cifra al revés: la pequeña a la grande.' };
  }
  if (kind === 'suma' && carries(op)) {
    const n = Math.max(String(a).length, String(b).length), x = digits(a, n), y = digits(b, n);
    if (value === joined(x.map((d, i) => (i === n - 1 ? d + y[i] : (d + y[i]) % 10)))) return { id: 'suma-decena', text: 'Casi siempre olvidan sumar la que se llevan.' };
  }
  if (kind === 'tablas' && a <= 10 && b <= 10 && [a, b].some((x) => abs(value - op.result) === x)) return { id: 'tabla-vecina', text: 'Casi siempre dicen el número de al lado en la tabla.' };
  return null;
}

/** @param {object} ctx */
export function createCalc(ctx) {
  const has = ctx.db.prepare("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('calc_stats', 'calc_facts', 'calc_resisted', 'calc_track')").pluck();
  let ready = null;
  /** ¿Hay cuentas? No mira el interruptor «Clásicos» del Panel: es contenido de clase, no el juego. */
  function available() {
    ready ??= has.get() === 4 && typeof bank === 'function';
    return ready && typeof ctx.services.classics?.noteCalc === 'function';
  }
  const track = (userId, grade) => ctx.services.classics?.trackOf?.(userId, grade) ?? null;
  return {
    available, pick, again, stepsOf, conceptOf, carries, mistakeOf,
    /** Por dónde va jugando a Clásicos o, si no ha jugado, donde se empieza ese curso. @returns {{ level: number, step: number }} */
    trackOf(userId, grade) {
      const { level, step } = track(userId, grade) ?? { level: grade, step: firstStep(Number(gameDay(ctx.now()).slice(5, 7))) };
      return { level, step };
    },
    /** El curso al que le salen ahora las cuentas de Clásicos, o null si no ha jugado. */
    levelOf(userId) {
      const user = ctx.services.users.getById(userId);
      return user ? track(userId, user.grade)?.level ?? null : null;
    },
    /** A Clásicos, sin mover su peldaño ni sus contadores (`quiet`). @param {{ ok: boolean, ms: number }} entry */
    note(userId, { skill, key, fact = null, level, table, ...op }, { ok, ms }) {
      void table;
      ctx.services.classics.noteCalc(userId, { skill, key, fact, level, op: { ...op, skill, key, level, ...(fact && { fact }) }, ok, late: false, ms, quiet: true });
    },
  };
}
