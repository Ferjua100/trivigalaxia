// «El Gran Viaje» en línea · QUÉ VE CADA UNO: `bd_room` y sus partes (docs/TABLERO-ONLINE.md §4.2). Es el único sitio donde el estado
// se convierte en mensaje, y donde se decide qué NO viaja (§4.5): si algo no está en ese apartado del contrato, no sale de aquí.
// Por eso cada vista se escribe campo a campo: nada de copiar un objeto del estado entero.
//
//   roomFor(room, member, extra)      { t:'bd_room', now, room, game, you, ...extra }
//   sessionFor(conn)                  { t:'bd_session', … }
//   miniFor(room, member)             { t:'bd_mini', … }     solo en las fases `mini-…`
//   activePlayers(room)               los que siguen en la sala · isPlaying(room): hay una partida en marcha (también eligiendo mapa o en pausa)
import { BOARD_MODE, S2C } from '../../../shared/tablero/online.js';
import { LEVERS, TRAIN_HOME, leverSides, trainRound, whaleStops } from '../../../shared/tablero/mecanicas.js';
import { describePacks } from '../lib/config.js';
import { momentOf, mutedView } from '../lib/emotes.js';
import { liveSpec, specFor } from './round.js';

export const activePlayers = (room) => [...room.players.values()].filter((player) => !player.left);
export const isPlaying = (room) => ['map', 'playing', 'paused'].includes(room.phase);
/**
 * Mientras se ve la solución, ¿hay calma para esa persona? En la del turno la ven todos y se sabe si quien juega ha acertado: la hay, para los demás, si ha fallado. En la ballena
 * y en los minijuegos quién falla no se dice (§4.5): la hay para quien no ha fallado, haya fallado alguien o no, que si no la rueda se lo chivaría.
 */
const CALM = Object.freeze({
  solucion: ({ question, players, turn }, id) => question.right === false && players[turn].id !== id && !players[turn].gone,
  'ballena-segunda': ({ whale }, id) => whale.right.includes(id),
  'ballena-elige': ({ whale }, id) => whale.right.includes(id),
  'mini-solucion': ({ mini }, id) => mini.well?.[id] !== false,
});

