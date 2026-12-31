// TriviGalaxia — CLIENTE DEL TORNEO (docs/TORNEO.md §8). Va al lado de room-client.js y de board-client.js, con las mismas costumbres: comparten la
// conexión (core/ws.js); el servidor manda y aquí solo se guarda lo último que ha dicho.
//
//   import { tournaments } from '/js/online/tournament-client.js';
//
//   await tournaments.connect({ guest, timeout })   abre la conexión si hace falta y resuelve con el `to_session` (idempotente)
//   tournaments.tour · .you · .people · .session · .invites · .person(id)       lo último de `to_state`, `to_people` y `to_session`, o null
//   tournaments.on(evento, fn)                       devuelve la cancelación. Eventos: 'state' ({ tour, you } | null, anterior) · 'people' (lista) · 'session' (msg)
//       'left' · 'kicked' · 'closed' (msg) · 'pulse' · 'moment' · 'cheers' · 'watch' (msg) · 'invite' (invitación) · 'invite_result' (msg) · 'error' (msg)
//       'status' (estado, anterior, info)
//   create(kind, config) · join(code, name?) · resume() · leave()       con la respuesta del servidor, o un RoomError (room-client.js)
//   act(acción, datos?)     lo demás; `acción`, clave de C2S: act('hello', { i: 2 }), act('host', { do: 'pause' })
//   left(endsAt) · toLocal(ms) · serverNow()        con el reloj del servidor
//
// El duelo no llega por aquí: es la sala de room-client.js (`room.mode === 'duel'`), y se contesta con su `answer`.
// Orden: `seq` crece con cada cambio del torneo; un mensaje con uno menor que el último de ESTE torneo se tira.
import { ws } from '/js/core/ws.js';
import { C2S, S2C } from '/shared/torneo/online.js';
import { roomClient as rc, RoomError } from './room-client.js';

const REQUEST_TIMEOUT = 9000;
const listeners = new Map(), pending = new Map(), invites = new Map(), faces = new Map();
let state = null, people = null, session = null, ridN = 0, waiters = [];
let fresh = false, asked = false;                    // ¿ha llegado `to_session` en ESTA conexión? ¿Y se ha pedido?
let recalling = false;                               // se ha vuelto a pedir el sitio porque faltaba la lista de la gente
const seqs = { people: 0, state: 0 };

function emit(event, ...args) { for (const fn of [...(listeners.get(event) ?? [])]) { try { fn(...args); } catch (e) { console.error('[Torneo]', event, e); } } }
function setState(next) { const prev = state; state = next; if (next || prev) emit('state', next, prev); }
function forget() { people = null; faces.clear(); seqs.people = seqs.state = 0; setState(null); }
const roomError = (msg) => new RoomError(msg);
function settle(rid, how, value) {
  const p = pending.get(rid);
  if (!p) return false;
  pending.delete(rid); clearTimeout(p.timer); p[how](value);
  return true;
}
const rejectAll = (code) => { for (const rid of [...pending.keys()]) settle(rid, 'reject', roomError({ code })); };
const wake = (how, value) => { for (const w of waiters.splice(0)) { clearTimeout(w.timer); w[how](value); } };
function ask() { asked = ws.send(C2S.session, {}, { queue: false }); }
function request(type, data = {}) {
  return new Promise((resolve, reject) => {
    const rid = `to${++ridN}`;
    if (!ws.send(type, { ...data, rid }, { queue: false })) { reject(roomError({ code: 'offline', re: type })); return; }
    pending.set(rid, { resolve, reject, timer: setTimeout(() => settle(rid, 'reject', roomError({ code: 'timeout', re: type })), REQUEST_TIMEOUT) });
  });
}

