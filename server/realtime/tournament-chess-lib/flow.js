// Torneo de ajedrez · LOS MOMENTOS (docs/TORNEO-AJEDREZ.md §4 y §6): de la sala de espera a la Copa. Cada momento tiene su relevo automático: el docente
// solo hace falta para empezar el día y para elegir si falta alguien del cuadro.
//
//   lobby → [resume] → pairs → round → between → pairs → … → between → cup → pairs → semis → between → cup → pairs → final → ceremony
//                                                  └ dayend (se cierra y se guarda)        └ dayend                └ dayend
// Lo que viene después de cada momento se decide SIEMPRE mirando cómo está el torneo (`pending`), no con lo que se apuntó al entrar en él: por eso tras un
// reinicio basta con volver a entrar en el mismo momento (`thaw`). «Otro día», reinicio y caída son el mismo camino (§10).
//
// UNA MESA (`tour.tables[]`): { n: tablero que se ve, dbn: el de la base (una cortita, 100 + el suyo), round, white, black, cup: ''|'semi'|'final', short,
//   state: 'paused' (aún no empieza)|'playing'|'saved'|'done', res, reason, moves, bank, mins, code, gameId, startedAt, endedAt, movedAt,
//   stopped (el docente ha parado su reloj), pending (resultado puesto, aún se puede deshacer), forced (lo decide el torneo), main (la primera partida, si esta es su cortita) }
import { CHESS_TOURNAMENT, ERRORS, PLAYING, RESULTS, SHORT_N } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import * as R from '../../../shared/clasicos/ajedrez/torneo.js';
import { movesOf } from '../../../shared/clasicos/ajedrez/partida.js';
import { errors } from '../../lib/errors.js';
import { gameDay } from '../../lib/dates.js';
import { createRng } from '../../lib/rng.js';
import { rtError } from '../lib/config.js';
import { dayAfter } from './cuadro.js';
import { norm } from './views.js';

const MAX_TABLES = 20, ROUND_PHASES = Object.freeze(['round', 'semis', 'final']);
const wrong = (message) => rtError('wrong_phase', message);

