// «El Gran Viaje» en línea · EL TURNO: funciones PURAS (sin reloj, sin sala, sin preguntas). El azar entra como `rnd`.
//
// Reciben el estado de la partida y EL TURNO (`now`) por separado, en vez de leerlo de `game.now`: en la clase por mesas, que irá
// después, habrá uno por mesa a la vez. No modifican nada: devuelven { game, now, phase, events } nuevos (o lanzan rtError si no se puede).
// Todo lo que calculan sale de shared/tablero/ (reachable, landing, turnStart, itemNumbers, crossesSwitch…).
//
//   beginTurn(ctxGame, rnd)                    phase 'turno', o 'pregunta' si está en la Gran Estrella
//   roll(ctxGame, now, rnd, { item, n })       tira (o usa Dos dados o Dado a la carta) → 'numero' | 'destino' (o cae ya, si solo hay un sitio)
//   retry(ctxGame, now)                        juega el emblema de su estación sin tirar
//   takeNumber(ctxGame, now, n, rnd)           con cuál de los dos dados se queda · push(ctxGame, now, n, rnd): el Empujón
//   options(ctxGame, now)                      lo que da reachable() para now.n, con los emblemas de quien juega
//   bestOption(ctxGame, now)                   a dónde va si se le acaba el tiempo: emblema > lo más cerca de la Gran Estrella (con todos) o de una estación que falta
//   bestNumber(ctxGame, now)                   lo mismo para el número
//   go(ctxGame, now, to, rnd)                  mueve y, si pasa por el cruce, pregunta por la palanca; si no, resuelve la casilla
//   lever(ctxGame, now, side, rnd)             pone la palanca (null: como está) y resuelve la casilla
//   planet(ctxGame, now, packId) · bestPlanet(ctxGame, now, rnd)     casilla de Lumi
//   afterAnswer(ctxGame, now, right, { touched, rnd })   emblema, segunda pregunta, final, estrellita o se acaba el turno (phase null)
//
// `ctxGame`: { game, spec } con spec = specFor(game), el mapa SIN girar. Juega siempre game.players[game.turn].
// `now` (lo que se manda de él lo elige views.js): { retry, brought, final, used, second, numbers, roll, n, comet, options, sides, ask: { packId, why, emblem, try, tries } }
import { crossesSwitch, itemNumbers, leverSides, lightStar, LEVERS, RULES, setLever, starGift, triesLeft } from '../../../shared/tablero/mecanicas.js';
import { exits, hasAllEmblems, landing, reachable, turnStart } from '../../../shared/tablero/reglas.js';
import { rtError } from '../lib/config.js';
import { liveSpec, seen } from './round.js';

const die = (rnd, from = 1) => from + Math.min(6 - from, Math.floor(rnd() * (7 - from)));
const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
const me = ({ game }) => game.players[game.turn];
const withMe = (game, patch) => ({ ...game, players: game.players.map((p, i) => (i === game.turn ? { ...p, ...patch } : p)) });
const refuse = (message) => rtError('wrong_phase', message);
const ask = (packId, why, emblem = null) => ({ packId, why, emblem, try: 1, tries: emblem || why === 'final' ? RULES.tries : 1 });

export function beginTurn({ game, spec }, rnd) {
  const start = turnStart(liveSpec({ game, spec }), me({ game }).cell, me({ game }));
  const now = { retry: start.retry?.id ?? null, brought: me({ game }).brought, final: start.final, used: null, comet: false };
  if (!start.final) return { ...gifted(game, rnd), now, phase: 'turno' };           // las tres encendidas y el hueco ya libre: ahora llega
  return question(game, { ...now, ask: ask(pick(game.packs, rnd), 'final') }, []);
}

/** La pregunta que toca, con su cartel. */
const question = (game, now, events) => ({ game, now, phase: 'pregunta', events: [...events, { t: 'pregunta', player: game.turn, packId: now.ask.packId, why: now.ask.why }] });

/** El objeto de las tres estrellitas, si le toca y le cabe. */
function gifted(game, rnd, events = []) {
  const item = game.trip.minis ? starGift(me({ game }), rnd) : null;
  return item ? { game: withMe(game, { hits: 0, item }), events: [...events, { t: 'regalo', player: game.turn, item }] } : { game, events };
}
/** Un acierto en su turno donde no se jugaba nada: enciende una estrellita (REGLAS §1 quáter). Sin objetos no hay estrellitas. */
function star(game, rnd) {
  const had = me({ game }).hits, hits = lightStar(had);
  if (!game.trip.minis || hits === had) return { game, events: [] };
  return gifted(withMe(game, { hits }), rnd, [{ t: 'estrellita', player: game.turn, hits }]);
}

