// Clásicos · LA ÚLTIMA CARTA: la baraja de 108 y sus reglas, sin pantalla (contrato: docs/CLASICOS.md).
//
// Funciones PURAS: ni DOM, ni reloj, ni un solo import. El azar entra siempre como parámetro: `rnd()` da un número de 0 a 1 (sin llegar
// a 1). Nada de lo que reciben se modifica: devuelven la ronda nueva. Todo lo que devuelven sobrevive a JSON. Manda el servidor; las
// pantallas usan playable() y whyNot() para encender las cartas que valen y explicar las que no.
//
//   deck · card · points                                       la baraja
//   mergeRules                                                 las opciones de la sala
//   newRound                                                   repartir y levantar la primera
//   playable · whyNot · bluffing · preview                     qué se puede echar, si el +4 sería un farol y qué se podrá mientras otro resuelve
//   maxSeats · minutesOf · TIMES                               cuántos caben, cuánto dura y los tiempos
//   play · solve · draw · keep · pickColor · timeout           lo que hace quien juega
//   accept · doubt                                             a quien le echan un +4: robar 4, o «¡No me lo creo!»
//   call · canCall · catchLate · closeLate                     avisar con una carta y pillar a quien no avisa
//   leave · rest · unrest · ringBell                           irse, descansar y la última vuelta
//   roundPoints · addRound · matchResult                       puntos y partida
//
// La ronda (`r`):
//   { rules, n, hands: [[ids]], deck: [ids], pile: [ids], color, dir: 1|-1, turn, dealer, phase, drawn, solving, doubt, debt, called: [bool], late: [{ seat, at }],
//     gone: [bool], away: [bool], dry, turns, lap, winners: [asientos]|null, reason }   lap: a quién le falta jugar en la última vuelta, o null
//   reason    'empty' alguien sin cartas · 'clock' última vuelta · 'stuck' nadie puede robar ni echar · 'alone' queda una persona
//   phase     'play' juega `turn` · 'drawn' ha robado una que vale y decide · 'color' elige color (la primera carta era un comodín) ·
//             'solve' tiene que resolver la operación (`solving`) · 'doubt' a `turn` le han echado un +4: se lo cree o no (`doubt`) · 'end'
//   doubt     { by, guilty, color } quién echó el +4, si tenía el color y qué color mandaba antes de echarlo. `guilty` NO sale del servidor hasta que se resuelve
//   pile      la última es la de arriba · late: a quiénes se puede pillar (`at`: el turno en que pasó, para no confundir dos olvidos de la misma persona) · debt: { sign, n } lo que hay que robar con «acumular»

export const COLORS = Object.freeze(['red', 'yellow', 'green', 'blue']);
export const COLOR_NAMES = Object.freeze({ red: 'rojo', yellow: 'amarillo', green: 'verde', blue: 'azul' });
export const ACTIONS = Object.freeze(['skip', 'turn', '+2']);       // salta · cambio de sentido · roba 2
export const WILDS = Object.freeze(['wild', '+4']);                 // cambia color · cambia color y roba 4
/** Con cálculo, seis como mucho: entre ocho se espera más de un minuto por turno (medido). */
export const SEATS = Object.freeze({ min: 2, max: 8, calcMax: 6 });
export const maxSeats = (rules) => (rules.calc ? SEATS.calcMax : SEATS.max);
/** Lo que se roba: por no avisar · por fallar la operación · quien echó un +4 teniendo el color y le pillan · quien duda y se equivoca (los 4 y 2 más). */
export const PENALTY = Object.freeze({ late: 2, wrong: 2, bluff: 4, doubt: 6 });

/** «Robar hasta que puedas»: como mucho, estas seguidas. Sin tope, una de cada diez rondas entre cuatro pasa de veinte minutos (medido). */
export const UNTIL_MAX = 5;

