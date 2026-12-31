// TriviGalaxia — CLIENTE DE SALA: el juego online sobre el WebSocket del núcleo (core/ws.js).
//
// Un único objeto compartido (`roomClient`) que usan TODAS las pantallas online (centro online, cola, sala del
// jugador, unirse y la pantalla del profesor del modo clase). Protocolo: docs/API.md §20.1 y §20.2.
// El servidor manda: aquí solo se guarda la ÚLTIMA instantánea y se envían mensajes; nada se calcula.
//
//   import { roomClient as rc } from '/js/online/room-client.js';
//
// ── CONEXIÓN ─────────────────────────────────────────────────────────────────────────────────────────────────
//   await rc.connect()                  jugador con sesión (cookie). Idempotente. Resuelve con el mensaje `session`.
//   await rc.connect({ guest: true })   INVITADO del modo clase (sin sesión): /ws?guest=1 y, al reconectar, el mismo
//                                       token (lo recuerda core/ws.js en sessionStorage). Con sesión se ignora `guest`.
//   await rc.whenReady(ms = 10000)      espera al `session` de la conexión actual (tras cada (re)conexión se pide solo).
//   rc.reconnect()                      reintento manual (p. ej. tras un cierre definitivo 4001).
//   rc.hasGuestToken()                  ¿este navegador ya fue invitado? (para recuperar el asiento tras recargar)
//
// ── ESTADO (solo lectura) ────────────────────────────────────────────────────────────────────────────────────
//   rc.status      'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'      rc.connected (boolean)
//   rc.updating    { since, code, queue } mientras el juego se actualiza (se ha cortado y va a volver solo) | null
//   rc.identity    'user' | 'guest' | null          rc.hello  último saludo { user, guest, connId, serverTime }
//   rc.session     último `session`: { now, onlinePermission, canQuick, canRooms, room, queue, invites }
//   rc.snapshot    última instantánea { room, you, now } o null (sin asiento). `room` y `you`: API §20.2.3.
//                  Los mensajes ligeros la retocan en caliente: `answered` (players[].answered, round.answeredCount),
//                  `answer_ack` (you.answered/answer) y `powerup_result` (you.powerups, you.deadline).
//   rc.room / rc.you                    atajos de rc.snapshot?.room / ?.you
//   rc.queue       último `queue` con status 'waiting' ({ since, startsAt, waiting }; startsAt null si buscas solo) o null
//   rc.invites     invitaciones vivas [{ id, code, mode, from, expiresAt }]
//   rc.presence    Map userId → 'offline' | 'online' | 'playing' (tras presenceGet y con cada `presence`)
//   rc.closeInfo   { code, reason } del último cierre definitivo, o null
//
// ── RELOJ ────────────────────────────────────────────────────────────────────────────────────────────────────
//   Desfase con el servidor: ping/pong cada 20 s (mitad del viaje) y, mientras no haya pong, el campo `now` /
//   `serverTime` de los mensajes (lo calcula core/ws.js).
//   rc.clockOffset            ms: horaServidor − horaLocal
//   rc.serverNow()            hora del servidor estimada (ms epoch)
//   rc.remaining(endsAt)      ms que faltan para una marca del servidor (≥ 0); alias rc.restante(endsAt)
//   rc.toLocal(serverMs)      marca del servidor → reloj local: ring.start(ms, { endsAt: rc.toLocal(you.deadline) })
//
// ── SUSCRIPCIONES ────────────────────────────────────────────────────────────────────────────────────────────
//   const off = rc.on(evento, fn)       devuelve la cancelación (en una vista: ctx.onCleanup(off))
//   'room'           (snapshot | null, anterior | null)   instantánea nueva, o null al quedarte sin asiento
//   'session'        (msg)                                 cada `session`
//   'permission'     ({ from, to, session })               el control parental ha cambiado en caliente
//   'teacher'        ({ canClass, session })               la cuenta de profe (modo clase) se ha activado o desactivado
//   'status'         (estado, anterior, info)              estado del WebSocket; info = { code, reason } en cierres
//   'queue'          (msg)       status: 'waiting' | 'matched' (code) | 'left' (reason: left|replaced|not_allowed|mode_off)
//   'answered'       (msg)       { index, playerId, answeredCount, playerCount }
//   'answer_ack'     (msg)       { index, ms, answer }
//   'emote'          (msg)       { playerId, kind: 'emote'|'phrase', i, em?, with? }
//   'powerup_result' (msg)       { index, id, left, leftInGame, removed? | deadline?, freezeMs? }
//   'invite'         (invite)    un amigo te invita        'invite_sent' / 'invite_result' (msg)
//   'presence'       (mapa, msg | null)                    cambia la presencia de los amigos
//   'room_left'      (msg)       { code, reason: left | kicked | replaced | not_allowed }
//   'updating'       (info | null)   empieza ({ since, code, queue }) o termina (null) una actualización del juego
//   'room_closed'    (msg)       { code, reason: host_left | idle | server_closing | error | mode_off }
//   'kicked'         (msg)       { code }
//   'error'          (msg)       errores del servidor que NO corresponden a una petición con promesa (p. ej. emotes)
//   'control_changed' (msg)      { control }: el profe ha apagado o encendido algo (lo atiende online/global.js → core/control.js)
//   cualquier otro tipo del servidor ('friends_update'…) se reenvía con su nombre.
//
// ── MENSAJES AL SERVIDOR ─────────────────────────────────────────────────────────────────────────────────────
// Todos devuelven una PROMESA que se cumple con la respuesta del servidor y se rechaza con un `RoomError`
// { code, message (apto para un niño), details, re }; `code` es el del servidor (API §20.2.13) o 'offline' /
// 'timeout'. No hace falta escuchar 'error' para ellas.
//   rc.sessionGet()                        → session            rc.presenceGet()            → Map de presencia
//   rc.queueJoin()                         → queue (waiting)    rc.queueLeave()             → queue (left)
//   rc.createRoom(mode, config?)           → snapshot           mode: 'private' | 'class'
//   rc.joinRoom(code, name?)               → snapshot           name: solo invitados
//   rc.resumeRoom()                        → snapshot           (te trae el asiento si lo llevaba otra pestaña)
//   rc.leaveRoom()                         → room_left          (sin asiento se cumple igual)
//   rc.configRoom(config)                  → snapshot           parcial: { packIds, difficulty, questionCount, seconds, powerups, teams, teamCount, emotes, pace, title }
//   rc.setReady(listo = true)              → snapshot           rc.startRoom({ force } = {})  → snapshot
//   rc.playAgain()                         → snapshot (lobby)   rc.kick(playerId)             → snapshot
//   rc.giveHost(playerId)                  → snapshot
//   rc.answer(index, answer)               → answer_ack         (si no hay conexión se encola y sale al volver)
//   rc.usePowerup(index, id)               → powerup_result     id: 'fifty' | 'double' | 'freeze'
//   rc.emote(i, { em, to }) / rc.phrase(i) → boolean (salió)    sin promesa: los fallos llegan por 'error'. i: el emoji de siempre, que va también con `em` (el emote); to: con quién se choca
//   rc.mute(playerId, on)                  → snapshot           «No ver sus emotes»: quedan en you.muted. Un servidor anterior contesta 'unknown_type'
//   rc.invite(userId)                      → invite_sent        rc.replyInvite(inviteId, accept) → snapshot | true
//   rc.hostNext() · hostPause() · hostResume() · hostSkip() · hostEnd()   → snapshot (profesor del modo clase)
//   rc.hostLock(cerrar = true)             → snapshot           cierra (o abre) la sala a gente nueva (room.locked)
//
// ── RECONEXIÓN (API §20.2.11) ────────────────────────────────────────────────────────────────────────────────
//   · Caída de red o cierre 1001: core/ws.js reconecta con espera creciente (0,5 → 15 s). Al volver, el servidor
//     devuelve el asiento él solo (45 s de margen): llegan `session` y la instantánea `room`; aquí se pide además
//     `session_get` tras cada `hello`. Si el `session` nuevo ya no trae sala, se emite 'room' con null.
//   · El juego se ACTUALIZA (API §20.2.18): llega `server_restarting` y el cierre 1001. `rc.updating` pasa a { since, code, queue }
//     y se emite 'updating'; la última instantánea se conserva (nadie sale de su pantalla) y lo que estaba en vuelo se
//     rechaza con 'server_restarting'. Se reintenta cada 2 s como mucho. Al llegar la sala (o saberse que ya no hay),
//     `rc.updating` vuelve a null, la instantánea sale por 'room' como siempre y se emite 'updating' con null.
//     leaveRoom() y queueLeave() durante el corte se cumplen ya y se le dicen al servidor en cuanto vuelve.
//   · DUELOS del modo torneo (docs/TORNEO.md §5.2): llegan como cualquier sala, con `room.mode === 'duel'`, pero el sitio es del torneo. Un
//     `session` sin sala NO los borra, ni se pide aquí la sala (lo hace tournament-client.js): solo se van con su `room_closed` o cuando el
//     torneo dice que ya no hay duelo (`to_state`) o que ya no hay sitio (`to_session` sin sala, `to_left`, `to_closed`, `to_kicked`).
//     `answered` llega sin cuentas ({ index, playerId }) y apunta a quién ha contestado en `round.answeredIds`.
//     Solo los pinta la sala del torneo: cualquier otra pantalla que se encuentre uno lleva a ella con roomTarget(room) (room-path.js), que
//     mira `room.tournament`, en la instantánea y en `session.room`.
//   · Cierre 4002 (sesión cerrada / cuenta borrada): no se reconecta; se comprueba GET /api/me y, si da 401, la app
//     vuelve sola a la portada (evento global tg:unauthorized).
//   · Cierres 4001 / 1008: no se reconecta solo; 'status' → 'closed' con rc.closeInfo. rc.reconnect() reintenta.

