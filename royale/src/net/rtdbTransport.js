// Transporte del lockstep sobre Firebase Realtime Database (design/online/ARCHITECTURE.md §4). Misma interfaz que
// LocalTransport (post/on), así lockstep.js no sabe de Firebase.
//   post('cmd', {n,t,k,p})  → rooms/$code/$room/cmds/$yo/<n con 6 cifras> = {t, k, p}   (solo se añade)
//   post('ack', {t,n})      → ack/$yo = {t, n, at: hora del servidor} (latido: las reglas lo miran para el abandono)           post('sum', {t,h,e}) → sum/$yo
//   post('snap', {...})     → snap (anfitrión)  post('resync', {t})  → resync/$yo (invitado)
//   on('cmd')    ← onChildAdded(cmds/$rival): al suscribirse llega TODO el historial (reconexión y reincorporación gratis)
//   on('ack' | 'sum' | 'conn') ← onValue del rival · on('snap') ← snap · on('resync') ← resync/$invitado
import { cmdKey } from './protocol.js';

export function createRtdbTransport(fb, room, { onError = null } = {}) {
  const S = fb.sdk;
  const me = fb.uid; const rival = room.rivalUid;
  const guestUid = room.isHost ? rival : me;
  const base = room.path();
  const offs = [];
  let closed = false;
  const fail = (e) => { if (!closed) (onError || ((err) => console.warn('[online] escritura fallida', err?.message || err)))(e); };
  const w = (p, v) => S.set(fb.ref(`${base}/${p}`), v).catch(fail);

  return {
    kind: 'rtdb',
    post(kind, data) {
      if (closed) return false;
      switch (kind) {
        case 'cmd': { const v = { t: data.t, k: data.k }; if (data.p && Object.keys(data.p).length) v.p = data.p; w(`cmds/${me}/${cmdKey(data.n)}`, v); return true; }
        case 'ack': w(`ack/${me}`, { t: data.t, n: data.n, at: S.serverTimestamp() }); return true;
        case 'sum': w(`sum/${me}`, { t: data.t, h: data.h, e: data.e | 0 }); return true;
        case 'snap': w('snap', { id: data.id, t: data.t, h: data.h, d: data.d }); return true;
        case 'resync': w(`resync/${me}`, { t: data.t | 0, at: S.serverTimestamp() }); return true;
        default: return false;
      }
    },
    on(kind, fn) {
      let off = null;
      const val = (p, map = (x) => x) => S.onValue(fb.ref(`${base}/${p}`), (s) => { const v = s.val(); if (v != null) fn(map(v)); }, fail);
      switch (kind) {
        case 'cmd': off = S.onChildAdded(fb.ref(`${base}/cmds/${rival}`), (s) => { const v = s.val() || {}; fn({ n: Number(s.key), t: v.t, k: v.k, p: v.p || {} }); }, fail); break;
        case 'ack': off = val(`ack/${rival}`); break;
        case 'sum': off = val(`sum/${rival}`); break;
        case 'snap': off = val('snap'); break;
        case 'resync': off = val(`resync/${guestUid}`); break;
        case 'conn': off = S.onValue(fb.ref(`${base}/conn/${rival}`), (s) => { const v = s.val(); if (v) fn({ online: v.online !== false }); }, fail); break;
        default: return () => {};
      }
      offs.push(off);
      return off;
    },
    close() { closed = true; for (const off of offs.splice(0)) { try { off(); } catch { /* nada */ } } },
  };
}

/**
 * Estado de la sala para reincorporarse (recarga de página antes de 20 s): comandos de los dos bandos, acks e instantánea.
 * Devuelve el objeto `initial` de createLockstepDriver.
 */
export function rejoinStateFromRoom(roomData, meta, myUid) {
  const rivalUid = meta.host === myUid ? meta.guest : meta.host;
  const sideOf = (uid) => (uid === meta.host ? 0 : 1);
  const listOf = (uid) => Object.entries(roomData?.cmds?.[uid] || {}).map(([k, v]) => ({ n: Number(k), t: v.t, k: v.k, p: v.p || {} }))
    .sort((a, b) => a.n - b.n);
  const cmds = [[], []];
  cmds[sideOf(myUid)] = listOf(myUid);
  cmds[sideOf(rivalUid)] = listOf(rivalUid);
  const snap = roomData?.snap && typeof roomData.snap.d === 'string' ? roomData.snap : null;
  return { cmds, rivalAck: roomData?.ack?.[rivalUid] || null, myAck: roomData?.ack?.[myUid] || null, snap };
}
