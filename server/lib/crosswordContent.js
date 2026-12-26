// Crucigramas ya montados, en memoria: une content/crosswords.puzzles.json (qué palabra va en cada fila) con los bancos
// content/crosswords/<id>.json (pistas, curiosidades y frases). docs/CRUCIGRAMAS.md §6.1. Lleva las SOLUCIONES: lo que sale de
// aquí nunca va tal cual al cliente (para eso, view() de crosswordBoard.js).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CROSSWORDS, CROSSWORD_MAP_IDS, boardLayout, boardText, dailyPuzzleId, giantPuzzleId, mapPuzzleId, parsePuzzleId, prizeTier } from '../../shared/crosswords.js';
import { addDays, dayDiff, isDay } from './dates.js';
import { openMessage } from './messagePuzzle.js';

/**
 * @typedef {object} Puzzle
 * @property {string} id      'pirata-07' · 'd-2027-01-15' · 'o-2-031' · 'g-pirata' · 'x-pirata-07'
 * @property {'map'|'daily'|'online'|'giant'|'expert'} kind
 * @property {string} map     mapa del que salen la secreta y el ambiente (también en el diario y en línea)
 * @property {number|null} zone 1-4 en los mapas y en experto
 * @property {number|null} n   1-20 en los mapas y en experto
 * @property {number} tier    grupo de premios (shared/crosswords.js)
 * @property {string} rev     huella de sus palabras: si cambia, lo que estuviera a medias ya no encaja
 * @property {{ w: string, key: string, t: string|null }} secret
 * @property {number} col     columna secreta (desde 0) @property {number} cols
 * @property {Array<{ w: string, key: string, at: number, start: number, e: string, h: string, x: string|null, img: string|null }>} rows
 * @property {string} [base]  solo en experto: el crucigrama del que es, 'pirata-07' @property {object[]} [sheets] solo en los gigantes: sus dos hojas (§12.3)
 */

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** Una pista usada como frase de la postal: las pistas no llevan punto final y la postal sí. */
const phrase = (clue) => (clue ? clue.replace(/([^.!?…»)])$/, '$1.') : null);

/**
 * @param {string} contentDir @param {{ warn: Function }} [log]
 * @returns {null | { maps: string[], get: (id: string) => Puzzle|null, daily: { start: string, days: number }, onlineCount: (level: number) => number, giants: Set<string>, experts: Set<string> }}
 *   giants y experts: mapas que ya tienen su gigante, y todas sus pistas de experto. A los demás, el juego no se los ofrece
 *   null si no hay crucigramas (faltan los archivos o no se pueden leer): el juego arranca sin ellos
 */