import { ws } from '/js/core/ws.js';
import { MUTE_MESSAGES } from '/shared/emotes.js';
import { api } from '/js/core/api.js';
import { session as account } from '/js/core/session.js';

const REQUEST_TIMEOUT = 9000;
const FRIENDLY = {
  offline: 'No hay conexión con el juego. Espera un momento y vuelve a probar.',
  timeout: 'El juego tarda en contestar. Prueba otra vez.',
  server_restarting: 'El juego se está actualizando. Volvemos enseguida.',
};

export class RoomError extends Error {
  constructor(msg = {}) {
    super(msg.message ?? FRIENDLY[msg.code] ?? 'Algo ha salido raro. Prueba otra vez.');
    this.name = 'RoomError';
    this.code = msg.code ?? 'internal';
    this.details = msg.details ?? null;
    this.re = msg.re ?? null;
    this.isNetwork = this.code === 'offline' || this.code === 'timeout';
  }
}

/* ------------------------------------------------------------------ */
/* estado                                                              */
/* ------------------------------------------------------------------ */
const listeners = new Map();          // evento → Set<fn>
const pending = new Map();            // rid → { accept, resolve, reject, timer }
const invites = new Map();            // id → invitación
let presence = new Map();
let identity = null;
let lastSession = null;
let sessionFresh = false;             // ¿ha llegado `session` en ESTA conexión?
let readyWaiters = [];
let snapshot = null;
let queue = null;
let closeInfo = null;
let knownPermission;                  // último onlinePermission visto (undefined = aún ninguno)
let knownCanClass;                    // último canClass visto (cuenta de profe; se cambia en la Zona de adultos)
let seq = 0;
let last4002 = 0;
let updating = null;                  // el juego se está actualizando: { since, code, queue }; null el resto del tiempo
let leaveLater = null;                // código de la sala de la que se salió durante el corte
let leaveSent = false;
let unqueueLater = false;             // y lo mismo con la cola
let resuming = false;

