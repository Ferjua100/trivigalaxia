// Torneo de ajedrez (docs/TORNEO-AJEDREZ.md): registra en la pasarela los mensajes `ct_…` (§8.1) y los traduce a operaciones del torneo
// (tournament-chess-lib/). Aquí solo van la validación, los topes de frecuencia (RATES) y la respuesta. Modelo: realtime/tournament.js. El hub queda en
// ctx.services.chessTournaments, para las rutas, los otros juegos y los tests: srv.services.chessTournaments.setTimings({ scale: 0.01 }).
//
// EL NOMBRE DE ESTE ARCHIVO IMPORTA (§10), y lo vigila tests/integration/torneo-ajedrez-apagado.test.js. Los módulos se cargan por orden alfabético y se
// cierran al revés: con «tournament-chess.js» se carga DESPUÉS de classics.js (las mesas, ctx.services.tableRooms) y se cierra ANTES, así que al apagar el
// torneo escribe sus partidas cuando sus mesas aún están vivas. Con «chess-tournament.js» era al revés: al llegarle el turno ya no quedaba ninguna que leer.
// Al arrancar, index.js llama primero a tableRooms.recover() y después a chessTournaments.recover().
//
// Siempre con cuenta: ningún mensaje admite invitados (§5). Lo que no esté aquí se rechaza.
import { C2S, CHESS_TOURNAMENT, HOST_DOES, LATER_TABLES, LIMITS, MISSING_DOES, RATES, RESULTS, S2C, TABLE_DOES } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { parseRoomCode, rtError } from './lib/config.js';
import { createHub } from './tournament-chess-lib/hub.js';

// Códigos que no existen, por dirección: el mismo contador que en las demás salas, para que probar a ciegas cueste igual.
const JOIN_MISSES_PER_IP = Object.freeze({ windowMs: 60_000, max: 60 });
const JOIN_MISS_MESSAGE = 'Has probado muchos códigos seguidos. Espera un poquito.';
const TOO_FAST = '¡Qué deprisa! Espera un poquito y sigue.';
const oneOf = (value, label, field, list) => v.oneOf(value, label, [...list], { field });
const idOf = (value, field = 'id') => v.id(value, 'torneo', { field });
const tableN = (value) => v.int(value, 'tablero', { field: 'n', min: 1, max: 20 });

