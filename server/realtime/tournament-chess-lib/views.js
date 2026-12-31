// Torneo de ajedrez · LO QUE RECIBE CADA CUAL (docs/TORNEO-AJEDREZ.md §8.2 y §9.2): `ct_state`, con la forma exacta de tests/torneo-ajedrez-forma.js.
// Lo que alguien no debe ver NO VIAJA: lo quita esto, no la pantalla. Tres papeles:
//   quien juega   `you`, sin `host` (con amigos, quien lo lleva también juega: `you` y `host`)
//   la pizarra    ni `you` ni `host`. Es la única que ve el cuadro mientras vuelan las caras
//   el docente    `host`, sin `you`
// Los puntos no se guardan: se cuentan aquí cada vez, de `tour.log` pasado por fromBase() (una falta no tiene línea).
import { LIMITS, S2C } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import { movesOf } from '../../../shared/clasicos/ajedrez/partida.js';
import * as R from '../../../shared/clasicos/ajedrez/torneo.js';
import { dayAfter, plannedDays } from './cuadro.js';

/** Las jugadas como viajan: de dos casillas, y la pieza que corona en minúscula. */
export const norm = (moves) => movesOf(moves ?? '').map((m) => `${m.from}${m.to}${m.promo ?? ''}`).join('');
const cutMoves = (moves, plies) => movesOf(moves ?? '').slice(0, plies).map((m) => `${m.from}${m.to}${m.promo ?? ''}`).join('');
const gotOf = (won, side) => (won === null ? R.HALF.open : won === 'draw' ? R.HALF.draw : won === side ? R.HALF.win : R.HALF.loss);

