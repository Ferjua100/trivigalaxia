// Nivel experto y gigantes (docs/CRUCIGRAMAS.md §13): comprobarlos y montar los gigantes. Lo usan build.mjs, revisar.mjs,
// tools/validate-packs.mjs y los tests. No escribe nada, y los 240, los diarios y la reserva no pasan por aquí.
//
//   Experto: la tercera pista, campo «n», en cada palabra del banco que sale en uno de los 20 del mapa. El tablero es el mismo.
//   Gigante: clave «giant» del banco, escrita a mano: { s, t, words: [{ w, z, e, h, x? }] }, una palabra por letra de la frase y en
//   su orden. Aquí se elige qué letra de cada palabra cae en la columna y dónde se parte la hoja.
import { CROSSWORD_MAP_IDS, GIANT, boardLayout, boardText, mapPuzzleId } from '../../shared/crosswords.js';
import { BANK_LIMITS, sameFamily, saidIn, says } from './bank.mjs';
import { COMMON, kin, messageWords, rootOf, uglyColumn } from '../../server/lib/messagePuzzle.js';

export const GIANTS_VERSION = 1;
const WORD = /^[A-ZÁÉÍÓÚÜÑ]+$/;
const isText = (s) => typeof s === 'string' && s !== '' && s.trim() === s;
const tokens = (text) => String(text ?? '').split(/[^\p{L}]+/u).map(boardText).filter(Boolean);
/** ¿Alguna de esas palabras es la respuesta, su plural o de su misma raíz sin discusión («PESCA» y «PESCADOR»)? */
const tellsIt = (said, key) => says(new Set(said), key) || (rootOf(key).length >= 4 && said.some((t) => rootOf(t) === rootOf(key)));
/** Más ancho y con falsas alarmas («CAMPANA» y «CAMPAMENTO»): solo sirve para avisar. */
const maybeKin = (said, key) => said.filter((t) => t.length >= 4 && key.length >= 4 && sameFamily(t, key));

/* ───────── nivel experto ───────── */

/** Las palabras de los 20 de un mapa: [{ n, id, s: secreta, words: [w] }]. @param {object[]} list puzzles.maps[mapa] */
export const usedIn = (map, list) => list.map((p, i) => ({ n: i + 1, id: mapPuzzleId(map, i + 1), s: p.s, words: p.r.map(([w]) => w) }));

const EMPTY = new Set(`ALGO ALGUIEN ALGUNA ALGUNAS ALGUNO ALGUNOS ANTES AQUEL AQUELLA AUNQUE CASI CUAL CUALQUIER DEBAJO DENTRO DESPUES ENCIMA ESOS ESAS ESTOS FUERA GENTE HACEN HACER
  HACIA HAGA LLAMA LLEVA LLEVAN MIENTRAS MISMA MISMO MUCHA MUCHAS MUCHO MUCHOS NUNCA OTRA OTRAS OTRO OTROS PERSONA PERSONAS POCO PONE PONEN PUEDE PUEDES QUIENES SIEMPRE SIRVE SIRVEN
  SOLO SUELE SUELEN TAMBIEN TANTO TIENEN UNOS VECES`.trim().split(/\s+/));
/** Las ideas de una pista: sus palabras con contenido, sin terminaciones («saltan», «salta» y «saltar» son la misma). */
const TAIL = /(?:ANDO|IENDO|AD[AO]S?|ID[AO]S?|ARSE|ERSE|IRSE|AR|ER|IR|AN|EN|AS|ES|OS|A|E|O|S)$/;
const stem = (t) => { const cut = t.replace(TAIL, ''); return (cut.length < 3 ? t : cut).slice(0, 6); };
const ideas = (text) => new Set(tokens(text).filter((t) => t.length >= 4 && !COMMON.has(t) && !EMPTY.has(t)).map(stem));
/** Cuánto se parecen dos pistas: { shared: ideas en común, ratio: sobre la que menos tiene }. Aproximado: mira palabras, no el sentido. */
export function likeness(a, b) {
  const [x, y] = [ideas(a), ideas(b)];
  const shared = [...x].filter((t) => y.has(t));
  return { shared, ratio: shared.length / Math.max(1, Math.min(x.size, y.size)) };
}

