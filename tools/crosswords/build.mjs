#!/usr/bin/env node
// Monta los crucigramas con los bancos de palabras (docs/CRUCIGRAMAS.md §4 y §6.1): los 240 de los mapas, los diarios y la
// reserva para jugar en línea. Mismo banco, mismo resultado, letra a letra: el azar sale de una semilla fija.
//
//   node tools/crosswords/build.mjs                      lee content/crosswords/*.json y escribe content/crosswords.puzzles.json
//   node tools/crosswords/build.mjs --bancos <carpeta> --salida <archivo>     lo mismo con otros sitios
//   node tools/crosswords/build.mjs --comprobar          no escribe: dice si lo que hay está bien y es lo que sale de los bancos
//   node tools/crosswords/build.mjs --ver pirata-07      pinta uno (o varios) con su solución; «g-pirata», el gigante
//   node tools/crosswords/build.mjs --mapa castillo [--salida <carpeta>]      monta SOLO ese mapa nuevo y pinta sus veinte; no toca content/. Con
//                                                        --salida deja allí castillo.json: { "puzzles": […], "giant": {…} }, lo mismo que saldrá al montarlo todo
//
// Lo montado solo nombra palabras («esta, por esta letra»). Las pistas, las curiosidades y las frases se leen del banco al
// arrancar, así que corregir un texto NO cambia ningún tablero ni obliga a montar de nuevo; poner, quitar o cambiar de `z`
// una palabra, sí. El archivo lleva las soluciones: vive en content/, que nunca se sirve.
// Los gigantes (§13) van aparte, en crosswords.giants.json junto al otro: montarlos no toca nada de lo demás.
// Los mapas nuevos (§14), cada uno por su lado: sin compartir azar ni palabras con nadie. Los que no tienen banco se saltan, y los doce
// primeros, los diarios de antes de BUILD.dailyAgain y la reserva en línea salen igual estén o no.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createRng } from '../../server/lib/rng.js';
import { addDays, dayDiff, weekdayOf } from '../../server/lib/dates.js';
import { CROSSWORDS, CROSSWORD_MAP_IDS, boardLayout, boardText, mapPuzzleId, dailyPuzzleId } from '../../shared/crosswords.js';
import { buildGiant, buildGiants, checkGiant, drawGiant, stringifyGiants } from './especiales.mjs';
import { FIRST_MAPS, NEW_MAPS, readBanks, checkBank, isOfTheme, sameFamily, saidIn, says } from './bank.mjs';

export const PUZZLES_VERSION = 1;
const SEED = 'crucigramas:1';
const NEVER = 1e6;                    // coste de lo que no puede ser

export const BUILD = Object.freeze({
  dailyStart: '2026-12-01',           // primer día con diario; al acabarse, se vuelve a empezar (el servidor lo hace solo)
  dailyDays: 400,
  onlinePerLevel: 60,
  dailyGap: 60,                       // días que tarda como mínimo en volver una palabra al diario
  dailyAgain: '2027-02-01',           // desde ese día, con TODOS los mapas nuevos montados, el diario se hace con los veinte bancos; antes no cambia nada
});
/**
 * El diario desde BUILD.dailyAgain. `gaps`: días sin que vuelva una palabra que se intentan, de más a menos (se coge el primero que sale) ·
 * `maps`: entre cuántos mundos se elige cada día · `rest`: días que descansa un mundo, si se puede · `tries`: secretas que se prueban de cada uno ·
 * `z`, `use` e `inMap`: lo que cuesta de más una palabra por su edad, por cada vez que ya ha salido y por estar en algún mapa. Con más días de espera
 * habría que tirar de las difíciles (z 3), y el diario lo juegan todos: así salen menos que cuando eran doce mundos.
 */
const WIDE = Object.freeze({ gaps: [170, 160, 150, 140, 135, 130, 125, 121, 85], maps: 13, rest: 6, tries: 30, z: [0, 2, 30], use: 3, inMap: 2 });

/**
 * Las cuatro zonas de un mapa. `secret`: letras de la secreta de sus cinco crucigramas (es decir, filas) · `words` y `max`: letras
 * de sus palabras, las que se buscan y el tope · `z`: lo que cuesta de más una palabra de cada edad (NEVER = no sale) · `mix`: la edad
 * que se busca en cada fila, por turno: así las palabras difíciles entran poco a poco y no todas de golpe en la última zona ·
 * `themed`: palabras de cada crucigrama que tienen que ser del tema del mapa (isOfTheme); en las otras dos zonas ya lo son casi todas.
 */
