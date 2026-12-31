// Clásicos · AJEDREZ · TORNEO: LAS REGLAS, puras (docs/TORNEO-AJEDREZ.md §4): quién juega con quién, quién descansa, cuántos puntos lleva cada cual,
// quiénes entran en el cuadro (dos semifinales y la Gran Final) y quién gana. Ni DOM, ni reloj, ni base: el azar entra por `r`, una función como Math.random.
// Las prueban tests/unit/torneo-ajedrez-reglas.test.js, de crear a la Copa. Lo demás (mensajes, momentos, topes y tiempos) está en ./torneo-online.js.
//
// Todo sale de una sola lista, `log`, con una línea por persona y ronda, que es lo mismo que se guarda en la base:
//   { round, white, black, won }      una partida. won: 'w' | 'b' | 'draw' | null (sin acabar: mientras, cuenta como tablas)
//   { round, rest: id }               descansa: un punto
//   { round, off: id }                no la juega (ha faltado, o aún no estaba): medio punto. NO está en la base: la pone `fromBase`, siempre, al leer
// `round` cuenta de corrido, también en las semifinales y la final. LOS PUESTOS DEL CUADRO SALEN SOLO DE LAS RONDAS DE ANTES: a `standing`, `seeds`,
// `ranking` y `cutReport` se les da el registro de esas, `before(log, rounds)`, y la tabla hecha con él. Lo que se juega después suma en los puntos de cada
// persona y sirve para emparejar y para los colores (`nextRound`, `semis`, `cupColours`: con todo lo jugado), y no cambia el cuadro.
// Los puntos van en MEDIOS (`half`): victoria 2, tablas 1. Así no hay decimales que comparar. Lo que ha hecho cada persona en una partida («Has comido 5
// piezas») no es de aquí: lo cuenta la pantalla con facts(), de views/ajedrez/voz.js (§6.5).
export const HALF = Object.freeze({ win: 2, draw: 1, loss: 0, rest: 2, off: 1, open: 1 });
const sum = (list) => list.reduce((a, b) => a + b, 0);
const shuffle = (r, list) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; } return out; };

// ═════════════════════════ Cuántas rondas ═════════════════════════
/** Todos contra todos hasta aquí. Y cuadro, con semifinales, desde aquí: cuando entra como mucho la mitad. Con menos, quedarse fuera señalaría a quien va por detrás. */
export const ALL_MAX = 6, CUP_MIN = 8;
export const hasCup = (people) => people >= CUP_MIN;
/** Cuántas personas pasan de las rondas a lo que viene: a las semifinales, cuatro; sin cuadro, dos a la final. */
export const places = (people) => (hasCup(people) ? 4 : 2);
/**
 * Rondas ANTES del cuadro. La cuenta: en cada ronda, quienes lo han ganado todo juegan entre sí y queda como mucho la mitad (hacia arriba). Tienen que quedar
 * tantas personas como sitios, o menos: con 32, 16, 8, 4; con 33 serían 17, 9, 5, y hace falta una ronda más. `people`: quienes juegan o descansan en la ronda 1.
 */
export const roundsFor = (people) => (people <= ALL_MAX ? (people % 2 ? people : people - 1) : people <= 32 ? 3 : 4);
/** Lo menos que se propone si hay prisa. Tampoco aquí se queda fuera quien lo haya ganado todo. De 8 a 16 personas, con dos rondas ya no hay más de cuatro. */
export const minRounds = (people) => (hasCup(people) && people <= 16 ? 2 : people <= 32 ? 3 : 4);
/** Lo que viene tras las rondas: semifinales y final, o solo la final. */
export const extra = (people) => (hasCup(people) ? 2 : 1);
/** Minutos por persona que se ofrecen. Las cortitas, SHORT. Mientras se juega la Gran Final, las demás mesas van a LAST, para que lleguen a verla. */
export const MINUTES = Object.freeze([5, 7, 10]), SHORT = 3, LAST = 5;
/** Lo que dura una ronda, en minutos: los dos relojes enteros, y dos para verse, colocarse y ver cómo ha quedado. Medido: casi siempre hay una mesa que lo apura. */
export const roundMinutes = (minutes) => minutes * 2 + 2;

