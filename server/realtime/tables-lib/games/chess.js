// Clásicos · EL AJEDREZ, como adaptador de la base común de mesas (docs/CLASICOS.md §5.1 y docs/AJEDREZ.md §3). Las reglas están en shared/clasicos/ajedrez/:
// aquí solo se dice quién puede hacer qué, y qué ha pasado. Sin reloj, sin azar propio y sin tocar nunca lo que recibe.
//
//   de turno  { type: 'move', from, to, promo? }
//   sueltas   'resign' · 'ask' { kind: 'draw'|'later' } · 'yes' { n } · 'no' { n } · 'still' («sigo aquí») · 'close' («Terminar aquí», si a quien le toca no contesta)
//   estado    { config, white: asiento, game, acts: [n, n], ask: { n, kind, seat }|null, asks: número de la última, asked: { draw: [n, n], later: [n, n] }, last: { …: [jugada|null ×2] }, late: asiento|null, slow: sí|no, closed: motivo|null }
//
// `acts` son las jugadas de HOY: una partida que se sigue otro día no trae hechas las que hacen falta para cobrar. `closed`: ha acabado sin que la
// partida de ajedrez esté acabada (guardada, sin empezar…): se podrá seguir, y por eso `game` se queda como estaba. `slow`: sin reloj, quien mueve lleva un
// cuarto de hora con la misma jugada aunque dé señales; la otra persona puede guardarla sin que nadie le diga que sí (en la vista: `can.later` con `left.later` a 0).
//
// LAS MESAS DE UN TORNEO (`batch`, docs/TORNEO-AJEDREZ.md §7.1 y §4.8). Las abre el torneo con tableRooms.startBatch, no una persona; en el estado llevan
// `batch: true`, y sin eso nada de lo que sigue pasa:
//   · blancas, el asiento 0. Con reloj siempre, y con los tiempos de torneo ('3+0', '7+0'), que config.merge no deja pedir a nadie
//   · rendirse o irse da SIEMPRE la victoria a la otra persona, también con 0 jugadas o nada más seguir una guardada: ni 'nostart' ni 'adjourned'
//   · no se propone «otro día» (lo decide quien lleva el torneo); tablas, sí
//   · la primera jugada DE LA PARTIDA tiene un minuto aparte (`free`); pasado, empieza a correr su reloj y la mesa no se cierra. Al seguir una
//     guardada o tras un reinicio (`resume`) no hay otra jugada gratis
//   · rule(state, 'w'|'b'|'draw'): el resultado lo pone quien lleva el torneo ('host', 'hostDraw')
//   · resume: { moves, acts: [blancas, negras], asked: { draw: [n, n], last: [jugada|null ×2] } }: cualquier longitud, también 0 o 1 jugadas
import { ASKS, LIMITS, LOOSE, QUICK, TIMES, defaultConfig } from '../../../../shared/clasicos/ajedrez/opciones.js';
import { agree, flag, leave, movesOf, newGame, play, replay, resign } from '../../../../shared/clasicos/ajedrez/partida.js';
import { inCheck } from '../../../../shared/clasicos/ajedrez/reglas.js';

export { QUICK };
const CHECKS = {
  // los tiempos de torneo ('3+0', '7+0': `tour`) no se pueden pedir al crear una mesa ni al cambiar sus opciones: los pone el torneo (docs/TORNEO-AJEDREZ.md §7.1)
  time: (x) => typeof x === 'string' && Object.hasOwn(TIMES, x) && !TIMES[x].tour, help: (x) => typeof x === 'boolean', watch: (x) => typeof x === 'boolean',
  white: (x) => x === null || x === 0 || x === 1, from: (x) => x === null || goesOn(x),
};
/** ¿Se puede seguir desde esas jugadas? Se rehace entera: lo que no salga de las reglas no entra. */
function goesOn(moves) {
  if (typeof moves !== 'string' || moves.length < 8 || moves.length > LIMITS.fromPlies * 5) return false;
  try { const game = replay(moves), n = plies({ game }); return !game.end && n >= 2 && n <= LIMITS.fromPlies; } catch { return false; }
}
const colorOf = (state, seat) => (seat === state.white ? 'w' : 'b'), seatOf = (state, color) => (color === 'w' ? state.white : 1 - state.white);
const done = (state, ...events) => ({ state, events }), total = ({ acts }) => acts[0] + acts[1];
/** En una mesa de torneo, la primera jugada de la partida no gasta reloj durante este rato. */
const BATCH_FIRST_MS = 60_000;
/**
 * Lo que hace falta para seguir una partida de torneo, mirado antes de abrir la mesa. Se rehace entera: lo que no salga de las reglas no entra.
 * @returns {string|null} qué no vale, o null
 */