/**
 * Comprueba las pistas de experto de un mapa contra sus 20 crucigramas.
 * @param {string} map @param {object} bank su banco @param {object[]} list puzzles.maps[map]
 * @returns {{ errors: string[], warnings: string[], missing: Array<{ id: string, words: string[] }>, needed: number, written: number }}
 *   missing: lo que falta por escribir, por crucigrama. No son errores: un mapa sin acabar no ofrece experto, y ya está
 */
export function checkExpert(map, bank, list) {
  const errors = [], warnings = [], missing = [];
  const entries = new Map(bank.words.map((q) => [q.w, q])), used = new Set(), boards = usedIn(map, list);
  let needed = 0, written = 0;
  for (const { id, s, words } of boards) {
    const lacking = [];
    for (const w of words) {
      used.add(w); needed += 1;
      const q = entries.get(w), key = boardText(w), say = (m, to = errors) => to.push(`${id} ${w}: ${m}`);
      if (!q) { say('no está en el banco'); continue; }
      if (q.n === undefined) { lacking.push(w); continue; }
      written += 1;
      if (!isText(q.n)) { say('«n» está vacía o tiene espacios de más'); continue; }
      if (q.n.length > BANK_LIMITS.n) say(`«n» tiene ${q.n.length} caracteres (como mucho ${BANK_LIMITS.n})`);
      if (/[^.]\.$/.test(q.n)) say('las pistas no llevan punto final', warnings);
      const said = tokens(q.n);
      if (tellsIt(said, key)) say('«n» dice la palabra o una de su familia');
      else { const near = maybeKin(said, key); if (near.length) say(`¿«${near.join(', ')}» es de su familia?`, warnings); }
      if (tellsIt(said, boardText(s))) say(`«n» dice la secreta (${s})`);
      else if (maybeKin(said, boardText(s)).length) say(`¿«${maybeKin(said, boardText(s)).join(', ')}» recuerda a la secreta (${s})?`, warnings);
      for (const other of words) {
        if (other === w) continue;
        if (says(new Set(said), boardText(other))) say(`«n» dice «${other}», que está en el mismo crucigrama`);
        else if (tellsIt(said, boardText(other))) say(`¿«n» recuerda a «${other}», del mismo crucigrama?`, warnings);
      }
      for (const k of ['e', 'h']) {
        const { shared, ratio } = likeness(q.n, q[k]);
        if (boardText(q.n) === boardText(q[k]) || (shared.length >= 2 && ratio >= 0.6)) say(`«n» repite «${k}» (${shared.join(', ')}): tiene que dar otra idea`);
        else if (shared.length >= 2 || (shared.length === 1 && ratio >= 0.5)) say(`«n» se parece a «${k}» (${shared.join(', ')})`, warnings);
      }
    }
    if (lacking.length) missing.push({ id, words: lacking });
  }
  for (const q of bank.words) if (q.n !== undefined && !used.has(q.w)) errors.push(`${q.w}: lleva «n» y no sale en ninguno de los 20`);
  return { errors, warnings, missing, needed, written };
}

/* ───────── gigantes ───────── */

const spots = (key, letter) => [...key].flatMap((c, i) => (c === letter && i <= GIANT.maxSide && key.length - 1 - i <= GIANT.maxSide ? [i] : []));
/** Parte la frase en dos hojas, entre dos palabras y lo más parejas que se pueda: [n.º de palabras de la primera] o null si no cabe. */
function cutOf(words) {
  let best = null;
  for (let i = 1; i < words.length; i += 1) {
    const first = words.slice(0, i).join('').length, second = words.slice(i).join('').length;
    if (Math.max(first, second) <= GIANT.sheetRows && (!best || Math.abs(first - second) < best.gap)) best = { at: i, gap: Math.abs(first - second) };
  }
  return best?.at ?? null;
}

