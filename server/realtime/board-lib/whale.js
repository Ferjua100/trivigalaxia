// «El Gran Viaje» en línea · LA BALLENA al acabar la ronda (docs/TABLERO-ONLINE.md §3.2). La usa game.js, que le presta sus piezas (`kit`).
//   begin(room, events)      pregunta para quien pueda viajar, cada uno la suya; quien ya tiene todos los emblemas, mira
//   close(room)              se cierra la pregunta: quien ha fallado contesta otra, y mientras quien ha acertado elige estación
//   station(room, member, cell)     la estación elegida, o null («Me quedo»)
//   ride(room)               el viaje, y a la ronda siguiente
//   checkOver(room)          ¿ya no se espera a nadie?
//   join(room, member)       ha vuelto quien descansaba: si le falta alguna estación, también puede viajar
// room.game.whale: { can: [ids que pueden viajar], right: [ids que han acertado], choices: { [id]: casilla | null } }
import { whaleStops } from '../../../shared/tablero/mecanicas.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import * as R from './round.js';
import { activePlayers } from './views.js';

export function createWhale({ hub, ctxGame, memberOf, pawnOf, isIn, waitedFor, enter, newRound, serve, mark, countAsked }) {
  /** A dónde podría ir. De quien descansa, también: se le guarda su pregunta, por si vuelve a tiempo. */
  const stopsOf = (room, member) => whaleStops(R.liveSpec(ctxGame(room)), { ...pawnOf(room, member), away: false });
  const travellers = (room) => activePlayers(room).filter((member) => stopsOf(room, member).length);

  function ask(room, phase, members, { tryN, events = [], least = 0 }) {
    const { game } = room, served = hub.questions.forWhale(room, members), was = game.question?.served ?? {}, next = serve(served);
    // la segunda tapa enseguida a la primera: con ella va, en una línea, cómo era (ya está cerrada)
    if (tryN === 2) for (const id of Object.keys(next)) if (was[id]?.closed) next[id].before = hub.questions.reveal(was[id]).explanation || null;
    game.question = { kind: 'whale', why: 'ballena', packId: null, try: tryN, tries: 2, answered: [], right: null, next: null, startsAt: 0, served: { ...was, ...next } };
    countAsked(room, served.keys());
    enter(room, phase, { ms: Math.max(least, hub.questions.ms(served)), events });
  }

  function begin(room, events) {
    const { game } = room, members = travellers(room), can = members.filter((member) => isIn(pawnOf(room, member))).map((member) => member.id), all = [...events, { t: 'anuncio', what: 'ballena' }];
    game.turn = null;
    game.whale = { can, right: [], choices: {} };
    if (!can.length) return ride(room, all);                                       // todos tienen ya sus emblemas: pasa y saluda
    return ask(room, 'ballena-pregunta', members, { tryN: 1, events: all });
  }

  /** Quien ha acertado, puede viajar y aún no ha dicho a dónde. */
  const choosers = (room) => room.game.whale.right.filter((id) => {
    const member = memberOf(room, id), { whale } = room.game;
    return whale.can.includes(id) && !Object.hasOwn(whale.choices, id) && !member.left && isIn(pawnOf(room, member));
  });

  function close(room) {
    const { game } = room, first = game.phase === 'ballena-pregunta', right = mark(room);
    game.whale.right.push(...right);
    if (!first) for (const id of right) memberOf(room, id).stats.secondRight += 1;
    const again = first ? travellers(room).filter((member) => !right.includes(member.id) && isIn(pawnOf(room, member))) : [];
    if (again.length) return ask(room, 'ballena-segunda', again, { tryN: 2, least: hub.timings.whaleChooseMs });
    const left = choosers(room);
    if (!left.length) return ride(room);
    // si a quien falta por elegir se le ha caído la conexión, con el tiempo corto: el minuto es para quien está
    return enter(room, 'ballena-elige', left.some((id) => waitedFor(room, memberOf(room, id))) ? {} : { ms: hub.timings['ballena-eligeMs'] });
  }

  function station(room, member, cell) {
    const { whale } = room.game;
    if (!whale.right.includes(member.id) || !whale.can.includes(member.id)) throw rtError('wrong_phase', 'Para elegir estación hay que acertar antes.');
    if (Object.hasOwn(whale.choices, member.id)) throw rtError('wrong_phase', 'Ya has elegido.');
    if (cell !== null && !stopsOf(room, member).includes(cell)) throw errors.validation('Ahí no te puede llevar la ballena.', { field: 'cell' });
    whale.choices[member.id] = cell;
    if (!checkOver(room)) hub.broadcastRoom(room);
  }

  function ride(room, before = []) {
    const { whale } = room.game;
    const rides = Object.fromEntries(whale.right.map((id) => [id, { right: true, choice: whale.choices[id] ?? null }]));
    const { game, events } = R.whaleTrip(ctxGame(room), rides);
    room.game = game;
    newRound(room, [...before, ...events]);
  }

  function join(room, member) {
    const { whale, phase } = room.game;
    if (whale && phase.startsWith('ballena-') && !whale.can.includes(member.id) && stopsOf(room, member).length) whale.can.push(member.id);
  }

  /** ¿Falta por contestar alguien a quien se espera? */
  const unanswered = (room) => Object.entries(room.game.question.served).some(([id, mine]) => !mine.taken && !mine.closed && !memberOf(room, id).left && waitedFor(room, memberOf(room, id)));
  function checkOver(room) {
    const waiting = choosers(room).some((id) => waitedFor(room, memberOf(room, id)));
    if (room.game.phase === 'ballena-elige') { if (waiting) return false; ride(room); return true; }
    if (unanswered(room) || (room.game.phase === 'ballena-segunda' && waiting)) return false;
    close(room);
    return true;
  }

  return { begin, close, station, ride, checkOver, join };
}
