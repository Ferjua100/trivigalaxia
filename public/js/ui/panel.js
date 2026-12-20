// TriviGalaxia — paneles y tarjetas.
//
//   import { Panel, Card } from '/js/ui/index.js';
//   Panel({ title: 'Misiones', icon: '🎯' }, contenido...)                 // cristal (por defecto)
//   Panel({ variant: 'paper', pad: 'lg' }, ...)                            // blanca, texto oscuro
//   Panel({ variant: 'wood' }, ...)                                        // «madera espacial»
//   Card({ onClick, selected, ribbon: '-30 %' }, h('h3', 'Planeta'), ...)  // tarjeta clicable
//
// variantes: 'glass' (def.) | 'solid' | 'sunk' | 'paper' | 'accent' | 'wood' | 'metal' | 'neon'
// Devuelve el nodo; .body es el contenedor de los hijos (el propio panel si no hay cabecera).

import { h } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';

export const PANEL_VARIANTS = ['glass', 'solid', 'sunk', 'paper', 'accent', 'wood', 'metal', 'neon'];

/**
 * @param {object} o  { variant, pad: 'none'|'sm'|'md'|'lg', title, icon, actions: nodo|nodos, glow, tag='section', class, style, aria }
 * @param  {...any} children
 */
export function Panel(o = {}, ...children) {
  if (o instanceof Node || typeof o === 'string' || Array.isArray(o)) { children.unshift(o); o = {}; }
  const variant = o.variant ?? 'glass';
  const head = (o.title || o.actions || o.icon)
    ? h('header.panel__head', o.icon ? h('span.panel__icon', iconNode(o.icon)) : null, h('h3.panel__title', o.title ?? ''), o.actions ? h('div.panel__actions', o.actions) : null)
    : null;
  const el = h(o.tag ?? 'section', {
    class: ['panel', `panel--${variant}`, o.pad && o.pad !== 'md' ? `panel--pad-${o.pad}` : null, { 'panel--glow': o.glow, 'on-paper': variant === 'paper' }, o.class],
    style: o.style, aria: o.aria, dataset: o.dataset,
  }, head, children);
  el.body = el;
  return el;
}

/**
 * Tarjeta interactiva: todo el panel es un botón (o enlace con href).
 * o: lo de Panel + { onClick, href, selected, locked, disabled, ribbon: texto, sound='click', ariaLabel }
 * Métodos: setSelected(bool).
 */
export function Card(o = {}, ...children) {
  if (o instanceof Node || typeof o === 'string' || Array.isArray(o)) { children.unshift(o); o = {}; }
  const interactive = !!(o.onClick || o.href);
  const el = Panel({ ...o, tag: o.href ? 'a' : (interactive ? 'button' : (o.tag ?? 'article')), class: [interactive && 'panel--interactive', { 'is-selected': o.selected, 'is-locked': o.locked }, o.class] },
    o.ribbon ? h('span.panel__ribbon', o.ribbon) : null, children);
  if (o.href) el.setAttribute('href', o.href);
  if (interactive && !o.href) { el.type = 'button'; if (o.disabled) el.disabled = true; }
  if (o.ariaLabel) el.setAttribute('aria-label', o.ariaLabel);
  if (o.selected !== undefined && interactive) el.setAttribute('aria-pressed', String(!!o.selected));
  if (interactive) {
    el.addEventListener('click', (ev) => { if (o.sound !== false) sfx.play(o.sound ?? 'click'); o.onClick?.(ev); });
    el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') sfx.play('hover'); });
  }
  el.setSelected = (v) => { el.classList.toggle('is-selected', !!v); if (interactive) el.setAttribute('aria-pressed', String(!!v)); return el; };
  return el;
}
