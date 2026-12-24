// «El Gran Viaje» en línea · MINIJUEGO «Todos en fila» (juntos). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   30 s (45 en Fácil), grupos de 2 a 4 (5 → 3 y 2; 6 → 3 y 3), pregunta del nivel más bajo del grupo. Cada uno mueve solo las suyas.
//   Dos intentos; al fallar el primero, las que están bien se quedan fijas. A los 8 s sin tocar, sus tarjetas quedan libres.
//   Jugadas: { do:'put', card, slot } · { do:'take', card } · { do:'ready' } · { do:'ask', slot }
//
// Una tarjeta es siempre de la misma persona. Si está QUIETA (8 s sin tocar teniendo algo que hacer, sin red o se ha ido), las suyas las puede
// mover cualquiera del grupo y no se la espera para «¡Listos!»; en cuanto vuelve a tocar algo, son otra vez solo suyas. Así nadie deja al grupo parado.
import { MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, badPlay, fieldsOf, forget, isIndex, picturesOf, quietMs, range, serveOne, touchedOf } from './comun.js';
import { readSeconds } from './filtros.js';

export const id = 'fila';
const RULES = MINIS.fila;
const GROUPS = Object.freeze({ 2: [2], 3: [3], 4: [4], 5: [3, 2], 6: [3, 3] });
const GOOD_SIZE = 4;        // con 3 tarjetas se acierta al azar una de cada tres veces
const OFFERED = 60;         // entre cuántas se busca una con más tarjetas que gente
const ASKING_MS = 3_000;    // lo que late un hueco por el que alguien pregunta

const shuffled = (list, rnd) => list.map((item) => [item, rnd()]).sort((a, b) => a[1] - b[1]).map(([item]) => item);
/** Puestos de la fila, de los más fáciles (los extremos) a los más difíciles (los de en medio). */
const fromTheEnds = (size) => range(size).map((i) => (i % 2 ? size - 1 - (i - 1) / 2 : i / 2));

/** Qué tarjetas (por su puesto bueno) le tocan a cada uno: las de los extremos, a los pequeños; si sobran, a los mayores. */
function hands(members, size, rnd) {
  const each = Math.floor(size / members.length), extra = size - each * members.length;
  const count = members.map((_, i) => each + (i >= members.length - extra ? 1 : 0));
  const sameLevel = members.every((m) => m.difficulty === members[0].difficulty);
  const places = sameLevel ? shuffled(range(size), rnd) : fromTheEnds(size);
  return members.map((_, i) => places.splice(0, count[i]));
}

export function create(material, players) {
  const sizes = GROUPS[players.length];
  if (!sizes) return null;
  // Juntos los del mismo nivel, para que la pregunta sirva a todos; entre iguales, por sorteo.
  const line = shuffled(players, material.rnd).sort((a, b) => a.difficulty - b.difficulty);
  const teams = sizes.map((size) => line.splice(0, size)), used = [], chosen = [];
  for (const members of teams) {
    const { difficulty } = members[0], rank = (q) => (q.o.length > members.length ? 0 : 2) + (q.o.length >= GOOD_SIZE ? 0 : 1);
    const found = material.pick({ mode: 'fila', difficulty, count: OFFERED }).filter((q) => q.o.length >= members.length).sort((a, b) => rank(a) - rank(b));
    const q = found.find((one) => !used.includes(one.id)) ?? found[0];
    if (!q) return null;
    used.push(q.id);
    chosen.push(q);
  }
  const ms = teams.some((members) => members[0].difficulty === 1) ? RULES.easyMs : RULES.playMs;
  const who = {}, groups = teams.map((members, g) => {
    const q = chosen[g], { question, right, reveal } = serveOne(material, q), size = right.length, owner = Array(size).fill(null);
    // Mientras se juega no se dice el nivel del más pequeño: ni `d`, ni el id de la pregunta, que lo lleva dentro. El id va con la solución (se marca como vista).
    const { d: _d, id: qid, ...face } = question;
    hands(members, size, material.rnd).forEach((places, i) => { for (const place of places) owner[right[place]] = members[i].id; });
    const readMs = Math.min(ms / 4, readSeconds(q, members[0].difficulty) * 1000); // antes de haber podido leer no se está quieto
    for (const m of members) who[m.id] = { group: g, touched: false, gone: false, quiet: false, since: readMs, pictures: picturesOf([question]) };
    // El orden del grupo, el de la partida: por niveles diría quién lleva el más bajo.
    return { members: players.filter((p) => members.includes(p)).map((p) => p.id), qid, question: face, right, reveal, owner, slots: Array(size).fill(null), fixed: Array(size).fill(false), try: 1, ready: [], asking: null, failed: false, ok: null };
  });
  return { id, parts: [{ id: 'jugar', ms }], part: 0, quietMs: quietMs(...chosen.map((q, g) => readSeconds(q, teams[g][0].difficulty))), groups, who };
}
export function enterPart(state, i) { state.part = i; }

const isFull = (g) => g.slots.every((card) => card !== null);
const isFixed = (g, card) => g.fixed[g.slots.indexOf(card)] === true;
const mayMove = (state, g, pid, card) => !isFixed(g, card) && (g.owner[card] === pid || state.who[g.owner[card]].quiet);

