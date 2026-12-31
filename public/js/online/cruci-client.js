// TriviGalaxia — CLIENTE DE SALA de los crucigramas en línea (docs/CRUCIGRAMAS.md §6.6). Va al lado de room-client.js, que es el de las
// preguntas: comparten la conexión (core/ws.js), y él sigue llevando la presencia de los amigos, el reloj y el permiso online.
// El servidor manda: aquí se guarda la última instantánea, que los mensajes ligeros retocan en caliente, y se envían mensajes.
//
//   import { cruciRooms as cr } from '/js/online/cruci-client.js';
//
//   await cr.connect()        abre la conexión si hace falta y resuelve con el `cw_session` (idempotente)
//   cr.snapshot               { room, you, now } o null · cr.room · cr.you · cr.queue · cr.session · cr.updating · cr.invites
//   cr.on(evento, fn)         devuelve la cancelación. Eventos:
//     'room' (instantánea | null, anterior)     'session' (msg)            'left' (msg)  { code, reason }
//     'board' (msg)   ya aplicado a you.board y you.moment                   'progress' (jugador)       'focus' (msg) { playerId, row }
//     'emote' (msg) { playerId, kind, i, em?, with? }                        'queue' (msg)             'invite' (invitación)      'invite_result' (msg)
//     'updating' (info | null)                  'error' (msg)              'status' (estado, anterior, info)
//
//   cr.emote(i, { em, to }) · cr.phrase(i)   → ¿ha salido? i: el emoji de siempre, que va también con `em` (el emote); to: con quién se choca
//   cr.mute(playerId, on)     «No ver sus emotes»: quedan en you.muted
//
// Todas las peticiones devuelven una promesa que se rechaza con un RoomError. Si es por la conexión —o porque el juego se está
// actualizando— lleva `isNetwork: true`: el tablero se guarda la palabra y la vuelve a mandar solo.
import { ws } from '/js/core/ws.js';
import { MUTE_MESSAGES } from '/shared/emotes.js';
import { roomClient as rc, RoomError } from './room-client.js';

const REQUEST_TIMEOUT = 9000;
const PLAYING = ['countdown', 'playing', 'paused'];

const listeners = new Map();          // evento → Set<fn>
const pending = new Map();            // rid → { resolve, reject, timer }
const invites = new Map();            // id → invitación
let snapshot = null, queue = null, lastSession = null, updating = null;
let fresh = false;                    // ¿ha llegado `cw_session` en ESTA conexión?
let asked = false;                    // …¿y se ha pedido?
let waiters = [];
let leaveLater = null;                // código de la sala de la que se salió con la conexión cortada
let unqueueLater = false;             // y lo mismo con la búsqueda
let seq = 0;

function emit(event, ...args) {
  for (const fn of [...(listeners.get(event) ?? [])]) { try { fn(...args); } catch (e) { console.error('[crucigramas en línea]', event, e); } }
}
function setSnapshot(next) {
  const prev = snapshot;
  snapshot = next;
  if (next || prev) emit('room', next, prev);
}
function settle(rid, how, value) {
  const p = pending.get(rid);
  if (!p) return false;
  pending.delete(rid); clearTimeout(p.timer);
  p[how](value);
  return true;
}
const roomError = (msg) => Object.assign(new RoomError(msg), msg.code === 'server_restarting' && { isNetwork: true });
const rejectAll = (code) => { for (const rid of [...pending.keys()]) settle(rid, 'reject', roomError({ code })); };
const failWaiters = (code) => { for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.reject(roomError({ code })); } };

/** El juego se actualiza: la instantánea se queda como está, nadie sale de su pantalla. */
function startUpdating() {
  rejectAll('server_restarting');
  if (updating || !(snapshot || queue)) return;
  updating = { since: Date.now(), code: snapshot?.room.code ?? null, queue: !!queue };
  emit('updating', updating);
}
function endUpdating(change) {
  const was = updating;
  updating = null;
  change();
  if (was) emit('updating', null);
}

function ask() { asked = ws.send('cw_session_get', {}, { queue: false }); }

