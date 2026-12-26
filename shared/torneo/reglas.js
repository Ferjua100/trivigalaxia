// TriviGalaxia · Modo torneo · LAS REGLAS (docs/TORNEO.md §4), puras: ni servidor, ni reloj, ni azar propio. `r` es un azar con semilla que da
// números de 0 a 1 (createRng() vale). Nada de aquí cambia lo que recibe, menos addToHistory. Todo lo que devuelve cabe en un JSON, salvo el Map de
// mentionsFor. Lo de orden interno (scoreOf, orderOf) no sale nunca del servidor.
//
//   persona   { id, played }   `played`, una línea por ronda ya cerrada: { points, hits, lights } (linesOf), o null si no la jugó
//   resultado lo que da un duelo acabado (duels.js, onOver): { id, rule, special, passes, questions, who, marks, won, tie, comeback, bridge, answers }
//             marks    { t4: [1, 0, 1] }     won, comeback  ['t4']     tie  ¿hubo desempate?     bridge  null | { planks, goal }
//             answers  { t4: [{ index, pack, type, long, correct, ms, blank }] }, sin las de desempate
import { BATCHES, BRIDGE, CUPS, LEAGUE, PACES, PAIRING, SKY, TIE, minutesOf } from './online.js';
import { GALAXY } from './galaxia.js';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const shuffle = (r, list) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };
/** Reparte n en g grupos lo más iguales posible, los grandes primero. */
const split = (n, g) => Array.from({ length: g }, (_, i) => Math.floor(n / g) + (i < n % g ? 1 : 0));

// ═════════════════════════ Cuántas rondas y copas (§4.3) ═════════════════════════
const cupsFor = (people) => (people >= CUPS.threeFrom ? 3 : people >= CUPS.twoFrom ? 2 : 1);
const legOf = (leg) => (typeof leg === 'number' ? { n: leg, of: 2 } : leg ?? { n: 1, of: 1 });
/** Parada y ceremonia entre las dos partes de una Sesión. */
const BETWEEN_LEGS_MIN = 3;
const MIN = 60_000;
/** Desde cuántas personas hay cuartos. */
const quartersFrom = (pace, leg) => (pace === 'corto' || leg.n > 1 ? CUPS.quartersFromShort : CUPS.quartersFrom);
const biggestCup = (people) => Math.ceil(people / cupsFor(people));

/**
 * Cuántas rondas, copas y preguntas. Con `msLeft` (hora de acabar), el primer plan que quepa de la lista de §4.3; en la primera parte de una Sesión se
 * guarda sitio para la segunda, en su versión corta. Si no cabe ninguno, el más corto y `fits: false`.
 * @param {{ people: number, pace?: string, difficulty?: number, rounds?: number|null, questions?: number|null, calm?: boolean, leg?: { n: number, of: number }|null, msLeft?: number|null, kind?: string }} o
 * @returns {{ roundsLeague: number, roundsCup: number, cups: number, questions: number, fits: boolean }}
 */
export function plan({ people, pace = 'normal', difficulty = 2, rounds = null, questions = null, calm = false, leg = null, msLeft = null, kind = 'class' }) {
  const part = legOf(leg), cups = cupsFor(people), q = questions ?? PACES[pace].questions, second = part.n > 1;
  const auto = pace === 'corto' || (people >= LEAGUE.easyFrom && difficulty === 1) ? LEAGUE.short : LEAGUE.auto;
  const league = second ? Math.min(rounds ?? LEAGUE.secondLeg, LEAGUE.secondLeg) : rounds ?? auto, cup = people >= quartersFrom(pace, part) ? 3 : 2;
  const chosen = { roundsLeague: league, roundsCup: cup, cups, questions: q };
  if (msLeft === null) return { ...chosen, fits: true };
  const list = [chosen];
  if (league > 1) list.push({ ...chosen, roundsLeague: league - 1 });
  if (cup > 2 && biggestCup(people) <= CUPS.maxForSemis) list.push({ ...chosen, roundsCup: 2 });
  if (q > 3) list.push({ ...chosen, questions: 3 });
  list.push({ ...chosen, questions: 3, roundsLeague: Math.min(league, LEAGUE.short), roundsCup: people >= CUPS.quartersFromShort ? 3 : 2 });
  const minutes = (one) => minutesOf({ ...one, people, difficulty, calm, short: pace === 'corto', friends: kind === 'friends' });
  const spare = part.n < part.of ? BETWEEN_LEGS_MIN + minutes(list.at(-1)) : 0;
  const found = list.find((one) => (minutes(one) + spare) * MIN <= msLeft);
  return { ...(found ?? list.reduce((a, b) => (minutes(b) < minutes(a) ? b : a))), fits: Boolean(found) };
}

/**
 * Las preguntas cortas (de elegir y de verdadero o falso) que pide como poco un torneo así, con una tanda por ronda: las largas van aparte y no cuentan.
 * @param {{ roundsLeague: number, roundsCup: number, questions: number, galaxy?: boolean }} plan galaxy: con la Copa Galaxia, que es una ronda más
 */
export const shortsNeeded = ({ roundsLeague, roundsCup, questions, galaxy = false }) => (roundsLeague + roundsCup + (galaxy ? 1 : 0)) * (questions + BATCHES.spare);
/** El aviso de quien lo crea, si con lo elegido no llega. `packs`, los de GET /api/tournaments/options. @returns {string|null} */
export function shortsWarning({ packs, level, plan: one }) {
  const need = shortsNeeded(one), have = sum(packs.map(({ shorts }) => shorts?.[level] ?? need));
  if (have >= need) return null;
  return `Para un torneo hacen falta unas ${need} preguntas de elegir o de verdadero y falso, y aquí hay ${have === 0 ? 'ninguna' : have}. Añade otro planeta.`.replace('hay ninguna', 'no hay ninguna');
}

