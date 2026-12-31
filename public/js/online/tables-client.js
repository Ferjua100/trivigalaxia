// TriviGalaxia — CLIENTE DE LAS MESAS de «Clásicos» (docs/CLASICOS.md §6). Hermano de board-client.js, con las mismas costumbres: comparte la
// conexión (core/ws.js), el servidor manda y aquí solo se guarda la última instantánea, que llega entera en cada cambio.
//
//   import { tables } from '/js/online/tables-client.js';
//
//   await tables.connect()      abre la conexión si hace falta y resuelve con el `tb_session` (idempotente)
//   tables.room                 el último `tb_room`, o null · tables.session · tables.queue (tb_queue 'searching' o null) · tables.invites · tables.updating
//   tables.left(endsAt)         milisegundos que quedan, con el reloj del servidor
//   tables.onRoom(fn)           fn(room | null, anterior). Devuelve la cancelación
//   tables.on(evento, fn)       'room' · 'left' (msg) · 'session' (msg) · 'queue' (msg) · 'emote' (msg) · 'invite' (invitación) · 'invite_result' (msg)
//                               'updating' (info | null) · 'error' (msg) · 'status' (estado, anterior, info)
//                               'called' ({ code, sign }): el profe te ha puesto en una mesa · 'class' (tb_class_all) y 'table' (tb_class_one): solo para el profe
//   Sala:     create(juego, config, { group }) · join(código) · watch(código) · resume(código) · leave() · config(parche) · start() · kick(id) · level(n)
//             again(sí) · here() · finish() · mute(id, sí) · invite(userId) · replyInvite(id, sí)
//   Cola:     queueJoin(juego, variantes) · queueLeave()
//   Partida:  act(jugada) → `tb_room` o `tb_did`; pone solo el `turnSeq`. Un `stale` no es un fallo: null, y se pinta lo que llegue
//             emote('emote' | 'phrase', id, { em, to })   id: el emoji de siempre, que va también con `em` (el emote), o la frase; to: con quién se choca. Si ahora no toca, null
//   De clase (docs/DIBUJA.md): me({ team, draws, how }) en la espera · tell(lámina) avisa al profe
//             El profe: look(clase | null) empieza o deja de ver sus mesas, y al volver de un corte se pide solo · teach(clase, orden, más) manda en ellas
//
// Las promesas se rechazan con un RoomError (room-client.js); si es por la conexión, con `isNetwork: true`.
// Orden: un `tb_room` con un `seq` menor que el que ya se tiene de ESA mesa se tira. Un corte no pierde lo que se estaba pidiendo: al volver se
// manda otra vez con el mismo `rid`, y el servidor no lo hace dos veces.
import { ws } from '/js/core/ws.js';
import { C2S, S2C, RID, LOOSE, newRid } from '/shared/clasicos/online.js';
import { SILENT_ERRORS } from '/shared/emotes.js';
import { roomClient as rc, RoomError } from './room-client.js';
import * as vuelta from './vuelta.js';      // una pestaña de la versión anterior no tiene olvida()

const REQUEST_TIMEOUT = 9000, SESSION_TIMEOUT = 10_000;

const listeners = new Map();          // evento → Set<fn>
const pending = new Map();            // rid → { type, data, resolve, reject, timer, sent }
const invites = new Map();            // id → invitación
let room = null, lastSession = null, queue = null, updating = null;
let fresh = false;                    // ¿ha llegado `tb_session` en ESTA conexión?
let asked = false;                    // …¿y se ha pedido?
let waiters = [];
let askTimer = 0;                     // lo que se espera el `tb_session` tras una actualización
let leaveLater = null;                // código de la mesa de la que se salió con la conexión cortada
let looking = null;                   // la clase cuyas mesas está viendo el profe