function resumeProblem(resume) {
  if (resume === null || typeof resume !== 'object' || Array.isArray(resume)) return 'no es un objeto';
  const { moves, bank, acts, playedMs, gameId, asked } = resume, pair = (x, ok) => Array.isArray(x) && x.length === 2 && x.every(ok);
  const whole = (x) => Number.isInteger(x) && x >= 0, ms = (x) => Number.isFinite(x) && x >= 0;
  if (typeof moves !== 'string' || moves.length > LIMITS.plies * 5) return 'jugadas';
  let game;
  try { game = replay(moves); } catch { return 'jugadas que no valen'; }
  const n = plies({ game });
  if (game.end || n >= LIMITS.plies) return 'esa partida ya ha acabado';
  if (!pair(bank, ms)) return 'relojes';
  if (!pair(acts, whole) || acts[0] > Math.ceil(n / 2) || acts[1] > Math.floor(n / 2)) return 'jugadas de hoy';
  if (!ms(playedMs)) return 'tiempo jugado';
  if (gameId !== null && gameId !== undefined && !(typeof gameId === 'string' && /^[0-9a-f]{8,64}$/.test(gameId))) return 'identificador';
  if (asked !== null && asked !== undefined && !(typeof asked === 'object' && pair(asked.draw, whole) && pair(asked.last, (x) => x === null || whole(x)))) return 'propuestas';
  return null;
}
/** Jugadas suyas en toda la partida, también las de otro día. */
const movesBy = (state, seat) => { const n = plies(state); return colorOf(state, seat) === 'w' ? Math.ceil(n / 2) : Math.floor(n / 2); };
/** Medias jugadas. En línea se empieza siempre desde la posición inicial. */
const plies = ({ game: { pos } }) => (pos.full - 1) * 2 + (pos.turn === 'b' ? 1 : 0);

const overOf = (state) => {
  const { game: { end }, closed } = state;
  if (closed) return { winners: closed === 'host' ? [seatOf(state, state.won)] : [], reason: closed };
  return end && { winners: end.winner ? [seatOf(state, end.winner)] : [], reason: end.reason === 'left' ? 'gone' : end.reason };      // 'left', en la base, es de quien se va
};
/** Con el estado ya cambiado: si ha acabado, se añade el suceso del final. */
function next(state, ...events) {
  const end = overOf(state);
  return end ? done({ ...state, ask: null, late: null }, ...events, { t: 'end', ...end }) : done(state, ...events);
}
const turnOf = (state) => seatOf(state, state.game.pos.turn);
const canAsk = (state, seat, kind) => {
  if (state.batch && kind === 'later') return false;
  if (state.slow && seat !== turnOf(state)) return kind === 'later' && !state.ask;
  const { max, from, gap } = ASKS[kind], last = state.last[kind][seat], mine = movesBy(state, seat);
  return !state.ask && state.asked[kind][seat] < max && mine >= from && (last === null || mine - last >= gap);
};
const drop = (state) => ({ ...state, ask: null });