function emit(event, ...args) {
  for (const fn of [...(listeners.get(event) ?? [])]) {
    try { fn(...args); } catch (e) { console.error('[online]', event, e); }
  }
}

function setSnapshot(next) {
  const prev = snapshot;
  snapshot = next;
  if (next || prev) emit('room', next, prev);
}

/** Empieza una actualización: lo que estaba en vuelo ya no tendrá respuesta. La instantánea se queda como está. */
function startUpdating(info) {
  if (updating) return;
  updating = { since: Date.now(), ...info };
  rejectAll('server_restarting');
  emit('updating', updating);
}
/** Termina: `change` aplica lo que ha llegado, ya sin `updating`, y solo entonces se avisa (así la pantalla no pinta lo de antes). */
function endUpdating(change) {
  const was = updating;
  updating = null;
  change();
  if (was && !updating) emit('updating', null);
}
function rejectAll(code) { for (const rid of [...pending.keys()]) settle(rid, 'reject', new RoomError({ code })); }

function resetState() {
  leaveLater = null; unqueueLater = false;
  lastSession = null; sessionFresh = false; queue = null; invites.clear(); presence = new Map(); knownPermission = undefined; knownCanClass = undefined;
  if (snapshot) setSnapshot(null);
}

function settle(rid, fn, value) {
  const p = pending.get(rid);
  if (!p) return false;
  pending.delete(rid); clearTimeout(p.timer);
  p[fn](value);
  return true;
}

