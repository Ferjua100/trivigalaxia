// Clásicos · LOS JUEGOS QUE HAY en la base común de mesas (docs/CLASICOS.md §5.1). Un juego nuevo se apunta aquí con su adaptador.
//
// Lo que el hub necesita saber de un juego y no es una regla suya va en EXTRAS, para que ni el motor ni las salas pregunten nunca qué es una
// carta. Todo es opcional: el juego de prueba (tests/fixtures/juego-raya.js) no tiene nada de esto.
//   levels(config, curso)   los niveles que puede elegir cada cual en la espera, o null si en esa sala no se elige
//   step(mes)               en qué peldaño se empieza en ese mes
//   quick(variante)         las opciones de una partida rápida, sobre las de siempre
//   calm                    { during(clock), after(event) }: cuándo solo se pueden mandar ánimos (§4.8)
import { firstStep } from '../../../shared/clasicos/calculo.js';
import { levelsFor } from '../../../shared/clasicos/opciones.js';
import cards from './games/cards.js';

export const GAMES = Object.freeze({ cards });
export const EXTRAS = Object.freeze({
  cards: Object.freeze({
    levels: (config, grade) => (config.calc ? levelsFor(grade) : null),
    step: firstStep,
    quick: (variant) => ({ calc: variant === 'calc', watch: false }),
    calm: Object.freeze({ during: (clock) => clock?.kind === 'solve', after: (event) => event.t === 'solved' && !event.ok }),
  }),
});
