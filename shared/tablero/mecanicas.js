// TriviGalaxia · «El Gran Viaje» · SORPRESAS Y OBJETOS: las reglas exactas, sin pantalla.
//
// Funciones PURAS: ni DOM, ni reloj, ni un solo import. El azar entra siempre como parámetro: `rnd()` da un número de 0 a 1
// (sin llegar a 1). Nada de lo que reciben se modifica: devuelven el dato nuevo. Todo lo que devuelven sobrevive a JSON.
// El qué y el porqué de cada regla: docs/TABLERO-ONLINE.md. Vive junto a reglas.js (en shared/) y manda el servidor;
// las pantallas usan las mismas funciones para enseñar por adelantado lo que va a pasar.
//
//   `spec`     las casillas de un mapa: boardSpec() · en el solar, siempre el SIN GIRAR para specAt() y el girado para lo demás
//   `player`   { cell, emblems: [ids], item?: id|null, away?: bool, gone?: bool }      away: descansa: su ficha se queda (la órbita y el tren la llevan), pero ni
//              juega ni cuenta · gone: se ha ido y su ficha ya no está
//   `trip`     lo que hay que recordar de una partida además de los jugadores: startTrip()
//
//   startTrip · agenda                          empezar y saber qué toca al acabar cada ronda
//   whaleStops · whaleRide                      estelar: la ballena
//   specAt · orbitCarry · spinOrbit             solar: la órbita que gira
//   trainRound · trainPath · trainStop · restsAt · trainRides · moveTrain      juguete: el tren
//   crossesSwitch · setLever · leverSides                         …y su palanca, que dice qué vía está encendida
//   ITEMS · dealItems · itemNumbers             los objetos
//   lightStar · starGift                        las estrellitas: acertar en las casillas normales también da un objeto
//   triesLeft · winners · tableRight · tableChoice      dos intentos, quién gana y cómo decide una mesa

/** Todos los números de las reglas, juntos: para ajustarlos después de jugar con niños basta con tocar aquí. */
export const RULES = Object.freeze({
  tries: 2,                                                  // preguntas seguidas, en el mismo turno, en una estación que falta, en la Gran Estrella y con la ballena
  whale: Object.freeze({ first: 2, every: 3 }),              // al acabar las rondas 2, 5, 8…
  mini: Object.freeze({ first: 3, every: 3 }),               // al acabar las rondas 3, 6, 9…: nunca coincide con la ballena
  orbit: Object.freeze({ spins: Object.freeze([2, 3, 4]) }),   // cuántos puestos gira cada ronda
  hits: 3,                                                   // aciertos en tu turno, en casillas que no son de emblema, para llevarse un objeto
  train: Object.freeze({ lever: 'izquierda', every: 2 }),    // la vía encendida al empezar · cada cuántas rondas sale el tren (2: al acabar la 2, la 4, la 6… · 1: todas). De aquí sale todo, también las frases
});
/** Las estaciones del mapa solar (su STATIONS_FOR) con las que hay siempre dos en la órbita que gira. */
export const SOLAR_STATIONS = Object.freeze({ 6: [0, 1, 2, 3, 4, 5], 4: [0, 1, 3, 4], 3: [1, 3, 4] });

const MECHANICS = { estelar: 'ballena', solar: 'orbita', juguete: 'tren' };
/** La sorpresa de un mapa: 'ballena' | 'orbita' | 'tren' | null. */
export const mechanicOf = (mapa) => MECHANICS[mapa] ?? null;

const pick = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];
const hasAll = (spec, player) => spec.packs.every((p) => player.emblems.includes(p.id));
/** ¿Es una estación cuyo emblema le falta? */
const lacks = (spec, id, player) => { const c = spec.cells[id]; return c.kind === 'station' && !player.emblems.includes(c.pack.id); };
const inFinal = (spec, player) => { const c = spec.cells[player.cell]; return !!c.star || c.arm != null; };
const due = ({ first, every }, round) => round >= first && (round - first) % every === 0;

