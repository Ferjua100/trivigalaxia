// Torneo de ajedrez · DE DÓNDE SALEN LOS EJEMPLOS de public/dev/torneo-ajedrez-ejemplos.js (docs/TORNEO-AJEDREZ.md §8.2 y §8.3).
//
// No se escriben a mano: aquí se juegan tres torneos con LAS REGLAS DE VERDAD (shared/clasicos/ajedrez/torneo.js) y de cada momento se saca lo que
// recibiría cada cual. Así los puntos, las parejas, el cuadro y las medallas de los ejemplos cuadran siempre con las reglas.
//   · «muestras»: el de las pantallas aprobadas (public/dev/torneo-ajedrez.datos.js): 3.º B, 19 personas, por jornadas, y nadie falta. Sus parejas y sus
//     resultados son los de las muestras, y se comprueba que con las reglas sale ese cuadro (era pruebas/cuadro-reglas.mjs).
//   · «faltas»: otra clase, 9 personas: una partida guardada a medias, alguien nuevo el segundo día, quien se gana la semifinal y falta, una semifinal
//     guardada y quien vuelve.
//   · «amigos»: 7 personas, con código, todo seguido: sin semifinales, solo la Gran Final.
//
//   build()  → { EXAMPLES, BOARDS, INFO, PEOPLE }       node tests/torneo-ajedrez-ejemplos-kit.js --escribir   rehace el archivo
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { movesOf, replay } from '../shared/clasicos/ajedrez/partida.js';
import { inCheck } from '../shared/clasicos/ajedrez/reglas.js';
import { LIMITS, PLACES, PRIZES, S2C, TIMINGS } from '../shared/clasicos/ajedrez/torneo-online.js';
import * as R from '../shared/clasicos/ajedrez/torneo.js';

/** Azar con semilla: los mismos ejemplos cada vez. */
function azar(seed) {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = (list) => list[Math.floor(r() * list.length)];
  return r;
}
const MIN = 60_000, HOUR = 60 * MIN, AT = 1_800_000_000_000;      // horas de mentira, como en los demás ejemplos

// ═════════════════════════ La gente y las partidas de las muestras ═════════════════════════
export const GENTE = [['Brisa', 'nube', 'cielo', 'cadete', 'lumi'], ['Lirio', 'unicornio', 'arcoiris', 'saltalunas', 'suspiro'], ['Copito', 'pingu', 'fugaz', 'curioso', 'lumi'], ['Rulo', 'pompa', 'bosque', 'cadete', 'olmo'],
  ['Marea', 'gota', 'hielo', 'trotaplanetas', 'tinta'], ['Zumbo', 'tuerca', 'engranajes', 'capitan', 'tuerca'], ['Canela', 'capi', 'huellas', 'cadete', 'lumi'], ['Saeta', 'rayo', 'fuego', 'piloto', 'brasa'],
  ['Tornillo', 'bolt', 'pixel', 'comandante', 'tuerca'], ['Fósil', 'dino', 'basico', 'cadete', 'olmo'], ['Trébol', 'lolo', 'esmeralda', 'trotaplanetas', 'olmo'], ['Yuca', 'michi', 'primavera', 'cadete', 'suspiro'],
  ['Truco', 'mago', 'vialactea', 'estrellafugaz', 'tinta'], ['Mochuelo', 'buho', 'cielo', 'curioso', 'lumi'], ['Chispi', 'chispa', 'racha', 'saltalunas', 'brasa'], ['Tango', 'panda', 'bosque', 'piloto', 'brasa'],
  ['Koala_Veloz', 'koko', 'planetario', 'cadete', 'tuerca'], ['Nebu', 'zip', 'estrellas', 'trotaplanetas', 'suspiro'], ['Quasar', 'astro', 'cosmico', 'capitan', 'cometa']];
