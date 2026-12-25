// «El Gran Viaje» en línea · MINIJUEGO «A todo motor» (juntos). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   30 s. Se escribe un número o una palabra: 1 pregunta en Fácil, 2 en los demás. Con una letra mal («¡Casi!») se puede corregir una vez.
//   Bien: la media de todos llega a MINIS.motor.goal. Conectado sin tocar nada cuenta cero. En Fácil, preguntas de los 24 planetas.
//   Jugadas: { card, answer: 'texto' }
// Lo que escribe cada uno no se enseña a nadie más: `shared` solo lleva cuántos motores hay encendidos.
import { FORMAT_LIMITS, isWrittenNear, isWrittenRight } from '../../../../shared/formats.js';
import { MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, average, badPlay, dealQuestions, fieldsOf, forget, picturesOf, present, quietMs, round3, serveOne, touchedOf } from './comun.js';
import { readSeconds } from './filtros.js';

export const id = 'motor';
const RULES = MINIS.motor;
const CARDS = Object.freeze({ easy: 1, rest: 2 });
const OFFERED = 6;          // entre cuántas se busca una segunda que quepa en el tiempo

/** Una en Fácil. En los demás, la primera y otra con la que dé tiempo a las dos; si no hay ninguna, solo la primera. */
function thatFit([first, ...others], difficulty) {
  if (difficulty === 1) return [first];
  const second = others.find((q) => (readSeconds(first, difficulty) + readSeconds(q, difficulty)) * 1000 <= RULES.playMs);
  return second ? [first, second] : [first];
}

export function create(material, players) {
  const who = {}, seconds = [];
  for (const easy of [true, false]) {
    const group = players.filter((p) => (p.difficulty === 1) === easy);
    if (!group.length) continue;
    const dealt = dealQuestions(material, group, ['motor'], easy ? CARDS.easy : OFFERED, easy ? CARDS.easy : CARDS.rest);
    if (!dealt) return null;
    for (const p of group) {
      seconds.push(readSeconds(dealt.get(p.id)[0], p.difficulty));
      const cards = thatFit(dealt.get(p.id), p.difficulty).map((q) => {
        const { question, reveal } = serveOne(material, q);
        return { question, reveal, asks: { kind: q.kind, q: q.q, a: q.a, ...(q.ok && { ok: q.ok }), ...(q.unit && { unit: q.unit }) } };
      });
      who[p.id] = { cards, answers: [], near: false, touched: false, pictures: picturesOf(cards.map((c) => c.question)) };
    }
  }
  return { id, parts: [{ id: 'jugar', ms: RULES.playMs }], part: 0, quietMs: quietMs(...seconds), who };
}
export function enterPart(state, i) { state.part = i; }
export { forget };

const hits = (me) => me.answers.filter((a) => a.correct).length;

export function view(state, pid, { active } = {}) {
  const me = state.who[pid], at = me?.answers.length, last = me?.answers[at - 1], here = present(state, active).map((other) => state.who[other]);
  return {
    own: me ? {
      card: at, total: me.cards.length, question: me.cards[at]?.question ?? null, near: me.near, done: at === me.cards.length,
      last: last ? { card: at - 1, answer: last.answer, correct: last.correct, correctAnswer: me.cards[at - 1].reveal.correctAnswer } : null,
    } : null,
    shared: {
      light: round3(average(here.map((other) => hits(other) / other.cards.length))), goal: RULES.goal,
      engines: here.reduce((n, other) => n + hits(other), 0), of: here.reduce((n, other) => n + other.cards.length, 0),
    },
  };
}

/** Lo escrito, sin caracteres raros ni espacios de más. */
const clean = (text) => text.replace(/[\p{Cf}\p{Cs}]+/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim();

export function play(state, pid, move) {
  const { card, answer } = fieldsOf(move);
  if (!Number.isInteger(card) || typeof answer !== 'string' || answer.length > FORMAT_LIMITS.answer) throw badPlay();
  const me = state.who[pid], given = clean(answer);
  if (!me || card !== me.answers.length || card >= me.cards.length || !given) return NOTHING;
  const { asks } = me.cards[card], correct = isWrittenRight(asks, given);
  me.touched = true;
  if (!correct && !me.near && isWrittenNear(asks, given)) { me.near = true; return { changed: 'own' }; }
  me.near = false;
  me.answers.push({ answer: given, correct });
  return { changed: correct ? 'all' : 'own' };
}
export const finished = (state, pid) => state.who[pid].answers.length === state.who[pid].cards.length;

export function judge(state, active) {
  const well = average(present(state, active).map((pid) => hits(state.who[pid]) / state.who[pid].cards.length)) >= RULES.goal - 1e-9;
  return { well: Object.fromEntries(Object.keys(state.who).map((pid) => [pid, well])), touched: touchedOf(state) };
}
export const solution = (state, pid) => state.who[pid].cards.map(({ question, reveal }, i) => ({ question, reveal, mine: state.who[pid].answers[i]?.answer ?? null }));