// ═════════════════════════ La partida ═════════════════════════
/**
 * Lo que hay que recordar al empezar.
 * @param {{mapa:string, extras?:boolean, surprise?:boolean, minis?:boolean}} o   extras: false = «Solo el tablero» (ni sorpresa ni minijuegos ni objetos)
 * @returns {{ round:number, mechanic:string|null, minis:boolean, orbit?:{offset:number, spin:number}, train?:{lever:string} }}
 *   orbit.offset: cuánto ha girado ya (0-7) · orbit.spin: cuánto girará al acabar ESTA ronda (se enseña desde que empieza) · train.lever: la vía encendida
 */
export function startTrip({ mapa, extras = true, surprise = extras, minis = extras }, rnd) {
  const mechanic = surprise ? mechanicOf(mapa) : null;
  return {
    round: 1, mechanic, minis: !!minis,
    ...(mechanic === 'orbita' && { orbit: { offset: 0, spin: pick(RULES.orbit.spins, rnd) } }),
    ...(mechanic === 'tren' && { train: { lever: RULES.train.lever } }),
  };
}
/**
 * Qué parada habrá al ACABAR la ronda `trip.round`. Se mira al EMPEZARLA, para poder anunciarla, y ya no cambia.
 * No hay minijuego si alguien está ya en el tramo final: se pierde, no se aplaza.
 * @returns {'ballena'|'mini'|null}
 */
export function agenda(spec, trip, players) {
  if (trip.mechanic === 'ballena' && due(RULES.whale, trip.round)) return 'ballena';
  return trip.minis && due(RULES.mini, trip.round) && !players.some((p) => !p.away && inFinal(spec, p)) ? 'mini' : null;
}
/** Cuántas preguntas seguidas le quedan en este turno a quien está jugándose un emblema o la pregunta final (`used`: las que ya ha fallado). */
export const triesLeft = (used) => Math.max(0, RULES.tries - used);
/**
 * Quién gana al acabar una ronda. Se completa la ronda: si llegan varios, ganan juntos. `timeUp`: ha sonado el reloj del profe
 * y nadie ha llegado → quienes más emblemas llevan, juntos si empatan.
 * @param {number[]} done  los jugadores que han acertado la pregunta final   @returns {number[]}  vacío: se sigue jugando
 */
export function winners(players, done, timeUp = false) {
  if (done.length) return [...done].sort((a, b) => a - b);
  const on = players.map((p, i) => i).filter((i) => !players[i].away);
  if (!timeUp || !on.length) return [];
  const top = Math.max(...on.map((i) => players[i].emblems.length));
  return on.filter((i) => players[i].emblems.length === top);
}
/** ¿Acierta la mesa? La mayoría de los que han contestado; si empatan, acierta. Si nadie contesta, no. @param {Array<boolean|null>} answers */
export function tableRight(answers) { const a = answers.filter((x) => typeof x === 'boolean'); return a.length > 0 && a.filter(Boolean).length * 2 >= a.length; }
/** Lo que elige la mesa: lo más votado; si empatan, lo que se propuso antes. @param {Array} votes  en orden de llegada, uno por alumno   @returns {*} null si nadie vota */
export function tableChoice(votes) {
  let best = null, most = 0;
  for (const v of new Set(votes.filter((x) => x != null))) { const n = votes.filter((x) => x === v).length; if (n > most) { best = v; most = n; } }
  return best;
}

// ═════════════════════════ Estelar: la ballena ═════════════════════════
/** A qué estaciones puede llevarlo: todas las que le faltan. Vacía si las tiene todas: no contesta, y mira. */
export const whaleStops = (spec, player) => (player.away ? [] : spec.cells.filter((c) => lacks(spec, c.id, player)).map((c) => c.id));
/**
 * Un viaje en la ballena. Quien falla sus preguntas, no elige o elige algo que no vale se queda donde está.
 * @param {boolean} right  si ha acertado alguna de sus preguntas   @param {number|null} choice  la estación elegida
 * @returns {{ from:number, to:number, moved:boolean }}
 */