/** Envía `type` y espera la primera respuesta que acepte `accept(msg)`; un `error` con el mismo rid la rechaza. */
function request(type, data, accept, { timeout = REQUEST_TIMEOUT, queue: doQueue = false } = {}) {
  return new Promise((resolve, reject) => {
    if (updating && ws.status !== 'open') { reject(new RoomError({ code: 'server_restarting', re: type })); return; }
    const rid = `r${++seq}`;
    const sent = ws.send(type, { ...data, rid }, { queue: doQueue });
    if (!sent && !doQueue) { reject(new RoomError({ code: 'offline', re: type })); return; }
    const timer = setTimeout(() => settle(rid, 'reject', new RoomError({ code: 'timeout', re: type })), timeout);
    pending.set(rid, { accept, resolve, reject, timer });
  });
}

/** El duelo del torneo que se está enseñando, o null. */
const duelNow = () => (snapshot?.room.mode === 'duel' ? snapshot : null);
/** El torneo ha dicho que ese duelo ya no es: fuera, y si estábamos volviendo de una actualización, ya hemos vuelto. */
function dropDuel() { if (duelNow()) endUpdating(() => setSnapshot(null)); }

const snap = () => snapshot;
const isRoom = (m) => m.t === 'room';

/* ------------------------------------------------------------------ */
/* mensajes del servidor                                               */
/* ------------------------------------------------------------------ */
const handlers = {
  hello(m) {
    sessionFresh = false;
    const id = m.guest ? 'guest' : m.user ? 'user' : identity;
    if (identity && id !== identity) resetState();
    identity = id;
    ws.send('session_get', {}, { queue: false });
  },
  server_restarting(m) { startUpdating({ code: m.code ?? null, queue: !!m.queue }); },
  session(msg) {
    let m = msg;
    // salió durante la actualización: la sala (o la cola) le esperaba, pero ya no la quiere
    if (leaveLater && m.room?.code === leaveLater) {
      if (!leaveSent) { leaveSent = true; ws.send('room_leave', {}, { queue: false }); }
      m = { ...m, room: null };
    } else leaveLater = null;
    if (unqueueLater && m.queue) { ws.send('queue_leave', {}, { queue: false }); m = { ...m, queue: null }; }
    unqueueLater = false;
    lastSession = m; sessionFresh = true;
    queue = m.queue?.status === 'waiting' || (m.queue && !m.queue.status) ? { status: 'waiting', ...m.queue } : null;
    invites.clear();
    for (const inv of m.invites ?? []) invites.set(inv.id, inv);
    // el asiento se perdió (pasó el margen, sala cerrada…). Un duelo no: eso lo dice el torneo
    if (!m.room) endUpdating(() => { if (snapshot && !duelNow()) setSnapshot(null); });
    else if (m.room.mode === 'duel') { /* lo pide el torneo */ }
    // otra pestaña con la misma cuenta ha reconectado antes: la sala es de la que la estaba enseñando
    else if (!m.room.here && snapshot?.room.code === m.room.code && !resuming) { resuming = true; roomClient.resumeRoom().catch(() => {}).finally(() => { resuming = false; }); }
    const before = knownPermission;
    const beforeClass = knownCanClass;
    knownPermission = m.onlinePermission;
    knownCanClass = m.canClass;
    emit('session', m);
    if (before !== undefined && before !== m.onlinePermission) emit('permission', { from: before, to: m.onlinePermission, session: m });
    if (beforeClass !== undefined && m.canClass !== undefined && beforeClass !== m.canClass) emit('teacher', { canClass: m.canClass, session: m });
    for (const inv of invites.values()) emit('invite', inv);
    const waiters = readyWaiters; readyWaiters = [];
    for (const w of waiters) { clearTimeout(w.timer); w.resolve(m); }
  },
  room(m) {
    if (m.room.code === leaveLater) return;
    if (lastSession) lastSession = { ...lastSession, room: { code: m.room.code, mode: m.room.mode, phase: m.room.phase, ...(m.room.tournament && { tournament: m.room.tournament }), role: m.you?.role ?? 'player', here: true }, queue: null };
    queue = null;
    endUpdating(() => setSnapshot({ room: m.room, you: m.you, now: m.now }));
  },
  room_left(m) {
    if (m.code === leaveLater) leaveLater = null;
    if (lastSession) lastSession = { ...lastSession, room: null };
    emit('room_left', m);
    if (!snapshot || snapshot.room.code === m.code) setSnapshot(null);
  },
  room_closed(m) {
    if (lastSession) lastSession = { ...lastSession, room: null };
    emit('room_closed', m);
    if (!snapshot || snapshot.room.code === m.code) setSnapshot(null);
  },
  kicked(m) { emit('kicked', m); },
  queue(m) {
    queue = m.status === 'waiting' ? m : null;
    if (lastSession) lastSession = { ...lastSession, queue: queue ? { status: 'waiting', since: m.since, startsAt: m.startsAt ?? null, waiting: m.waiting } : null };
    emit('queue', m);
  },
  answered(m) {
    const r = snapshot?.room;
    if (r?.round && r.round.index === m.index) {
      const p = r.players.find((x) => x.id === m.playerId);
      if (p) p.answered = true;
      if (m.answeredCount !== undefined) { r.round.answeredCount = m.answeredCount; r.round.playerCount = m.playerCount; }
      if (r.round.answeredIds && !r.round.answeredIds.includes(m.playerId)) r.round.answeredIds.push(m.playerId);
    }
    emit('answered', m);
  },
  answer_ack(m) {
    const s = snapshot;
    if (s?.you && s.room.round?.index === m.index) { s.you.answered = true; s.you.answer = m.answer; }
    emit('answer_ack', m);
  },
  powerup_result(m) {
    const pw = snapshot?.you?.powerups;
    if (pw && snapshot.room.round?.index === m.index) {
      pw.inventory = { ...pw.inventory, [m.id]: m.left };
      pw.leftInGame = m.leftInGame; pw.usedInGame = (pw.usedInGame ?? 0) + 1; pw.usedThisQuestion = m.id;
      if (m.removed) pw.removed = m.removed;
      if (m.id === 'double') pw.double = true;
      if (m.deadline) { snapshot.you.deadline = m.deadline; pw.frozenUntil = ws.serverNow() + (m.freezeMs ?? 0); }
    }
    emit('powerup_result', m);
  },
  invite(m) { if (m.invite) { invites.set(m.invite.id, m.invite); emit('invite', m.invite); } },
  invite_result(m) { emit('invite_result', m); },
  invite_sent(m) { emit('invite_sent', m); },
  presence_list(m) {
    presence = new Map((m.friends ?? []).map((f) => [f.id, f.status]));
    emit('presence', presence, null);
  },
  presence(m) { presence.set(m.userId, m.status); emit('presence', presence, m); },
  to_state(m) { if (duelNow() && m.you && m.you.duel?.code !== snapshot.room.code) dropDuel(); emit('to_state', m); },
  to_session(m) { if (!m.room) dropDuel(); emit('to_session', m); },
  to_left(m) { dropDuel(); emit('to_left', m); },
  to_kicked(m) { dropDuel(); emit('to_kicked', m); },
  to_closed(m) { dropDuel(); emit('to_closed', m); },
  pong() { /* lo usa core/ws.js para el reloj */ },
};