const ZONES = Object.freeze([
  { secret: [4, 4, 5, 5, 5], words: [3, 6], max: 7, z: [0, 2, NEVER], mix: [1], secretZ: 1, themed: 3 },
  { secret: [5, 5, 6, 6, 6], words: [4, 7], max: 8, z: [0, 0, 20], mix: [1, 1, 2, 1], secretZ: 1, themed: 3 },
  { secret: [6, 6, 7, 7, 7], words: [4, 9], max: 10, z: [0, 0, 0], mix: [2, 1, 2, 3, 2, 2], secretZ: 2 },
  { secret: [7, 7, 8, 8, 9], words: [5, 10], max: 10, z: [0, 0, 0], mix: [3, 2, 3, 2, 3, 1, 3], secretZ: 3 },
]);
/** Diario, de lunes a domingo: filas. Lo juegan todos, así que casi todo es z 1 y 2. */
const DAILY_ROWS = Object.freeze([5, 5, 6, 6, 6, 7, 8]);
const DAILY = Object.freeze({ words: [3, 8], max: 9, z: [0, 3, 14] });
/** En línea, por nivel (1.º-2.º, 3.º-4.º, 5.º-6.º). */
const ONLINE = Object.freeze({
  1: { rows: [5, 5, 6], words: [3, 6], max: 7, z: [0, 9, NEVER] },
  2: { rows: [6, 6, 7], words: [4, 8], max: 9, z: [2, 0, 9] },
  3: { rows: [7, 7, 8], words: [5, 10], max: 10, z: [14, 1, 0] },
});

/** Reparto óptimo (algoritmo húngaro): a cada fila, una columna distinta con el menor coste total. filas ≤ columnas. */
export function assign(cost) {
  const n = cost.length, m = cost[0]?.length ?? 0;
  if (n > m) return null;
  const u = new Array(n + 1).fill(0), v = new Array(m + 1).fill(0), match = new Array(m + 1).fill(0), way = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i += 1) {
    match[0] = i;
    let j0 = 0;
    const min = new Array(m + 1).fill(Infinity), used = new Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = match[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j += 1) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < min[j]) { min[j] = cur; way[j] = j0; }
        if (min[j] < delta) { delta = min[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j += 1) if (used[j]) { u[match[j]] += delta; v[j] -= delta; } else min[j] -= delta;
      j0 = j1;
    } while (match[j0] !== 0);
    do { const j1 = way[j0]; match[j0] = match[j1]; j0 = j1; } while (j0);
  }
  const out = new Array(n);
  for (let j = 1; j <= m; j += 1) if (match[j]) out[match[j] - 1] = j - 1;
  return out;
}

const entryOf = (map) => (q) => ({ map, w: q.w, key: boardText(q.w), z: q.z, img: Boolean(q.img), theme: isOfTheme(map, q.w), said: saidIn(q) });
/** ¿No pueden ir en el mismo tablero? Son de la misma familia, o la pista de una dice la otra. */
const spoil = (a, b) => sameFamily(a.key, b.key) || says(a.said, b.key) || says(b.said, a.key);
/** Sitios de la palabra donde esa letra puede caer en la columna secreta sin que el tablero se salga. */
const spots = (key, letter) => [...key].flatMap((c, i) => (c === letter && i <= CROSSWORDS.maxSide && key.length - 1 - i <= CROSSWORDS.maxSide ? [i] : []));

/** Lo que cuesta poner esa palabra en una fila con esa letra, según lo que pide el grupo. */
function rowCost(word, letter, rule, turn = 0) {
  const { length } = word.key;
  if (length > rule.max || !word.key.includes(letter) || !spots(word.key, letter).length) return NEVER;
  const [lo, hi] = rule.words;
  const wanted = rule.mix ? 5 * Math.abs(word.z - rule.mix[turn % rule.mix.length]) : 0;
  return rule.z[word.z - 1] + wanted + 4 * Math.max(0, lo - length, length - hi);
}

/**
 * Rellena a la vez las filas de uno o varios crucigramas: ninguna palabra dos veces y ninguna que destripe a otra del mismo tablero.
 * @param {Array<{ secret: string, rule: object, extra?: (word: object) => number, themed?: Set<number> }>} boards themed: filas que tienen que
 *   llevar una palabra del tema @returns {Array<Array<object>> | null}
 */