export function whaleRide(spec, player, right, choice) {
  const to = right && whaleStops(spec, player).includes(choice) ? choice : player.cell;
  return { from: player.cell, to, moved: to !== player.cell };
}

// ═════════════════════════ Solar: la órbita que gira ═════════════════════════
// Los puestos no se mueven nunca, ni sus enlaces. Los dos muelles de estación tampoco. Las otras ocho plataformas pasan de puesto en
// puesto con lo que llevan pintado: por eso nunca queda una casilla incomunicada y el puente llega cada vez a otra plataforma.
const RING = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29], DOCKS = [22, 27], LOOSE = RING.filter((id) => !DOCKS.includes(id));
const PAINT = ['kind', 'pack', 'pair', 'mate'];
/** El mapa solar con la órbita girada `offset` puestos. Siempre a partir del mapa SIN girar. Los sitios y los enlaces son los mismos. */
export function specAt(base, offset) {
  const n = LOOSE.length, g = ((offset % n) + n) % n;
  if (!g) return base;
  const at = Object.fromEntries(LOOSE.map((id, i) => [id, LOOSE[(i + g) % n]])), cells = base.cells.map((c) => ({ ...c }));
  for (const from of LOOSE) for (const key of PAINT) { const v = base.cells[from][key]; if (v === undefined) delete cells[at[from]][key]; else cells[at[from]][key] = v; }
  for (const c of cells) if (c.kind === 'worm') c.mate = at[c.mate] ?? c.mate;
  return { ...base, cells, stations: base.stations.map((s) => cells[s.id]) };
}
/**
 * A dónde lleva el giro a quien está en `player.cell`: va con su plataforma y se baja en lo que busca si pasa por ello (la estación
 * que le falta o, con todos los emblemas, la puerta dorada). Sirve también para enseñarlo ANTES: con `cell` = el destino que se está mirando.
 * @returns {{ from:number, to:number, path:number[], moved:boolean, station:boolean }}   path: los puestos por los que pasa · station: se baja en una estación
 */
export function orbitCarry(spec, player, spin, cell = player.cell) {
  const stay = { from: cell, to: cell, path: [], moved: false, station: false }, i = LOOSE.indexOf(cell), all = hasAll(spec, player);
  const wanted = (id) => (all ? spec.gates.includes(id) : lacks(spec, id, player));
  if (i < 0 || wanted(cell)) return stay;                     // muelles, puentes, rampa y órbita grande no se mueven; en la puerta, con todos, se queda
  const end = LOOSE[(i + spin) % LOOSE.length], path = [];
  for (let id = cell; id !== end;) { id = RING[(RING.indexOf(id) + 1) % RING.length]; path.push(id); if (wanted(id)) break; }
  const to = path.at(-1);
  return { from: cell, to, path, moved: true, station: lacks(spec, to, player) };
}
/** El giro de final de ronda: mueve a todos y sortea el siguiente. @returns {{ trip:object, moves:object[] }}  un movimiento por jugador, en su orden */
export function spinOrbit(spec, trip, players, rnd) {
  const { offset, spin } = trip.orbit, moves = players.map((p) => orbitCarry(spec, p, spin));
  return { trip: { ...trip, orbit: { offset: (offset + spin) % LOOSE.length, spin: pick(RULES.orbit.spins, rnd) } }, moves };
}

