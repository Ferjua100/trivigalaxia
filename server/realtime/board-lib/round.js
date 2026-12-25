// «El Gran Viaje» en línea · LA RONDA: funciones PURAS (docs/TABLERO-ONLINE.md §3). Qué pasa al empezar y al acabar cada una.
// No modifican nada de lo que reciben y todo lo que devuelven sobrevive a JSON. El azar entra como `rnd`.
//
//   specFor(game)                    el mapa de la partida SIN girar: boardSpec() con sus planetas. Se guarda el último de cada partida
//   liveSpec(ctxGame)                el de ahora: en el solar, con la órbita como esté
//   newGame({ id, config, mapa, packs, players }, rnd)   el estado inicial: baraja en qué estación cae cada planeta y el orden de los turnos
//   seen(game)                       los jugadores como los quieren las reglas: quien se ha ido, con `away`
//   endTurn(ctxGame)                 { game, events }     el tren, si toca (desde la ronda 2 y si quien jugaba sigue en la partida)
//   nextTurn(ctxGame)                { turn, events } | { roundOver:true, events } | { nobody:true, events }     salta a quien se ha ido, descansa o ya ha llegado
//   endRound(ctxGame, rnd, { timeUp })   { game, events, next:'fin'|'ballena'|'mini'|'ronda' }     en este orden: ¿se acaba? · la órbita gira o viene la ballena · minijuego · otra ronda
//   beginRound(ctxGame)              { game, events }     la ronda siguiente, con lo que habrá al acabarla
//   whaleTrip(ctxGame, rides)        { game, events }     rides: { [id]: { right, choice } }
//   finalOf(game, { solo, timeUp })  { reason, winners:[ids] }     solo: se han ido los demás; si alguien había llegado ya, gana igual
//   told(game, events)               { game, events }     los mismos sucesos, con `first` la primera vez que sale cada sorpresa y con quién ha adivinado el dado
//   mentions(game, stats)            { [id de jugador]: id de MENTIONS }: una verdadera para cada uno, distinta mientras las haya
// `ctxGame`: { game, spec } con spec = specFor(game).
import { agenda, moveTrain, specAt, spinOrbit, startTrip, whaleRide, winners } from '../../../shared/tablero/mecanicas.js';
import { ANIM, MENTIONS } from '../../../shared/tablero/online.js';
import { boardLayout, boardSpec } from '../../../shared/tablero/mapas/datos.js';

const specs = new Map();
const SPECS_KEPT = 200;
/** Montar un mapa cuesta y no cambia en toda la partida: se guardan los últimos. */
export function specFor({ mapa, packs }) {
  const key = `${mapa}|${packs.join('|')}`;
  let spec = specs.get(key);
  if (!spec) {
    spec = boardSpec(boardLayout({ mapa, planets: packs.length }), packs.map((id) => ({ id, name: id })));
    if (specs.size >= SPECS_KEPT) specs.delete(specs.keys().next().value);
    specs.set(key, spec);
  }
  return spec;
}
export const liveSpec = ({ game, spec }) => (game.trip.orbit ? specAt(spec, game.trip.orbit.offset) : spec);

function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.min(i, Math.floor(rnd() * (i + 1))); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const lacks = (spec, id, pawn) => { const c = spec.cells[id]; return c.kind === 'station' && !pawn.emblems.includes(c.pack.id); };
export const seen = (game) => game.players.map((p) => ({ ...p, away: p.away || p.gone }));
const active = (p) => !p.away && !p.gone;

export function newGame({ id, config, mapa, packs, players }, rnd) {
  const order = shuffled(packs, rnd), spec = specFor({ mapa, packs: order });
  const pawns = shuffled(players, rnd).map((player) => ({ id: player.id, cell: spec.start, emblems: [], item: null, hits: 0, points: 0, away: false, gone: false, brought: false }));
  const trip = startTrip({ mapa, surprise: config.surprise, minis: config.minis }, rnd);
  return {
    id, seq: 0, mapa, packs: order, quick: config.quick === true, trip, agenda: agenda(spec, trip, pawns), clockEndsAt: null, lastRound: false,
    phase: 'turno', ms: 0, endsAt: null, events: [], turn: null, players: pawns,
    now: null, question: null, whale: null, mini: null, done: [], asked: [], miniPlayed: [], miniSeen: [], forgiven: [], shown: [], guesses: {}, final: null,
    mapTypes: {},      // de qué tipo han sido las últimas de los planetas de mapas, por nivel: una de cada dos es de tocar (questions.js)
  };
}

/** Mueve a varios a la vez. `moves`: [{ player, to }] */
const place = (game, spec, moves) => ({
  ...game, players: game.players.map((p, i) => { const m = moves.find((x) => x.player === i); return m ? { ...p, cell: m.to, brought: lacks(spec, m.to, p) } : p; }),
});

export function endTurn({ game, spec }) {
  const { trip } = game, who = game.players[game.turn];
  if (trip.mechanic !== 'tren' || trip.round < 2 || !who || !active(who)) return { game, events: [] };
  const { train, path, moves, passed } = moveTrain(spec, trip.train, seen(game));
  return { game: place({ ...game, trip: { ...trip, train } }, spec, moves), events: [{ t: 'tren', path, moves, passed, train }] };
}

