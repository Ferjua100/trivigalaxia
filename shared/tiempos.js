// TriviGalaxia — qué quiere decir cada tiempo por pregunta, en palabras, para quien prepara una sala o una clase.
// «10 s» parece emocionante y casi nadie de Primaria llega: hay que leer el enunciado y cuatro respuestas antes de tocar nada.

const HINTS = Object.freeze({
  10: 'Ojo: 10 segundos son solo para quien va muy rápido. Casi no da tiempo a leer. Lo normal son 20.',
  15: 'Un poco justo para leer y contestar. Lo normal son 20.',
  20: 'Lo normal: da tiempo a leer y a contestar.',
  25: 'Con algo más de calma para leer.',
  30: 'Sin prisa: para leer despacio y pensar.',
});

/** La frase que va debajo de «Tiempo por pregunta». */
export const secondsHint = (seconds) => HINTS[seconds] ?? '';
/** ¿Es un tiempo solo para quien va muy rápido? (la frase se pinta como aviso) */
export const isRushed = (seconds) => seconds <= 10;
