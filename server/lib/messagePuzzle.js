// Crucigrama con mensaje secreto: un niño escribe «feliz cumpleaños» y aquí se monta un tablero con esas letras en la columna.
// Todo es puro y determinista: mismos bancos, mismo mensaje, mismo nivel, mismo mapa y misma semilla, mismo tablero. «Cambiar
// palabras» es pedirlo con otra semilla. Aquí no se filtra lo que dice el mensaje: eso se hace ANTES de llamar.
//
// Lo montado solo nombra palabras, como content/crosswords.puzzles.json: [palabra, letra que cae en la columna, mapa si es otro].
//   { v: 1, m: 'pirata', s: 'FELIZ CUMPLEAÑOS', h: [ { g: [5], r: [['FAROL', 0], …] }, { g: [6], r: […] }, { g: [4], cut: true, r: […] } ] }
//   h: hojas · g: letras de cada palabra del mensaje en esa hoja (entre una y otra se deja un hueco) · cut: empieza a mitad de una palabra
// openMessage() lo convierte en UN Puzzle con todas las filas seguidas, el que entiende crosswordBoard.js: una sola jugada, unas
// estrellas y una secreta (el mensaje entero, sin espacios). Las hojas solo dicen qué filas se enseñan a la vez.
//
import { createHash } from 'node:crypto';
import { createRng } from './rng.js';
import { findBadWord } from './profanity.js';
import { CROSSWORDS, boardLayout, boardText, onlyLetters, prizeTier } from '../../shared/crosswords.js';
import { NEW_MAPS, sameFamily, saidIn, says } from '../../tools/crosswords/bank.mjs';

export const MESSAGE_VERSION = 1;
/** Banco que solo se usa en los mensajes (readBanks() no lo lee: no es de ningún mapa). */
export const EXTRA_BANK = 'extra';
export const MESSAGE = Object.freeze({
  letters: 24, words: 6,                          // tope del mensaje, sin contar espacios
  sheetRows: 10,                                  // filas por hoja: con 10 las casillas miden igual que con 9 en 390×844, y 26 px en 360×640
  wordMin: 3, wordMax: 8,                         // letras de las palabras que se buscan
  rare: Object.freeze({ K: 6, W: 4, X: 4 }),      // veces que puede salir cada letra floja; las demás, las que quepan
  otherMap: 3, otherMapFew: 1, fewWords: 25,      // lo que cuesta una palabra de otro mapa, y si el elegido tiene menos de 25 con esa letra
  seen: 6,                                        // lo que cuesta una palabra que ya le salió hace poco a quien lo recibe
});

/**
 * Palabras de los bancos que quedarían mal en un mensaje cariñoso: animales y personajes que se usan como insulto, engaños, sustos
 * y disgustos. Siguen valiendo en los demás crucigramas. Algunas no están hoy en ningún banco: se quedan por si entran.
 */
