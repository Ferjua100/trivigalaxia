// Icono de gema en línea: la MISMA gema verde que el contador de la barra superior (assets/icons/gems.webp).
// Así un niño nunca ve dos «monedas» distintas (la gema verde y el emoji azul 💎) para lo mismo.
import { h } from './dom.js';

export const GEM_SRC = 'assets/icons/gems.webp';

/** <span class="gem-ico"><img></span>; si la imagen no carga, queda el emoji como respaldo. */
export function gemIco() {
  const img = h('img', { src: GEM_SRC, alt: 'gemas', draggable: 'false', decoding: 'async' });
  const wrap = h('span.gem-ico', {}, img);
  img.addEventListener('error', () => { wrap.textContent = '💎'; }, { once: true });
  return wrap;
}

/** Igual que gemIco() pero como HTML (para textos que se pintan con innerHTML, p. ej. modal.confirm). */
export const GEM_HTML = `<span class="gem-ico"><img src="${GEM_SRC}" alt="gemas" draggable="false" onerror="this.parentNode.textContent='💎'"></span>`;

/** Cambia cada «💎» de un texto por el icono de gema → lista de nodos/strings para h(). */
export function gemText(text) {
  const parts = String(text ?? '').split('💎');
  const out = [];
  parts.forEach((p, i) => { if (i) out.push(gemIco()); if (p) out.push(p); });
  return out;
}