export function view(state, pid) {
  const me = state.who[pid];
  if (!me) return { own: null, shared: {} };
  const g = state.groups[me.group], cards = range(g.right.length);
  return {
    own: {
      group: [...g.members], question: g.question, mine: cards.filter((card) => g.owner[card] === pid), free: cards.filter((card) => g.owner[card] !== pid && mayMove(state, g, pid, card)),
      slots: [...g.slots], fixed: [...g.fixed], try: g.try, ready: [...g.ready], asking: g.asking?.slot ?? null, wrong: g.failed, right: g.ok, done: g.ok !== null,
    },
    shared: {},
  };
}

const isRight = (g) => g.slots.every((card, place) => card === g.right[place]);

/** Si ya han dado a «¡Listos!» todos los que están atentos, se mira. @returns {boolean} si se ha mirado */
function check(state, g, ms) {
  if (g.ok !== null || !g.ready.length || !isFull(g) || g.members.some((pid) => !state.who[pid].quiet && !g.ready.includes(pid))) return false;
  if (isRight(g)) g.ok = true;
  else if (g.try >= RULES.tries) g.ok = false;
  else {
    g.fixed = g.slots.map((card, place) => card === g.right[place]);
    g.slots = g.slots.map((card, place) => (g.fixed[place] ? card : null));
    Object.assign(g, { try: g.try + 1, failed: true, ready: [], asking: null });
    for (const pid of g.members) state.who[pid].since = Math.max(state.who[pid].since, ms);
  }
  return true;
}

export function play(state, pid, move, at) {
  const { do: what, card, slot } = fieldsOf(move), me = state.who[pid], g = me && state.groups[me.group], size = g?.right.length ?? 5;
  if (!['put', 'take', 'ready', 'ask'].includes(what) || (['put', 'take'].includes(what) && !isIndex(card, size)) || (['put', 'ask'].includes(what) && !isIndex(slot, size))) throw badPlay();
  if (!g || g.ok !== null) return NOTHING;
  if (what === 'ready') {
    if (!isFull(g) || g.ready.includes(pid)) return NOTHING;
    g.ready.push(pid);
  } else if (what === 'ask') {
    if (g.fixed[slot]) return NOTHING;
    g.asking = { slot, until: at.ms + ASKING_MS };
  } else {
    if (!mayMove(state, g, pid, card)) return NOTHING;
    const from = g.slots.indexOf(card);
    if (what === 'take') {
      if (from < 0) return NOTHING;
      g.slots[from] = null;
    } else {
      const there = g.slots[slot];
      if (there === card || (there !== null && !mayMove(state, g, pid, there))) return NOTHING;
      if (from >= 0) g.slots[from] = there; // las dos se cambian; si venía de la mano, la que estaba vuelve a la de su dueño
      g.slots[slot] = card;
    }
    g.ready = [];
    if (isFull(g)) for (const other of g.members) state.who[other].since = Math.max(state.who[other].since, at.ms); // ahora todos tienen algo que hacer: dar a «¡Listos!»
  }
  Object.assign(me, { touched: true, quiet: false, gone: false, since: Math.max(me.since, at.ms) });
  check(state, g, at.ms);
  return { changed: 'group', group: [...g.members] };
}

/** Quién está quieto y qué hueco ha dejado de latir. */
export function tick(state, at) {
  const group = [];
  for (const g of state.groups) {
    if (g.ok !== null) continue;
    let changed = false;
    if (g.asking && at.ms >= g.asking.until) { g.asking = null; changed = true; }
    for (const pid of g.members) {
      const me = state.who[pid], away = me.gone || (at.active ? !at.active.includes(pid) : false);
      // Quien ya ha puesto las suyas y espera a los demás no está quieto.
      const pending = isFull(g) ? !g.ready.includes(pid) : g.owner.some((owner, card) => owner === pid && !g.slots.includes(card));
      const quiet = away || (pending && at.ms - me.since >= RULES.freeMs);
      if (away && g.ready.includes(pid)) { g.ready = g.ready.filter((other) => other !== pid); changed = true; }
      if (quiet && !me.quiet) { me.quiet = true; changed = true; }
    }
    if (check(state, g, at.ms)) changed = true;
    if (changed) group.push(...g.members);
  }
  return group.length ? { changed: 'group', group } : NOTHING;
}

/** Se ha ido: sus tarjetas quedan libres en el siguiente segundo. */
export { forget };
export const finished = (state, pid) => state.groups[state.who[pid].group].ok !== null;

/** Si se acaba el tiempo, vale lo que haya puesto, se haya dado o no a «¡Listos!». */
export function judge(state) {
  for (const g of state.groups) g.ok ??= isRight(g);
  return { well: Object.fromEntries(Object.entries(state.who).map(([pid, me]) => [pid, state.groups[me.group].ok])), touched: touchedOf(state) };
}
/** `mine`: cómo ha quedado la fila del grupo, hueco a hueco. */
export const solution = (state, pid) => {
  const g = state.groups[state.who[pid].group];
  return [{ question: { id: g.qid, ...g.question }, reveal: g.reveal, mine: [...g.slots] }];
};
