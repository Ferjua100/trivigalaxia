// Modo torneo · LOS DUELOS (docs/TORNEO.md §4.1, §4.6, §4.7, §5.2 y §18.3): abre las salas `duel` con online.openDuel(), lleva las luces, el Puente y los
// desempates, dice a quién se espera, y avisa al torneo de cada pregunta (hub.onScored) y al acabar (hub.onOver). Pone sus funciones en online.duels.
//
// De `tour` lee code, kind, config (calm, crowd), difficulty, ownLevel, plan.questions, step.kind y people Map 't4' → { id, key, name, conn, grade, picked, equipped }.
// Escribe en `tour.live` lo de los duelos sin acabar, que se guarda con el torneo: si tras una actualización falta la sala, el duelo se cierra con esto.
//   live[id]         { view, list: [puesto], spare: [puesto], log: { t4: [respuesta] }, rewards: { t4 }, cup, asked }
//   respuesta        { index, order, answer, correct, ms, blank, extra }      answer en las posiciones servidas; extra: era de desempate
// Lo que se sabe de un duelo mientras se juega está en `room.duel.view` (JSON; de ahí sale lo que ve cada persona, duel-view.js):
//   seats { p1: 't4' }   rule, special, passes, questions   n: preguntas corregidas, sin desempates   marks { p1: [1, 0] }   ms { p1: 8120 }
//   ready { index, who }   touched { p1: última pregunta en que tocó }   blanks { p1: seguidas en blanco y sin tocar }   idle ['p1']   active ['p1']: ha hecho algo
//   ties [{ p1: { ok, ms } }]   tie, owners, bridge, finals [{ cup, who, passes }], crowd { lights, bar }, won   seed   pictures   faces (de los invitados)
//   grand { right, asked }: respuestas de la grada
import { CALM, CROWD, IDLE, SECONDS, SKY, SPECIALS } from '../../../shared/torneo/online.js';
import { bridgeGoal, duelRank, lightsOf, linesOf } from '../../../shared/torneo/reglas.js';
import { createRng } from '../../lib/rng.js';
import { questionsIn } from '../lib/engine.js';
import { viewOf } from './duel-view.js';

const FINAL_ID = 'gf';
/** Con menos gente en la grada no se dice cuántas luces enciende: se sabría quién ha fallado. */
const CROWD_NUMBER_FROM = 6;
const sum = (list) => list.reduce((a, b) => a + b, 0);

