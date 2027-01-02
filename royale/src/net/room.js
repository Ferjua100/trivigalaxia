// Sala de una partida online (design/online/ARCHITECTURE.md §4). La crea el anfitrión (uid más bajo = bando 0).
//   /rooms/$code/$room
//     createdAt
//     meta        { mode, host, guest, seed, level, arenaId, stadiumId, protocol, v, status, startAt, friendly?, war?, draft?, lg? }
//                 lg: 1 | 2 = partida de COMPETITIVO ONLINE (design/competitive_online): 1 = por liga (cuenta para la Liga
//                 Online), 2 = amistosa de Competitivo (no cuenta). Siempre clásica a nivel 9, con las reglas de batalla del
//                 Competitivo. Se fija al crear la sala y no cambia; las reglas solo la aceptan con un reto de Competitivo con
//                 ese mismo tipo o (lg 1) con una pareja de la cola leagueQueue. Nunca lleva friendly/war/ev/draft.
//                 draft: true = partida de ELECCIÓN (design/draft): los mazos salen de meta.seed + draft/$uid (bits 0/1) y se
//                 IGNORA players/$uid/deck. Siempre sin trofeos. Se fija al crear la sala y no cambia; las reglas solo la
//                 aceptan con un reto de Elección (entonces también friendly) o con una pareja de la cola draftQueue.
//                 ev: <clave> = partida del DESAFÍO ONLINE de un evento (nivel 9, sin trofeos). Se fija al crear la sala y no
//                 cambia; las reglas solo la aceptan si viene de la cola de ese desafío (eventQueue).
//                 war: true = batalla de GUERRA DE CLANES (niveles reales de cada jugador; players/$uid lleva lv y tl). Se
//                 fija al crear la sala y no cambia; las reglas solo la aceptan si viene del emparejamiento de guerra.
//                 friendly: true = partida Amistosa (sin trofeos ni premios). Se fija al crear la sala y no cambia nunca; las
//                 reglas solo la dejan crear si hay un reto amistoso con esta sala (y obligan a crearla amistosa si lo hay).
//     players/$uid { side, nick, avatar, deck, towerTroopId, trophies, startElixir, cosmetics, ready, lv?, tl? }
//                 lv = [8 niveles de carta, en el orden de deck] y tl = nivel de torre: SOLO en salas de guerra.
//     draft/$uid  { '0'..'3': 0|1, q?: true }  elecciones de la fase de Elección (una vez cada una, antes de 'playing').
//     cmds/$uid/$n · ack/$uid · sum/$uid · resync/$uid · snap · conn/$uid · result/$uid
//     forfeit     { by, loser, at }  victoria por abandono: se escribe UNA vez (transacción) y manda sobre todo lo demás.
//                 Las reglas solo la aceptan si el perdedor lleva más de 15 s sin latir (ack/$loser/at): así quien se queda
//                 sin red no puede «ganar» al volver, aunque su propio reloj diga que el rival tampoco contestaba.
// status: setup → warmup (Touchdown) → playing → ended.
import { readOnce } from './firebaseClient.js';
import { PROTOCOL } from './protocol.js';

export const ROOM_STATUSES = ['setup', 'warmup', 'playing', 'ended'];

function randomSeed() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) { const a = new Uint32Array(1); c.getRandomValues(a); return a[0] >>> 1; }
  return Math.floor(Math.random() * 2147483647);
}

const roomPath = (code, room) => `rooms/${code}/${room}`;