const LETTER = { red: 'r', yellow: 'y', green: 'g', blue: 'b' };
const COLOR_OF = { r: 'red', y: 'yellow', g: 'green', b: 'blue', w: null };
/** Los 108 identificadores, ordenados. 'r7.1' = 7 rojo, primera copia · 'b+2.2' · 'wwild.3' · 'w+4.1'. */
export function deck() {
  const all = [];
  for (const color of COLORS) {
    const c = LETTER[color];
    all.push(`${c}0.1`);
    for (const sign of ['1', '2', '3', '4', '5', '6', '7', '8', '9', ...ACTIONS]) all.push(`${c}${sign}.1`, `${c}${sign}.2`);
  }
  for (const sign of WILDS) for (let k = 1; k <= 4; k++) all.push(`w${sign}.${k}`);
  return all;
}
/** @returns {{ id:string, color:string|null, sign:string, number:number|null, wild:boolean }} */
export function card(id) {
  const sign = id.slice(1, id.lastIndexOf('.'));
  const isNumber = sign.length === 1;
  return { id, color: COLOR_OF[id[0]], sign, number: isNumber ? Number(sign) : null, wild: id[0] === 'w' };
}
/** Lo que vale una carta que se queda en la mano: su número · 20 las de acción · 50 los comodines. */
export function points(id) {
  const c = card(id);
  return c.wild ? 50 : c.number ?? 20;
}

// ═════════════════════════ Opciones de la sala ═════════════════════════
/** Lo de siempre. Las cuatro de casa (stack, drawUntil, sevenZero, freeFour) salen apagadas. */
export const defaultRules = () => ({ calc: false, hand: 7, match: 'one', stack: false, drawUntil: false, sevenZero: false, freeFour: false });
export const HANDS = Object.freeze([7, 5]);
/** Cuánto dura la partida: una ronda · tres rondas, sumando puntos · hasta 500 puntos (la clásica larga). */
export const MATCHES = Object.freeze({
  one: Object.freeze({ rounds: 1, target: null }), three: Object.freeze({ rounds: 3, target: null }), long: Object.freeze({ rounds: null, target: 500 }),
});
/** Aplica un parche a las opciones. @returns {{ rules, problem: { field, message }|null }} */
export function mergeRules(current, patch = {}) {
  const bad = (field, message) => ({ rules: current, problem: { field, message } });
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return bad('rules', 'Las reglas no son válidas.');
  const next = { ...current };
  if (patch.hand !== undefined) { if (!HANDS.includes(patch.hand)) return bad('hand', 'Se puede empezar con 7 o con 5 cartas.'); next.hand = patch.hand; }
  if (patch.match !== undefined) { if (!Object.hasOwn(MATCHES, patch.match)) return bad('match', 'Elige cuánto dura la partida.'); next.match = patch.match; }
  for (const key of ['calc', 'stack', 'drawUntil', 'sevenZero', 'freeFour']) if (patch[key] !== undefined) { if (typeof patch[key] !== 'boolean') return bad(key, 'Elige sí o no.'); next[key] = patch[key]; }
  if (next.calc && next.match === 'long') { if (patch.match === 'long') return bad('match', 'Con cálculo se juega a una ronda o a tres.'); next.match = 'three'; }     // hasta 500 serían dos horas
  return { rules: next, problem: null };
}
/**
 * Los tiempos, en milisegundos. `round`: al sonar, una vuelta más y gana quien tenga menos cartas. `late`: durante cuánto se puede pillar;
 * `lateGrace`: lo primero es solo para quien se ha olvidado. `calm`: con «Con calma», `turn`, `drawn`, `color`, `doubt` y lo de calcular duran el doble. `right`: lo que tapa la mesa el «¡Bien!».
 */
export const TIMES = Object.freeze({
  turn: 20_000, drawn: 8_000, color: 10_000, doubt: 20_000, round: Object.freeze({ normal: 15 * 60_000, calc: 20 * 60_000 }),
  late: 6_000, lateGrace: 1_200, calm: 2, right: 1_300, betweenRounds: 12_000, grace: 500, resumeMin: 10_000,
});
/**
 * Minutos de una partida, medidos con jugadores de mentira a ritmo supuesto de niño (plan/REGLAS.md §3): [entre 2, entre 3, …]. `until`: «robar hasta que puedas».
 * Si se cambian reglas o tiempos hay que volver a medirlos.
 */