// ── lo que cabe en una clase. `lesson`: lo que dura la clase, de timbre a timbre. Encender los portátiles sale de ahí
/** Entrar, ya con los portátiles encendidos · la Copa · encenderlos (supuesto: el contrato dice «5 o 10») · lo más que le puede quedar a una partida normal guardada (3 minutos en cada reloj). */
export const ENTER = 3, CEREMONY = 3, SETUP = 5, SAVED = 6;
/** La clase que se propone, y lo que se puede elegir. */
export const LESSON = Object.freeze({ usual: 45, min: 30, max: 60, step: 5 });
export const fits = (total, lesson) => SETUP + total <= lesson;
/** Lo que ocupa un día de rondas, en minutos. Las semifinales cuentan como una ronda. */
export const dayMinutes = (perDay, minutes) => ENTER + perDay * roundMinutes(minutes);
/** Dos rondas a siete minutos por persona es lo que se propone; si la clase es más corta, lo primero de esta lista que quepa. */
export const DAYS = Object.freeze([[2, 7], [2, 5], [1, 10], [1, 7], [1, 5]].map(([perDay, minutes]) => Object.freeze({ perDay, minutes })));
export const fitDay = (lesson = LESSON.usual) => DAYS.find(({ perDay, minutes }) => fits(dayMinutes(perDay, minutes), lesson)) ?? DAYS.at(-1);
/** Lo más que pueden durar las partidas a medias: los dos relojes de la que más tenga. @param {[number, number][]} banks en minutos */
export const resumeMinutes = (banks) => Math.ceil(Math.max(0, ...banks.map(([a, b]) => a + b)));
/** Lo que se anuncia al abrir un día de rondas: lo de ese día y lo que quedó a medias. */
export const todayMinutes = (perDay, minutes, resume = 0) => resume + dayMinutes(perDay, minutes);
/**
 * El día de la final. A diez minutos por persona; si ese día hay más cosas antes (las semifinales enteras, o partidas a medias), a los que quepan: siete, o cinco.
 * @param {{ lesson?: number, semis?: number, resume?: number }} o semis: a cuántos minutos se juegan ese día las semifinales enteras (0, ninguna) · resume: lo que dure lo guardado
 * @returns {{ minutes: number, total: number } | null} null: no cabe. La final pasa al siguiente día de clase, y se dice al acabar el día de antes
 */
export function finalDay({ lesson = LESSON.usual, semis = 0, resume = 0 } = {}) {
  for (const minutes of [10, 7, 5]) { const total = ENTER + resume + (semis ? roundMinutes(semis) : 0) + roundMinutes(minutes) + CEREMONY; if (fits(total, lesson)) return { minutes, total }; }
  return null;
}
/** Por jornadas no se empieza una ronda (ni las semifinales) si no queda ni para la mitad: se anuncia para el próximo día. `left`: minutos hasta el timbre. */
export const worth = (left, minutes) => left >= minutes + 2;
/** Qué toca cada día: números de ronda, 'semis' y, siempre en su propio día, 'final'. Las semifinales ocupan el sitio de una ronda. */
export function daysPlan(people, rounds, perDay) {
  const slots = [...Array.from({ length: rounds }, (_, i) => i + 1), ...(hasCup(people) ? ['semis'] : [])], out = [];
  for (let i = 0; i < slots.length; i += perDay) out.push(slots.slice(i, i + perDay));
  return [...out, ['final']];
}
/** Entrar y la ceremonia, en «Hoy». */
export const AROUND = ENTER + CEREMONY;
/**
 * Lo que propone el juego al crearlo. `free`: minutos hasta la hora de acabar, o null si no hay prisa.
 * Con hora, las rondas justas; si caben, con más minutos; si no caben, cinco minutos y las rondas que quepan.
 * @returns {{ rounds: number, minutes: number, total: number, fits: boolean }} total: minutos, entero, con las semifinales y la final
 */
export function proposal(people, free = null) {
  const want = roundsFor(people), make = (rounds, minutes, fits) => ({ rounds, minutes, total: AROUND + (rounds + extra(people)) * roundMinutes(minutes), fits });
  if (free === null) return make(want, 5, true);
  for (const minutes of [10, 7, 5]) { const one = make(want, minutes, true); if (one.total <= free) return one; }
  for (let rounds = want - 1; rounds >= minRounds(people); rounds--) { const one = make(rounds, 5, true); if (one.total <= free) return one; }
  return make(minRounds(people), 5, false);
}

