// «El Gran Viaje» en línea · MINIJUEGO «Caza el cometa» (cada uno). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   Dos cazas de 15 s, dos intentos cada una: 2 puntos a la primera, 1 a la segunda. Bien: 3 de 4. No vale un cometa que aún no ha salido.
//   Jugadas: { i }
import { MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, badPlay, dealQuestions, fieldsOf, isIndex, picturesOf, range, serveOne, touchedOf } from './comun.js';
import { READING } from './filtros.js';

export const id = 'caza';
const RULES = MINIS.caza;
const COMETS = 4;
const POINTS = Object.freeze([2, 1]);
/** Cuándo sale el primero: lo que se tarda en leer la pregunta, entre estos topes. Con el de arriba, el último sale con 3 s por delante. */
const FIRST_MS = Object.freeze([3_000, 7_000]);
const EVERY_MS = Object.freeze({ 1: 1_700, 2: 1_600, 3: 1_400 });
/** El reloj de una tableta puede ir algo adelantado: se deja este margen. */
const EARLY_MS = 400;

export function create(material, players) {
  const dealt = dealQuestions(material, players, ['caza', 'cazaTexto'], RULES.parts);
  if (!dealt) return null;
  const who = Object.fromEntries(players.map((p) => {
    const rounds = dealt.get(p.id).map((q) => {
      const readMs = Math.ceil((q.q.length / READING[p.difficulty]) * 10) * 100;
      return { ...serveOne(material, q), firstMs: Math.min(FIRST_MS[1], Math.max(FIRST_MS[0], readMs)), everyMs: EVERY_MS[p.difficulty], missed: [], caught: null };
    });
    return [p.id, { rounds, touched: false, pictures: picturesOf(rounds.map((r) => r.question)) }];
  }));
  return { id, parts: range(RULES.parts).map(() => ({ id: 'jugar', ms: RULES.playMs })), part: 0, quietMs: RULES.playMs, who };
}
export function enterPart(state, i) { state.part = i; }

const points = (r) => (r.caught === null ? 0 : POINTS[r.missed.length]);
const over = (r) => r.caught !== null || r.missed.length >= RULES.tries;
const total = (me) => me.rounds.reduce((n, r) => n + points(r), 0);

// `quietMs`, la primera caza entera: el cometa bueno puede ser el último en salir.
/** `tries`: los intentos que le quedan en esta caza. */
export function view(state, pid) {
  const me = state.who[pid];
  if (!me) return { own: null, shared: {} };
  const { question, firstMs, everyMs, missed, caught } = me.rounds[state.part];
  return { own: { round: state.part, rounds: me.rounds.length, question, firstMs, everyMs, missed: [...missed], caught, tries: caught === null ? RULES.tries - missed.length : 0, points: total(me), done: over(me.rounds[state.part]) }, shared: {} };
}

export function play(state, pid, move, at) {
  const { i } = fieldsOf(move);
  if (!isIndex(i, COMETS)) throw badPlay();
  const me = state.who[pid], r = me?.rounds[state.part];
  if (!r || over(r) || r.missed.includes(i) || at.ms < r.firstMs + i * r.everyMs - EARLY_MS) return NOTHING;
  if (i === r.right) r.caught = i; else r.missed.push(i);
  me.touched = true;
  return { changed: 'own' };
}
export const finished = (state, pid) => over(state.who[pid].rounds[state.part]);

export function judge(state) {
  return { well: Object.fromEntries(Object.entries(state.who).map(([pid, me]) => [pid, total(me) >= RULES.goal])), touched: touchedOf(state) };
}
/** `mine`, como en una de elegir: el que ha cazado o, si no, el último que ha tocado. */
export const solution = (state, pid) => state.who[pid].rounds.map(({ question, reveal, missed, caught }) => ({ question, reveal, mine: caught ?? missed.at(-1) ?? null }));