export function retry({ game }, now) {
  if (!now.retry) throw refuse('Ahora hay que tirar el dado.');
  return question(withMe(game, { brought: false }), { ...now, ask: ask(now.retry, 'emblema', now.retry) }, []);
}

/** Gasta el objeto. Lanza si no lo tiene o si ya ha usado uno en este turno. */
function use(game, now, item) {
  if (me({ game }).item !== item) throw refuse('No tienes ese objeto.');
  if (now.used) throw refuse('Solo se puede usar un objeto en cada turno.');
  return { game: withMe(game, { item: null }), now: { ...now, used: item }, events: [{ t: 'objeto', player: game.turn, item }] };
}

export function roll({ game, spec }, now, rnd, { item = null, n = null } = {}) {
  const player = game.turn;
  if (!item) { const rolled = die(rnd); return arrive({ game, spec }, { ...now, roll: rolled, n: rolled }, rnd, [{ t: 'dado', player, n: rolled }]); }
  if (item === 'carta' && !itemNumbers('carta').includes(n)) throw refuse('Elige un número del 1 al 6.');
  const spent = use(game, now, item);
  if (item === 'carta') return arrive({ game: spent.game, spec }, { ...spent.now, roll: n, n }, rnd, [...spent.events, { t: 'dado', player, n }]);
  if (item !== 'dados') throw refuse('Ese objeto se usa después de tirar.');
  const first = die(rnd), second = die(rnd), numbers = itemNumbers('dados', first, second);
  const events = [...spent.events, { t: 'dado', player, n: first, second }];
  if (numbers.length === 1) return arrive({ game: spent.game, spec }, { ...spent.now, roll: first, n: first }, rnd, events);
  return { game: spent.game, now: { ...spent.now, numbers }, phase: 'numero', events };
}
export function takeNumber(ctxGame, now, n, rnd) {
  if (!now.numbers?.includes(n)) throw refuse('Elige uno de los dos números.');
  return arrive(ctxGame, { ...now, numbers: null, roll: n, n }, rnd, []);
}
export function push({ game, spec }, now, n, rnd) {
  if (!itemNumbers('empujon', now.roll).includes(n)) throw refuse('Con el Empujón solo puedes sumar o restar 1.');
  const spent = use(game, now, 'empujon');
  return arrive({ game: spent.game, spec }, { ...spent.now, n }, rnd, spent.events);
}

export function options({ game, spec }, now) {
  const { cell, emblems } = me({ game });
  return reachable(liveSpec({ game, spec }), cell, now.n, { emblems, stops: game.quick });
}
const canPush = (game, now) => me({ game }).item === 'empujon' && !now.used;
/** Ya se sabe cuánto mueve: enseña los destinos o, si no hay nada que elegir, va. */
function arrive(ctxGame, now, rnd, events) {
  const { game } = ctxGame, found = options(ctxGame, now), next = { ...now, options: found.map(({ id, path }) => ({ id, path })) };
  const nailed = found.filter((o) => o.emblem && !o.stop).map((o) => o.id);
  if (nailed.length && !game.quick) events = [...events, { t: 'justo', player: game.turn, n: now.n, cells: nailed }];      // ¡ha clavado el número!
  if (!found.length) return { game, now: next, phase: null, events };          // no pasa en ningún mapa (checkSpec), pero un turno no se puede quedar colgado
  if (found.length > 1 || canPush(game, now)) return { game, now: next, phase: 'destino', events };
  return go(ctxGame, next, found[0].id, rnd, events);
}

/** Pasos que hay desde una casilla hasta la más cercana de lo que busca: con todos los emblemas, la Gran Estrella; si no, una estación que le falte (y no se entra en el tramo final). */
export function stepsLeft(spec, from, { emblems }) {
  const all = hasAllEmblems(spec, emblems), wanted = (c) => (all ? c.star : c.kind === 'station' && !emblems.includes(c.pack.id));
  if (wanted(spec.cells[from])) return 0;
  const seenLinks = new Set();
  for (let ring = [[from, -1]], steps = 1; ring.length; steps++) {
    const next = [];
    for (const [id, prev] of ring) for (const to of exits(spec.cells, id, prev)) {
      const c = spec.cells[to], link = `${id}>${to}`;
      if (seenLinks.has(link) || (!all && (c.star || c.arm != null))) continue;
      if (wanted(c)) return steps;
      seenLinks.add(link);
      next.push([to, id]);
    }
    ring = next;
  }
  return Infinity;
}
/** Lo bueno que es un destino: más, mejor. */
function worth(spec, player, option) {
  const c = spec.cells[option.id];
  return option.emblem ? 1000 : 500 - Math.min(400, stepsLeft(spec, c.kind === 'worm' ? c.mate : c.id, player));
}
function bestOf(ctxGame, now) {
  const spec = liveSpec(ctxGame), player = me(ctxGame);
  return options(ctxGame, now).map((option) => ({ option, worth: worth(spec, player, option) })).reduce((best, x) => (!best || x.worth > best.worth ? x : best), null);
}
export const bestOption = (ctxGame, now) => bestOf(ctxGame, now)?.option.id ?? null;
export const bestNumber = (ctxGame, now) => now.numbers.map((n) => ({ n, worth: bestOf(ctxGame, { ...now, n })?.worth ?? 0 })).reduce((best, x) => (x.worth > best.worth ? x : best)).n;