// ═════════════════════════ Juguete: el tren ═════════════════════════
// «Cada dos rondas, el tren recorre la vía encendida y lleva a cada uno a su próxima estación.» Cuántas, en RULES.train.every. El circuito es un ocho: dos vías (los dos lazos) que se
// juntan en el cruce, y la palanca dice cuál está encendida. El tren espera siempre en la misma estación de su vía (lo es con 3, 4 y 6 emblemas), da UNA vuelta
// entera y acaba donde empezó: por eso, suba donde suba, a cada cual le da tiempo a llegar a su parada, y a nadie se le lleva dos veces.
const HUB = 0, LOBE = 15, LAST = 2 * LOBE;
export const LEVERS = Object.freeze(['izquierda', 'derecha']);
/** La ronda en la que sale el próximo tren: esta misma, si le toca, o la primera que venga. */
export const trainRound = (round) => Math.ceil(round / RULES.train.every) * RULES.train.every;
/** La estación en la que espera el tren, según la vía encendida. */
export const TRAIN_HOME = Object.freeze({ izquierda: LOBE + 6, derecha: 6 });
/** La casilla siguiente de la vía, siempre en el mismo sentido: del cruce a la primera del lazo y de la última al cruce. */
const nextRail = (at, lever) => (at === HUB ? (lever === 'izquierda' ? LOBE + 1 : 1) : at === LOBE || at === LAST ? HUB : at + 1);
/** ¿Pasa esa vía por la casilla? El cruce es de las dos; la rampa dorada y la Gran Estrella, de ninguna. */
const onRail = (id, lever) => id === HUB || (lever === 'izquierda' ? id > LOBE && id <= LAST : id <= LOBE);
/** Las casillas de la vuelta entera, en orden: sale de su estación y acaba en ella (16 pasos). */
export function trainPath(lever) { const out = []; let at = TRAIN_HOME[lever]; do out.push(at = nextRail(at, lever)); while (at !== TRAIN_HOME[lever]); return out; }
/**
 * A dónde lleva el tren a quien está en `cell`: a la próxima parada de la vía encendida. Son paradas todas las estaciones, le falte su emblema o no,
 * y, para quien los tiene todos, también la puerta dorada. @returns {number|null}   null: se queda donde está (ya está en una parada, o por ahí no pasa el tren)
 */
export function trainStop(spec, player, lever, cell = player.cell) {
  const all = hasAll(spec, player), stop = (id) => spec.cells[id].kind === 'station' || (all && spec.gates.includes(id));
  if (!onRail(cell, lever) || stop(cell)) return null;
  let at = cell; do at = nextRail(at, lever); while (!stop(at));
  return at;
}
/** Dónde acaba el turno quien cae en `cell`: el remolino salta a su pareja; con un cometa no se sabe, porque tira otra vez (null). */
export const restsAt = (spec, cell) => { const c = spec.cells[cell]; return c.kind === 'comet' ? null : c.kind === 'worm' ? c.mate : cell; };
/**
 * Quién tiene billete con la palanca hacia ese lado, y a dónde va. Vale para los billetes del mapa, para la palanca y para el viaje de verdad.
 * @param {number} [played]  cuántos han jugado ya esta ronda. A los demás no se les cuenta: aún se moverán. Quien descansa no se va a mover, así que cuenta siempre
 * @returns {Array<{player:number, from:number, to:number}>}
 */
export const trainRides = (spec, players, lever, played = players.length) => players.flatMap((p, player) => {
  const to = p.gone || (player >= played && !p.away) ? null : trainStop(spec, p, lever);
  return to === null ? [] : [{ player, from: p.cell, to }];
});
/** El viaje, al acabar la ronda en que sale. No cambia nada del tren: acaba donde empezó. @returns {{ path:number[], moves:Array<{player:number, from:number, to:number}> }} */
export const moveTrain = (spec, train, players) => ({ path: trainPath(train.lever), moves: trainRides(spec, players, train.lever) });
/** ¿Elige qué vía se enciende? Si en su camino pasa por el cruce o cae en él. @param {number[]} path  el de reachable() */
export const crossesSwitch = (path) => path.includes(HUB);
/** La palanca, puesta hacia un lazo. Cualquier otra cosa la deja como está. */
export const setLever = (train, lever) => (LEVERS.includes(lever) ? { ...train, lever } : train);
/**
 * «Este lazo se llevaría a…», para los dos botones de quien elige: él mismo y quienes ya han jugado esta ronda.
 * @param {number} turn  quién juega, ya en la casilla en la que ha caído (si es un remolino, cuenta desde su pareja; si es un cometa, a él no se le cuenta)
 * @returns {{ izquierda:Array<{player:number, from:number, to:number}>, derecha:Array<{player:number, from:number, to:number}> }}
 */