ws.on('*', (m) => {
  if (m.t === 'error') {
    if (m.rid != null && settle(String(m.rid), 'reject', new RoomError(m))) return;
    emit('error', m);
    return;
  }
  const fn = handlers[m.t];
  if (fn) fn(m); else emit(m.t, m);
  // respuestas a peticiones pendientes (después de actualizar el estado, para que la promesa ya vea lo nuevo)
  if (pending.size && m.t !== 'pong') {
    for (const [rid, p] of [...pending]) { if (p.accept(m)) settle(rid, 'resolve', m.t === 'room' ? snapshot : m); }
  }
});

// a media partida (o buscando rivales) hay prisa por volver
ws.hurry = () => !!(snapshot || queue || updating?.code);

ws.onStatus((status, prev, info) => {
  if (status !== 'open') {
    sessionFresh = false;
    // las peticiones en vuelo ya no tendrán respuesta por esta conexión (salvo las encoladas, que saldrán al volver)
    if (status === 'closed') rejectAll('offline');
    // sin el aviso (se perdió por el camino) también se sabe: solo se cierra con 1001 al reiniciar
    if (info?.code === 1001) startUpdating({ code: snapshot?.room.code ?? null, queue: !!queue });
    if (updating && status === 'reconnecting') rejectAll('server_restarting');
  }
  if (status === 'closed') {
    closeInfo = info ?? null; updating = null;
    for (const w of readyWaiters.splice(0)) { clearTimeout(w.timer); w.reject(new RoomError({ code: 'offline' })); }
    if (info?.code === 4002) checkAccount();
    else if (info?.code === 1000 || !info?.code) { identity = null; resetState(); }   // cierre limpio (logout)
  } else if (status === 'open') closeInfo = null;
  emit('status', status, prev, info);
});

