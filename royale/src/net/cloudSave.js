// GUARDADO EN LA NUBE de una cuenta (design/accounts/ARCHITECTURE.md §7): saves/$uid = { json, rev, at, sid, sv }.
//  - Sube solo: 8 s después del último cambio (máx. una cada 45 s), «pronto» al cambiar de pantalla, y nunca en combate.
//  - Sin conexión se juega igual: queda «con cambios» (dirty) y se sube al volver.
//  - Gana lo más reciente; lo que pierde se guarda ANTES como copia de seguridad local. Si la copia no cabe, no se pisa nada.
//  - Sesión única (sessions/$uid): si la cuenta se abre en otro dispositivo, este deja de subir y avisa ('elsewhere').
//  - Bajar un progreso con el juego abierto no cambia nada en caliente: escribe el hueco, congela el guardado local
//    (saveManager.frozen) y avisa ('newer-found') para recargar.
// Red (cliente de Firebase mode 'account'), sin DOM.
import { readOnce } from './firebaseClient.js';
import { decideSync, nextUploadDelay, newSessionId, retryDelay } from './cloudSaveLogic.js';
import { classifyAccountError } from './accountLogic.js';
import { writeStudentSummary } from './accountService.js';
import { CURRENT_SCHEMA } from '../persistence/migrations.js';
import { acctSlotKey, readMeta, writeMeta, addBackup, GUEST_SLOT } from '../persistence/accountSlots.js';
import { stripDeviceFields, pickDeviceFields, applyDeviceFields } from '../persistence/deviceFields.js';
import { summaryChanged } from '../progression/accountSummary.js';

export const CLOUD_STATUSES = ['off', 'connecting', 'synced', 'dirty', 'uploading', 'offline', 'elsewhere', 'need-pin', 'rules-outdated', 'old-version', 'error'];
const BLOCKED = new Set(['elsewhere', 'need-pin', 'rules-outdated', 'old-version']);
const SUMMARY_EVERY_MS = 5 * 60 * 1000;
const META_EVERY_MS = 1500;
const NET_TIMEOUT_MS = 12000;
const clone = (o) => JSON.parse(JSON.stringify(o));

/**
 * @param fb          cliente de Firebase de la CUENTA (mode 'account'), conectado o por conectar (bootSync espera la conexión)
 * @param adapter     StorageAdapter     @param saveManager para importObject y para congelar el guardado local
 * @param account     { uid, nick, key, code }  (code se puede cambiar después con setAccount)
 * @param getSave     () => guardado vivo (store.get()) o null antes de crear el store
 * @param isBusy      () => ¿combate en curso? (no se sube ni se baja nada mientras tanto)
 * @param getSummary  () => resumen del alumno para la profe (buildStudentSummary) o null
 * @param onStatus    (status) => …     @param onEvent (type, data) => …
 *   eventos: 'elsewhere' · 'newer-found' { rev } · 'conflict' { winner: 'local'|'cloud', backupId } · 'uploaded' { rev } ·
 *            'error' { reason: 'storage-full' | 'cloud-unreadable' | 'unknown' }
 * @param now, timers, sid, currentSchema  solo pruebas
 */