/**
 * Copas y rondas de copa al repartirlas, con quienes hay en ese momento. Con hora de acabar, quien ha llegado tarde no añade cuartos si con eso se pasa.
 * @returns {{ roundsCup: number, cups: number }}
 */
export function cupsPlan({ people, pace = 'normal', difficulty = 2, questions = 5, calm = false, leg = null, msLeft = null, kind = 'class', planned = null }) {
  const cups = cupsFor(people), must = biggestCup(people) > CUPS.maxForSemis;
  if (must || people < quartersFrom(pace, legOf(leg)) || (planned === 2 && msLeft !== null)) return { roundsCup: must ? 3 : 2, cups };
  const fits = msLeft === null || minutesOf({ people, roundsLeague: 0, roundsCup: 3, questions, difficulty, calm, short: pace === 'corto', friends: kind === 'friends' }) * MIN <= msLeft;
  return { roundsCup: fits ? 3 : 2, cups };
}

// ═════════════════════════ Rondas sorpresa (§4.7) ═════════════════════════
/** Las que podrían salir en una ronda de en medio: son las cartas del sorteo. @returns {string[]} */
export function specialsFor({ used = [], questions = 5, packs = 1, longs = 0 }) {
  const count = (value) => (Array.isArray(value) ? value.length : Number(value));
  return [...(questions >= 5 && count(packs) >= 2 ? ['dos-rumbos'] : []), 'eclipse', ...(questions >= 5 && count(longs) >= 2 ? ['manos'] : [])].filter((id) => !used.includes(id));
}
/**
 * Qué ronda sorpresa toca. La primera, ninguna; la última, siempre Puente si hay dos o más.
 * @param {{ round: number, rounds: number, used: string[], questions: number, packs: number, longs: number }} o round, desde 1; longs, largas por tanda
 * @returns {string|null} id de SPECIALS
 */
export function drawSpecial(r, { round, rounds, used = [], questions = 5, packs = 1, longs = 0 }) {
  if (round <= 1) return null;
  if (round >= rounds && rounds >= BRIDGE.fixedFromRounds) return 'puente';
  const cards = specialsFor({ used, questions, packs, longs });
  return cards.length ? cards[Math.floor(r() * cards.length)] : null;
}

// ═════════════════════════ Parejas (§4.4) ═════════════════════════
/** Grupos de dos, y uno de tres si son impares. */
const groups = (n) => (n < 2 ? [] : n % 2 ? [3, ...Array((n - 3) / 2).fill(2)] : Array(n / 2).fill(2));
const pairKey = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
/** Quién ha jugado con quién, y cuántos duelos de tres lleva cada cual. */
export const newHistory = () => ({ met: {}, trios: {} });
/** Apunta un duelo. @param {string[]|{ who: string[] }} group */
export function addToHistory(history, group) {
  const who = Array.isArray(group) ? group : group.who;
  who.forEach((a, i) => who.slice(i + 1).forEach((b) => { const key = pairKey(a, b); history.met[key] = (history.met[key] ?? 0) + 1; }));
  if (who.length === 3) for (const id of who) history.trios[id] = (history.trios[id] ?? 0) + 1;
  return history;
}
/** ¿Se han enfrentado ya todos los de ese grupo? Para «¡Ya os conocéis!». */
export const haveMet = (history, a, b) => (history.met[pairKey(a, b)] ?? 0) > 0;

/**
 * Parejas, y un duelo de tres si son impares: con resultados parecidos y sin repetir rival. Seis salidas distintas, cada una mejorada cambiando
 * personas de sitio mientras baje el coste; gana la más barata. En la primera ronda de un torneo repetido se le da la historia del anterior.
 * Salen barajadas, los duelos y quien va en cada uno: tal cual, irían de quienes mejor van a quienes peor, y el orden viaja y se ve (§4.4).
 * @param {string[]} ids @param {(id: string) => number} score @param {{ sizes?: number[] }} [o] de cuántas personas es cada duelo @returns {string[][]}
 */
export function pairUp(r, ids, score, history, { sizes = groups(ids.length) } = {}) {
  const n = ids.length;
  if (n < 2) return [];
  // por números, que se mira miles de veces
  const value = ids.map((id) => score(id)), trio = ids.map((id) => PAIRING.trio * (history.trios[id] ?? 0));
  const cost = ids.map((a, i) => ids.map((b, j) => (i === j ? 0 : (value[i] - value[j]) ** 2 + PAIRING.met * (history.met[pairKey(a, b)] ?? 0) ** 2)));
  const costOf = (g) => (g.length === 2 ? cost[g[0]][g[1]] : cost[g[0]][g[1]] + cost[g[0]][g[2]] + cost[g[1]][g[2]] + trio[g[0]] + trio[g[1]] + trio[g[2]]);
  const all = ids.map((_, i) => i);
  let best = null;
  for (let t = 0; t < PAIRING.tries; t++) {
    const line = shuffle(r, all), out = [];
    if (t < 2) line.sort((a, b) => value[b] - value[a]);
    let at = 0;
    for (const size of t % 2 ? [...sizes].reverse() : sizes) { out.push(line.slice(at, at + size)); at += size; }
    const costs = out.map(costOf);
    for (let better = true; better;) {
      better = false;
      for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) for (let i = 0; i < out[a].length; i++) for (let j = 0; j < out[b].length; j++) {
        const [x, y] = [out[a][i], out[b][j]];
        out[a][i] = y; out[b][j] = x;
        const [ca, cb] = [costOf(out[a]), costOf(out[b])];
        if (ca + cb < costs[a] + costs[b] - 1e-9) { costs[a] = ca; costs[b] = cb; better = true; } else { out[a][i] = x; out[b][j] = y; }
      }
    }
    const total = sum(costs);
    if (!best || total < best.total) best = { out, total };
  }
  return shuffle(r, best.out).map((g) => shuffle(r, g).map((i) => ids[i]));
}