export function createViews(hub) {
  const { ctx } = hub, views = {};
  /** Todas las personas apuntadas, también quien se fue: sus partidas cuentan para sus rivales. */
  const allIds = (tour) => [...tour.people.keys()];
  const activeIds = (tour) => [...tour.people.values()].filter((p) => !p.gone).map((p) => p.id);
  views.allIds = allIds; views.activeIds = activeIds;
  /** El registro de las rondas cerradas, con las faltas rehechas, y su tabla. `rounds`: hasta cuál. */
  views.closedLog = (tour, rounds = tour.closed) => R.fromBase(allIds(tour), tour.log.filter((l) => l.round <= rounds), rounds);
  views.closedTable = (tour, rounds = tour.closed) => R.standing(allIds(tour), views.closedLog(tour, rounds), rounds);
  views.luck = (tour) => new Map([...tour.people.values()].map((p) => [p.id, p.luck]));

  /** Lo que se calcula una vez para todo el mundo. */
  views.shared = (tour) => {
    const log = views.closedLog(tour), table = R.standing(allIds(tour), log, tour.closed), active = activeIds(tour), luck = views.luck(tour);
    const order = !tour.cup && tour.closed >= 2 ? R.orderOf(active, table, log, luck) : null, here = hub.peopleHere(tour).length;
    const base = tourOf(tour, { table, active, here });
    return { log, table, active, order, here, open: base, hidden: tour.cup && tour.reveal ? { ...base, reveal: true, cup: null, champion: null, medals: null, finale: tour.phase === 'ceremony' ? { from: null, moves: '', over: true } : base.finale } : base };
  };

  const tableState = (tour, x) => (x.state === 'playing' && (tour.paused || tour.phase === 'pairs' || x.stopped || x.pending) ? 'paused' : x.state);
  const cupGame = (tour, game, final) => ({
    n: game.n ?? null, ids: final ? [...game.ids] : [game.white, game.black], state: game.state, leg: game.leg,
    first: game.state === 'tie' || (game.leg === 2 && game.state !== 'done') ? game.first : null, won: final && tour.phase !== 'ceremony' ? null : game.won ?? null,
  });
  /** «Van delante hoy»: los grupos de puntos de arriba mientras quepan en 6 nombres y no pasen de un tercio de la gente (§9.2). */
  function aheadOf(tour, table, active) {
    const out = [];
    if (tour.cup || tour.closed < 2 || tour.closed >= (tour.rounds ?? Infinity) || tour.phase === 'lobby') return out;
    const groups = new Map();
    for (const id of active) { const { half } = table.get(id); groups.set(half, [...(groups.get(half) ?? []), id]); }
    const top = Math.min(LIMITS.ahead, Math.floor(active.length * LIMITS.aheadShare));
    let n = 0;
    for (const half of [...groups.keys()].sort((a, b) => b - a)) {
      const list = groups.get(half);
      if (n + list.length > top) { if (!out.length) out.push({ half, ids: [], n: list.length }); break; }
      out.push({ half, ids: list }); n += list.length;
    }
    return out;
  }
  function tourOf(tour, { table, active, here }) {
    const { cup } = tour;
    return {
      id: tour.id, code: tour.code, kind: tour.kind, mode: tour.mode, title: tour.title, phase: tour.phase, stage: tour.stage, phaseEndsAt: tour.paused ? null : tour.phaseEndsAt, paused: tour.paused ? { by: tour.paused.by } : null,
      round: tour.round, rounds: tour.rounds, semis: tour.semis, minutes: tour.minutes, mates: tour.mates, help: tour.help, hostId: tour.hostUserId, here, total: active.length + views.absentOf(tour).length, resting: tour.resting,
      days: tour.mode === 'days' ? plannedDays(tour, ctx.now()) : null,
      tables: tour.tables.map((x) => ({ n: x.n, white: x.white, black: x.black, state: tableState(tour, x) })),
      finale: tour.finale, ahead: aheadOf(tour, table, active), moments: tour.moments,
      cup: cup ? { semis: cup.semis && cup.semis.map((g) => cupGame(tour, g, false)), final: cupGame(tour, cup.final, true), minutes: cup.minutes, why: cup.why } : null,
      champion: tour.champion, medals: tour.medals,
    };
  }

  /** Lo que lleva ahora mismo: las rondas cerradas y, de la de ahora, solo lo suyo si ya ha acabado (o descansa). */
  function mine(tour, id, shared) {
    const base = shared.table.get(id), live = tour.round > tour.closed, lines = [];
    let { half, wins, rested } = base, n = tour.closed;
    if (live) {
      for (const x of tour.tables) {
        const line = x.main ?? (x.state === 'done' && !x.pending && !x.short ? x : null);
        if (!line || (line.white !== id && line.black !== id)) continue;
        const side = line.white === id ? 'w' : 'b', won = line.res ?? line.won;
        half += gotOf(won, side); wins += won === side ? 1 : 0; n = tour.round;
        lines.push({ round: tour.round, white: line.white, black: line.black, won, moves: line.moves });
      }
      if (tour.resting === id && tour.phase !== 'pairs') { half += R.HALF.rest; rested = true; n = tour.round; lines.push({ round: tour.round, rest: id }); }
    }
    return { half, wins, rested, n, lines };
  }
  function youOf(tour, person, shared) {
    const { id } = person, { cup } = tour, hidden = Boolean(cup && tour.reveal), own = mine(tour, id, shared), x = tour.tables.find((t) => t.white === id || t.black === id) ?? null;
    const withMoves = ['between', 'dayend', 'ceremony'].includes(tour.phase), people = tour.semis ?? R.hasCup(shared.active.length) ? 8 : 4;
    const total = (tour.rounds ?? R.roundsFor(shared.active.length)) + R.extra(people) + tour.extra, left = Math.max(0, total - Math.max(tour.round, own.n));
    const inSemi = cup?.semis?.find((g) => g.white === id || g.black === id), missed = cup?.missed.get(id);
    const what = !cup || hidden ? undefined : tour.medals?.silver === id ? 'silver' : cup.final.ids.includes(id) ? 'final'
      : tour.medals?.bronze.includes(id) || missed || (inSemi?.state === 'done' && inSemi.won !== id) ? 'bronze' : inSemi ? 'semis' : undefined;
    const st = x ? tableState(tour, x) : null, state = tour.phase === 'pairs' || !x ? (tour.resting === id ? 'resting' : hub.flow.isLate(tour, id) ? 'late' : 'waiting') : st === 'done' || st === 'saved' ? 'done' : 'playing';
    const rows = [...tour.log.filter((l) => l.round <= tour.closed && l.cup !== 'short' && (l.rest === id || l.white === id || l.black === id)), ...own.lines];
    return {
      id, state, ...(!cup && { half: own.half }), wins: own.wins, left: R.gamesLeft({ rested: own.rested }, shared.here || shared.active.length, left), ...(what && { cup: what }),
      ...(cup && !hidden && cup.fresh && ['cup', 'pairs'].includes(tour.phase) && !what && cup.report.out.some((o) => o.id === id) && { tied: true }),
      ...(shared.order && tour.semis && tour.closed < tour.rounds && R.canReach(id, shared.table, shared.order, 8, tour.closed, tour.rounds) && { can: true }),
      ...(missed && !hidden && what === 'bronze' && { missed: { what: missed.what, by: missed.by.slice(0, 2) } }),
      table: state === 'playing' ? { n: x.n, code: x.code } : null, rival: x ? (x.white === id ? x.black : x.white) : null, colour: x ? (x.white === id ? 'w' : 'b') : null,
      log: Array.from({ length: own.n }, (_, i) => i + 1).map((round) => {
        const l = rows.find((g) => g.round === round);
        if (!l || l.rest !== undefined) return { round, rival: null, colour: null, got: l ? R.HALF.rest : R.HALF.off };
        const side = l.white === id ? 'w' : 'b', rival = side === 'w' ? l.black : l.white;
        if (rival === null || rival === undefined) return { round, rival: null, colour: null, got: gotOf(l.won, side) };      // su rival borró la cuenta: el punto se conserva
        return { round, rival, colour: side, got: gotOf(l.won, side), ...(withMoves && { moves: norm(l.moves) }) };
      }),
      prize: tour.phase === 'ceremony' && !hidden ? tour.prizes?.get(id) ?? null : null,
    };
  }
  /** Lo de quien lleva el torneo. Con amigos (`slim`) lo lleva alguien que juega: ni puntos, ni resultados, ni a cuánto se quedó nadie (§9.2). */
  function hostOf(tour, shared, slim = false) {
    const { cup } = tour, lobby = tour.phase === 'lobby';
    if (slim) return { all: shared.active.map((id) => ({ id, here: Boolean(tour.people.get(id).here) })), results: [], undo: null, flags: [], missing: tour.missing ? { what: tour.missing.what, ids: tour.missing.ids, next: tour.missing.next, day: tour.missing.day, minutes: tour.missing.minutes } : null, ...(lobby && { key: [], today: hub.flow.todayPlan(tour) }), cut: null };
    const absent = lobby ? views.absentOf(tour) : [], last = ['between', 'dayend', 'cup'].includes(tour.phase) && tour.round === tour.closed ? (tour.lastTables ?? []).filter((x) => x.round === tour.round && !x.short) : [];
    return {
      all: [...shared.active.map((id) => ({ id, half: mine(tour, id, shared).half, here: Boolean(tour.people.get(id).here) })), ...absent.map((p) => ({ id: p.id, half: 0, here: false }))],
      results: tour.tables.filter((x) => x.state === 'done' && !x.pending).map((x) => ({ n: x.n, won: x.res, reason: x.reason })),
      ...(last.length > 0 && { last: last.map((x) => ({ n: x.n, white: x.white, black: x.black, won: x.res, reason: x.reason, cup: Boolean(x.cup) })) }),
      undo: tour.undo ? { n: tour.undo.n, until: tour.undo.until } : null, flags: hub.flow.flagsOf(tour), missing: tour.missing ? { what: tour.missing.what, ids: tour.missing.ids, next: tour.missing.next, day: tour.missing.day, minutes: tour.missing.minutes } : null,
      ...(lobby && { key: hub.cuadro.keyPeople(tour, shared), today: hub.flow.todayPlan(tour) }),
      cut: cup ? { last: cup.report.last, out: cup.report.out } : null,
    };
  }

  /**
   * El `ct_state` de esa conexión. @param {'player'|'host'|'board'} role @param {object|null} person quien juega (también quien lo lleva, con amigos)
   * @param {boolean} people ¿va la lista de gente? Solo cuando ha cambiado
   */
  views.stateFor = (tour, { role, person = null, people = false }, shared = views.shared(tour)) => {
    const msg = { t: S2C.state, serverTime: ctx.now(), tour: role === 'player' ? shared.hidden : shared.open };
    if (people) msg.people = role === 'host' && tour.phase === 'lobby' ? [...views.peopleOf(tour), ...views.absentOf(tour)] : views.peopleOf(tour);
    msg.you = person ? youOf(tour, person, shared) : null;
    if (role === 'host') msg.host = hostOf(tour, shared);
    else if (person && tour.kind === 'friends' && person.id === tour.hostUserId) msg.host = hostOf(tour, shared, true);
    return msg;
  };
  /** El primer día, en la sala de espera: la gente de la clase que aún no ha entrado nunca, con su nombre. Solo para el docente (§6: «Ya estáis 17 de 19»). */
  views.absentOf = (tour) => (tour.phase === 'lobby' && tour.round === 0 ? tour.classmates ?? [] : []).filter((p) => !tour.people.has(p.id));
  views.peopleOf = (tour) => [...tour.people.values()].map((p) => ({ id: p.id, username: p.username, equipped: p.equipped }));
  views.cutMoves = cutMoves;
  views.dayAfter = dayAfter;
  return views;
}
