// TriviGalaxia · Arte — CRUCIGRAMAS: las estampas de una lista larga (el álbum, la portada, los fondos de un mensaje), solo cuando se van a ver.
//   putStamp(h('span'), 'barrio')      deja en ese hueco la estampa de mapStampEl()
import { mapStampEl } from './mapas.js';

const vistas = new WeakMap();
let vigia = null;
/** Pone la estampa de un mapa en `foto` cuando está a punto de verse: en una lista larga no se bajan las veinte de golpe. */
export function putStamp(foto, id) {
  const pon = () => mapStampEl(id).then((s) => foto.prepend(s)).catch(() => {});
  if (typeof IntersectionObserver !== 'function') { pon(); return; }
  vigia ??= new IntersectionObserver((entradas) => { for (const e of entradas) if (e.isIntersecting) { vigia.unobserve(e.target); vistas.get(e.target)?.(); vistas.delete(e.target); } }, { rootMargin: '320px' });
  vistas.set(foto, pon); vigia.observe(foto);
}