// ═════════════════════════ El orden interno (§4.4) ═════════════════════════
const NONE = { points: 0, hits: 0, lights: 0 };
/** Lo de cada persona contando las rondas que no jugó: valen su media o, si no jugó ninguna, la del grupo. */
function totalsOf(people) {
  const rounds = Math.max(0, ...people.map(({ played = [] }) => played.length)), mean = (list) => Object.fromEntries(Object.keys(NONE).map((key) => [key, list.length ? sum(list.map((line) => line[key])) / list.length : 0]));
  const lines = new Map(people.map(({ id, played = [] }) => [id, played.filter(Boolean)])), group = mean([...lines.values()].flat());
  return new Map([...lines].map(([id, own]) => { const one = own.length ? mean(own) : group; return [id, Object.fromEntries(Object.keys(NONE).map((key) => [key, one[key] * rounds]))]; }));
}
/** Con lo que se comparan dos personas al emparejar: puntos y, muy por debajo, aciertos. */
const compared = ({ points, hits }) => points + hits / 20;
/** Puntos internos de una persona dentro de su grupo. @param {object} persona @param {object[]} grupo todas las del torneo */
export const scoreOf = (persona, grupo) => compared(totalsOf(grupo.some(({ id }) => id === persona.id) ? grupo : [...grupo, persona]).get(persona.id));
/** Los de todas de una vez. @returns {Map<string, number>} */
export const scoresOf = (personas) => new Map([...totalsOf(personas)].map(([id, total]) => [id, compared(total)]));
/** @returns {string[]} ids, de quien mejor va a quien peor: puntos, aciertos, luces y sorteo */
export function orderOf(r, personas) {
  const total = totalsOf(personas), near = (a, b) => (Math.abs(a - b) < 1e-9 ? 0 : a - b);
  return shuffle(r, personas.map(({ id }) => id)).sort((a, b) => near(total.get(b).points, total.get(a).points) || near(total.get(b).hits, total.get(a).hits) || near(total.get(b).lights, total.get(a).lights));
}

// ═════════════════════════ Las copas (§4.5) ═════════════════════════
/** Grupos de dos y de tres que dan justo m ganadores con n personas. */
const groupsInto = (n, m) => (m * 2 <= n && n <= m * 3 ? split(n, m) : null);
/** Las rondas de una copa de `k` en `left` rondas, con los duelos de tres justos; null si no cierra exactamente en esas. */
function closing(k, left) {
  if (left === 1) return k === 2 || k === 3 ? { sizes: [[k]], trios: k - 2 } : null;
  let best = null;
  for (let m = 2; m * 2 <= k; m++) {
    const now = groupsInto(k, m), next = now && closing(m, left - 1);
    if (!next) continue;
    const trios = now.filter((size) => size === 3).length + next.trios;
    if (!best || trios < best.trios) best = { sizes: [now, ...next.sizes], trios };
  }
  return best;
}
/**
 * El cuadro de una copa: de cuántas personas es cada duelo, ronda a ronda, hasta la final. Puede acabar una ronda antes de las que quedan.
 * @returns {number[][]|null} null: ya son finalistas (2 o 3), o no cierra
 */
export function bracket(alive, left) {
  for (let rounds = left; rounds >= 2; rounds--) { const found = closing(alive, rounds); if (found) return found.sizes; }
  return null;
}

/**
 * Reparte las copas: trozos iguales del orden interno, con el nombre sorteado y la lista barajada; si una lleva a alguien más, cuál también se
 * sortea. Salen por orden alfabético.
 * @param {string[]} ids en el orden de orderOf()
 * @returns {Array<{ id: string, who: string[], alive: string[], reached: Record<string, number> }>} reached: rondas de copa pasadas
 */
export function makeCups(r, ids) {
  const names = shuffle(r, CUPS.ids);
  let at = 0;
  return shuffle(r, split(ids.length, cupsFor(ids.length))).map((size, i) => { const who = shuffle(r, ids.slice(at, at + size)); at += size; return { id: names[i], who, alive: [...who], reached: Object.fromEntries(who.map((id) => [id, 0])) }; })
    .filter(({ who }) => who.length).sort((a, b) => (a.id < b.id ? -1 : 1));
}
const copyCups = (cups) => cups.map((cup) => ({ ...cup, who: [...cup.who], alive: [...cup.alive], reached: { ...cup.reached } }));
/** Cambia a alguien de copa: cada persona está en una sola. */
function moveTo(cups, id, cup) {
  for (const other of cups) if (other !== cup) { other.who = other.who.filter((one) => one !== id); other.alive = other.alive.filter((one) => one !== id); }
  if (!cup.who.includes(id)) cup.who.push(id);
  cup.reached[id] ??= 0;
  if (!cup.alive.includes(id)) cup.alive.push(id);
}
/** Vivos que hacen falta para no repescar, según las rondas que quedan. */
const LEAST = { 1: 2, 2: 4, 3: 8 };

/**
 * Los duelos de una ronda de copa, con las reglas de cuando falta gente.
 * @param {{ cups: object[], left: number, here: Iterable<string>, order: string[], score: (id: string) => number, history: object }} o
 *        left: rondas de copa que quedan, contando esta · here: quiénes están · order: el de orderOf() al repartirlas
 * @returns {{ duels: Array<{ who: string[], cup: string|null, passes: number }>, crowd: string[], cups: object[], back: string[] }}
 *          crowd: quienes no juegan duelo (en la final, la grada; antes, una persona como mucho) · back: quienes vuelven a su copa
 */