function fill(boards, words, rng) {
  const rows = boards.flatMap((board, b) => [...board.secret].map((letter, r) => ({ b, letter, ...board, themed: board.themed?.has(r) ?? false })));
  const cost = rows.map((row, i) => words.map((word) => {
    const base = rowCost(word, row.letter, row.rule, i);
    if (base >= NEVER || (row.themed && !word.theme) || sameFamily(word.key, row.secret) || says(word.said, row.secret)) return NEVER;
    return base + (row.extra?.(word) ?? 0) + rng() * 2;
  }));
  for (let round = 0; round < 60; round += 1) {
    const got = assign(cost);
    if (!got || got.some((j, i) => cost[i][j] >= NEVER)) return null;
    let clash = false;
    rows.forEach((row, i) => {
      const k = rows.findIndex((other, o) => o < i && other.b === row.b && spoil(words[got[o]], words[got[i]]));
      if (k >= 0) { cost[i][got[i]] = NEVER; clash = true; }
    });
    if (clash) continue;
    const out = boards.map(() => []);
    rows.forEach((row, i) => { const word = words[got[i]]; out[row.b].push({ ...word, at: rng.pick(spots(word.key, row.letter)) }); });
    return out;
  }
  return null;
}

/** Como se guarda: secreta, mapa y filas [palabra, letra que cae en la columna, mapa si es otro]. */
const pack = (secret, rows) => ({ m: secret.map, s: secret.w, r: rows.map((row) => (row.map === secret.map ? [row.w, row.at] : [row.w, row.at, row.map])) });

/** Las `n` filas de ese crucigrama que llevarán una palabra del tema: las de las letras que más palabras del tema tienen. */
function themedRows(secret, rule, words) {
  const fit = [...secret].map((letter, r) => [r, words.filter((w) => w.theme && rowCost(w, letter, rule) < NEVER).length]);
  return new Set(fit.sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, rule.themed).map(([r]) => r));
}

/** @param {Map<string, number>} seen veces que ha salido cada palabra en los mapas anteriores: mejor que no se repitan las de siempre */
function buildMap(id, bank, seen) {
  const rng = createRng(`${SEED}:mapa:${id}`);
  const words = bank.words.map(entryOf(id)), hasTheme = words.some((word) => word.theme);      // los bancos de prueba no tienen
  const slots = ZONES.flatMap((zone, i) => zone.secret.map((length) => ({ zone, i, length })));
  const banned = new Set();
  for (let round = 0; round < 40; round += 1) {
    const pool = bank.secrets.map(entryOf(id)).filter((s) => !banned.has(s.key));
    if (pool.length < slots.length) break;
    const pickedFor = assign(slots.map((slot) => pool.map((s) => 10 * Math.abs(s.key.length - slot.length) + 3 * Math.abs(s.z - slot.zone.secretZ) + rng() * 2)));
    // de menos a más: dentro del mapa, las secretas van por longitud; a igual longitud, por edad
    const secrets = pickedFor.map((j) => pool[j]).sort((a, b) => a.key.length - b.key.length || a.z - b.z || (a.key < b.key ? -1 : 1));
    const boards = secrets.map((s, k) => {
      const { zone, i } = slots[k], themed = hasTheme && zone.themed ? themedRows(s.key, zone, words) : null;
      return { secret: s.key, rule: zone, themed, extra: (word) => (i === 0 && word.img ? -1.5 : 0) - (themed && word.theme ? 2 : 0) + 3 * (seen.get(word.key) ?? 0) };
    });
    const rows = fill(boards, words, rng);
    if (rows) {
      for (const word of rows.flat()) seen.set(word.key, (seen.get(word.key) ?? 0) + 1);
      return secrets.map((s, k) => pack(s, rows[k]));
    }
    // no cabe: fuera la secreta con la letra más difícil de colocar, y otra vez
    const count = (letter) => words.filter((w) => spots(w.key, letter).length).length;
    const need = {};
    for (const s of secrets) for (const c of s.key) need[c] = (need[c] ?? 0) + 1;
    const worst = secrets.map((s) => [Math.max(...[...s.key].map((c) => need[c] / Math.max(0.1, count(c)))), s.key]).sort((a, b) => b[0] - a[0])[0];
    banned.add(worst[1]);
  }
  throw new Error(`${id}: con sus palabras no salen los ${CROSSWORDS.perMap} crucigramas (faltan palabras con las letras de sus secretas)`);
}

/**
 * Lo que ya usan los mapas y no puede salir en un diario ni en línea, para no destriparlos: sus secretas y sus filas. Una palabra
 * puede estar en varios bancos con pistas distintas, así que de una fila se aparta esa entrada (mapa y palabra); la misma palabra con
 * la pista de otro banco sí vale.
 */
