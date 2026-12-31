// Clásicos · AJEDREZ: las opciones de una partida, los topes y las frases que comparten el servidor y las pantallas (docs/AJEDREZ.md §3 y §12). Sin DOM ni reloj.
//
/** @typedef {{ time:'none'|'5+0'|'10+0'|'15+10', help:boolean, white:0|1|null, watch:boolean, from:string|null }} ChessConfig
 *    white: el asiento que lleva blancas (0 es quien ha creado la sala); null, a suertes · from: las jugadas de una partida guardada, para seguirla (§6.4) */
const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };

/**
 * Minutos por persona y segundos que se suman por jugada. En el orden en que se enseñan. `tour`: solo en las mesas de un torneo (docs/TORNEO-AJEDREZ.md §7.1):
 * no se ofrecen al crear una partida (views/ajedrez/crear.js se los salta). Las 3+0 son las cortitas de las semifinales y de la final.
 */
export const TIMES = freezeAll({
  none: { min: 0, inc: 0, name: 'Sin reloj', text: 'Con toda la calma' },
  '5+0': { min: 5, inc: 0, name: '5 minutos', text: 'Rápida: 10 minutos como mucho' },
  '10+0': { min: 10, inc: 0, name: '10 minutos', text: 'Normal: 20 minutos como mucho' },
  '15+10': { min: 15, inc: 10, name: '15 minutos', text: 'Larga: y 10 segundos más por jugada' },
  '3+0': { min: 3, inc: 0, name: '3 minutos', text: 'Cortita: 6 minutos como mucho', tour: true },
  '7+0': { min: 7, inc: 0, name: '7 minutos', text: 'De torneo: 14 minutos como mucho', tour: true },
});
export const defaultConfig = () => ({ time: '10+0', help: true, white: null, watch: true, from: null });
/** La partida rápida: sin preguntar nada, y sin que la mire nadie. */
export const QUICK = Object.freeze({ time: '10+0', help: true, watch: false });

/** Proponer algo: tablas ('draw') o dejarla para otro día ('later'). `max`: por persona y partida · `from`: desde qué jugada suya · `gap`: jugadas suyas entre una y otra. */
export const ASKS = freezeAll({ draw: { max: 3, from: 5, gap: 10 }, later: { max: 2, from: 1, gap: 5 } });
export const LIMITS = Object.freeze({
  firstMs: 120_000,       // para la primera jugada de cada persona, que no gasta reloj. Con 6 años, leer la pantalla ya lleva un minuto
  fromPlies: 200,         // una partida guardada de más medias jugadas ya no se puede seguir
  plies: 600,             // tope técnico: acaba en tablas ('long'). Que un mensaje no crezca sin fin
  kept: 50,               // partidas que se guardan por persona
  open: 20,               // de ellas, guardadas para otro día como mucho
  resignFrom: 2,          // jugadas suyas antes de que la pantalla enseñe «Rendirme»
});
/** Jugadas que no esperan turno. */
export const LOOSE = Object.freeze(['resign', 'ask', 'yes', 'no', 'still', 'close']);
/** Sucesos (`events[].t`). */
export const EVENTS = Object.freeze(['deal', 'move', 'ask', 'yes', 'no', 'resign', 'flag', 'late', 'still', 'left', 'end']);

/**
 * Por qué ha acabado (`final.reason`), con su frase, que va debajo de «¡Has ganado!», «Ha ganado Leo» o «Tablas: habéis empatado».
 * {name}: quien no ha ganado; en tablas, quien no podía mover, se ha rendido o se ha ido. {piece}: la que da el jaque, con su artículo (THE); si son dos, la que se ha movido. `won`: gana alguien.
 * `counts`: es una partida acabada: cuenta para los logros y se guarda como ganada, perdida o tablas (cobrar no depende de esto: §9). `again`: se puede seguir otro día.
 */
export const ENDS = freezeAll({
  mate: { won: true, counts: true, text: 'Jaque mate con {piece}' },
  resign: { won: true, counts: true, text: '{name} se ha rendido' },
  time: { won: true, counts: true, text: 'A {name} se le ha acabado el tiempo' },
  gone: { won: true, counts: true, text: '{name} se ha ido' },
  stalemate: { counts: true, text: '{name} no podía mover y no estaba en jaque' },
  repetition: { counts: true, text: 'La misma posición, tres veces' },
  fifty: { counts: true, text: '50 jugadas sin comer ni mover un peón' },
  material: { counts: true, text: 'Nadie puede dar mate' },
  agreed: { counts: true, text: 'Lo habéis decidido' },
  timeMaterial: { counts: true, text: 'Se acabó el tiempo, pero no se podía dar mate' },
  resignMaterial: { counts: true, text: '{name} se ha rendido, pero no se podía dar mate' },
  leftMaterial: { counts: true, text: '{name} se ha ido, pero no se podía dar mate' },
  long: { counts: true, text: '300 jugadas por persona. ¡Es el tope!' },
  host: { won: true, counts: true, text: 'El resultado lo ha puesto tu profe' },        // solo en las mesas de un torneo (docs/TORNEO-AJEDREZ.md §6.4): gana quien diga
  hostDraw: { counts: true, text: 'El resultado lo ha puesto tu profe' },               // … o tablas
  adjourned: { again: true, text: 'Guardada. Podéis seguirla otro día desde Partidas' },
  nostart: { text: 'No ha llegado a empezar' },
  alone: { again: true, text: 'No quedaba nadie en la mesa. La partida está guardada' },
  broken: { text: 'La mesa se ha estropeado. ¡Lo sentimos!' },
});
/** Por qué hoy no se cobra algo (`final.you.paid.why`). Las de las cartas hablan de cartas. */
export const UNPAID = Object.freeze({
  tiny: 'Ha sido una partida rapidísima: el premio de acabar llega a partir del minuto.', short: 'Ha sido una partida cortita. A partir de los 2 minutos, el premio de acabar es más grande.',
  few: 'Con menos de 4 jugadas no hay monedas.', rival: 'La otra persona casi no ha jugado: esta victoria no da más monedas.',
  pair: 'Ya habéis jugado mucho juntos hoy. Mañana, más monedas.', wins: 'Ya has cobrado 5 victorias hoy. ¡A seguir por gusto!',
});