export function createDuels(hub) {
  const { ctx } = hub;
  const online = () => ctx.services.online;
  const liveOf = (tour) => (tour.live ??= {});
  const tourOf = (room) => hub.rooms.get(room.duel.t) ?? null;
  const roomsOf = (tour) => [...online().rooms.values()].filter((room) => room.duel?.t === tour.code && !room.closed);
  const roomOf = (tour, id) => roomsOf(tour).find((room) => room.duel.id === id) ?? null;
  const playing = (room) => !room.closed && !['finished', 'closed'].includes(room.phase);
  const isFinal = (view) => view.finals !== null;

  /** El sitio de esa persona en un duelo en marcha, o null. */
  function seatOf(tour, person) {
    for (const room of roomsOf(tour)) {
      const pid = Object.keys(room.duel.view.seats).find((id) => room.duel.view.seats[id] === person.id), member = room.players.get(pid);
      if (member && !member.left && playing(room)) return { room, member, view: room.duel.view };
    }
    return null;
  }

  // ───────── abrir ─────────

  const seatFor = (person) => ({ key: person.key, user: hub.userOf(person), guestName: person.name, conn: person.conn ?? null });
  /** El nivel con el que va el reloj: el más bajo de quienes juegan (§5.5). */
  const levelFor = (tour, who) => (tour.ownLevel ? Math.min(...who.map((id) => hub.questions.levelOf(tour, tour.people.get(id)))) : tour.difficulty);
  /** Un puesto → la entrada de la lista del motor: una pregunta, o la de cada cual. */
  const entryOf = (tour, slot, seats) => (slot.by ? { by: Object.fromEntries(Object.entries(seats).map(([pid, id]) => [pid, hub.questions.forPerson(tour, slot, tour.people.get(id))])) } : slot.q);

  function timingsFor(level, final) {
    const { duel } = hub.timings;
    return { countdownMs: duel.countdownMs, revealMs: (final ? duel.finalRevealMs : duel.revealMs)[level], scoreboardMs: duel.scoreboardMs, nobodyMs: Math.max(1, Math.round(IDLE.nobodyMs * (hub.scale ?? 1))) };
  }

  /** Abre un duelo. @param {{ id: string, who: string[], cup?: string|null }} duel @param {object} rules lo de `view` que cambia de uno a otro */
  function open(tour, { id, who, cup = null }, round, at, rules) {
    const { questions } = tour.plan, { list, spare, owners } = hub.questions.forDuel(tour, round, { at, who, questions });
    const people = who.map((one) => tour.people.get(one)), seats = Object.fromEntries(who.map((one, i) => [`p${i + 1}`, one])), pidOf = (one) => `p${who.indexOf(one) + 1}`, level = levelFor(tour, who), blank = (value) => Object.fromEntries(Object.keys(seats).map((pid) => [pid, value()]));
    const view = {
      rule: 'league', special: null, passes: 1, questions, seats, n: 0, marks: blank(() => []), ms: blank(() => 0), ready: { index: -1, who: [] }, touched: blank(() => -1), blanks: blank(() => 0), idle: [], active: [],
      ties: [], tie: null, bridge: null, crowd: null, won: null, seed: Math.floor(hub.rng() * 1e9), grand: { right: 0, asked: 0 },
      faces: Object.fromEntries(people.flatMap((person, i) => (person.userId === null || person.userId === undefined ? [[`p${i + 1}`, person.equipped ?? null]] : []))),
      ...rules, owners: owners && owners.map((one) => one && pidOf(one)), finals: rules.finals?.map((one) => ({ ...one, who: one.who.map(pidOf) })) ?? null,
      pictures: [],
    };
    if (view.special === 'puente') view.bridge = { planks: 0, goal: bridgeGoal(who.length, questions) };
    else if (spare.length) view.pictures = [...new Set(questionsIn(entryOf(tour, spare[0], seats)).flatMap((q) => ctx.services.images.preload(q)))]; // si hay desempate, su dibujo ya está
    // La respuesta de alguien que llega a la Gran Final se apunta igual que las demás: `asked` guarda las preguntas de cada puesto.
    liveOf(tour)[id] = { view, list, spare, log: Object.fromEntries(who.map((one) => [one, []])), rewards: {}, cup, asked: [...list] };
    const room = online().openDuel({
      duel: { t: tour.code, id, timings: timingsFor(level, isFinal(view)), view }, difficulty: level, people: people.map(seatFor), questions: list.map((slot) => entryOf(tour, slot, seats)),
      config: { seconds: Math.round(SECONDS[level] * (tour.config.calm ? CALM : 1)), emotes: tour.kind === 'friends', packIds: tour.config.packIds },
    });
    room.duel.level = level;
    return room;
  }
  /** Si un duelo no se puede abrir, se cierra sin jugar y los demás siguen. */
  function tryOpen(tour, duel, ...rest) {
    try { return open(tour, duel, ...rest); } catch (err) {
      ctx.log.error(`torneo ${tour.code}: no se ha podido abrir el duelo ${duel.id}:`, err);
      const { questions } = tour.plan;
      liveOf(tour)[duel.id] ??= { view: { rule: 'league', special: null, passes: 1, questions, seats: Object.fromEntries(duel.who.map((one, i) => [`p${i + 1}`, one])), n: 0, marks: {}, ms: {}, idle: [], active: [], ties: [], tie: null, bridge: null, won: null, seed: 1, grand: { right: 0, asked: 0 }, ...rest[2], finals: rest[2].finals?.map((one) => ({ ...one, who: one.who.map((id) => `p${duel.who.indexOf(id) + 1}`) })) ?? null }, list: [], spare: [], asked: [], log: {}, rewards: {}, cup: duel.cup ?? null };
      hub.later?.(0, () => conclude(tour, duel.id, roomOf(tour, duel.id)), tour);
      return null;
    }
  }

  /** Abre los duelos de una ronda. @param {{ duels: object[], special: string|null, questions: object }} o questions: lo que dio questions.forRound() */
  function openRound(tour, { duels, special = null, questions }) {
    tour.live = {};
    const league = tour.step?.kind !== 'cup';
    duels.forEach((duel, i) => tryOpen(tour, duel, questions, i, { rule: league ? 'league' : duel.cup ? 'cup' : 'light', special: league && SPECIALS.includes(special) ? special : null, passes: duel.passes }));
  }
  /** Abre la Gran Final: una sola sala con las finales y la grada. */
  function openFinal(tour, { finals, crowd = [], questions }) {
    tour.live = {};
    tryOpen(tour, { id: FINAL_ID, who: [...finals.flatMap(({ who }) => who), ...crowd] }, questions, 0, { rule: 'final', passes: 1, finals: finals.map(({ cup, who }) => ({ cup, who, passes: 1 })) });
  }

  // ───────── a quién se espera (§4.1, 6) ─────────

  /** Está: conectada, sin haberse ido, y contesta o toca. */
  const isHere = (view, member) => Boolean(member) && member.connected && !member.left && !view.idle.includes(member.id);
  /** Ha tocado la pantalla en esta pregunta. @returns {boolean} si había dejado de esperársela */
  function wakeUp(room, member) {
    const { view } = room.duel, idle = view.idle.includes(member.id);
    view.touched[member.id] = room.match?.index ?? -1;
    view.blanks[member.id] = 0;
    if (!view.active.includes(member.id)) view.active.push(member.id);
    if (idle) view.idle = view.idle.filter((id) => id !== member.id);
    return idle;
  }
  function touch(tour, person) {
    const seat = seatOf(tour, person);
    if (!seat || !wakeUp(seat.room, seat.member)) return false;
    online().engine.afterRosterChange(seat.room); // esa misma pregunta vuelve a esperarla
    online().broadcastRoom(seat.room);
    return true;
  }

  // ───────── quién pasa ─────────

  /** Por orden de asiento: el orden en que alguien va en una lista no puede contar quién iba por delante. */
  const bySeat = (view, pids) => Object.keys(view.seats).filter((pid) => pids.includes(pid));
  /** Los duelos de una sala: uno o, en la Gran Final, uno por copa. */
  const matchesOf = (view) => view.finals ?? [{ cup: null, who: Object.keys(view.seats), passes: view.passes }];
  /** @param {object|null} room null: ya no hay sala @param {boolean} over no se va a preguntar más */
  const rankOf = (view, { who, passes }, i, room, over) => duelRank({
    people: who.map((id) => ({ id, marks: view.marks[id] ?? [], ms: view.ms[id] ?? 0, out: !isHere(view, room?.players.get(id)) })), questions: view.questions, passes, ties: view.ties, r: createRng(view.seed + i), over,
  });

  // ───────── ganchos del motor ─────────

  function scored(room, round, results) {
    const tour = tourOf(room), { view, timings, level } = room.duel, live = tour && liveOf(tour)[room.duel.id];
    if (!live) return;
    live.view = view;
    const { index } = round, normal = index < view.questions, by = new Map(results.map((result) => [result.playerId, result])), final = isFinal(view), base = timingsFor(level ?? tour.difficulty, final), lit = {}, tie = {};
    for (const [pid, id] of Object.entries(view.seats)) {
      const result = by.get(pid), member = room.players.get(pid), right = Boolean(result?.correct), ms = result?.answered ? result.ms : round.durationMs;
      if (normal) {
        const marks = (view.marks[pid] ??= []);
        while (marks.length < index) marks.push(0); // ha entrado a mitad
        marks[index] = right ? 1 : 0;
        view.ms[pid] = (view.ms[pid] ?? 0) + ms;
        if (right) lit[id] = index === view.questions - 1 ? 2 : 1;
      } else tie[pid] = { ok: right, ms };
      if (result) {
        const own = round.by?.[pid] ?? (round.by ? Object.values(round.by)[0] : round);
        (live.log[id] ??= []).push({ index, order: own.key.order, answer: member?.round?.answer ?? null, correct: right, ms, blank: !result.answered, extra: !normal });
        if (result.answered) wakeUp(room, member);
        else if (member?.connected && view.touched[pid] !== index) { view.blanks[pid] = (view.blanks[pid] ?? 0) + 1; if (view.blanks[pid] >= IDLE.blanksToStopWaiting && !view.idle.includes(pid)) view.idle.push(pid); } else view.blanks[pid] = 0;
      }
      if (member) live.rewards[id] = member.eventRewards;
    }
    if (normal) view.n = index + 1; else view.ties.push(tie);
    view.ready = { index: -1, who: [] };
    if (view.bridge) view.bridge.planks = sum(Object.values(view.marks).map((marks) => lightsOf(marks, view.questions)));
    if (final) view.crowd = normal ? crowdOf(view, by, index) : null;
    const eclipse = view.special === 'eclipse' && index === view.questions - 1;
    Object.assign(timings, base, { revealMs: eclipse ? hub.timings.duel.eclipseRevealMs : index >= view.questions - 1 ? hub.timings.duel.lastRevealMs : base.revealMs });
    if (normal) hub.onScored?.(tour, room.duel.id, { n: view.n, lit: Object.keys(lit), lights: lit, open: view.n === view.questions - 1 && !view.bridge && matchesOf(view).some((match) => stillOpen(view, match)) });
  }
  /** ¿Puede cambiar aún quién pasa, o quedar en empate, con la última? */
  function stillOpen(view, { who, passes }) {
    const line = who.map((id) => lightsOf(view.marks[id] ?? [], view.questions)).sort((a, b) => b - a);
    return line.length > passes && line[passes - 1] - line[passes] <= 2;
  }
  /** Lo que enciende la grada en esta pregunta, y cómo va su meta en toda la final (§4.6). */
  function crowdOf(view, by, index) {
    const finalists = view.finals.flatMap(({ who }) => who), crowd = Object.keys(view.seats).filter((id) => !finalists.includes(id));
    if (!crowd.length) return null;
    const answered = crowd.filter((id) => by.get(id)?.answered), right = answered.filter((id) => by.get(id).correct).length, { grand } = view;
    grand.asked += answered.length; grand.right += right;
    return { lights: crowd.length < CROWD_NUMBER_FROM ? null : right * (index === view.questions - 1 ? 2 : 1) * SKY.crowdWeight, bar: grand.asked ? Math.min(1, Math.round((grand.right / grand.asked / CROWD.goal) * 100) / 100) : 0 };
  }

  /** Tras la última: otra corta si alguien sigue empatado y está. En el Puente, no. */
  function extra(room) {
    const tour = tourOf(room), { view, timings } = room.duel, live = tour && liveOf(tour)[room.duel.id];
    if (!live || view.bridge || !live.spare.length) return null;
    const tied = bySeat(view, matchesOf(view).flatMap((match, i) => rankOf(view, match, i, room, false).needsTie ?? []));
    if (!tied.length) return null;
    const slot = live.spare.shift();
    live.asked[room.match.index + 1] = slot;
    view.tie = { n: view.ties.length + 1, who: tied };
    timings.scoreboardMs = hub.timings.duel.tiePosterMs; // «¡Empate!»
    hub.onTie?.(tour, room.duel.id, tied.map((pid) => view.seats[pid]));
    return entryOf(tour, slot, view.seats);
  }

  function finished(room) {
    const tour = tourOf(room);
    if (tour) conclude(tour, room.duel.id, room); // sin torneo (se está recuperando), lo cierra recover()
  }

  /** Cierra un duelo con las luces que haya: se lo dice a quienes juegan, al torneo y, después, cierra la sala. Una sola vez. */
  function conclude(tour, id, room) {
    const live = liveOf(tour)[id];
    if (live) {
      delete tour.live[id];
      const view = room?.duel.view ?? live.view, name = (pid) => view.seats[pid], names = (pids) => pids.map(name), matches = matchesOf(view);
      const ends = matches.map((match, i) => { const { won, tied, comeback, coin } = view.bridge ? bridgeEnd(view, match) : rankOf(view, match, i, room, true); return { ...match, won: bySeat(view, won), tied: bySeat(view, tied), comeback: bySeat(view, comeback), coin }; });
      view.won = ends.flatMap(({ won }) => won);
      const coin = ends.some((end) => end.coin);
      if (coin) view.tie = { ...(view.tie ?? { n: view.ties.length, who: ends.filter((end) => end.coin).flatMap(({ tied }) => tied) }), coin: true };
      if (room && !room.closed) online().broadcastRoom(room);
      const who = Object.values(view.seats), marks = Object.fromEntries(Object.entries(view.seats).map(([pid, one]) => [one, [...(view.marks[pid] ?? [])]])), answers = answersOf(tour, live, who);
      const finals = isFinal(view) ? ends.map((end) => ({ cup: end.cup, who: names(end.who), won: names(end.won), passes: end.passes, tie: tieOf(view, end), tied: names(end.tied), comeback: names(end.comeback) })) : null, asked = view.grand.asked;
      const base = { id, rule: view.rule, special: view.special, cup: live.cup, passes: view.passes, questions: view.questions, who, marks, won: names(view.won) };
      const silent = Object.entries(view.seats).filter(([pid]) => view.n > 0 && !view.active.includes(pid) && room?.players.get(pid)?.connected).map(([, one]) => one);
      for (const one of who) if (tour.people.has(one)) hub.extras?.missed?.(tour, tour.people.get(one), answers[one]);
      try {
        hub.onOver?.(tour, id, {
          ...base, lights: Object.fromEntries(Object.entries(marks).map(([one, own]) => [one, lightsOf(own, view.questions)])), lines: linesOf(base),
          tie: ends.some((end) => tieOf(view, end)), tied: names(ends.flatMap(({ tied }) => tied)), comeback: names(ends.flatMap(({ comeback }) => comeback)), coin, bridge: view.bridge && { ...view.bridge },
          answers: Object.fromEntries(Object.entries(answers).map(([one, lines]) => [one, lines.map(({ q, ...line }) => line)])), eventRewards: live.rewards, silent, finals,
          ...(finals && { crowdGoal: asked > 0 && view.grand.right / asked >= CROWD.goal }),
        });
      } catch (err) { ctx.log.error(`torneo ${tour.code}: fallo al acabar el duelo ${id}:`, err); }
    }
    if (room && !room.closed) online().closeRoom(room, 'duel_over');
  }
  /** ¿Lo ha decidido un desempate? */
  const tieOf = (view, { tied }) => view.ties.length > 0 && tied.length > 0;
  const bridgeEnd = (view, { who }) => ({ won: view.bridge.planks >= view.bridge.goal ? [...who] : [], tied: [], comeback: [], coin: false });
  /** Lo que ha contestado cada persona. Las de desempate no: ni dan luces ni se pagan. */
  const answersOf = (tour, live, who) => Object.fromEntries(who.map((id) => [id, (live.log[id] ?? []).filter((line) => !line.extra).map(({ extra: _tie, ...line }) => {
    const q = live.asked[line.index] ? hub.questions.forPerson(tour, live.asked[line.index], tour.people.get(id)) : null;
    return { ...line, q, id: q?.id ?? null, pack: q?.packId ?? null, type: q?.t ?? null, difficulty: q?.d ?? tour.difficulty, long: Boolean(q) && !['multiple', 'truefalse'].includes(q.t) };
  })]));

  // ───────── lo que manda el torneo ─────────

  /** Acaba un duelo ya, con las luces que tenga. */
  function closeDuel(tour, id) {
    const room = roomOf(tour, id);
    if (room && playing(room) && room.match) online().results.finish(room, 'opponents_left');
    if (liveOf(tour)[id] || (room && !room.closed)) conclude(tour, id, room);
  }
  function closeAll(tour) { for (const id of new Set([...Object.keys(liveOf(tour)), ...roomsOf(tour).map((room) => room.duel.id)])) closeDuel(tour, id); }

  function pauseAll(tour, by = 'host') { for (const room of roomsOf(tour)) if (online().engine.pause(room, by)) online().broadcastRoom(room); }
  function resumeAll(tour) {
    for (const room of roomsOf(tour)) {
      if (!online().engine.resume(room)) continue;
      online().broadcastRoom(room);
      checkReady(room); // quizá ya habían dado todos a «¡Listo!»
    }
  }

  /** Vuelve a sentar a alguien en su duelo con esa conexión, y le manda cómo va. */
  function rebind(tour, person, conn) {
    const seat = seatOf(tour, person);
    if (!seat || !conn?.open) return false;
    const { room, member } = seat, same = member.conn === conn && member.connected;
    if (member.key !== conn.key) online().rekeyDuel(member.key, conn.key, conn); else if (!same) online().bind(room, member, conn);
    if (wakeUp(room, member)) online().engine.afterRosterChange(room);
    if (same) online().sendSnapshot(room, member); else online().broadcastRoom(room);
    return true;
  }
  /** Cambia su identidad en el duelo: ha vuelto desde otro ordenador. */
  function rekey(tour, person, key, conn = null) {
    const seat = seatOf(tour, person);
    return Boolean(seat) && seat.member.key !== key && online().rekeyDuel(seat.member.key, key, conn);
  }

  /** «¡Listo!». En la última y en la Gran Final no lo hay. @returns {boolean} si ha valido */
  function readyIn(tour, person, index) {
    const seat = seatOf(tour, person);
    if (!seat) return false;
    const { room, member, view } = seat;
    if (room.phase !== 'reveal' || room.paused || room.match.index !== index || index >= view.questions - 1 || isFinal(view)) return false;
    wakeUp(room, member);
    if (view.ready.index !== index) view.ready = { index, who: [] };
    if (view.ready.who.includes(member.id)) return true;
    view.ready.who.push(member.id);
    online().broadcastRoom(room);
    checkReady(room);
    return true;
  }
  /** Con todos los que están, y pasados tres segundos, la corrección acaba. */
  function checkReady(room) {
    const { view } = room.duel, index = room.match?.index;
    if (room.phase !== 'reveal' || room.paused || room.closed || view.ready.index !== index) return;
    const here = [...room.players.values()].filter((member) => isHere(view, member));
    if (!here.length || !here.every(({ id }) => view.ready.who.includes(id))) return;
    const wait = room.phaseStartedAt + hub.timings.duel.revealMinMs - ctx.now();
    if (wait <= 0) online().engine.endReveal(room); else online().later(wait, () => checkReady(room), room);
  }

  /** Entra con la grada en la Gran Final ya empezada: contesta desde la pregunta siguiente. @returns {boolean} false: ya no queda ninguna, o no hay final */
  function joinFinal(tour, person) {
    const room = roomOf(tour, FINAL_ID);
    if (!room || !playing(room) || !person.conn?.open) return false;
    if (seatOf(tour, person)) return rebind(tour, person, person.conn);
    const { view } = room.duel, live = liveOf(tour)[FINAL_ID];
    if (!live || view.tie || (room.phase !== 'countdown' && room.match.index >= view.questions - 1)) return false;
    const pid = `p${room.nextNumber}`; // joinDuel ya le manda la instantánea: antes hay que saber quién es
    Object.assign(view, { seats: { ...view.seats, [pid]: person.id }, marks: { ...view.marks, [pid]: [] }, ms: { ...view.ms, [pid]: 0 }, touched: { ...view.touched, [pid]: -1 }, blanks: { ...view.blanks, [pid]: 0 } });
    if (person.userId === null || person.userId === undefined) view.faces[pid] = person.equipped ?? null;
    // a su nivel también desde aquí: las que quedan
    room.match.questions.forEach((entry, i) => { if (i > room.match.index && entry.by && live.asked[i]) entry.by[pid] = hub.questions.forPerson(tour, live.asked[i], person); });
    live.log[person.id] ??= [];
    try { online().joinDuel(room, seatFor(person)); } catch (err) {
      for (const part of [view.seats, view.marks, view.ms, view.touched, view.blanks, view.faces]) delete part[pid];
      throw err;
    }
    online().broadcastRoom(room);
    return true;
  }

  /** Se va, o la sacan: su duelo sigue y acaba con las luces que tenía. */
  function leave(tour, person, reason = 'left') {
    const seat = seatOf(tour, person);
    if (seat) online().leave(seat.room, seat.member, reason);
    return Boolean(seat);
  }

  /** Tras una actualización, con los duelos ya en memoria y el torneo en su sitio: junta cada uno con lo suyo y cierra los que falten o hayan vuelto acabados (§9.1). */
  function recover(tour) {
    for (const room of roomsOf(tour)) { const live = liveOf(tour)[room.duel.id]; if (live) live.view = room.duel.view; else online().closeRoom(room, 'duel_over'); }
    for (const id of Object.keys(liveOf(tour))) { const room = roomOf(tour, id); if (!room || !playing(room)) conclude(tour, id, room); }
  }
  /** Lo que pinta `you.duel` de una persona: { id, code, seats }, o null. */
  function seatIn(tour, person) { const seat = seatOf(tour, person); return seat && { id: seat.room.duel.id, code: seat.room.code, seats: { ...seat.view.seats } }; }

  if (ctx.services?.online) Object.assign(ctx.services.online.duels, {
    scored, extra, finished, view: viewOf,
    waits: (room, player) => !room.duel.view?.idle?.includes(player.id),
    sent(room, view) { const tour = tourOf(room); if (tour && isFinal(room.duel.view)) hub.onWatch?.(tour, view.room); },
  });

  return { openRound, openFinal, closeDuel, closeAll, pauseAll, resumeAll, rebind, rekey, readyIn, touch, joinFinal, leave, recover, seatIn, viewOf };
}
