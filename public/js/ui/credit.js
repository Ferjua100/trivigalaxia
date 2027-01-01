// TriviGalaxia — de quién es cada foto de verdad de las preguntas (docs/IMAGENES.md §10). Se enseña en pequeño sobre la foto, y solo después de contestar.
// En su propio archivo porque también lo piden piezas cargadas con import(): en una pestaña de antes, `picture.js` puede ser el antiguo (docs/CLIENT.md §4.10 quater).
//
//   showCredits(nodo)        // firma todas las fotos que haya dentro (los dibujos no llevan firma)
import { h } from '../core/dom.js';

/** ¿Es una foto de verdad? Lo dice la «r» del final del nombre (tools/images/build.mjs). */
export const isRealPhoto = (src) => /^\/img\/q\/[0-9a-f]{12}r\.webp$/.test(src ?? '');

let list = null;
/** { fichero: [autor, licencia] }. Se pide al salir la primera foto, para tenerlo al corregir; si falla, se volverá a pedir. */
export function loadCredits() {
  list ??= fetch('/img/fotos.json').then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status))))).catch(() => { list = null; return {}; });
  return list;
}

export async function showCredits(root) {
  const photos = [...(root?.querySelectorAll('.pic--photo') ?? [])];
  if (!photos.length) return;
  const credits = await loadCredits();
  for (const pic of photos) {
    const [author, license] = credits[pic.dataset.photo] ?? [];
    if (author && !pic.querySelector('.pic__credit')) pic.append(h('span.pic__credit', `${license === 'CC0' ? 'Foto: ' : '© '}${author} · ${license}`));
  }
}
