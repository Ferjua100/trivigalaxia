// Lockstep por comandos (design/online/ARCHITECTURE.md §6 y §7.4). Independiente del transporte (Firebase o local) y del DOM:
// se prueba en Node con LocalTransport.
//
// Idea: los dos clientes ejecutan el MISMO motor con la MISMA semilla. Solo viajan los comandos (desplegar, poder, emote,
// bonus de energía, rendición). Cada comando se programa para el tick actual + D (retraso de entrada). Un cliente solo
// simula el tick T cuando tiene la confirmación («ack») del rival para T y todos sus comandos hasta ese ack; si no, espera
// («Esperando al rival...»). Cada `checksumEveryTicks` ticks se intercambia una suma de control; si no coinciden, el
// anfitrión (uid más bajo = bando 0) envía una instantánea completa y los dos la restauran desde el mismo texto.
//
// Transporte (interfaz mínima): post(kind, data) y on(kind, fn) → off, con kind:
//   'cmd'    { n, t, k, p }        comando propio (append-only; el receptor los ordena por n)
//   'ack'    { t, n }              «todos mis comandos con tick ≤ t están entre mis n primeros» (se sobrescribe)
//   'sum'    { t, h, e }           suma de control del tick t (e = época: id de la última instantánea aplicada)
//   'snap'   { id, t, h, d }       instantánea (solo el anfitrión; d = JSON)
//   'resync' { t }                 el invitado pide una instantánea
//   'conn'   { online: bool }      (solo recepción) conexión del rival
// Los comandos se encolan en el motor justo antes de simular su tick, ordenados por (bando, n): así los dos clientes los
// aplican en el mismo orden aunque lleguen en momentos distintos.
import { STEP } from '../battle/battleEngine.js';
import { encodeCommand, decodeCommand, isWireCommand } from './protocol.js';
import { fnv32 } from '../battle/snapshot.js';

export const STEP_MS = STEP * 1000;
export const DEFAULT_LOCKSTEP = {
  inputDelayTicks: 8, minDelayTicks: 6, maxDelayTicks: 24, ackEveryTicks: 3, checksumEveryTicks: 60,
  waitingIndicatorMs: 300, maxCatchUpTicksPerFrame: 6, snapshotMinGapMs: 4000, disconnectMs: 20000,
  emoteCooldownMs: 3000, emoteMax: 12, adaptive: true, adaptWindowMs: 5000,
  // Latido: el ack se vuelve a publicar cada ackHeartbeatMs aunque no cambie (la sala guarda la hora del servidor). Va en
  // frame() (requestAnimationFrame): una pestaña congelada o sin red deja de latir y las reglas de la base de datos solo
  // dejan reclamar la victoria por abandono contra quien lleva más de 15 s sin latir (design/online/ARCHITECTURE.md §6.6).
  ackHeartbeatMs: 2000,
};

/**
 * @param {object} o
 *   engine, transport, mySide (0|1), isHost (bool; el anfitrión es el bando 0), cfg (DEFAULT_LOCKSTEP parcial),
 *   now() → ms, startAt (ms en el reloj de now(): el tick 0), initial { cmds: [[...], [...]], rivalAck, myAck, snap },
 *   onWaiting(bool), onDesync({t, mine, theirs}), onResynced({t, id}), onRivalGone({reason}), onEnd(result), onEmote(cmd),
 *   log(msg), guard(side, m, dec, list) → dec | null (filtro DETERMINISTA de comandos antes de meterlos en el motor:
 *   depende solo de la lista de comandos de ese bando, así los dos clientes deciden lo mismo; ver protocol.js)
 *
 * N PARES (2 vs 2, design/two_v_two/ARCHITECTURE.md §4.1). Opcional: sin `peers` todo es como siempre (dos pares, uno por bando).
 *   peers: [{ side, seat }, …] en orden de asiento (el índice es el «par») · me: mi índice
 *   El transporte llama a los oyentes con fn(datos, from) (from = índice del par que lo envió).
 *   initial { cmds: [por par], acks: [por par], myAck, outs: [{ peer, t, n }], snap }
 *   onPeerSilent({ peer, reason, waitedMs })  un par lleva disconnectMs sin contestar (en lugar de onRivalGone)
 *   onPeerLeft({ peer, why: 'leave'|'out', tick })  el asiento de ese par deja de contar
 *   onKicked()  a MÍ me han dado de baja (estuve sin red demasiado tiempo)
 *   onWaiting(bool, { peers: [índices a los que se espera] })
 * Un par deja de ser necesario de dos formas, y las dos caen en el MISMO tick en todos los clientes:
 *   - salida voluntaria: su comando «s» (en el motor con asientos es «salir»); desde ese tick ya no se esperan sus acks;
 *   - baja por caída: peerOut(par, { t, n }) con su ÚLTIMO ack (lo congela el servidor): valen sus n primeros comandos y el
 *     asiento se desactiva al empezar el tick t + 1 (nadie ha simulado más allá de t: hacía falta su ack).
 */