export function loadCrosswords(contentDir, log = console) {
  const file = join(contentDir, 'crosswords.puzzles.json');
  if (!existsSync(file)) return null;
  let built;
  const banks = new Map();
  try {
    built = read(file);
    for (const id of CROSSWORD_MAP_IDS) {
      const path = join(contentDir, 'crosswords', `${id}.json`);
      if (!built.maps[id] || !existsSync(path)) continue;      // un mapa sin montar no se enseña: su banco puede estar a medio escribir
      const bank = read(path);
      banks.set(id, { words: new Map(bank.words.map((q) => [q.w, q])), secrets: new Map(bank.secrets.map((s) => [s.w, s])), giant: bank.giant });
    }
  } catch (err) {
    log.warn(`crucigramas: no se han podido leer (${err.message}). El juego sigue sin ellos.`);
    return null;
  }

  /** Une un crucigrama montado con sus textos; null (y aviso) si nombra una palabra que ya no está en su banco. */
  function join1(id, packed) {
    const where = parsePuzzleId(id);
    const home = banks.get(packed.m);
    const secretEntry = home?.secrets.get(packed.s) ?? home?.words.get(packed.s);
    const entries = packed.r.map(([w, , map = packed.m]) => banks.get(map)?.words.get(w));
    if (!secretEntry || entries.some((q) => !q)) { log.warn(`crucigramas: ${id} nombra palabras que no están en su banco; vuelve a montarlos`); return null; }
    const layout = boardLayout(packed.r.map(([w, at]) => ({ at, len: boardText(w).length })));
    const rows = packed.r.map(([w, at], i) => {
      const q = entries[i];
      return Object.freeze({ w, key: boardText(w), at, start: layout.starts[i], e: q.e, h: q.h, x: q.x ?? null, img: q.img ?? null });
    });
    return Object.freeze({
      id, kind: where.kind, map: packed.m, zone: where.zone ?? null, n: where.kind === 'map' ? where.n : null, tier: prizeTier(where),
      rev: createHash('sha256').update(JSON.stringify([packed.s, packed.r])).digest('hex').slice(0, 10),
      secret: Object.freeze({ w: packed.s, key: boardText(packed.s), t: secretEntry.t ?? secretEntry.x ?? phrase(secretEntry.e) }),
      col: layout.col, cols: layout.cols, rows: Object.freeze(rows),
    });
  }

  /** Los gigantes (§13), en su propio archivo; sin él, o si uno está roto, el juego sigue igual y ese mapa no lo ofrece. */
  let packedGiants = {};
  try {
    const path = join(contentDir, 'crosswords.giants.json');
    if (existsSync(path)) packedGiants = read(path).maps ?? {};
  } catch (err) { log.warn(`crucigramas: no se han podido leer los gigantes (${err.message}). El juego sigue sin ellos.`); }
  function joinGiant(map) {
    const packed = packedGiants[map], giant = banks.get(map)?.giant;
    if (!packed || !giant) return null;
    try {
      const texts = new Map(giant.words.map((q) => [q.w, q]));
      const q = packed.h.flatMap((sheet) => sheet.r).map(([w]) => texts.get(w));
      const puzzle = q.every(Boolean) && openMessage(null, { v: 1, m: map, s: packed.s, h: packed.h, q }, { id: giantPuzzleId(map), phrase: giant.t });
      if (puzzle && puzzle.secret.key.length === puzzle.rows.length && puzzle.rows.every((row, i) => row.key[row.at] === puzzle.secret.key[i])) return Object.freeze({ ...puzzle, kind: 'giant' });
    } catch { /* roto: se avisa abajo */ }
    log.warn(`crucigramas: el gigante de ${map} no casa con su banco; vuelve a montarlo`);
    return null;
  }
  /** El mismo tablero (y la misma huella) con la pista de experto en el sitio de las otras dos: así no puede salir ninguna más fácil. */
  function joinExpert(id, { base }) {
    const puzzle = get(base);
    const clues = puzzle?.rows.map((row) => banks.get(puzzle.map).words.get(row.w)?.n);
    if (!clues?.every((n) => typeof n === 'string' && n)) return null;
    return Object.freeze({ ...puzzle, id, kind: 'expert', base, rows: Object.freeze(puzzle.rows.map((row, i) => Object.freeze({ ...row, e: clues[i], h: clues[i], img: null }))) });
  }

  const cache = new Map();
  const list = built.daily.list;
  const giants = new Map(), experts = new Set();
  function packedOf(where) {
    if (where.kind === 'map') return built.maps[where.map]?.[where.n - 1];
    if (where.kind === 'online') return built.online[where.level]?.[where.n - 1];
    const i = isDay(where.day) && addDays(where.day, 0) === where.day && list.length ? dayDiff(built.daily.start, where.day) : -1;
    return i < 0 ? undefined : list[i % list.length];     // al acabarse la lista, se vuelve a empezar
  }
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    const where = parsePuzzleId(id);
    if (where?.kind === 'giant') return giants.get(where.map) ?? null;
    if (where?.kind === 'expert') { if (!experts.has(where.map)) return null; const puzzle = joinExpert(id, where); cache.set(id, puzzle); return puzzle; }
    const packed = where && packedOf(where);
    if (!packed) return null;
    const puzzle = join1(id, packed);
    if (cache.size > 2000) cache.clear();
    cache.set(id, puzzle);
    return puzzle;
  }

  const maps = CROSSWORD_MAP_IDS.filter((id) => built.maps[id]?.length === CROSSWORDS.perMap && banks.has(id));
  if (!maps.length) return null;
  // se comprueban todos al arrancar: un crucigrama roto se ve en el registro, no cuando lo abre un niño
  for (const map of maps) for (let n = 1; n <= CROSSWORDS.perMap; n += 1) get(mapPuzzleId(map, n));
  for (let i = 0; i < list.length; i += 1) join1(dailyPuzzleId(addDays(built.daily.start, i)), list[i]);
  for (const map of maps) { const giant = joinGiant(map); if (giant) giants.set(map, giant); }
  // experto, solo con las 20 completas: a medio escribir no se ofrece
  for (const map of maps) if (Array.from({ length: CROSSWORDS.perMap }, (_, i) => mapPuzzleId(map, i + 1)).every((base) => joinExpert('', { base }))) experts.add(map);
  return { maps, get, daily: { start: built.daily.start, days: list.length }, onlineCount: (level) => built.online[level]?.length ?? 0, giants: new Set(giants.keys()), experts };
}