export function leverSides(spec, players, turn) {
  const cell = restsAt(spec, players[turn].cell), now = players.map((p, i) => (i === turn && cell !== null ? { ...p, cell } : p));
  return Object.fromEntries(LEVERS.map((lever) => [lever, trainRides(spec, now, lever, turn + 1).filter((m) => cell !== null || m.player !== turn)]));
}

// ═════════════════════════ Los objetos ═════════════════════════
/** Los objetos. when: 'antes' o 'despues' de tirar · weight: cuántas veces sale de cada 12. */
export const ITEMS = Object.freeze({
  dados: Object.freeze({ id: 'dados', name: 'Dos dados', text: 'Tira dos dados y quédate con uno.', when: 'antes', weight: 5 }),
  empujon: Object.freeze({ id: 'empujon', name: 'Empujón', text: 'Suma o resta 1 a tu tirada.', when: 'despues', weight: 5 }),
  carta: Object.freeze({ id: 'carta', name: 'Dado a la carta', text: 'Elige tú el número.', when: 'antes', weight: 2 }),
});
/** `count` objetos distintos, según su `weight`, sin el que ya se tiene (`have`). */
function drawItems(count, have, rnd) {
  const left = Object.values(ITEMS).filter((x) => x.id !== have), out = [];
  for (let n = count; n > 0; n--) {
    let r = rnd() * left.reduce((s, x) => s + x.weight, 0), i = 0;
    while (i < left.length - 1 && (r -= left[i].weight) >= 0) i++;
    out.push(left.splice(i, 1)[0].id);
  }
  return out;
}
/**
 * Las cartas entre las que elige quien ha superado un minijuego; se queda UNA: dos objetos y, si ya tenía uno, el suyo la primera (y no se
 * le ofrece repetido). Quien no lo ha superado no recibe nada, y conserva el que tuviera.
 * @param {{ well:boolean, have?:string|null }} o   @returns {string[]}  ninguna, o 2 o 3 ids distintos
 */
export const dealItems = ({ well, have = null }, rnd) => (well ? [...(have ? [have] : []), ...drawItems(2, have, rnd)] : []);
/**
 * Los números con los que se puede quedar quien usa un objeto. Con cada número, los destinos son los de siempre (reachable()):
 * nunca se juntan los de dos números, así que no salen más de seis botones.
 * @param {string} id   @param {number} roll  lo que ha salido (en 'carta' no se mira)   @param {number} [second]  el otro dado, solo en 'dados'
 */
export function itemNumbers(id, roll, second) {
  if (id === 'dados') return [...new Set([roll, second])];
  if (id === 'empujon') return [roll - 1, roll + 1].filter((n) => n >= 1 && n <= 6);
  return id === 'carta' ? [1, 2, 3, 4, 5, 6] : [];
}

// ═════════════════════════ Las estrellitas ═════════════════════════
// Cada acierto en tu turno en una casilla que no es una estación que te falta (planeta, Lumi, o una estación que ya tienes) enciende una.
// Fallar no apaga ninguna. Con las tres te llevas un objeto; si tu hueco está ocupado se quedan encendidas, sin acumular más, hasta que se vacíe.
/** Las que tiene encendidas después de acertar otra. */
export const lightStar = (hits = 0) => Math.min(RULES.hits, hits + 1);
/** El objeto que le toca por sus estrellitas, o null si le falta alguna o aún guarda otro. Quien lo da las apaga (`hits: 0`). */
export const starGift = ({ hits = 0, item = null }, rnd) => (hits >= RULES.hits && !item ? drawItems(1, null, rnd)[0] : null);