export function createViews(hub) {
  const { ctx } = hub;

  // ───────── la sala ─────────

  const playerView = (player) => ({ id: player.id, userId: player.userId, name: player.name, avatar: player.avatar, frame: player.frame, guide: player.guide ?? null, level: player.level, connected: player.connected && !player.left });
  /** Los nombres de los planetas no cambian en plena partida: se miran al cambiar la configuración (room.packsInfo). */
  hub.refreshPacks = (room) => { room.packsInfo = describePacks(ctx, room.config.packs, [...room.players.values()].find((player) => player.key === room.hostKey)?.userId ?? null); };

  function mapView({ map, phase }) {
    if (phase !== 'map' || !map) return null;
    const { stage, endsAt, votes, among } = map, open = stage === 'vote';
    return { stage, endsAt, votes: { ...votes }, among: [...among], winner: open ? null : map.winner, how: open ? null : map.how, hops: open ? null : map.hops };
  }
  function restartView({ phase, restart, players }) {
    if (phase !== 'paused' || !restart) return null;
    const expected = [...players.values()].filter((player) => !player.left && player.restart);
    return { back: expected.filter((player) => player.restart === 'back').length, expected: expected.length, resumesAt: restart.resumesAt };
  }
  const roomView = (room) => ({
    code: room.code, game: BOARD_MODE.id, phase: room.phase, hostId: [...room.players.values()].find((player) => player.key === room.hostKey)?.id ?? null, maxPlayers: BOARD_MODE.maxPlayers,
    config: room.config, clockAuto: room.clockAuto, packs: room.packsInfo, players: [...room.players.values()].map(playerView), map: mapView(room), restart: restartView(room),
    closesAt: room.phase === 'lobby' ? room.activityAt + hub.timings.lobbyIdleMs : room.phase === 'finished' ? room.closesAt : null,
  });

  // ───────── la partida ─────────

  const pawnView = ({ id, cell, emblems, item, hits, away, gone, brought }) => ({ id, cell, emblems, item, hits, away, gone, brought });

  /** De lo que se lleva apuntado del turno, solo lo que esa fase enseña. */
  function nowView(game) {
    const { phase, now, trip, turn, players } = game;
    if (!now) return null;
    switch (phase) {
      case 'turno': return { retry: now.retry, brought: now.brought, final: false };
      case 'numero': return { item: 'dados', numbers: now.numbers };
      case 'destino': return { roll: now.roll, n: now.n, comet: now.comet, item: now.used, options: now.options.map(({ id, path }) => ({ id, path })) };
      case 'palanca': return { lever: trip.train.lever, sides: !game.lastRound && trainRound(trip.round) === trip.round ? leverSides(specFor(game), players, turn) : Object.fromEntries(LEVERS.map((lever) => [lever, []])) };      // cada vez: mientras elige, alguien puede irse o volver, o sonar el reloj de la partida
      case 'planeta': return { packs: now.packs };
      default: return null;
    }
  }
  const showsQuestion = (phase) => ['pregunta', 'solucion', 'ballena-pregunta', 'ballena-segunda', 'ballena-elige'].includes(phase);
  function questionView({ phase, question }) {
    if (!question || !showsQuestion(phase)) return null;
    const { kind, why, packId, try: tryN, tries, answered } = question;
    return { kind, why, packId, try: tryN, tries, answered: [...answered], ...(phase === 'solucion' && { right: question.right, next: question.next }) };
  }
  const isMini = (phase) => phase.startsWith('mini-');
  const whaleView = ({ whale }) => (whale ? { can: [...whale.can], chosen: Object.keys(whale.choices) } : null);

  /** En qué tramo va el minijuego, cuántos ms (de los de siempre, aunque los tests los aceleren) lleva y quiénes siguen conectados. */
  const miniAt = (room) => {
    const { mini, players } = room.game, until = room.halted?.at ?? ctx.now();
    const here = (id) => { const member = room.players.get(id), pawn = players.find((p) => p.id === id); return member.connected && !member.left && !pawn.away; };
    return { part: mini.part ?? 0, ms: Math.max(0, Math.round((until - (mini.partStartedAt ?? until)) * 1000 / hub.timings.secondMs)), active: mini.playing.filter(here) };
  };
  function miniGameView(room) {
    const { phase, mini } = room.game;
    if (!mini || !isMini(phase)) return null;
    const playing = mini.stage === 'juega', first = mini.playing[0];
    return {
      id: mini.id, stage: mini.stage, together: mini.together, ...(mini.stage === 'explica' && { first: mini.first }), resting: [...mini.resting],
      part: playing ? mini.part : null, parts: mini.parts.map(({ id, ms }) => ({ id, ms })), partEndsAt: playing ? mini.partEndsAt : null, done: [...mini.done],
      shared: playing && first ? hub.minis.gameOf(mini.id).view(mini.state, first, miniAt(room)).shared ?? {} : mini.shared,
    };
  }
  function miniOwnView(room, id) {
    const { phase, mini } = room.game;
    if (!mini || !isMini(phase)) return null;
    const plays = mini.playing.includes(id);
    return {
      n: mini.n[id] ?? 0,
      own: mini.stage === 'juega' && plays ? hub.minis.gameOf(mini.id).view(mini.state, id, miniAt(room)).own : null,
      solution: mini.stage === 'solucion' ? mini.solutions?.[id] ?? null : null,
      well: mini.well && plays ? mini.well[id] ?? null : null,
      cards: mini.stage === 'objeto' ? mini.cards?.[id] ?? null : null,
      card: mini.stage === 'objeto' ? mini.picks?.[id] ?? null : null,
      ...(mini.stage === 'explica' && plays && mini.preload?.[id]?.length && { preload: mini.preload[id] }),
    };
  }

  /** Para las pestañas abiertas con la versión 13: su tren pide en qué casilla está y a quién le pita. Sin eso se rompía en cada viaje. Se podrá quitar en la 15. */
  const parked = (train) => ({ ...train, at: TRAIN_HOME[train.lever] });
  const gameView = (room) => {
    const { game } = room, frozen = room.phase === 'paused' || room.halted, { train } = game.trip;
    return {
      id: game.id, seq: game.seq, mapa: game.mapa, packs: game.packs, quick: game.quick, trip: train ? { ...game.trip, train: parked(train) } : game.trip, agenda: game.agenda, clockEndsAt: game.clockEndsAt, lastRound: game.lastRound,
      phase: game.phase, ms: game.ms, endsAt: frozen ? null : game.endsAt, turn: game.turn, players: game.players.map(pawnView), now: nowView(game),
      question: questionView(game), whale: game.phase.startsWith('ballena-') ? whaleView(game) : null, mini: miniGameView(room), final: game.final, events: game.events.map((event) => (event.t === 'tren' ? { ...event, train: parked(train), passed: [] } : event)),
    };
  };

  /**
   * La pregunta que ve: en un turno, todos la de quien juega; en la ballena, cada uno la suya. La solución y si se ha acertado, cuando se ha cerrado.
   * A quien solo mira no le llega nada de lo que ha hecho quien juega hasta entonces, ni con qué dificultad juega: `d` va a null y el `id`, que la lleva escrita, es otro.
   */
  function shownQuestion({ phase, question, players, turn, trip }, id) {
    if (!question || !showsQuestion(phase)) return null;
    const owner = question.kind === 'turn' ? players[turn].id : id, one = question.served[owner];
    if (!one) return null;
    const { closed } = one, taken = one.taken && (closed || owner === id);
    return {
      q: owner === id ? one.question : { ...one.question, id: `${trip.round}-${turn}-${question.try}`, d: null },
      answer: taken ? one.answer : null, taken, solution: closed ? hub.questions.reveal(one) : null, correct: closed ? one.correct : null, before: one.before ?? null,
    };
  }
  function ownWhale({ game }, id) {
    const { whale, phase } = game;
    if (!whale || !phase.startsWith('ballena-')) return null;
    const pawn = game.players.find((p) => p.id === id), chosen = Object.hasOwn(whale.choices, id), mine = game.question.served[id];
    if (!mine) return { step: 'mira', stops: null, choice: null };                 // ya tiene todos los emblemas
    if (whale.can.includes(id) && whale.right.includes(id) && !chosen) return { step: 'elige', stops: whaleStops(liveSpec({ game, spec: specFor(game) }), pawn), choice: null };
    return { step: !chosen && !mine.closed ? 'pregunta' : 'espera', stops: null, choice: whale.choices[id] ?? null };
  }

  function youView(room, member) {
    const you = { id: member.id, isHost: room.hostKey === member.key, difficulty: hub.questions.levelOf(member), difficulties: hub.questions.levels(), invited: hub.invites.invitedBy(member.userId, room.code), moment: emoteMoment(room, member), ...mutedView(member, activePlayers(room)) };
    const { game } = room, index = game?.players.findIndex((p) => p.id === member.id) ?? -1;
    if (index < 0) return you;
    return {
      ...you, index, guess: game.guesses?.[member.id] ?? null, question: shownQuestion(game, member.id), whale: ownWhale(room, member.id), mini: miniOwnView(room, member.id),
      ...(room.phase === 'finished' && { rewards: member.prize?.rewards ?? null, wallet: member.prize?.wallet ?? null, paid: member.prize?.paid ?? { game: false, win: false, why: null } }),
    };
  }

  const roomFor = (room, member, shared = sharedOf(room)) => ({ t: S2C.room, now: ctx.now(), room: shared.room, game: shared.game, you: youView(room, member) });
  /** Lo que es igual para todos: se calcula una vez por envío. */
  const sharedOf = (room) => ({ room: roomView(room), game: room.game ? gameView(room) : null });

  function miniFor(room, member, mini = miniGameView(room)) {
    const { n, own } = miniOwnView(room, member.id);
    const { game } = room, picks = game.mini.stage === 'objeto' ? { cards: game.mini.cards?.[member.id] ?? null, card: game.mini.picks?.[member.id] ?? null } : {};
    return { t: S2C.mini, seq: game.seq, now: ctx.now(), mini, you: { n, own, ...picks } };
  }

  function sessionFor(conn) {
    const user = ctx.services.users.getById(conn.userId), seat = hub.seatOfKey(conn.key);
    return {
      t: S2C.session, now: ctx.now(), on: hub.isOn(), canRooms: Boolean(user) && user.onlinePermission !== 'off',
      room: seat ? { code: seat.room.code, phase: seat.room.phase, here: seat.member.conn === conn } : null,    // here: en ESTA pestaña
      invites: hub.invites.pendingFor(conn.userId),
    };
  }

  /** El momento de esa persona, para los emotes (lib/emotes.js). */
  const emoteMoment = (room, member) => momentOf(room, member, activePlayers(room), room.phase === 'playing' && CALM[room.game.phase]?.(room.game, member.id));

  return { roomFor, sharedOf, sessionFor, miniFor, miniGameView, miniAt, emoteMoment };
}