/**
 * Comprueba el gigante de un mapa. @param {string} map @param {object} bank @param {object[]} [list] puzzles.maps[map]: sus palabras no pueden salir otra vez
 * @returns {{ errors: string[], warnings: string[] } | null} null si aún no lo tiene
 */
export function checkGiant(map, bank, list = []) {
  const giant = bank.giant;
  if (giant === undefined) return null;
  const errors = [], warnings = [], E = (m) => errors.push(`gigante: ${m}`), W = (m) => warnings.push(`gigante: ${m}`);
  if (!giant || typeof giant !== 'object' || !Array.isArray(giant.words)) return { errors: ['gigante: tiene que ser { s, t, words: […] }'], warnings };
  const strange = Object.keys(giant).filter((k) => !['s', 't', 'words'].includes(k));
  if (strange.length) E(`claves desconocidas ${strange.join(', ')}`);
  if (!isText(giant.s) || !giant.s.split(' ').every((w) => WORD.test(w))) E(`la frase «${giant.s}» va en mayúsculas, con sus tildes, sin signos y con un espacio entre palabras`);
  const phrase = messageWords(giant.s), letters = [...phrase.join('')];
  if (letters.length < GIANT.lettersMin || letters.length > GIANT.lettersMax) E(`la frase tiene ${letters.length} letras (de ${GIANT.lettersMin} a ${GIANT.lettersMax})`);
  if (phrase.length < 2) E('la frase tiene que ser de dos palabras o más');
  else if (cutOf(phrase) === null) E(`la frase no se puede partir entre dos palabras en dos hojas de ${GIANT.sheetRows} filas como mucho (${phrase.map((w) => w.length).join(' + ')})`);
  if (!isText(giant.t)) E('falta «t», lo que dice tu guía al descubrirla'); else if (giant.t.length > BANK_LIMITS.t) E(`«t» tiene ${giant.t.length} caracteres (como mucho ${BANK_LIMITS.t})`);
  if (giant.words.length !== letters.length) E(`hay ${giant.words.length} palabras y la frase tiene ${letters.length} letras`);

  const content = [...new Set(phrase)].filter((m) => m.length >= 3 && !COMMON.has(m));
  const clues = new Set(bank.words.flatMap((q) => [q.e, q.h, q.n]).filter(Boolean).map(boardText));
  const inMap = usedIn(map, list).flatMap(({ id, s, words }) => [{ id: `${id}, es su secreta`, key: boardText(s) }, ...words.map((w) => ({ id, key: boardText(w) }))]);
  const rows = [];
  giant.words.forEach((q, i) => {
    const w = q?.w, at = (m) => `fila ${i + 1} (${letters[i] ?? '?'}) ${w}: ${m}`;
    if (typeof w !== 'string' || !WORD.test(w)) { E(at('no es una palabra en mayúsculas y sin espacios')); return; }
    const key = boardText(w), row = { i, w, key, said: saidIn(q) };
    if (key.length < GIANT.wordMin || key.length > GIANT.wordMax) E(at(`tiene ${key.length} letras (de ${GIANT.wordMin} a ${GIANT.wordMax})`));
    if (letters[i] && !key.includes(letters[i])) E(at(`no lleva la «${letters[i]}»`));
    else if (letters[i] && !spots(key, letters[i]).length) E(at(`la «${letters[i]}» queda muy a un lado: tiene que tener ${GIANT.maxSide} letras como mucho antes y después`));
    if (![1, 2, 3].includes(q.z)) E(at('«z» debe ser 1, 2 o 3'));
    const extra = Object.keys(q).filter((k) => !['w', 'z', 'e', 'h', 'x'].includes(k));
    if (extra.length) E(at(`claves desconocidas ${extra.join(', ')}`));
    for (const [k, max] of [['e', BANK_LIMITS.e], ['h', BANK_LIMITS.h], ...(q.x === undefined ? [] : [['x', BANK_LIMITS.x]])]) {
      if (!isText(q[k])) { E(at(`falta «${k}» o tiene espacios de más`)); continue; }
      if (q[k].length > max) E(at(`«${k}» tiene ${q[k].length} caracteres (como mucho ${max})`));
      if (k === 'x') { if (!/[.!?…»)]$/.test(q.x)) W(at('la curiosidad es una frase: le falta el punto')); continue; }
      if (/[^.]\.$/.test(q[k])) W(at(`la pista «${k}» no lleva punto final`));
      const said = tokens(q[k]);
      if (tellsIt(said, key)) E(at(`la pista «${k}» dice la palabra o una de su familia`));
      else if (maybeKin(said, key).length) W(at(`¿«${maybeKin(said, key).join(', ')}», de la pista «${k}», es de su familia?`));
      if (clues.has(boardText(q[k]))) E(at(`la pista «${k}» ya está en el banco o se repite`));
      clues.add(boardText(q[k]));
    }
    if (isText(q.e) && isText(q.h) && likeness(q.e, q.h).ratio >= 0.6 && likeness(q.e, q.h).shared.length >= 2) W(at('«e» y «h» dicen casi lo mismo'));
    for (const m of content) {
      if (key === m || kin(key, m)) E(at(`se parece a «${m}», de la frase`));
      else if (tellsIt([...row.said], m)) E(at(`sus pistas o su curiosidad dicen «${m}», de la frase`));
      else if (maybeKin([...row.said], m).length) W(at(`¿«${maybeKin([...row.said], m).join(', ')}» recuerda a «${m}», de la frase?`));
    }
    for (const other of inMap) if (says(new Set([key]), other.key)) E(at(`ya sale en ${other.id}`));
    for (const other of rows) {
      if (other.key === key) E(at(`repetida: ya está en la fila ${other.i + 1}`));
      else if (kin(other.key, key)) E(at(`es de la misma familia que «${other.w}», de la fila ${other.i + 1}`));
      if (says(row.said, other.key)) E(at(`sus pistas o su curiosidad dicen «${other.w}», de la fila ${other.i + 1}`));
      if (says(other.said, key)) E(at(`la dicen las pistas o la curiosidad de «${other.w}», de la fila ${other.i + 1}`));
    }
    rows.push(row);
  });
  if (rows.length) {
    const mean = rows.reduce((n, r) => n + r.key.length, 0) / rows.length, hard = giant.words.filter((q) => q?.z === 3).length;
    if (mean < 7) W(`sus palabras tienen ${mean.toFixed(1)} letras de media: es un gigante, mejor 7 o más`);
    if (hard * 2 > rows.length) W(`${hard} de ${rows.length} palabras son de z 3: también lo juegan en 1.º`);
  }
  if (!errors.length && !placeGiant(giant)) E('se ponga como se ponga, en otra columna se lee algo feo: cambia alguna palabra');
  return { errors, warnings };
}

