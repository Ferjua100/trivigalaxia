// TriviGalaxia — modales y diálogos con trampa de foco, Escape, fondo inerte y sonido.
//
//   import { Modal, openModal, confirmDialog, alertDialog } from '/js/ui/index.js';
//   const m = openModal({ title: 'Ajustes', content: nodo, actions: [Button({ label: 'Vale', onClick: () => m.close() })] });
//   const resultado = await m.closed;                 // lo que se pasó a m.close(resultado); undefined si se descartó
//   if (await confirmDialog({ title: '¿Salir de la partida?', message: 'Perderás las recompensas.', confirmLabel: 'Salir', danger: true })) ...
//   await alertDialog({ title: '¡Planeta desbloqueado!', message: '...', hero: planetEl(...) });

import { h, animate, focusables, toNode } from '../core/dom.js';
import { keys } from '../core/keys.js';
import { sfx } from '../audio/sfx.js';
import { Button, IconButton } from './button.js';
import { iconNode } from './glyphs.js';

const stack = [];
const root = () => document.getElementById('overlay-root') ?? document.body;

function setBackgroundInert(on) {
  for (const id of ['app', 'chrome-top', 'chrome-nav']) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (on) { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); }
    else { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); }
  }
  document.documentElement.classList.toggle('no-scroll', on);
  document.documentElement.classList.toggle('has-modal', on);   // los avisos (toast) se apartan de la cabecera del diálogo
}

/**
 * Crea un modal (sin abrirlo).
 * @param {object} o
 *  title        texto del título (también es el nombre accesible)
 *  content      nodo, cadena o array de nodos
 *  actions      array de nodos (botones) al pie
 *  hero         ilustración que sobresale por arriba (nodo o emoji): mascota, planeta, cofre...
 *  size         'sm' | 'md' (def.) | 'lg' | 'xl'   ·  align: 'center' (def.) | 'left'
 *  dismissible  true: se cierra con Escape, clic fuera y botón ✕ (def. true)
 *  closeButton  mostrar ✕ (def. = dismissible)
 *  onClose(resultado)
 *  sound        false para no sonar al abrir/cerrar
 *  class, role ('dialog' | 'alertdialog')
 * Devuelve { el, open(), close(resultado), closed: Promise, isOpen, body, setTitle(), setActions() }
 */
export function Modal(o = {}) {
  const dismissible = o.dismissible !== false;
  const titleId = `modal-t-${Math.random().toString(36).slice(2, 8)}`;
  const titleEl = o.title ? h('h2.modal__title', { id: titleId }, o.title) : null;
  const alerts = o.role === 'alertdialog';          // un aviso: el lector de pantalla lee también su texto, no solo el título
  const body = h('div.modal__body', { id: `${titleId}-d` }, toNode(Array.isArray(o.content) ? () => { const f = document.createDocumentFragment(); o.content.forEach((c) => { const n = toNode(c); if (n) f.appendChild(n); }); return f; } : o.content));
  const actions = h('div.modal__actions', o.actions ?? null);
  if (!o.actions?.length) actions.hidden = true;
  let api;
  const closeBtn = (o.closeButton ?? dismissible)
    ? IconButton({ icon: 'close', label: 'Cerrar', variant: 'danger', size: 'sm', round: true, class: 'modal__close', sound: false, onClick: () => api.close() })
    : null;
  const dialog = h('div', {
    class: ['modal', o.size && o.size !== 'md' ? `modal--${o.size}` : null, o.align === 'left' ? 'modal--left' : null, o.class],
    role: o.role ?? 'dialog', tabindex: '-1',
    aria: { modal: 'true', labelledby: titleEl ? titleId : undefined, label: titleEl ? undefined : (o.ariaLabel ?? 'Diálogo'), describedby: alerts ? body.id : undefined },
  }, closeBtn, o.hero ? h('div.modal__hero', iconNode(o.hero)) : null, titleEl, body, actions);
  const backdrop = h('div.modal-backdrop', dialog);

  let open = false, resolveClosed, prevFocus = null, popLayer = null, downOnBackdrop = false;
  const closed = new Promise((r) => { resolveClosed = r; });

  backdrop.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === backdrop; });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && downOnBackdrop) { if (dismissible) api.close(); else animate(dialog, [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 220, fill: 'none' }); }
  });
  backdrop.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const f = focusables(dialog);
      if (!f.length) { e.preventDefault(); dialog.focus(); return; }
      const first = f[0], last = f[f.length - 1];
      const a = document.activeElement;
      if (e.shiftKey && (a === first || a === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    } else if (e.key === 'Escape') {
      e.stopPropagation(); e.preventDefault();
      if (dismissible) api.close();
    }
  });

  /** Si desaparece lo que tenía el foco (una fila que se quita), vuelve al diálogo: sin él dentro, Escape y Tab no funcionan. */
  function keepFocus() {
    if (open && stack.at(-1) === api && (document.activeElement === document.body || !document.activeElement)) dialog.focus({ preventScroll: true });
  }
  const watcher = new MutationObserver(keepFocus);
  /** El alto del pie, que en una ventana alta se queda abajo: así lo que recibe el foco no nace debajo de los botones (components.css). */
  const foot = typeof ResizeObserver === 'function' ? new ResizeObserver(() => backdrop.style.setProperty('--modal-pie', `${actions.offsetHeight}px`)) : null;

  api = {
    el: dialog, backdrop, body, closed,
    keepFocus,
    get isOpen() { return open; },
    open() {
      if (open) return api;
      open = true;
      prevFocus = document.activeElement;
      if (!stack.length) setBackgroundInert(true);
      else stack[stack.length - 1].backdrop.setAttribute('inert', '');
      stack.push(api);
      popLayer = keys.pushLayer();
      keys.bind({ Escape: () => (dismissible ? api.close() : false) });      // con el foco fuera (se quitó lo que lo tenía, encima de la ventana), Escape también la cierra
      root().appendChild(backdrop);
      watcher.observe(dialog, { childList: true, subtree: true });
      foot?.observe(actions);
      if (o.sound !== false) sfx.play('modalOpen');
      animate(backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: 180 });
      animate(dialog, [{ opacity: 0, transform: 'translateY(40px) scale(.82)' }, { opacity: 1, transform: 'none' }], { duration: 440, easing: 'spring' });
      const target = dialog.querySelector('[data-autofocus]') ?? focusables(actions)[0] ?? focusables(body)[0] ?? dialog;
      // si quien lo abre ya ha puesto el foco dentro (en un campo), se respeta
      requestAnimationFrame(() => { if (!dialog.contains(document.activeElement)) try { target.focus({ preventScroll: true }); } catch { /* */ } });
      return api;
    },
    async close(result) {
      if (!open) return;
      open = false;
      watcher.disconnect(); foot?.disconnect();
      if (o.sound !== false) sfx.play('modalClose');
      popLayer?.(); popLayer = null;
      const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1);
      if (!stack.length) setBackgroundInert(false);
      else stack[stack.length - 1].backdrop.removeAttribute('inert');
      backdrop.style.pointerEvents = 'none';
      animate(backdrop, [{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'in' });
      await animate(dialog, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(16px) scale(.9)' }], { duration: 170, easing: 'in' }).finished;
      backdrop.remove();
      try { if (prevFocus?.isConnected) prevFocus.focus({ preventScroll: true }); else stack.at(-1)?.keepFocus(); } catch { /* */ }
      try { o.onClose?.(result); } catch (e) { console.error(e); }
      resolveClosed(result);
    },
    setTitle(t) { if (titleEl) titleEl.textContent = t; return api; },
    setContent(...nodes) { body.replaceChildren(...nodes.map(toNode).filter(Boolean)); return api; },
    setActions(nodes) { actions.replaceChildren(...(nodes ?? [])); actions.hidden = !nodes?.length; return api; },
  };
  return api;
}

