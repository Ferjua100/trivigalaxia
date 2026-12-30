// TriviGalaxia — lo que comparten «poner el reloj» (clock.js) y «pagar con monedas» (pay.js): la frase de la corrección, el reparto de la pizarra y
// los botones que siguen mientras se aprietan. Las frases y el reparto los da /shared/hands.js: aquí solo se pintan.

import { h } from '../core/dom.js';
import { glyph } from './glyphs.js';

/** «Has puesto las cuatro y veinticinco. Has cambiado las agujas… Eran las cinco y veinte.» @param {{ right, text, hint, good }} verdict handsVerdict() */
export function sayVerdict(box, verdict, { good = true } = {}) {
  box.className = `hnd-say ${verdict.right ? 'is-ok' : verdict.text ? 'is-bad' : 'is-plain'}`;
  box.replaceChildren(h('span.hnd-say__mark', { aria: { hidden: 'true' } }, glyph(verdict.right ? 'check' : 'cross')),
    h('span', verdict.text ? h('b', verdict.text) : null, verdict.hint ? h('span.hnd-say__hint', ` ${verdict.hint}`) : null, good && verdict.good ? h('span.hnd-say__good', ` ${verdict.good}`) : null));
  box.hidden = !verdict.text && !(good && verdict.good);
}
/** Lo que ha puesto otra persona (`who`), a quien lo mira: «Naira ha puesto las cuatro…», y sin la explicación del fallo, que habla de tú. */
export const verdictOf = (verdict, who) => (who ? { ...verdict, text: verdict.text.replace(/^Has /, `${who} ha `), hint: '' } : verdict);
export const verdictText = ({ text, hint, good }) => [text, hint, good].filter(Boolean).join(' ');

/** Reparto de la clase, de lo más repetido a lo menos y nunca de quién. @param {{ hands: Array<{ text, right, count }>, none?: number }} tally handsTally() */
export function TallyList(tally, { max = 6 } = {}) {
  const rows = tally?.hands ?? [], shown = rows.slice(0, max), rest = rows.slice(max).reduce((sum, row) => sum + row.count, 0), top = Math.max(1, ...rows.map((row) => row.count));
  return h('ol.hnd-tally', { aria: { label: 'Lo que ha contestado la clase' }, style: { '--rows': shown.length } }, shown.map(({ text, right, count }) => h('li', { class: ['hnd-tally__row', right ? 'is-ok' : null] },
    h('b.hnd-tally__n', String(count)), h('span.hnd-tally__text', h('span', text), right ? h('span.hnd-tally__ok', glyph('check'), h('span.sr-only', 'Correcta')) : null), h('i.hnd-tally__bar', { aria: { hidden: 'true' }, style: { '--w': (count / top).toFixed(3) } }))),
  rest ? h('li.hnd-tally__rest', rest === 1 ? 'Y otra respuesta más' : `Y otras ${rest} respuestas más`) : null);
}

/**
 * Al apretar y soltar hace `step()` una vez y, si se deja apretado, sigue. No espera al clic, que en un móvil no llega si se aprieta despacio; el del
 * teclado y el del lector de pantalla, que vienen solos, también valen.
 */
export function holdable(button, step) {
  let timer = 0, pressed = false, held = false, answered = 0;      // `answered`: cuándo se ha atendido al soltar, para no contar dos veces el clic que llega detrás
  const stop = () => { clearTimeout(timer); timer = 0; pressed = false; };
  const again = (wait) => { timer = setTimeout(() => { if (button.disabled || !button.isConnected) return; held = true; step(); again(Math.max(70, wait * 0.86)); }, wait); };
  const inside = (ev, more = 16) => { const r = button.getBoundingClientRect(); return ev.clientX >= r.left - more && ev.clientX <= r.right + more && ev.clientY >= r.top - more && ev.clientY <= r.bottom + more; };
  button.addEventListener('pointerdown', (ev) => { if (ev.button !== 0 || button.disabled) return; stop(); held = false; pressed = true; timer = setTimeout(() => again(200), 450); });
  button.addEventListener('pointerup', (ev) => { if (!pressed) return; stop(); answered = performance.now(); if (!held && !button.disabled && inside(ev)) step(); });
  for (const name of ['pointercancel', 'pointerleave', 'blur']) button.addEventListener(name, stop);
  button.addEventListener('contextmenu', (ev) => ev.preventDefault());      // en un móvil, apretar un rato abre el menú
  button.addEventListener('click', () => { const mine = answered && performance.now() - answered < 400; answered = 0; if (!mine) step(); });
  return button;
}
