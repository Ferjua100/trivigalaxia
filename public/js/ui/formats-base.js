// TriviGalaxia — lo que comparten las piezas de unir, ordenar y escribir (docs/FORMATOS.md §6): tarjeta, ayuda de una
// línea, botones «Comprobar» y «Empezar otra vez», avisos para el lector de pantalla y celebración.
// Uso interno de match.js, order.js, write.js y formats.js: las pantallas importan desde /js/ui/index.js.

import { h, animate, fx, reducedMotion } from '../core/dom.js';
import { prefs } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { FORMAT_NAMES } from '/shared/formats.js';
import { glyph } from './glyphs.js';
import { Button } from './button.js';
import { Picture, openPictures } from './picture.js';
import { juntas } from './juntas.js';
import { listenKeys } from './trivia.js';

/** Letras de las tarjetas (columna derecha al unir y todas al ordenar): se ven en la pizarra y son también su tecla. */
export const CARD_LETTERS = ['A', 'B', 'C', 'D', 'E'];

/** Tarjetas de una columna, venga la pregunta como la manda el servidor ([{ text, image }]) o como se escribe (textos). */
export const cardsOf = (list) => (list ?? []).map((c) => (typeof c === 'string' ? { text: c, image: null } : { text: c?.text ?? '', image: c?.image ?? null }));

/** Al corregir ya se puede decir qué es cada dibujo: pone los nombres de verdad en las tarjetas (y en sus textos). */
export function tellNames(nodes, cards, names) {
  names?.forEach((text, i) => { if (cards[i]) { cards[i].text = text; setText(nodes[i].querySelector('.fmt-card__text'), text); } });
}

const longest = (text) => Math.max(1, ...text.split(/[\s-]+/).map((w) => w.length));

/** Texto de una tarjeta. Apunta las letras de su palabra más larga: si no cabe entera, el CSS baja la letra hasta que quepa. */
function setText(node, text) {
  node.textContent = juntas(text);
  node.style.setProperty('--long', longest(text));
  return node;
}

/** Con textos o palabras largas, la letra baja un poco en todas las tarjetas: iguales entre sí y sin partir palabras. */
export function markLong(el, cards) {
  el.classList.toggle('is-long', cards.some((c) => !c.image && c.text.length > 16));
  el.classList.toggle('has-longword', cards.some((c) => longest(c.text) > 12));
}

/** Una lista de huecos con al menos uno lleno, o null (= sin contestar). */
export const orNull = (slots) => (slots.some((v) => v !== null && v !== undefined) ? slots.map((v) => v ?? null) : null);

/**
 * Tarjeta blanca de unir u ordenar.
 * o: { card: { text, image }, tag (letra o número: tecla y nombre en la pizarra), readOnly, onTap, class, pin (nodo) }
 * Con dibujo, su nombre queda como etiqueta accesible y solo se ve al corregir.
 */
export function FormatCard(o) {
  const { text, image } = o.card;
  const el = h(o.readOnly ? 'div' : 'button', { class: ['fmt-card', image ? 'fmt-card--pic' : null, o.class], type: o.readOnly ? null : 'button' },
    o.tag ? h(o.readOnly ? 'span.fmt-card__tag' : 'kbd.kbd.kbd--auto.fmt-card__tag', { aria: { hidden: 'true' } }, o.tag) : null,
    h('span.fmt-card__body',
      image ? h('span.fmt-card__pic', { style: { '--card-ar': Math.min(4, Math.max(1.35, image.w / image.h || 0)).toFixed(2) } }, Picture(image, { alt: text, decorative: !o.readOnly })) : null,
      setText(h('span.fmt-card__text'), text)),
    o.pin ?? null);
  if (!o.readOnly) {
    el.addEventListener('click', () => o.onTap?.());
    el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && !el.disabled) sfx.play('hover'); });
  }
  return el;
}

/**
 * Armazón común de una pieza: grupo accesible con ayuda, cuerpo, botones y región viva.
 * o: las opciones de la pieza · p: { t, label, body (nodo), hint, reset (función | null), check (función), waiting (texto si falta algo),
 *      hintKey (función: con qué nombre se recuerda la ayuda, si una misma pieza se maneja de dos formas; sin decir nada, `t`),
 *      checkKey: tecla que hace de «Comprobar» y se ve en el botón. La llevan las piezas que en un portátil lo tienen lejos, en la otra columna
 *                (pagar, reloj y mapa): con un panel táctil, cruzar la pantalla en cada respuesta es media pregunta;
 *      pictures: función que da las columnas de tarjetas, para la lupa que enseña sus dibujos en grande }
 */