/** Pide algo y espera su respuesta, que trae el mismo `rid`. */
function request(type, data = {}, { timeout = REQUEST_TIMEOUT } = {}) {
  return new Promise((resolve, reject) => {
    if (updating && ws.status !== 'open') { reject(roomError({ code: 'server_restarting', re: type })); return; }
    const rid = `c${++seq}`;
    if (!ws.send(type, { ...data, rid }, { queue: false })) { reject(roomError({ code: 'offline', re: type })); return; }
    pending.set(rid, { resolve, reject, timer: setTimeout(() => settle(rid, 'reject', roomError({ code: 'timeout', re: type })), timeout) });
  });
}

const playerOf = (id) => snapshot?.room.players.find((p) => p.id === id) ?? null;
const done = (board) => board.rows.filter((r) => r.done).length;

const handlers = {
  hello() {
    fresh = false; asked = false;
    // quien no tiene nada entre manos no pregunta: si le esperara una sala o una invitación, el servidor lo dice él solo
    if (snapshot || queue || updating || leaveLater || unqueueLater || waiters.length) ask();
  },
  server_restarting() { startUpdating(); },
  cw_session(msg) {
    let m = msg;
    if (leaveLater && m.room?.code === leaveLater) { ws.send('cw_room_leave', {}, { queue: false }); m = { ...m, room: null }; } else leaveLater = null;
    if (unqueueLater && m.queue) { ws.send('cw_queue_leave', {}, { queue: false }); m = { ...m, queue: null }; }
    unqueueLater = false;
    lastSession = m; fresh = true;
    queue = m.queue ?? null;
    invites.clear();
    for (const inv of m.invites ?? []) invites.set(inv.id, inv);
    if (!m.room) endUpdating(() => { if (snapshot) setSnapshot(null); });
    // otra pestaña de la misma cuenta ha vuelto antes: la sala es de la que la estaba enseñando
    else if (!m.room.here && snapshot?.room.code === m.room.code) request('cw_room_resume').catch(() => {});
    emit('session', m);
    for (const inv of invites.values()) emit('invite', inv);
    for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.resolve(m); }
  },
  cw_room(m) {
    if (m.room.code === leaveLater) return;
    queue = null;
    if (lastSession) lastSession = { ...lastSession, room: { code: m.room.code, mode: m.room.mode, phase: m.room.phase, here: true }, queue: null };
    endUpdating(() => setSnapshot({ room: m.room, you: m.you, now: m.now }));
  },
  cw_room_left(m) {
    if (m.code === leaveLater) leaveLater = null;
    if (lastSession) lastSession = { ...lastSession, room: null };
    emit('left', m);
    if (!snapshot || snapshot.room.code === m.code) setSnapshot(null);
  },
  cw_board(m) {
    if (snapshot) {
      const { room, you } = snapshot;
      you.board = m.board; you.helpsLeft = m.helpsLeft; if (m.moment) you.moment = m.moment; room.endsAt = m.endsAt; room.lastCallAt = m.lastCallAt;
      for (const p of room.players) if (room.mode === 'duo' || p.id === you.id) { p.rows = done(m.board); p.secret = Boolean(m.board.secret?.known); }
      if (room.mode === 'race' && m.board.done) { const mine = playerOf(you.id); if (mine) mine.finishedAt ??= ws.serverNow(); }          // a los demás se lo dice cw_progress
    }
    emit('board', m);
  },
  cw_progress(m) {
    const p = playerOf(m.playerId);
    if (!p) return;
    const before = p.rows;
    Object.assign(p, { rows: m.rows, secret: m.secret, finishedAt: m.finishedAt });
    snapshot.room.endsAt = m.endsAt; snapshot.room.lastCallAt = m.lastCallAt;
    emit('progress', p, before);
  },
  cw_focus(m) { const p = playerOf(m.playerId); if (p) p.focus = m.row; emit('focus', m); },
  cw_emote(m) { emit('emote', m); },
  cw_queue(m) {
    queue = m.status === 'waiting' ? { status: 'waiting', since: m.since } : null;
    if (lastSession) lastSession = { ...lastSession, queue };
    emit('queue', m);
  },
  cw_invite(m) { invites.set(m.invite.id, m.invite); emit('invite', m.invite); },
  cw_invite_result(m) { emit('invite_result', m); },
};

ws.on('*', (m) => {
  const mine = typeof m.rid === 'string' && m.rid.startsWith('c');
  if (m.t === 'error') {
    if (mine && !settle(m.rid, 'reject', roomError(m))) emit('error', m);
    return;
  }
  handlers[m.t]?.(m);
  // después de aplicarla, para que la promesa ya vea lo nuevo
  if (mine) settle(m.rid, 'resolve', m.t === 'cw_room' ? snapshot : m);
});