const MINUTES = Object.freeze({
  normal: { 7: { one: [3.6, 4.1, 5.1, 5.8, 6.3, 7.2, 8.1], three: [13, 14, 17, 19, 21, 24, 26], long: [72, 62, 54, 52, 43, 40, 38] }, 5: { one: [2.9, 3.1, 3.5, 3.8, 4, 4.9, 5.1], three: [11, 11, 12, 14, 14, 17, 18], long: [64, 53, 44, 40, 36, 34, 30] } },
  until: { 7: { one: [5.2, 6.4, 7.2, 8.5, 8.7, 9.1, 9.4], three: [19, 23, 25, 27, 29, 31, 31], long: [72, 66, 54, 44, 37, 36, 29] }, 5: { one: [3.8, 4.5, 5, 5.6, 5.5, 5.8, 6.5], three: [17, 20, 21, 22, 22, 24, 24], long: [68, 60, 46, 39, 33, 30, 28] } },
  calc: { 7: { one: [9.6, 11, 13, 15, 16], three: [33, 36, 41, 45, 48] }, 5: { one: [7.9, 8.3, 8.4, 9.4, 10], three: [28, 29, 31, 32, 36] } },
});
/** Lo que dura más o menos, para decirlo: «unos 5 min». Hasta diez, de uno en uno; después, de cinco en cinco. */
export function minutesOf(rules, people = 4) {
  const list = MINUTES[rules.calc ? 'calc' : rules.drawUntil ? 'until' : 'normal'][rules.hand][rules.match], m = list[Math.min(list.length, Math.max(1, people - 1)) - 1];
  return m <= 10 ? Math.round(m) : 5 * Math.round(m / 5);
}