/** Cada ronda de las muestras: quién descansa y las mesas [blancas, negras, puntos de las blancas], por su número en GENTE. La cuarta lleva las semifinales, en los tableros 2 y 5. */
export const RONDAS = [
  { descansa: 8, mesas: [[12, 15, 1], [17, 4, 0], [13, 0, 0], [18, 16, 0.5], [2, 3, 1], [5, 9, 0.5], [10, 1, 1], [7, 11, 1], [6, 14, 1]] },
  { descansa: 11, mesas: [[0, 2, 1], [10, 7, 1], [4, 6, 1], [15, 8, 0], [18, 5, 1], [9, 16, 1], [17, 12, 1], [14, 3, 1], [1, 13, 0]] },
  { descansa: 1, mesas: [[11, 14, 1], [8, 4, 0.5], [5, 13, 1], [0, 10, 0.5], [16, 2, 1], [6, 17, 1], [3, 12, 0], [9, 18, 0], [15, 7, 0]] },
  { descansa: 3, mesas: [[2, 14, 1], [4, 0, 1], [17, 15, 0.5], [7, 6, 0], [18, 10, 1], [8, 1, 1], [11, 9, 1], [16, 5, 0], [12, 13, 1]] },
];
const JUEGOS = {
  23: 'g1f3b8c6b1c3g8f6d2d3e7e6c1f4f8e7e2e3e8g8f1e2a7a6e1g1e7b4c3a4d8e8a1c1e8e7f4c7e7e8g1h1c6a7b2b3a7c6a4b6a8a7c1a1b4d6c7d6a6a5d6f8g8f8h2h3h7h6c2c4c6b4b6c8e8c8f3d4b7b6h1g1e6e5d4f5c8b7a2a3b4c6d1d2a7a8f1b1b6b5c4b5b7b5f2f4a8b8f4e5c6e5f5d4b5d5d4f5d7d6d2c1d5a8f5d6f6d5g2g3f7f6g1h1d5e3e2f3a8f3h1h2f3g2',
  31: 'g1f3g8h6b1c3h6g4f3d4a7a6a2a4d7d6f2f3g4h6d2d3h6g8c1f4b8d7h1g1a8a7c3e4c7c5d4f5d8a5b2b4a5b4e4c3b4c3e1f2b7b5a1b1b5a4h2h3a7c7e2e4g7g5f4g5a4a3g5h4c5c4d3c4c3a5f5d4f7f5e4f5e8d8d4e6d8e8e6c7a5c7f1d3c7c5f2f1c5d4g1h1d4h4b1c1g8f6g2g4h7h5g4h5f6h5c1b1d7e5d3e2h5g3f1f2g3h1f2g1h4h3d1e1e8d7c4c5d6c5f3f4h8g8e2g4e5f3',
  26: 'g2g3b8c6a2a3g8f6f1h3f6d5h3g4g7g6d2d3f8g7b1d2e8g8e2e3b7b5a1a2g6g5d1e2g7f6g4f3d5e3f2e3d7d5f3h5c8e6a2a1a7a5c2c3f6e5d2f1f7f6e1d1a8a7e3e4d5e4e2e1d8d3c1d2e6b3d1c1d3c2',
  47: 'g1f3c7c6h1g1d8b6b1c3f7f6c3e4d7d5e4c3c8e6g2g4b6a6b2b4c6c5b4c5b8c6c1a3a6a3g1g2a8d8c3d5d8d5c2c3d5c5a1b1b7b6e2e3a7a5b1b6c5d5b6c6e6f7e3e4d5d7f1e2a3a2c6c8d7d8e2b5',
  34: 'c2c3g8f6a2a4b8c6g1h3f6d5c3c4d5b4b1c3a7a5h3f4b7b6g2g4c8b7c3b5e7e5f4h3f8c5f1g2d7d5e1g1g7g5c4d5c6e7h3g5e8g8g1h1b7a6b5a3c5d4f1g1a8c8g2e4d8d6e4h7g8g7h7e4c8d8e4g2c7c5d5c6f7f6g5e4d6c6g2h3c6e4h3g2e4g4a1b1d4f2g2c6f2g1d1b3b4c6h2h4a6e2d2d4g1d4c1d2g4h4h1g2h4g4g2h2g4h5h2g2h5g4g2h1f8h8d2h6h8h6b3h3g4h3',
  33: 'b1c3g7g6g1f3f8g7c3e4c7c6c2c4a7a5d2d3a8a6h2h3e7e6e4d6e8e7d6c8d8c8c1g5e7e8g5f4f7f6d1a4d7d6f4d6a6a8e1d1b8d7f3d4a8a6d4e6g7h6e2e4b7b6f1e2a6a8d6g3g6g5g3d6g5g4h3g4h6c1d1c1c8a6h1h2a8a7e6g7e8d8g7e6d8c8a4c6a7c7c6c7',
  27: 'b1c3g7g5g1f3c7c6f3g5g8h6e2e4e7e5g5f3a7a6f3e5f7f5d1h5e8e7h5h4e7e8h4h5e8e7h5g5e7d6g5d8d6e5d8c8f5e4c8b7f8a3b7a8e5f5b2a3e4e3d2e3h8g8f1d3f5g5f2f4g5f6c3e4f6f5c2c4g8g2a8b8h6f7e4d6f5g4d6f7h7h5f7e5g4h3d3f5g2g4f5g4h5g4e1g1d7d5b8h8',
  32: 'd2d4g8f6c1f4b8c6e2e4f6e4d4d5c6b4b1a3f7f5f1c4g7g6a3b5f8g7h2h3g7b2a1b1b4c2d1c2e4f2c2f2b2f6f4g3e8g8b1b4c7c6d5c6e7e6e1e2b7c6b5a3d8a5c4e6d7e6b4b3c8a6e2d1a5d5d1c1f6g5c1c2d5e4c2d1e4d5d1c2d5e4c2d1e4d5d1e1d5a5e1d1a5d5',
  42: 'g1h3b8c6b1c3g7g5f2f3g8f6h3g5h7h6g5f7e8f7d2d3h6h5c1f4f8g7f4e3a7a5b2b3e7e5c3a4f7e7e3g5c6d4d1b1d4f3e2f3e7d6g5h4c7c5h4f2d6e7f2c5e7e8g2g3f6d5f1h3d8g5h1f1h5h4c5g1h4g3h3g2g3h2g1h2h8h2a2a3h2g2b1d1d5f4a4b2g5f5a3a4d7d5a1c1a8a6c1b1c8e6d3d4e5d4f1h1f5e5e1f1b7b6b1c1g7f6c1a1e5f5b3b4a5b4d1c1a6a5f1e1f5e5c1e3e5e3e1f1e3e2',
  10: 'd2d4b8c6e2e4g8f6c2c3f6e4b1a3d7d5d1f3e4d6c3c4c6d4f3d5c8d7d5d4d6c4f1c4e7e5d4e5f8e7c1e3e8g8a3c2e7h4e5c5f8e8c5b4a8b8c4f7g8f7b4b3f7f8b3b4c7c5b4c5f8f7c5d5f7g6d5d3g6h5d3h7h5g4h2h3',
  43: 'h2h4e7e5h4h5b8c6b1c3g8f6g1f3g7g6h5g6f8c5g6f7e8f7f3g5f7g8f2f3a7a6d2d3c6b8c1d2b7b5b2b3c8b7a1c1c5e7f3f4g8f8f4e5f6e8g5h3h7h6h1h2f8f7g2g3e8g7h2f2f7g6h3f4g6f5d3d4h8e8f4d5f5g6d5e7d8e7d2f4b8c6d1d3g6h5f2h2h5g4f1h3g4h5h3d7e7h4h2h4',
  15: 'g1f3g8f6b1c3h8g8d2d3b8c6c1e3a7a5d1c1d7d6a1b1c8f5c1d2c6b8e1d1d8d7d1c1b7b6h2h4e7e6d3d4g8h8b1a1e8d8d4d5d7e8d5e6f7e6e3d4f6d7f3g5b8c6d4e3e8h5g5e6f5e6c3e4d7b8c1d1b8d7f2f4a8a6e4g3h5f7c2c4f7g8d2c1e6g4h1h2g4e6g3e4e6f7c1b1f7e6b2b4h7h5b4a5e6c4a5b6g8d5d1c1d5f5b6c7d8c7e3d2d6d5d2e1d5e4e1c3f5f4e2e3f4f1c3e1f1e1c1c2e1e3b1b2f8e7b2g7c4d3c2c3e7b4c3b3a6a3b3b2e3d2',
};
/** La final de las muestras: una partida muy famosa (París, 1858). Ganan las blancas, con mate. */
export const FINAL = 'e2e4e7e5g1f3d7d6d2d4c8g4d4e5g4f3d1f3d6e5f1c4g8f6f3b3d8e7b1c3c7c6c1g5b7b5c3b5c6b5c4b5b8d7e1c1a8d8d1d7d8d7h1d1e7e6b5d7f6d7b3b8d7b8d1d8';
const MATES = { w: [47, 10, 27, 33, 43], b: [26, 23, 31, 34, 42, 15] }, TODAS = [23, 31, 26, 47, 34, 33, 27, 42, 10, 43, 15];
const cut = (moves, plies) => movesOf(moves).slice(0, plies).map((m) => `${m.from}${m.to}${m.promo ?? ''}`).join('');
/** Una partida que acaba así. Con mate, una entera; unas tablas, la que repite tres veces o una dejada a medias de común acuerdo; por tiempo, una sin acabar. @returns {{ moves: string, reason: string }} */
function partida(res, k, how = 'mate') {
  if (res === 'draw') return k % 2 ? { moves: JUEGOS[32], reason: 'repetition' } : { moves: cut(JUEGOS[TODAS[k % TODAS.length]], 30 + (k % 5) * 2), reason: 'agreed' };
  if (how !== 'mate') return { moves: cut(JUEGOS[TODAS[(k + 3) % TODAS.length]], 34 + (k % 4) * 2), reason: how };
  return { moves: JUEGOS[MATES[res][k % MATES[res].length]], reason: 'mate' };
}
/** Una mesa de `ct_boards`: las casillas, a quién le toca, la última jugada, los relojes, si hay jaque y las medias jugadas. */
function tablero(n, moves, plies, clocks) {
  const g = replay(moves, { plies }), last = movesOf(g.moves).at(-1) ?? null;
  return { n, b: g.pos.board, t: g.pos.turn, l: last ? `${last.from}${last.to}` : null, c: clocks, k: inCheck(g.pos), p: movesOf(g.moves).length };
}

// ═════════════════════════ Un torneo ═════════════════════════
const equipped = ([, avatar, frame, title, guide]) => ({ avatar, frame, title, guide });
/** @param {object} def { id, code, kind, mode, title, minutes, perDay, lesson, hostId, people: [{ id, username, equipped }], dates: ['2027-01-14', …], seed } */
function torneo(def) {
  const r = azar(def.seed);
  return { ...def, r, people: [...def.people], luck: new Map(def.people.map((p, i) => [p.id, (i * 7 + 3) % 97])), log: [], closed: 0, round: 0, rounds: null, semis: null, here: new Set(), phase: 'lobby', stage: 'rounds', endsAt: null, paused: null,
    tables: [], resting: null, cup: null, reveal: false, mates: 0, moments: [], finale: null, champion: null, medals: null, missed: new Map(), gone: new Set(), host: { undo: null, flags: [], missing: null, key: null, today: null }, now: def.at, day: 0, prizes: null, codes: 0 };
}
const ids = (T) => T.people.map((p) => p.id);
/** El registro de las rondas cerradas, con las faltas rehechas. `only`: hasta qué ronda. */
const closedLog = (T, rounds = T.closed) => R.fromBase(ids(T), T.log.filter((l) => l.round <= rounds), rounds);
const closedTable = (T, rounds = T.closed) => R.standing(ids(T), closedLog(T, rounds), rounds);
const lineOf = (x, round) => ({ round, n: x.n, white: x.white, black: x.black, won: x.state === 'done' ? x.res : null, moves: x.moves, reason: x.state === 'done' ? x.reason : null, ...(x.cup && { cup: x.cup }) });
/** Lo que lleva una persona ahora mismo: las rondas cerradas y, de la de ahora, solo lo suyo si ya ha acabado (o descansa). */
function mine(T, id) {
  const live = T.round > T.closed, own = live ? T.tables.filter((x) => x.state === 'done' && [x.white, x.black].includes(id) && !x.short).map((x) => lineOf(x, T.round)) : [], rest = live && T.resting === id && T.phase !== 'pairs' ? [{ round: T.round, rest: id }] : [];
  const n = T.closed + (own.length || rest.length ? 1 : 0), log = [...T.log.filter((l) => l.round <= T.closed), ...own, ...rest];
  return { log, one: R.standing(ids(T), R.fromBase(ids(T), log, T.closed), n).get(id), n };
}
const DAYS = (T) => { const plan = R.daysPlan(T.semis === null ? T.people.length : T.semis ? 8 : 4, T.rounds ?? R.roundsFor(T.people.length), T.perDay); return T.mode !== 'days' ? null : plan.map((slots, i) => ({ day: T.dates[i] ?? T.dates.at(-1), rounds: slots.filter((s) => typeof s === 'number'), semis: slots.includes('semis'), final: slots.includes('final') })); };

