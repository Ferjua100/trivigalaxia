// Guardados locales POR CUENTA (design/accounts/ARCHITECTURE.md §6). Todo pasa por el StorageAdapter (prefijo mroyale:).
//   save_slot_1           guardado del INVITADO (el de siempre; no se toca al entrar con una cuenta)
//   account_active        { uid, nick, key, code, label } de la cuenta activa en el dispositivo (o no existe = invitado)
//   save_acct_<uid>       guardado local de esa cuenta en este dispositivo
//   acct_meta_<uid>       { uid, nick, key, baseRev, dirty, dirtyAt, lastSyncAt, lastUsedAt, pending? }
//   acct_backups_<uid>    copias de seguridad (máx. 5): lo que pierde un conflicto NUNCA se destruye
//   guest_moved           el guardado de invitado que pasó a ser una cuenta (copia; una sola, la última)
//   acct_writer_<uid>     marca de la PESTAÑA que escribe ese hueco (la última que abrió la cuenta); las demás dejan de guardar
//   account_next          'login' → tras recargar se abre «Ya tengo cuenta» («Cambiar de jugador»)
// Sin red y sin DOM.
import { GUEST_SLOT } from './saveManager.js';

export { GUEST_SLOT };
export const ACTIVE_KEY = 'account_active';
export const GUEST_MOVED_KEY = 'guest_moved';
export const NEXT_KEY = 'account_next';
export const MAX_BACKUPS = 5;
export const acctSlotKey = (uid) => `save_acct_${uid}`;
export const acctMetaKey = (uid) => `acct_meta_${uid}`;
export const acctBackupsKey = (uid) => `acct_backups_${uid}`;
export const acctWriterKey = (uid) => `acct_writer_${uid}`;
const clone = (o) => JSON.parse(JSON.stringify(o));
const storageFull = (cause) => { const e = new Error('No queda sitio en este dispositivo para guardar copias.'); e.code = 'storage-full'; e.cause = cause; return e; };
const safeGet = async (adapter, key) => { try { return await adapter.get(key); } catch { return null; } };

/** Cuenta activa en este dispositivo → { uid, nick, key, code, label } | null (invitado). */
export async function readActiveAccount(adapter) {
  const a = await safeGet(adapter, ACTIVE_KEY);
  if (!a || typeof a !== 'object' || typeof a.uid !== 'string' || !a.uid) return null;
  return { uid: a.uid, nick: typeof a.nick === 'string' ? a.nick : '', key: typeof a.key === 'string' ? a.key : '', code: typeof a.code === 'string' && a.code ? a.code : null, label: typeof a.label === 'string' ? a.label : '' };
}
export async function setActiveAccount(adapter, acc) {
  if (!acc) { await adapter.remove(ACTIVE_KEY); return; }
  await adapter.set(ACTIVE_KEY, { uid: acc.uid, nick: acc.nick || '', key: acc.key || '', code: acc.code || null, label: acc.label || '' });
}

export const defaultMeta = (uid) => ({ uid, nick: '', key: '', baseRev: 0, dirty: false, dirtyAt: 0, lastSyncAt: 0, lastUsedAt: 0 });
/** Estado de sincronización local de una cuenta (con valores por defecto). */
export async function readMeta(adapter, uid) {
  const m = await safeGet(adapter, acctMetaKey(uid));
  const out = { ...defaultMeta(uid), ...(m && typeof m === 'object' ? m : {}), uid };
  out.baseRev = Math.max(0, Math.floor(Number(out.baseRev) || 0));
  out.dirty = !!out.dirty; out.dirtyAt = Number(out.dirtyAt) || 0;
  return out;
}
/** Mezcla `patch` en el meta y lo guarda (un valor undefined en patch borra ese campo). → meta nuevo. */
export async function writeMeta(adapter, uid, patch = {}) {
  const m = { ...(await readMeta(adapter, uid)), ...patch, uid };
  for (const k of Object.keys(m)) if (m[k] === undefined) delete m[k];
  await adapter.set(acctMetaKey(uid), m);
  return m;
}

/** Trofeos y nivel de un guardado, para los avisos («🏆 320 · nivel 5»). */
export function guestSummary(save) {
  return { trophies: Math.max(0, Math.floor(Number(save?.trophies) || 0)), level: Math.max(1, Math.floor(Number(save?.profile?.level) || 1)) };
}

async function readBackups(adapter, uid) {
  const l = await safeGet(adapter, acctBackupsKey(uid));
  return Array.isArray(l) ? l.filter((b) => b && typeof b === 'object' && b.id) : [];
}
/** Copias de seguridad de la cuenta en este dispositivo, la más nueva primero (sin el guardado dentro). */
export async function listBackups(adapter, uid) {
  return (await readBackups(adapter, uid)).map(({ save, ...rest }) => rest).sort((a, b) => (b.at || 0) - (a.at || 0));
}
/**
 * Guarda una copia (máx. 5: se quita la más antigua) y COMPRUEBA que se lee. Lanza un Error con code 'storage-full' si no
 * cabe: quien llama no debe sustituir nada en ese caso. → id de la copia.
 * save = objeto de partida, o { raw: '<texto>' } si la nube no se pudo leer.
 */