export function cupRound(r, { cups, left, here, order, score, history }) {
  const on = new Set(here), place = new Map(order.map((id, i) => [id, i])), at = (id) => place.get(id) ?? order.length, list = copyCups(cups), duels = [], back = [];
  for (const cup of list) {
    cup.alive = cup.alive.filter((id) => on.has(id));
    const pool = cup.who.filter((id) => on.has(id) && !cup.alive.includes(id)).sort((a, b) => cup.reached[b] - cup.reached[a] || at(a) - at(b));
    while (cup.alive.length < LEAST[left] && pool.length) { back.push(pool[0]); cup.alive.push(pool.shift()); }
    // más de las que pueden cerrar en estas rondas (solo si se ha cortado el torneo): siguen las que mejor iban
    if (cup.alive.length > 3 ** left) cup.alive = [...cup.alive].sort((a, b) => cup.reached[b] - cup.reached[a] || at(a) - at(b)).slice(0, 3 ** left);
  }
  if (left === 1) {
    for (const cup of list) {
      if (cup.alive.length !== 1) continue;
      const playing = new Set(list.flatMap(({ alive }) => alive)), best = [...on].filter((id) => !playing.has(id)).sort((a, b) => at(a) - at(b))[0];
      if (best !== undefined) { moveTo(list, best, cup); back.push(best); continue; }
      const two = list.find((other) => other !== cup && other.alive.length === 2), three = list.find((other) => other.alive.length === 3);
      if (two) moveTo(list, cup.alive[0], two); else if (three) moveTo(list, [...three.alive].sort((a, b) => at(b) - at(a))[0], cup);
    }
    const finals = list.filter(({ alive }) => alive.length), playing = new Set(finals.flatMap(({ alive }) => alive));
    return { duels: finals.map(({ id, alive }) => ({ who: shuffle(r, alive), cup: id, passes: 1 })), crowd: [...on].filter((id) => !playing.has(id)), cups: finals, back };
  }
  for (const cup of list) {
    const sizes = bracket(cup.alive.length, left)?.[0];
    if (!sizes) continue; // ya son finalistas: esta ronda, duelo de luces
    // La lista se dobla por la mitad: quien mejor llega, con quien peor llega.
    const seed = new Map([...cup.alive].sort((a, b) => at(a) - at(b)).map((id, i) => [id, i])), half = sizes.length;
    const folded = (id) => { const i = seed.get(id); return i < half ? i : 2 * half - 1 - (i % (2 * half)); };
    for (const who of pairUp(r, cup.alive, (id) => -1.2 * folded(id), history, { sizes })) duels.push({ who, cup: cup.id, passes: 1 });
  }
  const busy = new Set(duels.flatMap(({ who }) => who)), rest = [...on].filter((id) => !busy.has(id));
  let crowd = [];
  if (rest.length === 1) {
    const size = (duel) => list.find(({ id }) => id === duel.cup).alive.length, duel = duels.filter(({ who }) => who.length === 2).sort((a, b) => size(a) - size(b))[0];
    if (duel) { duel.who = shuffle(r, [...duel.who, rest[0]]); moveTo(list, rest[0], list.find(({ id }) => id === duel.cup)); } else crowd = rest;
  } else for (const who of pairUp(r, rest, score, history)) duels.push({ who, cup: null, passes: passesOf(who.length) });
  return { duels, crowd, cups: list.filter(({ alive }) => alive.length), back };
}
/** Cuántos pasan en un duelo de clasificación o de luces. */
export const passesOf = (people) => (people === 3 ? 2 : 1);

/** Las copas, con lo que ha pasado en esos duelos. @param {Array<{ cup: string|null, won: string[] }>} resultados */
export function advance(cups, resultados) {
  return copyCups(cups).map((cup) => {
    const won = resultados.filter((one) => one.cup === cup.id).flatMap((one) => one.won ?? []).filter((id) => cup.who.includes(id));
    if (!won.length) return cup; // no jugaba: sus finalistas siguen siéndolo
    for (const id of won) cup.reached[id] = (cup.reached[id] ?? 0) + 1;
    return { ...cup, alive: won };
  });
}
/** «Ir ya a la Gran Final»: de cada copa, los dos mejores que estén (o los tres, si solo quedan tres). Después, cupRound con left: 1. */
export function cutToFinal(cups, { here, order }) {
  const on = new Set(here), at = (id) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return copyCups(cups).map((cup) => {
    const alive = cup.alive.filter((id) => on.has(id)).sort((a, b) => cup.reached[b] - cup.reached[a] || at(a) - at(b));
    return { ...cup, alive: alive.length === 3 ? alive : alive.slice(0, 2) };
  });
}

// ═════════════════════════ El duelo (§4.1) ═════════════════════════
/** Luces de unas marcas: una por acierto, y dos en la última. */
export const lightsOf = (marks, questions) => sum(marks.slice(0, questions).map((on, i) => (on ? (i === questions - 1 ? 2 : 1) : 0)));
export const maxLights = (questions) => questions + 1;
/** Tablas que hacen falta para cruzar el Puente. */
export const bridgeGoal = (people, questions) => Math.ceil(people * maxLights(questions) * BRIDGE.goal);

/**
 * Quién pasa. Se puede llamar en cualquier momento del duelo; al acabar las preguntas, `needsTie` dice si hace falta otra y para quiénes.
 * @param {object} o
 * @param {Array<{ id: string, marks: number[], ms: number, out?: boolean, plus?: number }>} o.people ms: tiempo sumado (en blanco, el tiempo entero); out: no está; plus: luces aparte (las de su equipo, §24)
 * @param {number} o.passes cuántas pasan @param {Array<Record<string, { ok: boolean, ms: number }>>} [o.ties] los desempates ya jugados
 * @param {Function} [o.r] azar para «Decide la moneda»: con la misma semilla, el mismo resultado @param {boolean} [o.over] ya no se pregunta más
 * @returns {{ order: string[], won: string[], needsTie: string[]|null, comeback: string[], tied: string[], coin: boolean }}
 *          tied: quienes han empatado, aunque ya esté resuelto · coin: lo ha decidido la moneda
 */
