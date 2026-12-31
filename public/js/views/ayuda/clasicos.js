// Ayuda · el capítulo de «Clásicos» (docs/CLASICOS.md §3 y §4): las reglas de La Última Carta, en corto. Lo carga views/ayuda.js.
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { cartaEl } from '/js/art/clasicos/cartas.js';

/** @param {object} k  las piezas de la Ayuda: { p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }   @param {{ cards?: boolean, chess?: boolean, draw?: boolean }} o  los juegos encendidos: de los otros no se habla */
export function classicsChapter({ p, b, titulo, pasos, puntos, tarjetas, tarjeta, aviso }, { link, tutorial, cards = true, chess = true, draw = false }) {
  const intro = 'Los juegos de mesa de siempre, para jugar con tus amigos. ';
  if (!cards && draw) return [chess ? p(intro, 'Hay dos: ', b('Dibuja y adivina'), ' y el ', b('Ajedrez'), '.') : p(intro, 'Ahora está ', b('Dibuja y adivina'), '.')];
  if (!cards) return [chess ? p(intro, 'Ahora está el ', b('Ajedrez'), '.') : p(intro, 'Ahora mismo están descansando: volverán cuando tu profe quiera.')];
  const card = (color, sign) => h('span', { style: { display: 'block', width: '2.6rem' } }, cartaEl({ color, sign }, { title: false }));
  return [
    draw ? p(intro, chess ? 'Hay tres: ' : 'Hay dos: ', b('Dibuja y adivina'), chess ? ', ' : ' y ', b('La Última Carta'), chess ? [' y el ', b('Ajedrez')] : null, '. Están aquí abajo, uno detrás de otro.') : chess ? p(intro, 'Hay dos: ', b('La Última Carta'), ', de cartas, y el ', b('Ajedrez'), '. En el primero, ¡quien se quede sin cartas, gana!')
      : p(intro, 'Ahora está ', b('La Última Carta'), ', de cartas: ¡quien se quede sin cartas, gana!'),
    draw ? titulo('La Última Carta') : null, draw ? p('De cartas: ¡quien se quede sin cartas, gana!') : null,
    pasos(
      [b('Echa una carta'), ' del mismo color, del mismo número o con el mismo dibujo que la de la mesa.'],
      [b('¿No tienes?'), ' Toca el mazo y roba una. Si vale, puedes echarla.'],
      [b('¿Te va a quedar una?'), ' ¡Dilo! Pulsa ', b('«¡Última!»'), '. Si se te olvida y te pillan, robas 2.'],
      [b('¿Alguien no avisa?'), ' Pulsa ', b('«¡Te pillé!»'), ' antes de que se acabe el rato.']),
    titulo('Las cartas especiales'),
    tarjetas(
      tarjeta(card('blue', 'skip'), 'Salta', 'La persona siguiente pierde el turno.'),
      tarjeta(card('green', 'turn'), 'Cambio de sentido', 'Se juega hacia el otro lado. Si sois dos, es como un «salta».'),
      tarjeta(card('yellow', '+2'), '+2', 'La persona siguiente roba 2 y pierde el turno.'),
      tarjeta(card(null, 'wild'), 'Cambia color', 'Vale siempre. Tú eliges el color.'),
      tarjeta(card(null, '+4'), 'Cambia color +4', 'Eliges color y la persona siguiente roba 4. Es para cuando no tienes el color de la mesa… pero se puede colar: ¡es un farol!')),
    p(b('¿Te echan un +4? '), 'Si no te lo crees, dilo. Si era un farol, roba 4 quien lo echó. Si no lo era, robas 6.'),
    titulo('Con cálculo'),
    p('Cada número trae una operación: para que la carta se quede en la mesa, hay que resolverla. Si fallas, robas 2, y no pasa nada. ', b('A cada cual le salen las de su nivel'), ', y solo tú ves el tuyo.'),
    puntos(
      ['Al acabar puedes ', b('repasar las que se te han resistido'), ', sin reloj y con un truco para cada una.'],
      ['Mientras otra persona calcula, puedes hacer su operación tú también, en ', b('«¿Y tú?»'), '.']),
    titulo('Jugar con más gente'),
    puntos(
      [b('Crear partida'), ': sale un código. Pásaselo a quien quieras o invita a tus amigos. De 2 a 8 personas; con cálculo, hasta 6.'],
      [b('Partida rápida'), ': busca a gente que también quiera jugar ahora.'],
      [b('¿Se va internet?'), ' Te guardamos el sitio y las cartas un rato.'],
      ['Cada partida que acabas da monedas y experiencia. Con tus logros ganas ', b('reversos'), ' para tus cartas: están en «Partidas».']),
    aviso('info', b('¿En tu casa se juega distinto? '), 'Al crear la partida, abre ', b('«Como en mi casa»'), ': ahí se cambian cuatro reglas.'),
    h('div.ayuda-actions', tutorial ? Button({ label: 'Verlo en dibujos', icon: 'ayuda', onClick: tutorial }) : null, link),
  ];
}
