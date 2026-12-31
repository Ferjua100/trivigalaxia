// Multiplica Birds · ECONOMÍA: cuánto se paga, con qué topes y cuánto cuesta (docs/COFRES-DE-JUEGO.md). Los números están SOLO aquí.
// Funciones puras para el servidor y el navegador. El que paga es el servidor; el navegador las usa para enseñar.
// Lo que decide si algo está ya pagado (`antes`) y lo ganado hoy (`hoy`) entra desde fuera, y sale lo que hay que guardar.

export const PAGOS = Object.freeze({
  estrella: 5, medalla: 5, operacion: 2, operacionesNivel: 10, bote: 10, jefeFinal: 40, operacionRepetida: 1,
  xpOperacion: 5, xpOperacionesNivel: 12, xpSuperar: 15,
});
/** Por persona y día. Las monedas cuentan además dentro del tope de toda la web (ECONOMY.dailyGameCoinCap). */
export const TOPES_DIA = Object.freeze({ monedas: 400, repetir: 60, xp: 800, xpRepetir: 150, cofresRepitiendo: 3 });
export const TIEMPO = Object.freeze({ base: 10_000, porRespuesta: 5_000 });
export const PRECIOS = Object.freeze({ common: 100, rare: 200, epic: 350, legendary: 600 });
export const TROZOS = Object.freeze({ common: 16, rare: 24, epic: 40, legendary: 64 });
/** Se guardan en la cuenta y se gastan dentro de Birds. `juego`: cómo la llama el juego. */
export const AYUDAS = Object.freeze({
  pista: Object.freeze({ nombre: 'Pista', juego: 'hint', precio: 40 }),
  pajaro: Object.freeze({ nombre: 'Pájaro extra', juego: 'extraBird', precio: 80 }),
  escudo: Object.freeze({ nombre: 'Escudo de racha', juego: 'shield', precio: 60 }),
});
export const TOPES_AYUDA = Object.freeze({ dia: 5, guardadas: 20 });
/** Clases de partida: un nivel; un reto con premio propio (desafío, legendario, guarida); sin final (Torre del Caos, Supervivencia); Entrenamiento. */
export const PARTIDAS = Object.freeze(['nivel', 'reto', 'sinfin', 'entrenar']);
export const HOY = Object.freeze({ monedas: 0, repetir: 0, xp: 0, xpRepetir: 0, cofresRepitiendo: 0 });
export const NADA_PAGADO = Object.freeze({ superado: false, estrellas: 0 });
export const FRASE_TOPE = 'Hoy ya no puedes ganar más monedas en Birds. Las estrellas y los cofres siguen contando.';

const entero = (n) => Math.max(0, Math.floor(Number(n) || 0));
export const tiempoMinimo = (respuestas) => TIEMPO.base + TIEMPO.porRespuesta * entero(respuestas);
/** ¿Ha durado lo bastante para ser de verdad? `ms`: medido por el servidor, desde que dio el número de partida. */
export const tiempoVale = (ms, respuestas) => Number(ms) >= tiempoMinimo(respuestas);

/**
 * Lo que paga una partida ya comprobada.
 * @param {{ tipo: string, gana?: boolean, estrellas?: number, bien?: number, bote?: number, final?: boolean }} partida
 *   `estrellas`: 0-3, y en un desafío, su medalla · `bien`: multiplicaciones que ha corregido el servidor · `final`: es el nivel que completa el mundo
 * @param {{ antes?: { superado, estrellas }, hoy?: object }} cuenta  lo ya pagado de ESE nivel o reto, y lo que lleva ganado hoy en Birds
 * @returns {{ monedas, xp, partes: { que, monedas }[], pagado: { superado, estrellas }, hoy, nuevo, algoNuevo, tope }}
 *   `pagado` y `hoy` se guardan tal cual · `nuevo`: primera vez que se supera · `algoNuevo`: eso o una estrella más; abre el candado de ganar ·
 *   `tope`: se ha quedado algo sin pagar por el tope del día (lo que corta el tope no se paga otro día)
 */
export function pagar({ tipo, gana = false, estrellas = 0, bien = 0, bote = 0, final = false }, { antes = NADA_PAGADO, hoy = HOY } = {}) {
  if (!PARTIDAS.includes(tipo)) throw new RangeError(`No es una partida: ${tipo}`);
  const era = { ...NADA_PAGADO, ...antes }, dia = { ...HOY, ...hoy }, n = entero(bien), conEstrellas = tipo === 'nivel' || tipo === 'reto', ganada = gana === true && conEstrellas;
  const nada = { monedas: 0, xp: 0, partes: [], pagado: era, hoy: dia, nuevo: false, algoNuevo: false, tope: false };
  if (tipo === 'entrenar') return nada;
  const mejor = ganada ? Math.max(era.estrellas, Math.min(3, entero(estrellas))) : era.estrellas, sube = mejor - era.estrellas;
  const nuevo = ganada && !era.superado, paga = tipo === 'nivel' && nuevo;            // un reto cobra sus multiplicaciones como las de repetir

  const debe = [['estrellas', sube * (tipo === 'reto' ? PAGOS.medalla : PAGOS.estrella)]];
  let tope = false;
  if (paga) {
    debe.push(['operaciones', Math.min(n, PAGOS.operacionesNivel) * PAGOS.operacion], ['bote', Math.min(entero(bote), PAGOS.bote)], ['jefe', final ? PAGOS.jefeFinal : 0]);
  } else {
    const pide = n * PAGOS.operacionRepetida, cabe = Math.max(0, TOPES_DIA.repetir - dia.repetir);
    if (pide > cabe) tope = true;
    debe.push(['repetir', Math.min(pide, cabe)]);
  }
  const partes = [];
  let monedas = 0, cabe = Math.max(0, TOPES_DIA.monedas - dia.monedas);
  for (const [que, pide] of debe) {
    const da = Math.min(pide, cabe);
    if (da < pide) tope = true;
    if (da) partes.push({ que, monedas: da });
    monedas += da; cabe -= da;
  }
  const repetidas = partes.find((p) => p.que === 'repetir')?.monedas ?? 0;

  const pideXp = (paga ? Math.min(n, PAGOS.xpOperacionesNivel) : n) * PAGOS.xpOperacion + (ganada ? PAGOS.xpSuperar : 0);
  const xp = Math.max(0, Math.min(pideXp, TOPES_DIA.xp - dia.xp, paga ? Infinity : TOPES_DIA.xpRepetir - dia.xpRepetir));
  return {
    monedas, xp, partes, nuevo, tope, algoNuevo: nuevo || sube > 0,
    pagado: { superado: era.superado || ganada, estrellas: mejor },
    hoy: { ...dia, monedas: dia.monedas + monedas, repetir: dia.repetir + repetidas, xp: dia.xp + xp, xpRepetir: dia.xpRepetir + (paga ? 0 : xp) },
  };
}

/** ¿Puede comprar una ayuda más? null si sí, o por qué no. `compradasHoy` y `guardadas` son de ESA ayuda. */
export function pegaAyuda(id, { monedas, compradasHoy = 0, guardadas = 0 }) {
  if (!Object.hasOwn(AYUDAS, id)) return 'no-existe';
  if (guardadas >= TOPES_AYUDA.guardadas) return 'llena';
  if (compradasHoy >= TOPES_AYUDA.dia) return 'tope-del-dia';
  return monedas < AYUDAS[id].precio ? 'faltan-monedas' : null;
}
