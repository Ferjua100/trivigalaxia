// Ayuda · «Dibuja y adivina», dentro del capítulo de «Clásicos» (docs/DIBUJA.md §14.3): lo justo para jugar, con sus dibujos. Lo carga views/ayuda.js.
import { h } from '/js/core/dom.js';
import { dadoEl, equipoEl, queEl, reglaEl } from '/js/art/clasicos/dibuja.js';

/** @param {object} k  las piezas de la Ayuda: { p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }   @param {{ link }} o  su botón, o null */
export function drawChapter({ p, b, titulo, puntos, tarjetas, tarjeta, aviso }, { link }) {
  return [
    titulo('Dibuja y adivina'),
    p('Alguien dibuja y los demás dicen qué es. Se juega ', b('con gente de tu clase'), ', de 2 a 12 personas.'),
    tarjetas(
      tarjeta(queEl('dibuja'), '¡Dibuja!', 'Te sale una palabra que solo ves tú. Dibújala, sin letras ni números.'),
      tarjeta(queEl('adivina'), '¡Adivina!', 'Escribe lo que crees que es. Puedes probar todas las veces que quieras.'),
      tarjeta(dadoEl(5), '¿Has acertado?', 'Tu equipo tira el dado, avanza y sigue dibujando.'),
      tarjeta(queEl('espera'), 'Si no sale', 'No pasa nada: le toca al otro equipo.'),
      tarjeta(queEl('todos'), '¡Todos a la vez!', 'En esa casilla todos los equipos dibujan lo mismo. Gana quien lo saque antes.'),
      tarjeta(equipoEl('ceras'), 'El lápiz va pasando', 'Cada vez dibuja una persona. ¿Prefieres adivinar? Dilo antes de empezar.')),
    titulo('Tres maneras de jugar'),
    puntos(
      [b('Por equipos'), ': de 4 a 12. Gana quien llegue antes al marco.'],
      [b('Todos contra todos'), ': de 3 a 8. Suma quien acierta y también quien dibuja.'],
      [b('A dúo'), ': dos personas en el mismo equipo. ¿Cuántas sacáis?']),
    titulo('Escribiendo o en voz alta'),
    puntos(
      [b('Escribiendo'), ', cada cual desde su ordenador: el juego dice si es. Las tildes dan igual.'],
      [b('En voz alta'), ', solo si estáis juntos: manda la confianza. Dice la verdad quien dibuja.']),
    titulo('Para dibujar'),
    puntos(
      [b('Con el panel del portátil'), ': toca para empezar la raya, mueve el dedo y toca para acabarla. No hace falta mantener nada apretado.'],
      [b('Con el teclado'), ': las flechas mueven el lápiz y ', b('Espacio'), ' lo baja y lo levanta.'],
      [b('En una pantalla que se toca'), ', con el dedo.']),
    tarjetas(
      tarjeta(reglaEl('letras'), 'Sin letras ni números', 'Si ves alguno, toca «¡Sin letras!».'),
      tarjeta(reglaEl('gestos'), 'Sin señas', 'Quien dibuja no habla ni hace gestos.')),
    aviso('bandera', b('Si algo no está bien, toca «Avisar». '), 'Se tapa para ti y lo mira tu profe.'),
    aviso('ojo', b('Es un juego de mirar. '), 'Un lector de pantalla cuenta de quién es el turno y lo que se dice, pero no lo que hay en el dibujo. Quien no lo vea puede jugar en voz alta, con alguien de su equipo al lado que se lo cuente.'),
    h('div.ayuda-actions', link),
  ];
}