// ═════════════════════════ Por dentro ═════════════════════════
const int = (rnd, n) => Math.min(n - 1, Math.floor(rnd() * n));
export function shuffle(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const copy = (r) => ({ ...r, hands: r.hands.map((h) => [...h]), deck: [...r.deck], pile: [...r.pile], called: [...r.called], late: [...r.late], gone: [...r.gone], away: [...r.away] });
const playing = (r, i) => !r.gone[i] && !r.away[i];
/**
 * El asiento siguiente que juega (sin contar a quien se ha ido o descansa), `steps` puestos más allá. En la última vuelta, el siguiente de los que aún no
 * han jugado; si no falta nadie más, el de al lado (que ya no juega, pero puede tener que robar).
 */
export function nextSeat(r, from = r.turn, steps = 1, dir = r.dir) {
  const left = !!r.lap?.some((i) => i !== from && playing(r, i));
  let i = from;
  for (let k = 0; k < steps; k++) for (let t = 0; t < r.n; t++) { i = (i + dir + r.n) % r.n; if (playing(r, i) && (!left || r.lap.includes(i))) break; }
  return i;
}
/** ¿Le queda turno a ese asiento? Solo puede ser que no en la última vuelta. */
const toPlay = (r, i) => r.lap === null || r.lap.includes(i);
const drop = (r, ...seats) => { r.late = r.late.filter((x) => !seats.includes(x.seat)); };
/** ¿Se le puede pillar? */
export const isLate = (r, seat) => r.late.some((x) => x.seat === seat);
const active = (r) => r.hands.map((_, i) => i).filter((i) => playing(r, i));

/** Roba `k` cartas, barajando las echadas si se acaba el mazo. Puede dar menos si no queda ninguna. Cambia `r` (ya es una copia). */
function take(r, seat, k, rnd, events) {
  const got = [];
  while (got.length < k) {
    if (!r.deck.length) {
      if (r.pile.length < 2) break;
      const top = r.pile.pop();
      r.deck = shuffle(r.pile, rnd);
      r.pile = [top];
      events.push({ t: 'reshuffle', n: r.deck.length });
    }
    got.push(r.deck.pop());
  }
  r.hands[seat].push(...got);
  if (r.hands[seat].length > 1) { r.called[seat] = false; drop(r, seat); }
  return got;
}
function end(r, winners, reason, events) {
  Object.assign(r, { phase: 'end', winners, reason, late: [], solving: null, drawn: null, doubt: null, debt: null });
  events.push({ t: 'end', winners, reason });
}
/** Pasa el turno. Quien tenía dos cartas y avisó sin echar ninguna pierde el aviso (sin castigo). */
function advance(r, steps, events) {
  if (r.hands[r.turn].length > 1) r.called[r.turn] = false;
  let at = r.turn;
  if (r.lap) for (let k = 0; k < steps; k++) { if (k) at = nextSeat(r, at); const done = at; r.lap = r.lap.filter((i) => i !== done); }      // quien ha jugado y a quien le han saltado
  Object.assign(r, { phase: 'play', drawn: null, solving: null, doubt: null, turns: r.turns + 1 });
  if (r.lap && !r.lap.some((i) => playing(r, i))) return end(r, fewest(r), 'clock', events);
  r.turn = r.lap ? nextSeat(r, at) : nextSeat(r, at, steps);
  events.push({ t: 'turn', seat: r.turn });
}
/** Lo que hace la carta que acaba de quedarse arriba. `calm`: sin cambios de manos (una operación fallada con el 7 o el 0). */
function land(r, seat, id, { swapWith = null, calm = false, guilty = false, before = null }, rnd, events) {
  const c = card(id);
  if (!r.hands[seat].length) {
    // La última carta también hace lo suyo: el siguiente roba, y eso cuenta en los puntos
    if (c.sign === '+2' || c.sign === '+4') { const victim = nextSeat(r, seat), n = (r.debt?.n ?? 0) + Number(c.sign[1]); events.push({ t: 'draw', seat: victim, n: take(r, victim, n, rnd, events).length, why: c.sign }); }
    return end(r, [seat], 'empty', events);
  }
  if (r.rules.sevenZero && !calm && c.number === 7) {
    const other = Number.isInteger(swapWith) && swapWith >= 0 && swapWith < r.n && playing(r, swapWith) && swapWith !== seat ? swapWith : nextSeat(r, seat);     // llega de fuera: lo que no sea un asiento, el siguiente
    [r.hands[seat], r.hands[other]] = [r.hands[other], r.hands[seat]];
    r.called[seat] = r.called[other] = false;
    drop(r, seat, other);
    events.push({ t: 'swap', seat, with: other });
    if (r.hands[other].length === 1) r.called[other] = true;   // recibe una sola carta sin haber hecho nada: no se le puede pillar
  }
  if (r.rules.sevenZero && !calm && c.number === 0) {
    const seats = active(r), round = { ...r, lap: null }, hands = new Map(seats.map((i) => [nextSeat(round, i), r.hands[i]]));     // giran todas, también en la última vuelta
    for (const [i, hand] of hands) { r.hands[i] = hand; r.called[i] = hand.length === 1; }
    drop(r, ...seats);
    events.push({ t: 'rotate', dir: r.dir });
  }
  const swapped = r.rules.sevenZero && !calm && (c.number === 7 || c.number === 0);
  if (!swapped && r.hands[seat].length === 1 && !r.called[seat]) r.late = [...r.late, { seat, at: r.turns }];
  let steps = 1;
  if (c.sign === 'turn') { r.dir = -r.dir; events.push({ t: 'direction', dir: r.dir }); if (active(r).length === 2) steps = 2; }
  if (c.sign === 'skip') steps = 2;
  const victim = nextSeat(r, seat), plays = toPlay(r, victim);          // en el último turno de la última vuelta, el siguiente roba, pero ya no pierde ningún turno
  if (steps === 2 && plays) events.push({ t: 'skipped', seat: victim, why: c.sign });
  if (c.sign === '+2' || c.sign === '+4') {
    const n = (r.debt?.n ?? 0) + Number(c.sign[1]);
    if (r.rules.stack && plays) r.debt = { sign: c.sign, n };
    // El +4 de la caja: el siguiente decide si se lo cree. Si ya no le queda turno, no se le pregunta: roba y ya está
    else if (c.sign === '+4' && !r.rules.stack && !r.rules.freeFour && victim !== seat && plays) {
      advance(r, 1, events);
      Object.assign(r, { phase: 'doubt', doubt: { by: seat, guilty, color: before } });
      events.push({ t: 'doubt', seat: r.turn, by: seat });
      return;
    }
    else { r.debt = null; events.push({ t: 'draw', seat: victim, n: take(r, victim, n, rnd, events).length, why: c.sign }); if (plays) { events.push({ t: 'skipped', seat: victim, why: c.sign }); steps = 2; } }
  }
  advance(r, steps, events);
}

// ═════════════════════════ Empezar ═════════════════════════
/**
 * Reparte y levanta la primera carta.
 * @param {{ players:number, rules?:object, dealer?:number, gone?:boolean[], away?:boolean[] }} o   dealer: quien «reparte»; empieza el siguiente
 * @returns {{ r, events }}
 */
export function newRound({ players, rules = defaultRules(), dealer = 0, gone = [], away = [] }, rnd) {
  if (!(players >= SEATS.min && players <= maxSeats(rules))) throw new RangeError(`de ${SEATS.min} a ${maxSeats(rules)} jugadores`);
  const flags = (list) => Array.from({ length: players }, (_, i) => !!list[i]);
  const r = { rules, n: players, hands: Array.from({ length: players }, () => []), deck: shuffle(deck(), rnd), pile: [], color: null, dir: 1, turn: dealer, dealer, phase: 'play', drawn: null,
    solving: null, doubt: null, debt: null, called: flags([]), late: [], gone: flags(gone), away: flags(away), dry: 0, turns: 0, lap: null, winners: null, reason: null };
  const events = [];
  for (let k = 0; k < rules.hand; k++) for (let i = 0; i < players; i++) if (!r.gone[i]) r.hands[i].push(r.deck.pop());
  while (card(r.deck.at(-1)).sign === '+4') r.deck = shuffle(r.deck, rnd);     // un +4 no puede ser la primera: vuelve al mazo
  const first = r.deck.pop(), c = card(first);
  r.pile.push(first);
  r.color = c.color;
  events.push({ t: 'deal', n: rules.hand }, { t: 'flip', card: first });
  r.turn = nextSeat(r, dealer);
  if (c.sign === 'wild') { r.phase = 'color'; events.push({ t: 'turn', seat: r.turn }); }
  else if (c.sign === 'turn' && active(r).length > 2) { r.dir = -1; r.turn = playing(r, dealer) ? dealer : nextSeat(r, dealer); events.push({ t: 'direction', dir: -1 }, { t: 'turn', seat: r.turn }); }
  else if (c.sign === 'skip' || c.sign === 'turn') { const lost = r.turn; r.turn = nextSeat(r); events.push({ t: 'skipped', seat: lost, why: c.sign }, { t: 'turn', seat: r.turn }); }
  else if (c.sign === '+2') { const victim = r.turn; events.push({ t: 'draw', seat: victim, n: take(r, victim, 2, rnd, events).length, why: '+2' }, { t: 'skipped', seat: victim, why: '+2' }); r.turn = nextSeat(r); events.push({ t: 'turn', seat: r.turn }); }
  else events.push({ t: 'turn', seat: r.turn });
  return { r, events };
}

// ═════════════════════════ Qué se puede echar ═════════════════════════
/** Por qué no se puede echar una carta, con las palabras que se enseñan; null si se puede. */
export function whyNot(r, seat, id) {
  const c = card(id), top = card(r.pile.at(-1));
  if (r.debt) return c.sign === r.debt.sign ? null : `Solo vale otro ${r.debt.sign}. Si no tienes, robas ${r.debt.n}.`;
  if (c.sign === 'wild') return null;
  if (c.sign === '+4') return !r.rules.stack || r.rules.freeFour || !bluffing(r, seat) ? null : `Acumulando, el +4 solo vale si no tienes ninguna carta de color ${COLOR_NAMES[r.color]}.`;
  return c.color === r.color || c.sign === top.sign ? null : `Tiene que ser de color ${COLOR_NAMES[r.color]}${top.wild ? '' : ` o tener ${SAME[top.sign] ?? `un ${top.sign}`}`}.`;
}
/** ¿Tiene cartas del color de la mesa? Entonces echar ahora un +4 es un farol: si no se lo creen, roba 4. Con «acumular» no se deja, y con «cuando quieras» da igual. */
export const bluffing = (r, seat) => r.hands[seat].some((x) => card(x).color === r.color);
const SAME = { skip: 'un salta', turn: 'un cambio de sentido', '+2': 'un +2' };
/** Las cartas que puede echar ese asiento ahora mismo. Tras robar, solo la robada. */
export function playable(r, seat) {
  if (seat !== r.turn || (r.phase !== 'play' && r.phase !== 'drawn')) return [];
  return (r.phase === 'drawn' ? [r.drawn] : r.hands[seat]).filter((id) => whyNot(r, seat, id) === null);
}

/**
 * «Ve pensando la tuya»: mientras alguien resuelve su operación ya se sabe qué carta queda arriba, así que el siguiente puede dejar elegida la suya.
 * null si no se está resolviendo o si la carta va a cambiar las manos. @returns {{ seat:number, cards:string[] }|null}
 */
export function preview(r) {
  if (r.phase !== 'solve' || (r.rules.sevenZero && [0, 7].includes(card(r.solving.card).number))) return null;
  const seat = nextSeat(r);
  return seat === r.solving.seat || !toPlay(r, seat) ? null : { seat, cards: r.hands[seat].filter((id) => whyNot(r, seat, id) === null) };
}

// ═════════════════════════ Jugar ═════════════════════════
const fail = (code) => ({ error: code });
/**
 * Echar una carta. @param {{ card:string, color?:string, swapWith?:number }} move   color: obligatorio con los comodines (menos si es la última)
 * @returns {{ r, events } | { error:'not_your_turn'|'not_playable'|'color' }}
 */
export function play(r0, seat, { card: id, color = null, swapWith = null }, rnd) {
  if (seat !== r0.turn || (r0.phase !== 'play' && r0.phase !== 'drawn')) return fail('not_your_turn');
  if (!playable(r0, seat).includes(id)) return fail('not_playable');
  const c = card(id), last = r0.hands[seat].length === 1, guilty = c.sign === '+4' && bluffing(r0, seat);
  if (c.wild && !last && !COLORS.includes(color)) return fail('color');
  const r = copy(r0), events = [];
  r.hands[seat].splice(r.hands[seat].indexOf(id), 1);
  r.pile.push(id);
  r.color = c.wild ? (COLORS.includes(color) ? color : r.color) : c.color;
  Object.assign(r, { dry: 0, drawn: null });
  drop(r, seat);                                        // vuelve a jugar sin que le hayan pillado: se ha librado
  events.push({ t: 'play', seat, card: id, color: r.color });
  if (r.rules.calc && c.number !== null) { r.phase = 'solve'; r.solving = { seat, card: id, swapWith }; return { r, events }; }
  land(r, seat, id, { swapWith, guilty, before: r0.color }, rnd, events);
  return { r, events };
}
/** Le han echado un +4 y se lo cree (o se le acaba el tiempo): roba 4 y pierde el turno. */
export function accept(r0, seat, rnd) {
  if (r0.phase !== 'doubt' || seat !== r0.turn) return fail('not_your_turn');
  const r = copy(r0), events = [];
  events.push({ t: 'draw', seat, n: take(r, seat, 4, rnd, events).length, why: '+4' }, { t: 'skipped', seat, why: '+4' });
  advance(r, 1, events);
  return { r, events };
}
/**
 * «¡No me lo creo!»: si quien echó el +4 tenía el color, roba él los 4 y quien dudaba juega como si nada (con el color elegido); si no lo tenía, quien dudaba
 * roba 6 y pierde el turno. La mano no se enseña: lo comprueba el juego.
 */
export function doubt(r0, seat, rnd) {
  if (r0.phase !== 'doubt' || seat !== r0.turn) return fail('not_your_turn');
  const r = copy(r0), { by, guilty } = r0.doubt, events = [{ t: 'doubted', seat, by, ok: guilty }];
  r.doubt = null;
  if (guilty) { events.push({ t: 'draw', seat: by, n: take(r, by, PENALTY.bluff, rnd, events).length, why: 'bluff' }); r.phase = 'play'; return { r, events }; }
  events.push({ t: 'draw', seat, n: take(r, seat, PENALTY.doubt, rnd, events).length, why: 'doubt' }, { t: 'skipped', seat, why: '+4' });
  advance(r, 1, events);
  return { r, events };
}
/** El resultado de la operación. Mal (o sin tiempo): la carta se queda echada y roba 2, así que todavía no gana. */
export function solve(r0, seat, ok, rnd) {
  if (r0.phase !== 'solve' || r0.solving.seat !== seat) return fail('not_your_turn');
  const r = copy(r0), events = [{ t: 'solved', seat, ok }], { card: id, swapWith } = r.solving;
  r.solving = null;
  if (!ok) events.push({ t: 'draw', seat, n: take(r, seat, PENALTY.wrong, rnd, events).length, why: 'wrong' });
  land(r, seat, id, { swapWith, calm: !ok }, rnd, events);
  return { r, events };
}
/** Robar del mazo. Se puede aunque se tenga una que valga. Con «acumular» y deuda encima, roba la deuda y pierde el turno. */
export function draw(r0, seat, rnd) {
  if (seat !== r0.turn || r0.phase !== 'play') return fail('not_your_turn');
  const r = copy(r0), events = [];
  if (r.debt) {
    events.push({ t: 'draw', seat, n: take(r, seat, r.debt.n, rnd, events).length, why: r.debt.sign }, { t: 'skipped', seat, why: r.debt.sign });
    r.debt = null;
    advance(r, 1, events);
    return { r, events };
  }
  let got = take(r, seat, 1, rnd, events), n = got.length;
  if (r.rules.drawUntil) while (got.length && n < UNTIL_MAX && whyNot(r, seat, got[0]) !== null) { got = take(r, seat, 1, rnd, events); n += got.length; }
  events.push({ t: 'draw', seat, n, why: 'turn' });
  r.dry = n ? 0 : r.dry + 1;
  if (r.dry >= active(r).length) { end(r, fewest(r), 'stuck', events); return { r, events }; }     // nadie puede ni robar ni echar
  if (got.length && whyNot(r, seat, got[0]) === null) { r.phase = 'drawn'; r.drawn = got[0]; } else advance(r, 1, events);
  return { r, events };
}
/** Quedarse con la que se acaba de robar. */
export function keep(r0, seat) {
  if (seat !== r0.turn || r0.phase !== 'drawn') return fail('not_your_turn');
  const r = copy(r0), events = [{ t: 'keep', seat }];
  advance(r, 1, events);
  return { r, events };
}
/** Solo si la primera carta de la ronda es un comodín: quien empieza elige el color y juega. */
export function pickColor(r0, seat, color) {
  if (seat !== r0.turn || r0.phase !== 'color') return fail('not_your_turn');
  if (!COLORS.includes(color)) return fail('color');
  return { r: { ...copy(r0), color, phase: 'play' }, events: [{ t: 'color', seat, color }] };
}
/** El color que más tiene en la mano (el que se propone, y el que sale si se acaba el tiempo). */
export function bestColor(r, seat) {
  const count = COLORS.map((color) => r.hands[seat].filter((id) => card(id).color === color).length);
  return COLORS[count.indexOf(Math.max(...count))];
}
/** Se ha acabado el tiempo: roba una y pasa · si ya había robado, se la queda · en la operación, cuenta como fallo · en el color, el que más tiene. */
export function timeout(r0, rnd) {
  const seat = r0.turn;
  if (r0.phase === 'solve') return solve(r0, seat, false, rnd);
  if (r0.phase === 'doubt') return accept(r0, seat, rnd);
  if (r0.phase === 'drawn') return keep(r0, seat);
  if (r0.phase === 'color') return pickColor(r0, seat, bestColor(r0, seat));
  if (r0.phase !== 'play') return fail('not_your_turn');
  const calm = r0.debt ? r0 : { ...r0, rules: { ...r0.rules, drawUntil: false } };    // a quien no está mirando no se le llena la mano
  const out = draw(calm, seat, rnd);
  out.r.rules = r0.rules;
  if (out.r.phase !== 'drawn') return out;
  const kept = keep(out.r, seat);
  return { r: kept.r, events: [...out.events, ...kept.events] };
}

// ═════════════════════════ Avisar y pillar ═════════════════════════
/** Se puede avisar en tu turno, con dos cartas y alguna que valga; mientras resuelves con una en la mano; o después, mientras no te pillen. */
export function canCall(r, seat) {
  if (r.phase === 'end' || r.called[seat]) return false;
  if (isLate(r, seat)) return true;
  if (r.turn !== seat) return false;
  return r.phase === 'solve' ? r.hands[seat].length === 1 : r.hands[seat].length === 2 && playable(r, seat).length > 0;
}
export function call(r0, seat) {
  if (!canCall(r0, seat)) return fail('nothing_to_call');
  const r = copy(r0);
  r.called[seat] = true;
  drop(r, seat);
  return { r, events: [{ t: 'call', seat }] };
}
/** Pillar a `seat`, que se ha quedado con una carta sin avisar: roba 2. Puede haber varias personas así a la vez. Equivocarse no cuesta nada. */
export function catchLate(r0, by, seat, rnd) {
  if (seat === by || !isLate(r0, seat) || !playing(r0, by)) return fail('nobody_late');
  const r = copy(r0), events = [{ t: 'caught', seat, by }];
  drop(r, seat);
  events.push({ t: 'draw', seat, n: take(r, seat, PENALTY.late, rnd, events).length, why: 'late' });
  return { r, events };
}
/** Se ha pasado el rato de pillar a `seat` (lo decide el servidor: TIMES.late). */
export function closeLate(r0, seat) { const r = copy(r0); drop(r, seat); return { r, events: [] }; }

// ═════════════════════════ Irse y descansar ═════════════════════════
/** Nadie puede jugar: la ronda espera limpia a quien vuelva, sin restos de la jugada de quien se fue (ni la carta que robó ni su operación). */
const idle = (r) => Object.assign(r, { phase: r.color === null ? 'color' : 'play', drawn: null, solving: null, doubt: null });
/** Se va: sus cartas vuelven al mazo, barajadas entre las demás. Si queda una sola persona, se acaba sin que gane nadie. */
export function leave(r0, seat, rnd) {
  const r = copy(r0), events = [{ t: 'left', seat }], his = r.turn === seat && r.phase !== 'end';
  if (r.gone[seat]) return { r: r0, events: [] };
  r.gone[seat] = true;
  r.deck = shuffle([...r.deck, ...r.hands[seat]], rnd);
  r.hands[seat] = [];
  drop(r, seat);
  if (r.lap && !his) r.lap = r.lap.filter((i) => i !== seat);
  if (r.phase === 'end') return { r, events };
  if (r.gone.filter((g) => !g).length < 2) { end(r, [], 'alone', events); return { r, events }; }
  if (r.phase === 'doubt' && r.doubt.by === seat) Object.assign(r, { phase: 'play', doubt: null });      // se va quien lo echó: se perdona
  if (his) { if (r.phase === 'play' || r.phase === 'drawn') r.debt = null; if (r.phase === 'color') r.color = COLORS[int(rnd, 4)]; if (active(r).length) advance(r, 1, events); else idle(r); }
  return { r, events };
}
/** Descansa: conserva su mano, no juega, no roba ni se le puede echar un +2. */
export function rest(r0, seat, rnd) {
  if (r0.away[seat] || r0.gone[seat] || r0.phase === 'end') return { r: r0, events: [] };
  let r = r0, events = [];
  if (r.turn === seat && r.phase === 'solve') ({ r, events } = solve(r, seat, false, rnd));
  else if (r.turn === seat && r.phase === 'doubt') ({ r, events } = accept(r, seat, rnd));
  r = copy(r); r.away[seat] = true;
  events = [...events, { t: 'rest', seat }];
  drop(r, seat);
  if (r.lap && r.turn !== seat) r.lap = r.lap.filter((i) => i !== seat);
  if (r.turn === seat && r.phase !== 'end') { if (!active(r).length) idle(r); else { if (r.phase === 'color') r.color = bestColor(r, seat); advance(r, 1, events); } }
  return { r, events };
}
export function unrest(r0, seat) {
  const r = copy(r0); r.away[seat] = false;
  if (!r0.away[seat] || r.phase === 'end') return { r: r0, events: [] };
  const events = [{ t: 'back', seat }];
  if (r.away[r.turn] || r.gone[r.turn]) { r.turn = seat; idle(r); events.push({ t: 'turn', seat }); }   // descansaban todos
  return { r, events };
}
/** Quién va mejor: menos cartas y, si empatan, menos puntos en la mano. Pueden ser varios. */
export function fewest(r) {
  const seats = active(r).length ? active(r) : r.hands.map((_, i) => i).filter((i) => !r.gone[i]);
  const score = (i) => r.hands[i].length * 10_000 + handPoints(r, i), best = Math.min(...seats.map(score));
  return seats.filter((i) => score(i) === best);
}
/** Ha sonado el tiempo máximo de la ronda: un turno más para cada persona, ni uno ni dos, y gana quien tenga menos cartas. */
export function ringBell(r0) {
  if (r0.phase === 'end' || r0.lap !== null) return { r: r0, events: [] };
  const r = copy(r0);
  r.lap = active(r);
  return { r, events: [{ t: 'bell', turns: r.lap.length }] };
}

// ═════════════════════════ Puntos y partida ═════════════════════════
export const handPoints = (r, seat) => r.hands[seat].reduce((sum, id) => sum + points(id), 0);
/** Lo que se lleva quien gana la ronda: los puntos de las cartas de los demás. Con varios ganadores, cada uno lo de quienes no han ganado. */
export function roundPoints(r) {
  const pot = r.hands.reduce((sum, _, i) => sum + (r.winners.includes(i) ? 0 : handPoints(r, i)), 0);
  return r.hands.map((_, i) => (r.winners.includes(i) ? pot : 0));
}
export const newMatch = (players) => ({ round: 0, scores: Array(players).fill(0), wins: Array(players).fill(0) });
export function addRound(match, r) {
  const got = roundPoints(r);
  return { round: match.round + 1, scores: match.scores.map((s, i) => s + got[i]), wins: match.wins.map((w, i) => w + (r.winners.includes(i) ? 1 : 0)) };
}
/** @returns {null|{ winners:number[] }} null si queda otra ronda. Empate a puntos: más rondas ganadas; si siguen igual, ganan juntos. `gone`: quien se ha ido no gana. */
export function matchResult(match, kind, gone = []) {
  const { rounds, target } = MATCHES[kind];
  if (rounds ? match.round < rounds : !match.scores.some((s, i) => !gone[i] && s >= target)) return null;
  const seats = match.scores.map((_, i) => i).filter((i) => !gone[i]);
  if (!match.wins.some((w, i) => w && !gone[i])) return { winners: [] };
  const value = (i) => match.scores[i] * 1000 + match.wins[i], best = Math.max(...seats.map(value));
  return { winners: seats.filter((i) => value(i) === best) };
}
