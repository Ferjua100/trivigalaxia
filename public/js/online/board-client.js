// TriviGalaxia — CLIENTE DE SALA de «El Gran Viaje» (docs/TABLERO-ONLINE.md §4). Va al lado de room-client.js y de cruci-client.js, con las
// mismas costumbres: comparten la conexión (core/ws.js); el servidor manda y aquí solo se guarda la última instantánea.
//
//   import { boardRooms as br } from '/js/online/board-client.js';
//
//   await br.connect()        abre la conexión si hace falta y resuelve con el `bd_session` (idempotente)
//   br.snapshot               { now, room, game, you } o null · br.room · br.game · br.you · br.session · br.updating · br.invites
//   br.left(endsAt)           ms que quedan, con el reloj del servidor (room-client.js sabe el desfase)
//   br.on(evento, fn)         devuelve la cancelación. Eventos:
//     'room' (instantánea | null, anterior)     'left' (msg) { code, reason }      'session' (msg)       'answered' (msg)  ya aplicado a game.question
//     'mini' (msg)  ya aplicado a game.mini     'emote' (msg)                      'invite' (invitación) 'invite_result' (msg)
//     'updating' (info | null)                  'error' (msg)                      'status' (estado, anterior, info)
//   Sala:     create(config) · join(code) · resume() · leave() · config(parche) · difficulty(n) · start() · vote(mapa) · skip() · again() · kick(id)
//             invite(userId) · replyInvite(id, sí)
//             emote(kind, i, { em, to })  i: el emoji de siempre, que va también con `em` (el emote); to: con quién se choca · mute(id, sí)  «No ver sus emotes»: quedan en you.muted
//   Partida:  act(acción, datos?)    `acción`: clave de C2S. Pone sola el `seq` de la última instantánea. Un `stale` se resuelve con null, sin error
//
// Todas las peticiones devuelven una promesa que se rechaza con un RoomError (room-client.js); si es por la conexión, lleva `isNetwork: true`.
// Orden: una instantánea con un `game.seq` menor que la última de ESTA sala y partida se tira.
import { ws } from '/js/core/ws.js';
import { C2S, BOARD_ERRORS } from '/shared/tablero/online.js';
import { MUTE_MESSAGES } from '/shared/emotes.js';
import { roomClient as rc, RoomError } from './room-client.js';

const REQUEST_TIMEOUT = 9000;

const listeners = new Map();          // evento → Set<fn>
const pending = new Map();            // rid → { resolve, reject, timer }
const invites = new Map();            // id → invitación
let snapshot = null, lastSession = null, updating = null;
let fresh = false;                    // ¿ha llegado `bd_session` en ESTA conexión?
let asked = false;                    // …¿y se ha pedido?
let waiters = [];
let leaveLater = null;                // código de la sala de la que se salió con la conexión cortada
let ridN = 0;

function emit(event, ...args) {
  for (const fn of [...(listeners.get(event) ?? [])]) { try { fn(...args); } catch (e) { console.error('[El Gran Viaje]', event, e); } }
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
  if (updating || !snapshot) return;
  updating = { since: Date.now(), code: snapshot.room.code };
  emit('updating', updating);
}
function endUpdating(change) {
  const was = updating;
  updating = null;
  change();
  if (was) emit('updating', null);
}

function ask() { asked = ws.send(C2S.session, {}, { queue: false }); }

/** Pide algo y espera su respuesta, que trae el mismo `rid`. */
function request(type, data = {}, { timeout = REQUEST_TIMEOUT } = {}) {
  return new Promise((resolve, reject) => {
    if (updating && ws.status !== 'open') { reject(roomError({ code: 'server_restarting', re: type })); return; }
    const rid = `v${++ridN}`;
    if (!ws.send(type, { ...data, rid }, { queue: false })) { reject(roomError({ code: 'offline', re: type })); return; }
    pending.set(rid, { resolve, reject, timer: setTimeout(() => settle(rid, 'reject', roomError({ code: 'timeout', re: type })), timeout) });
  });
}

/** ¿Es más vieja que la que ya tenemos? Tras una actualización (`paused`) manda siempre la nueva. */
const isOld = (m) => snapshot?.game && m.game && m.room.code === snapshot.room.code && m.game.id === snapshot.game.id && m.game.seq < snapshot.game.seq && !m.room.restart;

