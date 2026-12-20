// TriviGalaxia — botones con relieve 3D, brillo, pulsación, estado «cargando» y sonido integrado.
//
//   import { Button, IconButton, PlayButton, LinkButton } from '/js/ui/index.js';
//   Button({ label: 'Continuar', onClick })                       // primario (color de acento del tema)
//   Button({ label: 'Tienda', variant: 'secondary', icon: '🛒', size: 'lg' })
//   Button({ label: 'Borrar', variant: 'danger', onClick: async () => { await api.del(...) } })  // se pone «cargando» solo
//   IconButton({ icon: 'close', label: 'Cerrar', onClick })       // label = texto accesible (obligatorio)
//   PlayButton({ label: '¡JUGAR!', onClick })                     // el gigante de la portada
//   Button({ label: 'Ver planeta', href: '#/planeta/mates' })     // como enlace <a>
//
// Devuelven el nodo <button> (o <a>) con métodos: setLoading(bool), setDisabled(bool), setLabel(texto),
// setIcon(icono), press() (animación de pulsación + onClick, para atajos de teclado).

import { h } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';

export const BUTTON_VARIANTS = ['primary', 'secondary', 'info', 'success', 'danger', 'paper', 'ghost'];
export const BUTTON_SIZES = ['sm', 'md', 'lg', 'xl'];

/**
 * @param {object} o
 *  label        texto (cadena o nodo)
 *  sub          segunda línea pequeña bajo el texto
 *  variant      'primary' | 'secondary' | 'info' | 'success' | 'danger' | 'paper' | 'ghost'   (def. 'primary')
 *  size         'sm' | 'md' | 'lg' | 'xl'                                                      (def. 'md')
 *  icon         nodo, nombre de glifo ('back', 'coin'...) o emoji; iconRight igual, a la derecha
 *  onClick(ev)  si devuelve una promesa, el botón queda «cargando» hasta que termine
 *  href         si se pasa, se crea un <a>
 *  block        ocupa todo el ancho · shine: destello periódico · round: (solo icono) circular
 *  disabled, loading, type ('button'), ariaLabel, title, class, dataset, attrs
 *  sound        nombre de efecto de sfx o false para silencio (def. 'click'; 'clickBig' en xl/play)
 *  badge        nodo (p. ej. Badge) que se coloca en la esquina
 */
export function Button(o = {}) {
  const variant = o.variant ?? 'primary';
  const size = o.size ?? 'md';
  const iconOnly = !!o.iconOnly;
  const labelEl = h('span.btn__label', o.label ?? '', o.sub ? h('span.btn__sub', o.sub) : null);
  const iconEl = o.icon ? h('span.btn__icon', iconNode(o.icon)) : null;
  const iconR = o.iconRight ? h('span.btn__icon', iconNode(o.iconRight)) : null;
  const dots = h('span.btn__dots', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i'));
  const face = h('span.btn__face', iconEl, iconOnly ? null : labelEl, iconR, dots);
  const tag = o.href ? 'a' : 'button';
  const el = h(tag, {
    class: ['btn', `btn--${variant}`, `btn--${size}`, { 'btn--block': o.block, 'btn--icon': iconOnly, 'btn--round': o.round, 'btn--shine': o.shine, 'btn--play': o.play }, o.class],
    type: tag === 'button' ? (o.type ?? 'button') : undefined,
    href: o.href,
    title: o.title,
    dataset: o.dataset,
    attrs: o.attrs,
    aria: { label: o.ariaLabel ?? (iconOnly ? o.label : undefined) },
  }, face, o.badge ? h('span.btn__badge', o.badge) : null);

  let busy = false;
  const sound = o.sound === undefined ? (o.play || size === 'xl' ? 'clickBig' : 'click') : o.sound;

  el.setLoading = (v) => {
    busy = !!v;
    el.classList.toggle('is-loading', busy);
    if (busy) el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    return el;
  };
  el.setDisabled = (v) => {
    if (tag === 'button') el.disabled = !!v;
    else { el.classList.toggle('is-disabled', !!v); el.setAttribute('aria-disabled', v ? 'true' : 'false'); if (v) el.setAttribute('tabindex', '-1'); else el.removeAttribute('tabindex'); }
    return el;
  };
  el.setLabel = (text, sub) => { labelEl.replaceChildren(text ?? '', ...(sub ? [h('span.btn__sub', sub)] : [])); if (iconOnly) el.setAttribute('aria-label', String(text)); return el; };
  el.setIcon = (icon) => { if (iconEl) iconEl.replaceChildren(iconNode(icon)); return el; };
  el.press = () => {
    if (busy || el.disabled) return;
    el.classList.add('is-pressed');
    setTimeout(() => el.classList.remove('is-pressed'), 130);
    el.click();
  };

  el.addEventListener('click', (ev) => {
    if (busy || el.classList.contains('is-disabled')) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    if (sound) sfx.play(sound);
    if (!o.onClick) return;
    let out;
    try { out = o.onClick(ev); } catch (e) { console.error(e); }
    if (out && typeof out.then === 'function') {
      el.setLoading(true);
      out.catch((e) => { if (e?.name !== 'AbortError') console.error(e); }).finally(() => el.setLoading(false));
    }
  });
  el.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse' && !el.disabled && !busy) sfx.play('hover'); });

  if (o.disabled) el.setDisabled(true);
  if (o.loading) el.setLoading(true);
  return el;
}

/** Botón solo icono (cuadrado; `round: true` circular). `label` es el texto accesible. */
export function IconButton(o = {}) {
  const el = Button({ variant: 'ghost', ...o, iconOnly: true });
  if (!o.title && o.label && o.tooltip !== false) el.title = o.label;
  return el;
}

/** El botón gigante de «JUGAR»: late, brilla y suena más gordo. */
export function PlayButton(o = {}) {
  return Button({ label: '¡JUGAR!', variant: 'primary', size: 'xl', ...o, play: true });
}

/** Acción terciaria con pinta de enlace subrayado. o: { label, onClick, href, sound } */
export function LinkButton(o = {}) {
  const el = h(o.href ? 'a' : 'button', { class: ['link-btn', o.class], href: o.href, type: o.href ? undefined : 'button' }, o.label ?? '');
  el.addEventListener('click', (ev) => { if (o.sound !== false) sfx.play(o.sound ?? 'click'); o.onClick?.(ev); });
  return el;
}

/** Botón «atrás» estándar (flecha). o: { onClick, href, label='Volver' } */
export function BackButton(o = {}) {
  return IconButton({ icon: 'back', label: 'Volver', variant: 'ghost', sound: 'back', ...o });
}