export default function register(ctx) {
  const { gateway } = ctx;
  if (ctx.services[CHESS_TOURNAMENT.hub]) throw new Error(`El servicio «${CHESS_TOURNAMENT.hub}» ya existe`);
  const hub = createHub(ctx);
  ctx.services[CHESS_TOURNAMENT.hub] = hub;
  ctx.registry.onClose(() => hub.close());
  ctx.services.control.onChange(() => hub.controlChanged());
  // GET /api/me → notices.chessTournament: su torneo abierto ({ code, phase, role }) o null. Con eso, quien carga en otra pantalla ve la banda de vuelta sin
  // pedir nada más (una pestaña anterior no mira esta clave).
  ctx.registry.addMeNotice('chessTournament', (user) => { const room = hub.roomOf(`u${user.id}`); return room ? { code: room.code, phase: room.phase, role: room.role } : null; });
  // Lo que se paga al llegar a la ceremonia es de la parte C (§12): `createPrizes(hub)` → { pay(tournamentId) }. Si aún no está, el torneo se juega igual y no paga.
  import('./tournament-chess-lib/prizes.js').then((module) => { hub.prizes ??= (module.createPrizes ?? module.default)?.(hub) ?? null; }).catch((err) => { if (err?.code !== 'ERR_MODULE_NOT_FOUND') ctx.log.error('torneo de ajedrez: no se han podido cargar los premios:', err); });

  gateway.onDisconnect((conn) => hub.disconnected(conn));

  const limit = (conn, name, message = TOO_FAST) => ctx.limiter.consume(`ct-${name}`, conn.key, RATES[name], message);
  /** `reply`: tipo del mensaje que contesta a este; es el que lleva de vuelta el `rid`. `rate`: con qué tope cuenta. */
  const on = (type, reply, handler, { rate = 'other' } = {}) => gateway.on(type, (conn, msg) => {
    if (rate) limit(conn, rate);
    hub.attend(conn, msg, reply, handler);
  }, { guests: false });

  // ───────── crear, abrir, entrar y salir ─────────
  on(C2S.create, S2C.made, (conn, msg) => {
    limit(conn, 'create', 'Has creado muchos torneos seguidos. Espera un poquito.');
    const { t, rid, ...data } = msg;
    hub.send(conn, { t: S2C.made, id: hub.create(conn, data) });
  }, { rate: null });
  on(C2S.open, S2C.state, (conn, msg) => { hub.open(conn, idOf(msg.id)); });
  /** Entrar con un código: con su tope y con el contador de códigos fallados por dirección. `enter`: lo que se hace con el código. */
  const withCode = (conn, raw, enter, missed = 'room_not_found') => {
    limit(conn, 'join', JOIN_MISS_MESSAGE);
    const code = parseRoomCode(raw), misses = ctx.limiter.peek('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
    if (!misses.allowed) throw errors.rateLimited(JOIN_MISS_MESSAGE, { retryAfterSeconds: Math.ceil(misses.retryAfterMs / 1000) });
    try { enter(code); } catch (err) {
      if (err?.code === missed) ctx.limiter.hit('rt-join-miss', conn.ip, JOIN_MISSES_PER_IP);
      throw err;
    }
  };
  on(C2S.join, S2C.state, (conn, msg) => {
    if (msg.code === undefined || msg.code === null) { limit(conn, 'join', JOIN_MISS_MESSAGE); hub.join(conn, { id: idOf(msg.id) }); return; }
    withCode(conn, msg.code, (code) => hub.join(conn, { code }));
  }, { rate: null });
  on(C2S.board, S2C.state, (conn, msg) => { hub.board(conn, parseRoomCode(msg.code)); });
  on(C2S.resume, S2C.state, (conn, msg) => {
    // quien ya tiene sitio vuelve sin más; quien no lo tiene y trae un código está ENTRANDO, y pasa por el mismo cerrojo que `ct_join`
    if (msg.code === undefined || msg.code === null || hub.seats.has(conn.key)) { limit(conn, 'other'); hub.resume(conn, msg.code === undefined || msg.code === null ? null : parseRoomCode(msg.code)); return; }
    withCode(conn, msg.code, (code) => hub.resume(conn, code), 'not_in_room');
  }, { rate: null });
  on(C2S.leave, S2C.left, (conn, msg) => { hub.leave(conn, msg.forGood === undefined ? false : v.boolean(msg.forGood, 'para siempre', { field: 'forGood' })); });

  // ───────── quien lo lleva ─────────
  on(C2S.start, S2C.state, (conn) => { hub.flow.start(hub.bossOf(conn)); });
  on(C2S.do, S2C.state, (conn, msg) => {
    const tour = hub.bossOf(conn), what = oneOf(msg.do, 'orden', 'do', HOST_DOES.class);
    if (!HOST_DOES[tour.kind].includes(what)) throw rtError('not_host', 'Eso solo se puede en un torneo de clase.', 403);
    hub.flow.command(tour, what, { tables: msg.tables === undefined ? 'save' : oneOf(msg.tables, 'qué hacer con las partidas', 'tables', LATER_TABLES) });
  });
  on(C2S.table, S2C.state, (conn, msg) => {
    const tour = hub.teacherOf(conn), what = oneOf(msg.do, 'orden', 'do', TABLE_DOES);
    hub.flow.table(tour, tableN(msg.n), what, what === 'result' ? oneOf(msg.result, 'resultado', 'result', RESULTS) : null);
  });
  on(C2S.missing, S2C.state, (conn, msg) => { hub.flow.decide(hub.teacherOf(conn), oneOf(msg.do, 'orden', 'do', MISSING_DOES)); });

  // ───────── mirar e invitar ─────────
  on(C2S.look, S2C.boards, (conn, msg) => {
    if (!Array.isArray(msg.n) || msg.n.length > LIMITS.look) throw errors.validation(`Puedes mirar ${LIMITS.look} partidas a la vez.`, { field: 'n' });
    hub.look(conn, [...new Set(msg.n.map(tableN))]);
  });
  on(C2S.invite, S2C.inviteSent, (conn, msg) => { limit(conn, 'invite'); hub.invite(conn, v.id(msg.userId, 'jugador', { field: 'userId' })); }, { rate: null });
}
