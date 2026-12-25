// TriviGalaxia — lo que se amplía a pantalla grande (una imagen, los dibujos de las tarjetas, un mapa), y cerrarlo cuando la partida sigue.
// En su propio archivo porque también lo piden piezas cargadas con import(): en una pestaña de antes, `picture.js` puede ser el antiguo (docs/CLIENT.md §4.10 quater).
import { Modal } from './modal.js';

let shown = null;      // lo que está ampliado ahora
/** Cierra lo que haya ampliado: la partida ha seguido y taparía lo nuevo. */
export const closePicture = () => shown?.close();
/** Un visor a pantalla grande que se cierra solo con closePicture(). `o`: lo de Modal. */
export function openViewer({ onClose, ...o }) {
  const m = Modal({ ...o, size: 'xl', onClose: (...a) => { if (shown === m) shown = null; onClose?.(...a); } });
  shown = m;
  return m.open();
}