const entryKey = (map, w) => `${map}|${boardText(w)}`;
function usedByMaps(maps) {
  const secrets = new Set(), entries = new Set();
  for (const [id, list] of Object.entries(maps)) for (const p of list) { secrets.add(boardText(p.s)); for (const [w] of p.r) entries.add(entryKey(id, w)); }
  return (map, w) => secrets.has(boardText(w)) || entries.has(entryKey(map, w));
}

/** Palabras y secretas libres. */
function freeWords(banks, maps) {
  const used = usedByMaps(maps), ids = Object.keys(banks);
  const free = (list, extra) => ids.flatMap((id) => banks[id][list].map((q) => ({ ...entryOf(id)(q), ...extra })).filter((entry) => !used(id, entry.w)));
  return { words: free('words'), secrets: free('secrets', { own: true }) };
}

/** Uno suelto: secreta sin usar del mapa del día (mejor de las suyas) y filas de ese mapa, con alguna de otro si hace falta. */
function buildOne({ map, length, rule, words, secrets, taken, cost, rng, tries = 12 }) {
  const pool = rng.shuffle([...secrets, ...words].filter((s) => s.map === map && !taken.has(s.key) && s.key.length >= CROSSWORDS.secretMin && s.key.length <= CROSSWORDS.secretMax && s.z < 3 && cost(s) < NEVER))
    .sort((a, b) => Math.abs(a.key.length - length) - Math.abs(b.key.length - length) || Number(Boolean(b.own)) - Number(Boolean(a.own)));
  for (const secret of pool.slice(0, tries)) {
    const rows = fill([{ secret: secret.key, rule, extra: (word) => cost(word) + (word.map === map ? 0 : 7) }], words.filter((w) => w.key !== secret.key), rng);
    if (rows) return { secret, rows: rows[0] };
  }
  return null;
}

function buildDaily(free, ids, opts) {
  const rng = createRng(`${SEED}:diario`);
  const last = new Map(), uses = new Map(), taken = new Set(), out = [];
  let turn = [];
  for (let i = 0; i < opts.dailyDays; i += 1) {
    if (!turn.length) { do turn = rng.shuffle(ids); while (ids.length > 2 && turn[0] === out.at(-1)?.m); }
    const cost = (word) => (i - (last.get(word.key) ?? -Infinity) < opts.dailyGap ? NEVER : 5 * (uses.get(word.key) ?? 0));
    const wanted = turn.shift(), length = dailyLength(opts, i);
    let one = null;
    for (const map of [wanted, ...ids.filter((id) => id !== wanted && id !== out.at(-1)?.m)]) {
      one = buildOne({ map, length, rule: DAILY, ...free, taken, cost, rng });
      if (one) break;
    }
    if (!one) throw new Error(`diario ${addDays(opts.dailyStart, i)}: no quedan palabras libres`);
    taken.add(one.secret.key);
    for (const w of [one.secret, ...one.rows]) { last.set(w.key, i); uses.set(w.key, (uses.get(w.key) ?? 0) + 1); }
    out.push(pack(one.secret, one.rows));
  }
  return out;
}
const dailyLength = (opts, i) => DAILY_ROWS[(weekdayOf(addDays(opts.dailyStart, i)) + 6) % 7];

/**
 * El diario con los veinte mundos: los días de `list` de antes de `from`, tal cual, y detrás otros nuevos. Cada palabra tarda en volver
 * lo más que se puede (WIDE.gaps), contando también las veces de antes, y cada día le toca a uno de los mundos que menos han salido.
 * @param {Set<string>} inMaps palabras que están en algún mapa: con la pista de otro banco valen, pero mejor las que no
 */
function buildWideDaily({ list, from, free, ids, inMaps }, opts) {
  const rng = createRng(`${SEED}:diario:${opts.dailyAgain}`);
  const last = new Map(), uses = new Map(), taken = new Set(), turns = new Map(ids.map((id) => [id, 0])), out = [];
  const put = (p) => {
    const i = out.push(p) - 1;
    taken.add(boardText(p.s));
    for (const key of [p.s, ...p.r.map(([w]) => w)].map(boardText)) { last.set(key, i); uses.set(key, (uses.get(key) ?? 0) + 1); }
  };
  list.slice(0, from).forEach(put);
  for (let i = from; i < opts.dailyDays; i += 1) {
    const recent = new Set(out.slice(-WIDE.rest).map((p) => p.m)), length = dailyLength(opts, i);
    const order = rng.shuffle(ids).sort((a, b) => Number(recent.has(a)) - Number(recent.has(b)) || turns.get(a) - turns.get(b)).filter((id) => id !== out.at(-1)?.m);
    let one = null;
    for (const [gap, maps] of [...WIDE.gaps.map((gap) => [gap, order.slice(0, WIDE.maps)]), [opts.dailyGap, order]]) {
      const cost = (word) => (i - (last.get(word.key) ?? -Infinity) < gap ? NEVER : WIDE.use * (uses.get(word.key) ?? 0) + (inMaps.has(word.key) ? WIDE.inMap : 0));
      for (const map of maps) { one = buildOne({ map, length, rule: { ...DAILY, z: WIDE.z }, ...free, taken, cost, rng, tries: WIDE.tries }); if (one) break; }
      if (one) break;
    }
    if (!one) throw new Error(`diario ${addDays(opts.dailyStart, i)}: no quedan palabras libres`);
    turns.set(one.secret.map, turns.get(one.secret.map) + 1);
    put(pack(one.secret, one.rows));
  }
  return out;
}

