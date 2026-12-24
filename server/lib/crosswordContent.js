// Crucigramas ya montados, en memoria: une content/crosswords.puzzles.json (qué palabra va en cada fila) con los bancos
// content/crosswords/<id>.json (pistas, curiosidades y frases). docs/CRUCIGRAMAS.md §6.1. Lleva las SOLUCIONES: lo que sale de
// aquí nunca va tal cual al cliente (para eso, view() de crosswordBoard.js).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CROSSWORDS, CROSSWORD_MAP_IDS, boardLayout, boardText, dailyPuzzleId, mapPuzzleId, parsePuzzleId, prizeTier } from '../../shared/crosswords.js';
import { addDays, dayDiff, isDay } from './dates.js';

/**
 * @typedef {object} Puzzle
 * @property {string} id      'pirata-07' · 'd-2027-01-15' · 'o-2-031'
 * @property {'map'|'daily'|'online'} kind
 * @property {string} map     mapa del que salen la secreta y el ambiente (también en el diario y en línea)
 * @property {number|null} zone 1-4 en los mapas
 * @property {number|null} n   1-20 en los mapas
 * @property {number} tier    grupo de premios (shared/crosswords.js)
 * @property {string} rev     huella de sus palabras: si cambia, lo que estuviera a medias ya no encaja
 * @property {{ w: string, key: string, t: string|null }} secret
 * @property {number} col     columna secreta (desde 0) @property {number} cols
 * @property {Array<{ w: string, key: string, at: number, start: number, e: string, h: string, x: string|null, img: string|null }>} rows
 */

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
/** Una pista usada como frase de la postal: las pistas no llevan punto final y la postal sí. */
const phrase = (clue) => (clue ? clue.replace(/([^.!?…»)])$/, '$1.') : null);

/**
 * @param {string} contentDir @param {{ warn: Function }} [log]
 * @returns {null | { maps: string[], get: (id: string) => Puzzle|null, daily: { start: string, days: number }, onlineCount: (level: number) => number }}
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
      if (!existsSync(path)) continue;
      const bank = read(path);
      banks.set(id, { words: new Map(bank.words.map((q) => [q.w, q])), secrets: new Map(bank.secrets.map((s) => [s.w, s])) });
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

  const cache = new Map();
  const list = built.daily.list;
  function packedOf(where) {
    if (where.kind === 'map') return built.maps[where.map]?.[where.n - 1];
    if (where.kind === 'online') return built.online[where.level]?.[where.n - 1];
    const i = isDay(where.day) && addDays(where.day, 0) === where.day && list.length ? dayDiff(built.daily.start, where.day) : -1;
    return i < 0 ? undefined : list[i % list.length];     // al acabarse la lista, se vuelve a empezar
  }
  function get(id) {
    if (cache.has(id)) return cache.get(id);
    const where = parsePuzzleId(id);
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
  return { maps, get, daily: { start: built.daily.start, days: list.length }, onlineCount: (level) => built.online[level]?.length ?? 0 };
}
