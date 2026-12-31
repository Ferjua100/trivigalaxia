// Clásicos · DIBUJA Y ADIVINA · la mesa con el teclado (docs/DIBUJA.md §14.6 y §15). El de la hoja (flechas, Espacio y los atajos de los útiles) es de lienzo.js.
//
//   mesaKeys({ card, input, tiles, closePanel }) → off
//     card()        la tarjeta tapada que haya: Espacio la enseña y la tapa, también con la mano puesta en el panel táctil
//     input()       el hueco de escribir: al teclear una letra fuera de él, entra en él y no se pierde
//     tiles()       las fichas de letras: se escriben, y Retroceso quita la última
//     closePanel()  → true si había algo abierto que cerrar con Escape
import { on } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';

const LETTERS = [...'abcdefghijklmnñopqrstuvwxyzáéíóúüàèòïç'];
export function mesaKeys({ card, input, tiles, closePanel }) {
  let byHand = false, ours = false;                          // byHand: al botón que tiene el foco se ha llegado con la mano · ours: este Espacio ha sido para la tarjeta
  const space = (e) => {
    const c = card(), button = e.target.closest?.('button, a[href]');
    // sobre un botón, es de ese botón si se ha llegado a él con el teclado; tras un clic (en un color, por ejemplo), es de la tarjeta
    if (!c || c.el === button || (button && !byHand)) return false;
    ours = true;
    if (!e.repeat) c.toggle();
    return true;
  };
  const letter = (e) => {
    const t = tiles();
    if (t) return !e.repeat && Boolean(t.type(e.key));
    input()?.focus({ preventScroll: true });                 // la letra cae donde está el foco cuando se suelta este aviso
    return false;
  };
  const map = { Escape: () => closePanel(), ' ': space, Backspace: () => { const t = tiles(); if (!t) return false; t.erase(); return true; } };
  for (const l of LETTERS) map[l] = letter;
  const offs = [
    keys.bind(map, { base: true, repeat: true }),            // `base`: la mesa puede montarse mientras se cierra una ventana de la espera
    on(window, 'keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) byHand = false; }, { capture: true }),
    on(window, 'pointerdown', () => { byHand = true; }, { capture: true }),
    on(window, 'keyup', (e) => { if (e.key === ' ' && ours) { ours = false; e.preventDefault(); } }, { capture: true }),
  ];
  return () => offs.forEach((off) => off());
}