function buildOnline(free, ids, opts) {
  const out = {}, taken = new Set();
  for (const level of [1, 2, 3]) {
    const rng = createRng(`${SEED}:online:${level}`), uses = new Map(), rule = ONLINE[level];
    out[level] = [];
    for (let i = 0; i < opts.onlinePerLevel; i += 1) {
      let one = null;
      for (let k = 0; k < ids.length && !one; k += 1) {
        one = buildOne({ map: ids[(i + k) % ids.length], length: rule.rows[i % rule.rows.length], rule, ...free, taken, cost: (word) => 12 * (uses.get(word.key) ?? 0), rng });
      }
      if (!one) throw new Error(`en línea, nivel ${level}: no quedan palabras libres`);
      taken.add(one.secret.key);
      for (const w of one.rows) uses.set(w.key, (uses.get(w.key) ?? 0) + 1);
      out[level].push(pack(one.secret, one.rows));
    }
  }
  return out;
}

/**
 * Monta todo. @param {Record<string, object>} banks por id (readBanks) @param {Partial<typeof BUILD>} [options]
 * @returns {{ version: number, daily: { start: string, list: object[] }, maps: Record<string, object[]>, online: Record<1|2|3, object[]> }}
 */
export function buildPuzzles(banks, options = {}) {
  const opts = { ...BUILD, ...options };
  const ids = FIRST_MAPS.filter((id) => banks[id]), added = NEW_MAPS.filter((id) => banks[id]);
  const seen = new Map();
  const maps = Object.fromEntries(ids.map((id) => [id, buildMap(id, banks[id], seen)]));
  const old = Object.fromEntries(ids.map((id) => [id, banks[id]])), free = freeWords(old, maps);      // lo de siempre, solo con los doce primeros
  let list = buildDaily(free, ids, opts);
  const online = buildOnline(free, ids, opts);
  for (const id of added) maps[id] = buildNewMap(id, banks[id]);
  const from = dayDiff(opts.dailyStart, opts.dailyAgain);
  if (added.length === NEW_MAPS.length && ids.length === FIRST_MAPS.length && from > 0 && from < list.length) {
    const inMaps = new Set(Object.values(maps).flat().flatMap((p) => p.r.map(([w]) => boardText(w))));
    list = buildWideDaily({ list, from, free: freeWords(banks, maps), ids: [...ids, ...added], inMaps }, opts);
  }
  return { version: PUZZLES_VERSION, daily: { start: opts.dailyStart, list }, maps, online };
}
/** Los veinte de un mapa nuevo. Solo dependen de su banco: montarlo suelto o con los demás da lo mismo. */
export const buildNewMap = (id, bank) => buildMap(id, bank, new Map());

/**
 * Comprueba lo montado contra los bancos, sin fiarse de quien lo montó. `onlyMaps`: solo se le pasan mapas (build.mjs --mapa).
 * @returns {{ errors: string[], info: object }}
 */
