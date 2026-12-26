// Clásicos · QUE NADIE SE BURLE (docs/EMOTES.md §8): cuándo solo valen los ánimos, a quién le toca callarse un poco más y cómo ha quedado cada cual. Lo que es de cada juego
// está en sus reglas (`calm` en games.js), y todo es opcional:
//   during(state)                     asientos que pueden decir lo que quieran mientras los demás solo mandan ánimos, o null si ahora no hay calma
//   hurt(events, was, now, last)      { found: [[a quién le ha pasado algo que da rabia, quién se lo ha hecho o null]], last }. `was` y `now`: el estado de antes y el de
//                                     después · `last`: lo que quiera recordar para la próxima vez (en las cartas, quién echó la última)
//   places(state)                     el puesto de cada asiento, menos es mejor, si ha acabado la partida o la ronda; null, si se está jugando. Sin él, quien gana y los demás
//
// Lo que se apunta está en `room.calm`, cabe en un JSON y empieza de cero con cada partida y con cada ronda:
//   hurt     { asiento: hasta cuándo }     a quién le acaba de pasar algo, solo lo último. Mientras, los demás solo mandan ánimos; esa persona, lo que quiera: es quien puede quejarse
//   blame    { asiento: [asientos] }       quién se lo ha hecho: hasta que vuelva a jugar, esa gente ni se ríe, ni llora, ni lo celebra
import { calmUntil, momentOf, rankEnded } from '../lib/emotes.js';

export const newCalm = () => ({ hurt: {}, blame: {}, last: null });

/** Después de cada cambio. @param {{ state: object|null, seat: number|null, turnSeq: number }} before cómo estaba la mesa @param {number} until hasta cuándo dura la calma de lo de ahora */
export function noteCalm(room, rules = {}, people, events, before, until) {
  const { state } = room.engine.t, end = room.engine.over();
  const places = rules.places ? rules.places(state) : end && Array.from({ length: room.engine.t.n }, (_, seat) => (end.winners.length && !end.winners.includes(seat) ? 2 : 1));
  if (!places && room.ended) Object.assign(room, { ended: null, calm: newCalm() });                    // empieza otra ronda
  if (places && !room.ended) rankEnded(room, people.filter(({ key }) => key).map((member) => [member, places[member.seat] ?? 0]));
  const { calm } = room;
  if (before.seat !== null && room.turnSeq !== before.turnSeq) delete calm.blame[before.seat];         // ha vuelto a jugar: lo de antes, olvidado
  const { found = [], last = null } = rules.hurt?.(events, before.state, state, calm.last) ?? {};
  calm.last = last;
  if (found.length) calm.hurt = Object.fromEntries(found.map(([seat]) => [seat, until]));              // manda lo último: a quien le pasó algo justo antes, ahora también le toca animar
  for (const [seat, by] of found) if (by !== null && by !== seat) calm.blame[seat] = [...new Set([...calm.blame[seat] ?? [], by])];
}

/** El momento de quien está sentado en la mesa, para los emotes (lib/emotes.js). Entre ronda y ronda es como al acabar. */
export function tableMoment(room, rules = {}, people, member, now) {
  const { engine, calm, ended } = room, { seat } = member, playing = room.phase === 'playing' && !ended;
  const free = playing ? rules.during?.(engine.t.state) ?? null : null, quiet = free !== null && !free.includes(seat), hasta = quiet ? 0 : calmUntil(calm.hurt, seat, now);
  const sore = (other) => !engine.isGone(other) && !engine.isResting(other);
  return momentOf(room, member, people, {
    fase: room.phase === 'playing' && ended ? 'final' : undefined, calma: quiet || hasta > 0, hasta,
    culpa: playing && Object.entries(calm.blame).some(([other, by]) => by.includes(seat) && sore(Number(other))),
  });
}

/**
 * Cartas. Mientras alguien calcula, nadie, tampoco quien calcula. Mientras decide si se cree un +4, o le toca robar los que se han ido sumando, los demás. Da rabia fallar
 * la operación, que te echen un +4 o te toque pagar los +2 (ya antes de decidir), que te hagan robar, que te salten el turno, que te pillen y acabar con más cartas de las
 * que tenías por un 7 o un 0. Robar en tu turno, no.
 */
export const cardsCalm = Object.freeze({
  during: ({ r }) => (r.phase === 'solve' ? [] : r.phase === 'doubt' || r.debt ? [r.turn] : null),
  hurt(events, was, now, last) {
    const found = [], grew = (seat) => now.r.hands[seat].length > was.r.hands[seat].length;
    for (const { t, seat, by, ok, why, with: other } of events) {
      if (t === 'deal') last = null;                                                                   // la primera carta no la ha echado nadie
      else if (t === 'play') last = seat;
      else if (t === 'solved') { if (!ok) found.push([seat, null]); }
      else if (t === 'caught' || t === 'doubt') found.push([seat, by]);
      else if (t === 'doubted') found.push(ok ? [by, seat] : [seat, by]);
      else if (t === 'skipped' || (t === 'draw' && ['+2', '+4'].includes(why))) found.push([seat, last]);
      else if (t === 'swap') found.push(...[seat, other].filter(grew).map((one) => [one, last]));
      else if (t === 'rotate') found.push(...now.r.hands.map((_, one) => one).filter(grew).map((one) => [one, last]));
    }
    const owes = (state) => (state?.r.debt ? `${state.r.turn} · ${state.r.debt.n}` : null);             // a quién le toca pagar los +2 que se han sumado, y cuántas
    if (owes(now) && owes(now) !== owes(was)) found.push([now.r.turn, last]);
    return { found, last };
  },
  /** Como en la pantalla del final: a puntos, por puntos; a una ronda, y al acabar cada una, por las cartas que quedan. */
  places({ r, match, config, result }) {
    if (r.phase !== 'end') return null;
    const { winners } = result ?? r, points = result && config.match !== 'one';
    return winners.length ? r.hands.map((hand, seat) => (winners.includes(seat) ? -10_000 : points ? -match.scores[seat] : hand.length)) : [];
  },
});
/** Ajedrez: que te coman una pieza o te den jaque. */
export const chessCalm = Object.freeze({
  hurt: (events) => ({ found: events.filter(({ t, take, check }) => t === 'move' && (take || check)).map(({ seat }) => [1 - seat, seat]) }),
});