// 4002: la sesión con la que se abrió el socket ya no vale → GET /api/me. Un 401 dispara tg:unauthorized (app.js
// limpia la sesión y vuelve a la portada). Si la sesión sigue viva (raro), un único reintento por minuto.
async function checkAccount() {
  if (identity !== 'user') return;
  try {
    await api.get('/me', { retries: 0 });
    if (Date.now() - last4002 > 60000) { last4002 = Date.now(); ws.reconnect(); }
  } catch { /* 401 → lo gestiona la app; sin red → se queda cerrado hasta rc.reconnect() */ }
}

/* ------------------------------------------------------------------ */
/* API pública                                                         */
/* ------------------------------------------------------------------ */
function whenReady(timeout = 10000) {
  if (sessionFresh && ws.status === 'open') return Promise.resolve(lastSession);
  return new Promise((resolve, reject) => {
    const w = { resolve, reject, timer: 0 };
    w.timer = setTimeout(() => { readyWaiters = readyWaiters.filter((x) => x !== w); reject(new RoomError({ code: updating ? 'server_restarting' : 'timeout' })); }, timeout);
    readyWaiters.push(w);
  });
}

const GUEST_KEY = 'tg:ws:guest';
const hasGuestToken = () => { try { return !!sessionStorage.getItem(GUEST_KEY); } catch { return false; } };