export function duelRank({ people, questions, passes, ties = [], r = () => 0.5, over = false }) {
  const by = new Map(people.map((one) => [one.id, one])), lights = new Map(people.map(({ id, marks, plus = 0 }) => [id, lightsOf(marks, questions) + plus])), hits = (id) => sum(by.get(id).marks.slice(0, questions).map(Number));
  const coins = new Map(shuffle(r, people.map(({ id }) => id)).map((id, i) => [id, i]));
  const order = people.map(({ id }) => id).sort((a, b) => lights.get(b) - lights.get(a) || hits(b) - hits(a) || by.get(a).ms - by.get(b).ms || coins.get(a) - coins.get(b));
  const edge = lights.get(order[passes - 1]), level = order.length > passes && lights.get(order[passes]) === edge;
  const tied = level ? order.filter((id) => lights.get(id) === edge) : [];
  let won = level ? order.filter((id) => lights.get(id) > edge) : order.slice(0, passes), open = tied, places = passes - won.length, coin = false;
  for (const round of level ? ties : []) {
    if (!open.length) break;
    const right = open.filter((id) => round[id]?.ok).sort((a, b) => round[a].ms - round[b].ms || coins.get(a) - coins.get(b));
    if (right.length >= places) {
      coin = right.length > places && round[right[places - 1]].ms === round[right[places]].ms;
      won = [...won, ...right.slice(0, places)];
      open = [];
    } else { won = [...won, ...right]; places -= right.length; open = open.filter((id) => !right.includes(id)); }
  }
  let needsTie = null;
  if (open.length && !over && ties.length < TIE.max && open.some((id) => !by.get(id).out)) needsTie = order.filter((id) => open.includes(id));
  else if (open.length) { // más aciertos, menos tiempo y sorteo: ya van en ese orden
    const last = order.filter((id) => open.includes(id)), [a, b] = [last[places - 1], last[places]];
    coin = hits(a) === hits(b) && by.get(a).ms === by.get(b).ms;
    won = [...won, ...last.slice(0, places)];
  }
  // Remontada: antes de la última estaba por debajo de quien ocupaba la última plaza que pasa.
  const played = people.some(({ marks }) => marks.length >= questions), before = new Map(people.map(({ id, marks }) => [id, sum(marks.slice(0, questions - 1).map(Number))]));
  const cut = [...before.values()].sort((a, b) => b - a)[passes - 1];
  const comeback = !needsTie && played && people.length > passes ? won.filter((id) => before.get(id) < cut) : [];
  return { order: [...won, ...order.filter((id) => !won.includes(id))], won, needsTie, comeback, tied, coin };
}

/** Lo que apunta cada persona por su duelo, para `persona.played`. Puente: cruzar es ganar; si no, un punto y ni ganado ni perdido. */
export function linesOf({ who, marks, won, questions, special = null }) {
  const line = (id) => { const own = marks[id] ?? []; return { points: won.includes(id) ? LEAGUE.winPoints : special === 'puente' ? LEAGUE.neutralPoints : 0, hits: sum(own.slice(0, questions).map(Number)), lights: lightsOf(own, questions) }; };
  return Object.fromEntries(who.map((id) => [id, line(id)]));
}

// ═════════════════════════ La Copa Galaxia (§24) ═════════════════════════
/**
 * ¿Se juega? null: sí. Si no, la primera razón, que es la que ve el profe en su barra.
 * @param {{ skip?: boolean, leg?: { n: number, of: number }|null, people: number, teams: number, msLeft?: number|null, needMs?: number }} o
 *        skip: la ha quitado el profe · people: con cuántos se cuenta · teams: copas con alguien que las lleve · needMs: lo que falta hasta que acabe el torneo, contándola a ella
 * @returns {null|'part'|'skip'|'people'|'cups'|'time'} part: falta la segunda parte de la Sesión
 */
export function galaxyWhy({ skip = false, leg = null, people, teams, msLeft = null, needMs = 0 }) {
  const part = legOf(leg);
  if (part.n < part.of) return 'part';
  if (skip) return 'skip';
  if (people < Math.max(GALAXY.minPeople, teams * GALAXY.perTeam)) return 'people'; // con tres copas, doce
  if (teams < GALAXY.minTeams) return 'cups';
  return msLeft !== null && needMs > msLeft ? 'time' : null;
}

/**
 * Quién lleva cada equipo: quien ha ganado esa copa o, si ya no está, otra persona de su final, la que mejor iba. De una copa que no ha ganado nadie, o
 * sin nadie de su final, no hay equipo.
 * @param {Array<{ cup: string, who: string[], won: string[]|null }>} finals @param {{ here: Iterable<string>, order: string[] }} o order: el de orderOf() al repartir las copas
 * @returns {Array<{ cup: string, lead: string, instead: string|null }>} instead: quien ganó la copa, si no está y la lleva otra persona
 */
export function teamLeads(finals, { here, order }) {
  const on = new Set(here), at = (id) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return finals.filter(({ won }) => won?.length).flatMap(({ cup, who, won }) => {
    const lead = [...won, ...[...who].sort((a, b) => at(a) - at(b))].find((id) => on.has(id));
    return lead === undefined ? [] : [{ cup, lead, instead: won.includes(lead) ? null : won[0] }];
  });
}

