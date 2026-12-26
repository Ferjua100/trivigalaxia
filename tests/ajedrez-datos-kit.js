// Utilidades de tests/**/ajedrez-{datos,premios,profe}*.test.js: partidas inventadas, como las manda hub.pay(), y la solución de cada lección y cada reto.
import { hintsOf, openStep, tryStep } from '../shared/clasicos/ajedrez/aprender.js';

const MOVES = 'e2e4e7e5g1f3b8c6f1c4f8c5c2c3g8f6d2d3d7d6e1g1e8g8h2h3a7a6a2a4h7h6b1d2f8e8f1e1c5a7';
let games = 0;
/** Una persona, como la deja summary(). De serie, 10 jugadas hoy. */
export const player = ({ id }, color, { acts = 10, counts, moves = MOVES, plies = moves.length / 4, time = '10+0', help = true, from = null, ...rest } = {}) => ({
  userId: id, seat: color === 'w' ? 0 : 1, left: false, acts, table: {}, moments: [], counts: { castle: 0, promos: 0, minor: 0, ep: 0, mate: 0, ...counts }, record: { moves, color, time, help, plies, from }, ...rest,
});
export const chessMatch = (people, o = {}) => ({
  gameId: `ajedrez-${++games}`, game: 'chess', variant: 'classic', endedAt: Date.now(), durationMs: 10 * 60_000, reason: 'resign', winners: [0], people, table: people.map(({ userId, acts }) => ({ userId, acts })), ...o,
});
/** Lo que mandaría la pantalla siguiendo las pistas: una lista por paso. */
export const answersOf = (steps) => steps.map((step) => {
  if (step.kind === 'quiz') return [step.right];
  const out = [];
  for (let state = openStep(step), status = 'go'; status === 'go';) {
    const hint = hintsOf(step, state), answer = [null, 'q', 'r', 'n'].map((promo) => ({ from: hint.from, to: hint.to, promo })).find((one) => ['go', 'done'].includes(tryStep(step, state, one).status));
    out.push(answer);
    ({ state, status } = tryStep(step, state, answer));
  }
  return out;
});
export const allAnswers = (book) => new Map([
  ...book.lessons.map(({ id, steps }) => [id, answersOf(steps)]), ...book.mate.map((step) => [step.id, answersOf([{ ...step, kind: 'mate' }])]), ...book.cometela.map((step) => [step.id, answersOf([{ ...step, kind: 'take' }])]),
]);
