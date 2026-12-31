// TriviGalaxia — CLIENTE DEL TORNEO DE AJEDREZ (docs/TORNEO-AJEDREZ.md §8). Hermano de tournament-client.js y de tables-client.js, con sus costumbres:
// comparte la conexión (core/ws.js), el servidor manda y aquí solo se guarda lo último que ha dicho. La partida no va por aquí: es una mesa de
// tables-client.js (`you.table.code`), con los `tb_…` de siempre.
//
//   import { chessTournament } from '/js/online/chess-tournament-client.js';      // chessTournament.client es el mismo objeto
//
//   await chessTournament.connect()                  abre la conexión si hace falta (idempotente)
//   .tour · .you · .host · .people · .person(id)     lo último de `ct_state`, o null. `people` se conserva: el servidor solo la manda cuando cambia
//   .role                                            'player' (juega: llega `you`) | 'host' (lo lleva sin jugar: llega `host`) | 'board' (esta conexión es la pizarra) | null
//   .boards → Map n → { n, b, t, l, c, k, p, at }    los tableros en pequeño (`ct_boards`); `at`: cuándo llegó, en la hora de aquí
//   .clock(mesa, color)                              lo que le queda a ese reloj AHORA: corre aquí, si la mesa se juega y el torneo no está en pausa
//   .on(evento, fn) → cancelar                       'state' ({ tour, you, host } | null, anterior) · 'people' (lista) · 'boards' (Map, las que han cambiado)
//                                                    'left' (msg) · 'opened' (msg) · 'invite' (msg) · 'invite_sent' (msg) · 'error' (msg) · 'status' (estado, anterior, info)
//   create(datos) → { id }                           `ct_create`: lo que vale lo dice createProblem() de /shared/clasicos/ajedrez/torneo-online.js
//   open(id) · join({ id } | { code } | 'CÓDIGO') · board(code) · resume(code) · start()      → el estado ({ tour, you, host })
//   leave({ forGood }) · do(qué, { tables }) · table(n, qué, { result }) · missing('wait' | 'next') · look([n…]) · invite(userId)
//   left(ms) · toLocal(ms) · serverNow()             con el reloj del servidor
//
// Las promesas se rechazan con un RoomError (room-client.js): `code` es uno de ERRORS o de los de siempre; por la conexión, `isNetwork`.
// Tras un corte se vuelve a pedir el sitio solo (`ct_resume`, o `ct_board` si era la pizarra) y lo que se miraba (`ct_look`).
import { ws } from '/js/core/ws.js';
import { C2S, S2C, ERRORS, ALREADY_ELSEWHERE } from '/shared/clasicos/ajedrez/torneo-online.js';
import { roomClient as rc, RoomError } from './room-client.js';

const REQUEST_TIMEOUT = 9000;
const listeners = new Map(), pending = new Map(), faces = new Map(), boards = new Map();
let state = null, people = null, board = false, ridN = 0, looking = [];      // board: esta conexión se ha declarado pizarra (`ct_board`)

function emit(event, ...args) { for (const fn of [...(listeners.get(event) ?? [])]) { try { fn(...args); } catch (e) { console.error('[Torneo de ajedrez]', event, e); } } }
function setState(next) { const prev = state; state = next; if (next || prev) emit('state', next, prev); }
function forget() { people = null; board = false; looking = []; faces.clear(); boards.clear(); setState(null); }
/** Los errores propios traen su frase de ERRORS; `already_in_room` sin `details`, la de «recarga la página» (§7.2). */
const roomError = (msg) => Object.assign(new RoomError({ ...msg, message: msg.message ?? ERRORS[msg.code] ?? (msg.code === 'already_in_room' && !msg.details ? ALREADY_ELSEWHERE : undefined) }), ['server_restarting', 'timeout'].includes(msg.code) && { isNetwork: true });
function settle(rid, how, value) {
  const p = pending.get(rid);
  if (!p) return false;
  pending.delete(rid); clearTimeout(p.timer); p[how](value);
  return true;
}
const rejectAll = (code) => { for (const rid of [...pending.keys()]) settle(rid, 'reject', roomError({ code })); };
function request(type, data = {}) {
  return new Promise((resolve, reject) => {
    const rid = `ct${++ridN}`;
    if (!ws.send(type, { ...data, rid }, { queue: false })) { reject(roomError({ code: 'offline', re: type })); return; }
    pending.set(rid, { resolve, reject, timer: setTimeout(() => settle(rid, 'reject', roomError({ code: 'timeout', re: type })), REQUEST_TIMEOUT) });
  });
}
const stateOf = (promise) => promise.then(() => state);