// ═════════════════════════ Las cuentas ═════════════════════════
/**
 * Las líneas tal como salen de la base, donde una falta NO se guarda, con una línea `off` por persona y ronda cerrada en la que no está. Se llama siempre al leer.
 * Las cortitas (`cup: 'short'`) se saltan: deciden quién pasa, y no dan puntos ni son otra ronda.
 * @param {string[]} ids quienes están apuntados @param {object[]} all @param {number} rounds cuántas rondas se han cerrado, con las del cuadro si ya se han jugado
 */
export function fromBase(ids, all, rounds) {
  const rows = all.filter((l) => l.cup !== 'short');
  const seen = new Set(rows.flatMap((l) => [l.white, l.black, l.rest].filter((id) => id !== undefined).map((id) => `${l.round}·${id}`))), out = [...rows];
  for (let round = 1; round <= rounds; round++) for (const id of ids) if (!seen.has(`${round}·${id}`)) out.push({ round, off: id });
  return out;
}
/**
 * @param {string[]} ids @param {object[]} log solo de las rondas cerradas (o con la de ahora, para enseñar) @param {number} rounds cuántas son
 * @returns {Map<string, { half: number, perfect: boolean, power: number, deep: number, ahead: number, wins: number, games: number, here: number, rested: boolean, met: Map<string, number>, last: string|null, white: number, colour: string }>}
 *   half: medios puntos · power: los de sus rivales sumados (una ronda sin rival vale como uno normal) · deep: lo mismo, con los rivales de sus rivales · ahead: lo que llevaba al acabar cada ronda, sumado (quien ganó antes, más)
 *   perfect: lo ha ganado todo (o ha descansado) · games: jugadas · here: jugadas o descansadas · white: blancas menos negras · colour: el último
 */
export function standing(ids, log, rounds) {
  const all = new Map(ids.map((id) => [id, { half: 0, perfect: false, power: 0, deep: 0, ahead: 0, wins: 0, games: 0, rests: 0, here: 0, rested: false, met: new Map(), last: null, lastRound: 0, white: 0, colour: null, seen: 0 }]));
  /** Los medios puntos de una ronda. Se tienen desde entonces: cuentan una vez por cada ronda que queda. */
  const gets = (p, half, round) => { p.half += half; p.ahead += half * (rounds - round + 1); p.seen++; };
  for (const line of log) {
    if (line.rest !== undefined) { const p = all.get(line.rest); if (p) { gets(p, HALF.rest, line.round); p.rested = true; p.rests++; } continue; }
    if (line.off !== undefined) { const p = all.get(line.off); if (p) gets(p, HALF.off, line.round); continue; }
    for (const [me, other, side] of [[line.white, line.black, 'w'], [line.black, line.white, 'b']]) {
      const p = all.get(me);
      if (!p) continue;
      gets(p, line.won === null ? HALF.open : line.won === 'draw' ? HALF.draw : line.won === side ? HALF.win : HALF.loss, line.round);
      if (line.won === side) p.wins++;
      p.games++;
      p.met.set(other, (p.met.get(other) ?? 0) + 1);
      if (line.round >= p.lastRound) { p.last = other; p.lastRound = line.round; p.colour = side; }
      p.white += side === 'w' ? 1 : -1;
    }
  }
  // en dos vueltas: primero los puntos de todo el mundo y luego la fuerza de los rivales. En una sola, dependía de en qué orden se leyera a la gente
  for (const p of all.values()) if (p.seen < rounds) p.half += (rounds - p.seen) * HALF.off;      // por si falta alguna línea; lo normal es que las ponga fromBase
  for (const p of all.values()) {
    p.here = p.games + p.rests;
    p.perfect = rounds > 0 && p.half === rounds * HALF.win;
    p.power = sum([...p.met].map(([id, n]) => (all.get(id)?.half ?? 0) * n));
  }
  for (const p of all.values()) p.power += Math.max(0, rounds - p.games) * rounds;         // una ronda sin rival cuenta como un rival que va a la mitad
  for (const p of all.values()) p.deep = sum([...p.met].map(([id, n]) => (all.get(id)?.power ?? 0) * n)) + Math.max(0, rounds - p.games) * rounds * rounds;
  return all;
}
/** El registro de las rondas de antes del cuadro, que es de donde salen los puestos. */
export const before = (log, rounds) => log.filter((l) => l.round <= rounds);
/** Por qué se puede ir por delante de otra persona, en este orden. */
export const TIES = Object.freeze(['points', 'played', 'power', 'among', 'ahead', 'deep', 'luck']);
/**
 * De quien va delante a quien va detrás, con lo que ha separado a cada cual de la siguiente:
 *   points  más puntos · played  ha jugado (o descansado) más rondas: a igualdad de puntos, quien vino pasa por delante de quien faltó · power  sus rivales llevan más puntos · among  ganó en las partidas entre quienes empatan (en «todos contra todos», power sale siempre igual)
 *   ahead   ha ido más rato por delante · deep  los rivales de sus rivales llevan más puntos (se dice igual que power) · luck  un número sorteado a cada cual al entrar, para que el orden no baile
 * `among` se mira a la vez para todo el grupo que empata: de dos en dos, si A gana a B, B a C y C a A, no habría orden (lo encontró comprueba.mjs).
 * Solo lo ven el servidor y el docente. @returns {{ id: string, why: string|null, keys: Map }[]} why: qué la ha puesto por delante de la siguiente · keys: los números que se comparan, en el orden de TIES
 */
