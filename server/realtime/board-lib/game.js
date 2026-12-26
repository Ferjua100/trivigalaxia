// «El Gran Viaje» en línea · LA PARTIDA: qué fase toca, sus relojes y lo que hace cada mensaje (docs/TABLERO-ONLINE.md §3 y §5).
// Las cuentas son de turn.js y round.js (puras); aquí se aplican, se pone el reloj con hub.later() y se avisa con hub.broadcastRoom().
// La ballena está en whale.js y la fase de minijuego en mini.js: usan enter(), newRound() y lo demás de aquí.
//
// Regla de oro: primero se calcula TODO lo que va a pasar hasta la próxima decisión de alguien, se guarda en la sala y se manda junto
// (`game.events`); el reloj de la fase empieza cuando las pantallas han tenido tiempo de animarlo (animMs()).
//
//   start(room)                         «¡Despegar!»: pasa a elegir mapa (room.phase 'map') o, si es fijo, a presentarlo
//   vote(room, member, mapId) · skip(room)          votar mapa · quien creó la sala pasa la presentación
//   act(room, member, action, msg)      un mensaje de partida (`action`: clave de C2S). Comprueba `seq`, la fase (GAME_PHASES) y de quién es el turno
//   again(room)                         «Otra»: a la espera con la misma configuración
//   memberDropped(room, member)         se le ha caído la conexión · memberAway: se le ha acabado el tiempo para volver
//   memberBack(room, member) · memberLeft(room, member)
//   pause(room, now) · unpause(room)    para la actualización del servidor (restart.js) · rearm(room): sus relojes, al recuperarla
//
// Un solo reloj por sala (room.timer): al sonar, expire() mira en qué fase está. Congelar (freeze) es apuntar la hora y quitarlo;
// descongelar (thaw), correr todos los plazos lo que haya durado.
import { MAPS } from '../../../shared/tablero/mapas/datos.js';
import { drawHops, resolveChoice, resolveVote } from '../../../shared/tablero/eleccion-reglas.js';
import { BOARD_ERRORS, BOARD_MODE, BOARD_POINTS, BOARD_TIMES, C2S, GAME_PHASES, S2C, animMs, mergeConfig } from '../../../shared/tablero/online.js';
import { isNewFormat } from '../../../shared/formats.js';
import { isHands } from '../../../shared/hands.js';
import { errors } from '../../lib/errors.js';
import { isTap } from '../../services/maps.js';
import { rtError } from '../lib/config.js';
import { rankEnded } from '../lib/emotes.js';
import { createMini } from './mini.js';
import * as R from './round.js';
import * as T from './turn.js';
import { activePlayers } from './views.js';
import { createWhale } from './whale.js';

const MAP_IDS = MAPS.map((map) => map.id);
/** Fases en las que solo elige quien juega: si se le cae la conexión, el reloj le espera. */
const CHOICES = new Set(['turno', 'numero', 'destino', 'palanca', 'planeta']);
const ANSWERS = new Set(['pregunta', 'ballena-pregunta', 'ballena-segunda']);
export const newStats = () => ({ whaleRides: 0, trainRides: 0, orbitRides: 0, worms: 0, comets: 0, itemsUsed: 0, secondRight: 0, othersRight: 0, guesses: 0, steps: 0, answered: 0, asked: 0, right: 0, streak: 0, maxStreak: 0 });