export const roomClient = {
  get status() { return ws.status; },
  get connected() { return ws.status === 'open'; },
  get identity() { return identity; },
  get hello() { return ws.hello; },
  get session() { return lastSession; },
  get snapshot() { return snapshot; },
  get room() { return snapshot?.room ?? null; },
  get you() { return snapshot?.you ?? null; },
  get queue() { return queue; },
  get invites() { const now = ws.serverNow(); return [...invites.values()].filter((i) => i.expiresAt > now); },
  get presence() { return presence; },
  get closeInfo() { return closeInfo; },
  get updating() { return updating; },
  hasGuestToken,

  /** Abre la conexión (jugador con sesión, o invitado con { guest: true } si no hay sesión). Resuelve con `session`. */
  connect({ guest = false, timeout = 10000 } = {}) {
    const authed = account.authed && !account.mocked;
    if (!authed && !guest) return Promise.reject(new RoomError({ code: 'unauthorized', message: 'Tienes que entrar con tu cuenta.' }));
    const want = authed ? 'user' : 'guest';
    if (identity && identity !== want) { identity = null; resetState(); }
    try { if (want === 'user') ws.connectAsUser(); else ws.connectAsGuest(); }
    catch { return Promise.reject(new RoomError({ code: 'offline' })); }
    return whenReady(timeout);
  },
  whenReady,
  reconnect() { ws.reconnect(); return whenReady(); },

  /* ----- reloj ----- */
  get clockOffset() { return ws.clockOffset; },
  serverNow: () => ws.serverNow(),
  toLocal: (serverMs) => ws.toLocal(serverMs),
  remaining: (endsAt) => (endsAt == null ? 0 : Math.max(0, ws.msUntil(endsAt))),
  restante: (endsAt) => (endsAt == null ? 0 : Math.max(0, ws.msUntil(endsAt))),

  /* ----- suscripciones ----- */
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event)?.delete(fn);
  },

  /* ----- sesión, presencia, cola ----- */
  sessionGet: () => request('session_get', {}, (m) => m.t === 'session'),
  presenceGet: () => request('presence_get', {}, (m) => m.t === 'presence_list').then(() => presence),
  queueJoin() { unqueueLater = false; return request('queue_join', {}, (m) => m.t === 'queue' && m.status !== 'left'); },
  queueLeave() {
    if (updating && ws.status !== 'open') { unqueueLater = true; queue = null; return Promise.resolve({ t: 'queue', status: 'left', reason: 'left' }); }
    return request('queue_leave', {}, (m) => m.t === 'queue' && m.status === 'left');
  },

  /* ----- salas ----- */
  createRoom: (mode = 'private', config) => request('room_create', config ? { mode, config } : { mode }, isRoom).then(snap),
  joinRoom(code, name) {
    const c = String(code ?? '').trim().toUpperCase();
    return request('room_join', name != null ? { code: c, name } : { code: c }, (m) => m.t === 'room' && m.room.code === c).then(snap);
  },
  resumeRoom: () => request('room_resume', {}, isRoom).then(snap),
  leaveRoom() {
    if (!snapshot && !lastSession?.room) return Promise.resolve({ t: 'room_left', code: null, reason: 'left' });
    if (updating && ws.status !== 'open') {
      leaveLater = snapshot?.room.code ?? lastSession.room.code; leaveSent = false;
      setSnapshot(null);
      return Promise.resolve({ t: 'room_left', code: leaveLater, reason: 'left' });
    }
    return request('room_leave', {}, (m) => m.t === 'room_left', { timeout: 5000 })
      .catch((e) => { if (e.code === 'not_in_room') return { t: 'room_left', code: null, reason: 'left' }; throw e; });
  },
  configRoom: (config) => request('room_config', { config }, isRoom).then(snap),
  setReady: (ready = true) => request('room_ready', { ready: !!ready }, isRoom).then(snap),
  startRoom: ({ force = false } = {}) => request('room_start', force ? { force: true } : {}, isRoom).then(snap),
  playAgain: () => request('room_again', {}, (m) => m.t === 'room' && m.room.phase === 'lobby').then(snap),
  kick: (playerId) => request('room_kick', { playerId }, isRoom).then(snap),
  giveHost: (playerId) => request('room_host', { playerId }, isRoom).then(snap),

  /* ----- partida ----- */
  answer: (index, answer) => request('answer', { index, answer }, (m) => m.t === 'answer_ack' && m.index === index, { queue: true, timeout: 20000 }),
  usePowerup: (index, id) => request('powerup', { index, id }, (m) => m.t === 'powerup_result' && m.index === index && m.id === id),
  emote: (i, more) => ws.send('emote', { i, kind: 'emote', ...more }, { queue: false }),
  phrase: (i) => ws.send('emote', { i, kind: 'phrase' }, { queue: false }),
  mute: (playerId, on = true) => request(MUTE_MESSAGES.online, { playerId, on }, isRoom).then(snap),

  /* ----- invitaciones ----- */
  invite: (userId) => request('invite_send', { userId }, (m) => m.t === 'invite_sent' && m.userId === userId),
  replyInvite(inviteId, accept) {
    invites.delete(inviteId);
    if (!accept) { ws.send('invite_reply', { inviteId, accept: false }, { queue: false }); return Promise.resolve(true); }
    return request('invite_reply', { inviteId, accept: true }, isRoom).then(snap);
  },

  /* ----- profesor (modo clase) ----- */
  hostNext: () => request('host_next', {}, isRoom).then(snap),
  hostPause: () => request('host_pause', {}, isRoom).then(snap),
  hostResume: () => request('host_resume', {}, isRoom).then(snap),
  hostSkip: () => request('host_skip', {}, isRoom).then(snap),
  hostEnd: () => request('host_end', {}, isRoom).then(snap),
  hostLock: (locked = true) => request('host_lock', { locked: !!locked }, (m) => m.t === 'room' && m.room.locked === !!locked).then(snap),
};

export default roomClient;
