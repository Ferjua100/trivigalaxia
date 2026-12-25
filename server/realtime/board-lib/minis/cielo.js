// «El Gran Viaje» en línea · MINIJUEGO «Encender el cielo» (juntos). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   24 s. Frases de una en una, las que dé tiempo a leer (2 a 5). La siguiente no viaja hasta contestar la anterior.
//   Bien: la media de todos llega a MINIS.cielo.goal. Conectado sin tocar nada cuenta la mitad; desconectado, no cuenta.
//   Jugadas: { card, answer: true|false }
import { MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, average, badPlay, dealQuestions, fieldsOf, forget, picturesOf, present, quietMs, round3, serveOne, touchedOf } from './comun.js';
import { readSeconds } from './filtros.js';

export const id = 'cielo';
const RULES = MINIS.cielo;
const CARDS = Object.freeze({ min: 2, max: 5 });

/** Las que caben en el tiempo, saltando las que ya no. */
function thatFit(questions, difficulty) {
  const chosen = [];
  let seconds = 0;
  for (const q of questions) {
    const more = readSeconds(q, difficulty);
    if (chosen.length === CARDS.max) break;
    if (chosen.length >= CARDS.min && (seconds + more) * 1000 > RULES.playMs) continue;
    chosen.push(q);
    seconds += more;
  }
  return chosen;
}

export function create(material, players) {
  const dealt = dealQuestions(material, players, ['cielo'], CARDS.max, CARDS.min);
  if (!dealt) return null;
  const first = players.map((p) => readSeconds(dealt.get(p.id)[0], p.difficulty)); // thatFit() siempre se queda con la primera
  const who = Object.fromEntries(players.map((p) => {
    const cards = thatFit(dealt.get(p.id), p.difficulty).map((q) => serveOne(material, q));
    return [p.id, { cards, answers: [], touched: false, pictures: picturesOf(cards.map((c) => c.question)) }];
  }));
  return { id, parts: [{ id: 'jugar', ms: RULES.playMs }], part: 0, quietMs: quietMs(...first), who, light: null };
}
export function enterPart(state, i) { state.part = i; }
export { forget };

const hits = (me) => me.answers.filter((answer, i) => answer === me.cards[i].right).length;
const share = (me) => hits(me) / me.cards.length;

export function view(state, pid, { active } = {}) {
  const me = state.who[pid], at = me?.answers.length, last = at - 1;
  return {
    own: me ? {
      card: at, total: me.cards.length, question: me.cards[at]?.question ?? null, done: at === me.cards.length,
      last: at ? { card: last, answer: me.answers[last], correct: me.answers[last] === me.cards[last].right, correctAnswer: me.cards[last].right } : null,
    } : null,
    // Mientras se juega, quien aún no ha contestado no enciende nada; la mitad que le toca se suma al acabar (judge).
    shared: { light: state.light ?? round3(average(present(state, active).map((other) => share(state.who[other])))), goal: RULES.goal },
  };
}

export function play(state, pid, move) {
  const { card, answer } = fieldsOf(move);
  if (!Number.isInteger(card) || typeof answer !== 'boolean') throw badPlay();
  const me = state.who[pid];
  if (!me || card !== me.answers.length || card >= me.cards.length) return NOTHING;
  me.answers.push(answer);
  me.touched = true;
  return { changed: 'all' };
}
export const finished = (state, pid) => state.who[pid].answers.length === state.who[pid].cards.length;

export function judge(state, active) {
  const light = average(present(state, active).map((pid) => (state.who[pid].touched ? share(state.who[pid]) : 0.5)));
  state.light = round3(light);
  const well = light >= RULES.goal - 1e-9;
  return { well: Object.fromEntries(Object.keys(state.who).map((pid) => [pid, well])), touched: touchedOf(state) };
}
export const solution = (state, pid) => state.who[pid].cards.map(({ question, reveal }, i) => ({ question, reveal, mine: state.who[pid].answers[i] ?? null }));