/**
 * Qué letra de cada palabra cae en la columna: el tablero más estrecho posible, con la columna lo más centrada que se pueda y sin que en
 * otra columna se lea algo feo. Sin azar: las mismas palabras dan siempre el mismo tablero.
 * @returns {null | { at: number[], cut: number }} cut: palabras de la frase en la primera hoja
 */
function placeGiant(giant) {
  const phrase = messageWords(giant.s), letters = [...phrase.join('')], keys = giant.words.map((q) => boardText(q.w));
  const cut = cutOf(phrase), places = keys.map((key, i) => spots(key, letters[i]));
  if (cut === null || places.some((at) => !at.length)) return null;
  const first = phrase.slice(0, cut).join('').length, sizes = [first, letters.length - first];
  const windows = [];
  for (let left = 0; left <= GIANT.maxSide; left += 1) {
    for (let right = 0; right <= GIANT.maxSide; right += 1) {
      const allowed = places.map((list, i) => list.filter((at) => at <= left && keys[i].length - 1 - at <= right)
        .sort((a, b) => Math.abs(2 * a - keys[i].length + 1) - Math.abs(2 * b - keys[i].length + 1) || a - b));
      if (allowed.every((list) => list.length)) windows.push({ left, right, allowed });
    }
  }
  windows.sort((a, b) => a.left + a.right - b.left - b.right || Math.abs(a.left - a.right) - Math.abs(b.left - b.right) || a.left - b.left);
  for (const { allowed } of windows) {
    // la más centrada de cada fila; si se lee algo feo, se va cambiando la segunda, la tercera…
    const pick = allowed.map(() => 0);
    for (let tries = 0; tries < 2000; tries += 1) {
      const at = allowed.map((list, i) => list[pick[i]]);
      if (!uglyColumn(giant.words.map((q, i) => [q.w, at[i]]), sizes, GIANT.maxSide)) return { at, cut };
      let i = 0;
      while (i < pick.length && pick[i] + 1 >= allowed[i].length) { pick[i] = 0; i += 1; }
      if (i === pick.length) break;
      pick[i] += 1;
    }
  }
  return null;
}