/** Anfitrión: crea la sala y su entrada en el índice (para la limpieza). */
export async function createRoom(fb, { code, match, mode, level = 9, arenaId = null, stadiumId = null, v = '', seed = null, friendly = false, war = false, ev = null, draft = false, league = 0 }) {
  const S = fb.sdk;
  if (match.host !== fb.uid) throw new Error('solo el anfitrión crea la sala');
  const meta = { mode, host: match.host, guest: match.guest, seed: Number.isInteger(seed) ? seed : randomSeed(), level, protocol: PROTOCOL, v,
    status: mode === 'touchdown' ? 'warmup' : 'setup', startAt: 0 };
  if (arenaId) meta.arenaId = arenaId;
  if (stadiumId) meta.stadiumId = stadiumId;
  if (friendly) meta.friendly = true;
  if (war) meta.war = true;
  if (ev) meta.ev = ev;
  if (draft) meta.draft = true;
  if (league === 1 || league === 2) meta.lg = league;
  await S.set(fb.ref(roomPath(code, match.room)), { createdAt: S.serverTimestamp(), meta });
  await S.set(fb.ref(`roomIndex/${code}/${match.room}`), S.serverTimestamp());
  return meta;
}

/** ¿Es amistosa la sala? (solo cuenta el valor true que escribió el anfitrión al crearla). Puro. */
export const isFriendlyMeta = (meta) => meta?.friendly === true;
/** ¿Es una sala de guerra de clanes? (solo el valor true que escribió el anfitrión al crearla). Puro. */
export const isWarMeta = (meta) => meta?.war === true;

/** ¿Es una sala de ELECCIÓN? (solo el valor true que escribió el anfitrión al crearla). Siempre sin trofeos. Puro. */
export const isDraftMeta = (meta) => meta?.draft === true;

/**
 * Tipo de sala de COMPETITIVO ONLINE: 1 = por liga, 2 = amistosa de Competitivo, 0 = no es de Competitivo (también si la sala
 * lleva además una marca de guerra, desafío, Elección o amistosa normal: eso no es una sala de liga válida). Puro.
 */
export const leagueKind = (meta) => ((meta?.lg === 1 || meta?.lg === 2) && meta.war !== true && !isEventMeta(meta) && meta.draft !== true && meta.friendly !== true ? meta.lg : 0);

/** ¿Es una sala del DESAFÍO ONLINE de un evento? (meta.ev = clave del desafío, fijada por el anfitrión al crearla). Puro. */
export const isEventMeta = (meta) => typeof meta?.ev === 'string' && meta.ev.length > 0;
/** Clave del desafío de la sala (o null). Puro. */
export const eventKeyOf = (meta) => (isEventMeta(meta) ? meta.ev : null);

/**
 * Comprobación del invitado (pura): la sala tiene que ser la que espera, con el nivel justo, su modalidad y el MISMO tipo
 * de partida (Amistosa o con trofeos). Así un anfitrión modificado no puede convertir una amistosa en una por trofeos ni al
 * revés. → null si vale, o el motivo.
 */
export function roomMetaProblem(meta, { level, mode, friendly = false, war = false, ev = null, draft = false, league = 0 }) {
  if (!meta) return 'sin sala';
  if (meta.level !== level) return 'nivel';
  if (meta.mode !== mode) return 'modalidad';
  if (isFriendlyMeta(meta) !== !!friendly) return 'tipo de partida';
  if (isWarMeta(meta) !== !!war) return 'tipo de partida';
  if (eventKeyOf(meta) !== (ev || null)) return 'tipo de partida';
  if (isDraftMeta(meta) !== !!draft) return 'tipo de partida';
  // Competitivo Online: el tipo (por liga / amistosa de Competitivo / ninguno) tiene que ser el acordado; una sala con `lg`
  // mal formado o mezclado con otra marca tampoco vale.
  if (leagueKind(meta) !== (league === 1 || league === 2 ? league : 0) || (meta.lg != null && !leagueKind(meta))) return 'tipo de partida';
  return null;
}