export function ranking(ids, table, log, luck) {
  const same = (a, b) => table.get(a).half === table.get(b).half && table.get(a).here === table.get(b).here && table.get(a).power === table.get(b).power, among = new Map(ids.map((id) => [id, 0]));
  for (const l of log) if (among.has(l.white) && among.has(l.black) && (l.won === 'w' || l.won === 'b') && same(l.white, l.black)) { const d = l.won === 'w' ? 1 : -1; among.set(l.white, among.get(l.white) + d); among.set(l.black, among.get(l.black) - d); }
  const key = (id) => { const p = table.get(id); return [p.half, p.here, p.power, among.get(id), p.ahead, p.deep, -luck.get(id)]; }, keys = new Map(ids.map((id) => [id, key(id)]));
  const first = (a, b) => keys.get(a).findIndex((x, i) => x !== keys.get(b)[i]), order = [...ids].sort((a, b) => { const i = first(a, b); return i < 0 ? 0 : keys.get(b)[i] - keys.get(a)[i]; });
  return order.map((id, i) => ({ id, keys, why: i + 1 < order.length ? TIES[first(id, order[i + 1])] ?? 'luck' : null }));
}
/**
 * Para que el docente pueda contestar «¿por qué entra Brisa y yo no?»: quienes se han quedado fuera con los mismos puntos que la última persona que entra, qué lo ha decidido y con qué
 * números (en `power`, puntos de sus rivales sumados). Con esto sabe también el servidor a quién decirle, solo en su portátil, que tenía los mismos puntos.
 * @returns {{ last: string, out: { id: string, why: string, last: number, own: number }[] }} vacío si no ha hecho falta desempatar
 */
export function cutReport({ seeds: inside, next }, table, log, luck, rounds) {
  const last = inside.at(-1), a = table.get(last);
  const out = !last || !enough(a, rounds) ? [] : next.filter((id) => table.get(id).half === a.half).map((id) => {
    const b = table.get(id);
    if (!enough(b, rounds)) return b.games ? { id, why: 'played', last: a.here, own: b.here } : { id, why: 'played', last: a.games, own: 0 };
    const line = ranking([...inside, ...next].filter((x) => enough(table.get(x), rounds)), table, log, luck), keys = line[0].keys, i = keys.get(last).findIndex((x, k) => x !== keys.get(id)[k]), why = TIES[i] ?? 'luck';
    return { id, why, last: why === 'power' ? a.power / 2 : keys.get(last)[i], own: why === 'power' ? b.power / 2 : keys.get(id)[i] };
  });
  return { last, out };
}
export const orderOf = (ids, table, log, luck) => ranking(ids, table, log, luck).map(({ id }) => id);

// ═════════════════════════ Parejas ═════════════════════════
// `perfect`: quienes lo han ganado todo juegan entre sí. Sin eso podrían quedar más de cuatro, y alguien con todo ganado no entraría en el cuadro.
const COST = Object.freeze({ met: 1e6, again: 1e5, avoid: 8e4, perfect: 3e4, points: 10, colour: 1 });
const colourCost = (p, side) => { const n = p.white + (side === 'w' ? 1 : -1); return n * n + (p.colour === side ? 1 : 0); };
/** Blancas para quien menos las ha llevado; si van igual, a suertes. */
export function colours(r, table, a, b) {
  const x = table.get(a), y = table.get(b), one = colourCost(x, 'w') + colourCost(y, 'b'), two = colourCost(x, 'b') + colourCost(y, 'w');
  return one < two || (one === two && r() < 0.5) ? { white: a, black: b } : { white: b, black: a };
}
/**
 * Parejas de quienes van parecido, sin repetir rival. `avoid`: dos personas que esta vez es mejor que no jueguen entre sí (§4.4).
 * @returns {{ white: string, black: string }[]} barajadas: el orden de las mesas no puede decir quién va último
 */