/** Empieza una ronda: «¿Con quién te toca?». `fixed`: { rest, tables: [[blancas, negras, resultado]] }; si no, la hacen las reglas. `match`: las partidas del cuadro que van a la vez. */
function pairs(T, { fixed = null, match = [], keep = [], how = (g, i) => (g.cup ? 'mate' : ['mate', 'mate', 'time', 'mate', 'resign'][(i + T.round) % 5]), result = null, minutes = T.minutes, cupMinutes = T.minutes } = {}) {
  T.round += 1;
  const here = ids(T).filter((id) => T.here.has(id));
  if (T.round === 1) { T.rounds = T.wantRounds ?? R.roundsFor(here.length); T.semis = R.hasCup(here.length); }
  const table = closedTable(T), inCup = match.flatMap((m) => [m.white, m.black]);
  let games, rest;
  if (fixed) { games = fixed.tables.map(([white, black, res]) => ({ white, black, res })); rest = fixed.rest; } else {
    const who = here.filter((id) => !inCup.includes(id)), next = who.length > 1 ? R.nextRound(T.r, { here: who, table, order: R.orderOf(who, table, closedLog(T), T.luck), plan: T.plan?.[T.round - 1] ?? null, keep }) : { games: [], rest: who[0] ?? null };
    games = [...next.games]; rest = next.rest;
    for (const m of match) games.splice(Math.floor(T.r() * (games.length + 1)), 0, m);      // el número de tablero, a suertes
    for (const g of games) g.res ??= result?.(g) ?? T.r.pick(['w', 'w', 'b', 'b', 'draw']);
  }
  T.tables = games.map((g, i) => {
    const cup = match.find((m) => m.white === g.white && m.black === g.black)?.cup ?? g.cup ?? '', mins = cup ? cupMinutes : minutes, game = g.moves ? { moves: g.moves, reason: g.reason ?? 'mate' } : partida(g.res, T.round * 11 + i, how(g, i));
    return { n: i + 1, white: g.white, black: g.black, res: g.res, ...game, cup, state: 'paused', plies: 0, bank: [mins * MIN, mins * MIN], code: null, mins };
  });
  T.resting = rest ?? null; T.phase = 'pairs'; T.endsAt = T.now + TIMINGS.pairsMs[T.kind]; T.moments = [];
  for (const [i, game] of (T.cup?.semis ?? []).entries()) { const x = T.tables.find((t) => t.cup === 'semi' && t.white === game.white); if (x && T.stage === 'semis') T.cup.semis[i].n = x.n; }
  if (T.cup && T.stage === 'final') { const x = T.tables.find((t) => t.cup === 'final'); if (x) T.cup.final.n = x.n; }
}
const CODES = 'KM7RT QX4HN ZB9PD WC3GF JY6VS RH8LA NT2EK PD5XB FG7CQ LV3ZM HS9WJ BX4RY TK6NC'.split(' ');
/** La ronda, en marcha. `done`: los tableros que ya han acabado · `at`: cuántas medias jugadas lleva cada uno de los demás (o un número para todos) · `clocks`: lo que queda en cada reloj. */
function play(T, { done = [], at = 24, clocks = null, minutes = 8 } = {}) {
  T.phase = T.stage === 'rounds' ? 'round' : T.stage; T.endsAt = null; T.now += minutes * MIN;
  for (const x of T.tables) {
    const total = movesOf(x.moves).length; x.code ??= CODES[(T.id * 3 + T.round * 5 + x.n) % CODES.length].replace(/.$/, 'ABCDEFGH'[x.n % 8]);
    if (x.state === 'saved' || x.state === 'done') continue;
    if (done === 'all' || done.includes(x.n)) { x.state = 'done'; x.plies = total; if (x.reason === 'mate') T.mates += 1; continue; }
    x.state = 'playing'; x.plies = Math.min(total - 3, typeof at === 'number' ? at + ((x.n * 7) % 9) : at[x.n] ?? 24);
    x.bank = clocks?.[x.n] ?? [Math.max(20_000, x.mins * MIN - (60 + x.n * 23) * 1000), Math.max(20_000, x.mins * MIN - (95 + x.n * 17) * 1000)];
  }
  settleCup(T);
}
/** Lo que el cuadro sabe de sus partidas: acabadas, en la cortita o guardadas. */
function settleCup(T) {
  if (!T.cup) return;
  const all = [...(T.cup.semis ?? []).map((game) => [game, 'semi']), [T.cup.final, 'final']];
  for (const [game, kind] of all) {
    const x = T.tables.find((t) => t.cup === kind && [t.white, t.black].includes(game.white ?? game.first));
    if (!x) continue;
    game.n = x.n;
    if (x.state === 'saved') game.state = 'saved';
    else if (x.state !== 'done') game.state = game.leg === 2 ? 'playing' : x.state === 'paused' ? 'wait' : 'playing';
    else if (x.res === 'draw' && !game.short) game.state = 'tie';
    else { game.state = 'done'; game.won = R.winner({ first: game.first, white: game.white, black: game.black }, game.short ? ['draw', game.short] : [x.res]).id; }
  }
  if (T.cup.semis) T.cup.semis.forEach((game, s) => { if (game.won) T.cup.final.ids[s] = game.won; });
}
/** Acaba la ronda: todo al registro. `save`: los tableros que se guardan para otro día, con sus relojes. */
function close(T, { save = [] } = {}) {
  for (const x of T.tables) { if (save.includes(x.n)) { x.state = 'saved'; x.plies = Math.min(x.plies || 24, movesOf(x.moves).length - 3); if (!x.cup) x.bank = x.bank.map((ms) => Math.min(ms, TIMINGS.savedBankMs)); } else if (x.state !== 'done') { x.state = 'done'; x.plies = movesOf(x.moves).length; if (x.reason === 'mate') T.mates += 1; } }
  settleCup(T);
  for (const x of T.tables) T.log.push({ ...lineOf(x, T.round), state: x.state, plies: x.plies, bank: x.bank });
  if (T.resting !== null) T.log.push({ round: T.round, rest: T.resting });
  T.closed = T.round; T.resting = null; T.tables = T.tables.filter((x) => x.state === 'saved'); T.phase = 'between'; T.endsAt = T.now + (T.closed >= T.rounds ? TIMINGS.betweenCupMs : TIMINGS.betweenMs); T.now += 20_000;
}
/** El cuadro, con quienes están (`from`). Los puestos salen SOLO de las rondas de antes; los colores y si acaban de jugar, de todo lo jugado. */
function makeCup(T, { from = ids(T).filter((id) => !T.gone.has(id)), coin = T.r, finalMinutes = null } = {}) {
  const old = R.before(closedLog(T), T.rounds), table = R.standing(ids(T), old, T.rounds), pick = R.seeds(from, table, old, T.luck, T.rounds, R.places(T.semis ? 8 : 4)), all = closedTable(T);
  const report = R.cutReport(pick, table, old, T.luck, T.rounds), game = (m) => ({ ...m, ...R.cupColours(coin, all, closedLog(T), m.first, m.second), n: null, state: 'wait', leg: 1, short: null, won: null });
  const minutes = finalMinutes ?? (T.mode === 'days' ? R.finalDay({ lesson: T.lesson ?? R.LESSON.usual }).minutes : T.minutes);
  T.cup = { semis: T.semis ? R.semis(pick.seeds, all).map(game) : null, final: { first: null, second: null, white: null, black: null, ids: T.semis ? [null, null] : [...pick.seeds], n: null, state: 'wait', leg: 1, short: null, won: null }, minutes, why: report.out.length ? pick.why : null, line: [...pick.seeds, ...pick.next], report, table };
  if (!T.semis) Object.assign(T.cup.final, { first: pick.seeds[0], second: pick.seeds[1] });
  T.stage = T.semis ? 'semis' : 'final'; T.phase = 'cup'; T.endsAt = T.now + TIMINGS.cupMs; T.tables = [];
  return pick;
}
/** Quiénes juegan la final, con quienes están hoy, y con qué colores. */
function makeFinal(T, here = [...T.here]) {
  const played = (T.cup.semis ?? []).map((g) => ({ won: g.won, lost: g.won === g.white ? g.black : g.white })), pair = R.finale(played, T.cup.line, here), all = closedTable(T);
  Object.assign(T.cup.final, pair, R.cupColours(T.r, all, closedLog(T), pair.first, pair.second));
  if (T.semis) T.cup.final.ids = T.cup.final.ids.map((id, s) => (id !== null && [pair.first, pair.second].includes(id) ? id : [pair.first, pair.second].find((x) => !T.cup.final.ids.includes(x) || x === id) ?? null)); else T.cup.final.ids = [pair.first, pair.second];
  T.stage = 'final'; T.played = played;
  return pair;
}
/** La ceremonia: Copa, plata y bronces, las cinco últimas jugadas de la final y lo que cobra cada cual. */
function ceremony(T) {
  const f = T.cup.final, x = T.log.find((l) => l.cup === 'short' && l.round === T.closed) ?? T.log.find((l) => l.cup === 'final' && l.round === T.closed), order = R.orderOf(ids(T).filter((id) => !T.gone.has(id)), closedTable(T), closedLog(T), T.luck);
  const m = R.medals(f.won, { first: f.first, second: f.second }, T.played, order, [...T.missed.keys()]), plies = movesOf(x.moves).length;
  T.champion = m.gold; T.medals = { silver: m.silver, bronze: m.bronze }; T.finale = { from: cut(x.moves, plies - TIMINGS.replayMoves), moves: x.moves.slice(cut(x.moves, plies - TIMINGS.replayMoves).length), over: true };
  T.phase = 'ceremony'; T.endsAt = T.now + TIMINGS.ceremonyMs; T.tables = [];
  const real = (id) => T.log.filter((l) => [l.white, l.black].includes(id) && l.state === 'done' && l.cup !== 'short' && l.plies >= 8).length, enough = ids(T).filter((id) => real(id) >= PRIZES.real).length >= PRIZES.cupPeople;
  T.prizes = new Map(ids(T).map((id) => { const finish = real(id) >= PRIZES.real, cup = id === m.gold && enough && finish, place = id === m.gold ? PLACES.gold : id === m.silver ? PLACES.silver : m.bronze.includes(id) ? PLACES.bronze : null;
    return [id, { coins: (finish ? PRIZES.finishCoins : 0) + (cup ? PRIZES.cupCoins : 0), xp: finish ? PRIZES.finishXp : 0, finish, cup, place, why: finish ? null : 'games' }]; }));
}

