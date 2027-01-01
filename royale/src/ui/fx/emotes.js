// Emotes-pegatina: el sticker (imagen 512×512 o emoji de respaldo + texto) y su animación de entrada/espera/salida.
// Se usa en combate (sobre la torre del rey de quien lo envía) y en la vista previa de la colección.
import { h, imgWithFallback } from '../dom.js';

export const EMOTE_SHOW_MS = 2500;
const CAT_COLOR = { alegria: '#ffca28', tristeza: '#42a5f5', enfado: '#ef5350', sorpresa: '#ab47bc', burla: '#66bb6a', competitivas: '#ff7043', especiales: '#26c6da' };

/** Ruta de la ilustración del emote (null en los emotes clásicos, que son emoji). */
export function emoteArt(def) {
  return def?.image || def?.art?.find?.((a) => a?.path)?.path || null;
}
export function emoteColor(def, content = null) {
  const cat = def?.emoteCategory;
  return content?.emoteCategories?.find?.((c) => c.id === cat)?.color || CAT_COLOR[cat] || '#ffd54f';
}

/** Pegatina (sin animación): para el selector de emotes y las vistas previas. */
export function renderEmoteSticker(def, { size = 'm', showText = true, content = null } = {}) {
  const d = def || { emoji: '😀', text: '' };
  const rarity = d.rarity || 'common';
  return h(`div.emo-sticker.emo-${size}.r-${rarity}`, { style: { '--emo-c': emoteColor(d, content) }, dataset: { emote: d.id || '' } },
    h('div.emo-burst'),
    imgWithFallback(emoteArt(d), { emoji: d.emoji || '😀', color: 'transparent', className: 'emo-img', alt: d.name || '' }),
    rarity === 'legendary' || rarity === 'mythic' ? h('div.emo-shine') : null,
    showText && (d.text || d.name) ? h('div.emo-text', {}, d.text || d.name) : null);
}

/**
 * Muestra una pegatina con entrada (rebote + balanceo), espera ~2,5 s y salida.
 * layer: contenedor posicionado; x, y: punto de anclaje (px dentro de layer; la pegatina queda encima).
 * Devuelve el elemento (se quita solo). Solo hay una pegatina por lado a la vez.
 */
export function popSticker(layer, def, { x = 0, y = 0, side = 0, ms = EMOTE_SHOW_MS, reduced = false, content = null, below = false } = {}) {
  if (!layer || !def) return null;
  layer.querySelectorAll(`.emo-pop[data-side="${side}"]`).forEach((el) => el.remove());
  const st = renderEmoteSticker(def, { size: 'battle', content });
  // 3.5: emotes de campeón de un Desafío online (animation.in === 'festive'): caen desde arriba, rebotan dos veces y
  // tiemblan, con su frase en un bocadillo grande y confeti. Con movimiento reducido, el fundido de siempre.
  const festive = def.animation?.in === 'festive';
  if (festive) st.classList.add('emo-festive');
  const el = h(`div.emo-pop.side-${side}${below ? '.below' : ''}${reduced ? '.reduced' : ''}${festive ? '.in-festive' : ''}`, { dataset: { side: String(side) }, style: { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` } }, st);
  if (!reduced && (def.rarity === 'legendary' || def.rarity === 'mythic')) {
    const c = emoteColor(def, content);
    for (let i = 0; i < (def.rarity === 'mythic' ? 10 : 6); i++) {
      st.append(h('i.emo-spark', { style: { '--a': `${Math.round((i / (def.rarity === 'mythic' ? 10 : 6)) * 360)}deg`, '--d': `${(i % 3) * 0.08}s`, background: i % 2 ? '#fff' : c } }));
    }
  }
  if (festive && !reduced) {
    const c = emoteColor(def, content);
    const colors = [c, '#ffd54f', '#ffffff', '#ff5a6e', '#3ee07a'];
    for (let i = 0; i < 10; i++) {
      st.append(h('i.emo-confetti', { style: { '--x': `${Math.round(((i / 9) - 0.5) * 220)}%`, '--r': `${(i % 2 ? 1 : -1) * (90 + i * 37)}deg`, '--d': `${0.28 + (i % 5) * 0.05}s`, background: colors[i % colors.length] } }));
    }
  }
  // Los emotes festivos se quedan un poco más (su duración va en el contenido: animation.durationMs).
  if (festive && Number(def.animation?.durationMs) > ms) ms = Math.min(4000, Number(def.animation.durationMs));
  layer.append(el);
  const t1 = setTimeout(() => el.classList.add('out'), Math.max(600, ms - 300));
  const t2 = setTimeout(() => el.remove(), ms + 50);
  el._cancel = () => { clearTimeout(t1); clearTimeout(t2); el.remove(); };
  return el;
}

/** Vista previa en la colección: la pegatina entra, se balancea y repite al tocar. */
export function playEmotePreview(el, def, { reduced = false, content = null } = {}) {
  if (!el) return { done: Promise.resolve('stopped'), skip() {}, stop() {} };
  el.classList.add('emo-preview-host');
  const pop = popSticker(el, def, { x: el.clientWidth / 2, y: el.clientHeight * 0.78, side: 'preview', reduced, content });
  let resolve; const done = new Promise((r) => { resolve = r; });
  const t = setTimeout(() => resolve('done'), EMOTE_SHOW_MS + 60);
  return { done, skip() { clearTimeout(t); pop?._cancel?.(); resolve('skipped'); }, stop() { clearTimeout(t); pop?._cancel?.(); resolve('stopped'); } };
}
