// Clásicos · PREMIOS Y REVERSOS (contrato: docs/CLASICOS.md §9). Solo números, nombres y una cuenta: sin imports. Paga el servidor
// (services/classics.js), una sola vez por persona y partida; las pantallas usan esto para decirlo.
//
//   PRIZES · calcPrize(level)            lo que se paga
//   UNPAID                               por qué no se ha cobrado algo, dicho sin reñir
//   BACKS · backById · backOwned         los dorsos de las cartas

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };

export const PRIZES = freezeAll({
  play: { coins: 10, xp: 20 },                                   // acabar una partida de verdad
  short: { coins: 4, xp: 8, minutes: 1 },                        // acabar una cortita: desde un minuto y menos que una de verdad. Ganarla no suma. Por debajo, nada
  win: { coins: 40, perDay: 5 },                                 // ganarla, si otra persona ha jugado de verdad. Se suma a la de acabar
  calc: { coins: [3, 3, 4.5, 4.5, 6, 6], xp: [10, 10, 15, 15, 20, 20], perGame: 20 },      // por operación bien en tu turno, según el curso de la operación
  side: { coins: 0, xp: 5, perGame: 20 },                        // «¿Y tú?»
  real: { minutes: 2, acts: 4 },                                 // «de verdad»: lo que dura, y las jugadas propias (robar por falta de tiempo no cuenta)
  pair: { playPerDay: 5, winPerDay: 3, calcPerDay: 60 },         // si solo dos han jugado de verdad: cuántas al día con la misma persona (las cortitas también cuentan), y cuántas operaciones
  // ajedrez (docs/AJEDREZ.md §9.1): sobre `play`, tantas monedas y tanta experiencia por cada jugada propia de hoy, hasta `maxActs` · la primera vez que se hace cada lección y cada reto
  chess: { perAct: 1, maxActs: 25, lesson: { coins: 15, xp: 15 }, puzzle: { coins: 3, xp: 5 } },
  // dibujar (docs/DIBUJA.md §11): «de verdad» son tres dibujos con algo hecho · sobre `play`, una moneda y un punto de experiencia por palabra que aciertas o que te aciertan, hasta `maxWords`
  draw: { acts: 3, duoActs: 2, perWord: 1, maxWords: 15 },
});
/** Una operación bien, de ese curso. Las monedas llevan decimales: se redondea el total, al final. */
export const calcPrize = (level) => ({ coins: PRIZES.calc.coins[level - 1], xp: PRIZES.calc.xp[level - 1] });

/** `final.you.paid.why`. null: se ha cobrado todo lo que tocaba. */
export const UNPAID = freezeAll({
  short: 'Ha sido una partida cortita. A partir de los 2 minutos, el premio de acabar es más grande.',
  tiny: 'Ha sido una partida rapidísima: el premio de acabar llega a partir del minuto.',
  few: 'El premio de acabar llega cuando juegas unas cuantas cartas. ¡En la próxima!',
  fewDraw: 'El premio de acabar llega cuando dibujas o adivinas en tres dibujos. ¡En la próxima!',
  wins: 'Hoy ya has cobrado tus cinco victorias. ¡Seguid jugando por gusto!',
  rival: 'Las monedas de ganar llegan cuando otra persona también juega.',
  pair: 'Hoy ya habéis sumado juntos lo que se puede. ¡Seguid jugando por gusto!',
});

/**
 * Los dorsos de las cartas, sin ninguna ventaja. No se compran ni se guardan: se tienen al llegar a ese nivel (`tier`: 1 bronce o único, 2 plata,
 * 3 oro) de ese logro. El elegido va en `settings.classicsBack`. `how`: lo que se dice de los que faltan.
 */
export const BACKS = freezeAll([
  { id: 'galaxia', name: 'Galaxia', achievement: null, tier: 0, how: 'De salida' },
  { id: 'rayas', name: 'Caramelo', achievement: 'clasicos-primera', tier: 1, how: 'Termina una partida' },
  { id: 'confeti', name: 'Confeti', achievement: 'clasicos-partidas', tier: 1, how: 'Juega 10 partidas' },
  { id: 'cometa', name: 'Cometa', achievement: 'clasicos-ganar', tier: 2, how: 'Gana 20 partidas' },
  { id: 'lince', name: 'Ojo de lince', achievement: 'clasicos-pillar', tier: 2, how: 'Pilla 25 veces a quien no avisa' },
  { id: 'mascaras', name: 'Farol', achievement: 'clasicos-farol', tier: 1, how: 'Caza 3 faroles' },
  { id: 'arcoiris', name: 'Arcoíris', achievement: 'clasicos-comodin', tier: 1, how: 'Gana echando un comodín' },
  { id: 'pizarra', name: 'Pizarra', achievement: 'clasicos-calculo', tier: 2, how: 'Resuelve bien 250 operaciones' },
  { id: 'cuadricula', name: 'Tabla entera', achievement: 'clasicos-tablas', tier: 3, how: 'Acierta 40 casillas distintas de las tablas' },
  { id: 'dorado', name: 'Dorado', achievement: 'clasicos-partidas', tier: 3, how: 'Juega 200 partidas' },
]);
export const DEFAULT_BACK = 'galaxia';
export const backById = (id) => BACKS.find((back) => back.id === id) ?? null;
/**
 * ¿Tiene ese dorso?
 * @param {string|object} back  su id o la entrada de BACKS
 * @param {Iterable<{ id:string, tier:number }>} achievements  sus logros, con el nivel al que ha llegado en cada uno
 */
export function backOwned(back, achievements) {
  const { achievement, tier } = (typeof back === 'string' ? backById(back) : back) ?? { achievement: '' };
  return achievement === null || [...achievements].some((a) => a.id === achievement && a.tier >= tier);
}
