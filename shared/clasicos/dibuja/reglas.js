// Clásicos · DIBUJA Y ADIVINA: las reglas, sin pantalla y sin tinta (docs/DIBUJA.md). Pensadas para el adaptador de la base de mesas (docs/CLASICOS.md §5.1).
//
// Funciones PURAS: ni reloj, ni nombres, ni red, y no modifican lo que reciben. El azar entra siempre como parámetro: `rnd()` da un número de 0 a 1 (sin llegar a 1).
// Todo lo que hay en el estado sobrevive a JSON. No saben de letras ni de tinta: las palabras se las da quien reparte, si un intento vale lo dice quien compara, y de los
// dibujos solo les llega que ya hay una raya.
//
//   newGame({ config, seats, words, types, starter }, rnd)     reparte equipos y abre el primer dibujo
//   act(state, seat, move, rnd)                                lo que hace la gente (LOOSE, en opciones.js)
//   waiting · windows · timeout                                a quién se espera y cuánto, los ratos que corren a la vez, y lo que pasa cuando vencen
//   ring                                                       avisa de la última vuelta: por el tope de tiempo, o porque el profe va cerrando
//   halt · takePencil                                          lo que puede hacer el profe con una mesa: parar un dibujo, y quitar o devolver el lápiz
//   leave · rest · unrest                                      irse, descansar y volver
//   over · viewOf · showEvent · summary · report · nextStarter     cómo ha acabado, lo que ve cada cual, y lo que se cuenta al final a la gente y al profe
//
// Devuelven { state, events, notes? }, { quiet, state?, notes? } (solo se le contesta a quien lo ha pedido) o { error }.
//
// EL ESTADO (nunca viaja entero: la palabra va dentro):
//   config, types, len    la configuración, los tipos de palabra en el orden de este camino y las casillas hasta el marco
//   people    [{ how, draws, pencil, gone, away, help }]      cómo responde · quiere dibujar · el profe le deja · se ha ido · no contesta · juega con pistas
//   teams     [{ queue, at, out, waits, lag }]      queue: quién dibuja después, por orden · at: casilla · out: se ha juntado con otro · lag: lo más lejos que ha ido de la cabeza
//   turn      el equipo que juega                   todo, put      sin equipos: a quién le falta dibujar, y a quién ya se ha dejado una vez para el final
//   n, phase  el número del dibujo, y 'look' mira su palabra · 'draw' · 'roll' han acertado y toca el dado · 'show' se enseña cuál era · 'end'
//   all       ¿todos a la vez?                      drawers   quién dibuja: una persona, o una por equipo
//   card, type, tray      la tarjeta { w, … }, su tipo y las letras de las fichas
//   ready, inked, tried, quiet, knows      asientos: listos · con una raya hecha · lo han intentado · la han pillado en secreto · la han visto y ya no la dibujan
//   got       [{ seat, early }] quienes la han acertado jugando
//   letters   a quién se le ha recordado en este dibujo que no valen letras ni números
//   said      [{ seat, w, team }] lo último que se ha dicho y se puede enseñar      deck, spent   las tarjetas por salir y las que ya han salido
//   seen      palabras que ya han salido en esta mesa, contando las partidas de antes: la revancha empieza por las demás
//   looks     cuántas veces se ha empezado a mirar en este dibujo (cada una estrena reloj)      idles   lápices que han pasado de mano por no empezar
//   run       { team, n } la racha de ahora         die       { team, seat, n, from, to } la última tirada
//   ringing, lap, tie     suena la última vuelta · equipos a los que les falta · equipos que desempatan
//   solo      queda un solo equipo, con todo el mundo dentro          points, hits    puntos por asiento · aciertos de cada mitad, a dúo
//   log       [{ n, w, type, all, ok, team, drawers, said, skip? }] los dibujos, para el final (team: el equipo que acertó en «¡Todos a la vez!» · skip: a dúo, «Paso, otra» con algo pintado)          stats · end { winners, reason, team }
//   mark      cómo iba todo al empezar este dibujo: si el profe lo anula, aunque ya lo hubieran acertado, se vuelve ahí
//   aside     [{ n, seat, w }] dibujos con tinta que ya no son de la partida (anulados, o de quien se ha quedado sin lápiz): solo los ve el profe, y se pueden avisar
import { DIE, LIMITS, POINTS, helped, lenOf, paceFor, roundsOf, split, squareAt, teamsFor, timesOf } from './opciones.js';