export const UNKIND = new Set(`
  RATA CERDO CERDA COCHINO JABALI BURRO ASNO FOCA BALLENA ELEFANTE VACA BUEY MERLUZA MONO SAPO GALLINA BABOSA GUSANO ZORRO TOPO PAVO BICHO INSECTO LARVA PULGON MOSCA
  PIOJO CULEBRA SERPIENTE ESCARABAJO COCHINILLA RENACUAJO OGRO BRUJA MOMIA FANTASMA ESQUELETO PAYASO BUFON GIGANTE CAPULLO FOLLAJE
  TORPE PESADO LENTO PEQUEÑO DIMINUTO CALLADO RUIDOSO FALSO AVARO EXTRAÑO ANTIGUO BARATO CERO FEO GORDO ENANO TONTO BOBO SOLITARIO
  LADRON ROBO CHORIZO MENTIRA FARSA ENGAÑO ENGAÑAR TRAMPA TRAMPILLA FALSIFICAR DELATAR ACUSAR FURTIVO COMPLICE
  BASURA CHATARRA PLOMO MIEDO SUSTO PESADILLA LLORAR GRITO GRITAR CHILLAR PEGAR PICAR PICADURA ARAÑAZO ROMPER PERDER PERDIDO HUIR ESCAPAR
  DAÑO ERROR QUEJA TRAGEDIA AVERIA TOXICO MULTA ABUCHEO MAREO TORMENTA CICATRIZ LEGAÑA MOCO CACA TOS TOSER MANCHA ARRUGA MALEZA ORTIGA
  MARCHITO NERVIOSO HAMBRE CALABAZA SUEGRA DESPEDIDA ADIOS RAPE GRASA HOCICO LADRAR
  MALO CRUEL TACAÑO GLOTON VILLANO TRAIDOR RIVAL INTRUSO FIERA FEROZ REPTIL CARCOMA VERRUGA PANZA VIEJO POBRE MENDIGO HUERFANO NENE TRISTE ABURRIDO TEMIBLE ESPANTOSO
  ORINAL CALABOZO CELDA RUINA ESCUPIR BERRINCHE CASTIGO PELEA LUCHA ATAQUE EXPULSAR GORILA CHIMPANCE HIENA CAMELLO DROMEDARIO CAIMAN TRIPA BABERO USADO CANCELAR LOCO CALVO
  CIEGO SORDO RUDO TOSCO PILLO ARISCO TOZUDO TRUHAN COBARDE GRANUJA BUITRE VIBORA ALACRAN ESCORPION CUCARACHA MOFETA ROEDOR IGUANA RES JAMELGO CARROÑA DELITO SOBORNO BURLA
  CHISME ENFADO FURIOSO DELGADO GULA MOHO PRINGOSO INSIPIDO EMPACHO CRUDO SALIVA MORENO DIETA PELIRROJO ROTO SOLO PALIDO NOVATO AFONICO EXHAUSTO RIGIDO GRUESO DENSO YETI
  MAMUT CACHALOTE BELUGA TEJON HURON CASTOR ALCE LIRON BORREGO GRIPE FIEBRE CATARRO DOLOR HERIDA CAIDA CHICHON MORATON RASGUÑO SABAÑON FALLAR HUNDIR RENDIRSE PETARDO
  PRECIPICIO ALUD RARO MUDO MUGRE ROÑA PODRIDO APESTAR HEDOR VISCOSO ERUCTO CHAPUZA GRUMO ALIEN CAMALEON MILPIES MURCIELAGO BOA ESPECTRO QUIMERA MEJUNJE BOÑIGA EXCREMENTO
  ESTIERCOL POCILGA PULGA GARRAPATA PLAGA TABANO HOLGAZAN TERCO FLOJO SOSO TARUGO TRASTO HARAPO MONIGOTE CUERVO GRAJO OCA NABO AVESTRUZ CLUECA RUMIANTE LODO FANGO BARRIGA
  COZ EMBESTIR MOLESTAR GRUÑIR REBUZNO ALCORNOQUE IMPACIENTE SUCIO HARTO GOLPE BULTO POLILLA FIDEO ANCIANO FUGITIVO POLIZON MORDER OSA NEGRO MATA HEMBRA PUPA COSTRA LEJIA
  REGAÑAR AMARGO CALLAR LACAYO VASALLO MORRO
`.trim().split(/\s+/));

/** Lo que no puede leerse por casualidad, ni en otra columna del tablero ni en el trozo de una palabra partida («OBSTA | CULOS»). */
const UGLY = /PUT[AO]|CULO|CACA|PEDO|PIPI|TETA|SEXO|PENE|MIERDA|MEAR|MEAS|MOCO|COÑO|POLLA|JODE|CABRON|ZORRA|NAZI|MORO|NEGR[AO]|TONT[AO]|BOB[AO]|LOC[AO]|LEL[AO]|LERD[AO]|IDIOTA|IMBECIL|INUTIL|GORD[AO]|FE[AO]|ENAN[AO]|MARIC|BURR[AO]|CERD[AO]|VACA|FOCA|RATA|ASCO|ODIO|MATAR|MATO|MUERTE|MUERE|MORIR|DROGA|PORRO/;
const UGLY_PIECE = new RegExp(`^(?:PIS|MEO|${UGLY.source})S?$`);
/** En una columna se busca dentro de lo que se lee: salta alguna vez de más («OFEAR»), y solo cuesta otro intento. */
const ugly = (text) => text.length > 2 && (UGLY.test(text) || (text.length > 3 && findBadWord(text) !== null));

