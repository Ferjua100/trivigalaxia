// Bancos de palabras de los crucigramas (docs/CRUCIGRAMAS.md §4): leerlos y comprobarlos. Lo usan build.mjs,
// tools/validate-packs.mjs y los tests. No escribe nada.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CROSSWORDS, CROSSWORD_MAP_IDS, boardText } from '../../shared/crosswords.js';

export const BANK_LIMITS = Object.freeze({
  words: 220, secrets: 30, e: 60, h: 80, n: 90, x: 110, t: 90,
  common: 'BDFGHJMPTVZ', commonMin: 6, rare: 'ÑQXY', rareMin: 3,
});
const WORD = /^[A-ZÁÉÍÓÚÜÑ]+$/;

/**
 * Palabras de cada mapa que se ven a la primera que son de allí, z 1 y 2 (temas.json, escogidas a mano). El banco no lo dice: tiene
 * también las corrientes, que hacen falta para que salgan todas las letras. Sirve para que en las dos primeras zonas se note el tema.
 */
const THEMES = Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('./temas.json', import.meta.url), 'utf8'))).map(([id, list]) => [id, new Set(list.map(boardText))]));
export const isOfTheme = (map, w) => THEMES[map]?.has(boardText(w)) ?? false;

/** ¿Se destapan la una a la otra? Misma raíz («PINTOR» y «PINTURA») o una dentro del principio de la otra. */
export function sameFamily(a, b) {
  const [short, long] = [boardText(a), boardText(b)].sort((p, q) => p.length - q.length);
  const root = Math.min(short.length, Math.max(4, Math.ceil(short.length * 0.6)));
  return long.startsWith(short.slice(0, root));
}

/** Palabras que se leen en las pistas y la curiosidad de una entrada, para no juntarla con la que nombra. */
export const saidIn = (q) => new Set([q.e, q.h, q.x].filter(Boolean).flatMap((text) => text.split(/[^\p{L}]+/u)).map(boardText).filter((w) => w.length > 2));

/** ¿Alguna de esas palabras es la respuesta, en singular o en plural? («SOBRE: donde metes una carta» no va con CARTA.) */
export const says = (said, key) => said.has(key) || said.has(`${key}S`) || said.has(`${key}ES`) || (key.endsWith('S') && (said.has(key.slice(0, -1)) || said.has(key.replace(/ES$/, ''))));

/**
 * Lee los bancos que haya en una carpeta (content/crosswords).
 * @returns {{ banks: Record<string, object>, missing: string[] }} banks por id, en el orden de los mapas
 */
export function readBanks(dir) {
  const banks = {}, missing = [];
  for (const id of CROSSWORD_MAP_IDS) {
    const file = join(dir, `${id}.json`);
    if (existsSync(file)) banks[id] = JSON.parse(readFileSync(file, 'utf8')); else missing.push(id);
  }
  return { banks, missing };
}

/**
 * Comprueba un banco. @param {(ref: string) => boolean} [hasImage] ¿existe ese dibujo?
 * @param {{ full?: boolean }} [opts] full: false no exige las 220 palabras ni el reparto de letras (bancos de prueba)
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkBank(bank, id, hasImage = () => true, { full = true } = {}) {
  const errors = [], warnings = [], E = (m) => errors.push(m);
  if (!bank || typeof bank !== 'object') return { errors: ['no es un banco de palabras'], warnings };
  if (bank.id !== id) E(`el id es «${bank.id}» y el archivo, «${id}»`);
  if (!Array.isArray(bank.words) || !Array.isArray(bank.secrets)) return { errors: [...errors, 'faltan «words» o «secrets»'], warnings };
  const seen = new Set(), clues = new Set(), letters = {};
  const word = (entry, min, max, keys) => {
    const w = entry?.w;
    if (typeof w !== 'string' || !WORD.test(w)) { E(`palabra no válida «${w}»`); return null; }
    const key = boardText(w);
    if (key.length < min || key.length > max) E(`${w}: tiene ${key.length} letras (de ${min} a ${max})`);
    if (seen.has(key)) E(`${w}: repetida`);
    seen.add(key);
    if (![1, 2, 3].includes(entry.z)) E(`${w}: «z» debe ser 1, 2 o 3`);
    const extra = Object.keys(entry).filter((k) => !keys.includes(k));
    if (extra.length) E(`${w}: claves desconocidas ${extra.join(', ')}`);
    return key;
  };
  const text = (entry, k, max) => {
    const s = entry[k];
    if (typeof s !== 'string' || !s || s.trim() !== s) { E(`${entry.w}: falta «${k}» o tiene espacios de más`); return false; }
    if (s.length > max) E(`${entry.w}: «${k}» tiene ${s.length} caracteres (como mucho ${max})`);
    return true;
  };
  for (const entry of bank.words) {
    const key = word(entry, CROSSWORDS.wordMin, CROSSWORDS.wordMax, ['w', 'z', 'e', 'h', 'n', 'x', 'img']);
    if (!key) continue;
    for (const c of new Set(key)) letters[c] = (letters[c] ?? 0) + 1;
    for (const [k, max] of [['e', BANK_LIMITS.e], ['h', BANK_LIMITS.h]]) {
      if (!text(entry, k, max)) continue;
      const clue = boardText(entry[k]);
      const parts = clue.split(/[^A-ZÑ]+/);
      if (parts.includes(key)) E(`${entry.w}: la pista «${k}» dice la respuesta`);
      else if (key.length >= 5 && parts.some((p) => p.length >= 4 && p.startsWith(key.slice(0, Math.max(4, Math.ceil(key.length * 0.6)))))) warnings.push(`${entry.w}: ¿la pista «${k}» usa una palabra de su familia?`);
      if (clues.has(clue)) E(`${entry.w}: la pista «${k}» está repetida`);
      clues.add(clue);
    }
    // la de experto (§13): aquí, solo su forma; quién la lleva y qué no puede decir lo mira especiales.mjs, que sabe con quién comparte tablero
    if (entry.n !== undefined && text(entry, 'n', BANK_LIMITS.n)) {
      const clue = boardText(entry.n);
      if (clue.split(/[^A-ZÑ]+/).includes(key)) E(`${entry.w}: la pista «n» dice la respuesta`);
      if (clues.has(clue)) E(`${entry.w}: la pista «n» está repetida`);
      clues.add(clue);
    }
    if (entry.x !== undefined) text(entry, 'x', BANK_LIMITS.x);
    if (entry.img !== undefined && !hasImage(entry.img)) E(`${entry.w}: no existe el dibujo «${entry.img}»`);
  }
  for (const entry of bank.secrets) if (word(entry, CROSSWORDS.secretMin, CROSSWORDS.secretMax, ['w', 'z', 't'])) text(entry, 't', BANK_LIMITS.t);
  if (full) {
    for (const key of THEMES[id] ?? []) if (!seen.has(key)) E(`temas.json nombra «${key}», que no está en el banco`);
    if (bank.words.length < BANK_LIMITS.words) E(`tiene ${bank.words.length} palabras (hacen falta ${BANK_LIMITS.words})`);
    if (bank.secrets.length < BANK_LIMITS.secrets) E(`tiene ${bank.secrets.length} palabras secretas (hacen falta ${BANK_LIMITS.secrets})`);
    for (const [list, min] of [[BANK_LIMITS.common, BANK_LIMITS.commonMin], [BANK_LIMITS.rare, BANK_LIMITS.rareMin]]) {
      for (const c of list) if ((letters[c] ?? 0) < min) E(`solo ${letters[c] ?? 0} palabras con ${c} (hacen falta ${min})`);
    }
  }
  return { errors, warnings };
}