export function pairs(r, ids, table, { avoid = null, tries = 8 } = {}) {
  const n = ids.length, by = ids.map((id) => table.get(id));
  if (n < 2) return [];
  const cost = ids.map((a, i) => ids.map((b, j) => {
    if (i === j) return 0;
    const x = by[i], y = by[j], times = x.met.get(b) ?? 0, d = x.half - y.half;
    return times * COST.met + (times && x.last === b ? COST.again : 0) + (x.perfect !== y.perfect ? COST.perfect : 0) + (avoid?.includes(a) && avoid.includes(b) ? COST.avoid : 0) + d * d * COST.points
      + Math.min(colourCost(x, 'w') + colourCost(y, 'b'), colourCost(x, 'b') + colourCost(y, 'w')) * COST.colour;
  }));
  let best = null;
  for (let t = 0; t < tries; t++) {
    const line = shuffle(r, ids.map((_, i) => i));
    if (t % 4 !== 3) line.sort((a, b) => by[b].half - by[a].half);
    const out = [];
    for (let i = 0; i + 1 < n; i += 2) out.push([line[i], line[i + 1]]);
    for (let better = true; better;) {
      better = false;
      for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) {
        const [w, x] = out[a], [y, z] = out[b], now = cost[w][x] + cost[y][z], one = cost[w][y] + cost[x][z], two = cost[w][z] + cost[x][y];
        if (one < now - 1e-9 && one <= two) { out[a] = [w, y]; out[b] = [x, z]; better = true; } else if (two < now - 1e-9) { out[a] = [w, z]; out[b] = [x, y]; better = true; }
      }
    }
    const total = sum(out.map(([a, b]) => cost[a][b]));
    if (!best || total < best.total) best = { out, total };
  }
  // si aún se repite alguna, se busca a conciencia una manera de que no
  if (best.total >= COST.met) { const found = without(r, by, cost, n); if (found && found.total < best.total) best = found; }
  return shuffle(r, best.out).map(([a, b]) => colours(r, table, ids[a], ids[b]));
}
/** Todas las parejas sin repetir, probando y volviendo atrás: primero, quien menos donde elegir tiene. null si no hay manera (o no se encuentra a tiempo). */
function without(r, by, cost, n) {
  let left = 20000;
  const free = new Set(by.map((_, i) => i)), out = [], can = (i) => [...free].filter((j) => j !== i && cost[i][j] < COST.met).sort((a, b) => cost[i][a] - cost[i][b]);
  const go = () => {
    if (!free.size) return true;
    if (left-- < 0) return false;
    let one = null, options = null;
    for (const i of free) { const list = can(i); if (!options || list.length < options.length) [one, options] = [i, list]; if (!options.length) return false; }
    free.delete(one);
    for (const j of options) { free.delete(j); out.push([one, j]); if (go()) return true; out.pop(); free.add(j); }
    free.add(one);
    return false;
  };
  return go() ? { out, total: sum(out.map(([a, b]) => cost[a][b])) } : null;
}
/** Todos contra todos: el calendario entero, por el método del círculo y barajado. @returns {[string, string|null][][]} por rondas; null: descansa */
export function everyone(r, ids) {
  const list = shuffle(r, ids.length % 2 ? [...ids, null] : ids), n = list.length, out = [];
  for (let k = 0; k < n - 1; k++) {
    const row = [];
    for (let i = 0; i < n / 2; i++) row.push([list[i], list[n - 1 - i]]);
    out.push(row);
    list.splice(1, 0, list.pop());
  }
  return shuffle(r, out);
}

/**
 * Quién descansa si son impares: alguien que no haya descansado y, si se puede, que no lo haya ganado todo (descansar es otro punto, y sobraría gente invicta). `how` es lo que comparan las simulaciones; el juego usa 'low'.
 *   `keep`: quienes, si se puede, no descansan esta vez: quienes han jugado una semifinal, que ese día vienen a jugar su última partida.
 *   'last' quien va último, como en los torneos de mayores · 'any' cualquiera · 'low' cualquiera de la mitad que lleva menos puntos
 */