const handlers = {
  /** Conexión nueva: el servidor no sabe que esta pestaña estaba dentro. */
  hello() {
    if (!state) return;
    const { code } = state.tour, again = looking;
    request(board ? C2S.board : C2S.resume, { code }).then(() => { if (again.length && state) request(C2S.look, { n: again }).catch(() => {}); }).catch((e) => { if (!e.isNetwork && state?.tour.code === code) { emit('left', { t: S2C.left, code, reason: e.code === 'ct_closed' ? 'dayend' : 'left' }); forget(); } });
  },
  [S2C.state](msg) {
    if (Array.isArray(msg.people)) { people = msg.people; faces.clear(); for (const p of people) faces.set(p.id, p); emit('people', people); }
    if (state && state.tour.code !== msg.tour.code) boards.clear();
    // una mesa que ya no existe no se queda pintada
    const alive = new Set(msg.tour.tables.map((x) => x.n));
    for (const n of [...boards.keys()]) if (!alive.has(n)) boards.delete(n);
    setState({ now: msg.serverTime, tour: msg.tour, you: msg.you ?? null, host: msg.host ?? null });
  },
  [S2C.boards](msg) {
    const at = ws.toLocal(msg.serverTime), changed = [];
    for (const one of msg.tables ?? []) { boards.set(one.n, { ...one, at }); changed.push(one.n); }
    emit('boards', boards, changed);
  },
  [S2C.left](msg) { emit('left', msg); if (!state || !msg.code || state.tour.code === msg.code) forget(); },
  [S2C.opened]: (msg) => emit('opened', msg),
  [S2C.invite]: (msg) => emit('invite', msg),
  [S2C.inviteSent]: (msg) => emit('invite_sent', msg),
};
ws.on('*', (msg) => {
  const mine = typeof msg.rid === 'string' && /^ct\d+$/.test(msg.rid);
  if (msg.t === 'error') { if (mine && !settle(msg.rid, 'reject', roomError(msg))) emit('error', msg); return; }
  handlers[msg.t]?.(msg);
  if (mine) settle(msg.rid, 'resolve', msg);          // después de aplicarlo, para que quien espera ya vea lo nuevo
});
ws.onStatus((status, prev, info) => {
  if (status !== 'open') rejectAll(info?.code === 1001 ? 'server_restarting' : 'offline');
  if (status === 'closed' && (info?.code === 1000 || !info?.code)) forget();      // cierre limpio: ha salido de su cuenta
  emit('status', status, prev, info);
});
// con un torneo abierto hay prisa por volver
const { hurry } = ws;
ws.hurry = () => !!state || !!hurry?.();

const client = {
  get tour() { return state?.tour ?? null; },
  get you() { return state?.you ?? null; },
  get host() { return state?.host ?? null; },
  get state() { return state; },
  get people() { return people; },
  get role() { return board ? 'board' : state?.you ? 'player' : state?.host ? 'host' : state ? 'board' : null; },
  get boards() { return boards; },
  person: (id) => faces.get(id) ?? null,
  on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(fn);
    return () => listeners.get(event).delete(fn);
  },
  connect: ({ timeout = 10_000 } = {}) => rc.connect({ timeout }),

  create: (data) => request(C2S.create, data),
  open: (id) => stateOf(request(C2S.open, { id })),
  join(where) { board = false; return stateOf(request(C2S.join, typeof where === 'string' ? { code: where } : where)); },
  board(code) { board = true; return stateOf(request(C2S.board, { code })).catch((e) => { board = false; throw e; }); },
  resume: (code = state?.tour.code) => stateOf(request(C2S.resume, { code })),
  leave: ({ forGood = false } = {}) => request(C2S.leave, forGood ? { forGood: true } : {}).then((msg) => { forget(); return msg; }),
  start: () => stateOf(request(C2S.start)),
  do: (what, { tables } = {}) => stateOf(request(C2S.do, { do: what, ...(tables && { tables }) })),
  table: (n, what, { result } = {}) => stateOf(request(C2S.table, { n, do: what, ...(result && { result }) })),
  missing: (what) => stateOf(request(C2S.missing, { do: what })),
  /** Qué mesas se miran (de 1 a 5, o ninguna). Llegan enteras, y luego solo lo que cambie. */
  look(n = []) { looking = [...n]; return request(C2S.look, { n: looking }).then(() => boards); },
  invite: (userId) => request(C2S.invite, { userId }),

  /** Lo que le queda a un reloj ahora mismo. Corre el de quien tiene el turno, si la mesa se juega, ha pasado el minuto aparte de la primera jugada (`f`) y el torneo no está en pausa. */
  clock(one, color) {
    const i = color === 'w' ? 0 : 1, ms = one?.c?.[i] ?? 0, table = state?.tour.tables.find((x) => x.n === one?.n);
    if (!one || one.t !== color || one.f || state?.tour.paused || (table && table.state !== 'playing')) return ms;
    return Math.max(0, ms - (Date.now() - one.at));
  },
  serverNow: () => ws.serverNow(),
  toLocal: (ms) => ws.toLocal(ms),
  left: (ms) => (ms == null ? 0 : Math.max(0, ms - ws.serverNow())),
};
client.client = client;
export const chessTournament = client;
export default client;
