// Caché de los ajustes de matemáticas de la CLASE en la partida (design/math_class/SPEC.md §5.3). Puro, sin DOM ni red.
//   save.math.classMath = null | { code, rev, at, fetchedAt, doc }   doc ya normalizado; doc null = «la clase no tiene ajustes»
//   save.math.classSeen = null | "add,div,mul,sub"                  operaciones activas que ya se avisaron al niño
import { normalizeClassMath, noticeFor } from './classMath.js';
import { isClassCode } from '../net/classCode.js';

/** Código de clase ACTUAL del dispositivo (la cuenta lo copia en save.online.classCode; el invitado, al entrar en Online). */
export function deviceClassCode(save) {
  const c = save?.online?.classCode;
  return typeof c === 'string' && isClassCode(c) ? c : null;
}

/** Documento de clase que manda ahora en este dispositivo (o null): caché válida de la clase actual. */
export function activeClassDoc(save) {
  const cm = save?.math?.classMath;
  const code = deviceClassCode(save);
  if (!cm || !code || cm.code !== code || !cm.doc || typeof cm.doc !== 'object') return null;
  return cm.doc;
}

/**
 * Apunta en `save` (mutándolo) lo recibido del servidor para la clase `code`: raw = documento tal cual (o null = la clase no
 * tiene ajustes). → { changed, ignored }. Un documento inválido se IGNORA (se conserva la caché anterior). Si es el mismo
 * (mismo rev y at, misma clase) no cambia nada (no provoca subidas a la nube).
 */
export function storeClassMath(save, code, raw, content, now = Date.now()) {
  if (!save || !isClassCode(code)) return { changed: false, ignored: true };
  const m = save.math || (save.math = {});
  const prev = m.classMath && typeof m.classMath === 'object' ? m.classMath : null;
  if (raw == null) {
    // Sin ajustes en la clase: solo hay que escribir si la caché tenía ajustes de ESTA clase (la profe los quitó). Si no, no se
    // toca la partida (no provoca guardados ni subidas a la nube por nada).
    if (!prev || prev.code !== code || prev.doc === null) return { changed: false, ignored: false };
    m.classMath = { code, rev: 0, at: 0, fetchedAt: now, doc: null };
    return { changed: true, ignored: false };
  }
  const { ok, doc } = normalizeClassMath(raw, content);
  if (!ok) return { changed: false, ignored: true };
  const rev = Number(raw.rev) || 0; const at = Number(raw.at) || 0;
  if (prev && prev.code === code && prev.doc && prev.rev === rev && prev.at === at) return { changed: false, ignored: false };
  m.classMath = { code, rev, at, fetchedAt: now, doc };
  return { changed: true, ignored: false };
}

/** Aviso pendiente para el niño (o null) y el valor de `classSeen` que hay que guardar después de enseñarlo. */
export function pendingClassNotice(save) {
  const doc = activeClassDoc(save);
  if (!doc) return null;
  const prev = typeof save.math?.classSeen === 'string' ? save.math.classSeen : null;
  const n = noticeFor(doc, prev);
  if (n.seen === prev) return null;
  return n;   // { text (puede ser null: solo guardar), seen }
}