const int = (rnd, n) => Math.min(n - 1, Math.floor(rnd() * n));
export function shuffle(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = int(rnd, i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
const without = (list, x) => list.filter((y) => y !== x);
/** Una copia que se puede cambiar. Las tarjetas y los apuntes no se tocan nunca: se comparten. */
const draft = (s) => ({
  ...s, people: s.people.map((p) => ({ ...p })), teams: s.teams.map((t) => ({ ...t, queue: [...t.queue] })), stats: s.stats.map((x) => ({ ...x, types: [...x.types] })),
  todo: [...s.todo], drawers: [...s.drawers], ready: [...s.ready], inked: [...s.inked], tried: [...s.tried], quiet: [...s.quiet], knows: [...s.knows], letters: [...s.letters], got: [...s.got], said: [...s.said], claims: s.claims.map((c) => ({ ...c })), undo: s.undo && { ...s.undo }, tries: [...s.tries],
  points: [...s.points], hits: [...s.hits], put: [...s.put], log: [...s.log], aside: [...s.aside], deck: { ...s.deck }, spent: { ...s.spent }, lap: s.lap && [...s.lap],
});

// ═════════════════════════ Quién es quién ═════════════════════════
const byTeams = (s) => s.config.mode === 'teams';
const isDuo = (s) => s.config.mode === 'duo';
const aloud = (s) => s.config.answer === 'voice';
const here = (s, i) => !s.people[i].gone && !s.people[i].away;
const everyone = (s) => s.people.map((_, i) => i);
/** El equipo de cada asiento. null: sin equipos, o quien se ha ido. */
export const teamOf = (s, seat) => { const k = s.teams.findIndex((t) => t.queue.includes(seat)); return k < 0 ? null : k; };
const present = (s, k) => s.teams[k].queue.filter((i) => here(s, i));
/** A quién le toca el lápiz: quien hace más que no dibuja. Si nadie más quiere, también a quien prefiere adivinar; nunca a quien el profe se lo ha quitado. */
const drawerOf = (s, list) => list.find((i) => here(s, i) && s.people[i].pencil && s.people[i].draws) ?? list.find((i) => here(s, i) && s.people[i].pencil) ?? null;
/** ¿Puede jugar? Hacen falta dos: quien dibuja y quien adivina. */
const able = (s, k) => !s.teams[k].out && present(s, k).length >= 2 && drawerOf(s, s.teams[k].queue) !== null;
const alive = (s) => s.teams.map((_, k) => k).filter((k) => !s.teams[k].out);
/** El equipo que va detrás en el turno. */
function after(s, k) {
  for (let step = 1; step <= s.teams.length; step++) { const next = (k + step) % s.teams.length; if (!s.teams[next].out) return next; }
  return k;
}
/** Quién puede adivinar de verdad en este dibujo; los demás, si no dibujan, solo en secreto. */
function guessers(s) {
  const others = everyone(s).filter((i) => !s.people[i].gone && !s.drawers.includes(i) && !s.knows.includes(i));
  return byTeams(s) ? others.filter((i) => playing(s).includes(teamOf(s, i))) : others;
}
/** Los equipos que se juegan este dibujo. */
const playing = (s) => (!byTeams(s) ? [] : s.all ? s.drawers.map((i) => teamOf(s, i)) : [s.turn]);

// ═════════════════════════ Tarjetas y fichas ═════════════════════════
/** Las letras de una palabra, como van en las fichas: en mayúscula, sin tildes y con su ñ. */
const lettersOf = (word) => [...word.toUpperCase().replaceAll('Ñ', '\u0001').normalize('NFD').replace(/\p{M}+/gu, '').replaceAll('\u0001', 'Ñ')].filter((c) => /\p{L}/u.test(c));
/** Cuántas letras tiene cada trozo: [3, 5]. */
export const boxesOf = (word) => word.split(/[\s-]+/).map((part) => lettersOf(part).length).filter(Boolean);
const USUAL = 'AEOSRNIDLCTUMPBG';
/** Las fichas: las letras de la palabra y dos o tres de más, revueltas. Nunca salen ya puestas en orden. */
export function trayOf(word, rnd) {
  const letters = lettersOf(word), extra = letters.length <= 5 ? 2 : LIMITS.extraTiles, more = shuffle([...USUAL].filter((c) => !letters.includes(c)), rnd).slice(0, extra);
  const tray = shuffle([...letters, ...more], rnd), start = letters.join('');
  return tray.join('').startsWith(start) ? [...tray.slice(1), tray[0]] : tray;
}
/** Saca una tarjeta de ese tipo (null: de cualquiera). Cuando se acaban, vuelven las que ya han salido. */
function deal(s, type, rnd) {
  if (s.card) s.spent[s.type] = [...s.spent[s.type], s.card];
  const kind = type ?? s.types[int(rnd, s.types.length)];
  if (!s.deck[kind].length) { s.deck[kind] = shuffle(s.spent[kind], rnd); s.spent[kind] = []; if (s.deck[kind].length > 1 && s.deck[kind][0] === s.card) s.deck[kind] = [...s.deck[kind].slice(1), s.card]; }
  [s.card] = s.deck[kind];
  s.deck[kind] = s.deck[kind].slice(1);
  s.type = kind;
  s.seen = [...without(s.seen, s.card.w), s.card.w].slice(-LIMITS.seen);
  s.tray = s.people.some((p) => p.how === 'tiles') ? trayOf(s.card.w, rnd) : null;
}

// ═════════════════════════ Lo que se lleva por asiento ═════════════════════════
/** acts: dibujos en los que ha hecho algo · drawn, understood, every: los suyos, los que le han adivinado y los que ha pillado todo el mundo · guessed, secret · together: «¡Todos a la vez!» ganados · run: la mejor racha · types: de qué tipos le han adivinado alguno */
const newStats = () => ({ acts: 0, drawn: 0, understood: 0, every: 0, guessed: 0, secret: 0, together: 0, run: 0, tries: 0, types: [] });
/** Ha hecho algo en este dibujo: cuenta una vez, por mucho que lo intente. */
function acted(s, seat) { if (!s.tried.includes(seat)) { s.tried.push(seat); s.stats[seat].acts += 1; } }

// ═════════════════════════ Empezar ═════════════════════════
/**
 * Una partida nueva, con el primer dibujo ya abierto.
 * @param {object} how
 * @param {import('./opciones.js').DrawConfig} how.config
 * @param {Array<{ base?:number, how?:'write'|'tiles', draws?:boolean, team?:number|null }>} how.seats  base: su curso · how: cómo responde (howFor) · draws: false, «Prefiero adivinar» · team: el que ha elegido
 * @param {Record<string, Array<{ w:string }>>} how.words  tarjetas de cada tipo, ya elegidas para esta gente; de más que `w` (una pista, un dibujito, la traducción…) no se mira nada: se le enseña a quien dibuja
 * @param {string[]} [how.types]  los tipos o los temas que salen
 * @param {number|null} [how.starter]  un asiento: empieza su equipo, o dibuja primero
 * @param {string[]} [how.seen]  en la revancha, `seen` de la partida de antes: esas palabras se dejan para cuando se acaben las demás
 */
export function newGame({ config: asked, seats, words, types = Object.keys(words), starter = null, seen = [] }, rnd) {
  const config = { ...asked, pace: paceFor(asked, seats.map((x) => x.base)) }, n = seats.length, kinds = shuffle(types.filter((type) => words[type]?.length), rnd), each = (value) => seats.map(() => value);
  if (!kinds.length) throw new TypeError('dibuja: hacen falta palabras');
  const cap = kinds.length === 1 ? LIMITS.deck * 3 : LIMITS.deck, old = new Map(seen.map((w, i) => [w, i + 1])), age = (card) => old.get(card.w) ?? 0;
  const s = {
    config, types: kinds, len: 0, people: seats.map((x) => ({ how: x.how ?? 'write', draws: x.draws !== false, pencil: true, gone: false, away: false, help: config.answer !== 'voice' && (helped(config, x.base) || x.how === 'tiles') })),
    teams: [], turn: null, todo: [], put: [], n: 0, phase: 'look', all: false, drawers: [], card: null, type: null, tray: null, ready: [], inked: [], tried: [], quiet: [], knows: [], letters: [], got: [], said: [], claims: [], undo: null, tries: each(0),
    deck: Object.fromEntries(kinds.map((type) => [type, shuffle(words[type], rnd).sort((a, b) => age(a) - age(b)).slice(0, cap)])), spent: Object.fromEntries(kinds.map((type) => [type, []])), seen: [...seen],
    hint: 0, looks: 0, idles: 0, changed: false, run: null, die: null, ringing: false, lap: null, tie: null, solo: false, first: null, points: each(0), hits: [0, 0], log: [], stats: seats.map(newStats), mark: null, aside: [], end: null,
  };
  const ev = [{ t: 'deal' }], first = Number.isInteger(starter) && starter >= 0 && starter < n ? starter : int(rnd, n);
  if (byTeams(s)) {
    s.teams = split(seats, teamsFor(config, n), rnd).map((list) => ({ queue: shuffle(list, rnd), at: 0, out: false, waits: 0, lag: 0 }));
    s.len = lenOf(config, s.teams.length);
    s.turn = teamOf(s, first);
    nextTeam(s, 'again', rnd, ev);
  } else {
    const order = [...everyone(s).slice(first), ...everyone(s).slice(0, first)];
    s.todo = isDuo(s) ? order : Array.from({ length: roundsOf(config, n) }, () => order).flat();
    nextPerson(s, rnd, ev);
  }
  s.first = first;
  return { state: s, events: ev };
}

// ═════════════════════════ De un dibujo a otro ═════════════════════════
/** Ese dibujo ya no es de la partida, pero se guarda aparte por si hay que mirarlo: solo si había algo. */
function putAside(s, seat, n = s.n, w = s.card?.w) { if (n !== s.n || s.inked.includes(seat)) s.aside = [...s.aside.filter((x) => x.n !== n || x.seat !== seat), { n, seat, w }].slice(-LIMITS.aside); }
/** Se deja el dibujo que había. Si no ha llegado a contar (lo han anulado, o quien dibujaba ya no está), aparte. */
function drop(s) { if (s.n && !s.log.some((x) => x.n === s.n)) for (const seat of s.drawers) putAside(s, seat); }
/** Una lámina nueva. */
function sheet(s, { drawers, all = false, type = null }, rnd, ev) {
  drop(s);
  Object.assign(s, { n: s.n + 1, phase: 'look', all, drawers, ready: [], inked: [], tried: [], quiet: [], knows: [], letters: [], got: [], said: [], claims: [], undo: null, tries: s.people.map(() => 0), hint: 0, looks: 0, changed: false });
  deal(s, type, rnd);
  ev.push({ t: 'turn', n: s.n, team: s.turn, drawers: [...drawers], all, type: s.type });
}
/** Abre el dibujo del equipo `k` en la casilla en la que está. En «¡Todos a la vez!» dibuja una persona de cada equipo; si solo puede uno, juega él solo. */
function open(s, k, rnd, ev) {
  const square = squareAt(s.teams[k].at, { len: s.len, types: s.types, together: s.config.together });
  const teams = (s.tie ?? alive(s)).filter((j) => able(s, j)), all = (square.all || Boolean(s.tie)) && teams.length > 1, who = (all ? teams : [k]);
  const drawers = who.map((j) => drawerOf(s, s.teams[j].queue) ?? s.teams[j].queue.find((i) => here(s, i)) ?? s.teams[j].queue[0]);
  s.turn = k;
  who.forEach((j, i) => { s.teams[j].queue = [...without(s.teams[j].queue, drawers[i]), drawers[i]]; });      // quien dibuja pasa al final de la cola
  sheet(s, { drawers, all, type: square.type }, rnd, ev);
}
/**
 * El turno siguiente. `how`: 'pass', le toca al de detrás · 'stay', han acertado y siguen · 'again', el dibujo no ha valido y repite el mismo equipo con otra persona.
 * Antes de dar el turno a un equipo que se ha quedado corto, se le espera un poco; si no vuelve nadie, se arregla la mesa (regroup).
 */
function nextTeam(s, how, rnd, ev) {
  if (s.tie && how !== 'again') { finish(s, s.tie.flatMap((k) => present(s, k)), 'tie', null, ev); return; }
  if (s.n >= LIMITS.drawings) s.ringing = true;
  if (how !== 'again') s.idles = 0;
  if (s.ringing && !s.lap && how !== 'again') { s.lap = []; for (let i = 1; i <= s.teams.length; i++) { const k = (s.turn + i) % s.teams.length; if (!s.teams[k].out) s.lap.push(k); } }
  const pick = () => { while (s.lap?.length) { const k = s.lap.shift(); if (!s.teams[k].out) return k; } return null; };
  let k = how === 'again' ? s.turn : s.lap ? pick() : how === 'stay' ? s.turn : after(s, s.turn);
  for (let guard = 0; guard < 60; guard++) {
    if (k === null) { lapEnd(s, rnd, ev); return; }
    if (s.teams[k].out) { k = s.lap ? pick() : after(s, k); continue; }
    if (able(s, k)) { s.teams[k].waits = 0; open(s, k, rnd, ev); return; }
    const team = s.teams[k], coming = team.queue.some((i) => s.people[i].away);
    if (coming && team.waits < LIMITS.waits && alive(s).some((j) => j !== k && able(s, j))) { team.waits += 1; ev.push({ t: 'wait', team: k }); k = s.lap ? pick() : after(s, k); continue; }
    if (!regroup(s, k, ev)) { if (!s.end) open(s, k, rnd, ev); return; }        // no hay más gente: se abre con quien haya, y la mesa espera
    if (s.end) return;
  }
  open(s, alive(s)[0], rnd, ev);
}
/** Al acabar la última vuelta gana quien va más lejos. Si empatan, uno más, «¡Todos a la vez!», entre los que empatan. */
function lapEnd(s, rnd, ev) {
  const top = Math.max(...alive(s).map((k) => s.teams[k].at)), best = alive(s).filter((k) => s.teams[k].at === top);
  if (s.solo) { finish(s, [], 'together', null, ev); return; }
  if (best.length === 1) { finish(s, present(s, best[0]), 'lap', best[0], ev); return; }
  if (best.filter((k) => able(s, k)).length < 2) { finish(s, best.flatMap((k) => present(s, k)), 'tie', null, ev); return; }
  s.tie = best;
  ev.push({ t: 'tie', teams: [...best] });
  open(s, best[0], rnd, ev);
}
/**
 * El equipo `k` se ha quedado con una sola persona, o con ninguna. Nadie se queda fuera y nadie elige: del equipo más grande se pasa quien ha dibujado hace menos; si no
 * sobra gente, se junta con el que va último; y si solo quedan dos equipos, siguen todos juntos hasta el marco. → ¿ha cambiado algo?
 */
function regroup(s, k, ev) {
  const rest = alive(s).filter((j) => j !== k), left = present(s, k), size = (j) => present(s, j).length;
  if (!rest.length) return false;
  if (!left.length) {                                       // no queda nadie que conteste en ese equipo
    s.teams[k].out = true;
    if (rest.length === 1) finish(s, present(s, rest[0]), 'gone', rest[0], ev);
    return true;
  }
  const big = [...rest].sort((a, b) => size(b) - size(a) || s.teams[b].at - s.teams[a].at)[0];
  if (left.length === 1 && size(big) >= 3) {
    const seat = s.teams[big].queue.findLast((i) => here(s, i));
    s.teams[big].queue = without(s.teams[big].queue, seat);
    s.teams[k].queue.push(seat);
    s.teams[k].waits = 0;
    ev.push({ t: 'move', seat, team: k });
    if (able(s, k)) return true;
  }
  const to = rest.length === 1 ? rest[0] : [...rest].sort((a, b) => s.teams[a].at - s.teams[b].at || size(a) - size(b))[0];
  s.teams[to].queue.push(...s.teams[k].queue);
  s.teams[k].queue = [];
  s.teams[k].out = true;
  if (rest.length === 1) { s.solo = true; s.teams[to].at = Math.max(s.teams[to].at, s.teams[k].at); s.turn = to; ev.push({ t: 'merge', team: to }); } else ev.push({ t: 'join', team: k, to });
  return true;
}
/** A quien no contesta se le deja para el final, una vez. */
function later(s, seat) { if (!s.put.includes(seat)) { s.put.push(seat); s.todo.push(seat); } }
/** Sin equipos: dibuja la persona siguiente. A dúo se espera a quien sea: si falta, la base para la mesa. */
function nextPerson(s, rnd, ev) {
  while (s.todo.length) {
    const seat = s.todo.shift(), p = s.people[seat], rests = !p.draws && s.people.some((x) => x.draws && x.pencil && !x.gone);      // si nadie quiere dibujar, les toca igual
    if (!p.pencil) continue;                               // se lo ha quitado su profe: tampoco a dúo
    if (!isDuo(s)) {
      if (p.gone || rests) continue;      // quien prefiere adivinar no sale perdiendo: ese rato también adivina
      if (p.away) { later(s, seat); continue; }
    }
    sheet(s, { drawers: [seat] }, rnd, ev);
    return;
  }
  if (isDuo(s)) { finish(s, [], 'duo', null, ev); return; }
  const top = Math.max(...s.points);
  finish(s, top > 0 ? everyone(s).filter((i) => s.points[i] === top && !s.people[i].gone) : [], 'points', null, ev);
}
const next = (s, how, rnd, ev) => (byTeams(s) ? nextTeam(s, how, rnd, ev) : nextPerson(s, rnd, ev));
function finish(s, winners, reason, team, ev) {
  if (s.end) return;
  s.end = { winners: [...winners].sort((a, b) => a - b), reason, team };
  s.phase = 'end';
  ev.push({ t: 'end', ...s.end, winners: [...s.end.winners] });
}

// ═════════════════════════ Cuándo acaba un dibujo ═════════════════════════
/** Se apunta el dibujo. `said`: lo que se dijo por el camino, sin decir quién; es lo que hace gracia al final. */
function note(s, ok, skip = false) {
  // en voz alta el juego no oye a nadie: ha jugado quien estaba en un equipo de los que se la jugaban
  if (aloud(s)) for (const i of everyone(s)) if (here(s, i) && (isDuo(s) || playing(s).includes(teamOf(s, i)))) acted(s, i);
  const first = s.got[0] ?? null;
  s.log = [...s.log, { n: s.n, w: s.card.w, type: s.type, all: s.all, ok, team: s.all && ok ? s.turn : null, ...(skip && { skip }), drawers: [...s.drawers], said: [...new Set(s.said.map((x) => x.w))].slice(0, 6), tries: first?.tries ?? s.tries.reduce((a, b) => a + b, 0), secs: first?.secs ?? s.claims[0]?.secs ?? null, by: first?.seat ?? null }];
  if (s.log.length > LIMITS.log) s.log.splice(Math.max(0, s.log.findIndex((x) => x.skip)), 1);      // antes que uno acertado, sobra uno que se pasó
  const right = s.got.map((x) => x.seat), total = guessers(s).filter((i) => here(s, i)).length;
  for (const seat of s.drawers) {
    const x = s.stats[seat], mine = byTeams(s) ? ok && teamOf(s, seat) === s.turn : ok;      // en «¡Todos a la vez!», `turn` ya es del equipo que ha acertado
    if (s.inked.includes(seat) || mine) x.drawn += 1;
    if (!mine) continue;
    x.understood += 1;
    if (!x.types.includes(s.type)) x.types.push(s.type);
    if (!byTeams(s) && !isDuo(s) && total > 1 && right.length >= total) x.every += 1;
  }
}
/** Se acaba sin que nadie acierte (o, sin equipos, se cierra la cuenta): se enseña cuál era. */
function reveal(s, ev, { ok = false, stopped = false } = {}) {
  if (!stopped) note(s, ok);
  s.run = null;
  s.phase = 'show';
  ev.push({ t: 'show', n: s.n, word: s.card.w, ok, also: [...s.quiet] });
}
/** Un equipo acierta. En la meta, gana. */
function hit(s, k, seat, ev) {
  s.turn = k;
  s.run = s.run?.team === k ? { team: k, n: s.run.n + 1 } : { team: k, n: 1 };
  for (const i of present(s, k)) { s.stats[i].run = Math.max(s.stats[i].run, s.run.n); if (s.all) s.stats[i].together += 1; }
  note(s, true);
  ev.push({ t: 'right', seat, team: k, n: s.n, word: s.card.w, all: s.all, also: [...s.quiet] });
  if (s.tie) finish(s, present(s, k), 'lap', k, ev);
  else if (s.teams[k].at >= s.len) finish(s, s.solo ? [] : present(s, k), s.solo ? 'together' : 'goal', k, ev);
  else s.phase = 'roll';
}
/** Tira el dado, avanza y sigue el mismo equipo. `seat` null: nadie lo ha tocado y se ha tirado solo. */
function roll(s, seat, rnd, ev) {
  const team = s.teams[s.turn], from = team.at, n = 1 + int(rnd, DIE);
  team.at = Math.min(s.len, from + n);
  s.die = { team: s.turn, seat, n, from, to: team.at };
  if (s.mark) s.mark = { ...s.mark, rolled: from };
  const top = Math.max(...alive(s).map((k) => s.teams[k].at));
  for (const k of alive(s)) s.teams[k].lag = Math.max(s.teams[k].lag, top - s.teams[k].at);
  ev.push({ t: 'roll', ...s.die });
  nextTeam(s, 'stay', rnd, ev);
}
/** Sin equipos: ¿lo tiene ya todo el mundo? Entonces no hay que esperar. */
function closeIfDone(s, ev) {
  if (byTeams(s) || isDuo(s) || s.phase !== 'draw') return;
  const left = guessers(s).filter((i) => here(s, i) && !s.got.some((x) => x.seat === i));
  if (!left.length && s.got.length) settle(s, ev);
}
/** Todos contra todos: los puntos de quien dibuja, y se enseña cuál era. */
function settle(s, ev) {
  const right = s.got.length, total = Math.max(right, guessers(s).filter((i) => here(s, i)).length), { some, half, every } = POINTS.draw;
  if (right) s.points[s.drawers[0]] += right >= total ? every : right * 2 >= total ? half : some;
  reveal(s, ev, { ok: right > 0 });
}

// ═════════════════════════ El tiempo ═════════════════════════
/**
 * A quién se espera, para qué y cuánto. En su dibujo se espera a quien dibuja (si se le cae internet, la base le guarda el sitio un rato); en «¡Todos a la vez!», con el
 * dado y al enseñar la palabra no se espera a nadie. `alarm`: aunque no se espere a nadie, la hora de la última vuelta sigue contando.
 */
export function waiting(s) {
  const times = timesOf(s.config), seat = s.all || s.phase === 'roll' || s.phase === 'show' ? null : s.drawers[0];
  const ms = { look: s.all ? times.lookAll : times.look, draw: isDuo(s) ? times.duo : times.draw, roll: times.roll, show: s.all ? times.showAll : times.show }[s.phase];
  return { seat, kind: s.phase === 'look' && s.looks ? `look${s.looks + 1}` : s.phase, ms, alarm: true, lag: s.phase === 'draw' };
}
/**
 * Lo que corre a la vez que el reloj, por su clave `<cuál>:<dibujo>[:<asiento>…]`: la mitad y los tres cuartos del dibujo (pistas y puntos), y los ratos que se espera a quien
 * dibuja: a que haya una raya ('idle') y, si se le ha caído internet mientras miraba su palabra, a que vuelva ('absent').
 */
export function windows(s) {
  const times = timesOf(s.config), open = [], add = (key, seat, ms) => open.push({ key: `${key}:${s.n}${seat === null ? '' : `:${seat}`}`, seat, delayMs: 0, graceMs: 0, ms, hold: [], quiet: false });
  if (s.phase === 'look' && !s.all && !isDuo(s)) open.push({ key: `absent:${s.n}:${s.drawers[0]}:${s.looks}`, seat: s.drawers[0], delayMs: 0, graceMs: 0, ms: times.look + times.show, hold: [], quiet: false });
  if (s.phase !== 'draw') return open;
  for (const c of s.claims) if (!c.ripe) add('claim', c.seat, times.undo);
  if (s.undo) open.push({ key: `undo:${s.undo.n}:${s.undo.seat}`, seat: s.undo.seat, delayMs: 0, graceMs: 0, ms: times.undo, hold: [], quiet: true });
  const clues = s.people.some((p, i) => p.help && !s.drawers.includes(i));
  if (s.hint < 1 && (clues || s.config.mode === 'all')) add('half', null, times.half);
  if (s.hint < 2 && clues) add('late', null, times.late);
  if (!isDuo(s)) for (const seat of s.drawers) if (!s.inked.includes(seat)) add('idle', seat, times.idle);
  return open;
}
const still = (state) => ({ state, events: [] });
export function timeout(state, { window = null }, rnd) {
  if (state.end) return still(state);
  const s = draft(state), ev = [];
  if (window !== null) {
    const [key, n, seat] = window.split(':');
    if (key === 'undo') { s.undo = null; return { state: s, events: [] }; }
    if (Number(n) !== s.n || s.phase !== (key === 'absent' ? 'look' : 'draw')) return still(state);
    if (key === 'half') s.hint = Math.max(1, s.hint);
    else if (key === 'late') s.hint = 2;
    else if (key === 'claim') { const c = s.claims.find((x) => x.seat === Number(seat)); if (c) { c.ripe = true; settleClaims(s, ev); } }
    else idle(s, Number(seat), rnd, ev);
    return { state: s, events: ev };
  }
  if (s.phase === 'look') begin(s, ev);
  else if (s.phase === 'draw') {
    if (s.config.mode === 'all') settle(s, ev);
    else if (s.claims.length) { s.claims[0].ripe = true; settleClaims(s, ev); }      // la tenían antes de que se acabara el minuto
    else reveal(s, ev);
  }
  else if (s.phase === 'roll') roll(s, null, rnd, ev);
  else next(s, 'pass', rnd, ev);
  return { state: s, events: ev };
}
/** Vale la primera en tocar «¡La tienen!», pasado el rato de deshacer. Si la deshace, le vale a la siguiente. */
function settleClaims(s, ev) { if (s.claims[0]?.ripe) hit(s, teamOf(s, s.claims[0].seat), null, ev); }
function begin(s, ev) {
  s.phase = 'draw';
  if (!isDuo(s)) s.mark = { n: s.n, turn: s.turn, run: s.run, die: s.die, lap: s.lap && [...s.lap], points: [...s.points], stats: s.stats.map((x) => ({ ...x, types: [...x.types] })), rolled: null };
  ev.push({ t: 'draw', n: s.n });
}
/** Lleva un rato con el papel en blanco: el lápiz pasa a otra persona. La segunda vez en el mismo turno, el turno se pasa. */
function idle(s, seat, rnd, ev) {
  if (!s.drawers.includes(seat) || s.inked.includes(seat)) return;
  if (s.all) { hand(s, seat, ev); return; }
  s.idles += 1;
  if (byTeams(s) && s.idles > 1) { reveal(s, ev, { stopped: true }); return; }
  ev.push({ t: 'pencil', from: seat, to: null });
  if (!byTeams(s)) later(s, seat);
  next(s, 'again', rnd, ev);
}
/** En «¡Todos a la vez!», otra persona del equipo sigue el dibujo con la misma palabra y el mismo reloj. Si no hay nadie más, ese equipo se queda como está. */
function hand(s, seat, ev) {
  const k = teamOf(s, seat), list = k === null ? [] : without(s.teams[k].queue, seat).filter((i) => !s.knows.includes(i)), to = drawerOf(s, list);
  if (to === null || list.filter((i) => here(s, i)).length < 2) return false;      // hace falta alguien que siga adivinando
  putAside(s, seat);
  s.drawers = s.drawers.map((i) => (i === seat ? to : i));
  s.claims = s.claims.filter((c) => c.seat !== seat);
  s.teams[k].queue = [...without(s.teams[k].queue, to), to];
  s.ready = without(s.ready, seat);
  s.knows.push(seat);
  ev.push({ t: 'pencil', from: seat, to });
  return true;
}
/** La última vuelta: se acaba el dibujo que hay y cada equipo juega una vez más. Sin equipos, uno más; y si acaban de empezar, los que falten para tres: que nadie se quede sin su partida. */
export function ring(state) {
  if (state.end || state.ringing || isDuo(state)) return still(state);
  const done = state.log.length + (['look', 'draw'].includes(state.phase) ? 1 : 0);
  return { state: { ...state, ringing: true, ...(!byTeams(state) && { todo: state.todo.slice(0, Math.max(1, 3 - done)) }) }, events: [{ t: 'bell' }] };
}

// ═════════════════════════ Lo que hace la gente ═════════════════════════
/**
 * @param {object} move  { type, n, … } (LOOSE, en opciones.js). En 'guess', `verdict`, `why` y `word` los pone el servidor: `why` es el porqué, para elegir la frase, y `word`,
 *   la palabra del banco que ha dicho, o null si lo que ha escrito no se le puede enseñar a nadie. En 'ink', quien avisa es el servidor.
 */
export function act(state, seat, move, rnd) {
  const p = state.people[seat];
  if (state.end || !p || p.gone) return { error: 'not_now' };
  if (move.n !== undefined && move.n !== state.n && !(move.type === 'undo' && move.n === state.undo?.n)) return { error: 'late' };
  const drawing = state.drawers.includes(seat);
  switch (move.type) {
    case 'ready': {
      if (!drawing || state.phase !== 'look') return { error: 'late' };
      if (state.ready.includes(seat)) return { quiet: {} };
      const s = draft(state), ev = [];
      s.ready.push(seat);
      if (s.drawers.every((i) => s.ready.includes(i) || !here(s, i))) begin(s, ev);
      return { state: s, events: ev };
    }
    case 'change': {
      if (!drawing || state.phase !== 'look') return { error: 'late' };
      if (state.changed) return { error: 'not_now' };
      const s = draft(state);
      deal(s, squareType(s), rnd);
      Object.assign(s, { changed: true, looks: s.looks + 1, ready: [] });
      return { state: s, events: [{ t: 'change', seat, type: s.type }] };
    }
    case 'guess': return aloud(state) ? { error: 'not_now' } : guess(state, seat, move, rnd);
    case 'claim': {                                        // en voz alta: su equipo la ha dicho. El minuto sigue, y tiene un momento para arrepentirse
      if (!aloud(state) || !drawing) return { error: 'not_now' };
      if (state.phase !== 'draw') return { error: 'late' };
      if (!state.inked.includes(seat)) return { error: 'not_now' };      // sin una raya no han podido adivinar nada
      if (state.claims.some((c) => c.seat === seat)) return { quiet: {} };
      const s = draft(state), ev = [];
      if (isDuo(s)) {
        const { n } = s;
        s.hits[s.todo.length ? 0 : 1] += 1;
        ev.push({ t: 'right', seat: null, n, word: s.card.w });
        another(s, true, rnd, ev);
        s.undo = { n, seat };
        return { state: s, events: ev };
      }
      s.claims.push({ seat, ripe: false, secs: secsOf(move.spent) });
      return { state: s, events: [{ t: 'claim', seat, team: teamOf(s, seat) }] };
    }
    case 'undo': {
      if (isDuo(state)) {
        if (state.undo?.seat !== seat) return { error: 'late' };
        const s = draft(state), { n } = s.undo, x = s.stats[seat];
        s.hits[s.todo.length ? 0 : 1] -= 1;
        x.understood -= 1;
        s.log = s.log.map((one) => (one.n === n ? { ...one, ok: false } : one));
        s.undo = null;
        return { state: s, events: [{ t: 'undo', seat, team: null }] };
      }
      if (state.phase !== 'draw' || !state.claims.some((c) => c.seat === seat && !c.ripe)) return { error: 'late' };
      const s = draft(state), ev = [{ t: 'undo', seat, team: teamOf(s, seat) }];
      s.claims = s.claims.filter((c) => c.seat !== seat);
      settleClaims(s, ev);
      return { state: s, events: ev };
    }
    case 'roll': {
      if (state.phase !== 'roll') return { error: 'late' };
      if (teamOf(state, seat) !== state.turn) return { error: 'not_now' };
      const s = draft(state), ev = [];
      roll(s, seat, rnd, ev);
      return { state: s, events: ev };
    }
    case 'pass': {
      if (!isDuo(state) || state.phase !== 'draw') return { error: 'late' };
      const s = draft(state), ev = [{ t: 'skip', seat, word: s.card.w }];
      another(s, false, rnd, ev, true);
      return { state: s, events: ev };
    }
    case 'ink': {
      if (!drawing || state.phase !== 'draw') return { error: 'late' };
      if (state.inked.includes(seat)) return { quiet: {} };
      const s = draft(state);
      s.inked.push(seat);
      acted(s, seat);
      return { quiet: {}, state: s };
    }
    case 'letters': {                                      // «¡Sin letras!»: se le recuerda a quien dibuja, una vez por dibujo. No quita nada, y no se dice quién ha sido
      if (state.phase !== 'draw' || drawing) return { error: 'late' };
      const to = byTeams(state) && state.all ? state.drawers.find((i) => teamOf(state, i) === teamOf(state, seat)) : state.drawers[0];      // en «¡Todos a la vez!» solo se ve el dibujo de los tuyos
      if (to === undefined || state.letters.includes(to)) return { quiet: {} };
      const s = draft(state);
      s.letters.push(to);
      return { state: s, events: [{ t: 'letters', to }] };
    }
    case 'how': {                                          // dejar las fichas se puede siempre; pedirlas, solo quien juega con ayudas
      if (move.how !== 'write' && move.how !== 'tiles') return { error: 'validation' };
      if (move.how === 'tiles' && !p.help) return { error: 'not_now' };
      const s = draft(state);
      s.people[seat].how = move.how;
      if (move.how === 'tiles' && !s.tray && s.card) s.tray = trayOf(s.card.w, rnd);
      return { quiet: { how: move.how }, state: s };
    }
    case 'draws': {
      if (typeof move.on !== 'boolean') return { error: 'validation' };
      const s = draft(state);
      s.people[seat].draws = move.on;
      return { quiet: { on: move.on }, state: s };
    }
    default: return { error: 'validation' };
  }
}
const squareType = (s) => (byTeams(s) ? squareAt(s.teams[s.turn].at, { len: s.len, types: s.types, together: s.config.together }).type : null);
/** A dúo, la siguiente sin parar el reloj: lámina nueva y otra palabra. */
const blank = (s) => ({ ready: [], inked: [], tried: [], letters: [], got: [], said: [], claims: [], undo: null, tries: s.people.map(() => 0), hint: 0 });
function another(s, ok, rnd, ev, skip = false) {
  if (!skip || s.inked.length) note(s, ok, skip);      // lo que se pasa sin una raya no ha salido
  Object.assign(s, blank(s), { n: s.n + 1 });
  deal(s, null, rnd);
  ev.push({ t: 'draw', n: s.n });
}
const secsOf = (ms) => (Number.isFinite(ms) ? Math.max(1, Math.round(ms / 1000)) : null);
function guess(state, seat, { verdict = 'no', word = null, why = null, spent = null }, rnd) {
  if (state.phase !== 'draw') return { error: 'late' };
  if (state.drawers.includes(seat) || state.knows.includes(seat) || state.quiet.includes(seat) || state.got.some((x) => x.seat === seat)) return { error: 'not_now' };      // quien dibuja, o ya la tiene, no escribe
  const s = draft(state), ev = [], mine = guessers(s).includes(seat), first = !s.tried.includes(seat);
  acted(s, seat);
  if (mine) { s.tries[seat] += 1; s.stats[seat].tries += 1; }
  if (verdict !== 'right') return miss(s, seat, { verdict, word, why, mine, first });
  if (!mine) {                                            // el dibujo es de otro equipo: vale para ti, y nadie se entera hasta el final
    s.quiet.push(seat);
    s.stats[seat].secret += 1;
    return { quiet: { verdict, secret: true }, state: s, notes: [{ t: 'secret', seat }] };
  }
  s.stats[seat].guessed += 1;
  s.got.push({ seat, early: s.hint < 1, secs: secsOf(spent), tries: s.tries.reduce((a, b) => a + b, 0) });
  if (byTeams(s)) { hit(s, teamOf(s, seat), seat, ev); return { state: s, events: ev }; }
  if (isDuo(s)) {
    s.hits[s.todo.length ? 0 : 1] += 1;
    ev.push({ t: 'right', seat, n: s.n, word: s.card.w });
    another(s, true, rnd, ev);
    return { state: s, events: ev };
  }
  const points = s.hint < 1 ? POINTS.guess.early : POINTS.guess.late;
  s.points[seat] += points;
  ev.push({ t: 'got', seat, points });
  closeIfDone(s, ev);
  return { state: s, events: ev };
}
/**
 * No es esa. A los demás solo les llega si es una palabra del banco y todavía no se había dicho; si no, la primera vez se ve que esa persona lo está intentando, y nada más.
 * En «¡Todos a la vez!» solo la ve su equipo. Todos contra todos, una que se acerca no se enseña: por equipos, sí, que para eso están.
 */
function miss(s, seat, { verdict, word, why, mine, first }) {
  const own = why === null ? { verdict } : { verdict, why }, tells = verdict === 'lang' || word === s.card.w || (verdict !== 'no' && s.config.mode === 'all');      // 'lang' es esa, pero en el otro idioma: enseñarla sería chivarla
  const shown = mine && !tells && typeof word === 'string' && s.people.length <= LIMITS.loud && !s.said.some((x) => x.w === word) && s.said.filter((x) => x.seat === seat).length < LIMITS.saidEach;
  if (!shown && !(first && mine)) return { quiet: own, state: s };
  const team = s.all ? teamOf(s, seat) : null, to = team === null ? null : [...s.teams[team].queue];
  if (shown) s.said = [...s.said, { seat, w: word, team }];
  return { state: s, events: [shown ? { t: 'guess', seat, word, ...own, to } : { t: 'try', seat, ...own }] };
}

// ═════════════════════════ El profe ═════════════════════════
/** El dibujo que anularía «Este no vale»: el que acaban de acertar, mientras se tira el dado o alguien mira la palabra siguiente; si no, el que hay. null: ninguno. */
export function haltable(s) {
  if (s.end) return null;
  const { n } = s.mark ?? {}, right = s.log.some((x) => x.n === n && x.ok);
  if (s.phase === 'roll' || s.phase === 'show') return right && n === s.n ? n : null;
  return s.phase === 'look' && right && n === s.n - 1 ? n : s.n;
}
/**
 * «Este no vale»: el dibujo se tapa, no cuenta para nadie, y sigue el mismo equipo con otra persona y otra palabra. No se dice de quién era. Si ya lo habían acertado, se
 * deshace lo ganado: la ficha, los puntos y la racha vuelven a como estaban al empezarlo.
 * `n`: el que está viendo el profe. Si ya no se puede anular ese, no pasa nada: que no pague el de después.
 */
export function halt(state, rnd, n = null) {
  const which = haltable(state);
  if (which === null || (n !== null && n !== which)) return still(state);
  const s = draft(state), ev = [{ t: 'halt', n: which }];
  if (s.mark?.n === which) {
    const { turn, run, die, lap, points, stats, rolled } = s.mark, past = s.log.find((x) => x.n === which);
    if (rolled !== null && !s.teams[s.die.team].out) s.teams[s.die.team].at = rolled;
    if (s.n > which) {                                      // alguien miraba ya la palabra siguiente: no pierde su vez
      for (const seat of past.drawers) putAside(s, seat, which, past.w);
      for (const seat of s.drawers) { const k = teamOf(s, seat); if (k !== null) s.teams[k].queue = [seat, ...without(s.teams[k].queue, seat)]; else if (!byTeams(s)) s.todo.unshift(seat); }
    }
    Object.assign(s, { turn: byTeams(s) && s.teams[turn].out ? s.turn : turn, run, die, lap, points, stats: stats.map((x, i) => ({ ...x, acts: s.stats[i].acts })), log: s.log.filter((x) => x.n !== which), mark: null });
  }
  if (isDuo(s) && s.phase === 'draw') {      // a dúo, otra palabra y el mismo reloj: el lápiz no cambia de mano
    drop(s);
    Object.assign(s, blank(s), { n: s.n + 1 });
    deal(s, null, rnd);
    ev.push({ t: 'draw', n: s.n });
    return { state: s, events: ev };
  }
  // sin equipos, a quien miraba su palabra no se le quita la vez: otra palabra y otra vez el rato de mirarla
  if (!byTeams(s) && state.phase === 'look' && which === state.n) { sheet(s, { drawers: [...s.drawers] }, rnd, ev); return { state: s, events: ev }; }
  next(s, 'again', rnd, ev);
  return { state: s, events: ev };
}
/** Quita o devuelve el lápiz. Quien no lo tiene sigue adivinando. Si lo tenía en la mano, pasa a otra persona. No sale en los sucesos: lo ve solo quien se ha quedado sin él. */
export function takePencil(state, seat, on, rnd) {
  const p = state.people[seat];
  if (state.end || !p || p.gone || p.pencil === on) return still(state);
  const s = draft(state), ev = [];
  s.people[seat].pencil = on;
  if (!on) dropPencil(s, seat, rnd, ev);
  return { state: s, events: ev };
}
/** Quien dibujaba ya no puede: sigue otra persona. No es un fallo, así que no se pierde el turno. */
function dropPencil(s, seat, rnd, ev) {
  if (!s.drawers.includes(seat) || (s.phase !== 'look' && s.phase !== 'draw')) return;
  if (s.all) {
    if (hand(s, seat, ev)) return;
    if (s.drawers.length > 1) { putAside(s, seat); s.drawers = without(s.drawers, seat); s.claims = s.claims.filter((c) => c.seat !== seat); s.knows.push(seat); return; }      // los demás equipos siguen
  }
  next(s, 'again', rnd, ev);
}

// ═════════════════════════ Irse, descansar y volver ═════════════════════════
/** ¿Hay que cambiar algo ahora mismo porque esa persona ya no está? Lo demás se arregla al empezar el turno siguiente. */
function settleAbsence(s, seat, rnd, ev) {
  if (s.end) return;
  const stay = everyone(s).filter((i) => !s.people[i].gone);
  if (stay.length < 2) { finish(s, stay, 'alone', byTeams(s) && stay.length ? teamOf(s, stay[0]) : null, ev); return; }
  if (byTeams(s) && !s.solo) {
    const teams = alive(s).filter((k) => s.teams[k].queue.length);
    if (teams.length === 1) { finish(s, present(s, teams[0]), 'gone', teams[0], ev); return; }
  }
  if (isDuo(s)) return;
  if (s.drawers.includes(seat)) { dropPencil(s, seat, rnd, ev); return; }
  // de un equipo de dos se va quien adivinaba: ese dibujo ya no se puede acertar
  if (byTeams(s) && !s.all && (s.phase === 'look' || s.phase === 'draw') && !guessers(s).some((i) => here(s, i))) { next(s, 'again', rnd, ev); return; }
  closeIfDone(s, ev);
}
export function leave(state, seat, rnd) {
  if (state.end || state.people[seat].gone) return still(state);
  const s = draft(state), ev = [{ t: 'left', seat }];
  Object.assign(s.people[seat], { gone: true, away: false });
  const k = teamOf(s, seat);
  if (s.all && s.drawers.includes(seat) && (s.phase === 'look' || s.phase === 'draw')) hand(s, seat, ev);      // antes de sacarle del equipo: el lápiz, si se puede, a alguien de los suyos
  if (k !== null) { s.teams[k].queue = without(s.teams[k].queue, seat); if (!s.teams[k].queue.length) s.teams[k].out = true; }
  settleAbsence(s, seat, rnd, ev);
  return { state: s, events: ev };
}
export function rest(state, seat, rnd) {
  if (state.end || state.people[seat].gone || state.people[seat].away) return still(state);
  const s = draft(state), ev = [{ t: 'rest', seat }];
  s.people[seat].away = true;
  settleAbsence(s, seat, rnd, ev);
  return { state: s, events: ev };
}
export function unrest(state, seat) {
  if (state.end || !state.people[seat].away) return still(state);
  const s = draft(state), k = teamOf(s, seat);
  s.people[seat].away = false;
  if (k !== null) s.teams[k].waits = 0;
  return { state: s, events: [{ t: 'back', seat }] };
}

// ═════════════════════════ Lo que ve cada cual ═════════════════════════
export const over = (s) => s.end && { winners: [...s.end.winners], reason: s.end.reason };
const revealed = (s) => s.phase === 'roll' || s.phase === 'show' || s.phase === 'end';
/**
 * Campo a campo: nunca se copia el estado quitándole cosas. La palabra solo la ve quien dibuja hasta que se enseña; con `teacher`, también el profe.
 * @param {number|null} seat  null: quien mira
 */
export function viewOf(s, seat, { teacher = false } = {}) {
  const me = seat === null ? null : s.people[seat], drawing = me !== null && s.drawers.includes(seat), open = revealed(s), team = me && byTeams(s) ? teamOf(s, seat) : null;
  const got = me !== null && s.got.some((x) => x.seat === seat), secret = me !== null && s.quiet.includes(seat), knows = me !== null && s.knows.includes(seat), can = me !== null && s.phase === 'draw' && !drawing && !got && !secret && !me.gone && !knows;
  const last = s.log.at(-1), hot = Boolean(last?.ok) && last.n >= s.n - 1;      // la racha se cuenta si viene del dibujo de antes: si lo han anulado, o el lápiz ha pasado de mano, no «la han acertado»
  const clue = can && !aloud(s) ? clueFor(s, me) : null;      // en voz alta no hay ayudas, tampoco para quien tiene puestas las fichas
  return {
    mode: s.config.mode, n: s.n, phase: s.phase, all: s.all, turn: s.teams[s.turn]?.out ? null : s.turn,      // en «¡Todos a la vez!» puede haberse ido entero el equipo que cayó en la casilla
    drawers: [...s.drawers], type: s.type, types: [...s.types], len: s.len,
    teams: s.teams.map((t) => ({ seats: [...t.queue].sort((a, b) => a - b), at: t.at, out: t.out })),
    resting: s.people.map((p) => p.away), gone: s.people.map((p) => p.gone),
    word: s.card && (open || drawing || teacher || got || secret || knows) ? { ...s.card } : null,
    said: s.said.filter((x) => open || teacher || x.team === null || x.team === team).slice(-LIMITS.said).map(({ seat: who, w }) => ({ seat: who, w })),
    also: open ? [...s.quiet] : [], letters: teacher ? [...s.letters] : null, halt: teacher ? haltable(s) : null, aside: teacher ? s.aside.map((x) => ({ ...x })) : null, got: s.got.map((x) => x.seat), ready: [...s.ready], hint: s.hint, clue,
    claims: s.claims.map((c) => c.seat), die: s.die && { ...s.die }, run: s.run && hot ? { ...s.run } : null, bell: s.ringing, tie: s.tie && [...s.tie], solo: s.solo, left: s.todo.length, hits: isDuo(s) ? [...s.hits] : null,
    you: me && {
      team, drawing, how: me.how, draws: me.draws, pencil: me.pencil, points: s.config.mode === 'all' ? s.points[seat] : null, got, secret, knows,
      can: { ready: drawing && s.phase === 'look' && !s.ready.includes(seat), claim: aloud(s) && drawing && s.phase === 'draw' && s.inked.includes(seat) && !s.claims.some((c) => c.seat === seat), undo: s.undo?.seat === seat ? s.undo.n : s.claims.some((c) => c.seat === seat && !c.ripe) ? s.n : null, change: drawing && s.phase === 'look' && !s.changed, guess: can && !aloud(s) ? (guessers(s).includes(seat) ? 'play' : 'secret') : null, roll: s.phase === 'roll' && team === s.turn, pass: isDuo(s) && s.phase === 'draw' },
    },
    end: s.end && { ...s.end, winners: [...s.end.winners] },
    // al final, los dibujos: sin decir de quién era cada uno (solo «el tuyo»), y con lo que se dijo por el camino
    log: s.end ? s.log.map((x) => ({ n: x.n, w: x.w, type: x.type, all: x.all, ok: x.ok, team: x.team, said: [...x.said], drawers: [...x.drawers], tries: x.tries, secs: x.secs, mine: seat !== null && x.drawers.includes(seat) })) : null,
  };
}
/** Las ayudas de quien adivina: con fichas, los huecos y las letras desde el principio; con pistas, los huecos a mitad. A los tres cuartos, la primera letra. */
function clueFor(s, me) {
  const tiles = me.how === 'tiles', word = s.card.w;
  if (!tiles && !(me.help && s.hint >= 1)) return null;
  return { boxes: boxesOf(word), tray: tiles && s.tray ? [...s.tray] : null, first: me.help && s.hint >= 2 ? lettersOf(word)[0] : null };
}
/** Un suceso, recortado para quien lo recibe (null: no le llega). En «¡Todos a la vez!» lo que se dice solo lo ve su equipo; si ha sido «¡Casi!», solo quien lo ha escrito. */
export function showEvent(event, seat) {
  if (event.t === 'guess' || event.t === 'try') {
    const { to, ...mine } = event, { verdict, why, ...rest } = mine;
    if (event.seat === seat) return mine;
    return to && !to.includes(seat) ? { t: 'try', seat: event.seat } : rest;
  }
  if (event.t === 'letters') return event.to === seat ? event : null;
  if (event.t === 'got') { const { points, ...rest } = event; return event.seat === seat ? { ...rest, points } : rest; }
  return event;
}

// ═════════════════════════ Al final ═════════════════════════
/** El dibujo con el que se dijeron más cosas distintas: es con el que más se ríe la gente. No dice de quién era. */
function mixOf(s) { return s.log.filter((x) => x.said.length >= 2).sort((a, b) => b.said.length - a.said.length)[0] ?? null; }
/**
 * «Lo mejor de la partida», igual para toda la mesa: cuatro como mucho, cada una de una persona distinta, siempre bueno y siempre verdad (BEST, en opciones.js).
 * Si ninguna es de quien mira, su pantalla cambia la última por la primera de sus `moments`.
 */
export function bestOf(s) {
  const out = [], taken = new Set(), add = (id, seat, more = {}) => { if (out.length < 4 && (seat === null || !taken.has(seat))) { taken.add(seat); out.push({ id, seat, ...more }); } };
  const most = (value, least) => { const [top] = everyone(s).filter((i) => !taken.has(i) && value(s.stats[i]) >= least).sort((a, b) => value(s.stats[b]) - value(s.stats[a]) || a - b); return top ?? null; };
  const put = (id, value, least) => { const seat = most(value, least); if (seat !== null) add(id, seat, { n: value(s.stats[seat]) }); };
  const quick = s.log.filter((x) => x.by !== null && x.secs !== null && x.secs <= LIMITS.quick).sort((a, b) => a.secs - b.secs)[0], mix = mixOf(s);
  if (quick) add('fast', quick.by, { n: quick.secs, word: quick.w });
  put('clear', (x) => (x.understood === x.drawn ? x.drawn : 0), 2);
  if (mix) add('mix', null, { word: mix.w, said: [...mix.said].slice(0, 3) });
  put('tries', (x) => x.tries, LIMITS.stubborn);
  put('secret', (x) => x.secret, 2);
  put('together', (x) => x.together, 1);
  put('guessed', (x) => x.guessed, 2);
  put('drawn', (x) => x.drawn, 1);
  return out;
}
/**
 * Para los premios, los logros y «lo mejor de la partida». `acts`: dibujos en los que ha hecho algo (intentarlo diez veces cuenta una) · `side`: las que ha pillado en secreto ·
 * `counts.comeback`: ha ganado un equipo que llegó a ir a una tirada entera o más de la cabeza · `class`, `english`: palabras entendidas, dibujando o adivinando, de esas versiones.
 */
export function summary(s, seat) {
  const mix = mixOf(s), moments = [], x = seat === null ? null : s.stats[seat], won = seat !== null && Boolean(s.end?.winners.includes(seat));
  const table = { at: s.teams.map((t) => t.at), len: s.len, best: bestOf(s) };
  if (x) {
    const last = Boolean(s.end) && ['goal', 'together'].includes(s.end.reason) && s.got.some((g) => g.seat === seat) ? 1 : 0;
    const n = { last, run: x.run >= 3 ? x.run : 0, every: x.every, together: x.together, understood: x.understood, guessed: x.guessed, secret: x.secret, drawn: x.drawn };
    for (const [id, value] of Object.entries(n)) if (value > 0 && moments.length < 3) moments.push({ id, n: value, seat });
  }
  if (mix) moments.push({ id: 'mix', n: mix.said.length, text: mix.w, said: [...mix.said] });
  if (!x) return { acts: 0, table, moments };
  // en voz alta lo dice una persona, no el juego: los aciertos no suman ni en los premios ni en los logros. Jugar y ganar, sí
  const k = teamOf(s, seat), told = aloud(s) ? 0 : 1, words = (x.guessed + x.understood) * told;
  return {
    acts: x.acts, table, moments, side: x.secret, points: s.config.mode === 'all' ? s.points[seat] : null,
    counts: { drawn: x.drawn, understood: x.understood * told, every: x.every, guessed: x.guessed, secret: x.secret, together: x.together * told, run: x.run * told, types: told ? [...x.types] : [], comeback: won && k !== null && s.teams[k].lag >= DIE ? 1 : 0,
      class: s.config.words === 'class' ? words : 0, english: s.config.english !== 'off' ? words : 0, duo: isDuo(s) && told ? s.hits[0] + s.hits[1] : 0 },
  };
}
/**
 * Para el profe de esa clase: qué palabras han salido y si se han entendido, y cuánto ha jugado cada cual. No dice de quién era ningún dibujo, ni quién no acierta.
 * `acts`: dibujos en los que ha hecho algo; es participación, no nota.
 */
export const report = (s) => ({ words: s.log.filter((x) => !x.skip).map(({ w, type, ok }) => ({ w, type, ok })), acts: s.stats.map((x) => x.acts) });
/** Quién empieza la revancha: el equipo (o la persona) que va detrás de quien empezó esta. */
export function nextStarter(s) {
  const n = s.people.length, k = byTeams(s) ? teamOf(s, s.first) : null;
  if (k === null) return (s.first + 1) % n;
  return s.teams[after(s, k)].queue[0] ?? (s.first + 1) % n;
}
