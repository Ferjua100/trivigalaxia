// Servicio de CUENTAS (apodo + PIN) contra Firebase (design/accounts/ARCHITECTURE.md §8.2 y §9). Red, sin DOM.
//   accounts/$uid { nick, key, code?, createdAt } · nicks/$key = uid · accountPins/$uid = '4815' (solo lo lee la profe)
//   sessions/$uid { sid, at } · saves/$uid (src/net/cloudSave.js) · students/$code/$uid (resumen para la profe)
// Todas las funciones lanzan AccountError (.code de ACCOUNT_MESSAGES, mensaje en español).
import { readOnce, createFirebaseClient } from './firebaseClient.js';
import { isClassCode, normalizeClassCode } from './classCode.js';
import { sanitizeNick } from './nickname.js';
import {
  ACCOUNT_MESSAGES, AccountError, accountError, classifyAccountError, accountNickProblem, nickKey, isNickKey, emailForKey,
  passwordForPin, isPin, ACCOUNT_DOMAIN,
} from './accountLogic.js';

export { ACCOUNT_MESSAGES, AccountError };

const READ_TIMEOUT_MS = 10000;
function withTimeout(p, ms = READ_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { const e = new Error('timeout'); e.code = 'timeout'; reject(e); }, ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
const fail = (e, fallback = null) => {
  if (e instanceof AccountError) return e;
  const c = classifyAccountError(e);
  return accountError(c === 'unknown' && fallback ? fallback : c, e);
};
const read = async (fb, path) => { try { return await withTimeout(readOnce(fb, path)); } catch (e) { throw fail(e); } };
const rootUpdate = async (fb, u) => { try { await withTimeout(fb.sdk.update(fb.sdk.ref(fb.db), u)); } catch (e) { throw fail(e); } };
const TS = (fb) => fb.sdk.serverTimestamp();
const needUid = (fb) => { if (!fb?.uid) throw accountError('not-signed'); return fb.uid; };

/** ¿El servidor admite cuentas? Lee accounts/<mi uid> (con las reglas nuevas está permitido y da null). */
export async function accountsSupported(fb) {
  try { needUid(fb); await withTimeout(readOnce(fb, `accounts/${fb.uid}`)); return 'ok'; } catch (e) {
    const c = classifyAccountError(e);
    return c === 'rules-outdated' ? 'rules-outdated' : 'network';
  }
}

/** ¿Está libre el apodo? nicks/$key → 'free' | 'taken' | 'mine'. Lanza rules-outdated / network. */
export async function nickStatus(fb, key) {
  if (!isNickKey(key)) throw accountError('nick-invalid');
  const owner = await read(fb, `nicks/${key}`);
  if (!owner) return 'free';
  return owner === fb.uid ? 'mine' : 'taken';
}

/** Estado de una clase para una cuenta → { state: 'ok'|'closed'|'missing', label }. */
async function classInfo(fb, code) {
  if (!isClassCode(code)) return { state: 'missing', label: '' };
  const meta = await read(fb, `classes/${code}/meta`);
  if (!meta) return { state: 'missing', label: '' };
  return { state: meta.closed ? 'closed' : 'ok', label: typeof meta.label === 'string' ? meta.label : '' };
}
async function requireOpenClass(fb, codeIn) {
  const code = normalizeClassCode(codeIn);
  const info = await classInfo(fb, code);
  if (info.state === 'missing') throw accountError('no-class');
  if (info.state === 'closed') throw accountError('class-closed');
  return { code, label: info.label };
}

/** Ficha del alumno lista para escribir: solo campos conocidos, apodo de la cuenta y hora del servidor. */
const SUMMARY_FIELDS = ['av', 'tr', 'lv', 'ar', 'b', 'w', 'ok', 'ko', 'pt', 'tb', 'v'];
// `op` (aciertos por operación, design/math_class §7) solo va en la escritura propia de la ficha (writeStudentSummary): las
// escrituras de varias rutas (alta, cambio de clase) no lo llevan, así unas reglas antiguas no las rompen.
function studentRecord(fb, nick, summary, { withOp = false } = {}) {
  const out = { nick, at: TS(fb) };
  for (const k of SUMMARY_FIELDS) if (summary && summary[k] != null) out[k] = summary[k];
  if (withOp && summary?.op && typeof summary.op === 'object' && Object.keys(summary.op).length) out.op = summary.op;
  return out;
}
let opRejected = false;   // las reglas del servidor no conocen `op`: ya no se intenta en esta sesión

/**
 * ALTA en un dispositivo. fb = cliente de INVITADO conectado (anónimo): la cuenta CONSERVA su uid (clan, guerras y copas
 * del servidor siguen igual). Pasos de ARCHITECTURE §9.1 (1–8). Si algo falla antes del enlace, no cambia nada.
 *   hooks.beforeLink({ uid, nick, key, code, pin })  → para apuntar el alta «a medias» antes de enlazar
 *   hooks.linkFailed(error)                          → el enlace falló: sigue siendo el mismo invitado
 * Si se corta después del enlace, resumeCreate termina las escrituras (es idempotente).
 * → { uid, nick, key, code, label }
 */
export async function createAccount(fb, { nick: nickIn, pin, code: codeIn, summary = null, sid = null, nickCfg = {}, hooks = {} } = {}) {
  const uid = needUid(fb);
  const nick = sanitizeNick(nickIn);
  const problem = accountNickProblem(nick, nickCfg);
  if (problem) throw accountError('nick-invalid', null, problem);
  if (!isPin(pin)) throw accountError('pin-invalid');
  const key = nickKey(nick);
  if (fb.provider === 'password') {
    // Alta que se cortó después de enlazar: se termina (mismo apodo) en vez de fallar con «apodo cogido».
    if (fb.email !== emailForKey(key)) throw accountError('nick-taken');
    return resumeCreate(fb, { nick, key, code: codeIn, pin, summary, sid });
  }
  const sup = await accountsSupported(fb);
  if (sup !== 'ok') throw accountError(sup);
  const { code } = await requireOpenClass(fb, codeIn);
  if ((await nickStatus(fb, key)) !== 'free') throw accountError('nick-taken');
  await hooks.beforeLink?.({ uid, nick, key, code, pin: String(pin) });
  try {
    await fb.linkPassword(emailForKey(key), passwordForPin(pin));
  } catch (e) {
    try { await hooks.linkFailed?.(e); } catch { /* nada */ }
    throw fail(e);
  }
  return resumeCreate(fb, { nick, key, code, pin, summary, sid });
}

/**
 * Termina un alta ya enlazada (fb con sesión de contraseña: el invitado recién enlazado o la app de la cuenta): quita el
 * registro de moderador del uid si lo tenía (D3) y escribe de una vez apodo, cuenta, PIN, sesión y ficha de la clase.
 * Idempotente. Si la clase ya no vale (cerrada o eliminada entre medias) la cuenta se crea SIN clase (code: null).
 * → { uid, nick, key, code, label }
 */
export async function resumeCreate(fb, { nick: nickIn, key: keyIn = null, code: codeIn = null, pin, summary = null, sid = null } = {}) {
  const uid = needUid(fb);
  if (fb.provider !== 'password') throw accountError('not-signed');
  const nick = sanitizeNick(nickIn);
  const key = keyIn || nickKey(nick);
  if (fb.email !== emailForKey(key)) throw accountError('nick-taken');
  if (!isPin(pin)) throw accountError('pin-invalid');
  // D3: una cuenta de alumno nunca conserva el permiso de profe del dispositivo.
  await dropOwnModerator(fb);
  const existing = await read(fb, `accounts/${uid}`);
  if (existing) {
    // Ya estaba creada: solo se aseguran el PIN y la sesión.
    const u = { [`accountPins/${uid}`]: String(pin) };
    if (sid) u[`sessions/${uid}`] = { sid, at: TS(fb) };
    await rootUpdate(fb, u);
    const info = existing.code ? await classInfo(fb, existing.code) : { label: '' };
    return { uid, nick: existing.nick, key: existing.key, code: existing.code || null, label: info.label || '' };
  }
  const owner = await read(fb, `nicks/${key}`);
  if (owner && owner !== uid) throw accountError('nick-taken');
  let code = codeIn ? normalizeClassCode(codeIn) : null; let label = '';
  if (code) {
    const info = await classInfo(fb, code);
    if (info.state === 'ok') label = info.label; else code = null;
  }
  const build = (withCode) => {
    const u = {};
    if (!owner) u[`nicks/${key}`] = uid;
    u[`accounts/${uid}`] = { nick, key, createdAt: TS(fb), ...(withCode ? { code: withCode } : {}) };
    u[`accountPins/${uid}`] = String(pin);
    if (sid) u[`sessions/${uid}`] = { sid, at: TS(fb) };
    if (withCode) u[`students/${withCode}/${uid}`] = studentRecord(fb, nick, summary);
    return u;
  };
  try {
    await withTimeout(fb.sdk.update(fb.sdk.ref(fb.db), build(code)));
  } catch (e) {
    const c = classifyAccountError(e);
    if (c !== 'rules-outdated' || !code) throw fail(e);
    // ¿La clase se cerró justo ahora o el resumen no pasó? Se intenta con lo imprescindible antes de rendirse.
    try { await withTimeout(fb.sdk.update(fb.sdk.ref(fb.db), { ...build(code), [`students/${code}/${uid}`]: studentRecord(fb, nick, null) })); } catch {
      try { await withTimeout(fb.sdk.update(fb.sdk.ref(fb.db), build(null))); code = null; label = ''; } catch (e3) { throw fail(e3); }
    }
  }
  return { uid, nick, key, code, label };
}

/**
 * D3: quita el registro de moderador (mods/$uid) del uid de la sesión si lo tiene. Mejor esfuerzo: se llama al crear la
 * cuenta y cada vez que la cuenta se conecta (por si la primera vez falló la red). Las reglas, además, no dan ningún permiso
 * de profe a una sesión que no sea anónima. → true si no queda registro.
 */
export async function dropOwnModerator(fb) {
  try {
    const uid = needUid(fb);
    if (await withTimeout(readOnce(fb, `mods/${uid}`))) await withTimeout(fb.sdk.remove(fb.ref(`mods/${uid}`)));
    return true;
  } catch { return false; }   // reglas sin clanes, sin registro o sin red
}

/**
 * ENTRAR con apodo + PIN. fb = cliente mode 'account' sin sesión. fbGuest (opcional, conectado): afina «apodo o PIN
 * incorrectos» mirando si el apodo existe (nicks/$key).
 * → { uid, nick, key, code, label, classState }   ·   { uid, key, nick: null, incomplete: true } si el alta quedó a medias
 *   en otro dispositivo (hay que pedir el código de clase y llamar a resumeCreate).
 * Con reglas antiguas lanza 'rules-outdated' y cierra la sesión (no cambia nada).
 */
export async function signIn(fb, { nick, pin, fbGuest = null } = {}) {
  const key = nickKey(sanitizeNick(nick));
  if (!isNickKey(key)) throw accountError('no-account');
  if (!isPin(pin)) throw accountError('wrong-pin');
  try {
    await fb.signInPassword(emailForKey(key), passwordForPin(pin));
  } catch (e) {
    let c = classifyAccountError(e);
    if (c === 'bad-login' && fbGuest?.uid) {
      try { c = (await withTimeout(readOnce(fbGuest, `nicks/${key}`), 6000)) ? 'wrong-pin' : 'no-account'; } catch { /* se queda en bad-login */ }
    }
    throw accountError(c, e);
  }
  let acc;
  try { acc = await readAccount(fb); } catch (e) {
    await fb.signOutUser();
    throw fail(e);
  }
  if (!acc) return { uid: fb.uid, key, nick: null, code: null, label: '', incomplete: true };
  return { uid: fb.uid, ...acc };
}

/**
 * Lee la cuenta de la sesión → { nick, key, code|null, label, classState } o null si no existe.
 * classState: 'ok' · 'closed' (la profe cerró la clase) · 'missing' (la clase ya no existe) · 'removed' (sin clase).
 */
export async function readAccount(fb) {
  const uid = needUid(fb);
  const a = await read(fb, `accounts/${uid}`);
  if (!a) return null;
  const code = typeof a.code === 'string' && a.code ? a.code : null;
  if (!code) return { nick: a.nick, key: a.key, code: null, label: '', classState: 'removed' };
  const info = await classInfo(fb, code);
  return { nick: a.nick, key: a.key, code, label: info.label, classState: info.state };
}

/** Reclama la sesión única: este dispositivo pasa a ser el que guarda en la nube. */
export async function claimSession(fb, sid) {
  const uid = needUid(fb);
  try { await withTimeout(fb.sdk.set(fb.ref(`sessions/${uid}`), { sid, at: TS(fb) })); } catch (e) { throw fail(e); }
}

/** Apunta el PIN para la profe (accountPins/$uid). */
export async function syncPin(fb, pin) {
  const uid = needUid(fb);
  if (!isPin(pin)) throw accountError('pin-invalid');
  try { await withTimeout(fb.sdk.set(fb.ref(`accountPins/${uid}`), String(pin))); } catch (e) { throw fail(e); }
}

/**
 * Cambia el PIN: reautentica con el de ahora, cambia la contraseña y apunta el nuevo para la profe.
 * → { pinSynced } (false = la contraseña ya es la nueva pero no se pudo apuntar: reintentar syncPin al reconectar).
 * PIN de ahora incorrecto → 'wrong-pin'.
 */
export async function changePin(fb, { oldPin, newPin } = {}) {
  needUid(fb);
  if (!isPin(newPin)) throw accountError('pin-invalid');
  if (!isPin(oldPin)) throw accountError('wrong-pin');
  try { await fb.changePassword(passwordForPin(oldPin), passwordForPin(newPin)); } catch (e) {
    const c = classifyAccountError(e);
    throw accountError(c === 'bad-login' ? 'wrong-pin' : c, e);
  }
  try { await syncPin(fb, newPin); return { pinSynced: true }; } catch { return { pinSynced: false }; }
}

/**
 * Unirse / cambiar de clase de una vez: accounts.code + ficha en la clase nueva + borrar la de la vieja.
 * → { code, label }. Lanza 'no-class' / 'class-closed'.
 */
export async function changeClass(fb, { code: codeIn, oldCode = null, summary = null } = {}) {
  const uid = needUid(fb);
  const { code, label } = await requireOpenClass(fb, codeIn);
  const acc = await read(fb, `accounts/${uid}`);
  if (!acc) throw accountError('not-signed');
  const prev = oldCode || acc.code || null;
  const u = { [`accounts/${uid}/code`]: code, [`students/${code}/${uid}`]: studentRecord(fb, acc.nick, summary) };
  if (prev && prev !== code && isClassCode(prev)) u[`students/${prev}/${uid}`] = null;
  await rootUpdate(fb, u);
  return { code, label };
}

/** Escribe la ficha del alumno para la profe (students/$code/$uid, at = hora del servidor). Sin clase no hace nada. */
export async function writeStudentSummary(fb, code, summary) {
  const uid = needUid(fb);
  if (!code || !isClassCode(code) || !summary?.nick) return false;
  const withOp = !opRejected && !!summary.op;
  try { await withTimeout(fb.sdk.set(fb.ref(`students/${code}/${uid}`), studentRecord(fb, summary.nick, summary, { withOp }))); } catch (e) {
    // Reglas antiguas (sin `op` en la ficha): se vuelve a escribir sin él y no se intenta más en esta sesión.
    if (!withOp || classifyAccountError(e) !== 'rules-outdated') throw fail(e);
    opRejected = true;
    try { await withTimeout(fb.sdk.set(fb.ref(`students/${code}/${uid}`), studentRecord(fb, summary.nick, summary))); } catch (e2) { throw fail(e2); }
  }
  return true;
}

/** Cierra la sesión de la cuenta en este cliente. */
export async function signOutAccount(fb) { await fb.signOutUser(); }

// ---------------------------------------------------------------------------------------------------------------------
// PROFE (fb = sesión ANÓNIMA registrada como moderador con la clave de profe; nunca la cuenta de un alumno)
// ---------------------------------------------------------------------------------------------------------------------

/** Todas las clases del servidor, las más nuevas primero → [{ code, label, closed, createdAt, season, owner, mine }]. */
export async function listClasses(fb) {
  const all = (await read(fb, 'classes')) || {};
  return Object.entries(all).filter(([code, c]) => isClassCode(code) && c?.meta).map(([code, c]) => ({
    code, label: typeof c.meta.label === 'string' ? c.meta.label : '', closed: !!c.meta.closed, createdAt: Number(c.meta.createdAt) || 0,
    season: Number(c.meta.season) > 0 ? Number(c.meta.season) : null, owner: c.meta.owner || null, mine: c.meta.owner === fb.uid,
  })).sort((a, b) => b.createdAt - a.createdAt || (a.code < b.code ? -1 : 1));
}

const studentList = (val) => Object.entries(val || {}).filter(([, s]) => s && typeof s === 'object')
  .map(([uid, s]) => ({ uid, nick: String(s.nick ?? ''), av: s.av || null, tr: Number(s.tr) || 0, lv: Number(s.lv) || 1, ar: Number(s.ar) || 0,
    b: Number(s.b) || 0, w: Number(s.w) || 0, ok: Number(s.ok) || 0, ko: Number(s.ko) || 0, pt: Number(s.pt) || 0, tb: s.tb && typeof s.tb === 'object' ? s.tb : {},
    op: s.op && typeof s.op === 'object' ? s.op : {},
    at: Number(s.at) || 0, v: s.v || '' }))
  .sort((a, b) => a.nick.localeCompare(b.nick, 'es') || (a.uid < b.uid ? -1 : 1));

/** Alumnos con cuenta de una clase, por apodo → [{ uid, nick, av, tr, lv, ar, b, w, ok, ko, pt, tb, at, v }]. */
export async function listStudents(fb, code) { return studentList(await read(fb, `students/${code}`)); }
/** Número de alumnos con cuenta de una clase. */
export async function countStudents(fb, code) { return Object.keys((await read(fb, `students/${code}`)) || {}).length; }
/** Lista de alumnos en vivo: fn(lista) al entrar y con cada cambio; onError(AccountError) si el servidor no deja. → off() */
export function watchStudents(fb, code, fn, onError = () => {}) {
  return fb.sdk.onValue(fb.ref(`students/${code}`), (snap) => fn(studentList(snap.val())), (e) => onError(fail(e)));
}
/** PIN de un alumno ('4815') o null si no está apuntado. Solo lo puede leer la profe. */
export async function readPin(fb, uid) {
  const v = await read(fb, `accountPins/${uid}`);
  return typeof v === 'string' && isPin(v) ? v : null;
}
/** «Quitar de la clase»: el alumno sale de la lista y su cuenta se queda sin clase. Ni su cuenta ni su progreso se tocan. */
export async function removeFromClass(fb, code, uid) {
  await rootUpdate(fb, { [`accounts/${uid}/code`]: null, [`students/${code}/${uid}`]: null });
}
/** Elimina la clase y su lista de alumnos (las cuentas y su progreso NO se tocan: les pedirá un código nuevo). */
export async function deleteClassWithStudents(fb, code) {
  // Si la clase ya no existe (la eliminó otro dispositivo o una versión anterior del juego) solo se limpia su lista.
  const meta = await read(fb, `classes/${code}/meta`);
  await rootUpdate(fb, { ...(meta ? { [`classes/${code}/meta`]: null } : {}), [`students/${code}`]: null });
  // Sus ajustes de matemáticas (design/math_class §2.4): escritura aparte y «mejor esfuerzo» (con reglas antiguas no existe).
  try { await withTimeout(fb.sdk.remove(fb.ref(`classMath/${code}`))); } catch { /* nada */ }
}

/**
 * «Comprobar» de la profe: ¿está activado «Correo electrónico/contraseña» en Authentication? Crea en una app temporal (en
 * memoria) un usuario de sondeo mrprobe<azar>@mr-royale.example.com y lo borra al momento.
 * → 'ok' | 'provider-disabled' | 'network' | 'unknown'
 */
export async function probePasswordProvider({ config, sdk = null, loader = null, rng = Math.random } = {}) {
  const fb = createFirebaseClient({ config, sdk, loader, persistence: 'memory', mode: 'account', appName: `mr-sonda-${Math.floor(rng() * 1e9).toString(36)}` });
  const rand = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rng() * 36) % 36]).join('');
  try {
    await fb.probePasswordUser(`mrprobe${rand}@${ACCOUNT_DOMAIN}`, passwordForPin(String(Math.floor(rng() * 9000) + 1000)));
    return 'ok';
  } catch (e) {
    const c = classifyAccountError(e);
    return c === 'provider-disabled' || c === 'network' ? c : 'unknown';
  } finally { try { await fb.close(); } catch { /* nada */ } }
}

/** Pruebas: vuelve a intentar escribir `op` en la ficha (como al abrir el juego de nuevo). */
export function resetSummaryOpSupport() { opRejected = false; }
