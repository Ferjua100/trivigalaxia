// Clásicos · EL JUEGO DE PRUEBA de la base común de mesas (docs/CLASICOS.md §5.1 y §17.2): tres en raya, de dos, todo a la vista.
//
// No sale en el juego: está para que la base no sepa de cartas. Lo que tiene es lo que pide el ajedrez: reloj por persona con suma, rendirse,
// ofrecer tablas y colores cambiados en la revancha. Si algo del motor no cabe aquí, tampoco cabrá allí.
//
//   config   { clock: 'bank' | 'turn' | 'none', baseMs, incMs, watch }
//   jugadas  { type: 'put', at: 0..8 } en su turno · sueltas: 'resign' · 'offer' · 'accept' · 'decline' (tablas). Con `offer` de la otra persona
//            encima, jugar es decir que no. `offer` abre una ventana suya (`offer:<asiento>:<jugada>`), para probarlas sin cartas
//   tiempo   con 'bank', a quien se le acaba pierde; con 'turn' y 'none', pasa el turno
//   estado   { config, b: [asiento|null ×9], turn, moves, offer, starter, away, end, acts }. `starter` lleva las equis
//
//   import raya from '../fixtures/juego-raya.js';       el adaptador
//   import { broken } from '../fixtures/juego-raya.js';  broken('act') → el mismo, pero esa función lanza
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const CLOCKS = ['bank', 'turn', 'none'];
export const OFFER_MS = 15_000, TURN_MS = 30_000;

const done = (state, ...events) => ({ state, events });
const over = (state, winners, reason, ...events) => done({ ...state, offer: null, end: { winners, reason } }, ...events, { t: 'end', winners, reason });
const pass = (state, seat) => done({ ...state, turn: 1 - seat, moves: state.moves + 1 }, { t: 'pass', seat });

export const raya = Object.freeze({
  id: 'raya', slug: 'raya', client: 1, seats: Object.freeze({ min: 2, usual: 2, max: () => 2 }),
  config: Object.freeze({
    defaults: () => ({ clock: 'bank', baseMs: 60_000, incMs: 1_000, watch: true }),
    merge(config, patch = {}) {
      const bad = (field, message) => ({ config, problem: { field, message } });
      if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return bad('config', 'La configuración no es válida.');
      if (patch.clock !== undefined && !CLOCKS.includes(patch.clock)) return bad('clock', 'Ese reloj no vale.');
      for (const key of ['baseMs', 'incMs']) if (patch[key] !== undefined && !(Number.isInteger(patch[key]) && patch[key] >= 0 && patch[key] <= 3_600_000)) return bad(key, 'Ese tiempo no vale.');
      if (patch.watch !== undefined && typeof patch.watch !== 'boolean') return bad('watch', 'Elige sí o no.');
      return { config: Object.fromEntries(Object.keys(config).map((key) => [key, patch[key] ?? config[key]])), problem: null };
    },
  }),
  variantOf: () => 'classic',
  clock: ({ clock, baseMs, incMs }) => (clock === 'bank' ? { kind: 'bank', baseMs, incMs } : { kind: clock }),
  loose: Object.freeze(['resign', 'offer', 'accept', 'decline']),
  animMs: (event) => (event.t === 'put' ? 200 : 0),
  create({ config, starter }, rnd) {
    const first = starter ?? Math.floor(rnd() * 2);
    return done({ config, b: Array(9).fill(null), turn: first, moves: 0, offer: null, starter: first, away: [false, false], end: null, acts: [0, 0] }, { t: 'deal' }, { t: 'turn', seat: first });
  },
  waiting: (state) => ({ seat: state.turn, kind: 'move', ms: TURN_MS }),
  windows: (state) => (state.offer ? [{ key: `offer:${state.offer.by}:${state.offer.at}`, seat: 1 - state.offer.by, delayMs: 0, graceMs: 0, ms: OFFER_MS, hold: [], quiet: false }] : []),
  roundKey: () => 1,
  alarmAt: () => null,
  alarm: (state) => done(state),
  act(state, seat, move) {
    if (state.end) return { error: 'not_now' };
    const rival = 1 - seat, offered = state.offer?.by === rival;
    switch (move.type) {
      case 'put': {
        if (state.turn !== seat) return { error: 'not_your_turn' };
        if (!Number.isInteger(move.at) || move.at < 0 || move.at > 8 || state.b[move.at] !== null) return { error: 'not_playable' };
        const next = { ...state, b: state.b.with(move.at, seat), turn: rival, moves: state.moves + 1, offer: offered ? null : state.offer, acts: state.acts.with(seat, state.acts[seat] + 1) }, put = { t: 'put', seat, at: move.at };
        if (LINES.some((line) => line.every((i) => next.b[i] === seat))) return over(next, [seat], 'line', put);
        if (next.b.every((x) => x !== null)) return over(next, [], 'draw', put);
        return done(next, put, { t: 'turn', seat: rival });
      }
      case 'resign': return over(state, [rival], 'resign', { t: 'resign', seat });
      case 'offer': return state.offer ? { error: 'not_now' } : done({ ...state, offer: { by: seat, at: state.moves } }, { t: 'offer', seat });
      case 'accept': return offered ? over(state, [], 'agreed', { t: 'accept', seat }) : { error: 'late' };
      case 'decline': return offered ? done({ ...state, offer: null }, { t: 'decline', seat }) : { error: 'late' };
      default: return { error: 'not_now' };
    }
  },
  timeout(state, what) {
    if (what.window) return done({ ...state, offer: null });
    return state.config.clock === 'bank' ? over(state, [1 - what.seat], 'flag', { t: 'flag', seat: what.seat }) : pass(state, what.seat);
  },
  leave: (state, seat) => (state.end ? done(state) : over(state, [], 'alone', { t: 'left', seat })),
  rest: (state, seat) => (state.end || state.away[seat] ? done(state) : done({ ...state, away: state.away.with(seat, true) }, { t: 'rest', seat })),
  unrest: (state, seat) => (state.away[seat] ? done({ ...state, away: state.away.with(seat, false) }, { t: 'back', seat }) : done(state)),
  over: (state) => state.end,
  view: ({ b, turn, starter, offer, end, away }) => ({ board: [...b], turn, x: starter, offer: offer && { by: offer.by }, resting: [...away], end }),
  showEvent: (event) => event,
  summary: (state, seat) => ({ acts: state.acts[seat] ?? 0 }),
  nextStarter: (state) => 1 - state.starter,          // la revancha, con los colores cambiados
  save: (state) => state,
  load: (json) => json,
});
export default raya;

/** El mismo juego con una función estropeada: la mesa se tiene que quedar como estaba, y las demás no enterarse. */
export const broken = (name) => ({ ...raya, [name]() { throw new Error(`juego de prueba: ${name} estropeada a propósito`); } });
