// Transporte del lockstep de CUATRO sobre Firebase Realtime Database (design/two_v_two/ARCHITECTURE.md §4.2). Misma interfaz
// que rtdbTransport.js (post/on), pero con una escucha por cada uno de los otros tres: los oyentes reciben fn(datos, from)
// con el ASIENTO de quien lo envió. rtdbTransport.js (partidas de dos) no se toca.
//   post('cmd' | 'ack' | 'sum' | 'resync')  → duoRooms/$code/$room/<canal>/$yo…      post('snap') → snap { …, by: mi asiento }
//   on('cmd')    ← onChildAdded(cmds/$otro) de cada uno (al suscribirse llega TODO el historial: reconexión gratis)
//   on('ack' | 'sum' | 'conn' | 'resync') ← onValue de cada uno · on('snap') ← snap
// Las bajas (out) no pasan por aquí: las entrega la sala (duoRoom.watchOut → driver.peerOut).
import { cmdKey } from './protocol.js';

export function createDuoTransport(fb, room, { onError = null } = {}) {
  const S = fb.sdk;
  const me = fb.uid;
  const base = room.path();
  const others = room.seats.map((uid, seat) => ({ uid, seat })).filter((x) => x.uid !== me);
  const offs = [];
  let closed = false;
  const fail = (e) => { if (!closed) (onError || ((err) => console.warn('[2v2] escritura fallida', err?.message || err)))(e); };
  const w = (p, v) => S.set(fb.ref(`${base}/${p}`), v).catch(fail);

  return {
    kind: 'rtdb-duo',
    post(kind, data) {
      if (closed) return false;
      switch (kind) {
        case 'cmd': { const v = { t: data.t, k: data.k }; if (data.p && Object.keys(data.p).length) v.p = data.p; w(`cmds/${me}/${cmdKey(data.n)}`, v); return true; }
        case 'ack': w(`ack/${me}`, { t: data.t, n: data.n, at: S.serverTimestamp() }); return true;
        case 'sum': w(`sum/${me}`, { t: data.t, h: data.h, e: data.e | 0 }); return true;
        case 'snap': w('snap', { id: data.id, t: data.t, h: data.h, d: data.d, by: room.mySeat }); return true;
        case 'resync': w(`resync/${me}`, { t: data.t | 0, at: S.serverTimestamp() }); return true;
        default: return false;
      }
    },
    on(kind, fn) {
      const subs = [];
      const each = (node, map = (x) => x) => { for (const o of others) subs.push(S.onValue(fb.ref(`${base}/${node}/${o.uid}`), (s) => { const v = s.val(); if (v != null) fn(map(v), o.seat); }, fail)); };
      switch (kind) {
        case 'cmd': for (const o of others) subs.push(S.onChildAdded(fb.ref(`${base}/cmds/${o.uid}`), (s) => { const v = s.val() || {}; fn({ n: Number(s.key), t: v.t, k: v.k, p: v.p || {} }, o.seat); }, fail)); break;
        case 'ack': each('ack'); break;
        case 'sum': each('sum'); break;
        case 'resync': each('resync'); break;
        case 'conn': each('conn', (v) => ({ online: v.online !== false })); break;
        case 'snap': subs.push(S.onValue(fb.ref(`${base}/snap`), (s) => { const v = s.val(); if (v != null) fn(v, Number.isInteger(v.by) ? v.by : 0); }, fail)); break;
        default: return () => {};
      }
      const off = () => { for (const x of subs.splice(0)) { try { x(); } catch { /* nada */ } } };
      offs.push(off);
      return off;
    },
    close() { closed = true; for (const off of offs.splice(0)) { try { off(); } catch { /* nada */ } } },
  };
}

/**
 * Estado de la sala para reincorporarse (recarga de página antes de 20 s): comandos y acks de los cuatro, bajas e instantánea.
 * Devuelve el objeto `initial` de createLockstepDriver (con `peers`). Puro.
 */
export function rejoinStateFromDuoRoom(roomData, meta, myUid) {
  const uids = [0, 1, 2, 3].map((i) => meta?.[`p${i}`]);
  const listOf = (uid) => Object.entries(roomData?.cmds?.[uid] || {}).map(([k, v]) => ({ n: Number(k), t: v.t, k: v.k, p: v.p || {} })).sort((a, b) => a.n - b.n);
  const ack = (uid) => { const a = roomData?.ack?.[uid]; return a && Number.isFinite(a.t) ? { t: a.t, n: a.n | 0 } : null; };
  const outs = [];
  uids.forEach((uid, peer) => { const o = roomData?.out?.[uid]; if (o && Number.isFinite(o.t)) outs.push({ peer, t: o.t, n: o.n | 0 }); });
  const snap = roomData?.snap && typeof roomData.snap.d === 'string' ? roomData.snap : null;
  return { cmds: uids.map(listOf), acks: uids.map((u) => (u === myUid ? null : ack(u))), myAck: ack(myUid), outs, snap };
}