/** Espera a que exista la sala (invitado). Devuelve meta o null si no aparece a tiempo. */
export function waitRoomMeta(fb, code, room, timeoutMs = 10000) {
  const S = fb.sdk;
  return new Promise((resolve) => {
    let done = false; let off = null;
    const finish = (v) => { if (done) return; done = true; clearTimeout(t); off?.(); resolve(v); };
    const t = setTimeout(() => finish(null), timeoutMs);
    // Hasta que el anfitrión la crea, leer la sala da «permiso denegado» (no somos participantes aún): se reintenta.
    const tryRead = () => {
      if (done) return;
      off = S.onValue(fb.ref(`${roomPath(code, room)}/meta`), (snap) => { if (snap.val()) finish(snap.val()); },
        () => { off = null; setTimeout(tryRead, 400); });
    };
    tryRead();
  });
}

/**
 * Objeto de sala para un participante. info = { code, room, meta }.
 * Expone: mySide, rivalUid, publishPlayer(data), setReady(), watchPlayers(fn), watchMeta(fn), startWhenReady({ countdownMs }),
 * trackConnection(), writeResult(r), watchResults(fn), setStatus(s), load(), paths.
 * Elección: writeDraftPick(i, bit), quitDraft(), watchDraft(fn), watchConn(fn), createdAt().
 */