export default Object.freeze({
  id: 'chess', slug: 'ajedrez', client: 2, seats: Object.freeze({ min: 2, usual: 2, max: () => 2 }),
  config: Object.freeze({
    defaults: defaultConfig,
    merge(config, patch = {}) {
      if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return { config, problem: { field: 'config', message: 'La configuración no es válida.' } };
      const next = { ...config };
      for (const [key, ok] of Object.entries(CHECKS)) {
        if (patch[key] === undefined || patch[key] === config[key]) continue;
        if (!ok(patch[key])) return { config, problem: { field: key, message: key === 'from' ? 'Esa partida ya no se puede seguir.' : 'Elige una de las opciones.' } };
        next[key] = patch[key];
      }
      return { config: next, problem: null };
    },
  }),
  variantOf: () => 'classic',
  clock({ time }) { const { min, inc } = TIMES[time]; return min ? { kind: 'bank', baseMs: min * 60_000, incMs: inc * 1000 } : { kind: 'none' }; },
  loose: LOOSE,
  anytime: Object.freeze(['resign']),      // también con la mesa en pausa: se acaba, y no depende del reloj
  animMs: ({ t }) => (t === 'move' ? 250 : 0),
  /** Las opciones de la revancha: empieza de cero, así que ya no sigue ninguna guardada. */
  rematch: (config) => (config.from ? { ...config, from: null } : config),
  /** `starter`: en la revancha, el asiento que lleva blancas; entonces ya no se sigue la guardada. */
  create({ config, starter, batch = false, resume = null }, rnd) {
    if (batch) {
      const game = resume ? replay(resume.moves) : newGame(), { draw = [0, 0], last = [null, null] } = resume?.asked ?? {};
      if (game.end) throw new TypeError('esa partida ya ha acabado');
      return done({ config, white: 0, game, acts: resume ? [...resume.acts] : [0, 0], ask: null, asks: 0, asked: { draw: [...draw], later: [0, 0] }, last: { draw: [...last], later: [null, null] }, late: null, slow: false, closed: null,
        batch: true, free: !resume, won: null }, { t: 'deal', white: 0 });
    }
    const white = starter ?? config.white ?? Math.floor(rnd() * 2), from = starter === null ? config.from : null;
    const game = from ? replay(from) : newGame();
    return done({ config, white, game, acts: [0, 0], ask: null, asks: 0, asked: { draw: [0, 0], later: [0, 0] }, last: { draw: [null, null], later: [null, null] }, late: null, slow: false, closed: null }, { t: 'deal', white });
  },
  /** La primera jugada de cada persona no gasta su reloj: tiene dos minutos aparte (LIMITS.firstMs). */
  waiting(state) {
    const seat = seatOf(state, state.game.pos.turn);
    if (state.batch) return state.free ? { seat, kind: 'first', ms: BATCH_FIRST_MS, apart: true } : { seat, kind: 'move', ms: 0 };
    return state.acts[seat] || !TIMES[state.config.time].min ? { seat, kind: 'move', ms: 0 } : { seat, kind: 'first', ms: LIMITS.firstMs, apart: true };
  },
  act(state, seat, move) {
    if (overOf(state)) return { error: 'not_now' };
    if (state.late === seat && move.type !== 'still') state = { ...state, late: null };      // proponer o contestar también es dar señales
    const { ask } = state, theirs = ask && ask.seat !== seat ? ask : null;
    switch (move.type) {
      case 'move': {
        const { game, move: did, error } = play(state.game, move);
        if (error) return { error: error === 'promo' ? 'promo' : 'illegal' };
        const { from, to, piece, take, promo, castle, ep } = did;
        const after = { ...state, game, acts: state.acts.with(seat, state.acts[seat] + 1), late: null, slow: false, ask: theirs ? null : ask };      // mover es decir que no
        if (state.batch) after.free = false;
        if (!game.end && plies(after) >= LIMITS.plies) after.closed = 'long';
        return next(after, ...(theirs ? [{ t: 'no', seat, kind: theirs.kind }] : []), { t: 'move', seat, from, to, piece, take, promo, castle, ep, check: inCheck(game.pos) });
      }
      case 'resign': return total(state) < 2 && !state.batch ? next({ ...state, closed: unstarted(state) }, { t: 'resign', seat }) : next({ ...state, game: resign(state.game, colorOf(state, seat)) }, { t: 'resign', seat });
      case 'ask': {
        const { kind } = move;
        if (typeof kind !== 'string' || !Object.hasOwn(ASKS, kind)) return { error: 'validation' };
        if (theirs?.kind === kind) return agreed(state, seat);                      // las dos personas a la vez
        if (!canAsk(state, seat, kind)) return { error: 'not_now' };
        if (state.slow && seat !== turnOf(state)) return next({ ...state, closed: unstarted(state) }, { t: 'ask', seat, kind });      // no hace falta que diga nada
        const n = state.asks + 1, bump = (map, value) => ({ ...map, [kind]: map[kind].with(seat, value) });
        return done({ ...state, ask: { n, kind, seat }, asks: n, asked: bump(state.asked, state.asked[kind][seat] + 1), last: bump(state.last, movesBy(state, seat)) }, { t: 'ask', seat, kind });
      }
      // `n`: a cuál se contesta. Un «sí» que llega tarde no acepta la siguiente, que puede ser otra cosa
      case 'yes': return !Number.isInteger(move.n) ? { error: 'validation' } : theirs?.n === move.n ? agreed(state, seat) : { error: 'late' };
      case 'no': return !Number.isInteger(move.n) ? { error: 'validation' } : theirs?.n === move.n ? done(drop(state), { t: 'no', seat, kind: theirs.kind }) : { error: 'late' };
      case 'still': return state.late === seat ? done({ ...state, late: null }, { t: 'still', seat }) : { error: 'late' };
      case 'close': return state.late === 1 - seat ? gone(state, 1 - seat, { t: 'left', seat: 1 - seat }) : { error: 'late' };
      default: return { error: 'validation' };
    }
  },
  /**
   * Con reloj, se le ha acabado. Sin reloj, lleva 6 minutos sin tocar nada: se le dice a la otra persona, que espera o termina; y si pasan otros 6, se guarda
   * y se cierra sin que gane nadie.
   */
  timeout(state, { seat }) {
    if (state.batch) return state.free ? done({ ...state, free: false }) : next({ ...state, game: flag(state.game, colorOf(state, seat)) }, { t: 'flag', seat });
    if (TIMES[state.config.time].min) return state.acts[seat] ? next({ ...state, game: flag(state.game, colorOf(state, seat)) }, { t: 'flag', seat }) : next({ ...state, closed: unstarted(state) });
    return state.late === null ? done({ ...state, late: seat }, { t: 'late', seat }) : next({ ...state, closed: unstarted(state) });
  },
  /** Lleva mucho rato con la misma jugada. Lo que hubiera propuesto quien espera ya no hace falta. */
  slow: (state, seat) => done({ ...state, slow: true, ask: state.ask?.seat === 1 - seat ? null : state.ask }),
  leave: (state, seat) => (overOf(state) ? done(state) : gone(state, seat, { t: 'left', seat })),
  /** Solo en una mesa de torneo: el resultado lo pone quien lo lleva. Gana quien diga ('w' o 'b'), o tablas ('draw'). La partida de ajedrez se queda como estaba. */
  rule(state, result) {
    if (!state.batch || overOf(state)) return done(state);
    return result === 'draw' ? next({ ...state, closed: 'hostDraw' }) : next({ ...state, closed: 'host', won: result === 'b' ? 'b' : 'w' });
  },
  /** Toca una pieza: si ya se había dicho que no contesta, se quita. */
  here: (state, seat) => (state.late === seat ? done({ ...state, late: null }, { t: 'still', seat }) : null),
  rest: (state) => done(state), unrest: (state) => done(state),
  over: overOf,
  /** Todo está a la vista: las dos personas y quien mira ven lo mismo. La pantalla rehace el tablero con replay(moves). `can`: lo que ahora puede proponer. */
  view: (state, seat) => ({
    white: state.white, moves: state.game.moves, ask: state.ask, late: state.late,
    can: seat === null || overOf(state) ? null : Object.fromEntries(Object.keys(ASKS).map((kind) => [kind, canAsk(state, seat, kind)])),
    left: seat === null ? null : Object.fromEntries(Object.entries(ASKS).map(([kind, { max }]) => [kind, kind === 'later' && (state.batch || (state.slow && seat !== turnOf(state))) ? 0 : max - state.asked[kind][seat]])),
  }),
  showEvent: (event) => event,
  /** `counts`: lo que ha hecho HOY, para los logros. `record`: lo que se guarda en Partidas. */
  summary(state, seat) {
    if (seat === null) return { acts: 0, table: {}, moments: [] };
    const color = colorOf(state, seat), all = plies(state), counts = { castle: 0, promos: 0, minor: 0, ep: 0, mate: 0 };
    for (const { castle, promo, ep, piece } of didOf(state.game).slice(all - total(state))) {
      if ((piece === piece.toUpperCase() ? 'w' : 'b') !== color) continue;
      if (castle) counts.castle++;
      if (promo) { counts.promos++; if (promo !== 'q') counts.minor++; }
      if (ep) counts.ep++;
    }
    if (state.game.end?.reason === 'mate' && state.game.end.winner === color) counts.mate = 1;
    return { acts: state.acts[seat], table: {}, moments: [], counts, record: { moves: state.game.moves, color, time: state.config.time, help: state.config.help, plies: all, from: state.config.from ?? null } };
  },
  nextStarter: ({ white }) => 1 - white,
  /**
   * Lo que el hub necesita para llevar una mesa de torneo sin saber de ajedrez (tableRooms.startBatch, batchPeek, glance; docs/TORNEO-AJEDREZ.md §7.1 y §8.3).
   *   config({ time, help })   las opciones de la mesa, o null si no valen: con reloj siempre, blancas en el asiento 0, sin mirones y sin seguir ninguna de Partidas
   *   problem(resume)          qué no vale de lo que se quiere seguir, o null
   *   kept(state)              lo del adaptador que hace falta para seguirla: { moves, acts, asked }
   *   won(state, winners)      'w' | 'b' | 'draw'
   *   glance(state)            { b: 64 letras de a8 a h1, t: a quién le toca, l: última jugada ('e2e4') o null, k: ¿jaque?, p: medias jugadas }
   */
  batch: Object.freeze({
    config: ({ time, help = true } = {}) => (typeof time === 'string' && Object.hasOwn(TIMES, time) && TIMES[time].min > 0 && typeof help === 'boolean' ? { ...defaultConfig(), time, help, white: 0, watch: false, from: null } : null),
    problem: resumeProblem,
    kept: (state) => ({ moves: state.game.moves, acts: [...state.acts], asked: { draw: [...state.asked.draw], last: [...state.last.draw] } }),
    won: (state, winners) => (winners.length !== 1 ? 'draw' : colorOf(state, winners[0])),
    glance({ free, game: { pos, moves } }) { return { b: pos.board, t: pos.turn, l: moves.match(/[a-h][1-8][a-h][1-8][QRBN]?$/)?.[0].slice(0, 4) ?? null, k: inCheck(pos), p: plies({ game: { pos } }), f: Boolean(free) }; },      // f: la primera jugada, aparte: su reloj aún no corre
  }),
  /** De la partida, solo la lista de jugadas: se rehace entera al volver, y de paso se comprueba. */
  save: ({ game, ...state }) => ({ ...state, moves: game.moves, end: game.end }),
  load({ moves, end, ...state }) { const game = replay(moves); return { ...state, game: end ? { ...game, end } : game }; },
});

/** Se acaba sin haber jugado hoy: si venía de otro día, sigue guardada. */
function unstarted(state) { return total(state) < 2 && plies(state) === total(state) ? 'nostart' : 'adjourned'; }
function agreed(state, seat) {
  const event = { t: 'yes', seat, kind: state.ask.kind };
  return next(state.ask.kind === 'draw' ? { ...state, game: agree(state.game) } : { ...state, closed: 'adjourned' }, event);
}
/** Se va: gana quien se queda, si ya habían empezado las dos personas. */
function gone(state, seat, event) {
  return total(state) < 2 && !state.batch ? next({ ...state, closed: unstarted(state) }, event) : next({ ...state, game: leave(state.game, colorOf(state, seat)) }, event);
}
/** Las jugadas con todo lo que hicieron (piece, castle, promo, ep), rehaciendo la partida. Al acabar se pide varias veces: se guarda con ella. */
const DID = new WeakMap();
function didOf(game) {
  let did = DID.get(game), at = newGame();
  if (!did) DID.set(game, did = movesOf(game.moves).map((wanted) => { const { game: after, move } = play(at, wanted); at = after; return move; }));
  return did;
}