export function nextTurn({ game }) {
  const events = [];
  if (!game.players.some(active)) return { nobody: true, events };
  for (let turn = (game.turn ?? -1) + 1; turn < game.players.length; turn++) {
    const p = game.players[turn];
    if (p.gone || game.done.includes(turn)) continue;         // quien ya ha acertado la pregunta final no vuelve a jugar: es la última ronda
    if (!p.away) return { turn, events };
    events.push({ t: 'salta', player: turn });
  }
  return { roundOver: true, events };
}

export function endRound({ game, spec }, rnd, { timeUp = false } = {}) {
  if (game.done.length || timeUp) return { game, events: [], next: 'fin' };
  const events = [];
  let next = game;
  if (game.trip.mechanic === 'orbita') {
    const { spin } = game.trip.orbit, now = liveSpec({ game, spec }), spun = spinOrbit(now, game.trip, seen(game), rnd);
    const moves = spun.moves.map((m, player) => ({ player, ...m })).filter((m) => !game.players[m.player].gone);
    next = place({ ...game, trip: spun.trip }, liveSpec({ game: { ...game, trip: spun.trip }, spec }), moves.filter((m) => m.moved));
    events.push({ t: 'giro', spin, offset: spun.trip.orbit.offset, next: spun.trip.orbit.spin, moves });
  }
  return { game: next, events, next: game.agenda ?? 'ronda' };
}

export function beginRound({ game, spec }) {
  const trip = { ...game.trip, round: game.trip.round + 1 }, next = { ...game, trip, turn: null };
  next.agenda = agenda(liveSpec({ game: next, spec }), trip, seen(next));
  return { game: next, events: [{ t: 'ronda', n: trip.round, agenda: next.agenda }] };
}

export function whaleTrip({ game, spec }, rides) {
  const moves = game.players.flatMap((p, player) => {
    if (p.gone) return [];
    const { right = false, choice = null } = rides[p.id] ?? {};
    return [{ player, ...whaleRide(spec, p, right, choice) }];
  });
  return { game: place(game, spec, moves.filter((m) => m.moved)), events: [{ t: 'ballena', moves }] };
}

export function told(game, events) {
  let { shown = [], guesses = {} } = game;
  const out = events.map((event) => {
    if (event.t in ANIM.first && !shown.includes(event.t)) { shown = [...shown, event.t]; return { ...event, first: true }; }
    if (event.t !== 'dado' || !Object.keys(guesses).length) return event;
    const roller = game.players[event.player].id, hit = game.players.flatMap((p, i) => (p.id !== roller && !p.gone && [event.n, event.second].includes(guesses[p.id]) ? [i] : []));
    guesses = guesses[roller] ? { [roller]: guesses[roller] } : {};      // quien ha tirado guarda la suya para la siguiente tirada de los demás
    return hit.length ? { ...event, guessed: hit } : event;              // quién no ha acertado no se dice
  });
  return { game: { ...game, shown, guesses }, events: out };
}

export function finalOf(game, { solo = false, timeUp = false } = {}) {
  const done = game.done.filter((i) => !game.players[i].gone);
  if (solo && !done.length) return { reason: 'solo', winners: [] };
  const list = winners(seen(game), done, timeUp);
  return { reason: done.length ? 'estrella' : 'reloj', winners: list.map((i) => game.players[i].id) };
}

/** Las menciones raras van primero, y nadie se queda sin una suya si se puede arreglar cambiando la de otro (emparejamiento, no «el primero que llega»). */
export function mentions(game, stats) {
  const ids = game.players.filter((p) => !p.gone).map((p) => p.id), value = (id, stat) => stats[id]?.[stat] ?? 0;
  const owner = new Map();                                    // mención → jugador
  const holders = MENTIONS.filter((m) => m.stat).map((m) => {
    const top = Math.max(0, ...ids.map((id) => value(id, m.stat)));
    return { id: m.id, who: top > 0 ? ids.filter((id) => value(id, m.stat) === top) : [] };
  });
  const mentionOf = (player) => [...owner].find(([, id]) => id === player)?.[0] ?? null;
  const give = (mention) => {
    const free = mention.who.find((player) => mentionOf(player) === null);
    if (free) owner.set(mention.id, free);
    return Boolean(free);
  };
  /** Hace sitio: a quien tiene ya una y puede llevarse esta, se le cambia si la suya le vale a otro que no tiene. */
  const swap = (mention) => mention.who.some((player) => {
    const has = holders.find((m) => m.id === mentionOf(player)), other = has?.who.find((id) => mentionOf(id) === null);
    if (!other) return false;
    owner.set(has.id, other); owner.set(mention.id, player);
    return true;
  });
  for (const mention of holders) if (!give(mention)) swap(mention);
  return Object.fromEntries(ids.map((id) => [id, mentionOf(id) ?? MENTIONS.at(-1).id]));
}
