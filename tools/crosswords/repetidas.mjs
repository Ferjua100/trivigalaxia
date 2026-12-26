// Que no se repitan palabras en los crucigramas (docs/CRUCIGRAMAS.md §14, norma del dueño del 25-dic). Lo usan reservas.mjs, revisar.mjs,
// build.mjs, tools/validate-packs.mjs y los tests. No escribe nada.
//
// Lo que ya está cogido:
//   · de los doce primeros mapas, lo que SALE en ellos: filas y secretas de sus 240 y filas de sus gigantes. Una palabra que está en un banco de
//     esos y no sale en ningún mapa sí vale, con una pista nueva;
//   · de los mapas nuevos, el banco entero (palabras, secretas y gigante): lo que no salga en el mapa sale en el diario.
// Tampoco valen las variantes: plural, femenino, diminutivo y derivadas evidentes. Lo que se deja pasar va en excepciones.json, con su motivo.
import { existsSync, readFileSync } from 'node:fs';
import { boardText, mapPuzzleId } from '../../shared/crosswords.js';
import { COMMON, messageWords, rootOf } from '../../server/lib/messagePuzzle.js';
import { FIRST_MAPS, NEW_MAPS, sameFamily } from './bank.mjs';

/** Palabras de verdad repetidas que se admiten en cada mapa nuevo, justificadas y con una pista muy distinta. */
export const REPEATS_MAX = 3;
export const EXCEPTIONS_FILE = new URL('./excepciones.json', import.meta.url);
/** { castillo: { CASO: { con: ['CASA'], tipo: 'parecida' | 'repetida', motivo: '…' } } } · parecida: no son de la misma familia; repetida: sí, y se admite */
export const readExceptions = (file = EXCEPTIONS_FILE) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});

/* ───────── ¿es la misma, o una variante? ───────── */

/** Singular aproximado: AVIONES → AVION, LUCES → LUZ, BOTAS → BOTA. */
const singular = (key) => (/[AEIOU]CES$/.test(key) ? `${key.slice(0, -3)}Z` : /[AEIOU][LRNDSJ]ES$/.test(key) && key.length > 5 ? key.slice(0, -2) : /[AEIOU]S$/.test(key) && key.length > 3 ? key.slice(0, -1) : key);
/** Terminaciones de palabras derivadas que rootOf() no quita: PINTOR, PINTURA y PINTAR son la misma. */
const DERIVED = /(?:ECIT[AO]|CIT[AO]|[AEI]DORA?|[AEI]DERO|[AEI]DURA|[AEI]MIENTO|[AIU]CION|[AEI]NTE|[AI]BLE|ANZA|IDAD|TAD|URA|ORA?|ISMO|ISTA|IST[AO]|ARIO|ERIA|ERA|IJ[AO]|OL[AO]|ID[AO]|UD[AO]|IZ[AO]|EAR|ECER|ER|IR|EO|EZA|ERO|IN[AO]|AJE|OTE|ETE|ETA|UEL[AO])$/;
/** De estas, basta con que queden 3 letras: LEÑADOR y LEÑA. */
const FROM_VERB = /[AEI](?:DORA?|DERO|DURA|MIENTO|CION)$/;
/** COPILOTO y PILOTO, REHACER y HACER… */
const PREFIX = /^(?:CO(?=[^HRN])|DES|RE|SUB|ANTI|SUPER|TELE|MINI)(?=.{5})/;
/** EMBARQUE y EMBARCADERO, VELOZ y VELOCIDAD: el mismo sonido con otra letra. */
const sound = (root) => root.replace(/QU?(?=[EI]|$)/g, 'C').replace(/(?<=.)Z/g, 'C').replace(/GU(?=[EI]|$)/g, 'G');
/** Las formas por las que se busca una palabra: en singular y sus raíces. Una raíz derivada tiene que conservar 4 letras o más. */
function forms(key) {
  const one = singular(key), roots = new Set();
  for (const word of new Set([one, one.replace(PREFIX, '')])) {
    const cut = word.replace(DERIVED, '');
    roots.add(sound(rootOf(word)));
    if (cut.length >= (FROM_VERB.test(word) ? 3 : 4)) roots.add(sound(cut));
  }
  return { one, roots };
}
const vowelless = (text) => text.replace(/[AEIOU]$/, '');

/** @returns {'igual'|'variante'|'parecida'|null} parecida: empiezan igual; puede no ser nada (CAMPANA y CAMPAMENTO), y solo se avisa */
export function relation(a, b) {
  const [p, q] = [boardText(a), boardText(b)];
  if (p === q) return 'igual';
  const x = forms(p), y = forms(q);
  if (x.one === y.one || [...x.roots].some((r) => y.roots.has(r) || (r.length >= 4 && y.roots.has(vowelless(r))))) return 'variante';
  return sameFamily(p, q) ? 'parecida' : null;
}

/** Índice de palabras cogidas. */
export class Taken {
  #byRoot = new Map(); #byStart = new Map(); #seen = new Set();