export function createCloudSave({ fb, adapter, saveManager, account, getSave = () => null, isBusy = () => false, getSummary = () => null,
  onStatus = () => {}, onEvent = () => {}, now = Date.now, timers = globalThis, sid = null, currentSchema = CURRENT_SCHEMA } = {}) {
  const uid = account.uid;
  const slot = acctSlotKey(uid);
  const mySid = sid || newSessionId();
  let acc = { ...account };
  let status = 'connecting';
  let meta = null;                 // copia en memoria de acct_meta_<uid>
  let claimed = false;             // ¿ya se reclamó la sesión en esta carga?
  let stopped = false;
  let cloudBroken = false;         // la nube no se pudo leer: no se sube encima sin confirmar
  let uploadTimer = null; let metaTimer = null; let retryTimer = null;
  let lastUploadAt = 0; let lastChangeAt = 0; let retries = 0;
  let busyChain = Promise.resolve(); // las operaciones de red van de una en una
  let lastSummary = null; let lastSummaryAt = 0;
  const offs = [];

  const setStatus = (s) => { if (status === s) return; status = s; try { onStatus(s); } catch (e) { console.error('[nube]', e); } };
  const emit = (type, data = {}) => { try { onEvent(type, data); } catch (e) { console.error('[nube]', e); } };
  const serverNow = () => (typeof fb.serverNow === 'function' && fb.uid ? fb.serverNow() : now());
  const net = (p, ms = NET_TIMEOUT_MS) => new Promise((resolve, reject) => {
    const t = timers.setTimeout(() => { const e = new Error('timeout'); e.code = 'timeout'; reject(e); }, ms);
    p.then((v) => { timers.clearTimeout(t); resolve(v); }, (e) => { timers.clearTimeout(t); reject(e); });
  });
  const serial = (fn) => { const p = busyChain.then(fn, fn); busyChain = p.catch(() => {}); return p; };
  const loadMeta = async () => { if (!meta) meta = await readMeta(adapter, uid); return meta; };
  const saveMeta = async (patch) => {
    const before = meta;
    const res = await writeMeta(adapter, uid, patch);
    // Si el juego guardó algo mientras se escribía, ese cambio manda (sigue habiendo cambios sin subir).
    if (meta !== before && meta?.dirty && meta.dirtyAt > (res.dirty ? res.dirtyAt : 0)) { res.dirty = true; res.dirtyAt = meta.dirtyAt; }
    meta = res;
    return meta;
  };
  const storageFull = (cause) => { const e = new Error('No queda sitio en este dispositivo para guardar copias.'); e.code = 'storage-full'; e.cause = cause; return e; };
  const localSave = async () => { const live = getSave(); if (live) return live; try { return await adapter.get(slot); } catch { return null; } };

  function waitConnected(ms) {
    if (fb.connected) return Promise.resolve(true);
    return new Promise((resolve) => {
      let off = null; let done = false;
      const end = (v) => { if (done) return; done = true; timers.clearTimeout(t); try { off?.(); } catch { /* nada */ } resolve(v); };
      const t = timers.setTimeout(() => end(false), ms);
      off = fb.onConnected((on) => { if (on) end(true); });
      if (done) { try { off?.(); } catch { /* nada */ } }
    });
  }

  async function readHead() {
    const [rev, at, sv, sid] = await net(Promise.all([readOnce(fb, `saves/${uid}/rev`), readOnce(fb, `saves/${uid}/at`), readOnce(fb, `saves/${uid}/sv`), readOnce(fb, `saves/${uid}/sid`)]));
    return Number(rev) >= 1 ? { exists: true, rev: Number(rev), at: Number(at) || 0, sv: Number(sv) || 0, sid: typeof sid === 'string' ? sid : '' } : { exists: false, rev: 0, at: 0, sv: 0, sid: '' };
  }
  async function claim() {
    await net(fb.sdk.set(fb.ref(`sessions/${uid}`), { sid: mySid, at: fb.sdk.serverTimestamp() }));
    claimed = true;
    watchSession();
    startWatching();
  }
  function watchSession() {
    if (offs.session) return;
    offs.session = fb.sdk.onValue(fb.ref(`sessions/${uid}`), (snap) => {
      const v = snap.val();
      if (claimed && v && typeof v.sid === 'string' && v.sid !== mySid) goElsewhere();
    }, () => {});
  }
  function goElsewhere() {
    if (status === 'elsewhere' || stopped) return;
    cancelTimers();
    setStatus('elsewhere');
    emit('elsewhere');
  }
  function cancelTimers() {
    for (const t of [uploadTimer, retryTimer]) if (t) timers.clearTimeout(t);
    uploadTimer = null; retryTimer = null;
  }

  /** Clasifica un fallo de red/permisos y deja el estado que toca. → código */
  function failed(e) {
    const c = classifyAccountError(e);
    if (c === 'network') { setStatus('offline'); scheduleRetry(); } else if (c === 'need-pin' || c === 'session-expired') setStatus('need-pin');
    else if (c === 'rules-outdated') setStatus('rules-outdated');
    else { setStatus('error'); emit('error', { reason: c === 'storage-full' ? 'storage-full' : 'unknown' }); }
    return c;
  }
  function scheduleRetry() {
    if (stopped || retryTimer) return;
    retryTimer = timers.setTimeout(() => { retryTimer = null; if (!stopped && status === 'offline') backgroundSync().catch(() => {}); }, retryDelay(retries++));
  }

  /** Sube `save` como rev = baseRev + 1. Lanza si el servidor no lo acepta. */
  async function upload(save) {
    await loadMeta();
    const snapshotDirtyAt = meta.dirtyAt;
    const json = JSON.stringify(stripDeviceFields(save));
    const rev = meta.baseRev + 1;
    // Se apunta ANTES de enviar: si la respuesta no llega (corte silencioso con la escritura en cola, o la página se cierra
    // justo entonces), al volver se reconoce la subida como propia en vez de tomarla por «progreso más nuevo de otro sitio».
    // Si ya había una sin confirmar para la misma revisión, se conserva la marca del cambio MÁS antiguo (lo prudente).
    const prevUp = meta.pendingUpload;
    await saveMeta({ pendingUpload: { rev, sid: mySid, dirtyAt: prevUp && prevUp.rev === rev && prevUp.sid === mySid ? Math.min(Number(prevUp.dirtyAt) || 0, snapshotDirtyAt) : snapshotDirtyAt } });
    setStatus('uploading');
    await net(fb.sdk.update(fb.ref(`saves/${uid}`), { json, rev, at: fb.sdk.serverTimestamp(), sid: mySid, sv: Number(save.schemaVersion) || currentSchema }), 30000);
    lastUploadAt = now(); retries = 0; cloudBroken = false;
    const stillDirty = meta.dirtyAt !== snapshotDirtyAt;
    await saveMeta({ baseRev: rev, dirty: stillDirty, dirtyAt: meta.dirtyAt, lastSyncAt: now(), lastUsedAt: now(), nick: acc.nick || meta.nick, key: acc.key || meta.key, pendingUpload: undefined });
    setStatus(stillDirty ? 'dirty' : 'synced');
    emit('uploaded', { rev });
    pushSummary();
    if (stillDirty) schedule(false);
    return rev;
  }
  /** Ficha del alumno para la profe: tras una subida, si cambió o hace más de 5 min. Mejor esfuerzo. */
  function pushSummary(force = false) {
    if (!acc.code || stopped) return;
    let s = null;
    try { s = getSummary(); } catch { s = null; }
    if (!s) return;
    s = { ...s, nick: acc.nick };
    if (!force && !summaryChanged(lastSummary, s) && now() - lastSummaryAt < SUMMARY_EVERY_MS) return;
    lastSummary = s; lastSummaryAt = now();
    writeStudentSummary(fb, acc.code, s).catch(() => { lastSummaryAt = 0; });
  }

  /** Baja la nube entera → { raw, save } (save = null si no se puede leer). */
  async function fetchCloud() {
    const raw = await net(readOnce(fb, `saves/${uid}`), 30000);
    if (!raw || typeof raw.json !== 'string') return { raw: raw || null, save: null };
    try {
      const obj = JSON.parse(raw.json);
      if (!obj || typeof obj !== 'object') throw new Error('vacío');
      return { raw, save: saveManager.importObject(obj) };
    } catch (e) { console.warn('[nube] guardado ilegible', e); return { raw, save: null }; }
  }
  /** Escribe en el hueco local el guardado bajado (con los ajustes de ESTE dispositivo) y pone el meta al día. */
  async function applyDownload(cloud, deviceFrom) {
    const save = cloud.save;
    let device = deviceFrom;
    if (!device) { try { device = await adapter.get(GUEST_SLOT); } catch { device = null; } }
    applyDeviceFields(save, pickDeviceFields(device));
    if (save.online && typeof save.online === 'object') { save.online.nick = acc.nick || save.online.nick; save.online.classCode = acc.code || null; }
    const live = !!getSave();
    const wasFrozen = !!saveManager?.frozen;
    if (live && saveManager) saveManager.frozen = true;   // el juego abierto ya no escribe encima: falta recargar
    try { await adapter.set(slot, save); } catch (e) {
      if (saveManager) saveManager.frozen = wasFrozen;    // no cupo: no se ha cambiado nada y el juego sigue guardando
      setStatus('error'); emit('error', { reason: 'storage-full' });
      throw storageFull(e);
    }
    await saveMeta({ baseRev: Number(cloud.raw.rev) || 0, dirty: false, lastSyncAt: now(), lastUsedAt: now(), nick: acc.nick || '', key: acc.key || '', pendingUpload: undefined });
    // `live` = ¿había un juego abierto en el MOMENTO de escribir? (el arranque puede haber terminado mientras se bajaba)
    return { save, live };
  }
  function unreadable() {
    cloudBroken = true;
    setStatus('error');
    emit('error', { reason: 'cloud-unreadable' });
    return { action: 'error', applied: 'none', needsReload: false };
  }
  async function backup(entry) {
    try { return await addBackup(adapter, uid, { ...entry, at: now() }); } catch (e) {
      setStatus('error'); emit('error', { reason: 'storage-full' });
      throw e;
    }
  }

  /** Núcleo: compara local y nube y aplica la decisión de decideSync. */
  async function syncCore() {
    await loadMeta();
    const local = await localSave();
    const head = await readHead();
    // ¿Lo que hay en la nube es una subida NUESTRA que no llegamos a apuntar? Entonces no es un conflicto: se apunta ahora
    // (y solo queda algo por subir si hubo cambios después de aquella instantánea).
    const pu = meta.pendingUpload;
    if (pu && head.exists && head.rev === Number(pu.rev) && head.sid && head.sid === pu.sid && head.rev > meta.baseRev) {
      await saveMeta({ baseRev: head.rev, dirty: !!meta.dirty && meta.dirtyAt !== pu.dirtyAt, dirtyAt: meta.dirtyAt, lastSyncAt: now(), pendingUpload: undefined });
    }
    const d = decideSync({ exists: !!local, dirty: meta.dirty, dirtyAt: meta.dirtyAt, baseRev: meta.baseRev }, head, currentSchema);
    const out = { action: d.action, applied: 'none', needsReload: false };
    if (d.action === 'old-version') { setStatus('old-version'); return out; }
    if (d.action === 'none') { setStatus(meta.dirty ? 'dirty' : 'synced'); if (!meta.dirty) pushSummaryOnce(); return out; }
    if (cloudBroken && d.action !== 'download') return unreadable();
    if (d.action === 'upload' || d.action === 'conflict-upload') {
      let backupId = null;
      if (d.backup === 'cloud' && head.exists) {
        const cloud = await fetchCloud();
        // La copia de lo que hay en la nube se guarda (y se comprueba) ANTES de subir encima.
        if (cloud.raw) backupId = await backup({ save: cloud.save || { raw: String(cloud.raw.json ?? '') }, reason: d.action === 'upload' ? 'cloud-behind' : 'conflict', origin: 'cloud', rev: head.rev });
      }
      await saveMeta({ baseRev: head.exists ? head.rev : 0 });
      await upload(local);
      out.applied = 'uploaded';
      if (d.action === 'conflict-upload') emit('conflict', { winner: 'local', backupId });
      return out;
    }
    // download / conflict-download
    const cloud = await fetchCloud();
    if (!cloud.save) return unreadable();
    if (Number(cloud.raw.sv) > currentSchema) { setStatus('old-version'); out.action = 'old-version'; return out; }
    let backupId = null;
    // La bajada puede tardar: si mientras tanto el juego (abierto) guardó algo, también es un conflicto y lo de aquí se
    // guarda como copia ANTES de escribir el hueco. La copia es siempre del estado de AHORA, no del leído al empezar.
    const liveNow = getSave();
    const conflict = d.action === 'conflict-download' || (!!liveNow && !!meta.dirty);
    if (conflict) backupId = await backup({ save: clone(liveNow || local), reason: 'conflict', origin: 'local', rev: meta.baseRev });
    const applied = await applyDownload(cloud, liveNow || local);
    out.save = applied.save;
    out.applied = 'downloaded'; out.needsReload = applied.live;
    if (conflict) out.action = 'conflict-download';
    setStatus('synced');
    if (conflict) emit('conflict', { winner: 'cloud', backupId });
    // Con el juego abierto (aunque se abriera DURANTE la bajada) el guardado local queda congelado: hay que avisar siempre.
    if (applied.live) emit('newer-found', { rev: Number(cloud.raw.rev) || 0 });
    return out;
  }
  let summaryOnce = false;
  function pushSummaryOnce() { if (summaryOnce) return; summaryOnce = true; pushSummary(true); }

  /** Sincroniza (reclamando la sesión la primera vez; después solo si sigue siendo de este dispositivo). */
  async function syncNow(attempt = 0) {
    if (stopped) return { action: 'stopped', applied: 'none', needsReload: false };
    if (!fb.uid) { setStatus('need-pin'); return { action: 'need-pin', applied: 'none', needsReload: false }; }
    try {
      if (!claimed) await claim();
      else {
        const s = await net(readOnce(fb, `sessions/${uid}`));
        if (s && s.sid !== mySid) { goElsewhere(); return { action: 'elsewhere', applied: 'none', needsReload: false }; }
        if (!s) await claim();
      }
      return await syncCore();
    } catch (e) {
      if (e?.code === 'storage-full') return { action: 'error', applied: 'none', needsReload: false };
      // El servidor no aceptó la subida: ¿otra sesión?, ¿la nube cambió justo ahora?, ¿o de verdad son las reglas?
      if (classifyAccountError(e) === 'rules-outdated' && attempt < 2) {
        try {
          const s = await net(readOnce(fb, `sessions/${uid}`));
          if (s && s.sid !== mySid) { goElsewhere(); return { action: 'elsewhere', applied: 'none', needsReload: false }; }
          const head = await readHead();
          await loadMeta();
          if (!s || head.rev !== meta.baseRev) { if (!s) claimed = false; return await syncNow(attempt + 1); }
        } catch (e2) { const c2 = failed(e2); return { action: c2 === 'network' ? 'offline' : c2, applied: 'none', needsReload: false }; }
      }
      const c = failed(e);
      return { action: c === 'network' ? 'offline' : c, applied: 'none', needsReload: false };
    }
  }

  function startWatching() {
    if (offs.conn) return;
    offs.conn = fb.onConnected((on) => {
      if (!on || stopped) return;
      // Vuelve la conexión: se comprueba la sesión y se sube lo pendiente.
      if (status === 'offline' || (status === 'dirty' && !uploadTimer)) backgroundSync().catch(() => {});
    });
    if (typeof fb.onAuthLost === 'function') offs.auth = fb.onAuthLost(() => { cancelTimers(); setStatus('need-pin'); emit('need-pin'); });
  }

  /** Programa la próxima subida. */
  function schedule(urgent) {
    if (stopped || BLOCKED.has(status)) return;
    if (uploadTimer) timers.clearTimeout(uploadTimer);
    const delay = nextUploadDelay({ now: now(), lastChangeAt, lastUploadAt, urgent });
    uploadTimer = timers.setTimeout(() => { uploadTimer = null; flush(false).catch(() => {}); }, delay);
  }
  /** Intenta subir ahora. → true si la nube quedó al día. */
  async function flush(force, waitMs = 0) {
    if (stopped || BLOCKED.has(status)) return false;
    await loadMeta();
    if (!meta.dirty && !force && meta.baseRev > 0) return status === 'synced';   // baseRev 0 = aún no se ha subido nunca
    if (isBusy()) { uploadTimer = uploadTimer || timers.setTimeout(() => { uploadTimer = null; flush(false).catch(() => {}); }, 15000); return false; }   // D9
    if (!fb.connected && !(waitMs > 0 && await waitConnected(waitMs))) { startWatching(); setStatus('offline'); return false; }
    if (cloudBroken && !force) return false;
    if (force) cloudBroken = false;
    return serial(async () => {
      if (stopped || BLOCKED.has(status)) return false;
      const r = await syncNow();
      await loadMeta();
      return (r.action === 'none' || r.applied === 'uploaded') && !meta.dirty;
    });
  }

  async function backgroundSync() {
    if (stopped) return { action: 'stopped', applied: 'none', needsReload: false };
    if (isBusy()) { if (!uploadTimer) uploadTimer = timers.setTimeout(() => { uploadTimer = null; backgroundSync().catch(() => {}); }, 15000); return { action: 'busy', applied: 'none', needsReload: false }; }
    return serial(async () => {
      startWatching();
      if (!fb.connected) { setStatus('offline'); return { action: 'offline', applied: 'none', needsReload: false }; }
      if (BLOCKED.has(status) && status !== 'elsewhere') setStatus('connecting');
      if (status === 'elsewhere') return { action: 'elsewhere', applied: 'none', needsReload: false };
      return syncNow();
    });
  }

  const api = {
    sid: mySid,
    get status() { return status; },
    get lastSyncAt() { return meta?.lastSyncAt || 0; },
    get baseRev() { return meta?.baseRev || 0; },
    get dirty() { return !!meta?.dirty; },
    get account() { return { ...acc }; },
    /** La cuenta cambió de clase (o la profe la quitó): la ficha se escribe en la clase nueva. */
    setAccount(patch) { acc = { ...acc, ...patch }; lastSummary = null; lastSummaryAt = 0; },

    /**
     * ARRANQUE (antes de crear el store): espera la conexión como mucho timeoutMs, reclama la sesión y resuelve.
     * → { action, applied: 'none'|'downloaded'|'uploaded', save? } (save = partida con la que arrancar si se bajó).
     * Sin red a tiempo: status 'offline' y se juega con lo local; al volver la conexión se sincroniza sola.
     */
    async bootSync({ timeoutMs = 3500 } = {}) {
      await loadMeta();
      if (!fb.uid) { setStatus('need-pin'); return { action: 'need-pin', applied: 'none' }; }
      setStatus('connecting');
      startWatching();
      if (!(await waitConnected(timeoutMs))) { setStatus('offline'); return { action: 'offline', applied: 'none' }; }
      return serial(() => syncNow());
    },
    /** Lo mismo con el juego ya abierto → { action, applied, needsReload }. En combate se aplaza. */
    backgroundSync,
    /** Lo llama saveManager.onSaved: hay cambios locales sin subir. */
    noteLocalChange() {
      if (stopped || !meta) { if (!stopped) loadMeta().then(() => api.noteLocalChange()).catch(() => {}); return; }
      if (saveManager?.frozen) return;
      const t = serverNow();
      const first = !meta.dirty;
      meta = { ...meta, dirty: true, dirtyAt: t };
      lastChangeAt = now();
      if (first) writeMeta(adapter, uid, { dirty: true, dirtyAt: t }).catch((e) => console.error('[nube] meta', e));
      else if (!metaTimer) metaTimer = timers.setTimeout(() => { metaTimer = null; writeMeta(adapter, uid, { dirty: meta.dirty, dirtyAt: meta.dirtyAt }).catch(() => {}); }, META_EVERY_MS);
      if (!BLOCKED.has(status) && status !== 'offline' && status !== 'error') setStatus('dirty');
      schedule(false);
    },
    /** Subir «pronto» (cambio de pantalla, «Guardar ahora»). */
    flushSoon() { if (meta?.dirty) schedule(true); },
    /** Subir ya (mejor esfuerzo). force: true = también si la nube estaba ilegible (antes se guarda como copia). → true si quedó subido. */
    async flushNow({ force = false } = {}) {
      if (metaTimer) { timers.clearTimeout(metaTimer); metaTimer = null; if (meta) await writeMeta(adapter, uid, { dirty: meta.dirty, dirtyAt: meta.dirtyAt }).catch(() => {}); }
      if (uploadTimer) { timers.clearTimeout(uploadTimer); uploadTimer = null; }
      if (force && status === 'error') setStatus('dirty');
      return flush(force, 4000);
    },
    /** Reclama la sesión única para este dispositivo (lo hace solo bootSync; aquí para el alta). */
    async claimSession() { await claim(); },
    /** Deja de subir con un estado concreto ('need-pin', 'rules-outdated'…). backgroundSync() lo reanuda. */
    pause(reason) { cancelTimers(); setStatus(CLOUD_STATUSES.includes(reason) ? reason : 'error'); },
    /** Quita oyentes y temporizadores (al salir de la cuenta). Lo pendiente queda como dirty en el dispositivo. */
    async stop() {
      if (stopped) return;
      stopped = true;
      cancelTimers();
      if (metaTimer) { timers.clearTimeout(metaTimer); metaTimer = null; }
      if (meta) { try { await writeMeta(adapter, uid, { dirty: meta.dirty, dirtyAt: meta.dirtyAt, lastUsedAt: now() }); } catch { /* nada */ } }
      for (const k of Object.keys(offs)) { try { offs[k]?.(); } catch { /* nada */ } delete offs[k]; }
      try { await busyChain; } catch { /* nada */ }
    },
  };
  return api;
}