export function checkPuzzles(banks, puzzles, { dailyGap = BUILD.dailyGap, full = true, onlyMaps = false } = {}) {
  const errors = [], E = (id, m) => errors.push(`${id}: ${m}`);
  const known = new Map(Object.entries(banks).map(([id, bank]) => [id, { words: new Map(bank.words.map((q) => [q.w, q])), secrets: new Map(bank.secrets.map((s) => [s.w, s])) }]));
  const hasTheme = (map) => banks[map]?.words.some((q) => isOfTheme(map, q.w)) ?? false;
  const board = (id, p, rule) => {
    const secret = boardText(p.s), home = known.get(p.m);
    if (!home?.secrets.has(p.s) && !home?.words.has(p.s)) E(id, `la secreta «${p.s}» no está en el banco «${p.m}»`);
    if (secret.length < CROSSWORDS.secretMin || secret.length > CROSSWORDS.secretMax) E(id, `secreta de ${secret.length} letras`);
    if (p.r.length !== secret.length) { E(id, `${p.r.length} filas para «${p.s}»`); return []; }
    const rows = p.r.map(([w, at, map = p.m], i) => {
      const key = boardText(w), q = known.get(map)?.words.get(w);
      if (!q) E(id, `«${w}» no está en el banco «${map}»`);
      if (key[at] !== secret[i]) E(id, `«${w}» no tiene «${secret[i]}» en la letra ${at + 1}`);
      const said = q ? saidIn(q) : new Set();
      if (key === secret || sameFamily(key, secret) || says(said, secret)) E(id, `«${w}» destripa la secreta`);
      if (q && rule.z[q.z - 1] >= NEVER) E(id, `«${w}» es de z ${q.z}`);
      if (key.length > rule.max) E(id, `«${w}» tiene ${key.length} letras`);
      return { key, at, z: q?.z ?? 0, len: key.length, map, theme: isOfTheme(map, w), said };
    });
    rows.forEach((row, i) => { const other = rows.find((r, o) => o < i && spoil(r, row)); if (other) E(id, `«${row.key}» y «${other.key}» se destripan: misma familia, o la pista de una dice la otra`); });
    const themed = rows.filter((row) => row.theme).length;
    if (rule.themed && themed < rule.themed && hasTheme(p.m)) E(id, `solo ${themed} de sus palabras son del tema (hacen falta ${rule.themed})`);
    if (boardLayout(rows).cols > CROSSWORDS.maxCols) E(id, `ocupa ${boardLayout(rows).cols} columnas`);
    return rows;
  };
  const share = (rows, z) => Math.round((100 * rows.filter((r) => r.z === z).length) / Math.max(1, rows.length));
  const summary = (rows) => ({ filas: rows.length, letras: Number((rows.reduce((n, r) => n + r.len, 0) / Math.max(1, rows.length)).toFixed(1)), z: [1, 2, 3].map((z) => `${share(rows, z)}%`).join(' ') });

  const zones = [[], [], [], []];
  for (const [map, list] of Object.entries(puzzles.maps)) {
    if (list.length !== CROSSWORDS.perMap) E(map, `tiene ${list.length} crucigramas`);
    const words = new Set(), secrets = new Set();
    let before = 0;
    list.forEach((p, i) => {
      const id = mapPuzzleId(map, i + 1), z = Math.floor(i / CROSSWORDS.perZone);
      if (p.m !== map || p.r.some((row) => row[2])) E(id, 'usa palabras de otro mapa');
      if (boardText(p.s).length < before) E(id, 'es más corto que el anterior');
      before = boardText(p.s).length;
      if (secrets.has(p.s)) E(id, `repite la secreta «${p.s}»`);
      secrets.add(p.s);
      for (const row of board(id, p, ZONES[z])) {
        if (words.has(row.key)) E(id, `«${row.key}» ya sale en este mapa`);
        words.add(row.key); zones[z].push(row);
      }
    });
    for (const s of secrets) if (words.has(boardText(s))) E(map, `«${s}» es fila y secreta`);
  }
  if (full && share(zones[0], 1) < 75) E('zona 1', `solo el ${share(zones[0], 1)}% de sus palabras son de z 1`);

  const used = usedByMaps(puzzles.maps);
  const last = new Map(), secrets = new Set(), daily = [];
  puzzles.daily.list.forEach((p, i) => {
    const id = dailyPuzzleId(addDays(puzzles.daily.start, i));
    const rows = board(id, p, DAILY);
    for (const row of [{ key: p.s, map: p.m }, ...rows]) if (used(row.map, row.key)) E(id, `«${row.key}» sale en un mapa`);
    daily.push(...rows);
    if (secrets.has(boardText(p.s))) E(id, `repite la secreta «${p.s}»`);
    secrets.add(boardText(p.s));
    for (const key of [boardText(p.s), ...rows.map((r) => r.key)]) {
      if (i - (last.get(key) ?? -Infinity) < dailyGap) E(id, `«${key}» salió hace ${i - last.get(key)} días`);
      last.set(key, i);
    }
  });
  if (full && !onlyMaps && puzzles.daily.list.length < 366) E('diario', `solo hay ${puzzles.daily.list.length} días`);
  const online = {};
  for (const level of [1, 2, 3]) {
    online[level] = (puzzles.online[level] ?? []).flatMap((p, i) => {
      const id = `o-${level}-${String(i + 1).padStart(3, '0')}`;
      for (const [w, , map = p.m] of [[p.s], ...p.r]) if (used(map, w)) E(id, `«${w}» sale en un mapa`);
      return board(id, p, ONLINE[level]);
    });
    if (!online[level].length && !onlyMaps) E(`en línea, nivel ${level}`, 'no hay ninguno');
  }
  if (full && !onlyMaps) for (const id of FIRST_MAPS) if (!puzzles.maps[id]) E(id, 'falta: es uno de los doce primeros');
  const inMaps = Object.values(puzzles.maps).flat().flatMap((p) => p.r.map(([w]) => boardText(w)));
  const other = puzzles.daily.list.reduce((n, p) => n + p.r.filter((row) => row[2]).length, 0);
  return { errors, info: {
    mapas: Object.keys(puzzles.maps).length, palabrasDeMapas: new Set(inMaps).size, zonas: zones.map((rows, i) => ({ ...summary(rows), ...(ZONES[i].themed && { delTema: `${Math.round((100 * rows.filter((r) => r.theme).length) / Math.max(1, rows.length))}%` }) })),
    diario: { dias: puzzles.daily.list.length, hasta: puzzles.daily.list.length ? addDays(puzzles.daily.start, puzzles.daily.list.length - 1) : null, ...summary(daily), palabras: new Set(daily.map((r) => r.key)).size, deOtroMapa: `${Math.round((100 * other) / Math.max(1, daily.length))}%` },
    enLinea: Object.fromEntries(Object.entries(online).map(([level, rows]) => [level, { crucigramas: puzzles.online[level].length, ...summary(rows) }])),
  } };
}

