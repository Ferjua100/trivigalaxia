// Modo torneo · LAS FASES (docs/TORNEO.md §6): un solo reloj por torneo, los mandos del profe, la hora de acabar, la Sesión y la ceremonia. Las
// cuentas (parejas, copas, sorteos, menciones) son de shared/torneo/reglas.js: aquí solo se llaman.
//
//   lobby → intro → ⟨ draw? → vs → pick? → duels → recap ⟩ × clasificación → cups → ⟨ vs → duels → recap ⟩ × copa → fans? → vs → final → ⟨ teams → galaxy ⟩? → ceremony → finished
//
// Las fases con reloj llevan `dueAt`: al llegar, due() pasa a la siguiente. Sin él: la espera, la presentación en clase (la pasa el profe), los duelos
// (los acaba el último) y `waiting`, cuando no hay con quién jugar. La pausa quita el reloj y guarda lo que le quedaba. El vigilante, tick(), mira cada
// 5 s que ninguna fase se quede sin nada que la acabe.
import { DRAWN_SHAPES, FIGURES } from '../../../shared/torneo/figuras.js';
import { CROWD, CUPS, MIXED, PACES, S2C, SKY, TOURNAMENT_ERRORS, TOURNAMENT_MODE, galaxyMinutes, minutesOf } from '../../../shared/torneo/online.js';
import * as rules from '../../../shared/torneo/reglas.js';
import { gradeToDifficulty } from '../../../shared/constants.js';
import { distributionOf } from '../../lib/answerStats.js';
import { mergeRewards } from '../../services/rewards.js';
import { describePacks, rtError } from '../lib/config.js';