const handlers = {
  hello() {
    fresh = false; asked = false;
    // quien no tiene nada entre manos no pregunta: si le esperara una sala o una invitación, el servidor lo dice él solo
    if (snapshot || updating || leaveLater || waiters.length) ask();
  },
  server_restarting() { startUpdating(); },
  bd_session(msg) {
    let m = msg;
    if (leaveLater && m.room?.code === leaveLater) { ws.send(C2S.leave, {}, { queue: false }); m = { ...m, room: null }; } else leaveLater = null;
    lastSession = m; fresh = true;
    invites.clear();
    for (const inv of m.invites ?? []) invites.set(inv.id, inv);
    if (!m.room) endUpdating(() => { if (snapshot) setSnapshot(null); });
    // otra pestaña de la misma cuenta ha vuelto antes: la sala es de la que la estaba enseñando
    else if (!m.room.here && snapshot?.room.code === m.room.code) request(C2S.resume).catch(() => {});
    emit('session', m);
    for (const inv of invites.values()) emit('invite', inv);
    for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.resolve(m); }
  },
  bd_room(m) {
    if (m.room.code === leaveLater || isOld(m)) return;
    if (lastSession) lastSession = { ...lastSession, room: { code: m.room.code, phase: m.room.phase, here: true } };
    endUpdating(() => setSnapshot({ now: m.now, room: m.room, game: m.game ?? null, you: m.you }));
  },
  bd_room_left(m) {
    if (m.code === leaveLater) leaveLater = null;
    if (lastSession) lastSession = { ...lastSession, room: null };
    emit('left', m);
    if (!snapshot || snapshot.room.code === m.code) setSnapshot(null);
  },
  bd_answered(m) {
    const game = snapshot?.game;
    if (!game?.question || game.seq !== m.seq) return;
    game.question.answered = m.answered;
    game.endsAt = m.endsAt;
    emit('answered', m);
  },
  bd_taken(m) {
    const mine = snapshot?.you?.question;
    if (mine && snapshot.game?.seq === m.seq) Object.assign(mine, { answer: m.answer, taken: true });
  },
  bd_mini(m) {
    const game = snapshot?.game;
    if (!game || game.seq !== m.seq) return;
    game.mini = m.mini;
    if (m.you) snapshot.you.mini = { ...snapshot.you.mini, ...m.you };
    emit('mini', m);
  },
  bd_guess(m) { if (snapshot?.game) snapshot.you.guess = m.n; },
  bd_emote(m) { emit('emote', m); },
  bd_invite(m) { invites.set(m.invite.id, m.invite); emit('invite', m.invite); },
  bd_invite_result(m) {
    if (!m.accepted && snapshot?.you.invited) snapshot.you.invited = snapshot.you.invited.filter((id) => id !== m.userId);
    emit('invite_result', m);
  },
};

ws.on('*', (m) => {
  const mine = typeof m.rid === 'string' && /^v\d+$/.test(m.rid);
  if (m.t === 'error') {
    if (mine && !settle(m.rid, 'reject', roomError(m))) emit('error', m);
    return;
  }
  handlers[m.t]?.(m);
  // después de aplicarla, para que la promesa ya vea lo nuevo
  if (mine) settle(m.rid, 'resolve', m.t === 'bd_room' ? snapshot : m);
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
    if (info?.code === 1000 || !info?.code) { lastSession = null; invites.clear(); leaveLater = null; if (snapshot) setSnapshot(null); }   // cierre limpio: ha salido de su cuenta
  }
  emit('status', status, prev, info);
});

// con una sala abierta hay prisa por volver; también si es de las otras
const { hurry } = ws;
ws.hurry = () => !!(snapshot || updating) || !!hurry?.();

export const boardRooms = {
  get snapshot() { return snapshot; },
  get room() { return snapshot?.room ?? null; },
  get game() { return snapshot?.game ?? null; },
  get you() { return snapshot?.you ?? null; },
  get session() { return lastSession; },
  get updating() { return updating; },
  get invites() { return [...invites.values()]; },

  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },

  /** Conexión abierta y `bd_session` recibido en ella. */
  async connect({ timeout = 10_000 } = {}) {
    await rc.connect({ timeout });
    if (fresh && ws.status === 'open') return lastSession;
    return new Promise((resolve, reject) => {
      const w = { resolve, reject, timer: setTimeout(() => { waiters = waiters.filter((x) => x !== w); reject(roomError({ code: 'timeout' })); }, timeout) };
      waiters.push(w);
      if (ws.status === 'open' && !asked) ask();
    });
  },

  create: (config) => request(C2S.create, { config }),
  join: (code) => request(C2S.join, { code }),
  resume: () => request(C2S.resume),
  /** Sin conexión también se sale: se le dice al servidor en cuanto vuelva. */
  async leave() {
    const code = snapshot?.room.code ?? lastSession?.room?.code ?? null;
    if (ws.status !== 'open') { leaveLater = code; updating = null; setSnapshot(null); return; }
    await request(C2S.leave);
  },
  config: (patch) => request(C2S.config, { config: patch }),
  difficulty: (difficulty) => request(C2S.difficulty, { difficulty }),
  start: () => request(C2S.start),
  vote: (mapa) => request(C2S.vote, { mapa }),
  skip: () => request(C2S.skip),
  again: () => request(C2S.again),
  kick: (playerId) => request(C2S.kick, { playerId }),
  invite: (userId) => request(C2S.invite, { userId }),
  replyInvite(inviteId, accept) {
    invites.delete(inviteId);
    if (!accept) { ws.send(C2S.inviteReply, { inviteId, accept: false }, { queue: false }); return Promise.resolve(null); }
    return request(C2S.inviteReply, { inviteId, accept: true });
  },
  /** «¿Qué número saldrá?»: sin `seq`, vale en cualquier momento de la partida. */
  guess: (n) => request(C2S.guess, { n }),
  emote: (kind, i, more) => ws.send(C2S.emote, { kind, i, ...more }, { queue: false }),
  mute: (playerId, on = true) => request(MUTE_MESSAGES.board, { playerId, on }),

  /** Una jugada. Si la partida ya iba por otro sitio (`stale`), no es un fallo: null, y se pinta lo que llegue. */
  async act(action, data = {}) {
    try { return await request(C2S[action], { ...data, seq: snapshot?.game?.seq ?? 0 }); } catch (e) { if (e.code === BOARD_ERRORS.stale) return null; throw e; }
  },

  serverNow: () => ws.serverNow(),
  toLocal: (ms) => ws.toLocal(ms),
  left: (ms) => Math.max(0, ms - ws.serverNow()),
};