/** Cuántos hacen falta para que se encienda la luz de un equipo, sin contar a quien lo lleva. */
export const halfOf = (people) => Math.ceil(people * GALAXY.half);
/** Lo probable que es que acierte al menos la mitad, con lo probable que es que acierte cada cual. */
function chanceOfHalf(chances) {
  const some = [1]; // some[i]: que acierten justo i
  for (const p of chances) { some.push(0); for (let i = some.length - 1; i > 0; i--) some[i] = some[i] * (1 - p) + some[i - 1] * p; some[0] *= 1 - p; }
  return sum(some.slice(halfOf(chances.length)));
}
/**
 * Los equipos: uno por copa, iguales en tamaño (una persona más como mucho, y a cuál le toca se sortea). Se reparten para que de todos se esperen las
 * mismas luces, contando la de quien lo lleva y la del equipo, según el sitio de cada cual en el orden interno. Varias salidas al azar, cada una mejorada
 * cambiando personas de equipo, y a suertes entre las que quedan igual de bien. El orden interno no sale de aquí: cada lista va barajada.
 * @param {Array<{ cup: string, lead: string }>} leads lo de teamLeads() @param {{ here: Iterable<string>, order: string[] }} o here: todas las personas que juegan
 * @returns {Array<{ cup: string, lead: string, crew: string[] }>} lo que trae cada uno y `crew`, el resto del equipo
 */
export function makeTeams(r, leads, { here, order }) {
  const { best, worst } = GALAXY.likely, end = Math.max(1, order.length - 1), place = new Map(order.map((id, i) => [id, i]));
  const chance = (id) => best - ((best - worst) * (place.get(id) ?? end / 2)) / end; // quien ha llegado tarde, en el medio
  const leading = new Set(leads.map(({ lead }) => lead)), rest = [...here].filter((id) => !leading.has(id)), p = rest.map(chance), own = leads.map(({ lead }) => chance(lead));
  const sizes = shuffle(r, split(rest.length + leads.length, leads.length)).map((size) => size - 1), found = [];
  const lightsFor = (crew, i) => own[i] + chanceOfHalf(crew.map((one) => p[one])), apart = (list) => { const mean = sum(list) / list.length; return sum(list.map((one) => (one - mean) ** 2)); };
  for (let t = 0; t < GALAXY.tries; t++) {
    const line = shuffle(r, rest.map((_, i) => i));
    let at = 0;
    const crews = sizes.map((size) => line.slice(at, (at += size))), lights = crews.map(lightsFor);
    let cost = apart(lights);
    for (let better = true; better;) {
      better = false;
      for (let a = 0; a < crews.length; a++) for (let b = a + 1; b < crews.length; b++) for (let i = 0; i < crews[a].length; i++) for (let j = 0; j < crews[b].length; j++) {
        const [x, y] = [crews[a][i], crews[b][j]], before = [lights[a], lights[b]];
        crews[a][i] = y; crews[b][j] = x;
        lights[a] = lightsFor(crews[a], a); lights[b] = lightsFor(crews[b], b);
        const now = apart(lights);
        if (now < cost - 1e-9) { cost = now; better = true; } else { crews[a][i] = x; crews[b][j] = y; [lights[a], lights[b]] = before; }
      }
    }
    found.push({ crews, spread: Math.max(...lights) - Math.min(...lights) });
  }
  const least = Math.min(...found.map(({ spread }) => spread)), good = found.filter(({ spread }) => spread <= least + GALAXY.near), { crews } = good[Math.floor(r() * good.length)];
  return leads.map((one, i) => ({ ...one, crew: shuffle(r, crews[i].map((at) => rest[at])) }));
}
/** A qué equipo va quien llega con los equipos ya hechos: al que tenga menos gente; si hay varios, a suertes. @param {Array<{ cup: string, crew: string[] }>} teams con quienes están @returns {string} su copa */
export function teamFor(r, teams) {
  const least = Math.min(...teams.map(({ crew }) => crew.length)), open = teams.filter(({ crew }) => crew.length === least);
  return open[Math.floor(r() * open.length)].cup;
}

/**
 * Quién cuenta en una pregunta ya cerrada, para teamLights(), y quién deja de contar desde la siguiente. Quien contesta cuenta siempre. Quien no contesta la
 * tiene en blanco, también si se ha desconectado: irse cuando no se sabe no sale a cuenta. Si además no está al corregirla, las siguientes ya no le cuentan,
 * hasta que vuelva: un corte de wifi cuesta una pregunta como mucho.
 * @param {string[]} who @param {{ right: Record<string, boolean>, here: Iterable<string>, absent?: string[] }} o right: solo quienes han contestado, y si han acertado
 *        here: quienes están al corregirla · absent: quienes ya no contaban; antes de la primera, quienes no estaban al abrirse la sala
 * @returns {{ did: Record<string, boolean>, absent: string[] }}
 */
export function teamCount(who, { right, here, absent = [] }) {
  const on = new Set(here), off = new Set(absent), answered = (id) => right[id] !== undefined;
  return { did: Object.fromEntries(who.filter((id) => answered(id) || !off.has(id)).map((id) => [id, right[id] ?? false])), absent: who.filter((id) => !answered(id) && !on.has(id)) };
}
/**
 * Las dos luces de cada equipo en una pregunta ya cerrada. La de quien lo lleva se enciende si acierta; si no cuenta, va con la de su equipo hasta
 * que vuelva. La del equipo, si acierta al menos la mitad de los demás. Con uno o dos contando se sabría quién ha fallado: si en algún equipo cuentan menos
 * de GALAXY.minCrew, esa luz es la misma para todos, la de todos los equipos juntos; y si ni juntos llegan, se enciende, que no cambia quién gana.
 * @param {Array<{ cup: string, lead: string, crew: string[] }>} teams
 * @param {Record<string, boolean>} did quién cuenta en esa pregunta, de teamCount(): true, ha acertado; false, ha fallado o la ha dejado en blanco. Quien no cuenta no sale
 * @returns {Record<string, { lead: boolean, crew: boolean }>} por copa
 */