export function resting(r, ids, table, order, how = 'low', keep = []) {
  const fresh = ids.filter((id) => !table.get(id).rested), some = fresh.filter((id) => !table.get(id).perfect && !keep.includes(id)), pool = some.length ? some : fresh.length ? fresh : ids;
  if (how === 'any') return pool[Math.floor(r() * pool.length)];
  const line = order.filter((id) => pool.includes(id));
  if (how === 'last') return line.at(-1);
  const points = line.map((id) => table.get(id).half).sort((a, b) => a - b), cut = points[Math.floor((points.length - 1) / 2)], low = line.filter((id) => table.get(id).half <= cut);
  return low[Math.floor(r() * low.length)];
}

// ═════════════════════════ Una ronda ═════════════════════════
/**
 * La ronda que toca. @param {{ here: string[], table: Map, order: string[], plan: Array|null, met?: Function, avoid?: string[]|null, how?: string, keep?: string[] }} o
 *   plan: la ronda de «todos contra todos», si vale (están justo quienes tocan); si no, null
 * @returns {{ games: { white: string, black: string }[], rest: string|null }}
 */
export function nextRound(r, { here, table, order, plan = null, avoid = null, how = 'low', keep = [] }) {
  if (plan) {
    const on = new Set(here), rows = plan.filter(([a, b]) => on.has(a) || on.has(b)), free = rows.find(([a, b]) => a === null || b === null);
    const clean = rows.every((row) => (row === free ? !table.get(row[0] ?? row[1]).rested : !table.get(row[0])?.met.has(row[1])));      // una falta de otro día pudo adelantar alguna pareja
    if (clean && rows.flat().filter((id) => id !== null).length === here.length && rows.every(([a, b]) => (a === null || on.has(a)) && (b === null || on.has(b)))) {
      return { games: shuffle(r, rows.filter((row) => row !== free)).map(([a, b]) => colours(r, table, a, b)), rest: free ? free[0] ?? free[1] : null };
    }
  }
  const rest = here.length % 2 ? resting(r, here, table, order, how, keep) : null;
  return { games: pairs(r, here.filter((id) => id !== rest), table, { avoid }), rest };
}

// ═════════════════════════ El cuadro ═════════════════════════
/**
 * «Te quedan 3 partidas», o «2 o 3»: si sois impares, a quien no ha descansado le puede tocar. Con un cuadro que se lleva cuatro personas, y luego dos, siguen siendo impares.
 * @returns {[number, number]} de cuántas a cuántas
 */
export const gamesLeft = (one, here, left) => (here % 2 && !one.rested ? [Math.max(0, left - 1), left] : [left, left]);
/** Se puede faltar un día, que son dos rondas; y hay que haber jugado una partida, al menos. */
export const enough = (one, rounds) => one.games >= 1 && one.here >= rounds - 2;
/** ¿Se puede ir ya a las semifinales (o a la final, sin cuadro), aunque queden rondas? Solo si caben todas las personas que lo han ganado todo. */
export const canCut = (people, table, played) => played >= minRounds(Math.min(people, 16)) && [...table.values()].filter((p) => p.perfect).length <= places(people);
/**
 * ¿Se le dice «¡Puedes llegar a las semifinales!»? Desde la ronda 2, si ganando lo que queda PASARÍA a quien ocupa hoy el último sitio. Con igualarla no basta: casi nunca se entra
 * así (con 19, tras un punto de dos, entre 1 y 5 de cada 100). Que no se le diga no significa que no pueda: a esa persona se le dice cuántas partidas le quedan, y nada más.
 */
export const canReach = (id, table, order, people, played, rounds) => { const last = order[places(people) - 1]; return played >= 2 && (!last || table.get(id).half + (rounds - played) * HALF.win > table.get(last).half); };
/**
 * Quienes entran, de quien va delante a quien va detrás, y quienes irían después si falta alguien. Primero, quienes han jugado bastante.
 * Para sustituir a quien falta se llama otra vez con quienes sí están: el orden se rehace y nadie se queda con el sitio de otra persona.
 * @param {string[]} ids de quiénes se elige @param {number} rounds las rondas de antes; `table` y `log`, solo de esas @param {number} count 4 o 2
 * @returns {{ seeds: string[], next: string[], why: string }} why: qué ha separado a la última que entra de la primera que no ('points' si no hizo falta desempatar)
 */