// ═════════════════════════ Lo que recibe cada cual ═════════════════════════
const cupGame = (T, game, final) => ({ n: game.n, ids: final ? [...game.ids] : [game.white, game.black], state: game.state, leg: game.leg, first: game.state === 'tie' || (game.leg === 2 && game.state !== 'done') ? game.first : null, won: final && T.phase !== 'ceremony' ? null : game.won });
function tourOf(T, board) {
  const hidden = T.reveal && !board, table = T.closed >= 2 && T.closed < T.rounds && !T.cup ? closedTable(T) : null, ahead = [];
  if (table && T.phase !== 'lobby') {       // «Van delante hoy»: los grupos de puntos de arriba mientras quepan en 6 nombres y no pasen de un tercio de la gente
    const groups = new Map(); for (const id of ids(T).filter((x) => !T.gone.has(x))) { const { half } = table.get(id); groups.set(half, [...(groups.get(half) ?? []), id]); }
    const top = Math.min(LIMITS.ahead, Math.floor(T.people.length * LIMITS.aheadShare)); let n = 0;
    for (const half of [...groups.keys()].sort((a, b) => b - a)) { const list = groups.get(half); if (n + list.length > top) { if (!ahead.length) ahead.push({ half, ids: [], n: list.length }); break; } ahead.push({ half, ids: list }); n += list.length; }
  }
  return { id: T.id, code: T.code, kind: T.kind, mode: T.mode, title: T.title, phase: T.phase, stage: T.stage, phaseEndsAt: T.endsAt, paused: T.paused, round: T.round, rounds: T.rounds, semis: T.semis, minutes: T.minutes, mates: T.mates, ...(hidden && { reveal: true }),
    help: true, hostId: T.hostId, here: T.here.size, total: T.people.length, resting: T.resting, days: DAYS(T), tables: T.tables.map(({ n, white, black, state }) => ({ n, white, black, state })), finale: T.finale, ahead, moments: T.moments,
    cup: T.cup && !hidden ? { semis: T.cup.semis && T.cup.semis.map((g) => cupGame(T, g, false)), final: cupGame(T, T.cup.final, true), minutes: T.cup.minutes, why: T.cup.why } : null, champion: T.champion, medals: T.medals };
}
function youOf(T, id) {
  const { log, one, n } = mine(T, id), x = T.tables.find((t) => [t.white, t.black].includes(id)) ?? null, cup = T.cup, hidden = T.reveal, withMoves = ['between', 'dayend', 'ceremony'].includes(T.phase);
  const total = (T.rounds ?? R.roundsFor(T.people.length)) + R.extra(T.semis ?? T.people.length >= 8 ? 8 : 4), left = Math.max(0, total - Math.max(T.round, n)), inSemi = cup?.semis?.find((g) => [g.white, g.black].includes(id));
  const what = !cup || hidden ? undefined : T.medals?.silver === id ? 'silver' : cup.final.ids.includes(id) || [cup.final.first, cup.final.second].includes(id) ? 'final' : T.medals?.bronze.includes(id) || T.missed.has(id) || (inSemi?.state === 'done' && inSemi.won !== id) ? 'bronze' : inSemi ? 'semis' : undefined;
  const state = T.phase === 'pairs' || !x ? (T.resting === id && T.phase !== 'pairs' ? 'resting' : T.late?.includes(id) ? 'late' : T.resting === id ? 'resting' : 'waiting') : x.state === 'done' || x.state === 'saved' ? 'done' : 'playing';
  const order = !cup && T.closed >= 2 ? R.orderOf(ids(T).filter((p) => !T.gone.has(p)), closedTable(T), closedLog(T), T.luck) : null;
  return { id, state, ...(!cup && { half: one.half }), wins: one.wins, left: R.gamesLeft(one, T.here.size || T.people.length, left), ...(what && { cup: what }),
    ...(cup && !hidden && ['cup', 'pairs'].includes(T.phase) && T.stage === 'semis' && cup.report.out.some((o) => o.id === id) && !what && { tied: true }),
    ...(order && T.semis && T.closed < T.rounds && R.canReach(id, closedTable(T), order, 8, T.closed, T.rounds) && { can: true }), ...(T.missed.has(id) && !hidden && { missed: T.missed.get(id) }),
    table: state === 'playing' ? { n: x.n, code: x.code } : null, rival: x ? (x.white === id ? x.black : x.white) : null, colour: x ? (x.white === id ? 'w' : 'b') : null,
    log: Array.from({ length: n }, (_, i) => i + 1).map((round) => { const l = log.find((g) => g.round === round && g.cup !== 'short' && (g.rest === id || [g.white, g.black].includes(id)));
      if (!l || l.rest !== undefined) return { round, rival: null, colour: null, got: l ? R.HALF.rest : R.HALF.off };
      const side = l.white === id ? 'w' : 'b'; return { round, rival: side === 'w' ? l.black : l.white, colour: side, got: l.won === null ? R.HALF.open : l.won === 'draw' ? R.HALF.draw : l.won === side ? R.HALF.win : R.HALF.loss, ...(withMoves && { moves: cut(l.moves, l.plies ?? Infinity) }) }; }),
    prize: T.prizes?.get(id) ?? null };
}
function hostOf(T) {
  const cut2 = T.cup ? { last: T.cup.report.last, out: T.cup.report.out } : null;
  return { all: ids(T).map((id) => ({ id, half: mine(T, id).one.half, here: T.here.has(id) })), results: T.tables.filter((x) => x.state === 'done').map((x) => ({ n: x.n, won: x.res, reason: x.reason })), undo: T.host.undo, flags: T.host.flags, missing: T.host.missing,
    ...(T.phase === 'lobby' && { key: T.host.key ?? [], today: T.host.today ?? { minutes: R.todayMinutes(T.perDay ?? 2, T.minutes), resume: 0 } }), cut: cut2 };
}
/** Con amigos lo lleva alguien que juega: ni puntos, ni resultados, ni a cuánto se quedó nadie (§9.2). */
function slimHost(T) {
  return { all: ids(T).map((id) => ({ id, here: T.here.has(id) })), results: [], undo: null, flags: [], missing: T.host.missing, ...(T.phase === 'lobby' && { key: [], today: T.host.today ?? { minutes: R.todayMinutes(T.perDay ?? 2, T.minutes), resume: 0 } }), cut: null };
}
/** El `ct_state` de esa conexión. who: una cuenta (quien juega) · 'host' (el docente, que no juega) · 'board' (la pizarra). Con amigos, quien lo lleva juega: va con `you` y con `host`. */
function view(T, who, { people = false } = {}) {
  const board = who === 'board', teacher = who === 'host', id = board || teacher ? null : who;
  return { t: S2C.state, serverTime: T.now, tour: tourOf(T, board || teacher), ...(people && { people: T.people.map((p) => ({ ...p })) }), you: id === null ? null : youOf(T, id), ...(teacher && { host: hostOf(T) }), ...(id !== null && id === T.hostId && { host: slimHost(T) }) };
}
const boards = (T, only = null) => ({ t: S2C.boards, serverTime: T.now, tables: T.tables.filter((x) => !only || only.includes(x.n)).map((x) => tablero(x.n, x.moves, x.plies, x.bank)) });
const copy = (T) => { const { r, ...rest } = T; return { ...structuredClone(rest), r }; };