/** Palabras tan corrientes que salen en cualquier pista: que estén en el mensaje no quita ninguna pista. Las de 1 y 2 letras, tampoco. */
export const COMMON = new Set('QUE POR LOS LAS UNA UNO UNOS UNAS CON SIN DEL MUY MAS MIS TUS SUS NOS HAY SON SER ERES ESTA ESTE ESTO ESTAS ESTAN PARA PERO COMO ESE ESA ESO CADA TODO TODA TODOS TODAS CUANDO DONDE QUIEN DESDE HASTA ENTRE SOBRE TIENE TIENES HACE HACES FUE VAS VAN DOS TRES BIEN NADA ALGO TAN YA'.split(' '));

/* ───────── el mensaje, en hojas ───────── */

/** Las palabras del mensaje como se juegan: «¡Feliz cumpleaños!» → ['FELIZ', 'CUMPLEAÑOS']. Lo que no son letras se cae. */
export const messageWords = (message) => String(message ?? '').split(/\s+/).map(onlyLetters).filter(Boolean);

/**
 * ¿Cabe? Solo medidas; lo que dice lo mira el filtro.
 * @returns {null | { reason: 'empty'|'words'|'letters'|'rare', letter?: string, max?: number }} null = cabe
 */
export function messageProblem(message) {
  const words = messageWords(message), text = words.join('');
  if (!text) return { reason: 'empty' };
  if (words.length > MESSAGE.words) return { reason: 'words', max: MESSAGE.words };
  if (text.length > MESSAGE.letters) return { reason: 'letters', max: MESSAGE.letters };
  for (const [letter, max] of Object.entries(MESSAGE.rare)) if (text.split(letter).length - 1 > max) return { reason: 'rare', letter, max };
  return null;
}

const VOWEL = /[AEIOU]/;
/** ¿Se puede cortar la palabra antes de la letra i sin partir una sílaba? Aproximado: basta para «CUMPLE|AÑOS» o «ENHORA|BUENA». */
function cutsWell(word, i) {
  const [before, here, after] = [word[i - 1], word[i], word[i + 1]];
  if (VOWEL.test(here)) return /[AEO]/.test(here) && /[AEO]/.test(before);
  if (!after || !(VOWEL.test(after) || (/[LR]/.test(after) && /[BCDFGPT]/.test(here)) || /^(?:CH|LL|RR)$/.test(here + after))) return false;
  return !((/[LR]/.test(here) && /[BCDFGPT]/.test(before)) || /^(?:CH|LL|RR)$/.test(before + here));
}
/** ¿Un trozo que no se puede enseñar solo en una hoja? Ni feo, ni de los que quedan mal («VACA | CIONES»). */
const badPiece = (text) => UNKIND.has(text) || UNKIND.has(text.replace(/E?S$/, '')) || UGLY_PIECE.test(text) || findBadWord(text) !== null;
/** Parte una palabra que no cabe en una hoja en trozos parecidos, por una sílaba y de 4 letras o más si se puede, y sin trozos feos. */
function split(word) {
  const max = MESSAGE.sheetRows, parts = Math.ceil(word.length / max), want = word.length / parts;
  const best = (rest, left) => {
    if (left === 1) return { cost: rest !== word && badPiece(rest) ? 100 : 0, cuts: [rest] };
    let found = { cost: Infinity, cuts: [] };
    for (let i = Math.max(1, rest.length - max * (left - 1)); i <= Math.min(max, rest.length - 1); i += 1) {
      const head = rest.slice(0, i), tail = best(rest.slice(i), left - 1);
      const cost = Math.abs(i - want) + (cutsWell(rest, i) ? 0 : 3) + (Math.min(i, rest.length - i) < 4 ? 3 : 0) + (badPiece(head) ? 100 : 0) + tail.cost;
      if (cost < found.cost) found = { cost, cuts: [head, ...tail.cuts] };
    }
    return found;
  };
  return best(word, parts).cuts;
}
/**
 * Reparte las palabras en las menos hojas posibles y, a igualdad, lo más parejas que se pueda. Una palabra corta entre dos muy largas
 * puede quedarse sola («HAY PIZZA | HOY»): solo se parten las que no caben enteras en una hoja.
 * @returns {Array<{ words: string[], cut: boolean }>} cut: la primera sigue a la última de la hoja anterior, sin espacio
 */
