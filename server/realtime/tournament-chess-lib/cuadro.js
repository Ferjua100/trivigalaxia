// Torneo de ajedrez · EL CUADRO (docs/TORNEO-AJEDREZ.md §4.6, §4.7 y §6.3): quiénes entran, las dos semifinales, sus cortitas, la Gran Final, qué pasa si
// falta alguien, y la Copa. Las reglas son de shared/clasicos/ajedrez/torneo.js; aquí solo se les da de comer.
//
// LOS PUESTOS SALEN SOLO DE LAS RONDAS DE ANTES: `before(log, rounds)` y la tabla hecha con él. Los colores y si acaban de jugar, de todo lo jugado.
//
// `tour.cup`, mientras vive (se guarda entero en la columna `cup`, dentro de `x`, para seguir otro día):
//   { semis: [Game, Game]|null, final: Game, minutes, why, line: [ids en orden: quienes entran y quienes irían después], report: cutReport,
//     missed: Map id → { what: 'semis'|'final', by: [ids] }, fresh: recién hecho (para `you.tied`), played: [{ won, lost }]|null }
//   Game: { first, second (quien llegó por delante, y la otra persona), white, black, n: tablero|null, state: 'wait'|'playing'|'tie'|'saved'|'done', leg: 1|2,
//           res: resultado de la partida, short: el de la cortita, won: id|null, ids: (solo la final) quien viene de cada semifinal }
import { addDays, gameDay, weekdayOf } from '../../lib/dates.js';
import * as R from '../../../shared/clasicos/ajedrez/torneo.js';
import { movesOf } from '../../../shared/clasicos/ajedrez/partida.js';

/** El siguiente día de clase después de `day`. Sin días elegidos, el siguiente. */
export function dayAfter(tour, day) {
  for (let i = 1; i <= 7; i++) { const next = addDays(day, i); if (!tour.days.length || tour.days.includes(weekdayOf(next))) return next; }
  return addDays(day, 1);
}
/**
 * El calendario (`tour.days`): los días ya jugados, con su fecha de verdad, y los que quedan, según el plan. Es un plan, no un candado (§13): si un día no
 * se juega, se corre solo. @returns {{ day: string, rounds: number[], semis: boolean, final: boolean }[]}
 */
export function plannedDays(tour, now) {
  const people = Math.max([...tour.people.values()].filter((p) => !p.gone).length, tour.round === 0 ? tour.groupSize ?? 0 : 0), rounds = tour.rounds ?? R.roundsFor(Math.max(people, 4)), semis = tour.semis ?? R.hasCup(people), today = gameDay(now);
  const out = [], entry = (day) => { let one = out.find((d) => d.day === day); if (!one) { one = { day, rounds: [], semis: false, final: false }; out.push(one); } return one; };
  const put = (one, slot) => { if (slot === 'semis') one.semis = true; else if (slot === 'final') one.final = true; else if (!one.rounds.includes(slot)) one.rounds.push(slot); };
  const startOf = (test) => { const at = tour.log.filter((l) => l.startedAt && test(l)).map((l) => l.startedAt); return at.length ? Math.min(...at) : null; };
  const slots = [...Array.from({ length: rounds }, (_, i) => i + 1), ...(semis ? ['semis'] : []), 'final'], left = [];
  for (const slot of slots) {
    const live = tour.tables.some((x) => (slot === 'semis' ? x.cup === 'semi' : slot === 'final' ? x.cup === 'final' : !x.cup && x.round === slot));
    const at = startOf((l) => (slot === 'semis' ? l.cup === 'semi' : slot === 'final' ? l.cup === 'final' : l.round === slot && l.rest === undefined));
    if (at !== null && !left.length) {
      put(entry(gameDay(at)), slot);
      // unas semifinales empezadas otro día y que se acaban hoy: hoy también son «semifinales»
      if (slot === 'semis' && gameDay(at) !== today && tour.today && !tour.today.over && tour.cup?.semis?.some((g) => g.state !== 'done')) put(entry(today), slot);
    } else if (live && !left.length) put(entry(today), slot); else left.push(slot);
  }
  // lo que queda: lo de hoy, si el torneo está abierto y aún toca algo; lo demás, a los días de clase que vienen
  const open = Boolean(tour.today) && !tour.today.over, per = Math.max(1, tour.perDay);
  if (open) {
    let room = Math.max(0, tour.today.allow - tour.today.slots);
    while (left.length && left[0] !== 'final' && room > 0) { put(entry(today), left.shift()); room -= 1; }
    if (left[0] === 'final' && tour.today.final) put(entry(today), left.shift());
  }
  let day = tour.today ? today : out.length && out.at(-1).day >= today ? out.at(-1).day : addDays(today, -1);
  while (left.length) {
    day = dayAfter(tour, day);
    const one = entry(day);
    if (left[0] === 'final') { put(one, left.shift()); continue; }
    for (let i = 0; i < per && left.length && left[0] !== 'final'; i++) put(one, left.shift());
  }
  if (tour.today) for (const one of out) if (one.day === today) one.today = true;      // cuál es hoy, dicho por el servidor: las pantallas no lo adivinan
  return out.length ? out : [{ day: today, rounds: [], semis: false, final: true }];
}