export async function addBackup(adapter, uid, { save, reason = 'conflict', origin = 'local', rev = null, at = Date.now() } = {}) {
  if (!save || typeof save !== 'object') throw new Error('addBackup: falta el guardado');
  const list = await readBackups(adapter, uid);
  // Una copia idéntica a la más nueva no gasta otra de las 5 plazas (no debe expulsar una copia de verdad).
  const newest = [...list].sort((a, b) => (b.at || 0) - (a.at || 0))[0];
  if (newest?.save && (newest.origin === 'cloud') === (origin === 'cloud') && sameSave(newest.save, save)) return newest.id;
  const id = `b${at.toString(36)}${Math.floor(Math.random() * 46656).toString(36)}`;
  const { trophies, level } = guestSummary(save);
  const entry = { id, at, reason, origin: origin === 'cloud' ? 'cloud' : 'local', rev: Number.isFinite(Number(rev)) && rev !== null ? Number(rev) : null, trophies, level, save: clone(save) };
  const next = [...list, entry].sort((a, b) => (a.at || 0) - (b.at || 0)).slice(-MAX_BACKUPS);
  try { await adapter.set(acctBackupsKey(uid), next); } catch (e) { throw storageFull(e); }
  const back = await readBackups(adapter, uid);
  if (!back.some((b) => b.id === id && b.save)) throw storageFull(null);
  return id;
}
const sameSave = (a, b) => { try { const f = (k, v) => (k === 'updatedAt' ? undefined : v); return JSON.stringify(a, f) === JSON.stringify(b, f); } catch { return false; } };
/** El guardado de una copia (o null si ya no existe). No la borra. */
export async function takeBackup(adapter, uid, id) {
  const b = (await readBackups(adapter, uid)).find((x) => x.id === id);
  return b ? clone(b.save) : null;
}

/** ¿Hay en el hueco de invitado algo más que una partida recién creada? */
export async function hasGuestProgress(adapter) {
  const s = await safeGet(adapter, GUEST_SLOT);
  return guestHasProgress(s);
}
export function guestHasProgress(s) {
  if (!s || typeof s !== 'object') return false;
  return (Number(s.stats?.battles) || 0) > 0 || (Number(s.trophies) || 0) > 0 || !!s.flags?.tutorialDone || (Number(s.profile?.level) || 1) > 1;
}

/**
 * Crear cuenta en este dispositivo (D5): el guardado de invitado PASA a ser el de la cuenta. Primero escribe
 * save_acct_<uid> y la copia guest_moved, comprueba que se leen y solo entonces borra save_slot_1. Si no cabe, no borra
 * nada y lanza 'storage-full'. `liveSave` = guardado vivo (store.get()) si lo hay; si no, se lee save_slot_1.
 * → el guardado movido (o null si no había nada que mover).
 */
export async function moveGuestToAccount(adapter, uid, { liveSave = null, now = Date.now() } = {}) {
  // El hueco de una cuenta NUNCA se pisa con una partida de invitado: si ya existe (un alta que se cortó después de mover
  // el progreso), aquí no se toca nada. Quien llama abre la cuenta con el hueco que ya hay.
  if (await safeGet(adapter, acctSlotKey(uid))) { const e = new Error('Esa cuenta ya tiene su partida en este dispositivo.'); e.code = 'slot-exists'; throw e; }
  const save = liveSave ? clone(liveSave) : await safeGet(adapter, GUEST_SLOT);
  if (!save) return null;
  try {
    await adapter.set(acctSlotKey(uid), save);
    await adapter.set(GUEST_MOVED_KEY, { uid, at: now, save });
  } catch (e) {
    try { await adapter.remove(acctSlotKey(uid)); } catch { /* nada */ }
    throw storageFull(e);
  }
  const a = await safeGet(adapter, acctSlotKey(uid)); const b = await safeGet(adapter, GUEST_MOVED_KEY);
  if (!a || !b?.save) { try { await adapter.remove(acctSlotKey(uid)); } catch { /* nada */ } throw storageFull(null); }
  await adapter.remove(GUEST_SLOT);
  return a;
}

/** «Cambiar de jugador»: marca para abrir «Ya tengo cuenta» tras recargar. takeNext la lee y la borra. */
export async function setNext(adapter, next) { if (next) await adapter.set(NEXT_KEY, next); else await adapter.remove(NEXT_KEY); }
export async function takeNext(adapter) {
  const v = await safeGet(adapter, NEXT_KEY);
  if (v != null) { try { await adapter.remove(NEXT_KEY); } catch { /* nada */ } }
  return typeof v === 'string' ? v : null;
}

/**
 * Limita los huecos de cuentas en un dispositivo compartido a `max`: borra los más antiguos (por lastUsedAt), nunca el de
 * `keepUid` y NUNCA uno con cambios sin subir (dirty) ni con un alta a medias (pending). → uids borrados.
 */
export async function pruneAccountSlots(adapter, keepUid = null, max = 8) {
  let keys = [];
  try { keys = await adapter.list(); } catch { return []; }
  const uids = keys.filter((k) => k.startsWith('save_acct_') && !k.endsWith('_backup')).map((k) => k.slice('save_acct_'.length));
  if (uids.length <= max) return [];
  const metas = [];
  for (const uid of uids) metas.push(await readMeta(adapter, uid));
  metas.sort((a, b) => (a.lastUsedAt || 0) - (b.lastUsedAt || 0));
  const removed = [];
  let extra = uids.length - max;
  for (const m of metas) {
    if (extra <= 0) break;
    if (m.uid === keepUid || m.dirty || m.pending) continue;
    await adapter.remove(acctSlotKey(m.uid));
    try { await adapter.remove(`${acctSlotKey(m.uid)}_backup`); await adapter.remove(acctMetaKey(m.uid)); await adapter.remove(acctWriterKey(m.uid)); } catch { /* nada */ }
    removed.push(m.uid); extra--;
  }
  return removed;
}