function emit(event, ...args) {
  for (const fn of [...(listeners.get(event) ?? [])]) { try { fn(...args); } catch (e) { console.error('[Clásicos]', event, e); } }
}
function setRoom(next) {
  const prev = room;
  room = next;
  if (next || prev) emit('room', next, prev);
}
function settle(rid, how, value) {
  const p = pending.get(rid);
  if (!p) return false;
  pending.delete(rid); clearTimeout(p.timer);
  p[how](value);
  return true;
}
const roomError = (msg) => Object.assign(new RoomError(msg), ['server_restarting', 'timeout'].includes(msg.code) && { isNetwork: true });
const rejectAll = (code) => { for (const rid of [...pending.keys()]) settle(rid, 'reject', roomError({ code })); };
const failWaiters = (code) => { for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.reject(roomError({ code })); } };

/** El juego se actualiza: la mesa se queda como está y nadie sale de su pantalla. Lo que se pedía se da por perdido: el servidor nuevo no lo recuerda. */
function startUpdating() {
  rejectAll('server_restarting');
  if (updating || !(room || queue)) return;
  updating = { since: Date.now(), code: room?.code ?? null };
  emit('updating', updating);
}
function endUpdating(change) {
  const was = updating;
  updating = null;
  change();
  if (was) emit('updating', null);
}

function ask() {
  asked = ws.send(C2S.session, {}, { queue: false });
  clearTimeout(askTimer);
  if (asked && updating) askTimer = setTimeout(noTables, SESSION_TIMEOUT);
}
/** Tras una actualización, el servidor no sabe nada de mesas (se ha vuelto a una versión anterior): la partida se ha perdido. Que nadie se quede esperando. */
function noTables() {
  clearTimeout(askTimer);
  if (fresh || ws.status !== 'open') return;
  const code = room?.code ?? updating?.code ?? null;
  lastSession = null; queue = null;
  failWaiters('client_outdated');
  if (code) emit('left', { t: S2C.left, code, reason: 'lost' });
  endUpdating(() => { if (room) setRoom(null); });
}
const put = (rid) => { const p = pending.get(rid); return ws.send(p.type, { ...p.data, rid }, { queue: false }); };

/** Pide algo y espera su respuesta, que trae el mismo `rid`. */
function request(type, data = {}, { timeout = REQUEST_TIMEOUT } = {}) {
  return new Promise((resolve, reject) => {
    if (updating && ws.status !== 'open') { reject(roomError({ code: 'server_restarting', re: type })); return; }
    const rid = newRid();
    pending.set(rid, { type, data, resolve, reject, timer: 0 });
    // sin conexión en este momento, pero volviendo: sale en cuanto vuelva, si no tarda
    if (!put(rid) && ws.status !== 'reconnecting') { pending.delete(rid); reject(roomError({ code: 'offline', re: type })); return; }
    pending.get(rid).timer = setTimeout(() => settle(rid, 'reject', roomError({ code: 'timeout', re: type })), timeout);
  });
}