/**
 * Monta un gigante ya comprobado, con la misma forma que lo montado de un mensaje (§12): { m, s, h: [{ g, r: [[palabra, letra que cae en la columna]] }] }.
 */
export function buildGiant(map, giant) {
  const { at, cut } = placeGiant(giant), phrase = messageWords(giant.s);
  let row = 0;
  const h = [phrase.slice(0, cut), phrase.slice(cut)].map((words) => ({ g: words.map((w) => w.length), r: Array.from({ length: words.join('').length }, () => { const i = row++; return [giant.words[i].w, at[i]]; }) }));
  return { m: map, s: giant.s, h };
}

/**
 * Todos los gigantes de unos bancos. Los que no están escritos o tienen errores no se montan, y el juego no los ofrece.
 * @param {Record<string, object>} banks @param {object} puzzles lo que sale de buildPuzzles()
 * @returns {{ giants: { version: number, maps: Record<string, object> }, errors: string[], warnings: string[], missing: string[] }}
 */
export function buildGiants(banks, puzzles) {
  const out = { giants: { version: GIANTS_VERSION, maps: {} }, errors: [], warnings: [], missing: [] };
  for (const map of CROSSWORD_MAP_IDS) {
    const checked = banks[map] && checkGiant(map, banks[map], puzzles.maps[map] ?? []);
    if (!checked) { out.missing.push(map); continue; }
    out.errors.push(...checked.errors.map((e) => `${map}: ${e}`));
    out.warnings.push(...checked.warnings.map((e) => `${map}: ${e}`));
    if (!checked.errors.length) out.giants.maps[map] = buildGiant(map, banks[map].giant);
  }
  return out;
}

/** El archivo content/crosswords.giants.json: un gigante por línea. */
export const stringifyGiants = ({ version, maps }) => `{ "version": ${version}, "maps": {${Object.entries(maps).map(([id, p]) => `\n${JSON.stringify(id)}: ${JSON.stringify(p)}`).join(',')}\n} }\n`;

/** Medidas de uno montado: { filas, columnas, izquierda, derecha, hojas, media }. */
export function sizeOf(p) {
  const rows = p.h.flatMap((sheet) => sheet.r).map(([w, at]) => ({ at, len: boardText(w).length })), { col, cols } = boardLayout(rows);
  return { filas: rows.length, columnas: cols, izquierda: col, derecha: cols - 1 - col, hojas: p.h.map((sheet) => sheet.r.length), media: Number((rows.reduce((n, r) => n + r.len, 0) / rows.length).toFixed(1)) };
}
/** Lo pinta con su solución, hoja a hoja. */
export function drawGiant(p) {
  const { starts } = boardLayout(p.h.flatMap((sheet) => sheet.r).map(([w, at]) => ({ at, len: boardText(w).length })));
  let i = 0;
  const lines = p.h.map((sheet, k) => [`  — hoja ${k + 1} —`, ...sheet.g.flatMap((len, word) => [...(word ? [''] : []), ...sheet.r.slice(sheet.g.slice(0, word).reduce((a, b) => a + b, 0)).slice(0, len).map(([w, at]) => {
    const start = starts[i++];
    return `  ${'  '.repeat(start)}${[...boardText(w)].map((c, x) => (x === at ? `[${c}]` : ` ${c}`)).join('').replaceAll('] ', ']')}`;
  })])].join('\n'));
  return [`${p.s} (${p.m})`, ...lines].join('\n');
}
