// «El Gran Viaje» en línea · LA BALLENA al acabar la ronda (docs/TABLERO-ONLINE.md §3.2). La usa game.js, que le presta sus piezas (`kit`).
//   begin(room, events)      pregunta para todos, cada uno la suya
//   close(room)              se cierra la pregunta: quien ha fallado contesta otra, y mientras quien ha acertado elige estación
//   station(room, member, cell)     la estación elegida, o null («Me quedo»)
//   ride(room)               el viaje, y a la ronda siguiente
//   checkOver(room)          ¿ya no se espera a nadie?
//   join(room, member)       ha vuelto quien descansaba: si le falta alguna estación, también puede viajar
// room.game.whale: { can: [ids que pueden viajar], right: [ids que han acertado], choices: { [id]: casilla | null } }
import { whaleStops } from '../../../shared/tablero/mecanicas.js';
import { BOARD_POINTS } from '../../../shared/tablero/online.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import * as R from './round.js';
import { activePlayers } from './views.js';

export function createWhale({ hub, ctxGame, memberOf, pawnOf, isIn, waitedFor, enter, newRound, serve, mark, countAsked, unanswered }) {
  const stopsOf = (room, member) => whaleStops(R.liveSpec(ctxGame(room)), pawnOf(room, member));

  function ask(room, phase, members, { tryN, events = [], least = 0 }) {
    const { game } = room, served = hub.questions.forWhale(room, members), was = game.question?.served ?? {}, next = serve(served);
    // la segunda tapa enseguida a la primera: con ella va, en una línea, cómo era (ya está cerrada)
    if (tryN === 2) for (const id of Object.keys(next)) if (was[id]?.closed) next[id].before = hub.questions.reveal(was[id]).explanation || null;
    game.question = { kind: 'whale', why: 'ballena', packId: null, try: tryN, tries: 2, answered: [], closing: false, right: null, next: null, startsAt: 0, served: { ...was, ...next } };
    countAsked(room, served.keys());
    enter(room, phase, { ms: Math.max(least, hub.questions.ms(served)), events });
  }

  function begin(room, events) {
    const { game } = room, members = activePlayers(room);
    game.turn = null;
    game.whale = { can: members.filter((member) => isIn(pawnOf(room, member)) && stopsOf(room, member).length).map((member) => member.id), right: [], choices: {} };
    ask(room, 'ballena-pregunta', members, { tryN: 1, events: [...events, { t: 'anuncio', what: 'ballena' }] });
  }

  /** Quien ha acertado, puede viajar y aún no ha dicho a dónde. */
  const choosers = (room) => room.game.whale.right.filter((id) => {
    const member = memberOf(room, id), { whale } = room.game;
    return whale.can.includes(id) && !Object.hasOwn(whale.choices, id) && !member.left && isIn(pawnOf(room, member));
  });

  function close(room) {
    const { game } = room, first = game.phase === 'ballena-pregunta', right = mark(room, () => BOARD_POINTS.whale);
    game.whale.right.push(...right);
    if (!first) for (const id of right) memberOf(room, id).stats.secondRight += 1;
    const again = first ? activePlayers(room).filter((member) => !right.includes(member.id) && isIn(pawnOf(room, member))) : [];
    if (again.length) return ask(room, 'ballena-segunda', again, { tryN: 2, least: hub.timings.whaleChooseMs });
    return choosers(room).length ? enter(room, 'ballena-elige') : ride(room);
  }

  function station(room, member, cell) {
    const { whale } = room.game;
    if (!whale.right.includes(member.id) || !whale.can.includes(member.id)) throw rtError('wrong_phase', 'Para elegir estación hay que acertar antes.');
    if (Object.hasOwn(whale.choices, member.id)) throw rtError('wrong_phase', 'Ya has elegido.');
    if (cell !== null && !stopsOf(room, member).includes(cell)) throw errors.validation('Ahí no te puede llevar la ballena.', { field: 'cell' });
    whale.choices[member.id] = cell;
    if (!checkOver(room)) hub.broadcastRoom(room);
  }

  function ride(room) {
    const { whale } = room.game;
    const rides = Object.fromEntries(whale.right.map((id) => [id, { right: true, choice: whale.choices[id] ?? null }]));
    const { game, events } = R.whaleTrip(ctxGame(room), rides);
    room.game = game;
    newRound(room, events);
  }

  function join(room, member) {
    const { whale, phase } = room.game;
    if (whale && phase.startsWith('ballena-') && !whale.can.includes(member.id) && stopsOf(room, member).length) whale.can.push(member.id);
  }

  function checkOver(room) {
    const waiting = choosers(room).some((id) => waitedFor(room, memberOf(room, id)));
    if (room.game.phase === 'ballena-elige') { if (waiting) return false; ride(room); return true; }
    if (unanswered(room).length || (room.game.phase === 'ballena-segunda' && waiting)) return false;
    close(room);
    return true;
  }

  return { begin, close, station, ride, checkOver, join };
}