export function go(ctxGame, now, to, rnd, events = []) {
  const { game, spec } = ctxGame, option = now.options?.find((x) => x.id === to);
  if (!option) throw refuse('Ahí no puedes llegar con esa tirada.');
  const next = { game: withMe(game, { cell: to, brought: false }), spec }, moved = [...events, { t: 'mueve', player: game.turn, path: option.path }];
  if (game.trip.train && crossesSwitch(option.path)) {
    const sides = leverSides(spec, game.trip, seen(next.game), game.turn, { done: game.done, last: game.lastRound });
    const [left, right] = LEVERS.map((side) => sides[side].map(({ player, to }) => `${player}>${to}`).sort().join());
    if (left !== right) return { game: next.game, now: { ...now, options: null, sides }, phase: 'palanca', events: moved };
  }                                                                            // da lo mismo cómo esté: no se pregunta
  return settle(next, { ...now, options: null }, rnd, moved);
}
export function lever({ game, spec }, now, side, rnd) {
  const train = side === null ? game.trip.train : setLever(game.trip.train, side), changed = train.lever !== game.trip.train.lever;
  return settle({ game: changed ? { ...game, trip: { ...game.trip, train } } : game, spec }, { ...now, sides: null }, rnd, changed ? [{ t: 'palanca', player: game.turn, lever: train.lever }] : []);
}
/** Lo que pasa en la casilla en la que ha caído. */
function settle(ctxGame, now, rnd, events) {
  const { game } = ctxGame, player = game.turn, { cell } = me(ctxGame), land = landing(liveSpec(ctxGame), cell, me(ctxGame));
  if (land.again) {
    const rolled = die(rnd, 2);
    return arrive(ctxGame, { ...now, comet: true, roll: rolled, n: rolled }, rnd, [...events, { t: 'cometa', player }, { t: 'dado', player, n: rolled }]);
  }
  if (land.jump !== null) return { game: withMe(game, { cell: land.jump }), now, phase: null, events: [...events, { t: 'remolino', player, from: cell, to: land.jump }] };
  if (land.ask === 'choose') return { game, now: { ...now, packs: [...game.packs] }, phase: 'planeta', events };
  if (land.ask === 'final') return question(game, { ...now, ask: ask(pick(game.packs, rnd), 'final') }, [...events, { t: 'estrella', player }]);
  return question(game, { ...now, ask: ask(land.pack.id, land.emblem ? 'emblema' : 'casilla', land.emblem) }, events);
}

export function planet({ game }, now, packId) {
  if (!now.packs?.includes(packId)) throw refuse('Ese planeta no está en esta partida.');
  return question(game, { ...now, packs: null, ask: ask(packId, 'lumi') }, []);
}
export function bestPlanet({ game }, now, rnd) {
  const missing = now.packs.filter((id) => !me({ game }).emblems.includes(id));
  return pick(missing.length ? missing : now.packs, rnd);
}

/** ¿Hay segunda pregunta? Solo donde se juega algo, y no si en todo el turno no ha tocado nada. */
export const hasSecond = (now, right, touched) => !right && touched && now.ask.tries > 1 && triesLeft(now.ask.try) > 0;
export function afterAnswer({ game }, now, right, { touched = true, rnd } = {}) {
  if (hasSecond(now, right, touched)) return question(game, { ...now, ask: { ...now.ask, try: now.ask.try + 1 } }, []);
  if (!right) return { game, now, phase: null, events: [] };
  if (now.ask.why === 'final') return { game: { ...game, done: [...game.done, game.turn], lastRound: true }, now, phase: null, events: [] };
  if (!now.ask.emblem) return { ...star(game, rnd), now, phase: null };
  return { game: withMe(game, { emblems: [...me({ game }).emblems, now.ask.emblem], brought: false }), now, phase: null, events: [{ t: 'emblema', player: game.turn, packId: now.ask.emblem }] };
}