export function createCuadro(hub) {
  const cuadro = {}, V = () => hub.views;
  const pieces = (tour) => { const ids = V().allIds(tour), old = R.before(V().closedLog(tour), tour.rounds); return { ids, old, table: R.standing(ids, old, tour.rounds), luck: V().luck(tour) }; };

  /** Quiénes entrarían, eligiendo entre `from`. */
  cuadro.want = (tour, from = V().activeIds(tour)) => { const { old, table, luck } = pieces(tour); return R.seeds(from, table, old, luck, tour.rounds, R.places(tour.semis ? 8 : 4)); };
  /** Las personas de las que depende lo que viene: las de las semifinales sin acabar, o las dos de la final. */
  cuadro.needed = (tour, what) => {
    const { cup } = tour;
    if (what === 'semis') return cup?.semis ? cup.semis.filter((g) => g.state !== 'done').flatMap((g) => [g.first, g.second]) : cuadro.want(tour).seeds;
    if (cup?.final.first) return [cup.final.first, cup.final.second];
    const pair = cup ? R.finale(playedOf(cup), cup.line, V().activeIds(tour)) : null;
    return pair ? [pair.first, pair.second] : cuadro.want(tour).seeds.slice(0, 2);
  };
  const playedOf = (cup) => (cup.semis ?? []).filter((g) => g.won).map((g) => ({ won: g.won, lost: g.won === g.white ? g.black : g.white }));
  const blank = (more) => ({ first: null, second: null, white: null, black: null, n: null, state: 'wait', leg: 1, res: null, short: null, won: null, ...more });

  /**
   * Hace el cuadro con quienes están en `from`. Si no hay cuatro personas, no hay semifinales: Gran Final directa (§6.3). @returns {boolean} false si no hay ni dos
   */
  cuadro.make = (tour, { from = V().activeIds(tour) } = {}) => {
    const { old, table, luck } = pieces(tour);
    if (tour.semis && from.length < 4) tour.semis = false;
    const pick = R.seeds(from, table, old, luck, tour.rounds, R.places(tour.semis ? 8 : 4));
    if (pick.seeds.length < 2) return false;
    const all = V().closedTable(tour), log = V().closedLog(tour), report = R.cutReport(pick, table, old, luck, tour.rounds);
    const game = (m) => blank({ ...m, ...R.cupColours(hub.rng, all, log, m.first, m.second) });
    tour.cup = {
      semis: tour.semis ? R.semis(pick.seeds, all).map(game) : null, final: blank({ ids: tour.semis ? [null, null] : [...pick.seeds] }), minutes: hub.flow.finalMinutes(tour),
      why: report.out.length && pick.why !== 'points' ? pick.why : null, line: [...pick.seeds, ...pick.next], report, missed: tour.cup?.missed ?? new Map(), fresh: true, played: null,
    };
    if (!tour.semis) Object.assign(tour.cup.final, { first: pick.seeds[0], second: pick.seeds[1] }, R.cupColours(hub.rng, all, log, pick.seeds[0], pick.seeds[1]));
    tour.stage = tour.semis ? 'semis' : 'final';
    return true;
  };

  /** Quiénes juegan la final, con quienes están (`here`), y con qué colores. @returns {boolean} false si no hay dos personas */
  cuadro.makeFinal = (tour, here = V().activeIds(tour)) => {
    const { cup } = tour, played = playedOf(cup), pair = R.finale(played.length === 2 ? played : [], cup.line, here);
    if (!pair) return false;
    const f = cup.final;
    Object.assign(f, pair, R.cupColours(hub.rng, V().closedTable(tour), V().closedLog(tour), pair.first, pair.second));
    const two = [pair.first, pair.second], ids = cup.semis ? f.ids.map((id) => (two.includes(id) ? id : null)) : [...two];
    for (const id of two) if (!ids.includes(id)) ids[ids.indexOf(null)] = id;
    Object.assign(f, { ids, state: 'wait', leg: 1, res: null, short: null, won: null, n: null });
    cup.played = played;
    tour.stage = 'final';
    return true;
  };

  cuadro.gameOf = (tour, x) => {
    const { cup } = tour;
    if (!cup || !x.cup) return null;
    const has = (g) => (g.white === x.white && g.black === x.black) || (g.white === x.black && g.black === x.white);
    return x.cup === 'final' ? (has(cup.final) ? cup.final : null) : cup.semis?.find(has) ?? null;
  };
  /** Ha acabado una partida del cuadro (o su cortita). @returns {'tie'|'done'|null} 'tie': tablas, y toca cortita */
  cuadro.settle = (tour, x) => {
    const game = cuadro.gameOf(tour, x);
    if (!game) return null;
    if (!x.short) {
      game.res = x.res;
      if (x.res === 'draw') { game.state = 'tie'; return 'tie'; }
      Object.assign(game, { state: 'done', won: x.res === 'w' ? x.white : x.black });
    } else {
      game.short = x.res;
      Object.assign(game, { state: 'done', won: R.winner({ first: game.first, white: game.white, black: game.black }, ['draw', x.res]).id });
    }
    cuadro.fill(tour);
    return 'done';
  };
  /** Pasa a la final quien gana cada semifinal, en cuanto acaba. */
  cuadro.fill = (tour) => { const { cup } = tour; if (cup?.semis && !cup.final.first) cup.semis.forEach((g, s) => { cup.final.ids[s] = g.state === 'done' ? g.won : null; }); };
  /** Una partida del cuadro se decide sin jugarla: pasa `id` (falta la otra persona, §6.3). */
  cuadro.pass = (tour, game, id) => { Object.assign(game, { state: 'done', won: id }); cuadro.fill(tour); };

  /** Copa, plata y bronces, y las cinco últimas jugadas de la final (de la cortita, si la hubo). */
  cuadro.finish = (tour) => {
    const { cup } = tour, f = cup.final, order = R.orderOf(V().activeIds(tour), V().closedTable(tour), V().closedLog(tour), V().luck(tour));
    const m = R.medals(f.won, { first: f.first, second: f.second }, cup.played?.length === 2 ? cup.played : [], order, [...cup.missed.keys()]);
    const last = [...tour.log].reverse().find((l) => l.cup === 'short' && [l.white, l.black].includes(f.won) && [l.white, l.black].includes(m.silver) && l.round === tour.round) ?? [...tour.log].reverse().find((l) => l.cup === 'final');
    const moves = V().cutMoves(last?.moves ?? '', Infinity), plies = movesOf(moves).length, from = V().cutMoves(moves, Math.max(0, plies - hub.timings.replayMoves));
    // una cuenta borrada no sale en el podio
    tour.champion = m.gold; tour.medals = { silver: m.silver, bronze: m.bronze.filter((id) => !tour.people.get(id)?.deleted).slice(0, 4) }; tour.finale = { from, moves: moves.slice(from.length), over: true };
    return m;
  };

  /** A quién conviene esperar antes de empezar (`host.key`, §6.3): quien juega la final o una semifinal, o puede llegar a ellas, y aún no ha entrado. */
  cuadro.keyPeople = (tour, shared) => {
    const { cup } = tour, away = (id) => { const p = tour.people.get(id); return p && !p.gone && !p.here; };
    if (cup) return [...new Set([...(cup.semis ?? []).filter((g) => g.state !== 'done').flatMap((g) => [g.first, g.second]), ...(cup.final.first && cup.final.state !== 'done' ? [cup.final.first, cup.final.second] : cup.final.ids)])].filter((id) => id !== null && away(id));
    if (tour.rounds === null || tour.closed < Math.max(1, tour.rounds - tour.perDay)) return [];
    const top = cuadro.want(tour).seeds, people = tour.semis ? 8 : 4;
    return shared.active.filter((id) => away(id) && (top.includes(id) || (shared.order && tour.closed < tour.rounds && R.canReach(id, shared.table, shared.order, people, tour.closed, tour.rounds))));
  };

  // ── para la base
  cuadro.toJson = (cup) => cup && { semis: cup.semis?.map((g) => [g.first, g.second]) ?? null, final: cup.final.first ? [cup.final.first, cup.final.second] : null, minutes: cup.minutes, missed: [...cup.missed.keys()], x: { ...cup, missed: [...cup.missed] } };
  cuadro.fromJson = (json) => (json?.x ? { ...json.x, missed: new Map(json.x.missed), fresh: false } : null);
  return cuadro;
}