// ═════════════════════════ Los tres torneos ═════════════════════════
export function build() {
  const EXAMPLES = {}, BOARDS = {}, INFO = {}, PEOPLE = {}, CHECKS = {};
  const add = (name, about, T, who, o) => { if (EXAMPLES[name]) throw new Error(`ejemplo repetido: ${name}`); EXAMPLES[name] = view(T, who, o); INFO[name] = { about, role: who === 'board' ? 'board' : who === 'host' ? 'host' : 'player', tour: T.name }; };
  const addBoards = (name, about, T, only) => { BOARDS[name] = boards(T, only); INFO[name] = { about, role: 'boards', tour: T.name }; };

  // ───────── 1. «muestras»: 3.º B, 19 personas, por jornadas, y nadie falta ─────────
  const P = (i) => 100 + i, people1 = GENTE.map((g, i) => ({ id: P(i), username: g[0], equipped: equipped(g) }));
  const [BRISA, LIRIO, RULO, MAREA, TORNILLO, TREBOL, YUCA, TRUCO, TANGO, NEBU, QUASAR] = [0, 1, 3, 4, 8, 10, 11, 12, 15, 17, 18].map(P);
  const A = torneo({ name: 'muestras', id: 31, code: 'KM7RT', kind: 'class', mode: 'days', title: '3.º B', minutes: 7, perDay: 2, lesson: 45, hostId: 9, people: people1, dates: ['2027-01-14', '2027-01-19', '2027-01-21'], seed: 'muestras', at: AT });
  PEOPLE.muestras = people1;
  const fixed = (k) => ({ rest: P(RONDAS[k].descansa), tables: RONDAS[k].mesas.map(([w, b, res]) => [P(w), P(b), res === 1 ? 'w' : res === 0 ? 'b' : 'draw']) });
  const day = (T, i, here) => { T.day = i; T.now = T.at + i * 5 * 24 * HOUR + (i ? HOUR : 0); T.here = new Set(here); T.phase = 'lobby'; T.endsAt = null; T.tables = []; T.host.missing = null; };

  // día 1: la sala de espera
  day(A, 0, people1.filter((p) => ![LIRIO, NEBU].includes(p.id)).map((p) => p.id)); A.host.today = { minutes: R.todayMinutes(2, 7), resume: 0 };
  add('espera', 'La sala de espera, el primer día: «¡Ya estás! Enseguida empezamos». Ya estáis 17 de 19', A, BRISA, { people: true });
  add('espera-docente', 'El docente, antes de empezar: quién ha entrado y quién falta (Lirio y Nebu), y lo que dura lo de hoy', A, 'host', { people: true });
  add('espera-pizarra', 'La pizarra, antes de empezar: el código y «Ya estáis 17 de 19»', A, 'board', { people: true });
  A.here = new Set(ids(A));
  // ronda 1
  pairs(A, { fixed: fixed(0) });
  add('te-toca-blancas', '«¡Te toca con Tango!» Blancas: empiezas tú. El tablero es el 1', A, TRUCO);
  add('te-toca-negras', '«¡Te toca con Truco!» Negras: juegas después', A, TANGO);
  add('descansa-toca', 'Con quién toca, y a Tornillo le toca descansar: «Esta ronda descansas»', A, TORNILLO);
  add('parejas-pizarra', 'La pizarra: «¿Con quién te toca?», las nueve mesas y quién descansa', A, 'board');
  play(A, { done: [3, 7], at: 20 });
  add('juega', 'Jugando su partida de la ronda 1: su mesa es la de siempre, con su código', A, TRUCO);
  add('descansa', 'Descansa esta ronda: +1 punto, y mientras, retos o mirar', A, TORNILLO);
  add('ha-perdido', 'Ha acabado y no ha ganado: «¡Bien jugado!». Su partida, para «Haz tú el mate»; quedan mesas jugando', A, P(13));
  add('ha-ganado', 'Ha acabado y ha ganado: «¡Has ganado! +1 punto»', A, BRISA);
  add('directo-pizarra', 'La pizarra: todas las mesas en directo; dos ya han acabado', A, 'board');
  A.host.flags = [{ n: 6, why: 'idle' }, { n: 9, why: 'net' }];
  add('mandos', 'Los mandos del docente en plena ronda: resultados de las mesas acabadas y dos mesas marcadas', A, 'host');
  A.host.flags = [];
  addBoards('tableros-ronda', 'Los tableros en pequeño de la ronda 1, todos: lo primero que llega al empezar a mirar', A);
  addBoards('tableros-mirando', 'Solo las mesas que ha elegido mirar (`ct_look`)', A, [1, 4]);
  { const V = copy(A); V.paused = { by: 'host' }; for (const x of V.tables) if (x.state === 'playing') x.state = 'paused'; add('pausa-docente', '«Un momento: tu profe ha parado los relojes.»', V, TRUCO);
    V.paused = { by: 'net' }; V.here = new Set(ids(V).slice(0, 7)); add('pausa-red', 'Se ha caído media clase: el torneo se para solo y ninguna mesa se cierra', V, 'board');
    V.paused = { by: 'restart' }; V.here = new Set(ids(V).slice(0, 17)); add('pausa-reinicio', 'El juego se ha actualizado: en pausa hasta que vuelvan 8 de cada 10. «Han vuelto 17 de 19»', V, 'host'); }
  { const V = copy(A); V.host.undo = { n: 5, until: V.now + TIMINGS.undoMs }; const x = V.tables.find((t) => t.n === 5); x.state = 'done'; x.reason = 'host'; add('resultado-puesto', 'El docente ha puesto el resultado del tablero 5: durante 8 segundos puede deshacerlo', V, 'host'); }
  close(A);
  A.moments = [{ kind: 'best', id: P(2), text: 'Mate con la dama' }, { kind: 'best', id: P(7), text: 'El primer enroque' }, { kind: 'best', id: P(16), text: 'Tablas en el último minuto' }];
  add('entre', 'Entre rondas, tras la 1: «Ya llevas 1 punto» y su camino. Aún no se dice quién va delante', A, BRISA);
  add('entre-pizarra-1', 'La pizarra tras la ronda 1: «¡Ronda 1 acabada!» y lo mejor de la ronda', A, 'board');
  // ronda 2
  pairs(A, { fixed: fixed(1) }); play(A, { done: 'all' }); close(A);
  A.moments = [{ kind: 'best', id: P(9), text: 'Mate con la torre' }, { kind: 'best', id: P(17), text: 'Un peón coronado' }, { kind: 'best', id: P(14), text: 'La partida más larga' }];
  add('entre-puede', 'Tras la ronda 2, con 2 puntos: «¡Puedes llegar a semifinales!»', A, MAREA);
  add('entre-sin-puntos', 'Tras la ronda 2, sin puntos: nunca un 0, «2 partidas jugadas», y cuántas le quedan', A, P(13));
  add('entre-quedan', 'Tras la ronda 2, con 1 punto: no se le promete; «Te quedan 2 o 3 partidas»', A, RULO);
  add('entre-pizarra', 'La pizarra tras la ronda 2: lo mejor, el cuadro aún vacío y, aparte, «Van delante hoy»', A, 'board');
  A.phase = 'dayend'; A.endsAt = A.now + TIMINGS.dayendMs;
  add('fin-del-dia', 'Se acaba el día: «Ronda 3 y semifinales: el martes 19. Ese día sabrás con quién te toca»', A, BRISA);
  add('fin-del-dia-pizarra', 'La pizarra al cerrar el día: «Ronda 3 y semifinales: el martes»', A, 'board');
  CHECKS.tras2 = { order: R.ranking(ids(A), closedTable(A), closedLog(A), A.luck).slice(0, 4).map((x) => x.id), can: ids(A).filter((id) => R.canReach(id, closedTable(A), R.orderOf(ids(A), closedTable(A), closedLog(A), A.luck), 19, 2, 3)) };

  // día 2: ronda 3 y semifinales
  day(A, 1, ids(A).filter((id) => id !== YUCA)); A.host.key = []; A.host.today = { minutes: R.todayMinutes(2, 7), resume: 0 };
  add('espera-docente-dia-2', 'El docente, el segundo día: falta Yuca por llegar; hoy, ronda 3 y semifinales, unos 35 minutos', A, 'host');
  A.here.add(YUCA); pairs(A, { fixed: fixed(2) });
  { const V = copy(A); V.here.delete(LIRIO); V.resting = null; play(V, { at: 6, minutes: 4 }); V.here.add(LIRIO); V.late = [LIRIO];      // le tocaba descansar: sin ella eran pares y no descansa nadie
    add('llega-tarde', 'Llega a los 4 minutos de la ronda, pasados los 3 en los que aún se sienta a alguien: «¡Ya estás! Juegas en la próxima ronda»', V, LIRIO); }
  play(A, { at: { 1: 39, 2: 48, 3: 31, 4: 45, 5: 38, 6: 34, 7: 52, 8: 40, 9: 49 }, clocks: { 1: [262_000, 301_000], 2: [190_000, 150_000], 3: [234_000, 106_000], 4: [147_000, 193_000], 5: [130_000, 210_000], 6: [171_000, 169_000], 7: [84_000, 256_000], 8: [160_000, 180_000], 9: [302_000, 38_000] } });
  add('directo-pizarra-3', 'La pizarra en la ronda 3, a los ocho minutos, con las nueve mesas en juego', A, 'board');
  addBoards('tableros-ronda-3', 'Los nueve tableros de la ronda 3, con sus relojes', A);
  close(A);
  const pick = makeCup(A, { coin: () => 0.9 });      // Trébol y Quasar no habían jugado y llevan los mismos colores: a suertes, y salen las blancas para Quasar
  CHECKS.cuadro = { seeds: pick.seeds, why: pick.why, semis: A.cup.semis.map((g) => [g.white, g.black]), out: A.cup.report.out, first: A.cup.semis.map((g) => g.first) };
  { const V = copy(A); V.cup = null; V.stage = 'rounds'; V.phase = 'between'; V.endsAt = V.now + TIMINGS.betweenCupMs;
    add('entre-ultima', 'Acabada la última ronda, a un momento del cuadro (15 s)', V, TORNILLO); }
  A.reveal = true;
  add('mira-la-pizarra', 'Mientras vuelan las caras (7 s): «¡Mira la pizarra! ¿Quiénes juegan las semifinales?». Ni `cup` ni `you.cup`: solo `reveal`', A, MAREA);
  add('cuadro-pizarra', 'El cuadro, recién hecho, en la pizarra: «¡Las semifinales!». Había empate a puntos: han contado los puntos de los rivales', A, 'board');
  A.reveal = false;
  add('en-semifinales', '«¡Estás en semifinales!» Si ganas, juegas la Gran Final', A, MAREA);
  add('no-entra', 'No está en el cuadro: «¡Llevas 2 puntos! Y ahora, otra partida», y el cuadro, al lado, para seguirlo', A, P(7));
  add('mismos-puntos', 'No entra y tenía los mismos puntos que alguien de semifinales: se le dice, solo en su portátil (`you.tied`)', A, TORNILLO);
  add('porque', 'El docente: «¿Por qué estas cuatro?». Los rivales de Quasar suman 4½ puntos; los de Tornillo, 4 (`host.cut`, en medios puntos)', A, 'host');
  const semi = (i, res) => ({ white: A.cup.semis[i].white, black: A.cup.semis[i].black, res, cup: 'semi' });
  { const f = fixed(3); pairs(A, { fixed: f, match: [{ ...semi(0), cup: 'semi' }, { ...semi(1), cup: 'semi' }] }); }
  add('te-toca-semifinal', '«¡Te toca con Brisa!» en su semifinal, con blancas', A, MAREA);
  add('descansa-semis', 'Descansa durante las semifinales: «¿Presentas las semifinales?», con el cuadro al lado', A, RULO);
  add('te-toca-otra', 'No está en el cuadro: su partida siguiente, «¡Te toca con Canela!». Aún sabe que empató (`you.tied`)', A, TORNILLO);
  add('parejas-semis-pizarra', 'La pizarra: con quién toca, con las dos semifinales arriba y en grande', A, 'board');
  play(A, { at: { 1: 25, 2: 36, 3: 40, 4: 56, 5: 36, 6: 49, 7: 55, 8: 33, 9: 28 }, clocks: { 2: [152_000, 118_000], 5: [141_000, 97_000] }, minutes: 9 });
  add('semis-pizarra', 'La pizarra: las dos semifinales en grande y las demás mesas, pequeñas', A, 'board');
  add('en-su-semifinal', 'Jugando su semifinal', A, QUASAR);
  add('juega-en-semis', 'No está en el cuadro: juega su partida a la vez que las semifinales', A, P(7));
  addBoards('tableros-semis', 'Los tableros de las semifinales (2 y 5) y los demás', A);
  { const V = copy(A); const x = V.tables.find((t) => t.n === 5); x.res = 'draw'; Object.assign(x, partida('draw', 1)); play(V, { done: [5], minutes: 2 });
    add('cortita-anuncio', 'La segunda semifinal ha acabado en tablas: «¡Empate! Otra partida cortita, con los colores cambiados» (12 s). Si vuelven a empatar, pasa Trébol, que llegó por delante', V, 'board');
    const g = V.cup.semis[1]; g.leg = 2; g.state = 'playing'; x.state = 'playing'; [x.white, x.black] = [x.black, x.white]; x.short = true; x.moves = JUEGOS[27]; x.plies = 9; x.bank = [170_000, 164_000]; x.mins = R.SHORT;
    add('cortita', 'La cortita de la segunda semifinal, en juego (`leg: 2`): 3 minutos por persona y colores cambiados', V, 'board');
    add('cortita-juega', 'Jugando la cortita de su semifinal: «Si volvéis a empatar, pasa Trébol, que llegó por delante»', V, TREBOL); }
  play(A, { done: [2, 1, 4, 8], minutes: 2 });
  A.moments = [{ kind: 'pass', id: MAREA, text: '¡Marea pasa a la Gran Final!' }];
  add('una-semifinal-acabada', 'Una semifinal acabada y la otra en juego: el cuadro se rellena sin esperar. «¡Marea pasa a la Gran Final!»', A, 'board');
  add('pasa-a-la-final', 'Ha ganado su semifinal: «¡Pasas a la Gran Final! Es el jueves 21»', A, MAREA);
  add('mira-semis', 'Ha acabado su partida y mira una semifinal: «Mira y piensa. ¡Sin soplar!»', A, P(7));
  add('bronce', 'No ha ganado su semifinal: primero, la medalla. «¡Medalla de bronce! Has llegado a semifinales»', A, BRISA);
  { const V = copy(A); close(V, { save: [5, 3, 6, 7, 9] }); V.phase = 'dayend'; V.endsAt = V.now + TIMINGS.dayendMs;
    add('semifinal-guardada-pizarra', 'Suena el timbre a mitad de las semifinales: una acabada y la otra, guardada con sus relojes enteros. El cuadro lo enseña', V, 'board');
    add('semifinal-guardada', '«¡La semifinal sigue el jueves! Hoy se acaba la clase, no la partida»', V, QUASAR); }
  A.moments = []; close(A);
  A.moments = [{ kind: 'pass', id: QUASAR, text: '¡Quasar pasa a la Gran Final!' }];
  add('ya-hay-finalistas', 'Acabadas las semifinales: «¡Ya hay finalistas!» (15 s, y al cuadro)', A, 'board');
  A.moments = []; makeFinal(A); A.phase = 'cup'; A.endsAt = A.now + TIMINGS.cupMs;
  add('cuadro-final-pizarra', 'El cuadro con las dos finalistas: «¡La Gran Final! El jueves 21»', A, 'board');
  add('finalista', '«¡Juegas la Gran Final!» Es el jueves 21. Si hay empate, otra partida cortita', A, QUASAR);
  add('bronce-espera', 'Con su medalla de bronce, le queda una partida: «Te queda una partida, y luego, ¡a ver la Gran Final!»', A, TREBOL);
  A.phase = 'dayend'; A.endsAt = A.now + TIMINGS.dayendMs;
  add('fin-del-dia-2', 'Se cierra el segundo día: «La Gran Final: el jueves 21»', A, P(7));

  // día 3: la Gran Final
  day(A, 2, ids(A).filter((id) => id !== QUASAR)); A.host.key = [QUASAR]; A.host.today = { minutes: R.finalDay({ lesson: 45 }).total, resume: 0 };
  add('espera-docente-final', 'El docente, el día de la final: falta por llegar Quasar, que la juega (`host.key`): aún se puede ir a buscarla', A, 'host');
  { const V = copy(A); V.phase = 'between'; V.endsAt = null; V.host.missing = { what: 'final', ids: [QUASAR], next: [R.finale(V.played, V.cup.line, [...V.here]).second], day: '2027-01-26', minutes: { wait: 25, next: 28 } };
    add('falta-finalista', 'Falta quien iba a jugar la final. El docente elige, sin nada marcado: esperar a Quasar (el martes 26) o que juegue Trébol, que jugó con ella la semifinal', V, 'host'); }
  A.here.add(QUASAR);
  const f = A.cup.final;
  pairs(A, { match: [{ white: f.white, black: f.black, res: 'w', cup: 'final', moves: FINAL, reason: 'mate' }], keep: A.cup.semis.flatMap((g) => [g.white, g.black]), minutes: R.LAST, cupMinutes: A.cup.minutes });
  add('te-toca-final', '«¡Juegas la Gran Final!» con Quasar: 10 minutos por persona', A, MAREA);
  add('ultima-partida', 'No va a la final: «Tu última partida: con… Luego, ¡a ver la final!»', A, BRISA);
  add('parejas-final-pizarra', 'La pizarra: con quién toca, con la Gran Final arriba y en grande', A, 'board');
  const fn = A.cup.final.n;
  play(A, { done: A.tables.filter((x) => x.n !== fn && x.n % 3).map((x) => x.n), at: { [fn]: 21 }, clocks: { [fn]: [431_000, 388_000] }, minutes: 7 });
  add('final-pizarra', 'La pizarra: el tablero de la Gran Final, en grande', A, 'board');
  add('mira-la-final', 'Ha acabado su última partida y mira la final', A, BRISA);
  addBoards('tablero-final', 'El tablero de la final, que es lo que mira todo el mundo al acabar', A, [fn]);
  { const V = copy(A); play(V, { done: [fn], minutes: 3 }); V.finale = { from: null, moves: '', over: true };
    add('final-acabada-pizarra', 'La final ha acabado antes que otras mesas: «La Gran Final ha terminado. ¡Enseguida la vemos!». No se dice quién ha ganado', V, 'board');
    add('final-ganada', 'Ha ganado la final y aún hay mesas jugando: «¡Has ganado la Gran Final! La Copa, en un momento»', V, MAREA); }
  close(A); ceremony(A);
  add('ceremonia-pizarra', 'La ceremonia: las cinco últimas jugadas de la final, el cuadro completo, la Copa y el podio: Copa, plata y dos bronces', A, 'board', { people: true });
  add('campeona', '«¡La Copa de Ajedrez es tuya!»', A, MAREA);
  add('plata', '«¡Medalla de plata! Has llegado a la Gran Final»', A, QUASAR);
  add('bronce-final', '«¡Medalla de bronce! Has llegado a semifinales», al acabar el torneo', A, BRISA);
  add('ha-jugado', 'Ha jugado y no tiene medalla: «¡Qué bien has jugado! La Copa es para Marea», con su premio de siempre', A, P(13));
  add('ceremonia-docente', 'El docente, en la ceremonia', A, 'host');
  CHECKS.final = { champion: A.champion, medals: A.medals, final: [f.white, f.black] };

  // ───────── 2. «faltas»: 4.º A, 9 personas (y una más el segundo día) ─────────
  const N2 = ['Nube', 'Pirata7', 'Luciérnaga', 'Bambú', 'Trueno', 'Miga', 'Pecas', 'Farol', 'Grillo'], people2 = N2.map((name, i) => ({ id: 201 + i, username: name, equipped: equipped(GENTE[(i * 5 + 2) % GENTE.length]) }));
  const B = torneo({ name: 'faltas', id: 47, code: 'QX4HN', kind: 'class', mode: 'days', title: '4.º A', minutes: 7, perDay: 2, lesson: 45, hostId: 8, people: people2, dates: ['2027-02-01', '2027-02-03', '2027-02-08'], seed: 'faltas', at: AT + 20 * 24 * HOUR });
  PEOPLE.faltas = people2;
  day(B, 0, ids(B)); pairs(B, { result: (g) => B.r.pick(['w', 'b', 'w', 'b', 'draw']) }); play(B, { done: 'all' }); close(B);
  pairs(B, { result: () => B.r.pick(['w', 'b']) }); play(B, { at: 30 });
  const open = B.tables[1], [S1, S2] = [open.white, open.black];
  B.host.flags = [];
  add('acabar-por-hoy', 'Suena el timbre en plena ronda 2: el docente va a dar a «Acabar por hoy» y elige guardar las partidas o que sean tablas', B, 'host', { people: true });
  close(B, { save: [open.n] }); B.phase = 'dayend'; B.endsAt = B.now + TIMINGS.dayendMs;
  add('guardada', 'Se acaba la clase a mitad de partida: «Vuestra partida se queda guardada. Seguís el miércoles 3. Con 3 minutos en cada reloj»', B, S1);
  add('guardada-pizarra', 'La pizarra al cerrar el día con una partida guardada', B, 'board');
  // día 2: alguien nuevo, dos faltas, y primero la partida a medias
  const table2 = closedTable(B), two = R.orderOf(ids(B), table2, closedLog(B), B.luck), FALTA = two.find((id) => table2.get(id).wins === 2 && ![S1, S2].includes(id)) ?? two.find((id) => ![S1, S2].includes(id)), OTRA = [...two].reverse().find((id) => ![S1, S2, FALTA].includes(id));
  const NUEVA = 210; B.people.push({ id: NUEVA, username: 'Cometa9', equipped: equipped(GENTE[6]) }); B.luck.set(NUEVA, 55); PEOPLE.faltas = B.people.map((p) => ({ ...p }));
  day(B, 1, ids(B).filter((id) => ![FALTA, OTRA].includes(id))); B.host.key = [FALTA]; B.host.today = { minutes: R.todayMinutes(2, 7, R.SAVED), resume: R.SAVED };
  add('espera-docente-con-guardada', 'El docente, el segundo día: ha llegado alguien nuevo (Cometa9), faltan dos y una puede llegar a semifinales (`host.key`); hoy, unos 41 minutos, con lo que quedó a medias', B, 'host', { people: true });
  add('llega-nueva', 'Llega nueva el segundo día: entra con medio punto por cada ronda que no estaba, y juega igual que el resto', B, NUEVA, { people: true });
  B.phase = 'resume'; B.endsAt = B.now + TIMINGS.resumeMs; const saved = B.log.find((l) => l.state === 'saved');
  B.tables = [{ n: saved.n, white: saved.white, black: saved.black, res: 'w', moves: saved.moves, reason: 'mate', cup: '', state: 'playing', plies: saved.plies + 4, bank: saved.bank.map((ms) => ms - 40_000), code: 'WC3GA', mins: 7 }];
  B.round = 2; B.closed = 1;       // la ronda 2 no está cerrada del todo: queda su partida guardada
  { const V = copy(B); V.closed = 2; add('sigue-la-guardada', 'Primero, las partidas a medias: quienes la juegan siguen su partida con 3 minutos en cada reloj', V, S1);
    add('sigue-la-guardada-pizarra', 'La pizarra: «Primero, las partidas a medias». Las demás personas, retos o mirar', V, 'board'); add('espera-la-guardada', 'No tiene nada a medias: mientras, retos o mirar', V, NUEVA); }
  B.closed = 2; Object.assign(saved, { won: 'w', state: 'done', plies: movesOf(saved.moves).length, reason: 'mate' }); B.mates += 1; B.tables = [];
  pairs(B, { result: (g) => (g.white === NUEVA ? 'w' : B.r.pick(['w', 'b'])) }); play(B, { done: 'all' }); close(B);
  // falta quien se ganó la semifinal
  const all2 = ids(B), want = R.seeds(all2, R.standing(all2, R.before(closedLog(B), 3), 3), R.before(closedLog(B), 3), B.luck, 3, 4), lack = want.seeds.filter((id) => !B.here.has(id));
  CHECKS.faltas = { want: want.seeds, lack, falta: FALTA };
  const present = all2.filter((id) => B.here.has(id)), sub = R.seeds(present, R.standing(all2, R.before(closedLog(B), 3), 3), R.before(closedLog(B), 3), B.luck, 3, 4), entra = sub.seeds.filter((id) => !want.seeds.includes(id));
  B.phase = 'between'; B.endsAt = null; B.host.missing = { what: 'semis', ids: lack, next: entra, day: '2027-02-08', minutes: { wait: R.finalDay({ lesson: 45, semis: 7 }).total, next: R.roundMinutes(7) } };
  add('falta-semifinalista', 'Falta quien iba a jugar una semifinal. El docente elige, sin nada marcado: esperar (el lunes 8, antes de la final: unos 38 minutos) o que juegue quien va después (hoy, unos 16 minutos más)', B, 'host');
  add('falta-semifinalista-pizarra', 'Mientras el docente decide, la pizarra no nombra a nadie: sigue en «¡Ronda 3 acabada!»', B, 'board');
  { const V = copy(B), other = want.seeds.find((id) => V.here.has(id)); V.here.delete(other); const now = all2.filter((id) => V.here.has(id)), s2 = R.seeds(now, R.standing(all2, R.before(closedLog(V), 3), 3), R.before(closedLog(V), 3), V.luck, 3, 4);
    V.host.missing = { ...V.host.missing, ids: want.seeds.filter((id) => !V.here.has(id)), next: s2.seeds.filter((id) => !want.seeds.includes(id)) };
    add('faltan-dos', 'Faltan dos personas de las semifinales: se pregunta una sola vez', V, 'host'); }
  // «Que juegue quien va después»: el orden se rehace con quienes están, y quien se ganó el sitio tiene su bronce
  B.host.missing = null; makeCup(B, { from: present }); for (const id of lack) B.missed.set(id, { what: 'semis', by: entra });
  add('cuadro-con-sustituta', 'El cuadro, con quien ha entrado en lugar de quien falta. No se dice quién es', B, 'board');
  pairs(B, { match: B.cup.semis.map((g, i) => ({ white: g.white, black: g.black, res: i ? 'b' : 'w', cup: 'semi' })) }); play(B, { done: [B.cup.semis[0].n], at: 26 });
  close(B, { save: [B.cup.semis[1].n] }); B.phase = 'dayend'; B.endsAt = B.now + TIMINGS.dayendMs;
  add('cuadro-una-guardada', 'El cuadro al cerrar el día: una semifinal acabada y la otra, guardada a medias', B, 'board');
  // día 3: vuelven quienes faltaron, y falta alguien de la semifinal guardada
  const G = B.cup.semis[1], AUSENTE = G.black;
  day(B, 2, ids(B).filter((id) => id !== AUSENTE)); B.host.key = [AUSENTE]; B.host.today = { minutes: R.finalDay({ lesson: 45, resume: 11 })?.total ?? 45, resume: 11 };
  add('vuelve', 'Vuelve quien faltó un día: «¡Qué bien que has vuelto! El miércoles no estabas, pero sigues en juego». En su lista, las rondas sin rival', B, OTRA);
  add('vuelve-perdio-su-sitio', 'Vuelve quien se ganó la semifinal y no pudo venir: «Te ganaste un sitio en semifinales. El miércoles no estabas, y jugó otra persona. ¡Medalla de bronce!» (`you.missed`)', B, FALTA);
  add('espera-docente-semifinal-a-medias', 'El docente, el tercer día: falta por llegar alguien de la semifinal guardada', B, 'host');
  B.phase = 'resume'; B.endsAt = null; B.host.missing = { what: 'resume', ids: [AUSENTE], next: [G.white], day: '2027-02-10', minutes: { wait: R.finalDay({ lesson: 45, resume: 11 }).total, next: R.finalDay({ lesson: 45 }).total } };
  add('falta-en-la-guardada', 'Una semifinal guardada a medias y falta alguien: esperar (el miércoles 10), o pasa quien está y hoy se juega la Gran Final', B, 'host');
  add('cuadro-falta-una', 'El cuadro con una semifinal a medias y sin una de las dos personas: se sigue viendo quiénes la juegan', B, 'board');
  { const V = copy(B); V.cup.semis[1].black = null; add('cuadro-con-hueco', 'El cuadro con un hueco: una casilla sin nadie (suelto: para ver cómo se pinta)', V, 'board');
    V.cup.semis[0].black = null; V.cup.semis[0].state = 'wait'; V.cup.semis[0].won = null; V.cup.final.ids = [null, null]; add('cuadro-con-dos-huecos', 'El cuadro con dos huecos (suelto)', V, 'board'); }

  // ───────── 3. «amigos»: 7 personas, con código, todo seguido: solo la Gran Final ─────────
  const N3 = ['Pulpo_Azul', 'Tiza', 'Menta', 'Rayuela', 'Zorro8', 'Lupa', 'Boina'], people3 = N3.map((name, i) => ({ id: 301 + i, username: name, equipped: equipped(GENTE[(i * 3 + 1) % GENTE.length]) }));
  const C = torneo({ name: 'amigos', id: 52, code: 'ZB9PD', kind: 'friends', mode: 'today', title: '', minutes: 5, hostId: 301, people: people3, dates: [], seed: 'amigos', at: AT + 40 * 24 * HOUR });
  PEOPLE.amigos = people3;
  day(C, 0, ids(C).slice(0, 5)); C.host.today = { minutes: R.proposal(7).total, resume: 0 };
  add('amigos-espera', 'Con amigos: la espera, con el código. Quien lo ha creado también juega: recibe `you` y `host`', C, 301, { people: true });
  add('amigos-espera-otra', 'Con amigos: la espera, vista por quien ha entrado con el código', C, 303, { people: true });
  C.here = new Set(ids(C));
  for (let k = 0; k < 3; k++) { pairs(C, { result: () => C.r.pick(['w', 'b', 'w', 'b', 'draw']), keep: [] }); if (k === 1) { play(C, { at: 18 }); add('amigos-ronda', 'Con amigos, en plena ronda 2: quien lo lleva juega su partida', C, 301); } play(C, { done: 'all' }); close(C);
    if (k === 0) { const V = copy(C); V.paused = { by: 'host' }; V.endsAt = null; add('amigos-pausa', 'Con amigos solo se puede pausar entre rondas', V, 302); } }
  makeCup(C);      // sin pizarra conectada no hay `reveal`: va todo desde el principio y las caras vuelan en cada portátil
  add('cuadro-solo', 'Con 7 personas o menos no hay semifinales: el cuadro es solo la Gran Final (`cup.semis: null`)', C, 302);
  const fc = C.cup.final; makeFinal(C);
  pairs(C, { match: [{ white: fc.white, black: fc.black, res: 'draw', cup: 'final' }], minutes: R.LAST, cupMinutes: C.minutes }); play(C, { at: 22 });
  add('amigos-final', 'Con amigos: la Gran Final en juego, y las demás mesas', C, fc.white);
  { const V = copy(C), x = V.tables.find((t) => t.cup === 'final'); play(V, { done: [x.n], minutes: 3 });
    add('final-cortita-anuncio', 'La final ha acabado en tablas: «¡Empate! Otra partida cortita». Si vuelven a empatar, la Copa es para quien llegó por delante', V, fc.black); }
  { const x = C.tables.find((t) => t.cup === 'final'); play(C, { done: 'all' }); C.cup.final.short = 'b'; C.cup.final.leg = 2; settleCup(C); close(C); C.log.push({ round: C.closed, n: 100 + x.n, white: x.black, black: x.white, won: 'b', moves: JUEGOS[26], reason: 'mate', cup: 'short', state: 'done', plies: 40 }); }
  ceremony(C);
  add('amigos-copa', 'Con amigos, la ceremonia: la final acabó en tablas y se decidió en la cortita. Un solo bronce, para quien va tercera', C, C.champion, { people: true });
  CHECKS.amigos = { champion: C.champion, medals: C.medals, first: fc.first, white: fc.white };
  return { EXAMPLES, BOARDS, INFO, PEOPLE, CHECKS };
}

