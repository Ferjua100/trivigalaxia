// Sala de una partida «2 VS 2» (design/two_v_two/ARCHITECTURE.md §4.3). CUATRO personas, nunca IA. Vive en un nodo propio
// (duoRooms): las salas de dos (rooms, room.js) no se tocan. La crea el primer capitán (p0).
//   /duoRooms/$code/$room
//     createdAt
//     meta      { p0, p1, p2, p3, seed, level: 9, k: 1, v, protocol, status: setup|playing|ended, startAt, arenaId? }
//               Equipo A = p0 (asiento 0) + p1 (asiento 1) = bando 0; equipo B = p2 (asiento 2) + p3 (asiento 3) = bando 1.
//               p0 y p2 son los capitanes (uid más bajo de cada dúo) y p0 < p2. k: 1 = con copas 2 vs 2 (2 = amistosa, reservado).
//     players/$uid { seat, nick, avatar?, deck[8], towerTroopId?, trophies?, cosmetics?{ towerSkin }, ready }
//     cmds/$uid/$n · ack/$uid { t, n, at } · sum/$uid · resync/$uid · snap { id, t, h, d, by } · conn/$uid · result/$uid
//     out/$uid  { by, t, n, at }   BAJA de un jugador que dejó de latir (se escribe UNA vez; t y n = su último ack: lo imponen
//               las reglas). Desde entonces ese jugador no puede escribir nada de la partida.
//   /duoRoomIndex/$code/$room = createdAt   (limpieza)
import { readOnce } from './firebaseClient.js';
import { PROTOCOL } from './protocol.js';

export const DUO_ROOM_STATUSES = ['setup', 'playing', 'ended'];
export const DUO_SEATS = [0, 1, 2, 3];
/** Pares del lockstep de una sala de 4, en orden de asiento. */
export const DUO_PEERS = [{ side: 0, seat: 0 }, { side: 0, seat: 1 }, { side: 1, seat: 2 }, { side: 1, seat: 3 }];

function randomSeed() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) { const a = new Uint32Array(1); c.getRandomValues(a); return a[0] >>> 1; }
  return Math.floor(Math.random() * 2147483647);
}
const isDenied = (e) => /permission|denied/i.test(`${e?.code || ''} ${e?.message || ''}`);
const roomPath = (code, room) => `duoRooms/${code}/${room}`;

/** Los cuatro uids de la sala en orden de asiento. Puro. */
export const duoSeatUids = (meta) => DUO_SEATS.map((i) => meta?.[`p${i}`] ?? null);

/** Primer capitán: crea la sala y su entrada en el índice. match = { room, seats: [p0, p1, p2, p3] }. */
export async function createDuoRoom(fb, { code, match, level = 9, arenaId = null, v = '', seed = null }) {
  const S = fb.sdk;
  const [p0, p1, p2, p3] = match.seats || [];
  if (p0 !== fb.uid) throw new Error('solo el primer capitán crea la sala');
  const meta = { p0, p1, p2, p3, seed: Number.isInteger(seed) ? seed : randomSeed(), level, k: 1, protocol: PROTOCOL, v, status: 'setup', startAt: 0 };
  if (arenaId) meta.arenaId = arenaId;
  await S.set(fb.ref(roomPath(code, match.room)), { createdAt: S.serverTimestamp(), meta });
  await S.set(fb.ref(`duoRoomIndex/${code}/${match.room}`), S.serverTimestamp()).catch(() => {});
  return meta;
}

/**
 * Comprobación de quien NO crea la sala (pura): tiene que ser la que espera: los cuatro asientos acordados, nivel justo y
 * con copas (k 1). Así un capitán modificado no puede cambiar los equipos ni subir el nivel. → null si vale, o el motivo.
 */
export function duoRoomMetaProblem(meta, { level, seats }) {
  if (!meta) return 'sin sala';
  if (meta.level !== level) return 'nivel';
  if (meta.k !== 1) return 'tipo de partida';
  const uids = duoSeatUids(meta);
  if (!Array.isArray(seats) || seats.length !== 4 || uids.some((u, i) => typeof u !== 'string' || u !== seats[i])) return 'jugadores';
  if (new Set(uids).size !== 4) return 'jugadores';
  return null;
}

/** Espera a que exista la sala (los que no la crean). Devuelve meta o null si no aparece a tiempo. */
export function waitDuoRoomMeta(fb, code, room, timeoutMs = 10000) {
  const S = fb.sdk;
  return new Promise((resolve) => {
    let done = false; let off = null;
    const finish = (v) => { if (done) return; done = true; clearTimeout(t); try { off?.(); } catch { /* nada */ } resolve(v); };
    const t = setTimeout(() => finish(null), timeoutMs);
    // Hasta que el capitán la crea, leerla da «permiso denegado» (aún no somos participantes): se reintenta.
    const tryRead = () => {
      if (done) return;
      off = S.onValue(fb.ref(`${roomPath(code, room)}/meta`), (snap) => { if (snap.val()) finish(snap.val()); },
        () => { off = null; setTimeout(tryRead, 400); });
    };
    tryRead();
  });
}

