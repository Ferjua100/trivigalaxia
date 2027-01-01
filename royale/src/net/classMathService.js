// Ajustes de matemáticas POR CLASE en Firebase (design/math_class/SPEC.md §2 y §6.4). Red, sin DOM.
//   classMath/$code { v, rev, at, by, g: { diff, adapt, ans, tm }, ops: { mul|add|…: { on, w, lv, time, in, fb, p? } } }
// Escribe el dispositivo que creó la clase o cualquiera con la clave de profe (sesión anónima); lee cualquier usuario
// autenticado (no hay datos personales). `rev` sube de 1 en 1: si otro ordenador guardó antes, la escritura falla y se
// distingue releyendo (conflicto). Todas las funciones lanzan ClassMathError (.code de CLASS_MATH_MESSAGES).
import { readOnce } from './firebaseClient.js';
import { isClassCode } from './classCode.js';
import { normalizeClassMath, CLASS_MATH_VERSION, CLASS_MATH_MAX_BYTES } from '../math/classMath.js';

export const CLASS_MATH_MESSAGES = {
  'rules-outdated': 'El servidor todavía no conoce los ajustes por clase. Copia las reglas en la pestaña 🌐 Online y pégalas en la consola de Firebase (Realtime Database › Reglas › Publicar). Mientras tanto, los alumnos usan los ajustes de su ordenador.',
  'no-permission': 'Solo el ordenador que creó esta clase o uno con tu clave de profe puede cambiar sus ajustes.',
  conflict: 'Otro ordenador ha guardado cambios en esta clase mientras editabas.',
  network: 'Sin conexión: no se pueden cargar los ajustes de la clase.',
  invalid: 'Esos ajustes no son válidos. Revisa los valores.',
  'no-class': 'Esa clase no existe.',
  unknown: 'No se pudo completar. Prueba de nuevo.',
};
export class ClassMathError extends Error {
  constructor(code, cause = null) { super(CLASS_MATH_MESSAGES[code] || CLASS_MATH_MESSAGES.unknown); this.code = code; this.cause = cause; }
}
const isDenied = (e) => /permission[ _-]?denied/i.test(`${String(e?.code || '')} ${String(e?.message || '')}`);
const isNetwork = (e) => /network|offline|unavailable|timeout|Failed to fetch|disconnect/i.test(`${String(e?.code || '')} ${String(e?.message || '')}`);
const READ_TIMEOUT_MS = 10000;
function withTimeout(p, ms = READ_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { const e = new Error('timeout'); e.code = 'timeout'; reject(e); }, ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
const fail = (e, deniedAs = 'rules-outdated') => (e instanceof ClassMathError ? e : new ClassMathError(isDenied(e) ? deniedAs : isNetwork(e) ? 'network' : 'unknown', e));
const path = (code) => `classMath/${code}`;
const needCode = (code) => { if (!isClassCode(code)) throw new ClassMathError('no-class'); };

/** Lee los ajustes de la clase → { raw, rev } (raw null = la clase no tiene ajustes; usa los del juego). */
export async function readClassMath(fb, code) {
  needCode(code);
  let raw;
  try { raw = await withTimeout(readOnce(fb, path(code))); } catch (e) { throw fail(e); }
  return { raw: raw && typeof raw === 'object' ? raw : null, rev: Number(raw?.rev) || 0 };
}

/** Escucha los ajustes de la clase: fn({ raw, rev }) al entrar y con cada cambio; onError(ClassMathError). → off() */
export function watchClassMath(fb, code, fn, onError = () => {}) {
  needCode(code);
  return fb.sdk.onValue(fb.ref(path(code)), (snap) => {
    const raw = snap.exists() ? snap.val() : null;
    fn({ raw: raw && typeof raw === 'object' ? raw : null, rev: Number(raw?.rev) || 0 });
  }, (e) => onError(fail(e)));
}

/** Documento listo para el servidor (solo los campos que admiten las reglas). */
export function payloadFor(fb, doc, content, rev) {
  const { ok, doc: clean } = normalizeClassMath(doc, content);
  if (!ok) throw new ClassMathError('invalid');
  const out = { v: CLASS_MATH_VERSION, rev, at: fb.sdk.serverTimestamp(), by: fb.uid, g: clean.g, ops: clean.ops };
  if (JSON.stringify({ ...out, at: 0 }).length > CLASS_MATH_MAX_BYTES) throw new ClassMathError('invalid');
  return out;
}

/**
 * Guarda los ajustes (normalizados). baseRev = `rev` que se leyó al empezar a editar (0 = la clase no tenía ajustes).
 * → { rev }. Si otro ordenador guardó entretanto lanza 'conflict' (con .current = { raw, rev } leído ahora); para guardar
 * encima, vuelve a llamar con baseRev = current.rev. Sin permiso: 'no-permission'; reglas antiguas: 'rules-outdated'.
 */
export async function saveClassMath(fb, code, doc, { baseRev = 0, content = null } = {}) {
  needCode(code);
  const rev = (Number(baseRev) || 0) + 1;
  const data = payloadFor(fb, doc, content, rev);
  try {
    await withTimeout(fb.sdk.set(fb.ref(path(code)), data));
    return { rev };
  } catch (e) {
    if (!isDenied(e)) throw fail(e);
    // ¿Por qué no? Se relee: rev distinto = otro ordenador guardó; lectura denegada = reglas antiguas; si no, sin permiso.
    let current;
    try { current = await readClassMath(fb, code); } catch (e2) { throw e2.code === 'rules-outdated' ? e2 : fail(e2); }
    if (current.rev !== (Number(baseRev) || 0)) { const err = new ClassMathError('conflict', e); err.current = current; throw err; }
    let classExists = true;
    try { classExists = !!(await withTimeout(readOnce(fb, `classes/${code}/meta/owner`))); } catch { classExists = true; }
    throw new ClassMathError(classExists ? 'no-permission' : 'no-class', e);
  }
}

/** «Dejar de usar ajustes de clase» (y al eliminar la clase): borra el documento. */
export async function removeClassMath(fb, code) {
  needCode(code);
  try { await withTimeout(fb.sdk.remove(fb.ref(path(code)))); } catch (e) { throw fail(e, 'no-permission'); }
}

/**
 * «Copiar ajustes a otra clase»: escribe `doc` en cada clase de `codes` (encima de lo que tuvieran).
 * → [{ code, ok, rev?, error? }] (nunca lanza por una clase suelta).
 */
export async function copyClassMath(fb, doc, codes = [], { content = null } = {}) {
  const out = [];
  for (const code of codes) {
    try {
      const { rev } = await readClassMath(fb, code);
      const r = await saveClassMath(fb, code, doc, { baseRev: rev, content });
      out.push({ code, ok: true, rev: r.rev });
    } catch (e) { out.push({ code, ok: false, error: fail(e) }); }
  }
  return out;
}

/**
 * ¿El servidor conoce los ajustes por clase? Lee classMath/<code> (con las reglas nuevas cualquier autenticado puede).
 * → 'ok' | 'rules-outdated' | 'network' | 'unknown'
 */
export async function classMathSupported(fb, code) {
  try { await readClassMath(fb, code); return 'ok'; } catch (e) { return e.code || 'unknown'; }
}