export function createGame(hub) {
  const { ctx } = hub;
  const rnd = () => hub.rng();
  const ctxGame = (room) => ({ game: room.game, spec: R.specFor(room.game) });
  const memberOf = (room, id) => room.players.get(id);
  const pawnOf = (room, member) => room.game.players.find((p) => p.id === member.id);
  const actorOf = (room) => (room.game.turn === null ? null : memberOf(room, room.game.players[room.game.turn].id));
  const isIn = (pawn) => !pawn.away && !pawn.gone;
  /** ¿Se le espera? Conectado, o se le acaba de caer la conexión. Quien descansa o se ha ido, no. */
  const waitedFor = (room, member) => isIn(pawnOf(room, member)) && (member.connected || ctx.now() - member.disconnectedAt < hub.timings.disconnectHoldMs);

  // ───────── relojes ─────────

  const arm = (room, ms) => { room.timer?.cancel(); room.timer = hub.later(ms, () => ring(room), room); };
  /** Suena el reloj. Si algo falla al seguir, se apunta y se pasa al turno (o a la ronda) siguiente: una partida nunca se queda colgada. */
  function ring(room) {
    try { expire(room); } catch (err) {
      ctx.log.error(`El Gran Viaje: fallo al acabar una fase en la sala ${room.code}:`, err);
      if (room.phase !== 'playing' || room.halted) return;
      mini.stop(room);
      room.game.now = null;
      if (room.game.phase.startsWith('ballena-') || room.game.phase.startsWith('mini-')) newRound(room, []); else nextTurn(room, []);
    }
  }
  /** Empieza una fase: lo que ha pasado (`events`), lo que dura y su reloj. Manda la instantánea. */
  function enter(room, phase, { ms = hub.timings[`${phase}Ms`], events = [], stop = false } = {}) {
    const { game, events: all } = R.told(room.game, [...room.pending.splice(0), ...events]);
    room.game = game;
    noteEvents(room, all);
    const lead = Math.min(hub.timings.animMaxMs, animMs(all)) * hub.timings.animScale;
    Object.assign(game, { phase, ms: Math.round(ms), seq: game.seq + 1, events: all, endsAt: Math.round(ctx.now() + lead + ms) });
    room.held = null;
    room.touchedAt = ctx.now();
    if (ANSWERS.has(phase)) game.question.startsAt = game.endsAt - game.ms;
    arm(room, lead + ms + (ANSWERS.has(phase) ? hub.timings.graceMs : 0));
    holdForActor(room);
    if (stop || !activePlayers(room).some((member) => member.connected)) freeze(room);
    hub.broadcastRoom(room);
  }
  /** Las cuentas de las menciones salen de los propios sucesos: así dicen siempre lo que se ha visto. */
  function noteEvents(room, events) {
    const add = (index, stat, by = 1) => { const member = memberOf(room, room.game.players[index].id); if (member) member.stats[stat] += by; };
    for (const event of events) {
      if (event.t === 'mueve') add(event.player, 'steps', event.path.length);
      if (event.t === 'remolino') add(event.player, 'worms');
      if (event.t === 'cometa') add(event.player, 'comets');
      if (event.t === 'objeto') add(event.player, 'itemsUsed');
      for (const index of event.guessed ?? []) add(index, 'guesses');
      const ride = { tren: 'trainRides', giro: 'orbitRides', ballena: 'whaleRides' }[event.t];
      if (ride) for (const move of event.moves) if (event.t === 'tren' || move.moved) add(move.player, ride);
    }
  }
  /**
   * A quien juega y no está se le espera: el reloj se para (endsAt null) hasta que vuelva o se le acabe el tiempo para volver (memberAway).
   * Ese tiempo es para todo el turno (`room.waitedMs`): caerse y volver una y otra vez no lo alarga.
   */
  function holdForActor(room) {
    const actor = actorOf(room), { game } = room;
    if (room.phase !== 'playing' || !CHOICES.has(game.phase) || !actor || actor.connected || room.held) return;
    const wait = hub.timings.reconnectGraceMs - room.waitedMs;
    if (wait <= 0) return;                                                         // ya se le ha esperado bastante: sigue el reloj
    room.held = { leftMs: Math.max(0, (game.endsAt ?? ctx.now()) - ctx.now()), since: ctx.now() };
    game.endsAt = null;
    room.timer?.cancel();
    room.timer = hub.later(wait + 1, () => { release(room); hub.broadcastRoom(room); }, room);
  }
  /** Deja de esperar. @returns {number} lo que le quedaba a su fase */
  function unhold(room, at = ctx.now()) {
    const { leftMs, since } = room.held;
    room.waitedMs += Math.max(0, at - since);
    room.held = null;
    return leftMs;
  }
  function release(room) {
    if (!room.held) return;
    const leftMs = unhold(room);
    room.game.endsAt = ctx.now() + leftMs;
    arm(room, leftMs);
  }

  function startClock(room) {
    room.clockTimer?.cancel();
    const { game } = room;
    if (game.clockEndsAt === null || game.lastRound) return;
    room.clockTimer = hub.later(game.clockEndsAt - ctx.now(), () => {      // no corta el turno: se acaba la ronda y ya
      room.game.lastRound = room.game.timeUp = true;
      hub.broadcastRoom(room);
    }, room);
  }
  const dueAt = (room) => (room.phase === 'map' ? room.map.endsAt : room.game.phase === 'mini-juega' ? room.game.mini.partEndsAt : room.game.endsAt);

  /** Para los relojes: no queda nadie, o descansan todos, o el servidor se apaga. */
  function freeze(room, at = ctx.now()) {
    if (room.halted) return;
    if (room.held) room.game.endsAt = at + unhold(room, at);
    room.halted = { at };
    room.timer?.cancel();
    room.clockTimer?.cancel();
    if (room.game) { room.game.playedMs += Math.max(0, at - room.game.runningSince); mini.stop(room); }
  }
  /** Sigue donde estaba: todos los plazos se corren lo que haya durado, y al que estaba en marcha le quedan `min` ms por lo menos. */
  function thaw(room, min = 0) {
    if (!room.halted) return;
    const now = ctx.now(), by = Math.max(0, now - room.halted.at), left = Math.max(0, (dueAt(room) ?? now) + by - now), extra = Math.max(0, min - left);
    room.halted = null;
    if (room.phase === 'map') { room.map.endsAt = now + left + extra; arm(room, left + extra); return; }
    const { game } = room;
    game.runningSince = now;
    if (game.clockEndsAt !== null) game.clockEndsAt += by;
    if (game.endsAt !== null) game.endsAt += by + extra;
    if (game.question?.startsAt) game.question.startsAt += by;
    if (game.phase === 'mini-juega') { game.mini.startedAt += by; game.mini.partStartedAt += by; game.mini.partEndsAt += by + extra; }
    startClock(room);
    arm(room, left + extra + (ANSWERS.has(game.phase) ? hub.timings.graceMs : 0));
    if (game.phase === 'mini-juega') mini.go(room);
    holdForActor(room);
  }

  /** Se ha acabado el tiempo de la fase en la que esté. */
  function expire(room) {
    if (room.phase === 'map') return mapTimeUp(room);
    if (room.phase !== 'playing' || room.halted) return undefined;
    const { game } = room, c = ctxGame(room);
    switch (game.phase) {
      case 'turno': return follow(room, game.now.retry ? T.retry(c, game.now) : T.roll(c, game.now, rnd));
      case 'numero': return follow(room, T.takeNumber(c, game.now, T.bestNumber(c, game.now), rnd));
      case 'destino': return follow(room, T.go(c, game.now, T.bestOption(c, game.now), rnd));
      case 'palanca': return follow(room, T.lever(c, game.now, null, rnd));
      case 'planeta': return follow(room, T.planet(c, game.now, T.bestPlanet(c, game.now, rnd)));
      case 'pregunta': return questionTimeUp(room);
      case 'solucion': return afterSolution(room);
      case 'ballena-pregunta': case 'ballena-segunda': return whale.close(room);
      case 'ballena-elige': return whale.ride(room);
      default: return mini.expire(room);
    }
  }

  // ───────── elegir mapa ─────────

  function start(room) {
    if (room.phase !== 'lobby') throw rtError('wrong_phase', 'La partida ya ha empezado.');
    hub.assertOn();
    if (activePlayers(room).filter((player) => player.connected).length < BOARD_MODE.minPlayers) throw rtError('not_enough_players', 'Hacen falta al menos dos para despegar.');
    const { problem } = mergeConfig(room.config, {});
    if (problem) throw errors.validation(problem.message, { field: problem.field });
    hub.questions.assertPacks([...room.players.values()].find((player) => player.key === room.hostKey)?.userId ?? null, room.config.packs, { kept: room.config.packs });
    Object.assign(room, { phase: 'map', halted: null, held: null, pending: [], closesAt: null, activityAt: ctx.now() });
    const { map: { modo, mapa } } = room.config;
    room.map = { stage: null, endsAt: null, votes: {}, among: [...MAP_IDS], winner: null, how: null, hops: null };
    for (const member of activePlayers(room)) ctx.services.presence?.setPlaying(member.userId, { mode: BOARD_MODE.id, code: room.code });
    if (modo === 'voto') mapStage(room, 'vote');
    else {
      const { winner, drawn, among } = resolveChoice({ modo, mapa }, MAP_IDS, rnd);
      settleMap(room, { winner, drawn, among, how: modo });
    }
    hub.broadcastRoom(room);
  }
  function mapStage(room, stage) {
    const ms = hub.timings[`${stage}Ms`];
    Object.assign(room.map, { stage, endsAt: ctx.now() + ms });
    arm(room, ms);
  }
  function settleMap(room, { winner, drawn, among, how }) {
    Object.assign(room.map, { winner, how, among: drawn ? among : [winner], hops: drawn ? drawHops(among, winner, rnd) : null });
    mapStage(room, drawn ? 'draw' : 'show');
  }
  function mapTimeUp(room) {
    const { map } = room;
    if (map.stage === 'vote') {
      const result = resolveVote(MAP_IDS, map.votes, rnd);
      for (const member of activePlayers(room)) map.votes[member.id] ??= null;
      settleMap(room, { winner: result.winner, drawn: result.drawn, among: result.leaders, how: result.nobody ? 'nadie' : result.tie ? 'empate' : 'voto' });
    } else if (map.stage === 'draw') {
      Object.assign(map, { among: [map.winner], hops: null });
      mapStage(room, 'show');
    } else return takeOff(room);
    return hub.broadcastRoom(room);
  }
  const votedAll = (room) => activePlayers(room).filter((member) => member.connected).every((member) => room.map.votes[member.id]);
  function hurryVote(room) {
    const { map } = room, soon = ctx.now() + hub.timings.voteAllInMs;
    if (room.halted || map?.stage !== 'vote' || !votedAll(room) || map.endsAt <= soon) return;
    map.endsAt = soon;
    arm(room, hub.timings.voteAllInMs);
  }
  function vote(room, member, mapa) {
    if (room.phase !== 'map' || room.map.stage !== 'vote') throw rtError('wrong_phase', 'Ahora no se vota.');
    room.map.votes[member.id] = mapa;
    hurryVote(room);
    hub.broadcastRoom(room);
  }
  function skip(room) {
    if (room.phase !== 'map' || room.map.stage !== 'show') throw rtError('wrong_phase', 'Ahora no se puede pasar.');
    takeOff(room);
  }
  /** Vuelve a la espera sin partida: se han ido mientras se elegía el mapa. Con el modo ya apagado no se podría despegar: se cierra. */
  function backToLobby(room) {
    room.timer?.cancel();
    if (!hub.isOn()) { hub.closeRoom(room, 'mode_off'); return; }
    Object.assign(room, { phase: 'lobby', map: null, game: null, halted: null, pausedFrom: null, restart: null, activityAt: ctx.now() });
    for (const member of activePlayers(room)) ctx.services.presence?.donePlaying(member.userId, room.code);
  }

  /** Empieza la partida de verdad: planetas y turnos barajados, y la primera ronda. */
  function takeOff(room) {
    const members = activePlayers(room);
    for (const member of members) Object.assign(member, { stats: newStats(), idle: 0, prize: null, settled: false, earned: { coins: 0, xp: 0, rewards: null } });
    const { config, map } = room, now = ctx.now(), clockMs = config.clock * 60_000 * hub.timings.secondMs / 1000;
    room.game = Object.assign(R.newGame({ id: `g${++room.games}`, config, mapa: map.winner, packs: config.packs, players: members }, rnd), {
      clockEndsAt: config.clock ? Math.round(now + clockMs) : null, timeUp: false, playedMs: 0, runningSince: now,
    });
    Object.assign(room, { phase: 'playing', map: null, pending: [], held: null, ended: null });
    startClock(room);
    nextTurn(room, [{ t: 'ronda', n: 1, agenda: room.game.agenda }]);
  }

  // ───────── el turno ─────────

  /** Aplica lo que han calculado turn.js: fase siguiente, pregunta o fin del turno. */
  function follow(room, { game, now, phase, events }) {
    room.game = { ...game, now };
    if (phase === 'pregunta') return ask(room, events);
    if (phase) return enter(room, phase, { events });
    return endTurn(room, events);
  }
  function endTurn(room, events) {
    const actor = actorOf(room), pawn = room.game.players[room.game.turn];
    if (isIn(pawn) && actor.connected) actor.idle = room.game.now?.touched ? 0 : actor.idle + 1;
    const train = R.endTurn(ctxGame(room));                                       // sale también por el turno en el que empieza a descansar
    room.game = { ...train.game, now: null, question: null };
    if (!pawn.gone && actor.idle >= BOARD_TIMES.idleTurns) room.game.players[room.game.turn].away = true;
    return nextTurn(room, [...events, ...train.events]);
  }
  /** A quien le toque. Quien descansa se salta; si descansan todos, la partida se para hasta que alguien toque algo. */
  function nextTurn(room, events) {
    const next = R.nextTurn(ctxGame(room)), all = [...events, ...next.events];
    if (next.nobody) return waitForAnyone(room, all);
    if (next.roundOver) return endRound(room, all);
    room.game.turn = next.turn;
    room.waitedMs = 0;
    const begun = T.beginTurn(ctxGame(room), rnd);
    return follow(room, { ...begun, events: [...all, { t: 'turno', player: next.turn }, ...begun.events] });
  }
  function waitForAnyone(room, events) {
    const { game } = room;
    game.now = { retry: null, brought: false, final: false, used: null, comet: false, waiting: { from: game.turn } };
    game.turn = game.turn ?? game.players.findIndex((p) => !p.gone);
    enter(room, 'turno', { events, stop: true });
  }

  function endRound(room, events) {
    const over = R.endRound(ctxGame(room), rnd, { timeUp: room.game.timeUp }), all = [...events, ...over.events];
    room.game = { ...over.game, now: null, question: null };
    if (over.next === 'fin') return finish(room, all);
    if (over.next === 'ballena') return whale.begin(room, all);
    if (over.next === 'mini') return mini.begin(room, all);
    return newRound(room, all);
  }
  /** La ronda siguiente… salvo que el reloj haya sonado mientras viajaba la ballena o se jugaba un minijuego. */
  function newRound(room, events) {
    room.game = { ...room.game, now: null, question: null, whale: null, mini: null };
    if (room.game.timeUp) return finish(room, events);
    const round = R.beginRound(ctxGame(room));
    room.game = round.game;
    return nextTurn(room, [...events, ...round.events]);
  }

  // ───────── la pregunta ─────────

  /** Lo que se guarda de la pregunta de cada uno. `taken`: ha contestado · `closed`: ya se le puede enseñar la solución. */
  const serve = (served) => Object.fromEntries([...served].map(([id, one]) => [id, { ...one, answer: null, taken: false, closed: false, correct: false, ms: null }]));
  function countAsked(room, ids) { for (const id of ids) if (!pawnOf(room, memberOf(room, id)).away) memberOf(room, id).stats.asked += 1; }

  function ask(room, events) {
    const { packId, why, try: tryN, tries } = room.game.now.ask, served = hub.questions.forTurn(room, packId);
    room.game.question = { kind: 'turn', why, packId, try: tryN, tries, answered: [], closing: false, right: null, next: null, startsAt: 0, served: serve(served) };
    countAsked(room, served.keys());
    enter(room, 'pregunta', { ms: hub.questions.ms(served), events });
  }
  const unanswered = (room) => Object.entries(room.game.question.served).filter(([id, mine]) => !mine.taken && !mine.closed && !memberOf(room, id).left && waitedFor(room, memberOf(room, id)));

  function answer(room, member, { answer: given }) {
    const { game } = room, { question } = game, mine = question.served[member.id];
    if (!mine) throw rtError('wrong_phase', 'Esta pregunta no es para ti.');
    const ack = () => hub.send(member.conn, { t: S2C.taken, seq: game.seq, answer: mine.answer });
    if (mine.taken) return ack();
    const result = hub.questions.check(mine, given);
    // «Pasar»: si su mapa no baja no puede contestar, y no hay por qué tener a todos esperando al reloj. No cuenta como contestada.
    if (!result.answered && !(given === null && isTap(mine.q))) throw errors.validation('Falta tu respuesta.', { field: 'answer' });
    Object.assign(mine, { answer: result.answer, taken: true, correct: result.correct, ms: Math.max(0, Math.min(game.ms, ctx.now() - question.startsAt)) });
    question.answered.push(member.id);
    const actor = actorOf(room);
    if (actor === member) game.now.touched = true;
    ack();
    if (actor === member) hurryOthers(room);
    if (checkOver(room)) return undefined;
    return hub.broadcast(room, { t: S2C.answered, seq: game.seq, answered: [...question.answered], closing: question.closing, endsAt: game.endsAt });
  }
  /** Quien juega ya ha contestado (o se ha ido): a los demás les quedan 5 segundos, 9 si a alguno le falta una que da más trabajo, o 15 si tiene que poner el reloj o pagar. */
  function hurryOthers(room) {
    const { game } = room, { othersMs, othersHandsMs, othersDoingMs } = hub.timings;
    const least = ([, { q, question }]) => (isHands(q) ? othersDoingMs : isNewFormat(q.t) || question.image || question.optionImages ? othersHandsMs : 0);
    const ms = Math.max(othersMs, ...unanswered(room).map(least)), soon = ctx.now() + ms;
    game.question.closing = true;
    if (room.halted || game.endsAt <= soon) return;
    game.endsAt = Math.round(soon);
    arm(room, ms + hub.timings.graceMs);
  }
  /** Se ha acabado el tiempo. A quien juega y se le acaba de caer la conexión se le esperan unos segundos más. */
  function questionTimeUp(room) {
    const actor = actorOf(room), wait = actor.connected || actor.left || room.game.question.served[actor.id].taken ? 0 : actor.disconnectedAt + hub.timings.disconnectHoldMs - ctx.now();
    if (wait > 0 && isIn(pawnOf(room, actor)) && !room.game.question.waited) { room.game.question.waited = true; return arm(room, wait + 1); }     // una vez por pregunta
    return closeQuestion(room);
  }
  /** Corrige las que estén abiertas, da los puntos y las apunta. @returns {string[]} quién ha acertado */
  function mark(room, points) {
    const { game } = room, right = [];
    ctx.tx(() => {
      for (const [id, mine] of Object.entries(game.question.served)) {
        if (mine.closed) continue;
        mine.closed = true;
        const member = memberOf(room, id);
        if (!mine.taken || mine.answer === null || member.left) continue;
        if (mine.correct) { right.push(id); pawnOf(room, member).points += points(id); }
        hub.prizes.answered(room, member, mine);
      }
    });
    return right;
  }
  function closeQuestion(room) {
    correct(room);
    enter(room, 'solucion');
  }
  /** Corrige la pregunta del turno y apunta si ha acertado quien juega. */
  function correct(room) {
    const { game } = room, { question } = game, actor = actorOf(room);
    const right = mark(room, (id) => (id === actor.id ? BOARD_POINTS.turn : BOARD_POINTS.others));
    for (const id of right) if (id !== actor.id) memberOf(room, id).stats.othersRight += 1;
    question.right = right.includes(actor.id);
    if (question.right && question.try > 1) actor.stats.secondRight += 1;
    question.closing = true;
    question.next = T.hasSecond(game.now, question.right, stillPlays(room)) ? 'segunda' : null;
  }
  /** Para la segunda pregunta: que siga aquí y haya tocado algo en el turno. */
  const stillPlays = (room) => Boolean(room.game.now.touched) && isIn(room.game.players[room.game.turn]);
  function afterSolution(room) {
    const { right, next } = room.game.question;
    if (room.game.players[room.game.turn].gone) return endTurn(room, []);                      // se ha ido mientras se veía la solución: lo que había acertado ya no cuenta
    return follow(room, T.afterAnswer(ctxGame(room), room.game.now, right, { touched: next === 'segunda' && isIn(room.game.players[room.game.turn]), rnd }));
  }

  /** Se van los demás en mitad de una pregunta o viendo su solución: lo que ya había contestado quien se queda cuenta, y lo que había acertado en su turno (un emblema, la pregunta final) es suyo. */
  function keepRight(room) {
    const { game } = room, pawn = game.players[game.turn];
    if (game.phase === 'pregunta') correct(room); else if (ANSWERS.has(game.phase)) mark(room, () => BOARD_POINTS.whale);
    if (!['pregunta', 'solucion'].includes(game.phase) || !isIn(pawn) || !game.question.right) return [];
    const after = T.afterAnswer(ctxGame(room), game.now, true, { rnd });
    room.game = after.game;
    return after.events;
  }

  /** ¿Ya no se espera a nadie en esta fase? Entonces se sigue. @returns {boolean} */
  function checkOver(room) {
    if (room.phase !== 'playing' || room.halted) return false;
    const { phase } = room.game;
    if (phase === 'pregunta' && !unanswered(room).length) { closeQuestion(room); return true; }
    if (phase.startsWith('ballena-')) return whale.checkOver(room);
    return phase.startsWith('mini-') && mini.checkOver(room);
  }

  // ───────── mensajes ─────────

  const moves = {
    roll: (room) => T.roll(ctxGame(room), room.game.now, rnd),
    retry: (room) => T.retry(ctxGame(room), room.game.now),
    item: (room, { id, n }) => {
      const { game } = room, after = game.phase === 'destino';
      if (after !== (id === 'empujon')) throw rtError('wrong_phase', after ? 'Ese objeto se usa antes de tirar.' : 'Ese objeto se usa después de tirar.');
      return after ? T.push(ctxGame(room), game.now, n, rnd) : T.roll(ctxGame(room), game.now, rnd, { item: id, n });
    },
    number: (room, { n }) => T.takeNumber(ctxGame(room), room.game.now, n, rnd),
    go: (room, { to }) => T.go(ctxGame(room), room.game.now, to, rnd),
    lever: (room, { lever }) => T.lever(ctxGame(room), room.game.now, lever, rnd),
    planet: (room, { packId }) => T.planet(ctxGame(room), room.game.now, packId),
  };

  function act(room, member, action, msg) {
    if (room.phase !== 'playing') throw rtError('wrong_phase', room.phase === 'paused' ? 'La partida está en pausa. Seguimos enseguida.' : 'Ahora no se está jugando.');
    if (action === 'here') { if (!wake(room, member)) hub.broadcastRoom(room); return undefined; }
    if (action === 'guess') return guess(room, member, msg.n);
    const stale = () => { if (msg.seq !== room.game.seq) throw rtError(BOARD_ERRORS.stale, 'La partida ya ha seguido.'); };
    stale();
    const { does, who } = GAME_PHASES[room.game.phase];
    if (!does.includes(action)) throw rtError('wrong_phase', 'Eso ahora no toca.');
    if (who === 'turn' && actorOf(room) !== member) throw rtError(BOARD_ERRORS.notYourTurn, 'Ahora juega otra persona.');
    if (wake(room, member)) stale();                                               // quizá al despertarse la partida haya seguido
    member.idle = 0;
    room.activityAt = ctx.now();
    if (action === 'answer') return answer(room, member, msg);
    if (action === 'station') return whale.station(room, member, msg.cell);
    if (action === 'play') return mini.play(room, member, msg);
    if (action === 'card') return mini.card(room, member, msg.id);
    if (action === 'next') return room.game.phase === 'mini-solucion' ? mini.ready(room, member) : afterSolution(room);
    const result = moves[action](room, msg);                                      // si no se puede, lanza sin haber tocado nada
    return follow(room, { ...result, now: { ...result.now, touched: true } });
  }

  /**
   * «¿Qué número saldrá?»: para quien espera. Vale en cualquier momento de la partida, se puede cambiar y se mira en la próxima tirada de
   * otra persona (round.js, told). Ni puntos ni premios, y solo se cuenta quién acierta.
   */
  function guess(room, member, n) {
    const asleep = pawnOf(room, member).away;
    room.game.guesses = { ...room.game.guesses, [member.id]: n };
    room.activityAt = ctx.now();
    hub.send(member.conn, { t: S2C.guess, n });
    if (!wake(room, member) && asleep) hub.broadcastRoom(room);
  }

  /** Quien descansaba vuelve a jugar. @returns {boolean} si ya se ha avisado a todos */
  function wake(room, member) {
    member.idle = 0;
    const pawn = pawnOf(room, member);
    if (!pawn.away) return false;
    pawn.away = false;
    whale.join(room, member);
    return resume(room);
  }
  /** Si la partida estaba parada y ya hay alguien, sigue. @returns {boolean} si se ha mandado una instantánea */
  function resume(room) {
    if (!room.halted || room.phase === 'paused') return false;
    if (!activePlayers(room).some((member) => member.connected && (room.phase === 'map' || isIn(pawnOf(room, member))))) return false;
    const phase = room.game?.phase;
    thaw(room, phase === 'mini-juega' ? hub.timings.resumeMinMs : 0);
    if (room.phase === 'map') { hurryVote(room); return false; }
    return skipActor(room);
  }
  /** Si quien tenía que elegir ya no juega, el turno pasa. @returns {boolean} si se ha pasado */
  function skipActor(room) {
    const { game } = room;
    if (room.phase !== 'playing' || room.halted || !CHOICES.has(game.phase)) return false;
    if (game.now.waiting) { game.turn = game.now.waiting.from; nextTurn(room, []); return true; }
    const pawn = game.players[game.turn];
    if (isIn(pawn)) return false;
    game.now = null;
    nextTurn(room, pawn.gone ? [] : [{ t: 'salta', player: game.turn }]);
    return true;
  }

  // ───────── quien viene y quien va ─────────

  function memberDropped(room) {
    if (room.phase !== 'map' && room.phase !== 'playing') return;
    if (!activePlayers(room).some((member) => member.connected)) freeze(room);
    else if (room.phase === 'map') hurryVote(room);
    else {
      holdForActor(room);
      hub.later(hub.timings.disconnectHoldMs + 1, () => checkOver(room), room);     // quizá solo se le esperaba a él
    }
  }
  /** Se le ha acabado el tiempo para volver: su ficha se queda y su turno se salta. @returns {boolean} si se ha mandado una instantánea */
  function memberAway(room, member) {
    const pawn = pawnOf(room, member);
    pawn.away = true;
    member.idle = 0;
    if (room.phase !== 'playing' || room.halted) return false;
    if (actorOf(room) === member) room.held = null;
    if (skipActor(room)) return true;
    if (room.game.phase === 'pregunta' && actorOf(room) === member && !room.game.question.closing) hurryOthers(room);
    if (!room.game.players.some(isIn)) { freeze(room); return false; }             // los que quedan están descansando
    return checkOver(room);
  }
  /** @returns {boolean} si se ha mandado una instantánea */
  function memberBack(room, member) {
    if (room.phase === 'map') return resume(room);
    if (room.phase !== 'playing' && !(room.phase === 'paused' && room.game)) return false;
    pawnOf(room, member).away = false;
    member.idle = 0;
    whale.join(room, member);
    if (room.halted) return resume(room);                                         // en pausa no hace nada: sigue cuando diga restart.js
    if (actorOf(room) === member) release(room);
    return false;
  }
  /** Se ha ido del todo (el hub ya le ha quitado el asiento). @returns {boolean} si se ha mandado una instantánea */
  function memberLeft(room, member) {
    if (room.phase === 'map' || (room.phase === 'paused' && room.pausedFrom === 'map')) {
      if (activePlayers(room).length < BOARD_MODE.minPlayers) backToLobby(room); else { delete room.map.votes[member.id]; hurryVote(room); }
      return room.closed;
    }
    if (room.phase !== 'playing' && room.phase !== 'paused') return false;
    const { game } = room, index = game.players.findIndex((p) => p.id === member.id), pawn = game.players[index];
    pawn.gone = true;
    pawn.away = false;
    room.pending.push({ t: 'baja', player: index });
    if (game.done.includes(index)) { game.done = game.done.filter((i) => i !== index); game.lastRound = game.timeUp || game.done.length > 0; }
    hub.prizes.leaving(room, member);
    mini.forget(room, member);
    if (!activePlayers(room).length) return false;                                // la cierra el hub
    if (game.players.filter((p) => !p.gone).length < BOARD_MODE.minPlayers) { finish(room, keepRight(room), { solo: true }); return true; }
    if (room.phase === 'paused' || room.halted) return false;
    if (game.turn === index) room.held = null;
    if (skipActor(room)) return true;
    if (game.phase === 'pregunta' && game.turn === index) hurryOthers(room);
    if (!game.players.some(isIn)) { freeze(room); return false; }
    return checkOver(room);
  }

  // ───────── el final ─────────

  function finish(room, events, { solo = false } = {}) {
    if (!room.halted) room.game.playedMs += Math.max(0, ctx.now() - room.game.runningSince);
    mini.stop(room);
    room.timer?.cancel();
    room.clockTimer?.cancel();
    const { game, events: all } = R.told(room.game, [...room.pending.splice(0), ...events, { t: 'fin' }]);
    room.game = game;
    noteEvents(room, all);
    game.final = { ...R.finalOf(game, { solo, timeUp: game.timeUp }), mentions: R.mentions(game, Object.fromEntries([...room.players.values()].map((member) => [member.id, member.stats]))) };
    Object.assign(game, { phase: 'fin', ms: 0, endsAt: null, turn: null, seq: game.seq + 1, events: all, now: null, question: null, whale: null, mini: null });
    Object.assign(room, { phase: 'finished', halted: null, held: null, restart: null, activityAt: ctx.now() });
    const { final: { winners }, players } = game;                                  // primero quien ha ganado; después, por emblemas
    rankEnded(room, winners.length ? players.map((pawn) => [memberOf(room, pawn.id), winners.includes(pawn.id) ? 0 : 100 - pawn.emblems.length]) : []);
    hub.prizes.settle(room);
    linger(room, hub.timings.finishedLingerMs);
    for (const member of activePlayers(room)) ctx.services.presence?.donePlaying(member.userId, room.code);
    hub.broadcastRoom(room);
  }
  function linger(room, ms) {
    room.closesAt = Math.round(ctx.now() + ms);
    room.timer?.cancel();
    room.timer = hub.later(ms, () => hub.closeRoom(room, 'closed'), room);
  }
  /** No ha vuelto nadie: cobran lo contestado y se cierra (el hub). */
  function abandon(room) { for (const member of activePlayers(room)) hub.prizes.leaving(room, member); }

  function again(room) {
    if (room.phase !== 'finished') throw rtError('wrong_phase', 'La partida todavía no ha terminado.');
    hub.assertOn();
    room.timer?.cancel();
    for (const member of [...room.players.values()]) if (member.left) room.players.delete(member.id); else Object.assign(member, { stats: newStats(), prize: null, idle: 0, guide: ctx.services.guides?.worn(member.userId) ?? member.guide });
    Object.assign(room, { phase: 'lobby', map: null, game: null, closesAt: null, activityAt: ctx.now() });
    hub.pace(room);
    hub.broadcastRoom(room);
  }

  // ───────── la actualización del servidor ─────────

  /** Deja la sala lista para guardarse: relojes parados y en pausa. */
  function pause(room, now = ctx.now()) {
    if (room.phase !== 'map' && room.phase !== 'playing') return;
    freeze(room, now);
    Object.assign(room, { pausedFrom: room.phase, phase: 'paused' });
  }
  /** Han vuelto: se sigue. Lo que se estaba moviendo se da por hecho y un minijuego a medias se cambia por otro. */
  function unpause(room) {
    const min = hub.timings.resumeMinMs;
    Object.assign(room, { phase: room.pausedFrom, pausedFrom: null, restart: null });
    if (room.phase === 'map') { thaw(room, min); hurryVote(room); hub.broadcastRoom(room); return; }
    const { game } = room;
    Object.assign(game, { events: [], seq: game.seq + 1 });
    if (game.players.every((p) => !isIn(p))) { hub.broadcastRoom(room); return; }   // descansaban todos: sigue parada
    if (['mini-explica', 'mini-juega'].includes(game.phase)) {
      game.phase = 'mini-explica';                                                // el de antes no se retoma
      thaw(room);
      mini.begin(room, []);
      return;
    }
    thaw(room, min);
    if (!skipActor(room) && !checkOver(room)) hub.broadcastRoom(room);
  }

  const kit = { hub, rnd, ctxGame, memberOf, pawnOf, isIn, waitedFor, enter, arm, newRound, serve, mark, countAsked, unanswered, checkOver };
  const whale = createWhale(kit);
  const mini = createMini(kit);
  return { start, vote, skip, act, wake, again, memberDropped, memberAway, memberBack, memberLeft, pause, unpause, finish, abandon, linger, pawnOf, ACTIONS: Object.keys(C2S).filter((key) => Object.values(GAME_PHASES).some(({ does }) => does.includes(key))) };
}
