// TriviGalaxia — «Hay una versión nueva del juego»: pestañas que se quedaron abiertas con una versión anterior.
//
//   import { NewVersion, askReload, isOutdated } from '/js/ui/index.js';
//   if (!knowsQuestion(q)) root.replaceChildren(NewVersion());        // pregunta de un tipo que esta versión no conoce: no se gasta
//   catch (e) { if (isOutdated(e)) return askReload(); }              // 409 client_outdated del servidor

import { h } from '../core/dom.js';
import { Button } from './button.js';
import { confirmDialog } from './modal.js';
import { EmptyState } from './progress.js';

export const isOutdated = (err) => err?.code === 'client_outdated';

/** Recarga sin restos de la versión anterior (las copias sin conexión del service worker se vuelven a llenar solas). */
export async function reloadGame() {
  try { for (const name of await caches.keys()) await caches.delete(name); } catch { /* sin caché: basta con recargar */ }
  location.reload();
}

/** Pantalla entera con el aviso y su botón. o: { text } */
export function NewVersion(o = {}) {
  return h('div.newversion', { role: 'alert' }, EmptyState({
    kind: 'conexion', title: 'Hay una versión nueva del juego',
    text: o.text ?? 'Recarga la página para seguir jugando. No pierdes nada.',
    action: Button({ label: 'Recargar', icon: 'recargar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: reloadGame }),
  }));
}

/** Lo mismo en una ventana, para quien aún está en otra pantalla. */
export async function askReload() {
  const ok = await confirmDialog({ title: 'Hay una versión nueva del juego', message: 'Recarga la página para seguir jugando. No pierdes nada.', confirmLabel: 'Recargar', cancelLabel: 'Ahora no', icon: 'recargar' });
  if (ok) await reloadGame();
  return ok;
}
