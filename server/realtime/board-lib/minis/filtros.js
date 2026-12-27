// «El Gran Viaje» en línea · QUÉ PREGUNTAS VALEN EN CADA MINIJUEGO: que se entiendan con ese juego y que dé tiempo a leerlas. Encargo B.
// Puras. Parten de reglas/mini/filtros.mjs y de reglas/cierre/escribir.mjs, medidas con las 23 colecciones (REGLAS §4).
// `difficulty` es el nivel de quien juega, no el de la pregunta: en un paquete propio pueden no coincidir.
import { MINIS } from '../../../../shared/tablero/online.js';

/** Letras por segundo que lee un niño en cada nivel [supuesto]: el curso más bajo de cada uno, en silencio. */
export const READING = Object.freeze({ 1: 4.2, 2: 8, 3: 11 });
/** Segundos por cada dibujo que hay que mirar [supuesto]. */
const LOOK = 0.6;
/** Segundos por letra o cifra al escribir, y los de pensar la respuesta [supuesto]. */
const TYPING = Object.freeze({ 1: 1.2, 2: 0.8, 3: 0.6 });
const THINKING = 3;
/** Segundos de más para decidir si una frase es verdad. */
const DECIDING = 1.5;

/** Lo más que se puede tardar en leer (y escribir) para que valga: [Fácil, los demás]. */
const LIMITS = Object.freeze({ caza: [8, 6], luces: [10, 9], fila: [25, 20], cielo: [12, 10], motor: [18, 18], estrellas: [10, 8] });
const CARD = 24;            // letras de una estrella
const COMET = 12;           // letras de un cometa sin dibujo
const LIGHT = 30;           // letras de una luz

const letters = (...texts) => texts.flat().reduce((n, text) => n + String(text ?? '').length, 0);
const reading = (difficulty, ...texts) => letters(...texts) / READING[difficulty];

// Preguntan por la que NO es (al revés no se entienden) o por la que sobra.
const NEGATIVE = /(?<!\p{L})(?:no|ni|nunca|jamás|ningun[oa]?|ningún|excepto|menos una|salvo|sobran?|fals[oa]s?|mentira|incorrect[oa]s?|equivocad[oa]s?|erróne[oa]s?|intrus[oa]s?|mal)(?!\p{L})/iu;
// Hay que ver las cuatro para decidir: con cometas que pasan de uno en uno no se puede.
const COMPARES = /(?<!\p{L})(?:cuatro (?:crecen|son|tienen)|más|menos|mayor|menor|mejor|peor|distint|diferent|iguale?s?|primer[oa]?|segund[oa]|tercer[oa]?|últim[oa]|orden|serie|siguiente|sigue|falta|encaja|repite|de verdad|parec|antes|después|demás|otr[oa]s)/iu;
const ALL_OF_THEM = /todas|todos|ninguna|ambas|ambos|las dos|los dos|cualquiera|las tres|los tres|anteriores/iu;
const ASKS = /cuál|qué|quién|dónde|cómo|cuánt|cuándo/iu;
const COUNTS = /(?<!\p{L})(?:cuatro|4)(?!\p{L})/iu;
const POINTS = /(?<!\p{L})(?:est[aeo]s?|siguientes)(?!\p{L})/iu;

/** Segundos de mirar las estrellas de una pregunta de unir: las `pairs` parejas más cortas. */
export function lookSeconds(q, difficulty, pairs = q.l.length) {
  const column = (texts, pictures) => (pictures ? LOOK * pairs : texts.map((text) => text.length).sort((a, b) => a - b).slice(0, pairs).reduce((a, b) => a + b, 0) / READING[difficulty]);
  return column(q.l, q.li) + column(q.r, q.ri);
}
export const pairsFor = (q, difficulty) => Math.min(q.l.length, difficulty === 1 ? MINIS.estrellas.easyPairs : MINIS.estrellas.pairs);

/** Segundos que se tarda en leer (y, en 'motor', escribir) una pregunta en ese nivel. */
export function readSeconds(q, difficulty) {
  const picture = q.img ? LOOK * 2 : 0;
  switch (q.t) {
    case 'truefalse': return reading(difficulty, q.q) + picture + DECIDING;
    case 'write': return reading(difficulty, q.q) + picture + letters(q.a) * TYPING[difficulty] + THINKING;
    case 'match': return reading(difficulty, q.q) + picture + lookSeconds(q, difficulty);
    case 'order': return reading(difficulty, q.q, q.ends ?? [], q.oi ? [] : q.o) + picture + (q.oi ? LOOK * q.o.length : 0);
    default: return reading(difficulty, q.q, q.oi ? [] : q.o) + picture + (q.oi ? LOOK * q.o.length : 0);
  }
}

const four = (q) => q.t === 'multiple' && q.o.length === 4;
/** Una pregunta que se entiende viendo pasar las respuestas de una en una. */
const oneByOne = (q, d, max) => four(q) && !q.img && !NEGATIVE.test(q.q) && !COMPARES.test(q.q) && reading(d, q.q) <= max;
const inShortWords = (q) => !q.oi && !q.o.some((o) => o.length > COMET || ALL_OF_THEM.test(o)) && ASKS.test(q.q) && !POINTS.test(q.q);
const CHECKS = {
  /** Cuatro cometas: dibujos o, de Media en adelante, también palabras cortas. */
  caza: (q, d, max) => oneByOne(q, d, max) && (q.oi ? true : d > 1 && inShortWords(q)),
  /** La reserva de Caza en Fácil: cometas con una palabra. */
  cazaTexto: (q, d, max) => oneByOne(q, d, max) && inShortWords(q),
  /** Elegir al revés: se ven las cuatro a la vez. Fuera las que ya preguntan por la falsa. */
  luces: (q, d, max) => four(q) && !NEGATIVE.test(q.q) && !q.o.some((o) => o.length > LIGHT || ALL_OF_THEM.test(o) || NEGATIVE.test(o)) && readSeconds(q, d) <= max,
  // Si en Fácil se quitan parejas, el enunciado no puede haberlas contado («forma cuatro animales»).
  estrellas: (q, d, max) => q.t === 'match' && !q.img && (q.l.length === pairsFor(q, d) || !COUNTS.test(q.q)) && [...q.l, ...q.r].every((text) => text.length <= CARD) && lookSeconds(q, d, pairsFor(q, d)) <= max,
  fila: (q, d, max) => q.t === 'order' && readSeconds(q, d) <= max,
  // Una frase que es verdad o mentira, y nada más: «… ¿Es un buen consejo?» no se entiende con los dos rótulos del cielo.
  cielo: (q, d, max) => q.t === 'truefalse' && !/[¿?]/.test(q.q.replace(/ ¿Es verdad\?$/, '')) && readSeconds(q, d) <= max,
  motor: (q, d, max) => q.t === 'write' && readSeconds(q, d) <= max,
};
/** Las clases de preguntas que se pueden pedir: los seis minijuegos y `cazaTexto`, la reserva de Caza. */
export const MODES = Object.freeze(Object.keys(CHECKS));

/** @param {string} mode  una de MODES   @param {object} q  pregunta interna   @param {1|2|3} difficulty   @returns {boolean} */
export function fits(mode, q, difficulty) {
  if (q.snd) return false;
  const [easy, rest] = LIMITS[mode === 'cazaTexto' ? 'caza' : mode];
  return CHECKS[mode](q, difficulty, difficulty === 1 ? easy : rest);
}