/** De esos bancos, los de los doce primeros y los de los mapas nuevos que ya están montados: los demás son un trabajo a medias. */
export const mountedBanks = (banks, puzzles) => Object.fromEntries(Object.entries(banks).filter(([id]) => FIRST_MAPS.includes(id) || puzzles.maps[id]));

/** El archivo: un crucigrama por línea, para que se vea qué cambia. */
export function stringify(puzzles) {
  const list = (items) => `[\n${items.map((p) => JSON.stringify(p)).join(',\n')}\n]`;
  const group = (of) => `{\n${Object.entries(of).map(([id, items]) => `${JSON.stringify(id)}: ${list(items)}`).join(',\n')}\n}`;
  return `{ "version": ${puzzles.version},\n"daily": { "start": ${JSON.stringify(puzzles.daily.start)}, "list": ${list(puzzles.daily.list)} },\n"maps": ${group(puzzles.maps)},\n"online": ${group(puzzles.online)} }\n`;
}

/** Pinta un crucigrama con su solución. */
export function draw(p) {
  const layout = boardLayout(p.r.map(([w, at]) => ({ at, len: boardText(w).length })));
  return [`${p.s} (${p.m})`, ...p.r.map(([w, at, map], i) => {
    const key = boardText(w);
    return `  ${' '.repeat(layout.starts[i] * 2)}${[...key].map((c, k) => (k === at ? `[${c}]` : ` ${c}`)).join('').replaceAll('] ', ']')}   ${w}${map ? ` · ${map}` : ''}`;
  })].join('\n');
}

function findPuzzle(puzzles, id) {
  const day = /^d-(.+)$/.exec(id), online = /^o-(\d)-(\d+)$/.exec(id), map = /^([a-z]+)-(\d+)$/.exec(id);
  if (day) return puzzles.daily.list[dayDiff(puzzles.daily.start, day[1])];
  return online ? puzzles.online[online[1]]?.[online[2] - 1] : puzzles.maps[map?.[1]]?.[map?.[2] - 1];
}

