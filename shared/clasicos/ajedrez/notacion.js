// Clásicos · AJEDREZ: cómo se escribe y cómo se dice una jugada. Funciones puras. Lo usan las pantallas; el servidor no lo necesita.
//
//   san(pos, move)          'Cf3' · 'exd5' · 'Tad1' · '0-0' · 'e8=D+' · 'Dxf7#'. Con { lang: 'en' }, las letras y el enroque de los programas: 'Nf3', 'O-O'
//   words(pos, move)        'Caballo a f3, come peón, jaque', para leer en voz alta. Con { spell: true }, 'Caballo a efe tres'
//   parseSan(pos, text)     la jugada legal que se escribe así, o null
//   history(game)           toda la partida: [{ n, color, move, san, words }]
//   toPgn(game, tags)       para abrirla en otro programa (en inglés, como manda el formato)
// `pos` es siempre la posición de ANTES de la jugada, y `move`, una de legalMoves().
import { applyMove, attackersOf, hasMoves, inCheck, legalFrom, legalMoves, pieceAt, toFen } from './reglas.js';
import { movesOf, newGame, play } from './partida.js';

const LETTERS = { es: { k: 'R', q: 'D', r: 'T', b: 'A', n: 'C', p: '' }, en: { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' } };
/** Los nombres. `the`: con su artículo. */
export const NAMES = Object.freeze({ k: 'rey', q: 'dama', r: 'torre', b: 'alfil', n: 'caballo', p: 'peón' });
export const THE = Object.freeze({ k: 'el rey', q: 'la dama', r: 'la torre', b: 'el alfil', n: 'el caballo', p: 'el peón' });
/** La letra de una pieza: 'C'. La del peón, ninguna. */
export const letterOf = (piece, lang = 'es') => LETTERS[lang][piece.toLowerCase()];
export const upper = (text) => text[0].toUpperCase() + text.slice(1);

/** Las otras piezas iguales que también podrían ir ahí. */
const rivals = (pos, { piece, from, to }) => attackersOf(pos, to, pos.turn).filter((one) => one !== from && pieceAt(pos, one) === piece && legalFrom(pos, one).some((m) => m.to === to));
/** Lo justo para saber cuál es: la columna; si no basta, la fila; y si tampoco, las dos. */
function which(from, others) {
  if (!others.length) return '';
  if (others.every((x) => x[0] !== from[0])) return from[0];
  return others.every((x) => x[1] !== from[1]) ? from[1] : from;
}
const after = (pos, move) => { const next = applyMove(pos, move); return !inCheck(next) ? '' : hasMoves(next) ? '+' : '#'; };

export function san(pos, move, { lang = 'es' } = {}) {
  const { from, to, piece, take, promo, castle } = move, pawn = piece.toLowerCase() === 'p', dash = lang === 'es' ? '0' : 'O';
  const body = castle ? Array(castle === 'K' ? 2 : 3).fill(dash).join('-')
    : `${letterOf(piece, lang)}${pawn ? (take ? from[0] : '') : which(from, rivals(pos, move))}${take ? 'x' : ''}${to}${promo ? `=${letterOf(promo, lang)}` : ''}`;
  return body + after(pos, move);
}

const SAID = { a: 'a', b: 'be', c: 'ce', d: 'de', e: 'e', f: 'efe', g: 'ge', h: 'hache' }, NUMBERS = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho'];
/** Una casilla, como se dice: 'efe tres'. Para las voces que tropiezan con «f3». */
export const say = (square) => `${SAID[square[0]]} ${NUMBERS[square[1]]}`;
export function words(pos, move, { spell = false } = {}) {
  const { from, to, piece, take, promo, castle, ep } = move, name = spell ? say : (square) => square, sign = after(pos, move);
  const parts = [castle ? `Enroque ${castle === 'K' ? 'corto' : 'largo'}` : `${upper(NAMES[piece.toLowerCase()])}${rivals(pos, move).length ? ` de ${name(from)}` : ''} a ${name(to)}`];
  if (take) parts.push(`come ${NAMES[take.toLowerCase()]}${ep ? ' al paso' : ''}`);
  if (promo) parts.push(`se convierte en ${NAMES[promo]}`);
  if (sign) parts.push(sign === '#' ? 'jaque mate' : 'jaque');
  return parts.join(', ');
}

/** Sin mirar los signos de jaque ni de aplauso, y con el enroque escrito de cualquiera de las dos maneras. */
const plain = (text) => text.replace(/[+#!?=]/g, '').replace(/0/g, 'O');
export function parseSan(pos, text, { lang = 'es' } = {}) {
  if (typeof text !== 'string' || text.length > 12) return null;
  const wanted = plain(text.trim());
  return legalMoves(pos).find((move) => plain(san(pos, move, { lang })) === wanted) ?? null;
}

/** Toda la partida, jugada a jugada. `n`: el número con el que se apunta; las dos de una misma línea llevan el mismo. */
export function history(game, opts) {
  let at = newGame({ start: game.start });
  return movesOf(game.moves).map((wanted) => {
    const { pos } = at, done = play(at, wanted);
    at = done.game;
    return { n: pos.full, color: pos.turn, move: done.move, san: san(pos, done.move, opts), words: words(pos, done.move, opts) };
  });
}

const RESULT = (end) => (!end ? '*' : end.winner === 'w' ? '1-0' : end.winner === 'b' ? '0-1' : '1/2-1/2');
const ENDED = { time: 'time forfeit', timeMaterial: 'time forfeit', left: 'abandoned', leftMaterial: 'abandoned' };
/**
 * La partida en PGN. Los nombres los pone quien llama: aquí no se sabe quién juega.
 * @param {{ event?: string, site?: string, date?: string, round?: string, white?: string, black?: string }} [tags]  date: '2026.12.25'
 */
export function toPgn(game, { event = '?', site = '?', date = '????.??.??', round = '?', white = '?', black = '?' } = {}) {
  const result = RESULT(game.end), tags = { Event: event, Site: site, Date: date, Round: round, White: white, Black: black, Result: result };
  if (game.start !== null) Object.assign(tags, { SetUp: '1', FEN: toFen(newGame({ start: game.start }).pos) });
  tags.Termination = !game.end ? 'unterminated' : ENDED[game.end.reason] ?? 'normal';
  const head = Object.entries(tags).map(([key, value]) => `[${key} "${String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[\\"]/g, '\\$&')}"]`);
  const tokens = history(game, { lang: 'en' }).flatMap(({ n, color, san: text }, i) => (color === 'w' ? [`${n}.`, text] : i ? [text] : [`${n}...`, text]));
  const lines = [''];
  for (const token of [...tokens, result]) { const line = lines.at(-1); if (!line) lines[lines.length - 1] = token; else if (line.length + token.length < 79) lines[lines.length - 1] += ` ${token}`; else lines.push(token); }
  return `${head.join('\n')}\n\n${lines.join('\n')}\n`;
}
