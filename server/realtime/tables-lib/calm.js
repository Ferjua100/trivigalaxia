// Clásicos · QUE NADIE SE BURLE (docs/EMOTES.md §8): cuándo hay calma y cómo ha quedado cada cual, para los emotes que pican. Lo que es de cada juego está en sus reglas
// (`calm` en games.js), y todo es opcional:
//   during(state)            el asiento de quien lo está pasando mal ahora, o null: calma para los demás
//   hurt(events, was, now)   los asientos a los que les acaba de pasar algo que da rabia. `was` y `now`: el estado de antes y el de después
//   places(state)            el puesto de cada asiento, menos es mejor, si ha acabado la partida o la ronda; null, si se está jugando. Sin él, quien gana y los demás
//
// En la mesa se apunta `room.hurt`, { asiento: hasta cuándo }: solo lo último que ha pasado, y de cero con cada partida y con cada ronda.
import { calmUntil, momentOf, rankEnded } from '../lib/emotes.js';

/** Después de cada cambio. @param {object|null} was el estado de antes @param {number} until hasta cuándo dura la calma de lo de ahora */
export function noteCalm(room, rules = {}, people, events, was, until) {
  const { state, n } = room.engine.t, end = room.engine.over();
  const places = rules.places ? rules.places(state) : end && Array.from({ length: n }, (_, seat) => (end.winners.length && !end.winners.includes(seat) ? 2 : 1));
  if (!places && room.ended) Object.assign(room, { ended: null, hurt: {} });                           // empieza otra ronda
  if (places && !room.ended) rankEnded(room, people.filter(({ key }) => key).map((member) => [member, places[member.seat] ?? 0]));
  const found = rules.hurt?.(events, was, state) ?? [];
  if (found.length) room.hurt = Object.fromEntries(found.map((seat) => [seat, until]));
}

/** El momento de quien está sentado en la mesa, para los emotes (lib/emotes.js). Entre ronda y ronda es como al acabar. */
export function tableMoment(room, rules = {}, people, member, now) {
  const { engine, hurt, ended } = room, { seat } = member, sore = room.phase === 'playing' && !ended ? rules.during?.(engine.t.state) ?? null : null;
  const quiet = sore !== null && sore !== seat, hasta = quiet ? 0 : calmUntil(hurt, seat, now);
  return momentOf(room, member, people, { calma: quiet || hasta > 0, hasta });
}

/**
 * Cartas. Lo pasa mal quien está calculando, quien decide si se cree un +4 y a quien le toca robar los que se han ido sumando. Da rabia fallar la operación, que te echen
 * un +4 o te toque pagar los +2 (ya antes de decidir), que te hagan robar, que te salten el turno, que te pillen, salir perdiendo de una duda y acabar con más cartas de las
 * que tenías por un 7 o un 0. Robar en tu turno, no.
 */
export const cardsCalm = Object.freeze({
  during: ({ r }) => (r.phase === 'solve' ? r.solving.seat : r.phase === 'doubt' || r.debt ? r.turn : null),
  hurt(events, was, now) {
    const found = [], grew = (seat) => now.r.hands[seat].length > was.r.hands[seat].length;
    for (const { t, seat, by, ok, why, with: other } of events) {
      if (['caught', 'doubt', 'skipped'].includes(t) || (t === 'solved' && !ok) || (t === 'draw' && ['+2', '+4'].includes(why))) found.push(seat);
      else if (t === 'doubted') found.push(ok ? by : seat);
      else if (t === 'swap') found.push(...[seat, other].filter(grew));
      else if (t === 'rotate') found.push(...[...now.r.hands.keys()].filter(grew));
    }
    const owes = (state) => (state?.r.debt ? `${state.r.turn} · ${state.r.debt.n}` : null);             // a quién le toca pagar los +2 que se han sumado, y cuántas
    if (owes(now) && owes(now) !== owes(was)) found.push(now.r.turn);
    return found;
  },
  /** Como en la pantalla del final: a puntos, por puntos; a una ronda, y al acabar cada una, por las cartas que quedan. */
  places({ r, match, config, result }) {
    if (r.phase !== 'end') return null;
    const { winners } = result ?? r, points = result && config.match !== 'one';
    return winners.length ? r.hands.map((hand, seat) => (winners.includes(seat) ? -10_000 : points ? -match.scores[seat] : hand.length)) : [];
  },
});
/** Ajedrez: que te coman una pieza o te den jaque. */
export const chessCalm = Object.freeze({ hurt: (events) => events.filter(({ t, take, check }) => t === 'move' && (take || check)).map(({ seat }) => 1 - seat) });