export function teamLights(teams, did) {
  const half = (ids) => ids.filter((id) => did[id]).length >= halfOf(ids.length);
  const crews = teams.map(({ crew }) => crew.filter((id) => did[id] !== undefined)), all = crews.flat(), together = crews.some(({ length }) => length < GALAXY.minCrew);
  return Object.fromEntries(teams.map(({ cup, lead }, i) => {
    const crew = together ? all.length < GALAXY.minCrew || half(all) : half(crews[i]);
    return [cup, { lead: did[lead] ?? crew, crew }];
  }));
}
/** Las luces que lleva un equipo: las de quien lo lleva y las del resto. @param {{ lead: number[], crew: number[] }} marks */
export const teamTotal = (marks, questions) => lightsOf(marks.lead, questions) + lightsOf(marks.crew, questions);
/**
 * Quién gana la Copa Galaxia: el equipo con más luces. Si empatan, como en un duelo entre quienes los llevan (duelRank): hasta dos preguntas más y, si siguen
 * igual, quien lleva más luces suyas, menos tiempo, y la moneda.
 * @param {{ teams: Array<{ lead: string, marks: { lead: number[], crew: number[] }, ms: number, out?: boolean }>, questions: number, ties?: Array<Record<string, { ok: boolean, ms: number }>>, r?: Function, over?: boolean }} o
 *        ms, out: de quien lo lleva · ties: los desempates ya jugados, como en duelRank
 * @returns {{ won: string|null, needsTie: string[]|null, tied: string[], coin: boolean }} por quien lleva cada equipo
 */
export function teamRank({ teams, questions, ties = [], r, over = false }) {
  const { won, needsTie, tied, coin } = duelRank({ people: teams.map(({ lead, marks, ms, out }) => ({ id: lead, marks: marks.lead, plus: lightsOf(marks.crew, questions), ms, out })), questions, passes: 1, ties, r, over });
  return { won: won[0] ?? null, needsTie, tied, coin };
}

// ═════════════════════════ El cielo (§4.8) ═════════════════════════
/** @returns {1|2|3} el `stage`: el dibujo, a todo color, o con estrella fugaz */
export function skyOf({ lights, possible }) {
  const share = possible > 0 ? lights / possible : 0;
  return share >= SKY.star ? 3 : share >= SKY.color ? 2 : 1;
}
/** Cada cuántas luces sale un cartel con quien la enciende. */
export const roundLight = (people) => (people >= SKY.roundFrom ? SKY.roundBig : SKY.roundSmall);

// ═════════════════════════ Menciones (§4.9) ═════════════════════════
const inFinalCrowd = (duel, id) => duel.rule === 'final' && !(duel.finals ?? []).some(({ who }) => who.includes(id));
/**
 * El resumen que pide mentionsFor, con los resultados de los duelos tal como los da duels.js.
 * @param {{ people: Array<{ id: string, late?: boolean, cup?: string|null, retried?: boolean }>, duels: object[], lights: Array<{ id: string|null, n: number }> }} o
 *        `duels` van en orden, con su id (r2d3); el de la Copa Galaxia no da menciones, que es de equipos · cup: la copa ganada · retried: ha acertado un desquite · lights: quién ha encendido cada luz del cielo, en orden, con las que suma
 */
export function summaryOf({ people, duels: all, lights = [] }) {
  const duels = all.filter(({ rule }) => rule !== 'galaxy'), roundOf = ({ id }) => id.split('d')[0], rounds = new Set(duels.filter(({ rule }) => rule !== 'final').map(roundOf)).size;
  return {
    lights,
    people: people.map(({ id, late = false, cup = null, retried = false }) => {
      const mine = duels.filter(({ who }) => who.includes(id)), own = [], answers = mine.flatMap((duel) => duel.answers?.[id] ?? []), right = answers.filter(({ correct }) => correct);
      const out = { id, late, cup, retry: retried, back: 0, full: false, tie: false, best: 0, close: 0, near: [], bridge: [], rivals: [], crowd: 0, long: right.filter(({ long }) => long).length, slowest: Math.max(0, ...right.map(({ ms }) => ms)), fast: Math.min(Infinity, ...right.map(({ ms }) => ms)), packs: [...new Set(right.map(({ pack }) => pack))] };
      let streak = 0;
      for (const { correct } of answers) { streak = correct ? streak + 1 : 0; out.best = Math.max(out.best, streak); }
      for (const duel of mine) {
        if (inFinalCrowd(duel, id)) { out.crowd += (duel.answers?.[id] ?? []).filter(({ correct }) => correct).length; continue; }
        const { questions, special } = duel, match = duel.rule === 'final' ? { ...duel, ...duel.finals.find(({ who }) => who.includes(id)) } : duel, light = (one) => lightsOf(duel.marks[one] ?? [], questions);
        const rivals = match.who.filter((one) => one !== id), got = light(id), played = duel.marks[id] ?? [];
        own.push(got); out.rivals.push(...rivals);
        if (played.length >= questions && played.slice(0, questions).every(Boolean)) out.full = true;
        if (special === 'puente') { if (match.won.includes(id)) out.bridge.push(...rivals); continue; }
        if (match.tie && match.won.includes(id) && (match.tied ?? match.who).includes(id)) out.tie = true;
        const before = (one) => sum((duel.marks[one] ?? []).slice(0, questions - 1).map(Number));
        if (match.comeback.includes(id)) out.back = Math.max(out.back, match.who.map(before).sort((a, b) => b - a)[match.passes - 1] - before(id));
        const line = match.who.map(light).sort((a, b) => b - a);
        if (line.length > match.passes && line[match.passes - 1] - line[match.passes] <= 1) { out.close += 1; out.near.push(...rivals); }
      }
      return { ...out, more: own.length > 1 && own.at(-1) > own[0], always: own.length > 1 && own.every((n) => n > 0) && !late && new Set(mine.filter(({ rule }) => rule !== 'final').map(roundOf)).size === rounds };
    }),
  };
}