export function messageSheets(message) {
  const units = messageWords(message).flatMap((word) => split(word).map((text, i) => ({ text, cut: i > 0 })));
  const best = [{ cost: 0, from: 0 }];
  for (let to = 1; to <= units.length; to += 1) {
    best[to] = { cost: Infinity, from: 0 };
    for (let from = to - 1, rows = 0; from >= 0; from -= 1) {
      rows += units[from].text.length;
      if (rows > MESSAGE.sheetRows) break;
      const cost = best[from].cost + 1000 + rows * rows;
      if (cost < best[to].cost) best[to] = { cost, from };
    }
  }
  const sheets = [];
  for (let to = units.length; to > 0; to = best[to].from) sheets.unshift({ words: units.slice(best[to].from, to).map((u) => u.text), cut: units[best[to].from].cut });
  return sheets;
}

/* ───────── bancos preparados ───────── */

/** Letra de la palabra que puede caer en la columna sin salirse del tablero (5 a cada lado: caben en 390 de ancho). */
const spots = (key, letter) => [...key].flatMap((c, i) => (c === letter && i <= CROSSWORDS.maxSide && key.length - 1 - i <= CROSSWORDS.maxSide ? [i] : []));
/** Lo que cuesta de más cada edad (`z`) según la pista de quien lo recibe. Con la fácil, las de 5.º y 6.º no salen nunca. */
const AGE = Object.freeze({ easy: [0, 5], hard: [2, 0, 1] });

/**
 * Ordena los bancos por letra. Se hace una vez, al arrancar (o si cambian los bancos).
 * @param {Record<string, { words: object[] }>} banks por id de mapa, más EXTRA_BANK
 */
export function prepareMessageBanks(banks) {
  const entries = new Map(), byLetter = { easy: {}, hard: {} }, perMap = { easy: {}, hard: {} };
  for (const [map, bank] of Object.entries(banks)) {
    for (const q of bank.words) {
      const key = boardText(q.w);
      entries.set(`${map}:${q.w}`, q);
      if (key.length < MESSAGE.wordMin || key.length > MESSAGE.wordMax || UNKIND.has(key) || UNKIND.has(key.replace(/E?S$/, ''))) continue;
      const word = { map, w: q.w, key, said: saidIn(q) };
      for (const letter of new Set(key)) {
        const at = spots(key, letter);
        if (!at.length) continue;
        for (const level of ['easy', 'hard']) {
          const age = AGE[level][q.z - 1];
          if (age === undefined) continue;
          const cost = age + 0.8 * Math.max(0, key.length - 6) + (level === 'hard' && key.length === 3 ? 2 : 0) - (level === 'easy' && q.img ? 0.5 : 0);
          (byLetter[level][letter] ??= []).push({ word, at, cost });
          perMap[level][map + letter] = (perMap[level][map + letter] ?? 0) + 1;
        }
      }
    }
  }
  return { entries, byLetter, perMap };
}

/**
 * Con qué palabras se monta un mensaje según su fondo. Los de los doce primeros mapas, con los bancos de esos doce y el extra, como siempre: que
 * haya mapas nuevos no los cambia. Los de un mapa nuevo, con los mismos y el suyo; se ordenan la primera vez que alguien lo elige.
 * @param {Record<string, { words: object[] }>} banks @returns {(map?: string) => ReturnType<typeof prepareMessageBanks>}
 */
export function messageShelf(banks) {
  const first = Object.fromEntries(Object.entries(banks).filter(([id]) => !NEW_MAPS.includes(id))), base = prepareMessageBanks(first), own = new Map();
  return (map) => {
    if (!NEW_MAPS.includes(map) || !banks[map]) return base;
    if (!own.has(map)) own.set(map, prepareMessageBanks({ ...first, [map]: banks[map] }));
    return own.get(map);
  };
}

/* ───────── montaje ───────── */

/** Lo que se pone y se quita al final de una palabra corta: FAMA y FAMOSO, NIÑO y NIÑA. A sameFamily() se le escapan. */
const ENDING = /(?:[AEO]|IT[AO]|OS[AO]|ER[AO]|ERIA|ISTA|AD[AO]|AZO|ILL[AO]|ON|AL|AR)?S?$/;
const roots = new Map();
export function rootOf(key) {
  if (!roots.has(key)) { const root = key.replace(ENDING, ''); roots.set(key, root.length < 3 ? key : root); }
  return roots.get(key);
}
export const kin = (a, b) => sameFamily(a, b) || rootOf(a) === rootOf(b);

