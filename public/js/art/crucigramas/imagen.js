// TriviGalaxia · Arte — CRUCIGRAMAS: las ilustraciones de /img/crucigramas/ que van dentro de un dibujo (estampas e hitos gigantes de los ocho últimos mapas).
import { el } from '../core.js';

/** Una imagen de /img/crucigramas/ dentro de un dibujo. Si no llega, se quita: queda lo que tenga debajo, nunca el icono de imagen rota. */
export function imagen(nombre, attrs) {
  const n = el('image', { href: `/img/crucigramas/${nombre}.webp`, ...attrs });
  n.addEventListener('error', () => n.remove(), { once: true });
  return n;
}
