// Preguntas con sonido (docs/SONIDO.md §3). La ÚNICA fuente de estas reglas para el servidor, el cliente y las
// herramientas. Módulo puro: sin dependencias, se sirve en /shared/sounds.js.

/** Versión que declara el cliente (`sounds: 1`) si sabe reproducirlas y el jugador las tiene encendidas. */
export const SOUNDS_VERSION = 1;

const declared = (value) => ['number', 'string'].includes(typeof value) && value !== '';
/** ¿Quiere preguntas con sonido? */
export const supportsSounds = (value) => declared(value) && Number(value) >= SOUNDS_VERSION;
/** ¿Sabe reproducirlas, aunque no las quiera (`sounds: 0`)? Una pestaña antigua no declara nada. */
export const knowsSounds = (value) => declared(value) && Number(value) >= 0;

export const SOUND_LIMITS = Object.freeze({
  say: Object.freeze({ min: 2, max: 160 }),  // qué se oye, escrito
  minMs: 200,          // sonido de un profe
  maxMs: 12_000,
  sampleRate: 16_000,  // WAV mono de 16 bits
});

/** Se suma a la duración del sonido antes de que empiece a correr el reloj: lo que tarda en cargar y empezar. */
export const LEAD_EXTRA_MS = 1500;
/** Margen de una pregunta según lo que dura su sonido (0 si no se puede oír). */
export const leadFor = (ms) => (ms > 0 ? ms + LEAD_EXTRA_MS : 0);

/** Cuántas preguntas con sonido caben, como mucho, en una partida de `count`: 2 de cada 10. */
export const soundCap = (count) => Math.max(1, Math.floor(count * 0.2));

/** En una partida SOLO de planetas de escuchar (Planeta Compás) y con el sonido encendido, 4 de cada 10 son de escuchar. */
export const soundShare = (count) => Math.round(count * 0.4);
/** Ahí, cuántas pueden ser de unir, ordenar o escribir: 1 de cada 10, y siempre queda la mitad de las de siempre, para que no vayan dos especiales seguidas. */
export const soundCardCap = (count) => Math.max(0, Math.min(Math.max(1, Math.floor(count * 0.1)), count - soundShare(count) - Math.ceil(count / 2)));

/** Enunciado para informes y listas: con lo que se oye detrás, si lleva sonido. */
export const textWithSound = ({ q, say }) => (say ? `${q} (se oye: «${say}»)` : q);