/** El archivo, tal como se escribe. */
export function fileText({ EXAMPLES, BOARDS, INFO, PEOPLE }) {
  const lines = (all) => Object.entries(all).map(([name, msg]) => `  // ${INFO[name].about}\n  ${JSON.stringify(name)}: ${JSON.stringify(msg)},`).join('\n');
  return `// «Clásicos» · AJEDREZ · TORNEO · ${Object.keys(EXAMPLES).length} MENSAJES DE EJEMPLO: un \`ct_state\` por momento y por papel, y ${Object.keys(BOARDS).length} \`ct_boards\` (docs/TORNEO-AJEDREZ.md §8.2 y §8.3).
//
// HECHO A MÁQUINA: tests/torneo-ajedrez-ejemplos-kit.js juega tres torneos con las reglas de verdad y saca de cada momento lo que recibiría cada cual.
// No se tocan a mano. Son el acuerdo entre quien hace el torneo y quien hace las pantallas: su forma exacta está en tests/torneo-ajedrez-forma.js, y
// tests/unit/torneo-ajedrez-contrato.test.js vigila que cuadren. Se rehacen con  node tests/torneo-ajedrez-ejemplos-kit.js --escribir
//
//   import { EXAMPLES, BOARDS, INFO, PEOPLE, peopleOf } from '/dev/torneo-ajedrez-ejemplos.js';
//   EXAMPLES['juega']        el \`ct_state\` que recibe esa conexión          INFO['juega']  { about, role: 'player' | 'board' | 'host', tour }
//   BOARDS['tableros-ronda'] un \`ct_boards\`
//   peopleOf(msg)            la gente de ese torneo: \`people\` solo viaja cuando cambia, y la pantalla conserva la suya
// Tres torneos distintos: «muestras» (3.º B, 19 personas, por jornadas, nadie falta: el de las pantallas aprobadas), «faltas» (4.º A, 9 personas y una
// más: faltas, altas, una partida guardada y una semifinal a medias) y «amigos» (7 personas, con código, todo seguido: solo la Gran Final).
// Las horas son de mentira: para que corra un reloj, súmale a todas (serverTime, phaseEndsAt, until) lo que haya entre \`serverTime\` y Date.now().
export const EXAMPLES = {
${lines(EXAMPLES)}
};
export const BOARDS = {
${lines(BOARDS)}
};
export const INFO = ${JSON.stringify(INFO)};
export const PEOPLE = ${JSON.stringify(PEOPLE)};
const TOURS = { 31: 'muestras', 47: 'faltas', 52: 'amigos' };
export const peopleOf = (msg) => msg.people ?? PEOPLE[TOURS[msg.tour.id]];
`;
}
export const FILE = fileURLToPath(new URL('../public/dev/torneo-ajedrez-ejemplos.js', import.meta.url));
if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--escribir')) { const all = build(); writeFileSync(FILE, fileText(all)); console.log(`${Object.keys(all.EXAMPLES).length} ct_state y ${Object.keys(all.BOARDS).length} ct_boards en ${FILE}`); }