export function createFlow(hub) {
  const { ctx } = hub, flow = {}, now = () => ctx.now(), T = () => hub.timings;
  const V = () => hub.views, C = () => hub.cuadro, M = () => hub.mesas, S = () => hub.store;
  const friends = (tour) => tour.kind === 'friends';
  const isHere = (tour, id) => { const p = tour.people.get(id); return Boolean(p && p.here && !p.gone); };
  const hereIds = (tour) => hub.peopleHere(tour).map((p) => p.id);
  const minute = () => T().minuteMs;
  const lessonOf = (tour) => (tour.kind === 'class' && tour.mode === 'days' ? tour.lesson : Infinity);

  // ═════════════════════════ entrar en un momento ═════════════════════════
  function enter(tour, phase, ms = null) {
    tour.timer?.cancel();
    Object.assign(tour, { timer: null, leftMs: null, phase, phaseEndsAt: ms === null ? null : now() + ms });
    if (ms !== null) { if (tour.paused) tour.leftMs = ms; else tour.timer = hub.later(ms, () => fire(tour), tour); }
    hub.persist(tour);
    hub.tell(tour);
  }
  /** Se acaba el tiempo del momento. */
  function fire(tour) {
    tour.timer = null;
    if (tour.dead) return;
    if (tour.phase === 'pairs') startTables(tour);
    else if (tour.phase === 'between' || tour.phase === 'cup') advance(tour);
    else if (tour.phase === 'dayend') closeDay(tour, 'dayend');
    else if (tour.phase === 'ceremony') finishTour(tour);
    else if (tour.phase === 'resume') { tour.phaseEndsAt = null; for (const x of tour.tables) if (x.state === 'playing' && !x.cup) force(tour, x, 'draw'); hub.tellSoon(tour); }
  }

  // ═════════════════════════ qué toca ═════════════════════════
  /** Lo siguiente que hay que jugar o hacer, mirando solo cómo está el torneo. */
  function pending(tour) {
    const { cup } = tour;
    if (!cup) return tour.rounds === null || tour.closed < tour.rounds ? 'round' : 'cup';
    if (cup.semis?.some((g) => g.state !== 'done')) return 'semis';
    if (!cup.final.first) return 'finalists';
    return cup.final.state === 'done' ? 'ceremony' : 'final';
  }
  flow.pending = pending;
  const stageOf = (tour) => (!tour.cup ? 'rounds' : tour.cup.semis?.some((g) => g.state !== 'done') ? 'semis' : 'final');
  /** Los minutos de lo guardado: lo más que puede durar `resume`. */
  const resumeOf = (tour) => { const saved = tour.log.filter((l) => l.state === 'saved'); return saved.length ? Math.max(1, R.resumeMinutes(saved.map((l) => (l.bank ?? [R.SHORT * 60_000, R.SHORT * 60_000]).map((ms) => ms / 60_000)))) : 0; };
  /** ¿Se juega hoy también la final, detrás de las semifinales? Solo si las semifinales venían de otro día (§4.3 y §6.3). */
  const finalAfterSemis = (tour) => Boolean(tour.today?.semisFirst) && Boolean(R.finalDay({ lesson: lessonOf(tour), semis: tour.minutes, resume: tour.today.resume }));
  /** ¿Toca hoy? Por jornadas: las rondas del día, y no se empieza lo que no da tiempo a jugar (§4.3). La final, en su día. */
  function canToday(tour, what) {
    const t = tour.today;
    if (t.force) return true;
    if (tour.wait) return false;
    if (tour.mode === 'today') return true;
    if (what === 'final') return t.played.length === 0 || (t.played.length === 1 && t.played[0] === 'semis' && finalAfterSemis(tour));
    if (t.played.length >= t.allow) return false;
    return t.played.length === 0 || t.endsAt === null || R.worth((t.endsAt - now()) / minute(), tour.minutes);
  }
  /** A cuántos minutos se juega la Gran Final: 10, o los que quepan si ese día hay algo antes (§4.3). En «Hoy», los del torneo. */
  flow.finalMinutes = (tour) => {
    if (tour.mode === 'today') return tour.minutes;
    const t = tour.today, lesson = lessonOf(tour), same = t?.semisFirst ? R.finalDay({ lesson, semis: tour.minutes, resume: t.resume }) : null;      // las semifinales venían de otro día: la final va detrás, a lo que quepa
    return (same ?? R.finalDay({ lesson, resume: t && t.played.length === 0 ? t.resume : 0 }) ?? { minutes: R.MINUTES[0] }).minutes;
  };
  /** Lo de hoy, con lo que quedó a medias (`host.today`, en la sala de espera). */
  flow.todayPlan = (tour) => {
    const resume = resumeOf(tour), what = pending(tour), lesson = lessonOf(tour), people = V().activeIds(tour).length;
    if (tour.mode === 'today') { const rounds = tour.rounds ?? R.roundsFor(Math.max(people, 4)), slots = Math.max(0, rounds - tour.closed) + (tour.cup ? (what === 'semis' ? 2 : 1) : R.extra(people)); return { minutes: R.ENTER + resume + slots * R.roundMinutes(tour.minutes) + R.CEREMONY, resume }; }
    if (what === 'final' || what === 'finalists' || (what === 'cup' && tour.semis === false)) return { minutes: (R.finalDay({ lesson, resume }) ?? { total: R.ENTER + resume + R.roundMinutes(R.MINUTES[0]) + R.CEREMONY }).total, resume };
    const semisFirst = (what === 'cup' || what === 'semis') && (tour.perDay >= 2 || tour.extra > 0), both = semisFirst ? R.finalDay({ lesson, semis: tour.minutes, resume }) : null;
    if (both) return { minutes: both.total, resume };
    const slots = what === 'round' ? Math.min(tour.perDay, Math.max(1, (tour.rounds ?? R.roundsFor(Math.max(people, 4))) - tour.closed + (tour.semis ?? R.hasCup(people) ? 1 : 0))) : 1;
    return { minutes: R.todayMinutes(slots, tour.minutes, resume), resume };
  };

  /** Abre el día: la sala de espera. */
  flow.openDay = (tour) => {
    Object.assign(tour, { today: { startedAt: null, endsAt: null, allow: tour.perDay, played: [], slots: 0, final: false, over: false, force: false, semisFirst: ['cup', 'semis'].includes(pending(tour)) && (tour.perDay >= 2 || tour.extra > 0), resume: resumeOf(tour) }, stage: stageOf(tour), wait: null, missing: null, tables: [], resting: null, moments: [], dayPeople: new Set() });
    refreshToday(tour);
    enter(tour, 'lobby');
  };
  /** Lo que el calendario tiene que saber de hoy. */
  function refreshToday(tour) {
    const t = tour.today;
    if (!t) return;
    t.slots = t.played.length;
    const begun = pending(tour) === 'semis' && !t.played.includes('semis') && tour.cup.semis.every((g) => g.state !== 'wait');      // semifinales empezadas otro día: hoy solo se acaban, y luego va la final
    const what = begun ? 'final' : pending(tour);
    t.final = tour.mode === 'today' ? true : !tour.wait && (what === 'final' || what === 'finalists' || (what === 'cup' && tour.semis === false) ? t.played.length === 0 || (t.played[0] === 'semis' && finalAfterSemis(tour)) : (what === 'cup' || what === 'semis') && t.played.length < t.allow && finalAfterSemis(tour));
    if (tour.mode === 'today') t.allow = 99;
  }
  /** «¡Empezar con 17!» */
  flow.start = (tour) => {
    if (tour.phase !== 'lobby') throw wrong('El torneo ya ha empezado.');
    const here = hereIds(tour).length, min = tour.round === 0 ? CHESS_TOURNAMENT.min : CHESS_TOURNAMENT.minLater;
    if (here < min) throw rtError('ct_few', min === CHESS_TOURNAMENT.min ? ERRORS.ct_few : `Hacen falta ${min} personas.`);
    const t = tour.today, what = pending(tour);
    Object.assign(t, { startedAt: now(), endsAt: Number.isFinite(lessonOf(tour)) ? now() + (tour.lesson - R.SETUP) * minute() : null, resume: resumeOf(tour), semisFirst: (what === 'cup' || what === 'semis') && (tour.perDay >= 2 || tour.extra > 0) });
    tour.state = 'playing';
    for (const id of hereIds(tour)) tour.dayPeople.add(id);
    if (tour.log.some((l) => l.state === 'saved')) startResume(tour); else advance(tour);
  };

  function advance(tour) {
    if (tour.dead) return;
    if (tour.off) { closeDay(tour, 'mode_off'); return; }
    if (tour.wait) { endDay(tour); return; }
    if (tour.log.some((l) => l.state === 'saved') || tour.tables.some((x) => x.state === 'saved')) { endDay(tour); return; }      // antes del cuadro y de la final no puede quedar ninguna a medias (§4.8)
    const what = pending(tour);
    if (what === 'round') { if (canToday(tour, 'round')) startPairs(tour, 'round'); else endDay(tour); return; }
    if (what === 'cup') {
      const next = tour.semis ? 'semis' : 'final';
      if (canToday(tour, next) && !ready(tour, next)) return;
      if (!C().make(tour)) { endDay(tour); return; }
      showCup(tour, true);
      return;
    }
    if (what === 'finalists') {
      if (!C().makeFinal(tour) && !C().makeFinal(tour, hereIds(tour))) { endDay(tour); return; }
      tour.cup.minutes = flow.finalMinutes(tour);
      showCup(tour, false);
      return;
    }
    if (what === 'ceremony') { ceremony(tour); return; }
    if (!canToday(tour, what)) { endDay(tour); return; }
    if (!ready(tour, what)) return;
    if (what === 'final') tour.cup.minutes = flow.finalMinutes(tour);
    startPairs(tour, what);
  }
  flow.advance = advance;

  /** ¿Hay una pantalla para toda la clase? Una pizarra conectada o, con una sola pantalla, el portátil del docente (que es lo que se ve en la pizarra, §6.4). */
  const screenOn = (tour) => hub.boardsOf(tour).length > 0 || (tour.kind === 'class' && Boolean(tour.host?.conn?.open));
  /** El cuadro, en grande. Recién hecho, las caras vuelan primero en la pizarra: hasta que llegan, a los portátiles no va (§6). */
  function showCup(tour, fresh) {
    tour.revealTimer?.cancel();
    tour.reveal = fresh && screenOn(tour);
    refreshToday(tour);
    if (tour.reveal) tour.revealTimer = hub.later(T().revealMs, () => { tour.reveal = false; hub.tell(tour); }, tour);
    enter(tour, 'cup', T().cupMs + (tour.reveal ? T().revealMs : 0));
  }

  // ═════════════════════════ falta alguien del cuadro (§6.3) ═════════════════════════
  function clearMissing(tour) { tour.missing?.timer?.cancel(); tour.missing = null; }
  /** ¿Están quienes tienen que jugar las semifinales, o la final? Si no, se pregunta (con amigos, a los 2 minutos entra quien va después) y aquí se espera. */
  function ready(tour, what) {
    const need = C().needed(tour, what), lack = need.filter((id) => !isHere(tour, id));
    if (!lack.length) { clearMissing(tour); return true; }
    ask(tour, what, lack, need);
    return false;
  }
  function ask(tour, what, lack, need) {
    const here = hereIds(tour), lesson = lessonOf(tour), { cup } = tour;
    let next;
    if (what === 'resume') next = need.filter((id) => isHere(tour, id));
    else if (what === 'semis') next = cup?.semis?.some((g) => g.state === 'done') ? need.filter((id) => isHere(tour, id)) : (here.length >= 2 ? C().want(tour, here).seeds : []).filter((id) => !need.includes(id));
    else { const pair = cup ? R.finale(cup.played ?? [], cup.line, here) : null; next = pair ? [pair.first, pair.second].filter((id) => !need.includes(id)) : here.length >= 2 ? C().want(tour, here).seeds.slice(0, 2).filter((id) => !need.includes(id)) : []; }
    const finalMin = cup?.minutes ?? R.MINUTES.at(-1), dflt = { total: R.ENTER + R.roundMinutes(tour.minutes) + R.roundMinutes(finalMin) + R.CEREMONY };
    const minutes = what === 'semis' ? { wait: (R.finalDay({ lesson, semis: tour.minutes }) ?? dflt).total, next: R.roundMinutes(tour.minutes) }
      : what === 'final' ? { wait: R.roundMinutes(finalMin) + R.CEREMONY, next: (R.finalDay({ lesson, resume: tour.today.resume }) ?? dflt).total }
        : { wait: (R.finalDay({ lesson, resume: Math.round(T().resumeCupMs / 60_000) }) ?? { total: tour.lesson }).total, next: (R.finalDay({ lesson }) ?? dflt).total };
    const timer = tour.missing?.timer ?? (friends(tour) ? hub.later(T().missingFriendsMs, () => flow.decide(tour, 'next'), tour) : null), again = Boolean(tour.missing);
    tour.missing = { what, ids: lack, next, day: tour.mode === 'days' ? dayAfter(tour, gameDay(now())) : null, minutes, timer };
    if (again || tour.phase === 'resume') { hub.persist(tour); hub.tellSoon(tour); } else enter(tour, 'between');
  }
  /** El docente elige (`ct_missing`): esperar a otro día, o que entre quien va después. */
  flow.decide = (tour, what) => {
    const m = tour.missing;
    if (!m) throw wrong('Ahora no hay nada que elegir.');
    const here = hereIds(tour);
    clearMissing(tour);
    if (what === 'wait') {
      // hoy, una ronda más para todo el mundo, también quienes están en el cuadro: ya no cambia quién entra
      tour.wait = m.what;
      if (here.length >= 2) startPairs(tour, 'extra'); else endDay(tour);
      return;
    }
    const { cup } = tour;
    if (m.what === 'resume') {
      for (const line of tour.log.filter((l) => l.state === 'saved')) {
        const x = savedTable(tour, line), game = C().gameOf(tour, x);
        if (!game || (isHere(tour, line.white) && isHere(tour, line.black))) continue;
        const id = isHere(tour, game.first) ? game.first : isHere(tour, game.second) ? game.second : game.first;      // si faltan las dos, pasa quien llegó por delante
        Object.assign(line, { state: 'done', won: id === line.white ? 'w' : 'b', reason: 'host', endedAt: now(), extra: null });
        S().putGame(tour.id, line);
        C().pass(tour, game, id);
      }
      startResume(tour);
      return;
    }
    if (m.what === 'semis' && cup?.semis?.some((g) => g.state === 'done')) {
      for (const game of cup.semis.filter((g) => g.state !== 'done')) {
        const lack = [game.first, game.second].filter((id) => !isHere(tour, id));
        if (!lack.length) continue;
        const id = [game.first, game.second].find((x) => isHere(tour, x)) ?? game.first;
        for (const gone of lack) if (gone !== id) cup.missed.set(gone, { what: 'semis', by: [id] });
        C().pass(tour, game, id);
      }
      advance(tour);
      return;
    }
    if (m.what === 'semis') {
      const before = C().needed(tour, 'semis');
      if (!C().make(tour, { from: here })) { endDay(tour); return; }
      const inside = tour.cup.semis ? tour.cup.semis.flatMap((g) => [g.first, g.second]) : tour.cup.final.ids, by = inside.filter((id) => !before.includes(id));
      for (const id of m.ids) tour.cup.missed.set(id, { what: 'semis', by: (by.length ? by : inside).slice(0, 2) });
      showCup(tour, true);
      return;
    }
    const was = C().needed(tour, 'final');
    if (cup ? !C().makeFinal(tour, here) : !C().make(tour, { from: here })) { endDay(tour); return; }
    const two = [tour.cup.final.first, tour.cup.final.second], by = two.filter((id) => !was.includes(id));
    for (const id of m.ids) tour.cup.missed.set(id, { what: 'final', by: by.length ? by : two });
    tour.cup.minutes = flow.finalMinutes(tour);
    showCup(tour, !cup);
  };

  // ═════════════════════════ una ronda ═════════════════════════
  /** Cuántas rondas y si hay semifinales: con quienes juegan o descansan en la ronda 1 (§4.2). */
  function fixRounds(tour, ids) {
    const n = ids.length, full = R.roundsFor(n);
    tour.rounds = Math.min(full, Math.max(R.minRounds(n), tour.want ?? full));
    tour.semis = R.hasCup(n);
    tour.plan = n <= R.ALL_MAX && tour.rounds === full ? R.everyone(createRng(`ct${tour.id}`), [...ids].sort((a, b) => a - b)) : null;
  }
  flow.planOf = (tour) => { const first = [...new Set(tour.log.filter((l) => l.round === 1).flatMap((l) => [l.white, l.black, l.rest]).filter((id) => id !== undefined && id !== null))]; return first.length && first.length <= R.ALL_MAX && tour.rounds === R.roundsFor(first.length) ? R.everyone(createRng(`ct${tour.id}`), first.sort((a, b) => a - b)) : null; };
  const newTable = (tour, more) => ({ n: 0, dbn: 0, round: tour.round, white: null, black: null, cup: '', short: false, state: 'paused', res: null, reason: null, moves: '', bank: null, mins: tour.roundMins, code: null, gameId: null, startedAt: null, endedAt: null, movedAt: null, stopped: null, pending: false, forced: null, main: null, ...more });

  /** «¿Con quién te toca?»: antes de cada ronda, de las semifinales y de la final. `kind`: 'round' | 'semis' | 'final' | 'extra' (una ronda más, mientras se espera a alguien). */
  function startPairs(tour, kind) {
    tour.round += 1;
    const here = hereIds(tour), { cup } = tour;
    if (tour.round === 1) { fixRounds(tour, here); tour.firstCount = here.length; }
    const table = V().closedTable(tour), log = V().closedLog(tour), luck = V().luck(tour);
    const match = kind === 'semis' ? cup.semis.filter((g) => g.state !== 'done').map((g) => ({ white: g.white, black: g.black, cup: 'semi', game: g })) : kind === 'final' ? [{ white: cup.final.white, black: cup.final.black, cup: 'final', game: cup.final }] : [];
    const inCup = new Set(match.flatMap((m) => [m.white, m.black])), who = here.filter((id) => !inCup.has(id));
    const keep = kind === 'final' && cup.semis ? cup.semis.flatMap((g) => [g.first, g.second]) : [], plan = kind === 'round' ? tour.plan?.[tour.round - 1] ?? null : null;
    const order = R.orderOf(who, table, log, luck), avoid = kind === 'round' && tour.semis === false && tour.round === tour.rounds && !tour.plan && order.length > 3 ? order.filter((id) => table.get(id).half >= table.get(order[1]).half) : null;
    const next = who.length > 1 ? R.nextRound(hub.rng, { here: who, table, order, plan, avoid, keep }) : { games: [], rest: who[0] ?? null };
    const games = next.games.slice(0, MAX_TABLES - match.length).map((g) => ({ ...g, cup: '' }));
    for (const m of match) games.splice(Math.floor(hub.rng() * (games.length + 1)), 0, m);      // el número de tablero, a suertes: no dice quién va mejor
    tour.roundMins = kind === 'final' ? R.LAST : tour.minutes;
    tour.tables = games.map((g, i) => newTable(tour, { n: i + 1, dbn: i + 1, white: g.white, black: g.black, cup: g.cup, mins: g.cup === 'final' ? cup.minutes : g.cup ? tour.minutes : tour.roundMins }));
    for (const [i, g] of games.entries()) if (g.game) Object.assign(g.game, { n: i + 1 });
    Object.assign(tour, { resting: next.rest ?? null, kindNow: kind, moments: [], lateWaiting: null, inRound: new Set([...games.flatMap((g) => [g.white, g.black]), ...(next.rest !== null && next.rest !== undefined ? [next.rest] : [])]), lastTables: null });
    if (kind === 'semis') tour.stage = 'semis'; else if (kind === 'final') tour.stage = 'final';
    if (kind === 'extra') tour.extra += 1; else { tour.today.played.push(kind); tour.today.force = false; }
    refreshToday(tour);
    enter(tour, 'pairs', T().pairsMs[tour.kind]);
  }
  /** La ronda empieza: se abre cada mesa. Nadie se levanta. */
  function startTables(tour) {
    tour.roundAt = now();
    if (tour.cup) tour.cup.fresh = false;
    for (const x of [...tour.tables]) open(tour, x);
    tour.walked = null;
    enter(tour, tour.kindNow === 'semis' ? 'semis' : tour.kindNow === 'final' ? 'final' : 'round');
    for (const person of hub.peopleHere(tour)) seatLate(tour, person);
    checkOver(tour);
  }
  function open(tour, x, resume = null) {
    x.startedAt ??= now();
    const game = C().gameOf(tour, x);
    const out = [x.white, x.black].filter((id) => tour.walked?.has(id) && !isHere(tour, id));
    if (out.length) {
      // alguien salió a propósito antes de empezar: gana la otra persona (si se fueron las dos, tablas; en el cuadro, pasa quien llegó por delante)
      if (game) Object.assign(game, { state: 'playing', n: x.n });
      x.state = 'playing';
      x.forced = out.length === 2 ? (game ? (game.first === x.white ? 'w' : 'b') : 'draw') : out[0] === x.white ? 'b' : 'w';
      flow.tableEnded(tour, x, { won: x.forced });
      return;
    }
    if (!M().start(tour, x, resume)) { x.state = 'playing'; flow.tableEnded(tour, x, { won: 'draw', reason: 'broken' }); return; }
    if (game) Object.assign(game, { state: 'playing', n: x.n });
    if (tour.paused) M().pause(x);
    writeLine(tour, x);
  }
  const lineOf = (x) => ({ round: x.round, n: x.dbn, cup: x.short ? 'short' : x.cup, white: x.white, black: x.black, state: x.state === 'paused' ? 'playing' : x.state, won: x.state === 'done' ? x.res : null, reason: x.state === 'done' ? x.reason : null, moves: x.moves ?? '', bank: x.bank ?? null, gameId: x.gameId ?? null, extra: x.extra ?? null, startedAt: x.startedAt, endedAt: x.endedAt });
  /** A la base; y si la línea ya estaba en el registro (una guardada que se sigue), también ahí. */
  function writeLine(tour, x) {
    const line = lineOf(x), i = tour.log.findIndex((l) => l.round === line.round && l.n === line.n && l.rest === undefined);
    if (i >= 0) tour.log[i] = line;
    S().putGame(tour.id, line);
    return line;
  }

  /**
   * Llega con la ronda empezada (§6.3). En los 3 primeros minutos, si alguien descansa (o espera, porque llegó igual), se sientan; si no, juega la siguiente.
   * @returns {boolean} si se ha sentado
   */
  function seatLate(tour, person) {
    const { id } = person;
    if (!ROUND_PHASES.includes(tour.phase) || tour.paused || tour.inRound.has(id) || person.gone || now() - tour.roundAt > T().lateMs) return false;
    const partner = tour.resting !== null && isHere(tour, tour.resting) ? tour.resting : tour.lateWaiting !== null && tour.lateWaiting !== id && isHere(tour, tour.lateWaiting) ? tour.lateWaiting : null;
    if (partner === null || tour.tables.length >= MAX_TABLES) { tour.lateWaiting = id; return false; }
    if (partner === tour.resting) tour.resting = null; else tour.lateWaiting = null;
    const n = Math.max(0, ...tour.tables.map((t) => t.n)) + 1, x = newTable(tour, { n, dbn: n, ...R.colours(hub.rng, V().closedTable(tour), partner, id) });
    tour.tables.push(x); tour.inRound.add(id).add(partner);
    open(tour, x);
    hub.persist(tour);
    return true;
  }
  flow.isLate = (tour, id) => ROUND_PHASES.includes(tour.phase) && !tour.inRound?.has(id);

  // ═════════════════════════ las mesas avisan ═════════════════════════
  /** Ha acabado una mesa: siempre con 'w', 'b' o 'draw' (§4.8). */
  flow.tableEnded = (tour, x, info = {}) => {
    if (tour.dead || x.state === 'done' || x.state === 'saved') return;
    const won = x.forced ?? (RESULTS.includes(info.won) ? info.won : 'draw'), reason = x.forced ? (won === 'draw' ? 'hostDraw' : 'host') : info.reason ?? 'agreed';
    x.stopped?.timer?.cancel();
    if (tour.undo?.n === x.n) clearUndo(tour);
    Object.assign(x, { state: 'done', res: won, reason, moves: norm(info.moves ?? x.moves), bank: info.bank ?? x.bank, gameId: info.gameId ?? x.gameId, endedAt: now(), pending: false, stopped: null, forced: null, extra: null });
    M().forget(x);
    if (reason === 'mate') tour.mates += 1;
    writeLine(tour, x);
    const game = C().gameOf(tour, x);
    if (game) {
      const how = C().settle(tour, x);
      if (how === 'tie') game.timer = hub.later(T().tieMs, () => startShort(tour, x, game), tour);
      else if (x.cup === 'final') tour.finale = { from: null, moves: '', over: true };
      else hub.moments.passed(tour, game.won);
    } else hub.moments.ended(tour, x);
    M().dirty(tour, x.n);
    hub.persist(tour);
    hub.tellSoon(tour);
    checkOver(tour);
  };
  /** «¡Empate! Otra partida cortita»: 3 minutos por persona y los colores cambiados. No es otra ronda, ni da puntos. */
  function startShort(tour, x, game) {
    game.timer = null;
    if (tour.dead || game.state !== 'tie' || x.state !== 'done') return;
    x.main = { n: x.dbn, cup: x.cup, white: x.white, black: x.black, res: 'draw', reason: x.reason, moves: x.moves, bank: x.bank, gameId: x.gameId, startedAt: x.startedAt, endedAt: x.endedAt };
    Object.assign(x, { white: x.black, black: x.white, short: true, dbn: SHORT_N + (x.dbn % SHORT_N), state: 'paused', res: null, reason: null, moves: '', bank: null, mins: R.SHORT, gameId: null, startedAt: now(), endedAt: null, glance: null, free: undefined });
    Object.assign(game, { leg: 2, state: 'playing' });
    open(tour, x);
    hub.persist(tour);
    hub.tell(tour);
  }
  const mainLine = (x) => ({ round: x.round, n: x.main.n, cup: x.main.cup, white: x.main.white, black: x.main.black, state: 'done', won: 'draw', reason: x.main.reason, moves: x.main.moves, bank: x.main.bank, gameId: x.main.gameId, extra: null, startedAt: x.main.startedAt, endedAt: x.main.endedAt });

  /** ¿Ha acabado la ronda? Cuando no queda ninguna mesa en juego, ni una cortita por empezar. */
  function checkOver(tour) {
    if (tour.dead || !PLAYING.includes(tour.phase)) return;
    if (tour.tables.some((x) => x.state === 'playing' || x.state === 'paused')) return;
    const { cup } = tour;
    if (cup && [...(cup.semis ?? []), cup.final].some((g) => g.state === 'tie')) return;
    if (tour.phase === 'resume') afterResume(tour); else closeRound(tour);
  }
  function closeRound(tour) {
    const lines = [];
    for (const x of tour.tables) { if (x.main) lines.push(mainLine(x)); lines.push(lineOf(x)); M().forget(x); }
    if (tour.resting !== null) { const rest = { round: tour.round, rest: tour.resting }; S().putGame(tour.id, rest); lines.push(rest); }
    tour.log.push(...lines);
    const kind = tour.kindNow, ending = tour.ending;
    if (tour.round === 1) { const ids = [...new Set(lines.flatMap((l) => [l.white, l.black, l.rest]).filter((id) => id !== undefined && id !== null))]; if (ids.length !== tour.firstCount) { fixRounds(tour, ids); tour.plan = null; } }
    Object.assign(tour, { closed: tour.round, resting: null, lateWaiting: null, kindNow: null, ending: null, lastTables: tour.tables.filter((x) => x.state === 'done'), tables: tour.tables.filter((x) => x.state === 'saved') });
    clearUndo(tour);
    if (ending === 'close') { closeDay(tour, 'dayend'); return; }
    if (ending) { endDay(tour); return; }
    if (kind === 'final' && tour.cup.final.state === 'done') { ceremony(tour); return; }
    const table = V().closedTable(tour), ahead = new Set(tour.closed >= 2 ? R.orderOf(V().activeIds(tour), table, V().closedLog(tour), V().luck(tour)).slice(0, 6) : []);
    const pass = tour.moments.filter((m) => m.kind === 'pass');
    hub.moments.best(tour, lines.filter((l) => l.state === 'done' && !l.cup && l.rest === undefined), ahead);
    if (kind === 'semis') tour.moments = [...pass, ...tour.moments].slice(0, 5);
    refreshToday(tour);
    enter(tour, 'between', (kind === 'round' && tour.closed >= tour.rounds) || kind === 'semis' ? T().betweenCupMs : T().betweenMs);
  }

  // ═════════════════════════ guardar y seguir ═════════════════════════
  /** Guarda una mesa para otro día, con sus jugadas y sus relojes: 3 minutos como mucho en cada uno, salvo en el cuadro y con amigos (§4.8). */
  function save(tour, x) {
    const data = M().take(x) ?? {}, bank = data.bank ?? x.bank ?? [x.mins * 60_000, x.mins * 60_000], whole = Boolean(x.cup) || friends(tour);
    x.stopped?.timer?.cancel();
    if (tour.undo?.n === x.n) clearUndo(tour);
    Object.assign(x, { state: 'saved', moves: norm(data.moves ?? x.moves), bank: whole ? bank : bank.map((ms) => Math.min(ms, T().savedBankMs)), gameId: data.gameId ?? x.gameId, extra: { asked: data.asked ?? null }, stopped: null, pending: false, forced: null });
    const game = C().gameOf(tour, x);
    if (game) game.state = 'saved';
    writeLine(tour, x);
    M().dirty(tour, x.n);
  }
  /** Acaba una mesa por decisión del torneo. Si la mesa ya no está, se da por acabada aquí. */
  function force(tour, x, won) {
    x.forced = won;
    if (!M().end(x, won)) flow.tableEnded(tour, x, { won });
  }
  /** La mesa de una línea guardada, para seguirla. */
  function savedTable(tour, line) {
    const short = line.cup === 'short', main = short ? tour.log.find((l) => l.round === line.round && l.n === line.n - SHORT_N) : null, cup = short ? main?.cup ?? '' : line.cup;
    return newTable(tour, { n: line.n % SHORT_N, dbn: line.n, round: line.round, white: line.white, black: line.black, cup, short, moves: line.moves, bank: line.bank, mins: short ? R.SHORT : cup === 'final' ? tour.cup?.minutes ?? tour.minutes : tour.minutes, gameId: line.gameId, startedAt: line.startedAt,
      main: main ? { n: main.n, cup: main.cup, white: main.white, black: main.black, res: 'draw', reason: main.reason, moves: main.moves, bank: main.bank, gameId: main.gameId, startedAt: main.startedAt, endedAt: main.endedAt } : null, extra: line.extra });
  }
  /** «Primero, las partidas a medias» (§4.8). Si falta alguna de las dos personas, tablas; si es del cuadro, se pregunta. */
  function startResume(tour) {
    const lack = [], need = [], going = tour.phase === 'resume' ? tour.tables.filter((x) => x.state === 'playing') : [];      // si llega quien faltaba con otras ya en juego, esas siguen
    for (const x of tour.tables) if (!going.includes(x)) M().forget(x);
    tour.tables = [...going];
    for (const line of tour.log.filter((l) => l.state === 'saved')) {
      const x = savedTable(tour, line), both = isHere(tour, line.white) && isHere(tour, line.black);
      if (tour.tables.some((t) => t.n === x.n)) x.n = Math.max(...tour.tables.map((t) => t.n)) + 1;
      if (!both && !x.cup) { Object.assign(line, { state: 'done', won: 'draw', reason: 'hostDraw', endedAt: now(), extra: null }); S().putGame(tour.id, line); continue; }
      if (!both) { need.push(line.white, line.black); lack.push(...[line.white, line.black].filter((id) => !isHere(tour, id))); continue; }
      tour.tables.push(x);
    }
    for (const x of tour.tables.filter((t) => !going.includes(t))) open(tour, x, x.moves || x.bank ? { moves: x.moves, bank: x.bank ?? [x.mins * 60_000, x.mins * 60_000], acts: [0, 0], playedMs: 0, gameId: x.gameId, asked: x.extra?.asked ?? null } : null);
    tour.inRound = new Set(tour.tables.flatMap((x) => [x.white, x.black]));
    if (lack.length && tour.wait !== 'resume') {
      tour.phase = 'resume';
      Object.assign(tour, { phaseEndsAt: null });
      ask(tour, 'resume', lack, need);
      return;
    }
    if (!tour.tables.length) { if (tour.wait && hereIds(tour).length >= 2) startPairs(tour, 'extra'); else advance(tour); return; }
    enter(tour, 'resume', tour.tables.some((x) => x.cup) ? null : T().resumeMs);
    checkOver(tour);
  }
  function afterResume(tour) {
    for (const x of tour.tables) M().forget(x);
    const ending = tour.ending;
    Object.assign(tour, { tables: tour.tables.filter((x) => x.state === 'saved'), ending: null });
    clearUndo(tour);
    if (ending === 'close') closeDay(tour, 'dayend'); else if (ending) endDay(tour);
    else if (tour.wait === 'resume') { if (hereIds(tour).length >= 2) startPairs(tour, 'extra'); else endDay(tour); } else { tour.tables = []; advance(tour); }
  }

  /** «Acabar por hoy»: todas las mesas, de una vez. Las del cuadro se guardan siempre; las demás, se guardan o quedan en tablas. */
  flow.later = (tour, how = 'save', ending = 'day') => {
    if (tour.phase === 'lobby' || tour.phase === 'ceremony') { if (tour.phase === 'lobby') closeDay(tour, 'dayend'); return; }
    if (tour.phase === 'dayend') { closeDay(tour, 'dayend'); return; }
    clearMissing(tour);
    if (tour.phase === 'pairs') {
      // aún no ha empezado: esa ronda no cuenta
      const kind = tour.kindNow;
      for (const g of tour.cup ? [...(tour.cup.semis ?? []), tour.cup.final] : []) if (g.state !== 'done' && g.state !== 'saved') g.n = null;
      if (kind === 'extra') tour.extra -= 1; else tour.today.played.pop();
      Object.assign(tour, { round: tour.round - 1, tables: [], resting: null, kindNow: null });
    }
    if (!PLAYING.includes(tour.phase)) { if (ending === 'close') closeDay(tour, 'dayend'); else endDay(tour); return; }
    tour.ending = ending;
    if (tour.undo) { const x = tour.tables.find((t) => t.n === tour.undo.n); clearUndo(tour); if (x) x.pending = false; }
    for (const x of tour.tables.filter((t) => t.state === 'playing' || t.state === 'paused')) { if (x.cup || friends(tour) || how !== 'draw') save(tour, x); else force(tour, x, 'draw'); }
    // una cortita anunciada y sin empezar: se guarda vacía, y empieza el próximo día
    const { cup } = tour;
    for (const game of cup ? [...(cup.semis ?? []), cup.final] : []) {
      if (game.state !== 'tie') continue;
      game.timer?.cancel();
      const x = tour.tables.find((t) => C().gameOf(tour, t) === game);
      if (!x) continue;
      x.main = { n: x.dbn, cup: x.cup, white: x.white, black: x.black, res: 'draw', reason: x.reason, moves: x.moves, bank: x.bank, gameId: x.gameId, startedAt: x.startedAt, endedAt: x.endedAt };
      Object.assign(x, { white: x.black, black: x.white, short: true, dbn: SHORT_N + (x.dbn % SHORT_N), state: 'saved', res: null, reason: null, moves: '', bank: null, mins: R.SHORT, gameId: null, endedAt: null });
      Object.assign(game, { leg: 2, state: 'saved' });
      S().putGame(tour.id, lineOf(x));
    }
    hub.persist(tour);
    checkOver(tour);
    if (!tour.dead) hub.tellSoon(tour);
  };
  /** El día se acaba: «Ronda 3 y semifinales: el martes». A los 60 s se cierra y se guarda, sin esperar a nadie. */
  function endDay(tour) {
    tour.today.over = true;
    refreshToday(tour);
    enter(tour, 'dayend', T().dayendMs);
  }
  function closeDay(tour, reason) {
    hub.shelve(tour);
    hub.closeTour(tour, reason);
  }
  flow.closeDay = closeDay;

  // ═════════════════════════ la Copa ═════════════════════════
  function ceremony(tour) {
    C().finish(tour);
    Object.assign(tour, { state: 'done', tables: [], resting: null, stage: 'final', moments: [], finishedAt: now() });
    hub.persist(tour);
    tour.prizes = hub.pay(tour);      // el puesto, lo cobrado y los premios los apunta prizes.pay, en una transacción por persona (parte C)
    // la Copa también es de toda la clase a la vez: mientras la pizarra repite las últimas jugadas, a los portátiles no va quién ha ganado (como con el cuadro, §6)
    tour.revealTimer?.cancel();
    tour.reveal = screenOn(tour);
    if (tour.reveal) tour.revealTimer = hub.later(T().replayMs, () => { tour.reveal = false; hub.tell(tour); }, tour);
    enter(tour, 'ceremony', T().ceremonyMs);
  }
  /** Pasada la ceremonia, quien juega queda libre; la pizarra y los mandos se quedan con la Copa hasta que se vayan. */
  function finishTour(tour) {
    tour.over = now();
    hub.shelve(tour);
    hub.release(tour, 'finished');
    if (!hub.connsOf(tour).length) hub.closeTour(tour, 'finished');
  }
  /** «Terminar sin final»: sin Copa. Las mesas en juego quedan en tablas; quien jugó cobra lo suyo. */
  flow.stop = (tour, reason = 'stopped') => {
    clearMissing(tour); clearUndo(tour);
    const lines = [];
    for (const x of tour.tables) {
      if (x.state === 'playing' || x.state === 'paused') { const data = M().peek(x); Object.assign(x, { state: 'done', res: 'draw', reason: 'hostDraw', moves: norm(data?.moves ?? x.moves), endedAt: now() }); M().end(x, 'draw'); S().putGame(tour.id, lineOf(x)); }
      if (tour.round > tour.closed) { if (x.main) lines.push(mainLine(x)); lines.push(lineOf(x)); }
    }
    if (tour.round > tour.closed && tour.resting !== null) { const rest = { round: tour.round, rest: tour.resting }; S().putGame(tour.id, rest); lines.push(rest); }
    for (const line of tour.log.filter((l) => l.state === 'saved')) { Object.assign(line, { state: 'done', won: 'draw', reason: 'hostDraw', endedAt: now(), extra: null }); S().putGame(tour.id, line); }
    tour.log.push(...lines.filter((l) => !tour.log.some((o) => o.round === l.round && o.n === l.n && o.rest === l.rest)));
    Object.assign(tour, { closed: tour.round, state: 'stopped', finishedAt: now(), tables: [], resting: null });
    hub.shelve(tour);
    hub.pay(tour);
    hub.closeTour(tour, reason);
  };

  // ═════════════════════════ quien lo lleva ═════════════════════════
  flow.pause = (tour, by = 'host') => {
    if (tour.paused) return;
    tour.paused = { by, at: now() };
    if (tour.timer) { tour.leftMs = Math.max(0, tour.phaseEndsAt - now()); tour.timer.cancel(); tour.timer = null; }
    for (const x of tour.tables) if (x.state === 'playing' && !x.stopped && !x.pending) M().pause(x);
    hub.persist(tour);
    hub.tell(tour);
  };
  flow.unpause = (tour) => {
    if (!tour.paused) return;
    const lost = now() - tour.paused.at;
    tour.paused = null;
    if (tour.roundAt) tour.roundAt += lost;
    for (const p of tour.people.values()) if (!p.here && p.awayAt !== null) p.awayAt += lost;      // quien aún no ha vuelto tiene sus 3 minutos desde que el torneo sigue, no desde el corte
    for (const x of tour.tables) if (x.state === 'playing') { if (x.movedAt) x.movedAt += lost; if (!x.stopped && !x.pending) M().resume(x); }
    if (tour.leftMs !== null && tour.leftMs !== undefined) { const ms = tour.leftMs; tour.leftMs = null; tour.phaseEndsAt = now() + ms; tour.timer = hub.later(ms, () => fire(tour), tour); }
    hub.persist(tour);
    hub.tell(tour);
    checkOver(tour);
  };
  /** `ct_do`: pausar, seguir, lo que viene, semifinales ahora, acabar por hoy y terminar sin final. */
  flow.command = (tour, what, { tables = 'save' } = {}) => {
    if (what === 'pause') { if (friends(tour) && PLAYING.includes(tour.phase)) throw wrong('Con amigos solo se puede parar entre rondas.'); if (tour.phase === 'lobby' || tour.phase === 'ceremony') throw wrong('Ahora no hay nada que parar.'); flow.pause(tour, 'host'); return; }
    if (what === 'resume') { if (friends(tour) && tour.paused?.by === 'net') throw wrong('Se ha ido internet: seguimos cuando vuelva la gente.'); flow.unpause(tour); return; }
    if (what === 'later') { flow.later(tour, friends(tour) ? 'save' : tables); return; }
    if (what === 'stop') { if (tour.phase === 'ceremony' || tour.over || tour.state === 'done') throw wrong('El torneo ya ha terminado, con su Copa.'); flow.stop(tour); return; }
    if (what === 'cup') {
      // «Semifinales ahora» (con 7 o menos, «Ir a la final ahora»): solo si caben todas las personas que lo han ganado todo
      if (tour.cup || !['between', 'dayend'].includes(tour.phase) || tour.rounds === null || tour.closed >= tour.rounds) throw wrong('Ahora no se puede adelantar.');
      const table = V().closedTable(tour), people = tour.semis ? Math.max(R.CUP_MIN, tour.inRound?.size ?? R.CUP_MIN) : R.ALL_MAX + 1;
      if (!R.canCut(people, table, tour.closed)) {
        const perfect = [...table.values()].filter((p) => p.perfect).length, sites = R.places(people);
        throw errors.validation(perfect > sites ? `Falta una ronda: ${perfect} personas lo han ganado todo.` : 'Falta una ronda.', { field: 'do' });
      }
      tour.rounds = tour.closed; tour.today.force = true; tour.today.over = false;
      tour.timer?.cancel(); tour.timer = null;
      advance(tour);
      return;
    }
    // 'next'
    if (tour.missing) throw wrong('Antes hay que elegir qué se hace con quien falta.');
    if (tour.phase === 'dayend') { Object.assign(tour.today, { over: false, force: true, allow: tour.today.allow + 1 }); tour.timer?.cancel(); tour.timer = null; tour.tables = tour.tables.filter((x) => x.state === 'saved'); advance(tour); return; }      // «Una ronda más»
    if (PLAYING.includes(tour.phase)) {
      if (tables !== 'draw') throw wrong('Aún se está jugando.');
      for (const x of tour.tables.filter((t) => t.state === 'playing' && !t.cup)) { if (tour.undo?.n === x.n) clearUndo(tour); x.pending = false; force(tour, x, 'draw'); }      // «Que sean tablas y seguimos»: las del cuadro, no
      return;
    }
    if (!['pairs', 'between', 'cup'].includes(tour.phase)) throw wrong('Ahora no hay nada que adelantar.');
    if (tour.paused) flow.unpause(tour);
    tour.timer?.cancel();
    if (tour.reveal) { tour.revealTimer?.cancel(); tour.reveal = false; }
    fire(tour);
  };

  function clearUndo(tour) { tour.undo?.timer?.cancel(); tour.undo = null; }
  /** `ct_table`: una partida. @param {number} n tablero @param {string} what */
  flow.table = (tour, n, what, result = null) => {
    const x = tour.tables.find((t) => t.n === n) ?? (what === 'result' ? tour.lastTables?.find((t) => t.n === n) : null) ?? null;
    if (!x) throw errors.notFound('Ese tablero no está.');
    const playing = x.state === 'playing';
    if (what === 'result') {
      if (!RESULTS.includes(result)) throw errors.validation('Elige quién gana, o tablas.', { field: 'result' });
      if (x.cup && result === 'draw' && (x.short || x.state === 'done')) throw errors.validation('En el cuadro tiene que pasar alguien: elige a una de las dos personas.', { field: 'result' });
      if (x.state === 'done') { changeResult(tour, x, result); return; }
      if (!playing) throw wrong('Esa partida no se está jugando.');
      if (tour.undo) applyResult(tour);
      if (x.state !== 'playing') return;
      if (!tour.paused && !x.stopped) M().pause(x);
      x.pending = true;
      tour.undo = { n, result, until: now() + T().undoMs, timer: hub.later(T().undoMs, () => applyResult(tour), tour) };
    } else if (what === 'undo') {
      if (tour.undo?.n !== n) throw wrong('Ya no se puede deshacer.');
      clearUndo(tour);
      x.pending = false;
      if (!tour.paused && !x.stopped) M().resume(x);
    } else if (!playing || x.pending) throw wrong('Esa partida no se está jugando.');
    else if (what === 'pause') {
      if (x.stopped) return;
      if (!tour.paused) M().pause(x);
      x.stopped = { timer: hub.later(T().tablePauseMs, () => { x.stopped = null; if (x.state === 'playing' && !tour.paused && !x.pending) M().resume(x); hub.tellSoon(tour); }, tour) };      // vuelve solo a los 3 minutos
    } else if (what === 'resume') {
      if (!x.stopped) return;
      x.stopped.timer.cancel(); x.stopped = null;
      if (!tour.paused) M().resume(x);
    } else if (what === 'time') M().time(x, T().moreMs);
    else if (what === 'save') { save(tour, x); checkOver(tour); }
    M().dirty(tour, n);
    hub.persist(tour);
    if (!tour.dead) hub.tellSoon(tour);
  };
  function applyResult(tour) {
    const { undo } = tour;
    if (!undo) return;
    clearUndo(tour);
    const x = tour.tables.find((t) => t.n === undo.n);
    if (!x || x.state !== 'playing') return;
    x.pending = false;
    force(tour, x, undo.result);
  }
  /** Cambiar un resultado, hasta que empieza la ronda siguiente: los puntos se rehacen solos (se cuentan), y el cuadro, si aún no se ha jugado. Las monedas no se tocan. */
  function changeResult(tour, x, result) {
    if (x.round !== tour.round || (x.round === tour.closed && !['between', 'dayend', 'cup'].includes(tour.phase))) throw wrong('Ese resultado ya no se puede cambiar.');
    const { cup } = tour, game = C().gameOf(tour, x), started = (g) => g.state !== 'wait';
    if (x.cup === 'final' || (game && cup.final.first && started(cup.final))) throw wrong('Ese resultado ya no se puede cambiar.');
    Object.assign(x, { res: result, reason: result === 'draw' ? 'hostDraw' : 'host' });
    const line = lineOf(x), i = tour.log.findIndex((l) => l.round === line.round && l.n === line.n && l.rest === undefined);
    if (i >= 0) tour.log[i] = line;
    S().putGame(tour.id, line);
    if (game) {
      const had = Boolean(cup.final.first);
      C().settle(tour, x);
      if (had) { Object.assign(cup.final, { first: null, second: null }); C().fill(tour); C().makeFinal(tour); }
    } else if (cup && x.round <= tour.rounds && [...(cup.semis ?? []), cup.final].every((g) => g.state === 'wait')) { const { missed } = cup; C().make(tour); tour.cup.missed = missed; }      // era de las rondas y el cuadro aún no se ha jugado: se rehace
    if (x.gameId) hub.guard(tour, 'se corrige un resultado en Partidas', () => ctx.services.chess?.correct?.({ gameId: x.gameId, white: x.white, black: x.black, won: result }));
    hub.persist(tour);
    hub.tell(tour);
  }

  /** Las mesas que se marcan solas en los mandos: «3 min sin mover» o «Se le ha ido internet». Es un aviso, no una tarea. */
  flow.flagsOf = (tour) => {
    if (!PLAYING.includes(tour.phase) || tour.paused) return [];
    const out = [];
    for (const x of tour.tables) {
      if (x.state !== 'playing' || x.pending || x.stopped) continue;
      if (!isHere(tour, x.white) || !isHere(tour, x.black)) out.push({ n: x.n, why: 'net' });
      else if (x.movedAt && now() - x.movedAt > T().idleMs) out.push({ n: x.n, why: 'idle' });
    }
    return out;
  };

  // ═════════════════════════ la gente va y viene ═════════════════════════
  /** Alguien entra o vuelve. */
  flow.returned = (tour, person) => {
    tour.emptyAt = null;
    if (person.here) tour.walked?.delete(person.id);
    tour.dayPeople?.add(person.id);
    if (tour.paused?.by === 'net' && hereIds(tour).length * 2 > tour.dayPeople.size) flow.unpause(tour);
    else if (tour.paused?.by === 'restart' && hereIds(tour).length >= T().restart.share * (tour.restartWanted ?? 1)) flow.unpause(tour);
    if (tour.missing) {
      // llega quien faltaba mientras se decide: todo sigue como estaba (§6.3)
      const { what } = tour.missing;
      if (what === 'resume') {
        const cupLines = tour.log.filter((l) => l.state === 'saved' && l.cup && !(isHere(tour, l.white) && isHere(tour, l.black))), lack = cupLines.flatMap((l) => [l.white, l.black]).filter((id) => !isHere(tour, id));
        if (!lack.length) { clearMissing(tour); startResume(tour); } else if (lack.length !== tour.missing.ids.length) ask(tour, 'resume', lack, cupLines.flatMap((l) => [l.white, l.black]));
      } else if (ready(tour, what)) advance(tour);
      return;
    }
    if (seatLate(tour, person)) hub.tellSoon(tour);
  };
  /** A alguien se le va la conexión. Si en 10 s se cae la mitad o más, el torneo se para solo (§6). */
  flow.dropped = (tour, person = null) => {
    if (tour.phase === 'lobby' || tour.phase === 'ceremony' || tour.paused || tour.over) return;
    const at = now(), here = hereIds(tour).length;
    // se cuentan PERSONAS distintas que siguen fuera, no caídas: un wifi que va y viene en un solo portátil no para a toda la clase
    tour.drops = new Map([...(tour.drops instanceof Map ? tour.drops : [])].filter(([id, t]) => at - t <= T().netWindowMs && !isHere(tour, id)));
    if (person) tour.drops.set(person.id, at);
    if (tour.drops.size >= 2 && tour.drops.size >= T().netShare * (here + tour.drops.size)) { tour.drops = new Map(); flow.pause(tour, 'net'); }
  };
  /** Se va del torneo: su próxima ronda ya no la cuenta. Si estaba jugando, gana la otra persona (§4.8). */
  flow.left = (tour, person) => {
    const x = tour.tables.find((t) => (t.state === 'playing' || t.state === 'paused') && (t.white === person.id || t.black === person.id));
    if (x && PLAYING.includes(tour.phase)) force(tour, x, x.white === person.id ? 'b' : 'w');
    // se va en «¿Con quién te toca?», o en el aviso de la cortita: la mesa aún no existe. Se apunta, y al abrirla gana la otra persona sin esperar a ningún reloj
    else if (tour.phase === 'pairs' || tour.tables.some((t) => t.state === 'done' && (t.white === person.id || t.black === person.id) && C().gameOf(tour, t)?.state === 'tie')) (tour.walked ??= new Set()).add(person.id);
    if (tour.lateWaiting === person.id) tour.lateWaiting = null;
  };

  /** Cada segundo: lo que nadie avisa. */
  flow.tick = (tour) => {
    if (tour.dead) return;
    const at = now(), conns = hub.connsOf(tour).length;
    if (tour.over) { if (!conns || at - tour.over > T().emptyMs) hub.closeTour(tour, 'finished'); return; }
    // nadie en 10 minutos (o media clase caída ese rato): se guarda todo y se cierra; sigue otro día
    if (conns) tour.emptyAt = null; else tour.emptyAt ??= at;
    if ((tour.emptyAt !== null && at - tour.emptyAt > T().emptyMs) || (tour.paused?.by === 'net' && at - tour.paused.at > T().emptyMs)) { if (tour.phase === 'ceremony') finishTour(tour); else flow.later(tour, 'save', 'close'); return; }
    if (tour.paused?.by === 'restart' && at - tour.paused.at > T().restart.maxMs) flow.unpause(tour);
    if (tour.paused || !PLAYING.includes(tour.phase)) return;
    // se van las dos personas de una mesa: por jornadas se guarda sola; en «Hoy», tablas a los 3 minutos. Solo con más de la mitad conectada (§4.8)
    if (hereIds(tour).length * 2 > (tour.dayPeople?.size ?? 0)) {
      for (const x of tour.tables.filter((t) => t.state === 'playing' && !t.pending)) {
        const [a, b] = [tour.people.get(x.white), tour.people.get(x.black)], gone = (p) => !p || (!p.here && p.awayAt !== null && at - p.awayAt > T().bothGoneMs);
        if (!gone(a) || !gone(b)) continue;
        if (tour.mode === 'days' || x.cup) { save(tour, x); hub.tellSoon(tour); } else force(tour, x, 'draw');
      }
      checkOver(tour);
      if (tour.dead) return;
    }
    // las jugadas de las mesas en juego, a la base, cada 10 s: si el servidor se cae sin avisar se pierde eso como mucho
    if (at - (tour.wroteAt ?? 0) >= T().writeMs) {
      tour.wroteAt = at;
      for (const x of tour.tables.filter((t) => t.state === 'playing')) { const data = M().peek(x); if (data && (data.moves !== x.peeked)) { x.peeked = data.moves; S().putGame(tour.id, { ...lineOf(x), moves: data.moves, bank: data.bank, gameId: data.gameId ?? x.gameId, extra: { acts: data.acts, playedMs: data.playedMs, asked: data.asked } }); } }
    }
    // el minuto aparte de la primera jugada se acaba y su reloj empieza a correr: los tableros pequeños se enteran (si no, se quedaban en 7:00)
    for (const x of tour.tables.filter((t) => t.state === 'playing' && t.free !== false)) { const free = Boolean(M().glanceOf(x).f); if (x.free === true && !free) M().dirty(tour, x.n); x.free = free; }
    const sig = JSON.stringify(flow.flagsOf(tour));
    if (sig !== tour.flagSig) { tour.flagSig = sig; hub.tellSoon(tour); }
  };

  // ═════════════════════════ apagar y volver (§10) ═════════════════════════
  /** Lo que hace falta para seguir donde estaba: va en la columna `live`. */
  flow.snapshot = (tour) => ({
    at: now(), code: tour.code, phase: tour.phase, stage: tour.stage, leftMs: tour.phaseEndsAt === null ? tour.leftMs ?? null : Math.max(0, tour.phaseEndsAt - now()), paused: tour.paused ? { by: tour.paused.by } : null,
    closed: tour.closed, semis: tour.semis, want: tour.want, extra: tour.extra, kindNow: tour.kindNow ?? null, resting: tour.resting, roundMins: tour.roundMins ?? null, roundAgo: tour.roundAt ? now() - tour.roundAt : null,
    mates: tour.mates, moments: tour.moments, shown: [...tour.shown], finale: tour.finale, champion: tour.champion, medals: tour.medals, today: tour.today, wait: tour.wait ?? null, inRound: [...(tour.inRound ?? [])], lateWaiting: tour.lateWaiting ?? null,
    here: hereIds(tour), hostIn: Boolean(tour.host) && hub.seats.get(tour.host.key)?.member === tour.host, dayPeople: [...(tour.dayPeople ?? [])], missing: tour.missing ? { what: tour.missing.what } : null,
    tables: tour.tables.map((x) => ({ n: x.n, dbn: x.dbn, round: x.round, white: x.white, black: x.black, cup: x.cup, short: x.short, state: x.state === 'paused' ? 'paused' : x.state, res: x.res, reason: x.reason, mins: x.mins, main: x.main, gameId: x.gameId, startedAt: x.startedAt, endedAt: x.endedAt, ...(x.state !== 'playing' && { moves: x.moves, bank: x.bank }) })),
  });
  /** Al apagar: cada mesa en juego se cierra sin resultado y se escribe con sus jugadas, sus relojes y lo jugado hoy. */
  flow.freeze = (tour) => {
    for (const x of tour.tables.filter((t) => t.state === 'playing')) {
      const data = M().take(x);
      if (data) S().putGame(tour.id, { ...lineOf(x), moves: data.moves, bank: data.bank, gameId: data.gameId ?? x.gameId, extra: { acts: data.acts, playedMs: data.playedMs, asked: data.asked } });
    }
    hub.persist(tour);
  };
  /** Al volver: cada mesa se rehace con `resume`, y en pausa hasta que vuelvan 8 de cada 10 o pasen 90 s. `lines`: las de la base. */
  flow.thaw = (tour, live, lines) => {
    Object.assign(tour, {
      phase: live.phase, stage: live.stage, closed: live.closed, semis: live.semis, want: live.want ?? null, extra: live.extra ?? 0, kindNow: live.kindNow, resting: live.resting, roundMins: live.roundMins ?? tour.minutes, roundAt: live.roundAgo === null ? null : now() - live.roundAgo,
      mates: live.mates ?? 0, moments: live.moments ?? [], shown: new Set(live.shown ?? []), finale: live.finale ?? null, champion: live.champion ?? null, medals: live.medals ?? null, today: live.today, wait: live.wait, inRound: new Set(live.inRound ?? []), lateWaiting: live.lateWaiting,
      dayPeople: new Set(live.dayPeople ?? []), restartWanted: Math.max((live.here ?? []).length, Math.ceil((live.dayPeople ?? []).length / 2)), reveal: false, phaseEndsAt: null, leftMs: null,
    });
    tour.log = lines.filter((l) => l.round <= tour.closed);
    tour.plan = flow.planOf(tour);
    tour.tables = (live.tables ?? []).map((x) => newTable(tour, { ...x, state: x.state, moves: x.moves ?? '', bank: x.bank ?? null }));
    if (tour.phase === 'lobby') { enter(tour, 'lobby'); return; }
    if (tour.phase === 'ceremony') { tour.prizes = hub.pay(tour); }
    tour.paused = { by: live.paused?.by === 'host' ? 'host' : 'restart', at: now() };      // si lo había parado quien lo lleva, sigue parado hasta que lo suelte
    for (const x of tour.tables) {
      if (x.state === 'paused') continue;      // en `pairs`: aún no había empezado
      if (x.state !== 'playing') continue;
      const line = lines.find((l) => l.round === x.round && l.n === x.dbn && l.rest === undefined), moves = line?.moves ?? '', turn = movesOf(moves).length % 2;
      const bank = [...(line?.bank ?? [x.mins * 60_000, x.mins * 60_000])];
      bank[turn] = Math.max(bank[turn], T().restart.turnMs);      // a quien le tocaba, 10 s al menos
      Object.assign(x, { state: 'paused', moves, bank, extra: line?.extra ?? null, peeked: moves });      // lo que se vuelva a escribir al abrirla lleva lo que ya había
      open(tour, x, { moves, bank, acts: line?.extra?.acts ?? [0, 0], playedMs: line?.extra?.playedMs ?? 0, gameId: line?.gameId ?? x.gameId, asked: line?.extra?.asked ?? null });
    }
    const { cup } = tour;
    for (const game of cup ? [...(cup.semis ?? []), cup.final] : []) if (game.state === 'tie') { const x = tour.tables.find((t) => C().gameOf(tour, t) === game); if (x) game.timer = hub.later(T().tieMs, () => startShort(tour, x, game), tour); else game.state = 'done'; }
    const ms = live.leftMs ?? (['pairs', 'between', 'cup', 'dayend', 'ceremony'].includes(tour.phase) && !live.missing ? 1000 : null);
    tour.leftMs = live.missing ? null : ms;
    hub.persist(tour);
    if (live.missing && tour.phase !== 'resume') { tour.paused = null; advance(tour); return; }
    if (live.missing) {
      // se estaba decidiendo qué hacer con una partida guardada del cuadro: la pregunta se rehace (sin ella el torneo se quedaba parado)
      const cupLines = tour.log.filter((l) => l.state === 'saved' && l.cup), need = cupLines.flatMap((l) => [l.white, l.black]), lack = need.filter((id) => !isHere(tour, id));
      if (lack.length) { if (!tour.tables.some((x) => x.state === 'playing' || x.state === 'paused')) tour.paused = null; ask(tour, 'resume', lack, need); return; }
    }
    checkOver(tour);
  };
  return flow;
}