const handlers = {
  hello() {
    fresh = false; asked = false;
    // quien no tiene nada entre manos no pregunta: si le espera una mesa o una invitación, el servidor lo dice él solo
    if (room || queue || updating || leaveLater || waiters.length) ask();
    for (const rid of [...pending.keys()]) put(rid);
    // ver las mesas de una clase va con la conexión: con una nueva, se vuelve a pedir
    if (looking !== null && ![...pending.values()].some((p) => p.type === C2S.class)) request(C2S.class, { group: looking }).catch(() => {});
  },
  server_restarting() { startUpdating(); },
  [S2C.session](msg) {
    let m = msg;
    if (leaveLater && m.table?.code === leaveLater) { ws.send(C2S.leave, { rid: newRid() }, { queue: false }); m = { ...m, table: null }; } else leaveLater = null;
    // otra pestaña de la misma cuenta ha vuelto antes: la mesa es de la que la estaba enseñando
    if (!fresh && room && m.table?.code === room.code) request(C2S.resume, { code: room.code }).catch(() => {});
    lastSession = m; fresh = true; clearTimeout(askTimer);
    if (m.table?.batch) vuelta.deTorneo?.(m.table.code);      // una mesa de torneo: a ella se vuelve por el torneo (docs/TORNEO-AJEDREZ.md §7.1)
    invites.clear();
    for (const inv of m.invites ?? []) invites.set(inv.id, inv);
    if (!m.queue && queue) { queue = null; emit('queue', { state: 'out', reason: 'left' }); }
    if (!m.table) endUpdating(() => { if (room) setRoom(null); });
    emit('session', m);
    for (const inv of invites.values()) emit('invite', inv);
    if (m.called) emit('called', m.called);
    for (const w of waiters.splice(0)) { clearTimeout(w.timer); w.resolve(m); }
  },
  [S2C.room](m) {
    if (m.code === leaveLater) return;
    if (room?.code === m.code && m.seq < room.seq) return;
    if (lastSession) lastSession = { ...lastSession, table: { code: m.code, game: m.game, phase: m.phase, ...(m.batch && { batch: true }) } };
    queue = null;
    if (m.batch) vuelta.deTorneo?.(m.code);
    endUpdating(() => setRoom(m));
  },
  [S2C.left](m) {
    if (m.code === leaveLater) leaveLater = null;
    if (lastSession?.table?.code === m.code) lastSession = { ...lastSession, table: null };
    emit('left', m);
    if (!room || room.code === m.code) endUpdating(() => setRoom(null));
  },
  [S2C.queue](m) { queue = m.state === 'searching' ? m : null; endUpdating(() => emit('queue', m)); },
  [S2C.emote](m) { emit('emote', m); },
  [S2C.invite](m) { invites.set(m.invite.id, m.invite); emit('invite', m.invite); },
  [S2C.inviteResult](m) { emit('invite_result', m); },
  [S2C.called](m) { emit('called', m.called); },
  [S2C.classAll](m) { emit('class', m); },
  [S2C.classOne](m) { emit('table', m); },
};

ws.on('*', (m) => {
  const mine = typeof m.rid === 'string' && RID.test(m.rid);
  if (m.t === 'error') {
    if (m.code === 'unknown_type' && asked && !fresh && (!m.re || m.re === C2S.session)) { noTables(); return; }
    if (!mine) return;
    // al repetir un «Salir» que ya se había hecho no queda mesa de la que salir
    if (m.code === 'not_in_room' && pending.get(m.rid)?.type === C2S.leave) { settle(m.rid, 'resolve', null); if (room) setRoom(null); return; }
    if (!settle(m.rid, 'reject', roomError(m))) emit('error', m);
    return;
  }
  handlers[m.t]?.(m);
  if (mine) settle(m.rid, 'resolve', m);      // después de aplicarla, para que quien espera ya vea lo nuevo
});

ws.onStatus((status, prev, info) => {
  if (status !== 'open') {
    fresh = false; asked = false; clearTimeout(askTimer);
    if (info?.code === 1001) startUpdating();
  }
  if (status === 'closed') {
    rejectAll('offline');
    updating = null; failWaiters('offline');
    // cierre limpio: ha salido de su cuenta
    if (info?.code === 1000 || !info?.code) { lastSession = null; queue = null; looking = null; invites.clear(); leaveLater = null; if (room) setRoom(null); }
  }
  emit('status', status, prev, info);
});

// con una mesa abierta hay prisa por volver; también si es una sala de las otras
const { hurry } = ws;
ws.hurry = () => !!(room || queue || updating) || !!hurry?.();

const roomOf = (promise) => promise.then(() => room);