/**
 * Una mención por persona, todas verdad y ninguna repetida: es un emparejamiento. Empieza quien tiene menos entre qué elegir; quien ya sube a por una copa,
 * al final. A quien no le toque una propia se le da una con el nombre de alguien con quien jugó.
 * @param {object} resumen lo que da summaryOf() @returns {Map<string, { id: string, arg: null|number|string }>} arg: la luz, el planeta o la persona
 */
export function mentionsFor(r, { people, lights = [] }) {
  const holders = new Map(), give = (key, list) => { if (list.length) holders.set(key, list.map(({ id }) => id)); }, all = (test) => people.filter(test);
  const top = (value, least) => { const most = Math.max(...people.map(value)); return Number.isFinite(most) && most >= least ? all((one) => value(one) === most) : []; };
  give('remontada', top(({ back }) => back, 1)); give('todas', all(({ full }) => full)); give('desempate', all(({ tie }) => tie)); give('racha', top(({ best }) => best, 4));
  give('segunda', all(({ retry }) => retry)); give('cuerda', all(({ close }) => close >= 2)); give('manos', top(({ long }) => long, 2)); give('calma', top(({ slowest }) => slowest, 1));
  give('rayo', top(({ fast }) => -fast, -Infinity)); give('mas', all(({ more }) => more)); give('grada', top(({ crowd }) => crowd, 2)); give('siempre', all(({ always }) => always));
  const known = new Map(people.map((one) => [one.id, one])), lit = lights.filter(({ n }) => n > 0), who = ({ id }) => (known.has(id) ? [known.get(id)] : []);
  if (lit.length) { give('primera', who(lit[0])); give('ultima', who(lit.at(-1))); }
  let total = 0;
  const step = roundLight(people.length);
  for (const light of lit) { const before = Math.floor(total / step); total += light.n; const now = Math.floor(total / step); if (now > before) give(`luz:${now * step}`, who(light)); }
  for (const pack of new Set(people.flatMap(({ packs }) => packs))) give(`planeta:${pack}`, all(({ packs }) => packs.includes(pack)));
  // Primero, las más raras. Después, para quien se quede sin ninguna, las que llevan un nombre.
  const own = new Map(people.map(({ id }) => [id, shuffle(r, [...holders.keys()].filter((key) => holders.get(key).includes(id))).sort((a, b) => holders.get(a).length - holders.get(b).length)]));
  const named = new Map(people.map((one) => [one.id, [['puente', one.bridge], ['igualado', one.near], ['duelo', one.rivals]].flatMap(([key, list]) => shuffle(r, [...new Set(list)]).map((id) => `${key}:${id}`))]));
  const owner = new Map(), placed = new Set();
  const seek = (id, options, seen) => { for (const key of options(id)) { if (seen.has(key)) continue; seen.add(key); if (!owner.has(key) || seek(owner.get(key), options, seen)) { owner.set(key, id); placed.add(id); return true; } } return false; };
  const line = shuffle(r, people).sort((a, b) => Number(Boolean(a.cup)) - Number(Boolean(b.cup)) || own.get(a.id).length - own.get(b.id).length);
  for (const { id } of line) seek(id, (one) => own.get(one), new Set());
  const more = (one) => [...named.get(one), ...own.get(one)];
  for (const { id } of line) if (!placed.has(id)) seek(id, more, new Set());
  const out = new Map([...owner].map(([key, id]) => { const [mention, arg] = key.split(/:(.*)/s); return [id, { id: mention, arg: arg === undefined ? null : mention === 'luz' ? Number(arg) : arg }]; }));
  for (const { id } of people) if (!out.has(id)) out.set(id, { id: 'sumado', arg: null });
  return out;
}

// ═════════════════════════ Lo que ha hecho cada persona, para cobrar (§11) ═════════════════════════
/**
 * Cuentas de una persona en los duelos que ha jugado, con la forma que pide settle() (§18.3).
 * @returns {{ lights: number, duels: number, rounds: number, asked: number, answered: number, blank: number, comebacks: number, notGivingUp: boolean, answers: Array<{ correct: boolean, difficulty: number, crowd: boolean }> }}
 */
export function tallyOf(id, duels) {
  const out = { lights: 0, duels: 0, rounds: 0, asked: 0, answered: 0, blank: 0, comebacks: 0, notGivingUp: false, answers: [] };
  let dry = 0; // duelos seguidos sin ganar
  for (const duel of duels) {
    if (!duel.who.includes(id)) continue;
    const crowd = inFinalCrowd(duel, id), team = duel.rule === 'galaxy', lines = duel.answers?.[id] ?? [];
    out.rounds += team ? 0 : 1; out.asked += lines.length; out.lights += lightsOf(duel.marks[id] ?? [], duel.questions);
    for (const { blank, correct, difficulty } of lines) { if (blank) out.blank += 1; else { out.answered += 1; out.answers.push({ correct: Boolean(correct), difficulty, crowd }); } }
    if (crowd || team) continue; // la Copa Galaxia: cuentan sus respuestas y sus luces, y no es ni una ronda ni un duelo (§24.8)
    out.duels += 1;
    if (duel.comeback.includes(id)) out.comebacks += 1;
    if (duel.won.includes(id)) { if (dry >= 2) out.notGivingUp = true; dry = 0; } else if (duel.special !== 'puente') dry += 1; // no cruzar no es ni ganar ni no ganar
  }
  return out;
}
