// Clásicos · LA TINTA DE UNA MESA (docs/DIBUJA.md): lo que dibuja una persona les llega a las demás. No entiende de trazos —eso es shared/clasicos/dibuja/— ni de quién
// puede dibujar: se lo pregunta al adaptador del juego, que lo dice en `ink`. Un juego sin `ink` no gasta nada de esto.
//
//   game.ink = {
//     draws(state, seat) → id | null       la lámina en la que puede dibujar ahora ese asiento
//     sees(state, id, seat) → boolean      ¿puede verla? seat null: quien mira
//     first(state, seat) → jugada | null   si el juego aún no sabe que ya hay una raya, la jugada con la que se entera
//   }
//
// Va por fuera de `tb_room`: no cambia `seq`, no gasta su sitio y no pasa por el estado. Lo guardado está en `room.ink`, que es JSON: con un reinicio se guarda y vuelve con la
// mesa (restart.js), y se borra con ella.
import { newInk, read, take, wipe } from '../../../shared/clasicos/dibuja/laminas.js';
import { WIRE } from '../../../shared/clasicos/dibuja/tinta.js';

/** Con esto sin salir por su conexión, a esa pantalla no se le manda más tinta: cuando se vacía, se le dice por dónde va el dibujo y ella pide lo que le falta. */
const FULL_BYTES = 32 * 1024, LOW_BYTES = 4 * 1024, LOOK_MS = 500;
const GETS = Object.freeze({ windowMs: 10_000, max: 60 }), CLASS_GETS = Object.freeze({ windowMs: 10_000, max: 240 });

export function createInk(hub) {
  const { ctx } = hub, late = new Map();                       // conexión → Map(lámina → mesa): de cuáles no se le ha mandado algo
  let looking = null;

  const inkOf = (room) => (room.ink?.game === room.gameId ? room.ink : (room.ink = newInk(room.gameId)));
  const seatOf = (conn) => { const seat = hub.closed ? null : hub.seats.get(conn.key); return seat?.member.conn === conn && hub.gameOf(seat.room).ink ? seat : null; };
  const stateOf = (room) => room.engine?.t.state ?? null;
  const piece = (sheet, { v, at, d }, code = null) => ({ t: WIRE.put, ...(code && { code }), sheet, ...(v && { v }), at, d }), nameOf = ({ sheet }) => (typeof sheet === 'string' ? sheet.slice(0, 8) : '');

  /** Manda un trozo a quien pueda ver esa lámina. */
  function show(room, id, part, except = null) {
    const { sees } = hub.gameOf(room).ink, state = stateOf(room), ready = [], eyes = [];
    const can = (conn, list, code) => {
      if (conn.ws.bufferedAmount < FULL_BYTES && !late.has(conn)) { list.push(conn); return; }
      if (!late.has(conn)) late.set(conn, new Map());
      late.get(conn).set(`${code}/${id}`, { room, id, code });
      looking ??= hub.later(LOOK_MS, look);
    };
    for (const { conn, seat } of room.members.values()) if (conn?.open && conn !== except && sees(state, id, seat)) can(conn, ready, '');
    for (const conn of hub.teacher.eyes(room)) can(conn, eyes, room.code);                    // el profe mira varias a la vez: con el código de la mesa
    ctx.gateway.broadcast(ready, piece(id, part));
    if (eyes.length) ctx.gateway.broadcast(eyes, piece(id, part, room.code));
  }
  function look() {
    looking = null;
    for (const [conn, sheets] of late) {
      if (conn.open && conn.ws.bufferedAmount > LOW_BYTES) continue;
      late.delete(conn);
      if (!conn.open) continue;
      for (const { room, id, code } of sheets.values()) { const sheet = room.closed ? null : room.ink?.sheets[id]; if (sheet) conn.send(piece(id, { v: sheet.v, at: sheet.log.length, d: '' }, code)); }
    }
    if (late.size) looking = hub.later(LOOK_MS, look);
  }

  return {
    /** Llega tinta. Nunca se contesta con un error: con `no`, y red.js sabe qué hacer. */
    put(conn, msg) {
      const place = seatOf(conn);
      if (!place) return;
      const { room, member } = place, { ink } = hub.gameOf(room), sheet = nameOf(msg), v = Number.isSafeInteger(msg.v) ? msg.v : 0;
      const answer = (rest) => conn.send({ t: WIRE.got, sheet, ...(v && { v }), ...rest });
      const id = room.phase === 'playing' && member.seat !== null ? ink.draws(stateOf(room), member.seat) : null;
      if (!id || id !== sheet) { answer({ no: 'late' }); return; }
      if (room.engine.phase() === 'paused') { answer({ no: 'wait' }); return; }
      const got = take(inkOf(room), stateOf(room), id, { v, at: msg.at, d: msg.d }, ctx.now());
      answer(got.no ? got : { at: got.at + got.d.length });
      if (!got.d) return;
      show(room, id, { v, ...got }, conn);
      const first = ink.first?.(stateOf(room), member.seat);
      hub.run(room, () => { room.engine.here(member.seat); if (first) room.engine.act(member.seat, first); });      // está dibujando: ni descansa ni se queda sin turno
    },
    /** Alguien pide lo que le falta de una lámina. */
    get(conn, msg) {
      const sheet = nameOf(msg), { v, have } = msg;
      if (typeof msg.code === 'string') {                                                      // el profe, de una mesa de la clase que está mirando. A quien no lo es, nada: ni si ese código existe
        ctx.limiter.consume('tb-ink-get-class', conn.key, CLASS_GETS);
        const asked = hub.teacher.roomFor(conn, msg.code);
        if (asked) conn.send(piece(sheet, read(inkOf(asked), sheet, { v, have }), asked.code));
        return;
      }
      const place = seatOf(conn), state = place && stateOf(place.room);
      if (!state) return;
      ctx.limiter.consume('tb-ink-get', conn.key, GETS);
      conn.send(hub.gameOf(place.room).ink.sees(state, sheet, place.member.seat) ? piece(sheet, read(inkOf(place.room), sheet, { v, have })) : { t: WIRE.put, sheet, none: true });
    },
    /** El profe deja en blanco una lámina: se borra en todas las pantallas, también en la de quien dibuja. */
    wipe(room, id) { if (room.ink && Object.hasOwn(room.ink.sheets, id)) show(room, id, wipe(room.ink, id, ctx.now())); },
    /** El dibujo tal y como está, para el panel del profe y para guardar uno que se avisa. '' si no hay nada. */
    log: (room, id) => (room.ink?.game === room.gameId && Object.hasOwn(room.ink.sheets, id) && room.ink.sheets[id].log) || '',
  };
}