export const tables = {
  get room() { return room; },
  get session() { return lastSession; },
  get queue() { return queue; },
  get updating() { return updating; },
  get invites() { return [...invites.values()]; },

  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },
  onRoom(fn) { return tables.on('room', fn); },

  /** Conexión abierta y `tb_session` recibido en ella. */
  async connect({ timeout = 10_000 } = {}) {
    await rc.connect({ timeout });
    if (fresh && ws.status === 'open') return lastSession;
    return new Promise((resolve, reject) => {
      const w = { resolve, reject, timer: setTimeout(() => { waiters = waiters.filter((x) => x !== w); reject(roomError({ code: 'timeout' })); }, timeout) };
      waiters.push(w);
      if (ws.status === 'open' && !asked) ask();
    });
  },

  create: (game, config = {}, { group = null } = {}) => roomOf(request(C2S.create, { game, config, ...(group && { group }) })),
  join: (code) => roomOf(request(C2S.join, { code })),
  watch: (code) => roomOf(request(C2S.watch, { code })),
  resume: (code) => roomOf(request(C2S.resume, code ? { code } : {})),
  /** Sin conexión también se sale: se le dice al servidor en cuanto vuelva. */
  async leave() {
    const code = room?.code ?? lastSession?.table?.code ?? null;
    if (ws.status !== 'open') { leaveLater = code; updating = null; if (['playing', 'paused'].includes(room?.phase)) vuelta.olvida?.(code); if (lastSession) lastSession = { ...lastSession, table: null }; setRoom(null); return; }      // y nadie ofrece volver
    await request(C2S.leave);
  },
  config: (patch) => roomOf(request(C2S.config, { patch })),
  start: () => roomOf(request(C2S.start)),
  kick: (id) => roomOf(request(C2S.kick, { id })),
  level: (level) => roomOf(request(C2S.level, { level })),
  again: (yes = true) => roomOf(request(C2S.again, { yes })),
  here: () => roomOf(request(C2S.here)),
  finish: () => roomOf(request(C2S.finish)),
  /** Contesta `tb_did`, sin mesa: se apunta aquí en `you.muted`, que es lo que miran la espera y el final. */
  async mute(id, on = true) {
    const code = room?.code, did = await request(C2S.mute, { id, on });
    if (room?.you && room.code === code) { room.you = { ...room.you, muted: [...(room.you.muted ?? []).filter((x) => x !== id), ...(on ? [id] : [])] }; emit('muted'); }
    return did;
  },
  me: (patch) => roomOf(request(C2S.me, patch)),
  tell: (sheet) => request(C2S.tell, { sheet }),
  look(group) { looking = group; return request(C2S.class, { group }); },
  teach: (group, what, more = {}) => request(C2S.classDo, { group, do: what, ...more }),
  invite: (userId) => request(C2S.invite, { userId }),
  replyInvite(id, accept) {
    invites.delete(id);
    if (!accept) { ws.send(C2S.inviteReply, { rid: newRid(), id, accept: false }, { queue: false }); return Promise.resolve(null); }
    return roomOf(request(C2S.inviteReply, { id, accept: true }));
  },
  queueJoin: (game, variants) => request(C2S.queue, { game, variants }),
  queueLeave: () => request(C2S.queueLeave),
  /** Que ahora no toque, que no sea suyo o que ya no se pueda chocar no se dice nunca: contaría en alto que a alguien le ha ido mal. */
  async emote(kind, id, more) {
    try { return await request(C2S.emote, { kind, id, ...more }); } catch (e) { if (SILENT_ERRORS.includes(e.code)) return null; throw e; }
  },

  /** Una jugada (§6.3). Las sueltas (`call`, `catch`, `side`) no dependen de por dónde vaya el turno. */
  async act(move) {
    try { return await request(C2S.act, { ...(!LOOSE.includes(move.type) && { turnSeq: room?.turnSeq ?? 0 }), move }); } catch (e) { if (e.code === 'stale') return null; throw e; }
  },

  serverNow: () => ws.serverNow(),
  toLocal: (ms) => ws.toLocal(ms),
  left: (ms) => Math.max(0, ms - ws.serverNow()),
};
