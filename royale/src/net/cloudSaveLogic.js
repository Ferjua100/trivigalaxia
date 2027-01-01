// Guardado en la nube (design/accounts/ARCHITECTURE.md §7.4): decisiones PURAS de sincronización.

/**
 * ¿Qué hay que hacer al comparar el guardado local de la cuenta con el de la nube?
 *   local: { exists, dirty, dirtyAt, baseRev }      cloud: { exists, rev, at, sv } | null      currentSchema: número
 * → { action: 'none' | 'upload' | 'download' | 'conflict-upload' | 'conflict-download' | 'old-version', backup: null | 'local' | 'cloud' }
 * Regla: gana lo más reciente; lo que pierde va SIEMPRE a una copia de seguridad (`backup` dice cuál hay que guardar antes).
 */
export function decideSync(local, cloud, currentSchema) {
  const L = { exists: !!local?.exists, dirty: !!local?.dirty && !!local?.exists, dirtyAt: Number(local?.dirtyAt) || 0, baseRev: Math.max(0, Math.floor(Number(local?.baseRev) || 0)) };
  const hasCloud = !!cloud && cloud.exists !== false && Number(cloud.rev) >= 1;
  if (!hasCloud) return { action: L.exists ? 'upload' : 'none', backup: null };                       // 1 y 2
  const rev = Math.floor(Number(cloud.rev)); const at = Number(cloud.at) || 0;
  if (Number(cloud.sv) > Number(currentSchema)) return { action: 'old-version', backup: null };       // 3
  if (!L.exists) return { action: 'download', backup: null };                                         // 6 (sin nada local)
  if (rev === L.baseRev) return { action: L.dirty ? 'upload' : 'none', backup: null };                // 4 y 5
  if (rev > L.baseRev) {
    if (!L.dirty) return { action: 'download', backup: null };                                        // 6
    return L.dirtyAt > at ? { action: 'conflict-upload', backup: 'cloud' } : { action: 'conflict-download', backup: 'local' };   // 7 y 8
  }
  // 9: la nube va por detrás de lo que este dispositivo ya había subido (alguien la restauró o la borró a mano).
  return { action: L.dirty ? 'conflict-upload' : 'upload', backup: 'cloud' };
}

export const UPLOAD_DEBOUNCE_MS = 8000;
export const UPLOAD_MIN_GAP_MS = 45000;
export const UPLOAD_SOON_MS = 2000;
export const UPLOAD_SOON_GAP_MS = 10000;

/**
 * Milisegundos hasta la próxima subida: 8 s tras el último cambio y nunca más de una cada 45 s. «Pronto» (urgent: cambio de
 * pantalla, «Guardar ahora»): 2 s, con al menos 10 s entre subidas seguidas.
 */
export function nextUploadDelay({ now, lastChangeAt = 0, lastUploadAt = 0, urgent = false } = {}) {
  const normal = Math.max(0, Math.max((Number(lastChangeAt) || 0) + UPLOAD_DEBOUNCE_MS, lastUploadAt ? Number(lastUploadAt) + UPLOAD_MIN_GAP_MS : 0) - now);
  if (!urgent) return normal;
  return Math.min(normal, Math.max(UPLOAD_SOON_MS, lastUploadAt ? Number(lastUploadAt) + UPLOAD_SOON_GAP_MS - now : 0));
}

/** Espera creciente entre reintentos tras un fallo de red: 5 s, 10 s, 20 s… hasta 5 min. */
export const retryDelay = (attempt) => Math.min(300000, 5000 * 2 ** Math.max(0, Math.min(10, attempt)));

const SID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Identificador de sesión (16 caracteres) nuevo en cada carga de página. */
export function newSessionId(rng = Math.random) {
  let s = '';
  for (let i = 0; i < 16; i++) s += SID_ALPHABET[Math.floor(rng() * SID_ALPHABET.length) % SID_ALPHABET.length];
  return s;
}