export function openRoom(fb, { code, room, meta }) {
  const S = fb.sdk;
  const base = roomPath(code, room);
  const me = fb.uid;
  const isHost = meta.host === me;
  if (!isHost && meta.guest !== me) throw new Error('no participas en esta sala');
  const rivalUid = isHost ? meta.guest : meta.host;
  const offs = [];
  const pending = new Set();   // esperas en marcha (startWhenReady / waitPlaying): leave() las cancela
  let connOff = null;
  const R = {
    code, room, meta, isHost, rivalUid, uid: me,
    mySide: isHost ? 0 : 1,
    path: (p = '') => (p ? `${base}/${p}` : base),
    async publishPlayer(data) {
      const p = { side: isHost ? 0 : 1, nick: data.nick, deck: data.deck, ready: !!data.ready };
      if (data.avatar) p.avatar = data.avatar;
      if (data.towerTroopId) p.towerTroopId = data.towerTroopId;
      if (Number.isFinite(data.trophies)) p.trophies = data.trophies;
      if (Number.isFinite(data.startElixir)) p.startElixir = data.startElixir;
      if (data.cosmetics) p.cosmetics = data.cosmetics;
      // Guerra de clanes: niveles reales (las reglas exigen 8 enteros 1..12 y un nivel de torre 1..12).
      if (Array.isArray(data.lv)) p.lv = data.lv.slice(0, 8);
      if (Number.isFinite(data.tl)) p.tl = data.tl;
      await S.set(fb.ref(`${base}/players/${me}`), p);
    },
    async setReady(extra = {}) { await S.update(fb.ref(`${base}/players/${me}`), { ...extra, ready: true }); },
    watchPlayers(fn) { const off = S.onValue(fb.ref(`${base}/players`), (s) => fn(s.val() || {})); offs.push(off); return off; },
    watchMeta(fn) { const off = S.onValue(fb.ref(`${base}/meta`), (s) => { if (s.val()) { R.meta = s.val(); fn(R.meta); } }); offs.push(off); return off; },
    /**
     * Anfitrión: cuando los dos están listos (o pasa maxWaitMs), status 'playing' y hora de inicio (servidor) + cuenta atrás.
     * requireBoth (Elección): si pasa maxWaitMs y el invitado no ha dicho «listo», NO se empieza (→ null): en Elección el mazo
     * publicado no cuenta, así que nada más impediría una batalla contra nadie. leave() cancela la espera (→ null).
     */
    startWhenReady({ countdownMs = 3000, maxWaitMs = 45000, requireBoth = false } = {}) {
      if (!isHost) return Promise.resolve(null);
      return new Promise((resolve) => {
        let done = false; let bothReady = false;
        const stop = () => { clearTimeout(t); off(); pending.delete(cancel); };
        const cancel = () => { if (done) return; done = true; stop(); resolve(null); };
        const go = async () => {
          if (done) return;
          if (requireBoth && !bothReady) { cancel(); return; }
          done = true; stop();
          const startAt = fb.serverNow() + countdownMs;
          try { await S.update(fb.ref(`${base}/meta`), { status: 'playing', startAt }); resolve(startAt); } catch { resolve(null); }   // [web] ya no se podía empezar
        };
        const t = setTimeout(go, maxWaitMs);
        const off = S.onValue(fb.ref(`${base}/players`), (s) => {
          const ps = s.val() || {};
          if (ps[meta.host]?.ready && ps[meta.guest]?.ready) { bothReady = true; go(); }
        });
        pending.add(cancel);
      });
    },
    /**
     * Espera a status 'playing' (invitado y anfitrión): devuelve { meta, players, draft }. leave() la cancela (rechaza con
     * code 'left'). Elección: si las elecciones no se pueden leer (corte de red justo al empezar) se reintenta y, si sigue
     * fallando, se RECHAZA (code 'draft-read'): seguir con «nadie eligió nada» daría otros mazos que los del rival.
     */
    waitPlaying(timeoutMs = 60000, { readTries = 3, readGapMs = 500 } = {}) {
      return new Promise((resolve, reject) => {
        let done = false;
        const fail = (msg, code) => { if (done) return; done = true; clearTimeout(t); off(); pending.delete(cancel); const e = new Error(msg); e.code = code; reject(e); };
        const cancel = () => fail('sala abandonada', 'left');
        const t = setTimeout(() => fail('timeout', 'timeout'), timeoutMs);
        const off = S.onValue(fb.ref(`${base}/meta`), async (s) => {
          const m = s.val();
          if (!done && m?.status === 'ended') { fail('la sala se ha cerrado', 'not-ready'); return; }   // [web] el servidor la cierra si el otro se ha ido
          if (done || !m || m.status !== 'playing' || !m.startAt) return;
          done = true; clearTimeout(t); off(); pending.delete(cancel);
          R.meta = m;
          try {
            const players = (await readOnce(fb, `${base}/players`)) || {};
            // Elección: las elecciones se leen DESPUÉS de ver 'playing' (las reglas ya no dejan escribirlas): los dos leen lo mismo.
            let draft = null;
            if (isDraftMeta(m)) {
              let err = null;
              for (let i = 0; i < Math.max(1, readTries); i++) {
                try { draft = (await readOnce(fb, `${base}/draft`)) || {}; err = null; break; } catch (e) { err = e; draft = null; }
                if (i < readTries - 1) await new Promise((r) => setTimeout(r, readGapMs));
              }
              if (err) { const e = new Error('no se pudieron leer las elecciones'); e.code = 'draft-read'; throw e; }
            }
            resolve({ meta: m, players, draft });
          } catch (e) { reject(e); }
        });
        pending.add(cancel);
      });
    },
    async setStatus(status) { if (isHost) await S.update(fb.ref(`${base}/meta`), { status }); },
    /** conn/$uid = { online } con borrado automático a offline al desconectar. */
    trackConnection() {
      if (connOff) return connOff;   // idempotente: la Elección ya la pone en marcha antes de la partida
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
    // ---- Elección (design/draft/ARCHITECTURE.md §4): solo viajan bits; cada uno se escribe una vez.
    /** Mi elección en MI pareja i (0..3): bit 0 = la primera carta, 1 = la segunda. */
    async writeDraftPick(i, bit) {
      if (!Number.isInteger(i) || i < 0 || i > 3 || (bit !== 0 && bit !== 1)) throw new Error('elección no válida');
      await S.set(fb.ref(`${base}/draft/${me}/${i}`), bit);
    },
    /** Salgo de la elección: el rival lo ve al momento. */
    async quitDraft() { await S.set(fb.ref(`${base}/draft/${me}/q`), true); },
    /** Todo el nodo draft: fn({ [uid]: { '0': b, …, q? } }). */
    watchDraft(fn) { const off = S.onValue(fb.ref(`${base}/draft`), (s) => fn(s.val() || {}), () => {}); offs.push(off); return off; },
    /** Conexión de los dos: fn({ [uid]: { online, at } }). */
    watchConn(fn) { const off = S.onValue(fb.ref(`${base}/conn`), (s) => fn(s.val() || {}), () => {}); offs.push(off); return off; },
    /** Hora del servidor a la que se creó la sala (o null): ancla común del reloj de la elección. */
    async createdAt() { const n = Number(await readOnce(fb, `${base}/createdAt`).catch(() => null)); return Number.isFinite(n) && n > 0 ? n : null; },
    async writeResult({ winner, reason, tick, hash }) {
      await S.set(fb.ref(`${base}/result/${me}`), { w: winner == null ? -1 : winner, r: String(reason || ''), t: tick | 0, h: String(hash || '') });
    },
    /**
     * Reclama la victoria por abandono del rival. → { committed: true } | { existing: {by, loser} } (ya había una) |
     * lanza (permiso denegado: el rival sigue latiendo según el servidor). Sin red, la promesa espera a reconectar.
     */
    /** ¿Llego de verdad al servidor? Reescribe conn/$yo y espera la confirmación (sin red no termina: quien llama le pone límite). */
    async ping() { await S.set(fb.ref(`${base}/conn/${me}`), { online: true, at: S.serverTimestamp() }); return true; },
    async claimForfeit() {
      const res = await S.runTransaction(fb.ref(`${base}/forfeit`), (cur) => (cur ? undefined : { by: me, loser: rivalUid, at: S.serverTimestamp() }), { applyLocally: false });
      const v = res.snapshot.val();
      if (res.committed && v?.by === me) return { committed: true, forfeit: v };
      return { existing: v || null };
    },
    watchForfeit(fn) { const off = S.onValue(fb.ref(`${base}/forfeit`), (s) => { const v = s.val(); if (v) fn(v); }, () => {}); offs.push(off); return off; },
    watchResults(fn) { const off = S.onValue(fb.ref(`${base}/result`), (s) => fn(s.val() || {})); offs.push(off); return off; },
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

/**
 * Setup del combate (onlineSetup.js) a partir de meta + players de la sala: idéntico en los dos clientes.
 * draft = nodo rooms/…/draft (solo salas de Elección): setup.draft.picks = [del anfitrión, del invitado] tal como están en la
 * sala (onlineSetup las sanea igual en los dos clientes con normalizePicks).
 */
export function setupFromRoom(meta, players, draft = null) {
  const p = (uid) => players?.[uid] || {};
  const pick = (x) => ({ nick: x.nick, deck: Array.isArray(x.deck) ? x.deck : Object.values(x.deck || {}), towerTroopId: x.towerTroopId || null,
    startElixir: Number.isFinite(x.startElixir) ? x.startElixir : null });
  const setup = { mode: meta.mode, seed: meta.seed, level: meta.level, arenaId: meta.arenaId || null, stadiumId: meta.stadiumId || null,
    players: [pick(p(meta.host)), pick(p(meta.guest))] };
  // Guerra de clanes: cada jugador lleva sus niveles tal como están en la sala (onlineSetup.sanitizeWarLevels los acota).
  if (isWarMeta(meta)) {
    setup.war = true;
    [meta.host, meta.guest].forEach((uid, i) => { setup.players[i].lv = p(uid).lv ?? null; setup.players[i].tl = p(uid).tl ?? null; });
  }
  // read = false: el nodo draft no llegó (fallo de lectura); onlineSetupProblem lo rechaza en vez de inventar las 8 elecciones.
  // Competitivo Online: reglas de batalla del Competitivo (onlineSetup las pone solo si setup.league existe).
  if (leagueKind(meta)) setup.league = leagueKind(meta);
  if (isDraftMeta(meta)) setup.draft = { picks: [draft?.[meta.host] ?? null, draft?.[meta.guest] ?? null], ...(draft == null ? { read: false } : {}) };
  return setup;
}