ws.onStatus((status, prev, info) => {
  if (status !== 'open') {
    fresh = false; asked = false;
    if (info?.code === 1001) startUpdating();
    // por esta conexión ya no llegará ninguna respuesta
    rejectAll(updating ? 'server_restarting' : 'offline');
  }
  if (status === 'closed') {
    updating = null; failWaiters('offline');
    if (info?.code === 1000 || !info?.code) { lastSession = null; queue = null; invites.clear(); leaveLater = null; unqueueLater = false; if (snapshot) setSnapshot(null); }   // cierre limpio: ha salido de su cuenta
  }
  emit('status', status, prev, info);
});

// a media partida (o buscando rival) hay prisa por volver; también si es de las otras
const { hurry } = ws;
ws.hurry = () => !!(snapshot || queue || updating) || !!hurry?.();


export const cruciRooms = {
  get snapshot() { return snapshot; },
  get room() { return snapshot?.room ?? null; },
  get you() { return snapshot?.you ?? null; },
  get queue() { return queue; },
  get session() { return lastSession; },
  get updating() { return updating; },
  get invites() { return [...invites.values()]; },
  get playing() { return PLAYING.includes(snapshot?.room.phase); },

  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },

  /** Conexión abierta y `cw_session` recibido en ella. */
  async connect({ timeout = 10_000 } = {}) {
    await rc.connect({ timeout });
    return cruciRooms.whenReady(timeout);
  },
  whenReady(timeout = 10_000) {
    if (fresh && ws.status === 'open') return Promise.resolve(lastSession);
    return new Promise((resolve, reject) => {
      const w = { resolve, reject, timer: setTimeout(() => { waiters = waiters.filter((x) => x !== w); reject(roomError({ code: 'timeout' })); }, timeout) };
      waiters.push(w);
      if (ws.status === 'open' && !asked) ask();
    });
  },
  /** Cómo están las cosas ahora mismo (no lo último que se supo). */
  refresh: () => request('cw_session_get'),

  queueJoin: () => request('cw_queue_join'),
  async queueLeave() {
    if (ws.status !== 'open') { unqueueLater = !!queue; queue = null; return; }
    queue = null;
    await request('cw_queue_leave');
  },
  createRoom: (mode, level) => request('cw_room_create', { mode, level }),
  joinRoom: (code) => request('cw_room_join', { code }),
  resumeRoom: () => request('cw_room_resume'),
  /** Sin conexión también se sale: se le dice al servidor en cuanto vuelva. */
  async leaveRoom() {
    const code = snapshot?.room.code ?? lastSession?.room?.code ?? null;
    if (ws.status !== 'open') { leaveLater = code; updating = null; setSnapshot(null); return; }
    await request('cw_room_leave');
  },
  configRoom: (patch) => request('cw_room_config', patch),
  setReady: (ready = true) => request('cw_ready', { ready }),
  startRoom: () => request('cw_start'),
  playAgain: () => request('cw_again'),
  kick: (playerId) => request('cw_kick', { playerId }),
  invite: (userId) => request('cw_invite', { userId }),
  replyInvite(inviteId, accept) {
    invites.delete(inviteId);
    if (!accept) { ws.send('cw_invite_reply', { inviteId, accept: false }, { queue: false }); return Promise.resolve(null); }
    return request('cw_invite_reply', { inviteId, accept: true });
  },

  word: (row, word) => request('cw_word', { row, word }),
  help: (kind, row, cell, seen) => request('cw_help', { kind, row, seen, ...(cell != null && { cell }) }),
  secret: (word) => request('cw_secret', { word }),
  focus: (row) => { ws.send('cw_focus', { row }, { queue: false }); },
  emote: (i, more) => ws.send('cw_emote', { kind: 'emote', i, ...more }, { queue: false }),
  phrase: (i) => ws.send('cw_emote', { kind: 'phrase', i }, { queue: false }),
  mute: (playerId, on = true) => request(MUTE_MESSAGES.crosswords, { playerId, on }),

  serverNow: () => ws.serverNow(),
  toLocal: (ms) => ws.toLocal(ms),
  remaining: (ms) => Math.max(0, ms - ws.serverNow()),
};