  /** @param {{ key: string, map: string, where: string }} entry */
  add(entry) {
    const id = `${entry.map}|${entry.key}|${entry.where}`;
    if (this.#seen.has(id)) return;
    this.#seen.add(id);
    const push = (index, k) => { if (!index.has(k)) index.set(k, []); index.get(k).push(entry); };
    const { one, roots } = forms(entry.key);
    for (const k of new Set([one, ...[...roots].flatMap((r) => [r, vowelless(r)])])) push(this.#byRoot, k);
    push(this.#byStart, entry.key.slice(0, 3));
  }

  /** Con cuáles choca. @returns {Array<{ key: string, map: string, where: string, kind: 'igual'|'variante'|'parecida' }>} las peores, primero */
  clashes(word) {
    const key = boardText(word), { one, roots } = forms(key), found = new Map();
    const look = [...new Set([one, ...[...roots].flatMap((r) => [r, vowelless(r)])])].flatMap((k) => this.#byRoot.get(k) ?? []);
    for (const entry of [...look, ...(this.#byStart.get(key.slice(0, 3)) ?? [])]) {
      if (found.has(entry)) continue;
      const kind = relation(key, entry.key);
      if (kind) found.set(entry, { ...entry, kind });
    }
    const rank = { igual: 0, variante: 1, parecida: 2 };
    return [...found.values()].sort((a, b) => rank[a.kind] - rank[b.kind]);
  }
}

/* ───────── lo cogido y la comprobación ───────── */

/** Lo que ya sale en los doce primeros mapas y en sus gigantes. @param {object} puzzles @param {object} giants lo montado */
export function publishedWords(puzzles, giants) {
  const out = [];
  for (const map of FIRST_MAPS) {
    (puzzles.maps[map] ?? []).forEach((p, i) => {
      const id = mapPuzzleId(map, i + 1);
      out.push({ key: boardText(p.s), map, where: `${id}, es su secreta` }, ...p.r.map(([w]) => ({ key: boardText(w), map, where: id })));
    });
    for (const [w] of (giants.maps[map]?.h ?? []).flatMap((sheet) => sheet.r)) out.push({ key: boardText(w), map, where: `gigante de ${map}` });
  }
  return out;
}
/** Las de un mapa nuevo: su banco entero. */
export const wordsOfBank = (map, bank) => [
  ...(bank.words ?? []).map((q) => ({ key: boardText(q.w), map, where: `banco de ${map}` })), ...(bank.secrets ?? []).map((q) => ({ key: boardText(q.w), map, where: `secretas de ${map}` })),
  ...(bank.giant?.words ?? []).map((q) => ({ key: boardText(q.w), map, where: `gigante de ${map}` })),
].filter(({ key }) => key);
/** Secretas que no puede tener un mapa nuevo: están en la reserva en línea o en un diario de antes de `until` (días desde el primero), y las destriparían. */
export function seenElsewhere(puzzles, until) {
  const out = new Set();
  for (const p of [...puzzles.daily.list.slice(0, until), ...Object.values(puzzles.online).flat()]) { out.add(boardText(p.s)); for (const [w] of p.r) out.add(boardText(w)); }
  return out;
}

/**
 * Comprueba que los mapas nuevos no repiten nada: ni entre ellos, ni con lo publicado, ni dentro del mismo.
 * @param {Record<string, object>} banks @param {{ puzzles: object, giants: object, exceptions?: object, only?: string[] }} o only: solo lo que toca a estos mapas
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function checkRepeats(banks, { puzzles, giants, exceptions = readExceptions(), only = null }) {
  const errors = [], warnings = [], taken = new Taken(), ids = NEW_MAPS.filter((id) => banks[id]);
  publishedWords(puzzles, giants).forEach((entry) => taken.add(entry));
  const mine = (...maps) => !only || maps.some((map) => only.includes(map));
  const clues = new Map(), told = new Set();
  for (const [id, bank] of Object.entries(banks)) if (!NEW_MAPS.includes(id)) for (const q of [...bank.words, ...(bank.giant?.words ?? [])]) for (const k of ['e', 'h', 'n']) if (q[k]) clues.set(boardText(q[k]), `${q.w}, de ${id}`);
  const allows = (map, key, other) => exceptions[map]?.[key]?.con.includes(other);
  for (const id of ids) {
    for (const entry of wordsOfBank(id, banks[id])) {
      for (const clash of taken.clashes(entry.key)) {
        if (!mine(id, clash.map) || allows(id, entry.key, clash.key) || allows(clash.map, clash.key, entry.key)) continue;
        if (clash.kind !== 'parecida') errors.push(`${id}: «${entry.key}» ${clash.kind === 'igual' ? 'ya sale' : `es una variante de «${clash.key}», que ya sale`} en ${clash.where}`);
        else if (clash.map !== id && clash.key.length > 3 && entry.key.length > 3 && !told.has(`${entry.key} ${clash.key}`)) {
          told.add(`${entry.key} ${clash.key}`);
          warnings.push(`${id}: ¿«${entry.key}» es de la familia de «${clash.key}» (${clash.where})?`);
        }
      }
      taken.add(entry);
    }
    for (const q of [...banks[id].words, ...(banks[id].giant?.words ?? [])]) for (const k of ['e', 'h', 'n']) {
      const clue = q[k] && boardText(q[k]), other = clue && clues.get(clue);
      if (other && mine(id)) errors.push(`${id}: la pista «${k}» de ${q.w} es la de ${other}`);
      if (clue) clues.set(clue, `${q.w}, de ${id}`);
    }
  }
  for (const [id, list] of Object.entries(exceptions)) {
    if (!mine(id)) continue;
    const repeated = Object.entries(list).filter(([, one]) => one.tipo === 'repetida').map(([key]) => key);
    if (repeated.length > REPEATS_MAX) errors.push(`${id}: ${repeated.length} repetidas admitidas (${repeated.join(', ')}); como mucho, ${REPEATS_MAX}`);
    for (const [key, one] of Object.entries(list)) if (!one.motivo?.trim()) errors.push(`${id}: a la excepción «${key}» le falta el motivo`);
  }
  return { errors, warnings };
}

/** Palabras con contenido de las frases de los gigantes: no están prohibidas, pero mejor otra. Clave → mapa. */
export const phraseWords = (giants) => new Map(Object.entries(giants.maps).flatMap(([map, p]) => messageWords(p.s).filter((w) => w.length >= 3 && !COMMON.has(w)).map((w) => [w, map])));
