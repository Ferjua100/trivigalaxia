// Crucigramas de prueba para los tests: doce bancos con palabras inventadas (sílabas) y sus tableros montados de verdad.
//
//   const srv = await startTestServer({ crosswords: true });      // los escribe en su carpeta de contenido
//   import { loadCrosswords, solutionOf } from '../fixtures/crosswords.js';
//   const s = solutionOf(loadCrosswords(srv.config.CONTENT_DIR).get('pirata-01'));   // { secret: 'BALOMI', rows: ['TOBALU', …] }
//
// Son los doce primeros mapas, los que tienen dibujos en cualquier copia. Con `crosswords: 'todos'`, también los nuevos (docs/CRUCIGRAMAS.md §14).
// Los diarios empiezan el 2026-01-01 y son 30: después se repiten (así cualquier día de los tests tiene el suyo).
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRng } from '../../server/lib/rng.js';
import { CROSSWORD_MAP_IDS } from '../../shared/crosswords.js';
import { loadCrosswords } from '../../server/lib/crosswordContent.js';
import { buildPuzzles, stringify } from '../../tools/crosswords/build.mjs';
import { FIRST_MAPS } from '../../tools/crosswords/bank.mjs';
import { TEST_IMAGES } from './packs.js';

const CONSONANTS = 'BCDFGHJLMNÑPRSTVZ', VOWELS = 'AEIOU';
export const TEST_BUILD = Object.freeze({ dailyStart: '2026-01-01', dailyDays: 30, onlinePerLevel: 8, dailyGap: 3 });

/** Bancos con la forma de los de verdad (220 palabras y 30 secretas), sin sentido pero con todas las letras y alguna tilde. */
export function makeBanks(ids = FIRST_MAPS) {
  const rng = createRng('bancos de prueba'), seen = new Set();
  const make = (length) => {
    for (;;) {
      let w = rng.chance(0.3) ? rng.pick([...VOWELS]) : '';
      while (w.length < length) w += w && VOWELS.includes(w.at(-1)) ? rng.pick([...CONSONANTS]) : rng.pick([...VOWELS]);
      if (!seen.has(w)) { seen.add(w); return w; }
    }
  };
  const accent = (w) => (rng.chance(0.2) ? w.replace(/[AEIOU](?=[^AEIOU]*$)/, (c) => 'ÁÉÍÓÚ'['AEIOU'.indexOf(c)]) : w);
  return Object.fromEntries(ids.map((id) => {
    const secrets = Array.from({ length: 30 }, (_, i) => ({ w: make(4 + (i % 6)), z: 1 + (i % 3), t: `Frase ${i + 1} de ${id}` }));
    const words = Array.from({ length: 220 }, (_, i) => {
      const z = i < 80 ? 1 : i < 160 ? 2 : 3;
      return { w: accent(make(2 + z + (i % 4))), z, e: `Pista fácil ${i + 1} de ${id}`, h: `Pista de reto ${i + 1} de ${id}`, ...(i % 5 === 0 && { x: `Curiosidad ${i + 1} de ${id}` }), ...(i % 7 === 0 && { img: `figura:${i % 60}` }) };
    });
    return [id, { id, words, secrets }];
  }));
}

const made = {};
const build = (all = false) => (made[all] ??= ((banks) => ({ banks, puzzles: buildPuzzles(banks, TEST_BUILD) }))(makeBanks(all ? CROSSWORD_MAP_IDS : FIRST_MAPS)));
export const testBanks = () => build().banks;
export const testPuzzles = () => build().puzzles;

/** Escribe content/crosswords/*.json y content/crosswords.puzzles.json en esa carpeta de contenido. @param {{ all?: boolean }} [o] all: con los mapas nuevos */
export function writeCrosswords(dir, { all = false } = {}) {
  const { banks, puzzles } = build(all);
  mkdirSync(join(dir, 'crosswords'), { recursive: true });
  for (const [id, bank] of Object.entries(banks)) writeFileSync(join(dir, 'crosswords', `${id}.json`), JSON.stringify(bank));
  // los de los mensajes secretos son los de verdad: el banco extra (con K, Q, W, X e Y, que en los inventados no hay) y los preparados
  for (const file of ['extra.json', 'mensajes.json']) copyFileSync(new URL(`../../content/crosswords/${file}`, import.meta.url), join(dir, 'crosswords', file));
  writeFileSync(join(dir, 'crosswords.puzzles.json'), stringify(puzzles));
  if (!existsSync(join(dir, 'images.json'))) writeFileSync(join(dir, 'images.json'), JSON.stringify(TEST_IMAGES));
  return dir;
}

/** Soluciones de un Puzzle (crosswordContent.js), tal como se teclean. */
export const solutionOf = (puzzle) => ({ secret: puzzle.secret.key, rows: puzzle.rows.map((row) => row.key) });
export { loadCrosswords };