export function seeds(ids, table, log, luck, rounds, count) {
  const yes = ids.filter((id) => enough(table.get(id), rounds)), no = ids.filter((id) => !yes.includes(id)), line = ranking(yes, table, log, luck), all = [...line.map(({ id }) => id), ...orderOf(no, table, log, luck)], cut = table.get(all[count - 1])?.half, why = line.length > count ? line[count - 1].why : 'points';
  return { seeds: all.slice(0, count), next: all.slice(count), why: why === 'points' && all.slice(count).some((id) => table.get(id).half === cut) ? 'played' : why };
}
/**
 * Las dos semifinales: 1.ª contra 4.ª y 2.ª contra 3.ª. Si así alguna pareja repite la partida que ACABA de jugar (la última ronda), 1.ª contra 3.ª y 2.ª contra 4.ª.
 * Si también, manda el orden. La 1.ª y la 2.ª no se cruzan nunca antes de la final.
 * @returns {{ first: string, second: string }[]} first: quien llegó por delante
 */
export function semis([a, b, c, d], table) {
  const just = (x, y) => table.get(x).last === y && table.get(y).last === x, order = [[a, d], [b, c]], other = [[a, c], [b, d]], bad = (list) => list.some(([x, y]) => just(x, y));
  return (bad(order) && !bad(other) ? other : order).map(([first, second]) => ({ first, second }));
}
/** Colores en el cuadro: al revés que la última vez que jugaron; si no han jugado, blancas para quien menos las haya llevado. `table` y `log`, con todo lo jugado. */
export function cupColours(r, table, log, a, b) {
  const last = log.filter((l) => (l.white === a && l.black === b) || (l.white === b && l.black === a)).at(-1);
  return last ? { white: last.black, black: last.white } : colours(r, table, a, b);
}
/** Quién pasa, o quién gana la Copa: la partida; si son tablas, la cortita, con los colores al revés; si también, quien llegó por delante. @param {string[]} results 'w' | 'b' | 'draw' */
export function winner({ first, white, black }, results) {
  const [one, two = null] = results;
  if (one === 'w') return { id: white, how: 'game' };
  if (one === 'b') return { id: black, how: 'game' };
  if (two === 'w') return { id: black, how: 'short' };                                     // en la cortita, los colores van al revés
  if (two === 'b') return { id: white, how: 'short' };
  return { id: first, how: 'ahead' };
}
/**
 * Quiénes juegan la final con quienes están hoy. Si falta alguien, entra quien jugó con esa persona la semifinal; si tampoco está, quien perdió la otra; y si no, quien va detrás en el orden.
 * @param {{ won: string, lost: string }[]} played las dos semifinales; sin cuadro, [] @param {string[]} line el orden de antes del cuadro: `seeds` y `next` seguidos
 * @returns {{ first: string, second: string } | null} first: quien llegó por delante. null: no hay dos personas
 */
export function finale(played, line, here) {
  const on = new Set(here), out = played.length ? played.map(({ won }) => won) : line.slice(0, 2);
  const queue = (i) => [...(played.length ? [played[i].lost, played[1 - i].lost] : []), ...line];
  const final = out.map((id) => (on.has(id) ? id : null));
  for (const i of [0, 1]) if (!final[i]) final[i] = queue(i).find((id) => on.has(id) && !final.includes(id)) ?? null;
  if (final.includes(null)) return null;
  const [first, second] = final.sort((a, b) => line.indexOf(a) - line.indexOf(b));
  return { first, second };
}
/**
 * Copa, plata y bronce. Con cuadro, bronce para quien haya jugado una semifinal y no esté en lo otro: normalmente dos personas (si un finalista faltó, también es suyo).
 * Sin cuadro, para quien va tercera al acabar todo. @param {string[]} line sin cuadro, el orden final, con la última partida contada
 * @param {string[]} missed quienes se ganaron un sitio y no pudieron venir a jugarlo (entró otra persona): también tienen su bronce. El sitio lo ganaron en las rondas
 */
export function medals(champion, { first, second }, played, line, missed = []) {
  const silver = champion === first ? second : first, top = [champion, silver];
  return { gold: champion, silver, bronze: [...new Set([...(played.length ? played.flatMap(({ won, lost }) => [won, lost]) : line.filter((id) => !top.includes(id) && !missed.includes(id)).slice(0, 1)), ...missed])].filter((id) => !top.includes(id)) };
}