/**
 * Objeto de sala para uno de los cuatro. info = { code, room, meta }.
 * mySeat, mySide, seats ([uid ×4]), mateUid, rivalUids, seatOf(uid), publishPlayer, setReady, watchPlayers,
 * startWhenAllReady, waitPlaying, trackConnection, writeResult, watchResults, claimOut(uid), watchOut(fn), setEnded, load, leave.
 */
export function openDuoRoom(fb, { code, room, meta }) {
  const S = fb.sdk;
  const base = roomPath(code, room);
  const me = fb.uid;
  const seats = duoSeatUids(meta);
  const mySeat = seats.indexOf(me);
  if (mySeat < 0) throw new Error('no participas en esta sala');
  const mySide = mySeat < 2 ? 0 : 1;
  const mateSeat = mySeat ^ 1;
  const offs = [];
  const pending = new Set();
  let connOff = null;
  const R = {
    code, room, meta, uid: me, duo: true,
    mySeat, mySide, seats, mateSeat, mateUid: seats[mateSeat],
    rivalSeats: mySide === 0 ? [2, 3] : [0, 1],
    rivalUids: (mySide === 0 ? [2, 3] : [0, 1]).map((i) => seats[i]),
    isFirst: mySeat === 0,
    seatOf: (uid) => seats.indexOf(uid),
    path: (p = '') => (p ? `${base}/${p}` : base),
    async publishPlayer(data) {
      const p = { seat: mySeat, nick: data.nick, deck: data.deck, ready: !!data.ready };
      if (data.avatar) p.avatar = data.avatar;
      if (data.towerTroopId) p.towerTroopId = data.towerTroopId;
      if (Number.isFinite(data.trophies)) p.trophies = Math.max(0, Math.min(100000, Math.floor(data.trophies)));
      if (data.cosmetics?.towerSkin) p.cosmetics = { towerSkin: data.cosmetics.towerSkin };
      await S.set(fb.ref(`${base}/players/${me}`), p);
    },
    async setReady() { await S.update(fb.ref(`${base}/players/${me}`), { ready: true }); },
    watchPlayers(fn) { const off = S.onValue(fb.ref(`${base}/players`), (s) => fn(s.val() || {}), () => {}); offs.push(off); return off; },
    watchMeta(fn) { const off = S.onValue(fb.ref(`${base}/meta`), (s) => { if (s.val()) { R.meta = s.val(); fn(R.meta); } }, () => {}); offs.push(off); return off; },
    /**
     * Primer capitán: cuando LOS CUATRO han dicho «listo», status 'playing' y hora de inicio (servidor) + cuenta atrás. Nunca
     * con menos (no hay IA que rellene): si pasa maxWaitMs, la sala se cierra (status 'ended') y devuelve null. leave() la
     * cancela (→ null).
     */
    startWhenAllReady({ countdownMs = 3000, maxWaitMs = 45000 } = {}) {
      if (mySeat !== 0) return Promise.resolve(null);
      return new Promise((resolve) => {
        let done = false;
        const stop = () => { clearTimeout(t); off(); pending.delete(cancel); };
        const cancel = () => { if (done) return; done = true; stop(); resolve(null); };
        const giveUp = async () => {
          if (done) return; done = true; stop();
          try { await S.update(fb.ref(`${base}/meta`), { status: 'ended' }); } catch { /* nada */ }
          resolve(null);
        };
        const go = async () => {
          if (done) return; done = true; stop();
          const startAt = fb.serverNow() + countdownMs;
          try { await S.update(fb.ref(`${base}/meta`), { status: 'playing', startAt }); resolve(startAt); } catch { resolve(null); }
        };
        const t = setTimeout(giveUp, maxWaitMs);
        const off = S.onValue(fb.ref(`${base}/players`), (s) => {
          const ps = s.val() || {};
          if (seats.every((u) => ps[u]?.ready === true)) go();
        }, () => {});
        pending.add(cancel);
      });
    },
    /**
     * Espera a status 'playing' (los cuatro): → { meta, players }. Rechaza con code 'not-ready' si la sala se cierra sin
     * empezar (alguien no llegó), 'timeout' si pasa el tiempo y 'left' si se llama a leave().
     */
    waitPlaying(timeoutMs = 60000) {
      return new Promise((resolve, reject) => {
        let done = false;
        const fail = (msg, code) => { if (done) return; done = true; clearTimeout(t); off(); pending.delete(cancel); const e = new Error(msg); e.code = code; reject(e); };
        const cancel = () => fail('sala abandonada', 'left');
        const t = setTimeout(() => fail('timeout', 'timeout'), timeoutMs);
        const off = S.onValue(fb.ref(`${base}/meta`), async (s) => {
          const m = s.val();
          if (done || !m) return;
          if (m.status === 'ended' && !m.startAt) { fail('un jugador no ha llegado', 'not-ready'); return; }
          if (m.status !== 'playing' || !m.startAt) return;
          done = true; clearTimeout(t); off(); pending.delete(cancel);
          R.meta = m;
          try { resolve({ meta: m, players: (await readOnce(fb, `${base}/players`)) || {} }); } catch (e) { reject(e); }
        }, () => {});
        pending.add(cancel);
      });
    },
    /** Cierra la partida ('playing' → 'ended'): lo puede hacer cualquiera de los cuatro. */
    async setEnded() { await S.update(fb.ref(`${base}/meta`), { status: 'ended' }); },
    /** conn/$uid = { online } con paso automático a offline al desconectar. */
    trackConnection() {
      if (connOff) return connOff;
      const r = fb.ref(`${base}/conn/${me}`);
      const off = fb.onConnected((on) => {
        if (!on) return;
        S.onDisconnect(r).set({ online: false, at: S.serverTimestamp() }).catch(() => {});
        S.set(r, { online: true, at: S.serverTimestamp() }).catch(() => {});
      });
      offs.push(off);
      connOff = off;
      return off;
    },
    /**
     * ¿Llego de verdad al servidor? Reescribe conn/$yo y espera a que el servidor lo confirme (sin red, la promesa no termina:
     * quien llama le pone un límite). Antes de dar de baja a nadie: una conexión «de mentira» no reclama (ARCHITECTURE §4.4).
     */
    async ping() { await S.set(fb.ref(`${base}/conn/${me}`), { online: true, at: S.serverTimestamp() }); return true; },
    async writeResult({ winner, reason, tick, hash }) {
      await S.set(fb.ref(`${base}/result/${me}`), { w: winner == null ? -1 : winner, r: String(reason || '').slice(0, 20), t: tick | 0, h: String(hash || '') });
    },
    watchResults(fn) { const off = S.onValue(fb.ref(`${base}/result`), (s) => fn(s.val() || {}), () => {}); offs.push(off); return off; },
    /**
     * Da de baja a un jugador que ha dejado de latir. Lee su último ack y escribe out/$uid con ESOS t y n (transacción: solo si
     * no existe). → { out } (escrita ahora o ya estaba: el contenido es el mismo la escriba quien la escriba) |
     * { denied: true } (el servidor dice que sigue latiendo, o su ack cambió mientras tanto: se puede reintentar).
     */
    async claimOut(uid) {
      if (!seats.includes(uid) || uid === me) return { denied: true };
      let ack = null;
      try { ack = await readOnce(fb, `${base}/ack/${uid}`); } catch (e) { if (isDenied(e)) return { denied: true }; throw e; }
      const t = Number(ack?.t) || 0; const n = Number(ack?.n) || 0;
      try {
        const res = await S.runTransaction(fb.ref(`${base}/out/${uid}`), (cur) => (cur ? undefined : { by: me, t, n, at: S.serverTimestamp() }), { applyLocally: false });
        const v = res.snapshot.val();
        return v ? { out: v, committed: !!res.committed } : { denied: true };
      } catch (e) {
        if (isDenied(e)) return { denied: true };
        throw e;
      }
    },
    /** Bajas de la sala: fn(uid, { by, t, n, at }) por cada una (las que ya había y las nuevas). */
    watchOut(fn) {
      const off = S.onChildAdded(fb.ref(`${base}/out`), (s) => { const v = s.val(); if (v) fn(s.key, v); }, () => {});
      offs.push(off);
      return off;
    },
    /** Todo lo de la sala (reincorporación). */
    async load() { return (await readOnce(fb, base)) || null; },
    async leave() {
      for (const c of [...pending]) { try { c(); } catch { /* nada */ } }
      for (const off of offs.splice(0)) { try { off(); } catch { /* nada */ } }
      connOff = null;
      try { await S.onDisconnect(fb.ref(`${base}/conn/${me}`)).cancel(); } catch { /* nada */ }
      try { await S.set(fb.ref(`${base}/conn/${me}`), { online: false, at: S.serverTimestamp() }); } catch { /* nada */ }
    },
  };
  return R;
}

/** Setup del combate (duoSetup.js) a partir de meta + players de la sala: idéntico en los CUATRO clientes. Puro. */
export function duoSetupFromRoom(meta, players) {
  const pick = (uid) => {
    const x = players?.[uid] || {};
    return { nick: x.nick, deck: Array.isArray(x.deck) ? x.deck : Object.values(x.deck || {}), towerTroopId: x.towerTroopId || null };
  };
  return { seed: meta.seed, level: meta.level, arenaId: meta.arenaId || null, seats: duoSeatUids(meta).map(pick) };
}

/** Fichas de los cuatro para la pantalla (apodo, avatar, copas 2 vs 2, aspecto de torre), en orden de asiento. Puro. */
export function duoPlayersInfo(meta, players) {
  return duoSeatUids(meta).map((uid, seat) => {
    const x = players?.[uid] || {};
    return { uid, seat, side: seat < 2 ? 0 : 1, nick: typeof x.nick === 'string' ? x.nick : null, avatar: x.avatar || null,
      trophies: Number.isFinite(x.trophies) ? x.trophies : null, towerSkin: x.cosmetics?.towerSkin || null };
  });
}