/** ¿Alguna palabra del mensaje se lee en esta entrada (ella misma, su familia o sus pistas)? */
function tellsMessage(word, said) {
  return said.some((m) => (m.length < 4 ? word.key === m || word.said.has(m)
    : word.key.includes(m) || kin(word.key, m) || says(word.said, m) || [...word.said].some((t) => t.length >= 4 && sameFamily(t, m))));
}
const spoil = (a, b) => a.key === b.key || kin(a.key, b.key) || says(a.said, b.key) || says(b.said, a.key);

/**
 * ¿Se lee algo feo de arriba abajo en otra columna? Mira hoja a hoja y no se fía de los huecos entre palabras: puede que casi no se vean.
 * @param {Array<[string, number]>} rows @param {number[]} sizes filas de cada hoja @param {number} [side] letras a cada lado, como mucho
 */
export function uglyColumn(rows, sizes, side = CROSSWORDS.maxSide) {
  let from = 0;
  for (const size of sizes) {
    const sheet = rows.slice(from, from += size).map(([w, at]) => [boardText(w), at]);
    for (let d = -side; d <= side; d += 1) {
      if (d !== 0 && sheet.map(([key, at]) => key[at + d] ?? ' ').join('').split(' ').some(ugly)) return true;
    }
  }
  return false;
}

/** Un intento: las letras con menos palabras, primero; en cada fila, la más barata que no choque con las ya puestas. */
function attempt(letters, pools, blocked, extra, rng) {
  const rows = new Array(letters.length), used = [];
  const order = letters.map((letter, i) => ({ i, n: pools[letter]?.length ?? 0, r: rng() })).sort((a, b) => a.n - b.n || a.r - b.r);
  const lengths = {};
  for (const { i } of order) {
    let best = null, cost = Infinity;
    const other = extra.other(letters[i]);
    for (const item of pools[letters[i]] ?? []) {
      const { word } = item;
      const c = item.cost + (word.map === extra.map ? 0 : other) + (extra.seen.has(word.key) ? MESSAGE.seen : 0) + rng() * 8 + 0.6 * (lengths[word.key.length] ?? 0);
      if (c < cost && !blocked(word) && !used.some((one) => spoil(one, word))) { best = item; cost = c; }
    }
    if (!best) return { missing: letters[i] };
    used.push(best.word);
    lengths[best.word.key.length] = (lengths[best.word.key.length] ?? 0) + 1;
    rows[i] = [best.word.w, rng.pick(best.at), ...(best.word.map === extra.map ? [] : [best.word.map])];
  }
  return { rows };
}

/**
 * Monta el crucigrama de un mensaje.
 * @param {ReturnType<typeof prepareMessageBanks>} prepared
 * @param {{ message: string, clues: 'easy'|'hard', map: string, seed: string|number, seen?: Iterable<string> }} p
 *   message: ya limpio y filtrado (con o sin tildes) · clues: clueLevel() de quien lo recibe · map: el fondo elegido
 *   seen: palabras de los últimos mensajes que ha recibido (messageRows() de cada uno): se evitan, pero no se prohíben
 * @returns {{ ok: true, board: object } | { ok: false, reason: 'empty'|'words'|'letters'|'rare'|'build', letter?: string, max?: number }}
 */
export function buildMessage(prepared, { message, clues, map, seed, seen = [] }) {
  const problem = messageProblem(message);
  if (problem) return { ok: false, ...problem };
  const words = messageWords(message), sheets = messageSheets(message);
  const level = clues === 'easy' ? 'easy' : 'hard', letters = [...words.join('')], pools = prepared.byLetter[level];
  const sizes = sheets.map((sheet) => sheet.words.join('').length);
  const said = [...new Set(words)].filter((m) => m.length >= 3 && !COMMON.has(m));
  const known = new Map();
  const blocked = (word) => {
    if (!known.has(word)) known.set(word, words.includes(word.key) || tellsMessage(word, said));
    return known.get(word);
  };
  const rng = createRng(`mensaje:${seed}:${words.join(' ')}`);
  const extra = {
    map, seen: new Set([...seen].map(boardText)),
    other: (letter) => ((prepared.perMap[level][map + letter] ?? 0) < MESSAGE.fewWords ? MESSAGE.otherMapFew : MESSAGE.otherMap),
  };
  let got, done = false;
  // casi siempre sale a la primera; los reintentos son para muchas letras flojas a la vez, o si en otra columna se lee algo feo
  for (let i = 0; i < 40 && !done; i += 1) { got = attempt(letters, pools, blocked, extra, rng); done = Boolean(got.rows) && !uglyColumn(got.rows, sizes); }
  if (!done) return { ok: false, reason: 'build', ...(got.missing ? { letter: got.missing } : {}) };
  let n = 0;
  const h = sheets.map((sheet) => {
    const g = sheet.words.map((w) => w.length);
    const r = got.rows.slice(n, n += g.reduce((a, b) => a + b, 0));
    return { g, ...(sheet.cut ? { cut: true } : {}), r };
  });
  return { ok: true, board: { v: MESSAGE_VERSION, m: map, s: String(message).trim().replace(/\s+/g, ' '), h } };
}