export function createLockstepDriver(o) {
  const { engine, transport } = o;
  const multi = Array.isArray(o.peers) && o.peers.length >= 2;
  const peers = multi ? o.peers.map((p) => ({ side: p?.side === 1 ? 1 : 0, ...(Number.isInteger(p?.seat) ? { seat: p.seat } : {}) })) : [{ side: 0 }, { side: 1 }];
  const N = peers.length;
  const me = multi ? Math.max(0, Math.min(N - 1, o.me | 0)) : (o.mySide === 1 ? 1 : 0);
  const others = peers.map((_, i) => i).filter((i) => i !== me);
  const hasSeat = (i) => Number.isInteger(peers[i].seat);
  const isHost = multi ? me === 0 : (o.isHost ?? me === 0);
  const cfg = { ...DEFAULT_LOCKSTEP, ...(o.cfg || {}) };
  const now = o.now || (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const log = o.log || (() => {});
  let startAt = o.startAt ?? now();
  let D = Math.max(1, Math.round(cfg.inputDelayTicks));

  // Comandos de cada par por n (mensajes de la red) y cuántos hay seguidos desde 0.
  const cmds = peers.map(() => []);
  const contiguous = peers.map(() => 0);
  const feedPtr = peers.map(() => 0);   // siguiente comando (por n) aún no metido en el motor
  const acks = peers.map(() => ({ t: 0, n: 0 }));
  // Estado de cada par: 'active' → 'leaving' (hay baja acordada, falta llegar a su tick) → 'gone' (su asiento ya no juega).
  const status = peers.map(() => 'active');
  const outs = peers.map(() => null);   // baja acordada { t, n } (último ack del par)
  let lastAck = { t: 0, n: 0 };      // último ack propio publicado
  let lastCmdT = 0;                  // tick del último comando propio
  let mySent = 0;
  let lastAckTick = -1;
  let lastAckPostAt = -Infinity;    // hora (now()) del último ack publicado: latido
  const myHashes = new Map();        // t → { h, e }
  const sums = peers.map(() => new Map());   // por par: t → { h, e }
  let epoch = 0;                     // id de la última instantánea aplicada
  let restoredAt = 0;                // tick de esa instantánea: los comandos con t ≤ restoredAt ya están dentro
  let snapId = 0; let lastSnapAt = -Infinity; let pendingResync = false;
  let heldSnap = null;               // instantánea de un par que AÚN no es la autoridad según este cliente
  let waitingSince = null; let waitingShown = false; let waitingKey = '';
  const online = peers.map(() => true); const offlineSince = peers.map(() => null);
  const blockSince = peers.map(() => null); const silentFired = peers.map(() => false);
  let ended = false; let stopped = false;
  let left = false;                  // 2 vs 2: ya he enviado mi «salir»: no envío nada más
  const stats = { desyncs: 0, resyncs: 0, waitingMs: 0, snapshotsSent: 0, lateCommands: 0, maxD: D, minD: D };
  // Ventana para el retraso adaptativo.
  let windowStart = now(); let windowWait = 0; let lastWaitAt = now();
  let emoteLast = -Infinity; let emoteCount = 0;
  const offs = [];
  /** Par de un mensaje recibido: con dos pares siempre es «el otro». */
  const fromOf = (from) => (multi ? (Number.isInteger(from) && from >= 0 && from < N && from !== me ? from : -1) : 1 - me);
  /** Quién envía las instantáneas: con dos pares, el anfitrión; con N, el par activo de índice más bajo. */
  function authority() {
    if (!multi) return isHost ? me : 1 - me;
    return -1;   // [web] de dos contra dos, tampoco: la partida buena la manda el servidor
    for (let i = 0; i < N; i++) if (status[i] === 'active') return i;
    return me;
  }

  // ---------------------------------------------------------------- recepción
  function addCmd(i, m) {
    if (i < 0) return;
    if (!isWireCommand(m)) { log(`comando no válido ${JSON.stringify(m)}`); return; }
    // Comando huérfano de un par dado de baja (llegó al servidor sin su ack): nadie lo aplica.
    if (i !== me && outs[i] && m.n >= outs[i].n) return;
    const list = cmds[i];
    if (list[m.n]) return;   // repetido (reconexión): ya lo tenemos
    list[m.n] = { n: m.n, t: m.t, k: m.k, p: m.p || {} };
    while (list[contiguous[i]]) contiguous[i]++;
    // Un comando del rival para un tick ya simulado es una violación del protocolo: se trata como desincronización.
    if (i !== me && status[i] !== 'gone' && m.n >= feedPtr[i] && m.t <= engine.state.tick && m.t > restoredAt && !ended) {
      stats.lateCommands++;
      log(`comando tardío del rival n=${m.n} t=${m.t} (tick ${engine.state.tick})`);
      desync(engine.state.tick, 'late');
    }
  }
  function onPeerAck(i, a) {
    if (i < 0 || outs[i]) return;
    if (!a || !Number.isFinite(a.t) || !Number.isFinite(a.n)) return;
    const cur = acks[i];
    if (a.t > cur.t || a.n > cur.n) acks[i] = { t: Math.max(cur.t, a.t), n: Math.max(cur.n, a.n) };
  }
  function onPeerSum(i, s) {
    if (i < 0) return;
    if (!s || !Number.isFinite(s.t) || typeof s.h !== 'string') return;
    sums[i].set(s.t, { h: s.h, e: s.e | 0 });
    trim(sums[i], 12);
    compare(s.t);
  }
  function trim(map, keep) { while (map.size > keep) map.delete(map.keys().next().value); }

  if (o.initial) {
    for (let i = 0; i < N; i++) for (const m of o.initial.cmds?.[i] || []) if (m) addCmd(i, m);
    if (multi) { for (const i of others) if (o.initial.acks?.[i]) onPeerAck(i, o.initial.acks[i]); }
    else if (o.initial.rivalAck) onPeerAck(1 - me, o.initial.rivalAck);
    const ma = o.initial.myAck;
    if (ma && Number.isFinite(ma.t)) lastAck = { t: ma.t, n: ma.n | 0 };
    mySent = contiguous[me];
    const mine = cmds[me];
    lastCmdT = mine.length ? Math.max(...mine.filter(Boolean).map((c) => c.t)) : 0;
    if (multi) for (const x of o.initial.outs || []) if (x && x.peer !== me) setOut(x.peer, x);
    if (o.initial.snap) applySnapshot(o.initial.snap, { silent: true });
  }

  offs.push(transport.on('cmd', (m, from) => addCmd(fromOf(from), m)));
  offs.push(transport.on('ack', (a, from) => onPeerAck(fromOf(from), a)));
  offs.push(transport.on('sum', (s, from) => onPeerSum(fromOf(from), s)));
  offs.push(transport.on('conn', (c, from) => {
    const i = fromOf(from);
    if (i < 0) return;
    const on = c ? c.online !== false : false;
    if (on === online[i]) return;
    online[i] = on; offlineSince[i] = on ? null : now();
  }));
  if (multi || isHost) offs.push(transport.on('resync', (r) => { if (r) { pendingResync = true; log(`piden instantánea (t=${r.t})`); } }));
  if (multi || !isHost) offs.push(transport.on('snap', onSnap));

  function onSnap(s) {
    if (!s || !(s.id > epoch)) return;
    // Con N pares solo vale la instantánea de la autoridad (o de una anterior). La de un par que este cliente aún no ve como
    // autoridad se guarda: valdrá en cuanto aquí se sepa que los de índice más bajo ya no juegan.
    if (multi && Number.isInteger(s.by) && s.by !== me && s.by > authority()) { heldSnap = s; return; }
    applySnapshot(s);
  }
  function tryHeldSnap() {
    if (!heldSnap) return;
    const s = heldSnap;
    if (!(s.id > epoch)) { heldSnap = null; return; }
    if (s.by > authority()) return;
    heldSnap = null;
    applySnapshot(s);
  }

  // ---------------------------------------------------------------- envío
  function publishAck(force = false) {
    if (stopped) return;
    const t = Math.max(lastAck.t, engine.state.tick + D - 1, lastCmdT);
    const n = mySent;
    if (!force && t === lastAck.t && n === lastAck.n) return;
    lastAck = { t, n };
    lastAckTick = engine.state.tick;
    lastAckPostAt = now();
    transport.post('ack', { t, n });
  }

  /** Entrada local (HUD / pregunta de mates): devuelve el mensaje enviado o null. */
  function issue(type, payload = {}) {
    if (stopped || ended || engine.state.ended || left || status[me] !== 'active') return null;
    if (type === 'emote') {
      const tnow = now();
      if (tnow - emoteLast < cfg.emoteCooldownMs || emoteCount >= cfg.emoteMax) return null;
      emoteLast = tnow; emoteCount++;
    }
    const enc = encodeCommand(type, payload);
    if (!enc) return null;
    const t = Math.max(engine.state.tick + D, lastAck.t + 1, lastCmdT);
    const m = { n: mySent, t, k: enc.k, p: enc.p };
    addCmd(me, m);
    mySent = contiguous[me];
    lastCmdT = t;
    if (type === 'surrender' && hasSeat(me)) left = true;
    transport.post('cmd', m);
    publishAck(true);
    return m;
  }

  // ---------------------------------------------------------------- pares que dejan de contar
  function markGone(i, why, tick, silent = false) {
    if (status[i] === 'gone') return;
    status[i] = 'gone'; blockSince[i] = null;
    log(`el par ${i} deja la partida (${why}) en t=${tick}`);
    if (!silent) { try { o.onPeerLeft?.({ peer: i, why, tick }); } catch (e) { log(`onPeerLeft: ${e?.message || e}`); } }
  }
  function setOut(i, x) {
    if (!multi || !Number.isInteger(i) || i < 0 || i >= N || outs[i]) return false;
    if (!x || !Number.isFinite(Number(x.t)) || !Number.isFinite(Number(x.n))) return false;
    outs[i] = { t: Math.max(0, Math.floor(Number(x.t))), n: Math.max(0, Math.floor(Number(x.n))) };
    blockSince[i] = null;
    if (status[i] === 'active') status[i] = 'leaving';
    return true;
  }
  /** Tras restaurar una instantánea: el estado de cada par sale del motor (asiento activo o no) y de las bajas conocidas. */
  function syncStatus(silent) {
    const seats = engine.state.seats;
    if (!multi || !Array.isArray(seats)) return;
    for (let i = 0; i < N; i++) {
      if (!hasSeat(i)) continue;
      const s = seats[peers[i].seat];
      if (s && s.active === false) markGone(i, s.leftWhy === 'out' ? 'out' : 'leave', s.leftAt ?? engine.state.tick, silent);
      else status[i] = outs[i] ? 'leaving' : 'active';
    }
  }

  // ---------------------------------------------------------------- simulación
  /** Pares que impiden simular el tick T (vacío = se puede). */
  function blockers(T) {
    const out = [];
    for (const i of others) {
      if (status[i] === 'gone') continue;
      if (status[i] === 'leaving') { if (contiguous[i] < outs[i].n) out.push(i); continue; }
      if (!(acks[i].t >= T && contiguous[i] >= acks[i].n)) out.push(i);
    }
    return out;
  }
  function canStep(T) {
    for (const i of others) {
      if (status[i] === 'gone') continue;
      if (status[i] === 'leaving') { if (contiguous[i] < outs[i].n) return false; continue; }
      if (!(acks[i].t >= T && contiguous[i] >= acks[i].n)) return false;
    }
    return true;
  }
  function feed(T) {
    for (let i = 0; i < N; i++) {
      if (status[i] === 'gone') continue;
      const list = cmds[i];
      const side = peers[i].side;
      const limit = outs[i] ? Math.min(contiguous[i], outs[i].n) : contiguous[i];
      while (feedPtr[i] < limit && list[feedPtr[i]].t <= T) {
        const m = list[feedPtr[i]++];
        if (m.t <= restoredAt) continue;   // ya incluido en la instantánea aplicada
        let dec = decodeCommand(m.k, m.p);
        if (dec && o.guard) dec = o.guard(side, m, dec, list);
        if (!dec) continue;
        if (hasSeat(i)) engine.enqueue({ tick: T, side, seat: peers[i].seat, type: dec.type, payload: dec.payload });
        else engine.enqueue({ tick: T, side, type: dec.type, payload: dec.payload });
        if (dec.type === 'emote' && i !== me) o.onEmote?.(dec, i);
        // 2 vs 2: «s» es salir de la partida. Desde este tick el par ya no cuenta (ni se esperan sus acks).
        if (dec.type === 'surrender' && hasSeat(i)) { markGone(i, 'leave', T); break; }
      }
      // Baja por caída: el asiento se desactiva al empezar el tick siguiente a su último ack (igual en todos los clientes).
      if (status[i] === 'leaving' && T > outs[i].t) {
        engine.enqueue({ tick: T, side, seat: peers[i].seat, type: 'leave', payload: { why: 'out' } });
        markGone(i, 'out', T);
      }
    }
  }
  function stepOne() {
    const T = engine.state.tick + 1;
    feed(T);
    engine.stepTick();
    if (engine.state.tick !== T) engine.state.tick = T;   // (no debería pasar: el motor siempre avanza uno)
    if (T % cfg.checksumEveryTicks === 0) {
      const h = engine.checksum();
      myHashes.set(T, { h, e: epoch });
      trim(myHashes, 12);
      transport.post('sum', { t: T, h, e: epoch });
      compare(T);
    }
    if (T - lastAckTick >= cfg.ackEveryTicks) publishAck();
    if (engine.state.ended && !ended) {
      ended = true;
      publishAck(true);
      o.onEnd?.(engine.state.result);
    }
  }

  // La autoridad compara con todos; los demás, con la autoridad (con dos pares es lo mismo: cada uno con el otro).
  function compare(t) {
    const a = myHashes.get(t);
    if (!a) return;
    const au = authority();
    for (const i of (au === me ? others : [au])) {
      if (status[i] !== 'active') continue;
      const b = sums[i].get(t);
      if (!b || a.e !== b.e || a.h === b.h) continue;
      desync(t, 'checksum', a.h, b.h);
      return;
    }
  }
  function desync(t, why, mine = null, theirs = null) {
    stats.desyncs++;
    o.onDesync?.({ t, why, mine, theirs });
    log(`desincronización en t=${t} (${why})`);
    if (authority() === me) pendingResync = true;
    else transport.post('resync', { t, at: now() });
  }

  // Autoridad: instantánea de AHORA (entre dos ticks) y restauración simétrica desde el mismo texto.
  function sendSnapshot() {
    if (authority() !== me || ended) return;
    const tnow = now();
    if (tnow - lastSnapAt < cfg.snapshotMinGapMs) return;
    pendingResync = false; lastSnapAt = tnow;
    const d = JSON.stringify(engine.snapshot());
    const snap = { id: Math.max(snapId, epoch) + 1, t: engine.state.tick, h: fnv32(d), d };
    if (multi) snap.by = me;
    snapId = snap.id;
    stats.snapshotsSent++;
    transport.post('snap', snap);
    applySnapshot(snap, { own: true });
  }

  function applySnapshot(s, { own = false, silent = false } = {}) {
    if (!s || typeof s.d !== 'string' || fnv32(s.d) !== s.h) { log('instantánea dañada: se ignora'); return false; }
    const G = engine.state.tick;
    engine.restore(JSON.parse(s.d));
    const S = engine.state.tick;
    epoch = s.id; snapId = Math.max(snapId, s.id); restoredAt = S;
    if (!own) pendingResync = false;
    syncStatus(silent);
    // Lo ya contenido en la instantánea no se vuelve a meter: punteros al primer comando con t > S.
    for (let i = 0; i < N; i++) {
      let k = 0;
      while (k < contiguous[i] && cmds[i][k].t <= S) k++;
      feedPtr[i] = k;
    }
    for (const k of [...myHashes.keys()]) if (k > S) myHashes.delete(k);
    ended = !!engine.state.ended;
    // Si este cliente iba por delante, vuelve a simular hasta donde estaba (tiene todos los comandos necesarios).
    if (!own) {
      let guard = 0;
      while (engine.state.tick < G && !engine.state.ended && canStep(engine.state.tick + 1) && guard++ < 100000) stepOne();
    }
    if (!own) stats.resyncs++;
    if (!silent) o.onResynced?.({ t: S, id: s.id, own });
    log(`instantánea ${s.id} aplicada en t=${S}${own ? ' (propia)' : ''}`);
    return true;
  }

  function adapt(tnow, waitedMs) {
    if (!cfg.adaptive) return;
    windowWait += waitedMs;
    if (waitedMs > 0) lastWaitAt = tnow;
    if (tnow - windowStart >= cfg.adaptWindowMs) {
      // Mucha espera (red lenta o con altibajos): el retraso sube deprisa (+2); algo de espera: +1.
      const frac = windowWait / (tnow - windowStart);
      if (frac > 0.15) D = Math.min(cfg.maxDelayTicks, D + 2);
      else if (frac > 0.05) D = Math.min(cfg.maxDelayTicks, D + 1);
      windowStart = tnow; windowWait = 0;
    }
    if (tnow - lastWaitAt >= 20000 && D > cfg.minDelayTicks) { D--; lastWaitAt = tnow; }
    stats.maxD = Math.max(stats.maxD, D); stats.minD = Math.min(stats.minD, D);
  }

  /** Llamar en cada fotograma (o en un bucle en los tests). Devuelve cuántos ticks se simularon. */
  function frame() {
    if (stopped) return 0;
    const tnow = now();
    if (heldSnap) tryHeldSnap();
    if (pendingResync && authority() === me) sendSnapshot();
    const beat = tnow - lastAckPostAt >= cfg.ackHeartbeatMs;
    if (ended) { publishAck(beat); return 0; }
    const target = Math.floor((tnow - startAt) / STEP_MS);
    // Muy atrasado (vuelta de segundo plano, reincorporación): se recupera más deprisa.
    const behind = target - engine.state.tick;
    let budget = behind > cfg.maxCatchUpTicksPerFrame * 20 ? Math.min(behind, 600) : cfg.maxCatchUpTicksPerFrame;
    let n = 0; let waiting = false;
    while (engine.state.tick < target && budget-- > 0 && !ended) {
      if (!canStep(engine.state.tick + 1)) { waiting = true; break; }
      stepOne(); n++;
    }
    if (!ended && engine.state.tick < target && n === 0 && !canStep(engine.state.tick + 1)) waiting = true;
    const blk = waiting ? blockers(engine.state.tick + 1) : [];
    let waited = 0;
    if (waiting) {
      if (waitingSince == null) waitingSince = tnow;
      const w = tnow - waitingSince;
      const key = blk.join(',');
      if (w >= cfg.waitingIndicatorMs && !waitingShown) { waitingShown = true; waitingKey = key; o.onWaiting?.(true, { peers: blk }); }
      else if (multi && waitingShown && key !== waitingKey) { waitingKey = key; o.onWaiting?.(true, { peers: blk }); }
    } else if (waitingSince != null) {
      waited = tnow - waitingSince; stats.waitingMs += waited;
      waitingSince = null;
      if (waitingShown) { waitingShown = false; waitingKey = ''; o.onWaiting?.(false, { peers: [] }); }
    }
    adapt(tnow, waited);
    publishAck(beat);
    // Par desaparecido: sin poder avanzar por su culpa (o desconectado) durante disconnectMs.
    if (!ended) {
      for (const i of others) {
        if (status[i] !== 'active') { blockSince[i] = null; continue; }
        if (waiting && blk.includes(i)) { if (blockSince[i] == null) blockSince[i] = waitingSince ?? tnow; } else blockSince[i] = null;
        if (silentFired[i]) continue;
        const stuck = blockSince[i] != null ? tnow - blockSince[i] : 0;
        const off = !online[i] && offlineSince[i] != null ? tnow - offlineSince[i] : 0;
        if (stuck >= cfg.disconnectMs || off >= cfg.disconnectMs) {
          silentFired[i] = true;
          const info = { reason: off >= cfg.disconnectMs ? 'offline' : 'noAck', waitedMs: Math.max(stuck, off) };
          if (multi) o.onPeerSilent?.({ peer: i, ...info }); else o.onRivalGone?.(info);
        }
      }
    }
    return n;
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    for (const off of offs) { try { off?.(); } catch { /* nada */ } }
  }

  const rival = multi ? others[0] : 1 - me;
  return {
    issue, frame, stop,
    get localTick() { return engine.state.tick; },
    get rivalAck() { return { ...acks[rival] }; },
    get delay() { return D; },
    get epoch() { return epoch; },
    get ended() { return ended; },
    get stopped() { return stopped; },
    get waiting() { return waitingSince != null; },
    get rivalGone() { return others.some((i) => silentFired[i]); },
    /** N pares: índices de los pares a los que se espera ahora mismo. */
    get waitingFor() { return waitingSince != null ? blockers(engine.state.tick + 1) : []; },
    /** Par que envía las instantáneas. */
    get authority() { return authority(); },
    get me() { return me; },
    /** Estado de cada par: 'active' | 'leaving' | 'gone'. */
    peerStatus() { return [...status]; },
    setStartAt(ms) { startAt = ms; },
    /**
     * El rival ha vuelto (la reclamación no procede): se vuelve a contar desde cero. Con N pares, resetGone(par) solo para ese.
     */
    resetGone(peer = null) {
      const t = now();
      for (const i of others) {
        if (peer != null && i !== peer) continue;
        silentFired[i] = false;
        if (blockSince[i] != null) blockSince[i] = t;
        if (!online[i]) offlineSince[i] = t;
      }
      if (!multi && waitingSince != null) waitingSince = t;
    },
    /**
     * N pares: la sala dice que ese par está fuera con ese último ack { t, n }. Si soy yo, se para todo y onKicked().
     * → true si se ha apuntado (false: ya estaba o no vale).
     */
    peerOut(peer, x) {
      if (!multi || stopped) return false;
      if (peer === me) {
        if (outs[me]) return false;
        outs[me] = { t: Number(x?.t) || 0, n: Number(x?.n) || 0 };
        stop();
        try { o.onKicked?.(); } catch (e) { log(`onKicked: ${e?.message || e}`); }
        return true;
      }
      const ok = setOut(peer, x);
      if (ok) { log(`baja del par ${peer}: último ack t=${outs[peer].t} n=${outs[peer].n}`); tryHeldSnap(); }
      return ok;
    },
    /** Todos los comandos (mensajes de la red) por par: para reincorporarse o comprobar. */
    commands() { return cmds.map((l, i) => l.slice(0, contiguous[i])); },
    hashes() { return [...myHashes.entries()].map(([t, v]) => ({ t, ...v })); },
    stats() {
      return { ...stats, delay: D, epoch, localTick: engine.state.tick, rivalAck: { ...acks[rival] }, sent: mySent, received: contiguous[rival],
        ...(multi ? { acks: acks.map((a) => ({ ...a })), status: [...status], authority: authority() } : {}) };
    },
    /** Solo tests: fuerza que la autoridad envíe una instantánea ya. */
    forceSnapshot() { if (authority() === me) { lastSnapAt = -Infinity; sendSnapshot(); } },
  };
}
