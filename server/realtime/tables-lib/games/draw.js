// Clásicos · DIBUJA Y ADIVINA, como adaptador de la base común de mesas (docs/CLASICOS.md §5.1 y docs/DIBUJA.md §3). Las reglas están en shared/clasicos/dibuja/: aquí ni reloj,
// ni palabras, ni clases. Lo que no puede decir una pantalla (si es esa, y que ya hay una raya) llega con la marca SERVER, que no cabe en un mensaje: la pone draw-extras.js.
import { GAME, LOOSE, defaultConfig, endOf, eventMs, fits, howFor, mergeConfig, modeFor, seatsOf, variantOf } from '../../../../shared/clasicos/dibuja/opciones.js';
import { drawsOn, isAside, readId, sees } from '../../../../shared/clasicos/dibuja/laminas.js';
import * as R from '../../../../shared/clasicos/dibuja/reglas.js';

export const SERVER = Symbol('servidor');
const TRUSTED = ['guess', 'ink'];

export default Object.freeze({
  id: GAME.id, slug: GAME.slug, client: GAME.client, seats: Object.freeze({ min: 2, usual: 4, max: (config) => seatsOf(config).max }),
  config: Object.freeze({ defaults: defaultConfig, merge: mergeConfig }), variantOf, fits,
  /** La revancha con otra gente: si ya no caben así, la manera que va con quienes son; y lo que esa manera no tiene (en voz alta), fuera. */
  rematch: (config, people) => (fits(config, people) ? mergeConfig(config, { mode: modeFor(people), teams: 'auto' }).config : config),
  clock: () => ({ kind: 'turn' }), loose: LOOSE, anytime: Object.freeze(['draws', 'how']), animMs: eventMs,
  create: ({ config, seats, starter, before, given }, rnd) => R.newGame({
    config, ...given.deck, starter, seen: before?.seen ?? [], seats: seats.map(({ base, how, draws, team }) => ({ base, how: howFor(config, base, how ?? null), draws, team })),
  }, rnd),
  act: (state, seat, { ms, ...move }, rnd) => (TRUSTED.includes(move.type) && !move[SERVER] ? { error: 'validation' } : R.act(state, seat, move, rnd)),
  waiting: R.waiting, windows: R.windows, timeout: R.timeout, roundKey: () => 1, alarmAt: ({ config }) => endOf(config), alarm: R.ring,
  leave: R.leave, rest: R.rest, unrest: R.unrest, over: R.over, view: R.viewOf, showEvent: R.showEvent, summary: R.summary, nextStarter: R.nextStarter, save: (state) => state, load: (json) => json,
  ink: Object.freeze({ draws: drawsOn, sees, first: (state, seat) => (state.inked.includes(seat) ? null : { type: 'ink', n: state.n, [SERVER]: true }) }),
  /** Lo que manda el profe (teacher.js). */
  orders: Object.freeze({
    /** `n`: el dibujo que está viendo. Si ya no se puede anular, no se toca nada. */
    halt: (state, { n = null }, rnd) => R.halt(state, rnd, n),
    pencil: (state, { seat, on }, rnd) => R.takePencil(state, seat, on, rnd),
    bell: (state) => R.ring(state),
  }),
  pencils: (state) => state.people.map((p) => p.pencil),
  haltable: R.haltable, isAside,
  /** Esa mesa se queda con toda su gente en la revancha (hub.js, `stay`). */
  stay: true,
  /** De qué es una lámina: para guardar la que se avisa. null: no la hay, o ya no se recuerda. */
  sheetOf(state, id) {
    const at = readId(id), n = at?.n, seat = at?.who;
    if (n === state.n && state.card && state.drawers.includes(seat)) return { word: state.card.w, seat };
    const past = state.aside.find((x) => x.n === n && x.seat === seat) ?? state.log.find((x) => x.n === n && x.drawers.includes(seat));
    return past ? { word: past.w, seat } : null;
  },
});