/** Ya no hay sitio: `event` lleva el porqué. */
const out = (event) => (msg) => { if (session) session = { ...session, room: null }; emit(event, msg); if (!state || state.tour.code === msg.code) forget(); };
const handlers = {
  hello() { fresh = asked = false; seqs.people = seqs.state = 0; if (state || waiters.length) ask(); },
  [S2C.session](msg) {
    session = msg; fresh = true;
    invites.clear();
    for (const invite of msg.invites ?? []) invites.set(invite.id, invite);
    if (!msg.room) forget();
    // la misma cuenta ha vuelto antes en otra pestaña: el sitio es de la que lo estaba enseñando
    else if (!msg.room.here && state?.tour.code === msg.room.code) request(C2S.resume).catch(() => {});
    emit('session', msg);
    for (const invite of invites.values()) emit('invite', invite);
    wake('resolve', msg);
  },
  [S2C.people](msg) {
    if (msg.seq < seqs.people) return;
    seqs.people = msg.seq; people = msg.people; faces.clear();
    for (const person of people) faces.set(person.id, person);
    emit('people', people);
  },
  [S2C.state](msg) {
    // al recargar con la conexión ya abierta, este módulo puede llegar después de `to_people`: sin la lista no se pinta (todos salían «…») y se vuelve
    // a pedir el sitio, que trae las dos cosas en orden
    if (!people && !msg.rid) {
      if (!recalling) { recalling = true; request(C2S.resume).catch(() => {}).finally(() => { recalling = false; }); }
      return;
    }
    if (state?.tour.code === msg.tour.code && msg.seq < seqs.state) return;
    seqs.state = msg.seq;
    if (session) session = { ...session, room: { code: msg.tour.code, kind: msg.tour.kind, phase: msg.tour.phase, role: msg.you.role, here: true } };
    setState({ now: msg.now, seq: msg.seq, tour: msg.tour, you: msg.you });
  },
  [S2C.left]: out('left'), [S2C.kicked]: out('kicked'), [S2C.closed]: out('closed'),
  [S2C.pulse]: (msg) => emit('pulse', msg), [S2C.moment]: (msg) => emit('moment', msg), [S2C.cheers]: (msg) => emit('cheers', msg), [S2C.watch]: (msg) => emit('watch', msg),
  [S2C.invite](msg) { invites.set(msg.invite.id, msg.invite); emit('invite', msg.invite); },
  [S2C.inviteResult]: (msg) => emit('invite_result', msg),
  [S2C.inviteClosed]: (msg) => invites.delete(msg.inviteId),
};
ws.on('*', (msg) => {
  const mine = typeof msg.rid === 'string' && /^to\d+$/.test(msg.rid);
  if (msg.t === 'error') { if (mine && !settle(msg.rid, 'reject', roomError(msg))) emit('error', msg); return; }
  handlers[msg.t]?.(msg);
  if (mine) settle(msg.rid, 'resolve', msg);         // después de aplicarlo, para que la promesa ya vea lo nuevo
});
ws.onStatus((status, prev, info) => {
  if (status !== 'open') { fresh = asked = false; rejectAll('offline'); }
  if (status === 'closed') {
    wake('reject', roomError({ code: 'offline' }));
    if (info?.code === 1000 || !info?.code) { session = null; invites.clear(); forget(); }      // cierre limpio: ha salido de su cuenta
  }
  emit('status', status, prev, info);
});
// con un torneo abierto hay prisa por volver
const { hurry } = ws;
ws.hurry = () => !!state || !!hurry?.();

export const tournaments = {
  get tour() { return state?.tour ?? null; },
  get you() { return state?.you ?? null; },
  get people() { return people; },
  get session() { return session; },
  get invites() { return [...invites.values()]; },
  person: (id) => faces.get(id) ?? null,
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },
  async connect({ guest = false, timeout = 10_000 } = {}) {
    await rc.connect({ guest, timeout });
    if (fresh && ws.status === 'open') return session;
    return new Promise((resolve, reject) => {
      const w = { resolve, reject, timer: setTimeout(() => { waiters = waiters.filter((x) => x !== w); reject(roomError({ code: 'timeout' })); }, timeout) };
      waiters.push(w);
      if (ws.status === 'open' && !asked) ask();
    });
  },
  create: (kind, config) => request(C2S.create, { kind, config }),
  join: (code, name) => request(C2S.join, { code, ...(name && { name }) }),
  resume: () => request(C2S.resume),
  leave: () => request(C2S.leave),
  act: (action, data) => request(C2S[action], data),
  serverNow: () => ws.serverNow(),
  toLocal: (ms) => ws.toLocal(ms),
  left: (ms) => Math.max(0, ms - ws.serverNow()),
};