/** Crea y abre un modal. Mismas opciones que Modal. */
export const openModal = (o) => Modal(o).open();

/** Cierra todos los modales abiertos (el router lo hace al cambiar de pantalla). */
export function closeAllModals() { for (const m of [...stack].reverse()) m.close(); }

/** ¿Hay algún modal abierto? */
export const anyModalOpen = () => stack.length > 0;

/**
 * Diálogo de confirmación. Resuelve true (confirmar) o false (cancelar / Escape / clic fuera).
 * o: { title, message (cadena o nodo), confirmLabel='Sí', cancelLabel='No', danger=false, hero, icon, size='sm',
 *      signal (AbortSignal: si ya no viene a cuento, se cierra sola, y es que no), focus ('cancel': el foco nace en cancelar sin pintar el aviso de peligro, para lo que no se puede deshacer) }
 */
export function confirmDialog(o = {}) {
  return new Promise((resolve) => {
    let m;
    const safe = o.danger || o.focus === 'cancel';          // el foco nace en «cancelar»: un Intro de más no confirma
    const cancel = Button({ label: o.cancelLabel ?? 'No', variant: 'ghost', sound: false, onClick: () => m.close(false) });
    const ok = Button({ label: o.confirmLabel ?? 'Sí', variant: o.danger ? 'danger' : 'primary', sound: 'click', onClick: () => m.close(true), attrs: safe ? {} : { 'data-autofocus': '' } });
    if (safe) cancel.setAttribute('data-autofocus', '');
    m = Modal({
      title: o.title ?? '¿Seguro?', hero: o.hero ?? o.icon, size: o.size ?? 'sm', role: 'alertdialog',
      content: typeof o.message === 'string' ? h('p', o.message) : o.message,
      actions: [cancel, ok], closeButton: false,
      onClose: (r) => resolve(r === true),
    }).open();
    if (o.signal?.aborted) m.close(false); else o.signal?.addEventListener('abort', () => m.close(false), { once: true });
  });
}

/**
 * Aviso con un solo botón. Resuelve al cerrarse.
 * o: { title, message, okLabel='¡Vale!', hero, icon, size='sm', variant='primary' }
 */
export function alertDialog(o = {}) {
  return new Promise((resolve) => {
    let m;
    m = Modal({
      title: o.title, hero: o.hero ?? o.icon, size: o.size ?? 'sm',
      content: typeof o.message === 'string' ? h('p', o.message) : o.message,
      actions: [Button({ label: o.okLabel ?? '¡Vale!', variant: o.variant ?? 'primary', onClick: () => m.close(), attrs: { 'data-autofocus': '' } })],
      closeButton: false, onClose: () => resolve(),
    }).open();
  });
}