/** Lo que dice Lumi al descubrirlo: la de su grupo si es uno de los propuestos; si no, una que vale para cualquiera. @param {object} proposals propuestos.json */
export function messagePhrase(proposals, message, seed) {
  const same = messageWords(message).join(' ');
  const group = proposals.grupos.find((g) => g.mensajes.some((m) => messageWords(m).join(' ') === same));
  return createRng(`frase:${seed}:${same}`).pick(group?.frases ?? proposals.frases);
}

/* ───────── del envío guardado al tablero ───────── */

const rowsOf = (board) => board.h.flatMap((sheet) => sheet.r);
/** Palabras de las filas de un mensaje guardado, para el `seen` del siguiente. @returns {string[]} */
export const messageRows = (board) => rowsOf(board).map(([w]) => w);
/**
 * El mismo tablero con una copia de sus pistas (unos 4 KB). Es lo que se guarda con el envío: así, si después se corrige o se quita una
 * palabra de los bancos, el que ya está enviado sigue igual. Lleva la solución: no sale nunca del servidor.
 */
export const withTexts = (prepared, board) => ({
  ...board, q: rowsOf(board).map(([w, , map = board.m]) => { const { e, h, x, img } = prepared.entries.get(`${map}:${w}`); return { e, h, ...(x ? { x } : {}), ...(img ? { img } : {}) }; }),
});

/**
 * El Puzzle que usan newBoard, tryWord, useHelp, trySecret y boardView. Una sola columna para todas las hojas.
 * @param {ReturnType<typeof prepareMessageBanks>} prepared @param {object} board lo guardado @param {{ id: string, phrase?: string|null }} opts
 *   phrase: lo que dice Lumi al descubrirlo
 * @returns {null | object} un Puzzle más `sheets: [{ from, to, words: [{ from, len }], cut }]` (filas desde 0, `to` sin incluir);
 *   null si es de otro formato, o si no lleva sus textos y nombra una palabra que ya no existe
 */
export function openMessage(prepared, board, { id, phrase = null }) {
  if (board?.v !== MESSAGE_VERSION) return null;
  const packed = rowsOf(board);
  const texts = board.q ?? packed.map(([w, , map = board.m]) => prepared.entries.get(`${map}:${w}`));
  if (texts.length !== packed.length || texts.some((q) => !q)) return null;
  const layout = boardLayout(packed.map(([w, at]) => ({ at, len: boardText(w).length })));
  let row = 0;
  const sheets = board.h.map((sheet) => {
    const from = row;
    const words = sheet.g.map((len) => { const word = Object.freeze({ from: row, len }); row += len; return word; });
    return Object.freeze({ from, to: row, words: Object.freeze(words), cut: Boolean(sheet.cut) });
  });
  return Object.freeze({
    id, kind: 'message', map: board.m, zone: null, n: null, tier: prizeTier({ kind: 'message' }),
    rev: createHash('sha256').update(JSON.stringify([board.s, packed])).digest('hex').slice(0, 10),
    secret: board.s ? Object.freeze({ w: board.s, key: messageWords(board.s).join(''), t: phrase }) : null,      // null: unos deberes con las palabras del docente y sin secreta (lib/ownWords.js)
    col: board.s ? layout.col : null, cols: layout.cols, sheets: Object.freeze(sheets),
    rows: Object.freeze(packed.map(([w, at], i) => Object.freeze({
      w, key: boardText(w), at: board.s ? at : null, start: layout.starts[i], e: texts[i].e, h: texts[i].h, x: texts[i].x ?? null, img: texts[i].img ?? null,
    }))),
  });
}
