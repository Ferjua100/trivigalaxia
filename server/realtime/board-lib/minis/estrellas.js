// «El Gran Viaje» en línea · MINIJUEGO «Estrellas dormidas» (cada uno). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   Para mirar, 3 s por pareja (9 o 12 s) y hasta 14 si hay mucho que leer; para unir, 20. 3 parejas en Fácil, 4 en los demás. Bien: todas, con un fallo como mucho. Con 5 fallos acaba.
//   Jugadas: { l, r }
import { MINI, MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, badPlay, dealQuestions, fieldsOf, isIndex, picturesOf, range, serveOne, touchedOf } from './comun.js';
import { lookSeconds, pairsFor } from './filtros.js';

export const id = 'estrellas';
const RULES = MINIS.estrellas;
const PLAYING = 1;          // el tramo de unir; en el de mirar no vale ninguna jugada
/** Lo que se tarda en leerlas todas y un poco más, para quedarse con ellas. */
const REMEMBER = 1.4;

/** ¿La explicación nombra algo de estas parejas? Por el principio de cada palabra: «Duro» también es «dura». */
const names = (text, words) => words.some((word) => word.toLowerCase().split(/[^\p{L}\d]+/u).some((w) => (w.length > 3 ? text.toLowerCase().includes(w.slice(0, -1)) : w === word.toLowerCase() && text.toLowerCase().split(/[^\p{L}\d]+/u).includes(w))));

/** La pregunta con solo `count` de sus parejas: las que menos hay que leer, que son las que el filtro ha medido. */
export function cut(q, count) {
  if (q.l.length === count) return q;
  const size = (i) => (q.li ? 0 : q.l[i].length) + (q.ri ? 0 : q.r[i].length);
  const keep = range(q.l.length).sort((a, b) => size(a) - size(b)).slice(0, count);
  const only = (list) => keep.map((i) => list[i]);
  const out = range(q.l.length).filter((i) => !keep.includes(i)).flatMap((i) => [q.l[i], q.r[i]]);
  return { ...q, x: names(q.x ?? '', out) ? '' : q.x, l: only(q.l), r: only(q.r), ...(q.li && { li: only(q.li) }), ...(q.ri && { ri: only(q.ri) }) };
}

export function create(material, players) {
  const dealt = dealQuestions(material, players, ['estrellas'], 1);
  if (!dealt) return null;
  let look = RULES.lookMs[0];
  const who = Object.fromEntries(players.map((p) => {
    const q = cut(dealt.get(p.id)[0], pairsFor(dealt.get(p.id)[0], p.difficulty)), served = serveOne(material, q);
    look = Math.max(look, q.l.length * RULES.lookPairMs, Math.ceil(lookSeconds(q, p.difficulty) * REMEMBER) * 1000);
    return [p.id, { ...served, pairs: [], last: null, misses: 0, touched: false, pictures: picturesOf([served.question]) }];
  }));
  return { id, parts: [{ id: 'mirar', ms: Math.min(look, RULES.lookMs[1]) }, { id: 'jugar', ms: RULES.playMs }], part: 0, quietMs: Math.min(look, RULES.lookMs[1]) + MINI.quietMs, who };
}
export function enterPart(state, i) { state.part = i; }

const all = (me) => me.pairs.length === me.right.length;
const over = (me) => all(me) || me.misses >= RULES.maxMisses;

export function view(state, pid) {
  const me = state.who[pid];
  if (!me) return { own: null, shared: {} };
  const { q, left, right } = me.question;
  return { own: { question: q, left, right, pairs: me.pairs.map((pair) => [...pair]), last: me.last, misses: me.misses, maxMisses: RULES.maxMisses, done: state.part === PLAYING && over(me) }, shared: {} };
}

export function play(state, pid, move) {
  const { l, r } = fieldsOf(move), me = state.who[pid];
  const size = me?.right.length ?? 4;
  if (!isIndex(l, size) || !isIndex(r, size)) throw badPlay();
  if (!me || state.part !== PLAYING || over(me) || me.pairs.some((pair) => pair[0] === l || pair[1] === r)) return NOTHING;
  const ok = me.right[l] === r;
  if (ok) me.pairs.push([l, r]); else me.misses += 1;
  me.last = { l, r, ok };
  me.touched = true;
  return { changed: 'own' };
}
export const finished = (state, pid) => state.part === PLAYING && over(state.who[pid]);

export function judge(state) {
  return { well: Object.fromEntries(Object.entries(state.who).map(([pid, me]) => [pid, all(me) && me.misses <= RULES.misses])), touched: touchedOf(state) };
}
/** `mine`, como al unir: para cada una de la izquierda, la suya, o null si no la ha despertado. */
export const solution = (state, pid) => {
  const { question, reveal, right, pairs } = state.who[pid];
  return [{ question, reveal, mine: right.map((_, l) => pairs.find((pair) => pair[0] === l)?.[1] ?? null) }];
};