/** `--mapa castillo`: solo ese, sin leer ni escribir nada de los demás. */
function buildOneMap(id, dir, out) {
  if (!NEW_MAPS.includes(id)) { console.error(`--mapa es para los mapas nuevos: ${NEW_MAPS.join(', ')}`); return 2; }
  const bank = readBanks(dir, [id]).banks[id];
  if (!bank) { console.error(`${join(dir, `${id}.json`)} no existe o no se puede leer.`); return 1; }
  const { errors } = checkBank(bank, id);
  if (errors.length) { errors.forEach((e) => console.error(`ERROR ${e}`)); return 1; }
  const list = buildNewMap(id, bank), { errors: wrong } = checkPuzzles({ [id]: bank }, { maps: { [id]: list }, daily: { start: BUILD.dailyStart, list: [] }, online: { 1: [], 2: [], 3: [] } }, { onlyMaps: true });
  list.forEach((p, i) => console.log(`${mapPuzzleId(id, i + 1)}  ${draw(p)}\n`));
  const checked = checkGiant(id, bank, list), giant = checked && !checked.errors.length ? buildGiant(id, bank.giant) : null;
  wrong.push(...(checked?.errors ?? []));
  console.log(giant ? `g-${id}  ${drawGiant(giant)}` : 'Sin gigante todavía.');
  wrong.forEach((e) => console.error(`ERROR ${e}`));
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${id}.json`), `{ "puzzles": [\n${list.map((p) => JSON.stringify(p)).join(',\n')}\n],\n"giant": ${JSON.stringify(giant)} }\n`);
    console.log(`Escrito ${join(out, `${id}.json`)}. No se une a mano: node tools/crosswords/build.mjs, con todos los bancos, da lo mismo.`);
  }
  return wrong.length ? 1 : 0;
}

function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { bancos: { type: 'string' }, salida: { type: 'string' }, comprobar: { type: 'boolean' }, ver: { type: 'boolean' }, mapa: { type: 'string' }, 'de-prueba': { type: 'boolean' } } });
  const dir = resolve(values.bancos ?? join(root, 'content/crosswords')), file = resolve(values.salida ?? join(root, 'content/crosswords.puzzles.json'));
  const giantsFile = join(dirname(file), 'crosswords.giants.json'), readGiants = () => (existsSync(giantsFile) ? readFileSync(giantsFile, 'utf8') : null);
  if (values.mapa) return buildOneMap(values.mapa, dir, values.salida);
  const { banks: all, missing, pending } = readBanks(dir);
  // al comprobar, un mapa nuevo que se está escribiendo no cuenta: hasta que se monte, no existe para el juego
  const banks = values.comprobar && existsSync(file) ? mountedBanks(all, JSON.parse(readFileSync(file, 'utf8'))) : all;
  const full = !values['de-prueba'];     // con un banco de prueba no se exigen los doce mapas ni las 220 palabras
  if (values.ver) {
    const puzzles = JSON.parse(readFileSync(file, 'utf8'));
    const giants = JSON.parse(readGiants() ?? '{"maps":{}}').maps;
    for (const id of positionals) {
      const giant = /^g-(.+)$/.exec(id), p = giant ? giants[giant[1]] : findPuzzle(puzzles, id);
      console.log(p ? `${id}  ${giant ? drawGiant(p) : draw(p)}\n` : `${id}: no existe\n`);
    }
    return 0;
  }
  if (missing.length && (full || !Object.keys(banks).length)) { console.error(`Faltan bancos en ${dir}: ${missing.join(', ')}`); return 1; }
  let bad = 0;
  for (const [id, bank] of Object.entries(banks)) {
    const { errors } = checkBank(bank, id, undefined, { full });
    errors.forEach((e) => console.error(`${id}: ${e}`));
    bad += errors.length;
  }
  if (bad) return 1;
  const notYet = NEW_MAPS.filter((id) => !banks[id]);
  if (full && notYet.length) console.log(`Mapas nuevos sin montar, y que por eso no salen en el juego: ${notYet.join(', ')}${pending.length ? ` (sin banco: ${pending.join(', ')})` : ''}`);
  const puzzles = buildPuzzles(banks), text = stringify(puzzles);
  const { errors, info } = checkPuzzles(banks, puzzles, { full });
  errors.forEach((e) => console.error(`ERROR ${e}`));
  console.log(JSON.stringify(info, null, 1));
  if (errors.length) return 1;
  const special = buildGiants(banks, puzzles), giants = stringifyGiants(special.giants);
  special.errors.forEach((e) => console.error(`ERROR ${e}`));
  console.log(`Gigantes montados: ${Object.keys(special.giants.maps).join(', ') || 'ninguno'}${special.missing.length ? ` · sin escribir: ${special.missing.join(', ')}` : ''}`);
  if (values.comprobar) {
    const same = existsSync(file) && readFileSync(file, 'utf8') === text;
    console.log(same ? 'Lo montado es lo que sale de los bancos.' : `Lo de ${file} no es lo que sale de los bancos: vuelve a montar con node tools/crosswords/build.mjs`);
    const sameGiants = (readGiants() ?? stringifyGiants({ ...special.giants, maps: {} })) === giants;
    console.log(sameGiants ? 'Los gigantes, también.' : `Los gigantes de ${giantsFile} no son los que salen de los bancos: vuelve a montar con node tools/crosswords/build.mjs`);
    return same && sameGiants && !special.errors.length ? 0 : 1;
  }
  writeFileSync(file, text);
  writeFileSync(giantsFile, giants);
  console.log(`Escrito ${file} (${Math.round(text.length / 1024)} KB) y ${giantsFile}`);
  return special.errors.length ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main();
