// Clásicos · CÓMO SE JUEGA (contrato: docs/CLASICOS.md §2.5).
//
//   openTutorial(kind, { back, specials }) → Promise     se cumple al cerrarlo. specials: debajo, lo que hace cada carta especial (el «?»)
//     kind: 'cards', los cuatro dibujos · 'calc', solo el de la operación · 'all', los cinco · back: el dorso que sale en los dibujos
// No apunta nada en la cuenta: las marcas (`classicsCardsSeen`, `classicsCalcSeen`) son de la sala de espera, que es quien lo abre la primera vez.
import { h, useCss } from '/js/core/dom.js';
import { Button, openModal } from '/js/ui/index.js';
import { cartaEl } from '/js/art/clasicos/cartas.js';
import { stepArt } from '/js/art/clasicos/mesa.js';

const STEPS = [['match', 'Echa una del mismo color o número'], ['draw', '¿No tienes? Roba una'], ['last', '¿Te queda una? ¡Dilo!'], ['win', 'Gana quien se queda sin cartas']];
const CALC = [['calc', 'Resuelve la operación. Si fallas, robas 2']];
const SPECIALS = [['green', 'skip', 'Salta al siguiente'], ['blue', 'turn', 'Cambia el sentido'], ['red', '+2', 'El siguiente roba 2'], [null, 'wild', 'Eliges color'], [null, '+4', 'Eliges color y el siguiente roba 4']];
const special = () => h('section.cmp-especiales', h('h3', 'Las cartas especiales'), h('ul', SPECIALS.map(([color, sign, text]) => h('li', h('span', { aria: { hidden: 'true' } }, cartaEl({ color, sign })), h('b', text)))),
  h('p', '¿A alguien le queda una y no lo dice? Toca ', h('b', '«¡Te pillé!»'), ' y robará 2.'));

export async function openTutorial(kind = 'cards', { back = 'galaxia', specials = false } = {}) {
  await useCss('/css/views/clasicos-mesa.css');
  const steps = kind === 'calc' ? CALC : kind === 'all' ? [...STEPS, ...CALC] : STEPS;
  let modal = null;
  const list = h('ol', { class: ['cmp-pasos', { 'is-one': steps.length === 1, 'is-five': steps.length === 5 }] }, steps.map(([id, text], i) => h('li.cmp-paso', stepArt(id, { back }), h('p', steps.length > 1 ? h('b.cmp-paso__n', { aria: { hidden: 'true' } }, String(i + 1)) : null, h('span', text)))));
  modal = openModal({ title: kind === 'calc' ? 'Con cálculo' : 'Cómo se juega', content: specials ? h('div', list, special()) : list, size: 'lg', class: 'cmp-ventana', actions: [Button({ label: '¡A jugar!', size: 'lg', onClick: () => modal.close(), attrs: { 'data-act': 'a-jugar', autofocus: '' } })] });
  return modal.closed;
}
