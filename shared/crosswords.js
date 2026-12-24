// Crucigramas (docs/CRUCIGRAMAS.md): reglas que comparten el servidor y el cliente. Todo son funciones puras: aquí no se
// sabe ninguna solución. El servidor manda; el cliente usa lo mismo para pintar precios, estrellas y lo que falta por abrir.

/* ───────── mapas, zonas e identificadores ───────── */

/** Los doce mapas, en su orden. El nombre es el que se enseña. */
export const CROSSWORD_MAPS = Object.freeze([
  ['barrio', 'El barrio'], ['campamento', 'El campamento'], ['atracciones', 'El parque de atracciones'], ['pirata', 'La isla pirata'],
  ['abuela', 'La casa de la abuela'], ['hotel', 'El Gran Hotel'], ['teatro', 'El teatro'], ['detectives', 'La agencia de detectives'],
  ['puerto', 'El puerto'], ['jardin', 'El jardín secreto'], ['jugueteria', 'La juguetería'], ['robots', 'La ciudad de los robots'],
].map(([id, name], i) => Object.freeze({ id, name, order: i + 1 })));
export const CROSSWORD_MAP_IDS = Object.freeze(CROSSWORD_MAPS.map((m) => m.id));

export const CROSSWORDS = Object.freeze({
  perMap: 20,
  perZone: 5,
  zones: 4,
  // tablero
  maxCols: 11,              // caben en un móvil de 390 de ancho
  maxSide: 5,               // letras que puede haber a cada lado de la columna secreta
  wordMin: 3, wordMax: 10,
  secretMin: 4, secretMax: 9,
  // desbloqueos (se abre jugando, nunca pagando)
  mapsOpen: 3,              // mapas abiertos desde el principio
  donePerMap: 8,            // cada tantos crucigramas terminados, en los mapas que sean, se abre otro mapa
  donePerZone: 4,           // terminados en una zona para abrir la siguiente
  // adivinar la palabra secreta antes de tiempo
  secretTries: 3,
  // diario
  dailyStreakEvery: 7,      // cada tantos días seguidos, un cofre
  // enviar a un amigo
  sendsPerDay: 10, sendsPerFriendPerDay: 3, sendsPending: 20, sendDays: 7, sentPaidPerDay: 3,
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** 'pirata-07' */
export const mapPuzzleId = (map, n) => `${map}-${String(n).padStart(2, '0')}`;
export const dailyPuzzleId = (day) => `d-${day}`;
/**
 * Qué crucigrama es: { kind: 'map', map, n, zone } · { kind: 'daily', day } · { kind: 'online', level, n } · { kind: 'message', id } (un
 * mensaje secreto, §12) · null si no se reconoce.
 */
export function parsePuzzleId(id) {
  const text = typeof id === 'string' ? id : '';
  const message = /^m-([1-9]\d{0,14})$/.exec(text);       // antes que los mapas: 'm-10' también tiene esa forma
  if (message) return { kind: 'message', id: Number(message[1]) };
  const map = /^([a-z]+)-(\d{2})$/.exec(text);
  if (map) {
    const n = Number(map[2]);
    return CROSSWORD_MAP_IDS.includes(map[1]) && n >= 1 && n <= CROSSWORDS.perMap ? { kind: 'map', map: map[1], n, zone: zoneOf(n) } : null;
  }
  if (text.startsWith('d-') && DAY.test(text.slice(2))) return { kind: 'daily', day: text.slice(2) };
  const online = /^o-([123])-(\d{3})$/.exec(text);
  return online ? { kind: 'online', level: Number(online[1]), n: Number(online[2]) } : null;
}
export const zoneOf = (n) => Math.ceil(n / CROSSWORDS.perZone);

/* ───────── letras ───────── */

/** Teclado: tres filas, con la Ñ en su sitio. */
export const KEY_ROWS = Object.freeze(['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNM']);
export const LETTERS = Object.freeze([...KEY_ROWS.join('')].sort((a, b) => a.localeCompare(b, 'es')));
const LETTER_SET = new Set(LETTERS);

/** Como se juega en el tablero: mayúsculas, sin tildes ni diéresis; la Ñ se queda. «brújula» → «BRUJULA», «pingüino» → «PINGUINO». */
export const boardText = (text) => String(text ?? '').normalize('NFC').toUpperCase().replace(/Ñ/g, '\u0001').normalize('NFD').replace(/\p{M}/gu, '').replace(/\u0001/g, 'Ñ');
/** Solo las letras del tablero, para lo que se teclea o se pega: «  ca-ña 2» → «CAÑA». */
export const onlyLetters = (text) => [...boardText(text)].filter((c) => LETTER_SET.has(c)).join('');
export const isLetter = (c) => LETTER_SET.has(c);
/** Las letras de una palabra ya resuelta tal como se escriben, con sus tildes («JAMÓN» → J A M Ó N); null si no son las de esas casillas. */
export function writtenLetters(word, cells) {
  const letters = [...String(word ?? '').normalize('NFC').toUpperCase()].filter((c) => LETTER_SET.has(boardText(c)));
  return letters.length === cells.length && letters.every((c, i) => boardText(c) === cells[i]) ? letters : null;
}

/**
 * Compara lo escrito con la respuesta, letra a letra. Las malas se borran; las buenas se quedan.
 * @param {string} answer respuesta (con o sin tildes) @param {string} given lo escrito
 * @returns {{ ok: boolean, cells: Array<string|null> } | null} null si no tiene las letras justas (no cuenta como intento)
 */
export function checkWord(answer, given) {
  const right = [...boardText(answer)];
  const typed = [...onlyLetters(given)];
  if (typed.length !== right.length) return null;
  const cells = right.map((c, i) => (typed[i] === c ? c : null));
  return { ok: cells.every(Boolean), cells };
}

/** Colocación del tablero: la columna secreta y dónde empieza cada fila. @param {Array<{ at: number, len: number }>} rows */
export function boardLayout(rows) {
  const col = Math.max(...rows.map((r) => r.at));
  return { col, cols: Math.max(...rows.map((r) => col - r.at + r.len)), starts: rows.map((r) => col - r.at) };
}

/* ───────── ayudas y estrellas ───────── */

/** 1.º a 3.º, pista fácil; 4.º a 6.º, de reto. En Ajustes se puede elegir. */
export const CLUE_SETTINGS = Object.freeze(['auto', 'easy', 'hard']);
export const clueLevel = (grade, setting = 'auto') => (setting === 'easy' || setting === 'hard' ? setting : grade <= 3 ? 'easy' : 'hard');

/**
 * Ayudas: objetos que se GANAN jugando, se guardan en la cuenta y se gastan (docs/CRUCIGRAMAS.md §6.12). Ninguna es gratis ni se
 * paga dentro de la partida; `price` es lo que cuesta una en la tienda.
 *   letter  Linterna: destapa la casilla elegida de una fila (o la primera vacía)
 *   column  Llave: destapa la casilla de la columna secreta de una fila (y la letra de la palabra secreta)
 *   sweep   Escoba: apaga en el teclado `HELP_RULES.sweepLetters` letras que no están en esa palabra (una vez por fila)
 *   word    Susurro de Lumi: la fila entera. La más rara. Esa fila no da premio y quita una estrella.
 */
export const HELPS = Object.freeze({
  letter: Object.freeze({ id: 'letter', name: 'Linterna', price: 30 }),
  column: Object.freeze({ id: 'column', name: 'Llave', price: 40 }),
  sweep: Object.freeze({ id: 'sweep', name: 'Escoba', price: 20 }),
  word: Object.freeze({ id: 'word', name: 'Susurro de Lumi', price: 100 }),
});
export const HELP_IDS = Object.freeze(Object.keys(HELPS));
export const HELP_RULES = Object.freeze({
  sweepLetters: 8,
  stars3: 2, stars2: 5,       // ayudas como mucho para 3 y para 2 estrellas (con más, 1)
  max: 99,                    // las que caben de cada clase; lo que sobra se pierde
  buyPerDay: 5,               // compras al día, sumando las cuatro
});
/**
 * De dónde salen. `perDay` y `perWeek` (de lunes a domingo): veces que paga esa fuente. Los números salen de la simulación de
 * §6.12: entre 0,4 y 0,7 por crucigrama para un jugador medio. La barra es la que asegura que nadie pase tres días sin ganar nada.
 */
export const HELP_SOURCES = Object.freeze({
  welcome: Object.freeze({ lot: Object.freeze({ letter: 2, column: 1, sweep: 2, word: 1 }) }),   // al terminar el tutorial, una vez por cuenta
  bar: Object.freeze({ every: 3, cycle: Object.freeze(['letter', 'sweep', 'column', 'letter', 'sweep', 'word']) }),   // cada 3 terminados por primera vez, la siguiente de la rueda
  secret: Object.freeze({ lot: Object.freeze({ sweep: 1 }), perWeek: 1, minHidden: 2 }),         // adivinar la secreta con 2 letras o más sin destapar
  daily: Object.freeze({ lot: Object.freeze({ letter: 1 }), perWeek: 1 }),                       // el de hoy, hecho hoy: el primero de la semana
  streak: Object.freeze({ lot: Object.freeze({ word: 1 }) }),                                    // cada CROSSWORDS.dailyStreakEvery días seguidos, con el cofre
  map: Object.freeze({ lot: Object.freeze({ word: 1 }) }),                                       // un mapa entero, la primera vez
  online: Object.freeze({ lot: Object.freeze({ sweep: 1 }), perWeek: 1 }),                       // terminar una partida en línea que da premio
  sent: Object.freeze({ lot: Object.freeze({ letter: 1 }), perWeek: 1 }),                         // un envío terminado: gana quien lo envió y quien lo jugó
  chest: Object.freeze({ silver: 1, gold: 2, perWeek: 1 }),                                      // al azar, dentro del primer cofre de plata u oro de la semana
});
/** Ayuda que da la barra al llegar a `done` terminados por primera vez, o null. */
export function barHelp(done) {
  const { every, cycle } = HELP_SOURCES.bar;
  return done > 0 && done % every === 0 ? cycle[(done / every - 1) % cycle.length] : null;
}
/** Estrellas al terminar (y las que quedan mientras se juega). `told` = filas de Susurro de Lumi: con una ya son 2; con dos, 1. */
export function crosswordStars({ helps = 0, told = 0 } = {}) {
  if (helps <= HELP_RULES.stars3 && told === 0) return 3;
  return helps <= HELP_RULES.stars2 && told <= 1 ? 2 : 1;
}

/* ───────── premios ───────── */

/** Por zona (y por nivel en línea): monedas y experiencia de cada fila acertada la primera vez que se termina. */
export const ROW_COINS = Object.freeze([2, 3, 4, 5]);
export const ROW_XP = Object.freeze([14, 17, 21, 25]);
export const CROSSWORD_PRIZES = Object.freeze({
  xpDone: 20,                 // terminar por primera vez, con al menos la mitad de las filas propias
  coinsPerStar: 10,           // cada estrella nueva (también al repetir)
  secretPerLetter: 2, secretMax: 12,   // adivinar la secreta: por cada letra suya aún tapada
  zoneCoins: 25,              // terminar las 5 de una zona
  mapCoins: 100, mapGems: 3, mapChest: 'silver',
  dailyCoins: 60,             // el de hoy, hecho hoy (como el Reto diario)
  dailyChest: 'silver',       // cada CROSSWORDS.dailyStreakEvery días seguidos
  sentCoins: 10, sentXp: 40,  // uno que te envía un amigo (los sentPaidPerDay primeros del día)
  onlinePlay: 10, onlineWin: 40,
  onlineRowXp: 14,
});
/** Grupo de premios de un crucigrama, 0 a 3: en los mapas, su zona; el diario paga como la segunda. */
export const prizeTier = (puzzle) => (puzzle?.kind === 'map' ? puzzle.zone - 1 : 1);

export const secretPrize = (hidden) => Math.min(CROSSWORD_PRIZES.secretMax, Math.max(0, hidden) * CROSSWORD_PRIZES.secretPerLetter);
/** Con menos de la mitad de las filas acertadas por uno mismo, el crucigrama cuenta como hecho pero no paga: ni filas, ni estrellas. */
export const earnsPrize = ({ rows, own }) => own * 2 >= rows;

/**
 * Lo que paga terminar un crucigrama en solitario. Pura: el servidor le pasa lo que ya se había cobrado.
 * @param {{ kind: 'map'|'daily'|'sent', tier: number, rows: number, own: number, stars: number, paidStars?: number, paid?: boolean,
 *           secretHidden?: number, onTime?: boolean, sentPaid?: boolean }} p
 *   own = filas acertadas por uno mismo · paidStars = estrellas ya cobradas · paid = ya se cobró lo demás · secretHidden = letras de
 *   la secreta que faltaban al adivinarla (0 = no se adivinó antes) · onTime = diario del día, hecho en su día · sentPaid = queda pago por envíos hoy
 * @returns {{ coins: number, xp: number, gameCoins: number, bonusCoins: number, paidStars: number, parts: { rows: number, stars: number, secret: number, daily: number, sent: number } }}
 *   gameCoins va con el tope diario de monedas por jugar; bonusCoins (el diario) no, como el Reto diario.
 */
export function crosswordPrize({ kind, tier, rows, own, stars, paidStars = 0, paid = false, secretHidden = 0, onTime = false, sentPaid = false }) {
  const parts = { rows: 0, stars: 0, secret: 0, daily: 0, sent: 0 };
  const out = (xp, nextStars) => {
    const gameCoins = parts.rows + parts.stars + parts.secret + parts.sent;
    return { coins: gameCoins + parts.daily, xp, gameCoins, bonusCoins: parts.daily, paidStars: nextStars, parts };
  };
  if (!earnsPrize({ rows, own })) return out(0, paidStars);
  if (kind === 'sent') {
    if (!paid && sentPaid) parts.sent = CROSSWORD_PRIZES.sentCoins;
    return out(!paid && sentPaid ? CROSSWORD_PRIZES.sentXp : 0, 0);
  }
  parts.stars = Math.max(0, stars - paidStars) * CROSSWORD_PRIZES.coinsPerStar;
  if (paid) return out(0, Math.max(paidStars, stars));
  parts.rows = own * ROW_COINS[tier];
  parts.secret = secretPrize(secretHidden);
  if (kind === 'daily' && onTime) { parts.daily = CROSSWORD_PRIZES.dailyCoins; parts.rows = 0; parts.stars = 0; }
  return out(own * ROW_XP[tier] + CROSSWORD_PRIZES.xpDone, Math.max(paidStars, stars));
}

/* ───────── desbloqueos ───────── */

/** Crucigramas terminados que hacen falta (en los mapas que sean) para abrir el mapa número `order` (1-12). */
export const doneToOpenMap = (order) => Math.max(0, order - CROSSWORDS.mapsOpen) * CROSSWORDS.donePerMap;
export const mapOpen = (order, doneTotal) => doneTotal >= doneToOpenMap(order);
/** ¿Está abierta la zona (1-4)? @param {number[]} doneByZone terminados en cada zona de ese mapa */
export const zoneOpen = (zone, doneByZone) => zone <= 1 || doneByZone.slice(0, zone - 1).every((n) => n >= CROSSWORDS.donePerZone);

/* ───────── en línea y envíos ───────── */

export const CROSSWORD_ONLINE = Object.freeze({
  modes: Object.freeze({
    race: Object.freeze({ id: 'race', name: 'Carrera', min: 2, max: 6, minutes: 8 }),
    duo: Object.freeze({ id: 'duo', name: 'A dúo', min: 2, max: 2, minutes: 15 }),
  }),
  levels: Object.freeze({ 1: '1.º y 2.º', 2: '3.º y 4.º', 3: '5.º y 6.º' }),
  helps: Object.freeze({ race: 3, duo: 4 }),   // las mismas para todos (Linterna, Llave o Escoba); no gastan las guardadas ni hay Susurro
  lastCallSeconds: 60,       // carrera: desde que alguien termina, lo que queda para los demás
});
/** Gestos para contestar a un envío: índices de esta lista, nunca texto. */
export const SEND_GESTURES = Object.freeze(['¡Muy bien!', '¡Casi!', '¡Qué difícil!', '¡Gracias!', '¡Otro, otro!', '¡Quiero la revancha!']);
