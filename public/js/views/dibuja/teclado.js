// Clásicos · DIBUJA Y ADIVINA · la mesa con el teclado (docs/DIBUJA.md §14.6 y §15). El de la hoja (flechas, Espacio y los atajos de los útiles) es de lienzo.js.
//
//   mesaKeys({ card, input, tiles, closePanel }) → off
//     card()        la tarjeta tapada que haya: Espacio la enseña y la tapa, también con la mano puesta en el panel táctil
//     input()       el hueco de escribir: al teclear una letra fuera de él, entra en él y no se pierde
//     tiles()       las fichas de letras: se escriben, y Retroceso quita la última
//     closePanel()  → true si había algo abierto que cerrar con Escape
import { on } from '/js/core/dom.js';
import { anyModalOpen } from '/js/ui/modal.js';

const LETTER = /^\p{L}$/u;
export function mesaKeys({ card, input, tiles, closePanel }) {
  let byHand = false, ours = false;                          // byHand: al botón que tiene el foco se ha llegado con la mano · ours: este Espacio ha sido para la tarjeta
  const down = on(window, 'keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) byHand = false;
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || anyModalOpen()) return;
    const { target, key } = e, writing = Boolean(target.matches?.('input, textarea')), button = target.closest?.('button, a[href]');
    if (key === 'Escape') { if (closePanel()) e.preventDefault(); return; }
    if (writing) return;
    if (key === ' ') {
      const c = card();
      // sobre un botón, es de ese botón si se ha llegado a él con el teclado; tras un clic (en un color, por ejemplo), es de la tarjeta
      if (!c || c.el === button || (button && !byHand)) return;
      e.preventDefault(); ours = true;
      if (!e.repeat) c.toggle();
      return;
    }
    const t = tiles();
    if (t) { if (key === 'Backspace') { e.preventDefault(); t.erase(); } else if (LETTER.test(key) && !e.repeat && t.type(key)) e.preventDefault(); return; }
    if (LETTER.test(key)) input()?.focus({ preventScroll: true });      // la letra cae donde está el foco cuando se suelta este aviso
  }), offs = [down, on(window, 'pointerdown', () => { byHand = true; }, { capture: true }), on(window, 'keyup', (e) => { if (e.key === ' ' && ours) { ours = false; e.preventDefault(); } }, { capture: true })];
  return () => offs.forEach((off) => off());
}