export function boardShell(o, p) {
  const live = h('span.sr-only', { role: 'status', aria: { live: 'polite' } });
  const hint = h('p.fmt__hint', glyph('info'), h('span', p.hint));
  hint.hidden = true;
  const label = p.checkKey ? h('span.fmt__label', 'Comprobar', h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } }, p.checkKey)) : 'Comprobar';
  const checkBtn = Button({ label, icon: 'check', size: 'lg', class: 'fmt__check', sound: false, onClick: p.check });
  const resetBtn = p.reset ? Button({ label: 'Empezar otra vez', icon: 'recargar', variant: 'secondary', class: 'fmt__reset', sound: false, title: 'Empezar otra vez', ariaLabel: 'Empezar otra vez', onClick: p.reset }) : null;
  if (p.checkKey && !o.readOnly && o.keys !== false) {
    checkBtn.setAttribute('aria-keyshortcuts', p.checkKey);
    listenKeys(checkBtn, (key) => key === p.checkKey.toLowerCase() && (p.check(), true));      // solo con el botón a la vista
  }
  let viewer = null;
  const zoomBtn = p.pictures && !o.readOnly ? Button({ icon: 'zoom', iconOnly: true, variant: 'info', class: 'fmt__zoom', sound: false, title: 'Ver los dibujos en grande', ariaLabel: 'Ver los dibujos en grande',
    onClick: () => { sfx.play('click'); viewer = openPictures(p.pictures(), { onClose: () => { viewer = null; } }); } }) : null;
  const actions = h('div.fmt__actions', resetBtn, zoomBtn, checkBtn);
  actions.hidden = !!o.readOnly;
  const el = h('div', { class: ['fmt', `fmt--${p.t}`, { 'fmt--board': o.readOnly }, o.class], role: 'group', aria: { label: p.label } }, hint, p.body, actions, live);
  const hintKey = () => p.hintKey?.() ?? p.t;
  let ready = false;
  return {
    el, actions, checkBtn, resetBtn, hint,
    say(text) { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); },
    /** Otra palabra en el botón («Pasar»), con su tecla al lado como estaba. */
    checkText(text) { if (p.checkKey) label.firstChild.nodeValue = text; else checkBtn.setLabel(text); },
    /** «Comprobar» se enciende cuando está todo; «Empezar otra vez», cuando hay algo que quitar. */
    paintActions({ complete, started }) {
      checkBtn.classList.toggle('is-waiting', !complete);
      checkBtn.setAttribute('aria-disabled', String(!complete));
      if (resetBtn) resetBtn.setDisabled(!started);
      if (complete && !ready && actions.isConnected && !actions.hidden) fx.bump(checkBtn);
      ready = complete;
    },
    /** Ayuda de una línea: 'auto' = hasta que conteste una vez este tipo de pregunta en este aparato. */
    paintHint() { hint.hidden = o.readOnly || o.hint === false || (o.hint !== true && !!prefs.get('formatHints')?.[hintKey()]); },
    learned() { if (o.hint !== true) prefs.set('formatHints', { ...prefs.get('formatHints'), [hintKey()]: true }); },
    /** La lupa sale si alguna tarjeta lleva dibujo. */
    paintZoom() { if (zoomBtn) zoomBtn.hidden = !p.pictures().some((list) => list.some((card) => card.image)); },
    closeZoom() { viewer?.close(); },
    sent(on) { actions.classList.toggle('is-sent', on); checkBtn.setLoading(on); if (on) { resetBtn?.setDisabled(true); hint.hidden = true; } },
  };
}

/** Falta algo por hacer: las tarjetas (o el campo) que faltan se menean. */
export function nudge(nodes, shell, text) {
  sfx.play('error');
  nodes.forEach((n) => fx.wiggle(n));
  shell.say(text);
}

/** Entrada de las tarjetas, en cascada. */
export function dropIn(nodes, step = 45) {
  if (reducedMotion()) return;
  nodes.forEach((n, i) => animate(n, [{ opacity: 0, transform: 'translateY(22px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 50 + i * step, easing: 'spring', fill: 'backwards' }));
}

export function celebrate(nodes) {
  if (reducedMotion()) return;
  nodes.forEach((n, i) => setTimeout(() => { if (n.isConnected) particles.sparks(n, { color: '#6FE9A6', count: 8, power: .9 }); }, i * 110));
}

/** Marca de la corrección: tic o cruz. */
export const okMark = (ok) => glyph(ok ? 'check' : 'cross');

/** Recuento de la pizarra: cuánta gente acertó esa tarjeta. */
export const Tally = (n, total) => h('span.fmt-card__tally', { aria: { label: `${n}${total ? ` de ${total}` : ''} aciertos` } }, glyph('check'), h('b', String(n)), total ? h('i', `/${total}`) : null);

export const formatLabel = (t) => FORMAT_NAMES[t] ?? 'Pregunta';