const MIN = 60_000;
/** Lo que se para entre las dos partes de una Sesión: lo cuenta la pantalla en «unos N minutos» (§7). */
const BETWEEN_LEGS_MIN = 3;
/** Con cuánta gente se calculan los minutos mientras no hay cuatro personas. */
const GUESSED = Object.freeze({ class: 25, friends: 6 });
/** Menciones por página: normal, en la ceremonia corta y con «Deprisa». */
const PAGE = Object.freeze({ trio: 3, seis: 6, pagina: 12 });
const TIMED = new Set(['draw', 'vs', 'pick', 'recap', 'cups', 'fans', 'teams']);
/** Las fases con salas abiertas. */
const IN_ROOMS = Object.freeze(['duels', 'final', 'galaxy']);
/** La Copa Galaxia: los equipos hechos y las preguntas (§24). Toda la clase va en una sala, `cg`, como en la Gran Final, `gf`. */
const IN_TEAMS = Object.freeze(['teams', 'galaxy']);
const CUP_ROUNDS = Object.freeze({ 1: 'final', 2: 'semis', 3: 'cuartos' });
/** Sin curso, Media (§5.4). */
const NO_GRADE = 2;
const NO_QUESTIONS = 'Con estos planetas no hay bastantes. Añade otro.';
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function createFlow(hub) {
  const { ctx, rng } = hub;
  const { control } = ctx.services;
  const online = () => ctx.services.online;
  const wrongPhase = (message) => rtError('wrong_phase', message);

  /** Lo de un torneo que se estrena: al crear, al repetir y en la segunda parte de una Sesión. */
  const fresh = () => ({
    phase: 'lobby', phaseStartedAt: ctx.now(), phaseEndsAt: null, dueAt: null, waiting: null, held: false,
    difficulty: null, ownLevel: false, plan: null, capacity: null, forecast: null, packs: [], pastSkies: [], minutes: 0, startedAt: null, finishedAt: null,
    step: null, round: 0, specials: [], offer: null, roundQuestions: null, bank: null, extras: null, duels: [], crowd: [], results: [], entries: new Map(),
    history: rules.newHistory(), cups: null, cupsPlanned: null, order: [], cupRounds: [], noQuarters: false, short: false,
    sky: { lights: 0, possible: 0, shape: null, order: [], shown: 0 }, lit: [], ending: null, scenes: null, scene: null, prizes: null,
    roundAt: null, pausedMs: 0, roundMs: [], suggest: null, budgetKey: '',
    // La Copa Galaxia: `galaxy` { teams: [{ cup, lead, instead, owner, crew }], won: quién lleva el equipo que gana, how: { lights, tie }, sky: las luces del cielo al hacerlos };
    // `owner`, quien ganó la copa y no está: si vuelve en `teams`, lo lleva. `finals`, los duelos de la Gran Final mientras se juega; `noGalaxy`, por qué no se juega ('skip': la ha quitado el profe)
    finals: null, galaxy: null, noGalaxy: null,
  });
  const freshPerson = () => ({ late: false, idle: false, touchedAt: 0, done: [], played: [], sky: 0, extraLights: 0, retried: false, picked: null, guess: null, options: null, fan: null, extra: null, home: { learned: null, ask: null, retry: false }, eventRewards: [], kicked: false });

  /** Lo que hacen las otras piezas no puede parar el torneo: si falla, se anota y se sigue. */
  function guard(tour, what, fn, instead = null) {
    try { return fn(); } catch (err) {
      ctx.log.error(`torneo ${tour.code}: fallo en «${what}» (${tour.phase}):`, err);
      return instead;
    }
  }

  // ───────── quién está ─────────

  const present = (person) => !person.left && (person.here || (person.awayAt !== null && ctx.now() - person.awayAt < hub.timings.awayMs));
  /** Con quién se cuenta para emparejar: quien está, o se cayó hace menos de 45 s, y contesta. */
  const playable = (tour) => hub.peopleOf(tour).filter((person) => present(person) && !person.idle);
  const idsOf = (list) => list.map(({ id }) => id);
  const known = (tour) => [...tour.people.values()].map(({ id, played }) => ({ id, played }));
  const scorer = (tour) => { const scores = rules.scoresOf(known(tour)); return (id) => scores.get(id) ?? 0; };
  /** El duelo sin acabar de esa persona en la ronda, o null. */
  const duelOf = (tour, id) => tour.duels.find((duel) => !duel.over && !duel.gone?.includes(id) && (duel.who.includes(id) || (duel.id === 'gf' && tour.crowd.includes(id)))) ?? null;
  const roomOf = (tour, duelId) => [...online().rooms.values()].find((room) => room.duel?.t === tour.code && room.duel.id === duelId && !room.closed) ?? null;
  const isFree = (tour, person) => !(IN_ROOMS.includes(tour.phase) && duelOf(tour, person.id));

  // ───────── el reloj ─────────

  function schedule(tour, ms) {
    tour.timer?.cancel();
    if (tour.paused) { Object.assign(tour, { timer: null, dueAt: null }); tour.paused.left = ms; return; }      // al seguir
    tour.dueAt = ctx.now() + ms;
    tour.timer = hub.later(ms, () => { tour.timer = null; tour.dueAt = null; due(tour); }, tour);
  }
  function unschedule(tour) { tour.timer?.cancel(); Object.assign(tour, { timer: null, dueAt: null }); }

  /** Cambia de fase. `ms` null: no la acaba un reloj. */
  function enter(tour, phase, ms) {
    unschedule(tour);
    const now = ctx.now();
    Object.assign(tour, { phase, phaseStartedAt: now, phaseEndsAt: ms === null ? null : now + ms, waiting: null, held: false, activityAt: now });
    if (ms !== null) schedule(tour, ms);
  }

  /** La única función que para: el reloj del torneo y todos los duelos a la vez (§6.1). */
  function pause(tour, by) {
    if (tour.paused) { tour.paused.by = by; return; }
    tour.paused = { by, at: ctx.now(), left: tour.dueAt === null ? null : Math.max(0, tour.dueAt - ctx.now()) };
    tour.timer?.cancel();
    Object.assign(tour, { timer: null, dueAt: null });
    guard(tour, 'pauseAll', () => hub.duels.pauseAll(tour, by));
  }
  /** Y la única que reanuda. Nadie pierde tiempo: las horas de la fase se corren lo que haya durado. */
  function resume(tour) {
    if (!tour.paused) return;
    const { at, left } = tour.paused, away = ctx.now() - at;
    Object.assign(tour, { paused: null, restart: null, pausedMs: tour.pausedMs + away, phaseStartedAt: tour.phaseStartedAt + away, phaseEndsAt: tour.phaseEndsAt === null ? null : tour.phaseEndsAt + away });
    if (left !== null) schedule(tour, left);
    guard(tour, 'resumeAll', () => hub.duels.resumeAll(tour));
  }

  // ───────── la espera y el plan ─────────

  const short = (tour) => tour.short || tour.config.pace === 'corto' || tour.leg.n < tour.leg.of;
  const packsOf = (tour) => describePacks(ctx, tour.config.packIds, hub.ownerOf(tour)).map(({ id, name, emoji, colors, style }) => ({ id, name, emoji, colors, style, color: colors?.[0] ?? null }));
  const msLeft = (tour) => (tour.config.until === null ? null : Math.max(0, (tour.config.until - ctx.now()) / hub.scale));
  /** Dificultad de todo el torneo (§5.4): la elegida o, en «Automática», la media de los cursos de quienes están. */
  function difficultyOf(tour, people) {
    if (tour.config.difficulty !== 'auto') return control.effectiveDifficulty(tour.config.difficulty);
    const grades = people.map(({ grade }) => grade).filter((grade) => Number.isInteger(grade));
    return control.effectiveDifficulty(grades.length ? Math.min(MIXED.maxDifficulty, gradeToDifficulty(Math.round(sum(grades) / grades.length))) : NO_GRADE);
  }
  /** Cada cual a su nivel (§5.5): con amigos, en «Automática» y con cursos de más de un ciclo. */
  const mixed = (tour, people) => MIXED.on && MIXED.kinds.includes(tour.kind) && tour.config.difficulty === 'auto'
    && new Set(people.map(({ grade }) => (Number.isInteger(grade) ? Math.ceil(grade / MIXED.cycle) : null)).filter((cycle) => cycle !== null)).size > 1;
  const planFor = (tour, people, difficulty, leg = tour.leg, left = msLeft(tour)) => rules.plan({
    people, pace: tour.config.pace, difficulty, rounds: tour.config.rounds, questions: tour.config.questions, calm: tour.config.calm, leg, msLeft: left, kind: tour.kind });
  /** Con la Copa Galaxia, si se va a jugar. @param {number} [before] minutos que faltan antes de esta parte */
  function minutesFor(tour, plan, people, difficulty, leg = tour.leg, before = 0) {
    const about = { ...plan, people, difficulty, calm: tour.config.calm, short: tour.config.pace === 'corto' || leg.n < leg.of, friends: tour.kind === 'friends' };
    const galaxy = Boolean(tour.config.galaxy) && whyNotGalaxy(tour, { leg, people, teams: plan.cups, needMs: (before + minutesOf({ ...about, galaxy: true })) * MIN }) === null;
    return minutesOf({ ...about, galaxy });
  }
  /** Toda la Sesión, o el torneo de una vez. */
  function allMinutes(tour, people, difficulty) {
    const first = minutesFor(tour, planFor(tour, people, difficulty), people, difficulty);
    if (tour.leg.n >= tour.leg.of) return first;
    const second = { n: 2, of: 2 };
    return first + BETWEEN_LEGS_MIN + minutesFor(tour, planFor(tour, people, difficulty, second, null), people, difficulty, second, first + BETWEEN_LEGS_MIN);
  }
  /** Lo que se dice en la espera: minutos, tandas y planetas. Se rehace al cambiar la configuración y cuando entra o sale alguien. */
  function remember(tour) {
    if (tour.phase !== 'lobby') return;
    const people = hub.peopleOf(tour), size = people.length >= TOURNAMENT_MODE.minPlayers ? people.length : GUESSED[tour.kind], difficulty = difficultyOf(tour, people);
    const plan = planFor(tour, size, difficulty);
    Object.assign(tour, {
      packs: packsOf(tour), ownLevel: mixed(tour, people), forecast: { plan, difficulty, size }, minutes: allMinutes(tour, size, difficulty),
      capacity: guard(tour, 'capacity', () => hub.questions.capacity(tour, { people, plan, difficulty })),
      pastSkies: tour.kind === 'class' && tour.host?.userId ? guard(tour, 'past', () => ctx.services.tournamentRecords.past(tour.host.userId, tour.config.title), []) : [],
    });
  }

  /** «¡Que empiece!» y «Empezar el segundo». */
  function start(tour) {
    hub.assertTeacher(tour);
    hub.assertOn(tour.kind);
    const people = hub.peopleOf(tour), here = people.filter(({ here: on }) => on).length;
    if (here < TOURNAMENT_MODE.minPlayers) throw rtError('not_enough_players', 'Para un torneo hacen falta cuatro personas.');
    // El permiso sobre los planetas se mira aquí por última vez (§5.4).
    tour.config = { ...hub.configFrom(tour.kind, hub.ownerOf(tour), { ...tour.config, until: null }, { packIds: tour.config.packIds, difficulty: tour.config.difficulty }), until: tour.config.until };
    if (tour.config.until !== null && tour.config.until <= ctx.now()) tour.config.until = null;
    const difficulty = difficultyOf(tour, people), plan = planFor(tour, people.length, difficulty), ownLevel = mixed(tour, people);
    const before = { difficulty: tour.difficulty, plan: tour.plan, ownLevel: tour.ownLevel };
    Object.assign(tour, { difficulty, plan, ownLevel, packs: packsOf(tour) });
    const capacity = guard(tour, 'capacity', () => hub.questions.capacity(tour, { people, plan, difficulty }));
    if (capacity && !capacity.batches) { Object.assign(tour, before); throw rtError(TOURNAMENT_ERRORS.notEnoughQuestions, NO_QUESTIONS); }
    const shape = pickShape(tour);
    Object.assign(tour, {
      capacity, minutes: allMinutes(tour, people.length, difficulty), startedAt: ctx.now(), roundMs: [], pausedMs: 0,
      sky: { lights: 0, possible: 0, shape, order: rng.shuffle(FIGURES[shape].points.map((_, i) => i)), shown: 0 },
    });
    const others = DRAWN_SHAPES.filter((id) => id !== shape), options = rng.shuffle([shape, ...rng.sample(others, Math.min(others.length, SKY.guessOptions - 1))]);
    for (const person of tour.people.values()) Object.assign(person, freshPerson(), { options });
    hub.setPresence(tour, true);
    hub.invites.closeFor(tour.code);
    enter(tour, 'intro', tour.kind === 'friends' || tour.leg.n > 1 ? hub.timings.introShortMs : null);
    hub.tellPeople(tour);
    hub.tell(tour);
  }
  /** Una figura con dibujo que no haya salido en las cuatro últimas de quien lo lanza (§4.8). */
  function pickShape(tour) {
    const owner = hub.ownerOf(tour), last = new Set([...tour.lastShapes.slice(-4), ...(owner ? guard(tour, 'lastShapes', () => ctx.services.tournamentRecords.lastShapes(owner, 4), []) : [])]);
    const free = DRAWN_SHAPES.filter((id) => !last.has(id)), shape = rng.pick(free.length ? free : [...DRAWN_SHAPES]);
    tour.lastShapes = [...tour.lastShapes, shape].slice(-4);
    return shape;
  }

  // ───────── las rondas ─────────

  /** Los planetas que valen para Dos rumbos: no todos los de profe tienen preguntas cortas (questions.js). */
  const rumbos = (tour) => guard(tour, 'offerable', () => hub.questions.offerable(tour), []);

  /** Empieza la ronda siguiente: de clasificación, de copa, o la final. */
  function nextRound(tour) {
    const { step, plan } = tour;
    if (step?.kind === 'final') { ceremony(tour); return; }
    if (tour.cups) { if (tour.cupRounds.length >= plan.roundsCup - 1) toFinal(tour); else cupRound(tour); return; }
    const n = (step?.n ?? 0) + 1;
    if (n > plan.roundsLeague) { toCups(tour); return; }
    if (!gather(tour, 'nextRound')) return;
    const config = tour.config, special = config.surprises ? rules.drawSpecial(rng, { round: n, rounds: plan.roundsLeague, used: tour.specials, questions: plan.questions, packs: rumbos(tour), longs: tour.capacity?.longs ?? 0 }) : null;
    // las cartas del sorteo; el Puente de la última se anuncia sin cartas
    const cards = special && special !== 'puente' ? rng.shuffle(rules.specialsFor({ used: tour.specials, questions: plan.questions, packs: rumbos(tour), longs: tour.capacity?.longs ?? 0 })) : [];
    newRound(tour, { kind: 'league', n, of: plan.roundsLeague, name: null, special, draw: cards.length > 1 ? { cards, pick: cards.indexOf(special) } : null });
    if (special) {
      tour.specials.push(special);
      enter(tour, 'draw', tour.step.draw ? hub.timings.drawMs : hub.timings.drawFixedMs);
      hub.tell(tour);
    } else toVersus(tour);
  }
  function newRound(tour, step) {
    if (tour.roundAt !== null) tour.roundMs.push(ctx.now() - tour.roundAt - tour.pausedMs);
    Object.assign(tour, { step, round: tour.round + 1, duels: [], crowd: [], offer: null, roundQuestions: null, roundAt: ctx.now(), pausedMs: 0, suggest: null });
    for (const person of tour.people.values()) Object.assign(person, { picked: null, extra: null });
  }

  /**
   * ¿Hay con quién jugar? Con dos o tres personas se sigue, pero no a la primera si faltan casi todas: quizá se ha ido el wifi del aula. Si no,
   * se espera (`waiting`) y lo vuelve a mirar el vigilante, que sigue por `then`.
   */
  function gather(tour, then) {
    const ready = playable(tour).length, all = hub.peopleOf(tour).length, since = tour.waiting?.since ?? ctx.now();
    if (ready >= TOURNAMENT_MODE.minPlayers || (ready >= 2 && (ready >= all / 2 || ctx.now() - since >= hub.timings.recapMs * 2))) { tour.waiting = null; return true; }
    unschedule(tour);
    const first = !tour.waiting;
    Object.assign(tour, { waiting: { since, then }, phaseEndsAt: null });
    if (first) hub.tellSoon(tour);
    return false;
  }

  const makeDuels = (tour, list) => list.map(({ who, cup = null, passes }, i) => ({
    id: `r${tour.round}d${i + 1}`, who, cup, passes, light: tour.step.kind === 'cup' && cup === null, over: false, won: null, how: null, code: null, seats: null, n: 0, lit: {}, gone: [], cheers: [],
    met: who.some((a, j) => who.slice(j + 1).some((b) => rules.haveMet(tour.history, a, b))),
  }));

  /** Las parejas de la clasificación o de la copa, y a verlas. */
  function toVersus(tour) {
    if (!gather(tour, 'toVersus')) return;
    const ready = idsOf(playable(tour)), score = scorer(tour);
    if (tour.step.kind === 'league') {
      if (ready.length === 2) { straightToFinal(tour); return; }                                              // §4.5, 5
      const history = tour.round === 1 && tour.before ? tour.before : tour.history;                          // la primera de un torneo repetido evita a los de antes
      tour.duels = makeDuels(tour, rules.pairUp(rng, ready, score, history).map((who) => ({ who, passes: rules.passesOf(who.length) })));
    } else {
      if (ready.length < TOURNAMENT_MODE.minPlayers) { straightToFinal(tour); return; }
      const found = rules.cupRound(rng, { cups: tour.cups, left: left(tour), here: ready, order: tour.order, score, history: tour.history });
      Object.assign(tour, { cups: found.cups, crowd: [] });
      tour.duels = makeDuels(tour, found.duels);
    }
    for (const duel of tour.duels) rules.addToHistory(tour.history, duel.who);
    tour.offer = tour.step.special === 'dos-rumbos' ? rng.sample(rumbos(tour).length ? rumbos(tour) : tour.config.packIds, 3) : null;
    prepare(tour);
    enter(tour, 'vs', hub.timings.vsMs);
    hub.tell(tour);
  }
  /** Las preguntas de la ronda (§5.4). */
  function prepare(tour) {
    tour.roundQuestions = guard(tour, 'forRound', () => hub.questions.forRound({ tour, step: tour.step, duels: tour.duels, used: tour.used, offer: tour.offer }));
  }
  /** Rondas de copa que quedan, contando la que toca. */
  const left = (tour) => tour.plan.roundsCup - tour.cupRounds.length;

  /** Planetas de quien no ha elegido, al azar (Dos rumbos). */
  function settlePicks(tour) {
    if (tour.offer) for (const id of tour.duels.flatMap(({ who }) => who)) { const person = tour.people.get(id); person.picked ??= rng.pick(tour.offer); }
  }
  /** Entre el «VS» y el duelo alguien ha podido irse: nadie se queda jugando con una silla vacía. */
  function mend(tour) {
    const gone = (id) => tour.people.get(id).left;
    if (!tour.duels.some(({ who }) => who.some(gone))) return;
    for (const duel of tour.duels) duel.who = duel.who.filter((id) => !gone(id));
    const alone = tour.duels.filter(({ who }) => who.length === 1);
    tour.duels = tour.duels.filter(({ who }) => who.length > 1);
    for (const { who: [id], cup } of alone) {
      if (cup) { tour.byes = [...(tour.byes ?? []), { id: null, cup, who: [id], won: [id] }]; continue; }      // pasa sin jugar
      const other = tour.duels.find(({ who, cup: of }) => who.length === 2 && !of);
      if (other) Object.assign(other, { who: [...other.who, id], passes: rules.passesOf(3) });
    }
  }

  function openDuels(tour) {
    settlePicks(tour);
    mend(tour);
    enter(tour, 'duels', null);
    if (!tour.roundQuestions) prepare(tour);
    guard(tour, 'openRound', () => hub.duels.openRound(tour, { duels: tour.duels, special: tour.step.special, questions: tour.roundQuestions }));
    for (const duel of tour.duels) learnSeats(tour, duel);
    for (const person of hub.peopleOf(tour)) if (isFree(tour, person)) offerExtra(tour, person);
    hub.tell(tour);
    if (!tour.duels.length) endRound(tour);
  }
  /** Qué persona es cada p1, p2… de la sala: lo que traduce la pantalla (`you.duel.seats`). */
  function learnSeats(tour, duel) {
    const room = roomOf(tour, duel.id);
    if (!room) return;
    duel.code = room.code;
    duel.seats = { ...room.duel.view.seats };
  }

  // ───────── lo que dicen los duelos ─────────

  const people = (tour) => hub.peopleOf(tour).length;
  /** Luces al cielo. Quien enciende la 100, 200… (25, 50… con poca gente) sale en la pizarra. */
  function light(tour, id, n) {
    if (!n) return;
    const every = rules.roundLight(people(tour)), before = Math.floor(tour.sky.lights / every);
    tour.sky.lights += n;
    tour.lit.push({ id, n });
    const now = Math.floor(tour.sky.lights / every);
    if (now > before) hub.moments.add(tour, { kind: 'round-light', who: [id], n: now * every });
  }
  const weightOf = (tour, duel, id) => (duel.id === 'cg' ? 1 : duel.light ? SKY.lightWeight : tour.step.kind === 'final' && !tour.duels.some(({ who }) => who.includes(id)) ? SKY.crowdWeight : 1);
  /** Lleva al cielo lo que falte de cada persona, según sus marcas. */
  function lightUp(tour, duel, marks, questions) {
    for (const [id, own] of Object.entries(marks ?? {})) {
      const got = rules.lightsOf(own, questions) * weightOf(tour, duel, id), had = duel.lit[id] ?? 0;
      if (got > had) { duel.lit[id] = got; light(tour, id, got - had); }
    }
  }
  const inTour = (tour) => !tour.closed && !tour.closing && IN_ROOMS.includes(tour.phase);
  const duelBy = (tour, duelId) => tour.duels.find(({ id, over }) => id === duelId && !over) ?? null;

  /**
   * Una pregunta corregida: { n, lit: ['t4'], open }; `open`, si aún puede pasar cualquiera. En Eclipse no se mueve nada hasta el final (§4.7).
   */
  function onScored(tour, duelId, { n, lit = [], open = false } = {}) {
    if (!inTour(tour)) return;
    const duel = duelBy(tour, duelId);
    if (!duel) return;
    const { questions } = tour.plan, eclipse = tour.step.special === 'eclipse';
    for (const one of tour.duels) if (one.id === duelId) one.n = Math.max(one.n, n);
    if (!eclipse && n <= questions) for (const id of lit) {
      const got = (n === questions ? 2 : 1) * weightOf(tour, duel, id);
      duel.lit[id] = (duel.lit[id] ?? 0) + got;
      light(tour, id, got);
    }
    if (duelId === 'cg') return;                       // ni pulso: restando dos, saldría cuántas personas han fallado (§24.6)
    if (open && !eclipse && duelId !== 'gf' && n === questions - 1) hub.moments.add(tour, { kind: 'last', who: duel.who });
    hub.moments.cheer(tour, duel);
    hub.moments.pulse(tour);
  }

  /** Van a desempatar. En Eclipse, el cartel sale al acabar. */
  function onTie(tour, duelId, who) {
    if (inTour(tour) && !['gf', 'cg'].includes(duelId) && tour.step.special !== 'eclipse') hub.moments.add(tour, { kind: 'tie', who });
  }

  /** Un duelo acabado: una vez, antes de que se cierre su sala. `result`, como dice la cabecera de reglas.js, y además `eventRewards`. */
  function onOver(tour, duelId, result) {
    if (!inTour(tour)) return;
    const duel = duelBy(tour, duelId);
    if (!duel) return;
    const team = duelId === 'cg', final = duelId === 'gf' || team, { questions } = tour.plan, { eventRewards = {}, silent = [], team: how = null, ...facts } = result, whole = { ...facts, round: tour.round };
    tour.results.push(whole);
    guard(tour, 'entries', () => keepQuestions(tour, duelId));
    lightUp(tour, duel, whole.marks, questions);
    for (const [id, own] of Object.entries(whole.marks ?? {})) if (!team || duel.who.includes(id)) tour.sky.possible += rules.lightsOf(own.map(() => 1), questions) * weightOf(tour, duel, id);
    for (const [id, events] of Object.entries(eventRewards)) if (events) tour.people.get(id)?.eventRewards.push(events);
    for (const one of tour.duels.filter(({ id }) => id === duelId)) Object.assign(one, { over: true, won: whole.won.filter((id) => one.who.includes(id)) });
    if (team) Object.assign(tour.galaxy, { won: whole.won[0] ?? null, how });  // si se fue antes de empezar no está en `who`, y su equipo gana igual
    const mine = [...new Set([...(whole.who ?? []), ...Object.keys(whole.marks ?? {})])].map((id) => tour.people.get(id)).filter(Boolean);
    for (const person of mine) noteDone(tour, person, duel, whole, silent.includes(person.id));
    if (!final) hub.moments.ofDuel(tour, whole);
    if (tour.duels.every(({ over }) => over)) schedule(tour, hub.timings.afterDuelsMs);
    if (final) hub.tell(tour);
    else { hub.tell(tour, mine.filter((person) => person.conn?.open && !person.left)); hub.moments.pulse(tour); if (tour.host?.conn) hub.tellSoon(tour); }
  }

  /** Lo que queda de su duelo en su lista, y si ha dejado de contestar. */
  function noteDone(tour, person, duel, result, silent) {
    const { questions, marks = {}, special = null } = result, own = marks[person.id] ?? [], match = result.finals?.find(({ who }) => who.includes(person.id)) ?? (['gf', 'cg'].includes(duel.id) ? null : result);
    const lights = rules.lightsOf(own, questions);
    person.sky += lights;
    person.extra = null;
    if (match) {
      const rivals = match.who.filter((id) => id !== person.id), won = match.won.includes(person.id);
      person.done.push({
        id: duel.id, rivals, lights, theirs: rivals.map((id) => rules.lightsOf(marks[id] ?? [], questions)), won: won ? true : special === 'puente' ? null : false,
        tie: Boolean(match.tie), comeback: Boolean(match.comeback?.includes(person.id)), special, bridge: result.bridge ?? null,
      });
    }
    // Un duelo entero sin contestar ni tocar la pantalla: pasa a «¿Sigues ahí?» y no se la empareja hasta que toque.
    // Con la Copa Galaxia por delante, en la Gran Final no: la grada mira la pizarra, y dejaría a toda la clase sin ella (§24.2).
    if (silent && person.here && person.touchedAt < tour.phaseStartedAt && !(duel.id === 'gf' && tour.config.galaxy)) person.idle = true;
    if (!person.left) offerExtra(tour, person);
  }

  /** Las preguntas y sus votos para el informe del profe, y para «Para contar en casa». Con la sala aún abierta. */
  function keepQuestions(tour, duelId) {
    const room = roomOf(tour, duelId), { questions } = ctx.services;
    if (!room) return;
    const seats = tour.duels.find(({ id }) => id === duelId)?.seats ?? {};
    for (const { q, key, votes, skipped } of room.match?.history ?? []) {
      if (skipped) continue;
      const entry = tour.entries.get(q.id) ?? { q, given: [], blank: 0, correct: 0 };
      tour.entries.set(q.id, entry);
      for (const [player, vote] of votes) {
        const blank = !vote || vote.answer === null || vote.answer === undefined;
        if (blank) { entry.blank += 1; continue; }
        entry.given.push(questions.originalAnswer(key.order, vote.answer, q));
        if (!vote.correct) continue;
        entry.correct += 1;
        const person = tour.people.get(seats[player]);
        if (person) rememberHome(person, q);
      }
    }
  }
  const alone = (q) => ['multiple', 'truefalse'].includes(q.t) && !q.img && !q.image && !q.map && !q.snd && !q.sound && !q.oi;
  /** Una curiosidad que ha aprendido y una pregunta que ha acertado y se entiende sin dibujo. */
  function rememberHome(person, q, retry = false) {
    const { home } = person;
    if (q.x && (home.learned === null || (retry && !home.retry))) Object.assign(home, { learned: q.x, retry });
    if (alone(q) || home.ask === null) home.ask = home.ask !== null && home.plain ? home.ask : q.q;
    home.plain ||= alone(q);
  }

  /** «Me voy»: su duelo sigue sin ella y acaba con las luces que tenía. */
  function outOfDuel(tour, person) {
    if (person.kicked) outOfTeam(tour, person);
    duelOf(tour, person.id)?.gone.push(person.id);
    guard(tour, 'leave', () => hub.duels.leave(tour, person));
    checkChoices(tour);
  }

  /** Los duelos sin sala que no han avisado se dan por cerrados, sin resultado. Con todos acabados, la fase sigue. */
  function loseDuels(tour) {
    for (const duel of tour.duels) if (!duel.over && !roomOf(tour, duel.id)) {
      ctx.log.warn(`torneo ${tour.code}: el duelo ${duel.id} se da por cerrado sin resultado`);
      Object.assign(duel, { over: true, won: [] });
      for (const id of duel.who) { const person = tour.people.get(id); if (person && !person.left && !person.extra) offerExtra(tour, person); }
    }
    if (tour.duels.every(({ over }) => over) && !tour.timer) schedule(tour, 0);
  }
  function cutDuels(tour) {
    if (!IN_ROOMS.includes(tour.phase)) return;
    guard(tour, 'closeAll', () => hub.duels.closeAll(tour));
    if (tour.duels.some(({ over }) => !over)) {
      for (const { id } of tour.duels.filter(({ over }) => !over)) { const room = roomOf(tour, id); if (room) guard(tour, 'closeRoom', () => online().closeRoom(room, 'duel_over')); }
      loseDuels(tour);
    }
  }

  /** La ronda ha acabado: se apunta lo de cada cual y, en las copas, quién sigue. */
  function closeRound(tour) {
    const results = tour.results.filter(({ round }) => round === tour.round), lines = Object.assign({}, ...results.map((result) => rules.linesOf(result)));
    for (const person of tour.people.values()) person.played.push(lines[person.id] ?? null);
    if (tour.step.kind !== 'cup') return;
    const byId = new Map(results.map((result) => [result.id, result]));
    // sin resultado (no se pudo recuperar tras un reinicio): pasa quien esté primero, para que la copa no se quede sin nadie
    const cupDuels = tour.duels.filter(({ cup }) => cup), won = (duel) => byId.get(duel.id)?.won ?? duel.who.filter((id) => !tour.people.get(id).left).slice(0, duel.passes);
    tour.cups = rules.advance(tour.cups, [...cupDuels.map((duel) => ({ cup: duel.cup, won: won(duel) })), ...(tour.byes ?? [])]);
    tour.byes = null;
    tour.cupRounds.push({ name: tour.step.name, duels: cupDuels.map((duel) => ({ id: duel.id, cup: duel.cup, who: duel.who, won: won(duel)[0] ?? null })) });
  }
  function endRound(tour) {
    closeRound(tour);
    for (const person of hub.peopleOf(tour)) if (!person.extra) offerExtra(tour, person);
    const rounds = tour.plan.roundsLeague + tour.plan.roundsCup - 1, points = tour.sky.order.length;
    tour.sky.shown = Math.max(tour.sky.shown, Math.min(Math.floor(points * SKY.hintMax), Math.ceil((points * SKY.hintMax * tour.round) / rounds)));
    enter(tour, 'recap', hub.timings.recapMs);
    tour.suggest = suggestion(tour);
    hub.tell(tour);
  }

  // ───────── copas y final ─────────

  /** Reparte las copas entre quienes tienen sitio y están o han jugado la última ronda (§4.3 y §4.5). */
  function toCups(tour) {
    if (!gather(tour, 'nextRound')) return;
    if (playable(tour).length < TOURNAMENT_MODE.minPlayers) { straightToFinal(tour); return; }
    const inside = hub.peopleOf(tour).filter((person) => present(person) || person.played.at(-1));
    tour.order = rules.orderOf(rng, known(tour).filter(({ id }) => inside.some((person) => person.id === id)));
    const planned = rules.cupsPlan({ people: inside.length, pace: tour.config.pace, difficulty: tour.difficulty, questions: tour.plan.questions, calm: tour.config.calm, leg: tour.leg, msLeft: msLeft(tour), kind: tour.kind, planned: tour.plan.roundsCup });
    if (tour.noQuarters && Math.ceil(inside.length / planned.cups) <= CUPS.maxForSemis) planned.roundsCup = 2;
    Object.assign(tour.plan, planned);
    tour.cups = rules.makeCups(rng, tour.order);
    enter(tour, 'cups', tour.config.pace === 'corto' ? hub.timings.cupsShortMs : hub.timings.cupsMs);
    hub.tell(tour);
  }
  function cupRound(tour) {
    if (!gather(tour, 'nextRound')) return;
    if (playable(tour).length < TOURNAMENT_MODE.minPlayers) { straightToFinal(tour); return; }
    newRound(tour, { kind: 'cup', n: tour.cupRounds.length + 1, of: tour.plan.roundsCup, name: CUP_ROUNDS[left(tour)], special: null, draw: null });
    toVersus(tour);
  }
  /** Quedan dos o tres: una sola copa con quien haya, y a la final (§4.5, 5). */
  function straightToFinal(tour) {
    const ready = new Set(idsOf(playable(tour)));
    tour.order = rules.orderOf(rng, known(tour).filter(({ id }) => ready.has(id)));
    Object.assign(tour, { cups: rules.makeCups(rng, tour.order), cupRounds: [] });
    Object.assign(tour.plan, { roundsCup: 1, cups: 1 });
    toFinal(tour, { fans: false });
  }
  /** Quién juega cada final y quién va a la grada. Se rehace justo antes del «VS» si falta alguien. */
  function finalists(tour) {
    const ready = playable(tour), found = rules.cupRound(rng, { cups: tour.cups, left: 1, here: idsOf(ready), order: tour.order, score: scorer(tour), history: tour.history });
    tour.cups = found.cups;
    tour.duels = makeDuels(tour, found.duels).map((duel) => ({ ...duel, id: 'gf', met: false, how: Object.fromEntries(duel.who.map((id) => [id, howOf(tour, id)])) }));
    tour.crowd = tour.config.crowd ? found.crowd : [];
  }
  /** Cómo ha llegado cada cual, siempre en bueno. */
  function howOf(tour, id) {
    const last = tour.results.filter(({ who }) => who.includes(id)).at(-1);
    if (!last) return 'steady';
    if (last.comeback.includes(id)) return 'comeback';
    if (last.tie && last.won.includes(id)) return 'tie';
    const marks = (last.marks[id] ?? []).slice(0, last.questions);
    return marks.length === last.questions && marks.every(Boolean) ? 'all-lights' : 'steady';
  }
  function toFinal(tour, { fans = true } = {}) {
    if (!gather(tour, 'toFinal')) return;
    newRound(tour, { kind: 'final', n: tour.plan.roundsCup, of: tour.plan.roundsCup, name: 'final', special: null, draw: null });
    finalists(tour);
    if (!tour.duels.length) { ceremony(tour); return; }
    const asks = fans && tour.config.fans && !tour.short && tour.config.pace !== 'corto' && fansOf(tour).length > 0;
    if (!asks) { finalVersus(tour); return; }
    enter(tour, 'fans', hub.timings.fansMs);
    hub.tell(tour);
  }
  const fansOf = (tour) => hub.peopleOf(tour).filter((person) => person.here && !person.idle && !tour.duels.some(({ who }) => who.includes(person.id)));
  function finalVersus(tour) {
    if (tour.duels.some(({ who }) => who.filter((id) => present(tour.people.get(id))).length < 2)) {
      if (!gather(tour, 'finalVersus')) return;
      finalists(tour);
      if (!tour.duels.length) { ceremony(tour); return; }
      for (const person of tour.people.values()) if (person.fan && !tour.duels.some(({ cup, who }) => cup === person.fan.cup && who.includes(person.fan.who))) person.fan = null;
    }
    prepare(tour);
    enter(tour, 'vs', Math.max(hub.timings.vsMs, hub.timings.vsPerCupMs * (tour.duels.length + 1)));
    hub.tell(tour);
  }
  function openFinal(tour) {
    if (tour.duels.some(({ who }) => who.filter((id) => !tour.people.get(id).left).length < 2)) finalists(tour);
    if (!tour.duels.length) { ceremony(tour); return; }
    // la grada son quienes están ahora: también quien haya llegado durante el «VS»
    tour.crowd = tour.config.crowd ? idsOf(playable(tour)).filter((id) => !tour.duels.some(({ who }) => who.includes(id))) : [];
    enter(tour, 'final', null);
    if (!tour.roundQuestions) prepare(tour);
    guard(tour, 'openFinal', () => hub.duels.openFinal(tour, { finals: tour.duels.map(({ cup, who }) => ({ cup, who })), crowd: tour.crowd, questions: tour.roundQuestions }));
    for (const duel of tour.duels) learnSeats(tour, duel);
    hub.tell(tour);
    watchFinal(tour, watchers(tour));
  }
  /** Entra con la grada a mitad de la final; con la grada apagada, mira. En la Copa Galaxia, con su equipo. */
  function joinFinal(tour, person) {
    if (tour.phase === 'galaxy') { joinGalaxy(tour, person); return; }
    if (tour.phase !== 'final' || !tour.config.crowd || duelOf(tour, person.id) || tour.duels.every(({ over }) => over)) return;
    tour.crowd.push(person.id);
    guard(tour, 'joinFinal', () => hub.duels.joinFinal(tour, person));
    for (const duel of tour.duels) learnSeats(tour, duel);
    if (!Object.values(tour.duels[0].seats ?? {}).includes(person.id)) tour.crowd = tour.crowd.filter((id) => id !== person.id);
    hub.tell(tour, [person]);
  }
  /** Quien mira la final sin contestar: la pizarra, la grada con el interruptor apagado y quien no tiene sitio en la sala. */
  const watchers = (tour) => hub.membersOf(tour).filter((member) => member.conn?.open && (member.role === 'host' || !duelOf(tour, member.id)));
  function onWatch(tour, view) {
    if (!['final', 'galaxy'].includes(tour.phase) || !view) return;
    tour.watch = { t: S2C.watch, room: view };
    watchFinal(tour, watchers(tour));
  }
  function watchFinal(tour, members) {
    if (!['final', 'galaxy'].includes(tour.phase) || !tour.watch) return;
    for (const member of members) if (member.role === 'host' || !duelOf(tour, member.id)) hub.send(member.conn, tour.watch);
  }

  // ───────── la Copa Galaxia (§24) ─────────

  const inTeams = (tour) => IN_TEAMS.includes(tour.phase);
  const teamOf = (tour, id) => tour.galaxy.teams.find(({ lead, crew }) => lead === id || crew.includes(id)) ?? null;
  /** Lo que alarga el torneo, en ms y sin escala. */
  const galaxyMs = (tour) => galaxyMinutes({ questions: tour.plan.questions, difficulty: tour.difficulty, calm: tour.config.calm, short: short(tour) }) * MIN;
  /** Por qué no se jugaría si se decidiera ahora, o null (§24.2). `needMs`: lo que falta hasta el final, con ella y sin escala; en la Gran Final, la misma cuenta que al acabarla. */
  function whyNotGalaxy(tour, { leg = tour.leg, people = playable(tour).length, teams = tour.cups?.length ?? tour.plan.cups, needMs = (tour.phase === 'final' ? ceremonyMs(tour) : remaining(tour, false)) / hub.scale + galaxyMs(tour) } = {}) {
    return rules.galaxyWhy({ skip: tour.noGalaxy === 'skip', leg, people, teams, msLeft: msLeft(tour), needMs });
  }
  /** Lo que dice la barra del profe: 'on', la razón o, cuando ya no hay nada que decir, undefined. */
  function galaxyNow(tour) {
    if (!tour.config.galaxy || inTeams(tour) || tour.phase === 'finished') return undefined;
    if (tour.phase === 'ceremony') return tour.noGalaxy ?? undefined;
    if (tour.phase !== 'lobby') return whyNotGalaxy(tour) ?? 'on';
    const { plan, difficulty, size } = tour.forecast, last = { n: tour.leg.of, of: tour.leg.of }, about = { ...plan, people: size, difficulty, calm: tour.config.calm, short: tour.config.pace === 'corto', galaxy: true };
    return (tour.leg.n < last.n ? 'part' : whyNotGalaxy(tour, { people: size, teams: plan.cups, needMs: minutesOf(about) * MIN })) ?? 'on';
  }

  /** Acabada la Gran Final se decide, una sola vez, si se juega. @returns {boolean} false: a la ceremonia */
  function toTeams(tour) {
    if (!tour.config.galaxy) return false;
    const here = idsOf(playable(tour)), { order } = tour, leads = rules.teamLeads(tour.duels, { here, order }).sort((a, b) => (a.cup < b.cup ? -1 : 1));
    const why = whyNotGalaxy(tour, { people: here.length, teams: leads.length });
    if (why) { tour.noGalaxy = why; return false; }
    const out = (id) => { const person = tour.people.get(id); return Boolean(person) && (person.kicked || tour.banned.has(person.key)); };      // también si ya se había ido cuando se la sacó
    const teams = rules.makeTeams(rng, leads, { here, order }).map(({ cup, lead, instead, crew }) => ({ cup, lead, instead: out(instead) ? null : instead, owner: out(instead) ? null : instead, crew }));
    Object.assign(tour, { galaxy: { teams, won: null, how: null, sky: tour.sky.lights }, finals: tour.duels, duels: [], crowd: [], watch: null, roundAt: ctx.now(), pausedMs: 0 });
    prepare(tour);                                     // `step` sigue siendo el de la final: son las preguntas de otra
    enter(tour, 'teams', short(tour) ? hub.timings.teamsShortMs : hub.timings.teamsMs);
    hub.tell(tour);
    return true;
  }
  function openGalaxy(tour) {
    const { teams } = tour.galaxy, who = teams.flatMap(({ lead, crew }) => [lead, ...crew]).filter((id) => !tour.people.get(id).left);
    tour.pulse?.cancel();
    Object.assign(tour, { pulse: null, duels: [{ id: 'cg', who, cup: null, passes: 1, light: false, over: false, won: null, how: null, code: null, seats: null, n: 0, lit: {}, gone: [], cheers: [], met: false }] });
    enter(tour, 'galaxy', null);
    if (!tour.roundQuestions) prepare(tour);
    if (!guard(tour, 'openGalaxy', () => hub.duels.openGalaxy(tour, { teams, questions: tour.roundQuestions }), false)) { loseDuels(tour); hub.tell(tour); return; }
    learnSeats(tour, tour.duels[0]);
    hub.tell(tour);
    watchFinal(tour, watchers(tour));
  }
  /** Le da equipo a quien no lo tenga. En `teams`, quien ganó la copa y vuelve lleva el suyo, y quien lo llevaba se queda en él (§24.9). */
  function intoTeam(tour, person) {
    const { teams } = tour.galaxy, own = tour.phase === 'teams' ? teams.find(({ owner }) => owner === person.id) : null;
    if (teamOf(tour, person.id)) return;
    for (const team of teams) if (team.instead === person.id) team.instead = null;      // ya está aquí, aunque el suyo lo lleve otra persona
    if (own) { Object.assign(own, { lead: person.id, crew: [...own.crew, own.lead] }); return; }
    const cup = rules.teamFor(rng, teams.map((team) => ({ cup: team.cup, crew: team.crew.filter((id) => present(tour.people.get(id))) })));
    teams.find((team) => team.cup === cup).crew.push(person.id);
  }
  /** Entra en las preguntas ya empezadas, y contesta desde la siguiente. Si ya no queda ninguna, mira. */
  function joinGalaxy(tour, person) {
    const [duel] = tour.duels;
    if (!duel || duel.over || duelOf(tour, person.id)) return;
    intoTeam(tour, person);
    const before = { who: duel.who, gone: duel.gone };
    Object.assign(duel, { who: [...new Set([...duel.who, person.id])], gone: duel.gone.filter((id) => id !== person.id) });
    if (!guard(tour, 'joinGalaxy', () => hub.duels.joinGalaxy(tour, person), false)) Object.assign(duel, before);
    learnSeats(tour, duel);
    hub.tell(tour, [person]);
    hub.tellSoon(tour);                                // el equipo, y el sitio nuevo si lo lleva
  }
  /** El profe ha sacado a alguien: fuera de su equipo. Si lo llevaba, lo lleva otra persona; mientras no haya nadie, sigue con su cara. */
  function outOfTeam(tour, person) {
    const team = inTeams(tour) ? teamOf(tour, person.id) : null;
    if (!team) return;
    if (team.lead === person.id) { handOver(tour, team); return; }
    team.crew = team.crew.filter((id) => id !== person.id);
    guard(tour, 'expel', () => hub.duels.expel(tour, person));
  }
  /** Lo lleva otra persona del equipo, a suertes entre quienes están. @returns {boolean} false: no hay nadie */
  function handOver(tour, team) {
    const here = team.crew.filter((id) => { const one = tour.people.get(id); return one.here && !one.left && !one.idle; }), ready = hub.duels.hereOf(tour, team.crew) ?? here;
    if (!ready.length) return false;
    const person = tour.people.get(team.lead), next = rng.pick(ready);
    if (tour.galaxy.won === person.id) tour.galaxy.won = next;
    Object.assign(team, { lead: next, instead: null, crew: team.crew.filter((id) => id !== next) });
    guard(tour, 'expel', () => hub.duels.expel(tour, person, next));
    return true;
  }
  /** Ha vuelto alguien, ya con su sitio: si a quien llevaba su equipo la sacó el profe cuando no había nadie más, ahora sí hay a quién pasárselo. */
  function heirs(tour) {
    if (!inTeams(tour) || !tour.galaxy.teams.filter(({ lead }) => tour.people.get(lead).kicked).filter((team) => handOver(tour, team)).length) return;
    const room = roomOf(tour, 'cg');
    if (room) online().broadcastRoom(room);
    hub.tellSoon(tour);
  }
  /** El equipo que ha ganado, o null. Si a quien lo llevaba la sacó el profe y no volvió nadie, la Copa es de alguien del equipo: a quien sacan no se la nombra ni cobra. */
  function champions(tour) {
    const team = tour.galaxy?.won ? teamOf(tour, tour.galaxy.won) : null;
    if (!team || !tour.people.get(team.lead).kicked) return team;
    const able = team.crew.filter((id) => !tour.people.get(id).forgotten);
    if (!able.length) { tour.galaxy.won = null; return null; }
    const next = rng.pick(able);
    Object.assign(team, { lead: next, instead: null, crew: team.crew.filter((id) => id !== next) });
    tour.galaxy.won = next;
    return team;
  }

  // ───────── la ceremonia ─────────

  const mentionPages = (tour, kind = tour.scenes.kind) => {
    const slow = kind !== 'short', size = !slow ? PAGE.seis : tour.kind === 'class' && !tour.config.slowMentions ? PAGE.pagina : PAGE.trio, key = !slow ? 'seis' : size === PAGE.pagina ? 'pagina' : 'trio';
    return { size, ms: () => hub.timings.ceremony[kind][key] };
  };
  const drawnIn = (tour) => [...tour.people.values()].filter((person) => !person.kicked && !person.forgotten && (!person.left || person.done.length));
  /** Lo que va a durar la ceremonia, por sus relojes: telón, cielo, copas, momentos y aplauso. Sin la Copa Galaxia. */
  function ceremonyMs(tour) {
    const kind = short(tour) ? 'short' : tour.kind, clocks = hub.timings.ceremony[kind], { size, ms } = mentionPages(tour, kind), cups = (tour.finals ?? tour.duels).filter(({ id, over, won }) => id === 'gf' && (!over || won?.length)).length;
    return clocks.telon + clocks.cielo + cups * clocks.copa + Math.ceil(drawnIn(tour).length / size) * ms() + (kind === 'class' ? clocks.aplauso : 0);
  }
  /** Cierra el torneo por dentro: lo que se enseñará, quién cobra y el informe. Una sola vez. */
  function settle(tour) {
    if (tour.prizes) return;
    const now = ctx.now(), { sky, config } = tour, stage = rules.skyOf(sky), all = [...tour.people.values()];
    const winners = new Map(), final = tour.results.filter(({ id }) => id === 'gf').at(-1);
    for (const duel of tour.duels) if (duel.id === 'gf' && duel.over && duel.won?.length) winners.set(duel.won[0], duel);
    const drawn = drawnIn(tour), team = champions(tour), teamLines = team && tour.results.find(({ id }) => id === 'cg')?.answers;
    const summary = rules.summaryOf({ people: all.map((person) => ({ id: person.id, late: person.late, cup: winners.get(person.id)?.cup ?? null, retried: person.retried })), duels: tour.results, lights: tour.lit });
    const mentions = guard(tour, 'mentionsFor', () => rules.mentionsFor(rng, summary), new Map());
    const points = FIGURES[sky.shape].points.length, places = rng.shuffle(Array.from({ length: points }, (_, i) => i)), stars = Array.from({ length: points }, () => []);
    rng.shuffle(drawn).forEach(({ id }, i) => stars[places[i % points]].push(id));
    const colors = [...new Set(tour.packs.map(({ color }) => color).filter(Boolean))].slice(0, 3);
    const crowdLines = final ? Object.entries(final.answers ?? {}).filter(([id]) => !tour.duels.some(({ who }) => who.includes(id))).flatMap(([, lines]) => (lines.some(({ blank }) => !blank) ? lines : [])) : [];
    tour.finishedAt = now;
    tour.ending = {
      crowdGoal: final?.crowdGoal ?? (crowdLines.length > 0 && crowdLines.filter(({ correct }) => correct).length >= crowdLines.length * CROWD.goal), shape: sky.shape, stage, lights: sky.lights, colors, stars,
      cups: rng.shuffle([...winners].map(([who, duel]) => ({ cup: duel.cup, who, rivals: duel.who.filter((id) => id !== who) }))),
      mentions: rng.shuffle(drawn).map(({ id }) => ({ who: id, ...(mentions.get(id) ?? { id: 'sumado', arg: null }) })),
      ...(team && { galaxy: { cup: team.cup, lead: team.lead, instead: team.instead, who: team.crew.filter((id) => !tour.people.get(id).forgotten), ...tour.galaxy.how } }),
    };
    const shareOf = (answers, id) => { const lines = answers?.[id] ?? []; return lines.length ? lines.filter(({ blank }) => !blank).length / lines.length : 0; };
    const rows = all.filter((person) => !person.left || tour.results.some(({ answers }) => answers?.[person.id])).map((person) => {
      const duel = winners.get(person.id), tally = rules.tallyOf(person.id, tour.results);
      return {
        id: person.id, userId: person.userId, name: person.name, isGuest: person.guest, here: person.here, ...tally, lights: tally.lights + person.extraLights, cup: duel?.cup ?? null,
        rivalAnswered: duel ? Math.max(0, ...duel.who.filter((id) => id !== person.id).map((id) => shareOf(final?.answers, id))) : null, mention: mentions.get(person.id) ?? { id: 'sumado', arg: null }, seal: person.guess === sky.shape,
        star: stars.findIndex((ids) => ids.includes(person.id)), home: { duels: tally.duels, lights: tally.lights + person.extraLights, shape: sky.shape, learned: person.home.learned, ask: person.home.ask },
        eventRewards: mergeRewards(...person.eventRewards), ...(team && teamOf(tour, person.id) === team && { galaxy: { lead: team.lead === person.id, share: teamLines?.[person.id]?.length ? shareOf(teamLines, person.id) : null } }),
      };
    });
    const { questions } = ctx.services;
    const entries = [...tour.entries].map(([key, { q, given, blank, correct }]) => {
      const order = Array.isArray(q.o) && q.t === 'multiple' ? q.o.map((_, i) => i) : null, votes = distributionOf(q, given);      // las de tocar, con las claves de sus zonas: los nombres los pone classReports.js
      return { key, q, options: order ? questions.face(q, order, { solved: true }).options : null, order, votes: q.t === 'truefalse' ? [votes.true, votes.false] : votes, blank, correct, answered: given.length };
    });
    const forgotten = tour.host?.forgotten;
    tour.prizes = guard(tour, 'settle', () => hub.prizes.settle({
      tournament: { code: tour.code, kind: tour.kind, title: tour.kind === 'class' ? config.title : '', hostId: forgotten ? null : hub.ownerOf(tour), packs: config.packIds, difficulty: tour.difficulty, pace: config.pace, lights: sky.lights, shape: sky.shape, stage, colors, startedAt: tour.startedAt, finishedAt: now },
      people: rows, entries,
    }), new Map());
    tour.reportId = tour.prizes.reportId ?? null;
  }

  function ceremony(tour) {
    const brief = short(tour), kind = brief ? 'short' : tour.kind;
    if (tour.finals) tour.duels = tour.finals;         // las copas, como si no hubiera habido más
    settle(tour);
    if (tour.config.galaxy && !tour.ending.galaxy) tour.noGalaxy = tour.galaxy ? 'skip' : tour.leg.n < tour.leg.of ? 'part' : tour.noGalaxy ?? 'cups';
    tour.scenes = { short: brief, kind, list: ['telon', 'cielo', ...tour.ending.cups.map(() => 'copa'), ...(tour.ending.galaxy ? ['galaxia'] : [])], shown: 0 };
    tour.scene = null;
    for (const person of tour.people.values()) person.extra = null;
    nextScene(tour, 0);
  }
  /** Escenas que quedan desde la `i`: las menciones se reparten en páginas al vuelo, por si el profe da a «Deprisa» a mitad. */
  function sceneAt(tour, i) {
    const { list, shown, kind } = tour.scenes, { mentions } = tour.ending, { size, ms } = mentionPages(tour), first = list.length, clocks = hub.timings.ceremony[kind];
    const pages = Math.ceil((mentions.length - shown) / size), last = tour.scenes.pages ?? 0, applause = kind === 'class' ? 1 : 0, of = first + last + pages + applause;
    if (i < first) return { scene: { id: list[i], i, of, page: list[i] === 'copa' ? i - list.indexOf('copa') : 0 }, ms: clocks[list[i]], show: 0 };
    if (pages > 0) return { scene: { id: 'momentos', i, of, page: last }, ms: ms(), show: Math.min(size, mentions.length - shown) };
    return applause && tour.scene?.id !== 'aplauso' ? { scene: { id: 'aplauso', i, of: i + 1, page: 0 }, ms: clocks.aplauso, show: 0 } : null;
  }
  function nextScene(tour, i = (tour.scene?.i ?? -1) + 1) {
    const next = sceneAt(tour, i);
    if (!next) { finish(tour); return; }
    enter(tour, 'ceremony', next.ms);
    tour.scene = next.scene;
    if (next.scene.id === 'momentos') Object.assign(tour.scenes, { shown: tour.scenes.shown + next.show, pages: (tour.scenes.pages ?? 0) + 1 });
    hub.tell(tour);
  }
  /** En clase, sin el profe la ceremonia se para, 3 min como mucho (§9). */
  const hostMissing = (tour, ms) => tour.kind === 'class' && tour.host && !tour.host.left && !tour.host.here && ctx.now() - (tour.host.awayAt ?? 0) < ms;

  function finish(tour) {
    const more = tour.leg.n < tour.leg.of;
    tour.scene = null;
    enter(tour, 'finished', more ? hub.timings.betweenLegsMs : hub.timings.finishedMs);
    if (!more) hub.setPresence(tour, false);
    hub.tell(tour);
  }

  /** «Otro torneo»: mismo código y misma gente, a la espera. */
  function again(tour, pace) {
    if (tour.phase !== 'finished') throw wrongPhase('Eso, cuando acabe este torneo.');
    hub.assertTeacher(tour);
    hub.assertOn(tour.kind);
    renew(tour);
    tour.config = { ...hub.configFrom(tour.kind, hub.ownerOf(tour), { ...tour.config, until: null }, pace ? { pace } : {}) };
    hub.dropSwitchedOff(tour);
    tour.leg = { n: 1, of: PACES[tour.config.pace].legs ?? 1 };          // `used` se queda: las de antes salen las últimas (questions.js)
    hub.setPresence(tour, false);
    remember(tour);
    hub.tellPeople(tour);
    hub.tell(tour);
  }
  function renew(tour) {
    const before = tour.history;
    unschedule(tour);
    for (const [id, person] of [...tour.people]) if (person.left) tour.people.delete(id); else Object.assign(person, freshPerson());
    Object.assign(tour, fresh(), { before, activityAt: ctx.now(), watch: null });
  }
  function secondLeg(tour) {
    if (tour.phase !== 'finished' || tour.leg.n >= tour.leg.of) throw wrongPhase('No hay una segunda parte que empezar.');
    hub.assertTeacher(tour);
    if (hub.peopleOf(tour).filter(({ here }) => here).length < TOURNAMENT_MODE.minPlayers) throw rtError('not_enough_players', 'Para un torneo hacen falta cuatro personas.');
    renew(tour);
    tour.leg = { ...tour.leg, n: tour.leg.n + 1 };
    try { start(tour); } catch (err) { remember(tour); hub.tellSoon(tour); throw err; }                       // se queda en la espera, para cambiar los planetas
  }

  // ───────── a qué hora se acaba (§6.1) ─────────

  /** Minutos por ronda y los de la final con la ceremonia, de minutesOf(). */
  function pace(tour) {
    const size = Math.max(TOURNAMENT_MODE.minPlayers, people(tour)), base = { people: size, questions: tour.plan.questions, difficulty: tour.difficulty, calm: tour.config.calm, short: short(tour), friends: tour.kind === 'friends' };
    const tail = minutesOf({ ...base, roundsLeague: 0, roundsCup: 1 }) * MIN * hub.scale, usual = (minutesOf({ ...base, roundsLeague: 1000, roundsCup: 1 }) * MIN * hub.scale - tail) / 1000;
    // corregido por lo que ha tardado ESTA clase en las rondas ya jugadas
    const own = tour.roundMs.filter((ms) => ms > 0), factor = own.length ? Math.min(1.6, Math.max(0.6, sum(own) / own.length / usual)) : 1;
    return { round: usual * factor, tail };
  }
  /** Cuánto queda, en ms: la ronda en marcha, las que faltan, la final y la ceremonia. Y la Copa Galaxia, si se va a jugar. */
  function remaining(tour, copa = true) {
    const ahead = copa && tour.config.galaxy && !inTeams(tour) && !['ceremony', 'finished'].includes(tour.phase) && whyNotGalaxy(tour) === null;
    const { phase, step, plan } = tour, { round, tail } = pace(tour), spent = tour.roundAt === null ? 0 : ctx.now() - tour.roundAt - tour.pausedMs;
    if (phase === 'finished') return 0;
    if (phase === 'ceremony') return Math.max(0, (tour.dueAt ?? ctx.now()) - ctx.now()) + scenesLeft(tour);
    if (inTeams(tour)) return Math.max(round / 10, galaxyMs(tour) * hub.scale - spent) + ceremonyMs(tour);
    const more = ahead ? galaxyMs(tour) * hub.scale : 0;
    if (step?.kind === 'final') return Math.max(scenesLeft(tour) || round / 2, tail - spent) + more;
    const done = tour.round, inside = ['draw', 'vs', 'pick', 'duels'].includes(phase), total = plan.roundsLeague + plan.roundsCup - 1;
    const closed = tour.cups ? plan.roundsLeague + tour.cupRounds.length + (inside ? 1 : 0) : Math.min(done, plan.roundsLeague);
    return (inside ? Math.max(round / 10, round - spent) : 0) + Math.max(0, total - closed) * round + tail + more;
  }
  function scenesLeft(tour) {
    if (!tour.scenes) return 0;
    const { list, kind, shown } = tour.scenes, { size, ms } = mentionPages(tour), at = tour.scene?.i ?? -1, clocks = hub.timings.ceremony[kind];
    return sum(list.slice(at + 1).map((id) => clocks[id])) + Math.ceil((tour.ending.mentions.length - shown) / size) * ms() + (kind === 'class' && tour.scene?.id !== 'aplauso' ? clocks.aplauso : 0);
  }
  /** Lo que quitaría «Una ronda menos»: una de clasificación sin empezar, o los cuartos. */
  function removable(tour) {
    const { phase, step, plan } = tour;
    if (!plan || ['lobby', 'final', 'ceremony', 'finished', 'fans'].includes(phase) || step?.kind === 'final') return null;
    if (!tour.cups && plan.roundsLeague > Math.max(1, step?.n ?? 0)) return 'league';
    const biggest = tour.cups ? Math.max(...tour.cups.map(({ who }) => who.length)) : Math.ceil(people(tour) / plan.cups);
    return plan.roundsCup > 2 && step?.kind !== 'cup' && biggest <= CUPS.maxForSemis ? 'quarters' : null;
  }
  const canCut = (tour) => !['lobby', 'final', 'ceremony', 'finished'].includes(tour.phase) && tour.step?.kind !== 'final';
  /** Lo que ve el profe en su barra. @param {boolean} [copa] false: sin contar la Copa Galaxia */
  function budget(tour, copa = true) {
    if (tour.phase === 'finished') return { endsAt: null, shorterEndsAt: null };
    if (tour.phase === 'lobby') return { endsAt: ctx.now() + tour.minutes * MIN * hub.scale, shorterEndsAt: null };
    const second = tour.leg.n < tour.leg.of ? { n: 2, of: 2 } : null, size = Math.max(TOURNAMENT_MODE.minPlayers, people(tour));
    const left = remaining(tour, copa), before = left / hub.scale / MIN + BETWEEN_LEGS_MIN;
    const after = second ? (BETWEEN_LEGS_MIN + minutesFor(tour, planFor(tour, size, tour.difficulty, second, null), size, tour.difficulty, second, copa ? before : Infinity)) * MIN * hub.scale : 0;
    const endsAt = Math.round(ctx.now() + left + after);
    return { endsAt, shorterEndsAt: removable(tour) ? Math.round(endsAt - pace(tour).round) : null };
  }
  /** Si no se llega a la hora: una ronda menos o, con el tiempo justo, la Gran Final. Solo se propone. */
  function suggestion(tour) {
    const { until } = tour.config;
    if (until === null || !canCut(tour) || tour.phase === 'lobby') return null;
    if (ctx.now() + pace(tour).tail + hub.timings.hurryMs >= until) return 'final';
    // sin contar la Copa Galaxia: por ella no se propone quitar nada, que es lo primero que se cae (§24.2)
    return tour.phase === 'recap' && removable(tour) && budget(tour, false).endsAt > until ? 'shorter' : tour.suggest === 'shorter' && removable(tour) && budget(tour, false).endsAt > until ? 'shorter' : null;
  }

  // ───────── los mandos (§6.1) ─────────

  /** Pasa a lo siguiente: por reloj o porque lo pide el profe. */
  function due(tour) {
    if (tour.closed || tour.paused) return;
    switch (tour.phase) {
      case 'intro': case 'recap': case 'cups': nextRound(tour); break;
      case 'draw': toVersus(tour); break;
      case 'vs':
        if (tour.step.kind === 'final') openFinal(tour);
        else if (tour.offer) { enter(tour, 'pick', hub.timings.pickMs); hub.tell(tour); } else openDuels(tour);
        break;
      case 'pick': openDuels(tour); break;
      case 'duels': endRound(tour); break;
      case 'fans': finalVersus(tour); break;
      case 'final': closeRound(tour); if (!toTeams(tour)) ceremony(tour); break;
      case 'teams': openGalaxy(tour); break;
      case 'galaxy': ceremony(tour); break;           // sin closeRound: no es una ronda
      case 'ceremony': if (hostMissing(tour, hub.timings.hostGoneMs)) tour.held = true; else nextScene(tour); break;
      case 'finished': hub.closeTour(tour, 'idle'); break;
      default:
    }
  }
  const checkChoices = (tour) => {
    if (tour.paused) return;
    if (tour.phase === 'pick') {
      const playing = tour.duels.flatMap(({ who }) => who).map((id) => tour.people.get(id)).filter((person) => person.here && !person.left);
      if (playing.every(({ picked }) => picked)) schedule(tour, 0);
    }
    if (tour.phase === 'fans' && fansOf(tour).every(({ fan }) => fan)) schedule(tour, 0);
  };
  const DOES = {
    pause: (tour) => stop(tour, 'host'),
    hush: (tour) => stop(tour, 'hush'),
    resume(tour) { if (!tour.paused) throw wrongPhase('El torneo no está en pausa.'); resume(tour); },
    /** `phase`: la que tenía delante quien lo ha pedido. Si ya es otra, el segundo de dos clics seguidos se comería una fase entera. */
    next(tour, { phase = null } = {}) {
      if (['lobby', 'finished'].includes(tour.phase)) throw wrongPhase('Ahora no hay nada que pasar.');
      if (phase !== null && phase !== tour.phase) return;
      resume(tour);
      cutDuels(tour);
      unschedule(tour);
      if (tour.phase === 'ceremony') nextScene(tour); else due(tour);
    },
    shorter(tour) {
      const what = removable(tour);
      if (!what) throw wrongPhase('Ya no se puede quitar ninguna ronda.');
      if (what === 'league') { tour.plan.roundsLeague -= 1; if (tour.step?.kind === 'league') tour.step.of = Math.max(tour.step.n, tour.plan.roundsLeague); } else Object.assign(tour, { noQuarters: true, plan: { ...tour.plan, roundsCup: 2 } });
      tour.suggest = suggestion(tour) === 'final' ? 'final' : null;
    },
    /** «Ir ya a la Gran Final»: con lo jugado, los dos mejores de cada copa. */
    final(tour) {
      if (!canCut(tour)) throw wrongPhase('Ya no se puede ir a la final desde aquí.');
      if (tour.config.galaxy) tour.noGalaxy = 'skip';
      cutHere(tour);
      const ready = idsOf(playable(tour));
      if (ready.length < 2) { ceremony(tour); return; }
      if (!tour.cups) {
        tour.order = rules.orderOf(rng, known(tour).filter(({ id }) => ready.includes(id)));
        tour.cups = rules.makeCups(rng, tour.order);
      }
      tour.cups = rules.cutToFinal(tour.cups, { here: ready, order: tour.order });
      Object.assign(tour.plan, { roundsLeague: Math.min(tour.plan.roundsLeague, Math.max(1, tour.round)), roundsCup: tour.cupRounds.length + 1 });
      toFinal(tour, { fans: false });
    },
    /** «Acabar ya»: sin final ni copas. */
    end(tour) {
      if (['lobby', 'finished'].includes(tour.phase)) { hub.closeTour(tour, 'host_left'); return; }
      if (tour.phase === 'ceremony') { resume(tour); finish(tour); return; }
      const later = inTeams(tour);
      cutHere(tour);
      if (later) tour.galaxy.won = null;               // las copas ya están ganadas: solo se queda sin dar la Copa Galaxia
      else Object.assign(tour, { cups: null, duels: [], crowd: [] });
      ceremony(tour);
    },
    /** Quitar o poner la Copa Galaxia, hasta que acaba la Gran Final. */
    galaxy(tour, { on }) {
      if (!tour.config.galaxy) throw wrongPhase('Este torneo no lleva Copa Galaxia.');
      if (tour.phase === 'lobby') throw wrongPhase('Eso se cambia en «Cambiar el torneo».');
      if (tour.leg.n < tour.leg.of) throw wrongPhase('Eso, en la segunda parte.');
      if (inTeams(tour) || ['ceremony', 'finished'].includes(tour.phase)) throw wrongPhase('Eso ya no se puede cambiar.');
      tour.noGalaxy = on ? null : 'skip';
    },
    leg: (tour) => secondLeg(tour),
    lock(tour, { on }) { tour.locked = on; },
    kick: (tour, { who }) => hub.kick(tour, who),
    until(tour, { at }) {
      if (tour.phase === 'finished' && tour.leg.n >= tour.leg.of) throw wrongPhase('Este torneo ya ha terminado.');
      tour.config = hub.configFrom(tour.kind, hub.ownerOf(tour), { ...tour.config, until: null }, { until: at });
      if (tour.phase === 'lobby') remember(tour);
      tour.suggest = suggestion(tour);
    },
    /** Menciones deprisa: vale desde la página siguiente. */
    fast(tour, { on }) { tour.config = { ...tour.config, slowMentions: !on }; },
  };
  function stop(tour, by) {
    if (['lobby', 'finished'].includes(tour.phase)) throw wrongPhase('Ahora no hay nada que parar.');
    if (tour.paused?.by === 'restart') throw wrongPhase('El torneo ya está en pausa.');
    pause(tour, by);
  }
  /** Corta la ronda en marcha con lo que lleve, y la da por jugada si se había empezado a contestar. */
  function cutHere(tour) {
    resume(tour);
    tour.short = true;
    const playing = tour.phase === 'duels';
    cutDuels(tour);
    unschedule(tour);
    if (playing) closeRound(tour);
    tour.waiting = null;
  }
  function command(tour, what, args) {
    if (tour.kind === 'class') hub.assertTeacher(tour);
    tour.activityAt = ctx.now();
    DOES[what](tour, args);
    if (!tour.closed && hub.unanswered()) hub.tell(tour);
  }

  // ───────── lo que hace cada persona ─────────

  /** Le prepara un desquite o un Cazaluces, si hay y está libre. */
  function offerExtra(tour, person) {
    if (person.left || !isFree(tour, person) || !['duels', 'recap'].includes(tour.phase)) { person.extra = null; return; }
    person.extra = guard(tour, 'nextExtra', () => hub.extras.nextExtra(tour, person)) ?? null;
  }
  function answerExtra(tour, person, id, answer) {
    const { extra } = person;
    if (!isFree(tour, person) || !['duels', 'recap'].includes(tour.phase)) throw wrongPhase('Eso, cuando acabes tu duelo.');
    if (!extra || extra.id !== id) throw rtError('already_answered', 'Esa pregunta ya no está.', 409);
    const { q = null, ...found } = hub.extras.answerExtra(tour, person, id, answer) ?? {};
    if (found.reveal === undefined) throw rtError('already_answered', 'Esa pregunta ya no está.', 409);
    const right = Boolean(found.correct), retry = extra.kind === 'retry', lights = right ? (retry ? SKY.retry : SKY.hunt) : 0;
    if (!retry) tour.sky.possible += SKY.hunt;
    if (right) {
      light(tour, person.id, lights);
      Object.assign(person, { sky: person.sky + lights, extraLights: person.extraLights + lights, retried: person.retried || retry });
      const learned = q?.x ?? found.reveal?.explanation;
      if (learned) rememberHome(person, q ?? { t: null, q: person.home.ask, x: learned }, retry);
    }
    touched(tour, person);
    offerExtra(tour, person);
    hub.moments.pulse(tour);
    return { id, kind: extra.kind, correct: right, reveal: found.reveal, next: hub.views.extraOf(person) };
  }
  function pick(tour, person, pack) {
    if (tour.phase !== 'pick' || !duelOf(tour, person.id)) throw wrongPhase('Ahora no se elige planeta.');
    if (!tour.offer.includes(pack)) throw rtError('validation', 'Ese planeta no sale en esta ronda.', 400, { field: 'pack' });
    const first = !person.picked, rivals = first ? duelOf(tour, person.id).who.map((id) => tour.people.get(id)).filter((one) => one && one !== person && one.conn?.open && !one.left) : [];
    person.picked = pack;
    if (rivals.length) hub.tell(tour, rivals);
    checkChoices(tour);
  }
  function chooseFan(tour, person, { cup, who }) {
    if (tour.phase !== 'fans') throw wrongPhase('Ahora no se elige con quién vas.');
    if (tour.duels.some((duel) => duel.who.includes(person.id))) throw wrongPhase('Juegas una final: a por ella.');
    if (!tour.duels.some((duel) => duel.cup === cup && duel.who.includes(who))) throw rtError('validation', 'Esa persona no juega esa final.', 400, { field: 'who' });
    person.fan = { cup, who };
    checkChoices(tour);
  }
  function guess(tour, person, shape) {
    if (tour.phase !== 'recap') throw wrongPhase('Eso, entre ronda y ronda.');
    if (!person.options?.includes(shape)) throw rtError('validation', 'Ese dibujo no está entre los cuatro.', 400, { field: 'shape' });
    person.guess = shape;
  }
  /** Ha tocado la pantalla. @returns {boolean} si estaba en «¿Sigues ahí?» */
  function touched(tour, person) {
    person.touchedAt = ctx.now();
    if (!person.idle) return false;
    person.idle = false;
    if (tour.waiting) wake(tour);
    return true;
  }
  function here(tour, person) {
    const wasIdle = touched(tour, person), seat = online().seatOfKey(person.key);
    guard(tour, 'touch', () => hub.duels.touch(tour, person));
    if (seat?.room.duel?.t === tour.code) guard(tour, 'afterRosterChange', () => online().engine.afterRosterChange(seat.room));
    if (!wasIdle) return;
    offerExtra(tour, person);
    if (tour.phase === 'teams') { intoTeam(tour, person); hub.tellSoon(tour); }
    joinFinal(tour, person);
    heirs(tour);
    hub.tell(tour, [person]);
    if (tour.host?.conn) hub.tellSoon(tour);
  }
  function ready(tour, person, index) {
    if (!IN_ROOMS.includes(tour.phase) || !duelOf(tour, person.id)) throw wrongPhase('Ahora no estás en un duelo.');
    person.touchedAt = ctx.now();
    hub.duels.readyIn(tour, person, index);
  }

  // ───────── vueltas y vigilancia ─────────

  /** Alguien ha vuelto a su sitio: quizá se estaba esperando por esa persona. */
  function returned(tour, member) {
    if (member.role === 'player' && member.idle) member.idle = false;
    if (['vs', 'pick'].includes(tour.phase)) for (const duel of tour.duels) duel.gone = duel.gone.filter((id) => id !== member.id);      // se fue y ha vuelto antes de empezar: es su duelo
    if (tour.phase === 'teams' && member.role === 'player') { intoTeam(tour, member); hub.tellSoon(tour); }
    if (tour.restart) hub.restart.returned(tour);
    if (member.role === 'host' && tour.held && !tour.paused) { tour.held = false; nextScene(tour); }
    if (tour.waiting && !tour.paused) wake(tour);
    if (member.role === 'player' && !member.extra) offerExtra(tour, member);
  }
  /** Se vuelve a mirar si hay con quién jugar; un momento después, para no salir con dos cuando vuelve la clase entera. */
  function wake(tour) {
    tour.wake ??= hub.later(Math.min(hub.timings.vsMs / 4, 1_500), () => { tour.wake = null; if (tour.waiting && !tour.paused) goOn(tour); }, tour);
  }
  function goOn(tour) {
    const { then } = tour.waiting;
    if (then === 'toVersus') toVersus(tour);
    else if (then === 'toFinal') toFinal(tour, { fans: false });
    else if (then === 'finalVersus') finalVersus(tour);
    else nextRound(tour);
  }

  /** Cierra un torneo pagando lo jugado: se ha ido todo el mundo, se borra la cuenta del profe o se apaga sin poder guardar. */
  function abandon(tour, reason = 'empty') {
    if (tour.closed) return;
    if (!['lobby', 'ceremony', 'finished'].includes(tour.phase)) {
      guard(tour, 'abandon', () => {
        resume(tour);
        const playing = ['duels', 'final'].includes(tour.phase);
        cutDuels(tour);
        unschedule(tour);
        if (playing) closeRound(tour);
        if (tour.finals) tour.duels = tour.finals;
        settle(tour);
      });
    }
    hub.closeTour(tour, reason);
  }

  /** Cada 5 s. Nada de aquí hace falta si todo va bien, salvo lo que depende de que alguien NO haga algo. */
  function tick(tour) {
    if (tour.closed) return;
    const now = ctx.now(), { phase } = tour, clocks = hub.timings;
    if (hub.membersOf(tour).some((member) => member.here)) tour.emptyAt = null;
    else {
      tour.emptyAt ??= now;
      if (phase !== 'finished' && now - tour.emptyAt >= clocks.emptyMs) { abandon(tour, 'empty'); return; }
    }
    if (phase === 'lobby') { if (now - tour.activityAt >= clocks.lobbyIdleMs) hub.closeTour(tour, 'idle'); return; }
    if (tour.paused) {
      if (now - tour.paused.at >= clocks.pauseMaxMs) abandon(tour, 'idle');
      else if (tour.restart) hub.restart.returned(tour);
      return;
    }
    if (phase === 'intro' && !tour.waiting && tour.dueAt === null && (tour.host?.left || (tour.host && !tour.host.here && now - (tour.host.awayAt ?? 0) >= clocks.introHostGoneMs))) { nextRound(tour); return; }
    if (tour.held) { if (!hostMissing(tour, clocks.hostGoneMs)) { tour.held = false; nextScene(tour); } return; }
    if (tour.waiting) {
      if (now - tour.waiting.since >= clocks.emptyMs) { cutHere(tour); ceremony(tour); } else if (playable(tour).length >= 2) goOn(tour);
      return;
    }
    if (tour.dueAt === null && !tour.timer) {
      if (IN_ROOMS.includes(phase)) { if (tour.duels.every(({ id, over }) => over || !roomOf(tour, id))) loseDuels(tour); return; }
      if (TIMED.has(phase) || phase === 'ceremony' || phase === 'finished') {
        ctx.log.warn(`torneo ${tour.code}: la fase «${phase}» no tenía quien la acabara; se sigue`);
        due(tour);
        return;
      }
    }
    if (tour.host?.conn && tour.config.until !== null) {
      const next = suggestion(tour);
      if (next !== tour.suggest) { tour.suggest = next; hub.tell(tour, [tour.host]); }
    }
  }

  return {
    fresh, freshPerson, guard, remember, start, again, abandon, tick, pause, resume, due, command, budget, galaxyNow, present, playable, duelOf, isFree, roomOf, returned, outOfDuel, joinFinal, heirs, watchFinal, learnSeats,
    onScored, onTie, onOver, onWatch, pick, chooseFan, guess, here, ready, answerExtra, loseDuels,
  };
}
