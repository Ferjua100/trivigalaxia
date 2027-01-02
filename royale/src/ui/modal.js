import { h } from './dom.js';
// Modales apilables. modal.open({ title, content (Node|string), actions: [{label, primary, onClick}], dismissable, className }) → { close, el }
export function createModal(ctx) {
  const layer = () => document.getElementById('modal-layer');
  const stack = [];
  function open({ title, content, actions = [], dismissable = true, className = '', onClose } = {}) {
    const close = (v) => {
      document.removeEventListener('keydown', onKey);
      try { api.ro?.disconnect(); } catch { /* nada */ }
      if (!backdrop.isConnected) return;
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), 180);
      stack.splice(stack.indexOf(api), 1);
      onClose?.(v);
    };
    const body = h('div.modal-body', {}, typeof content === 'string' ? h('p', { html: content }) : content);
    const btns = actions.length ? h('div.modal-actions', {}, actions.map((a) => h(`button.btn${a.primary ? '.btn-primary' : ''}${a.className ? '.' + a.className : ''}`, {
      onclick: async () => { ctx.audio?.play?.('click'); const r = await a.onClick?.(); if (r !== false) close(a.value); },
    }, a.label))) : null;
    const box = h(`div.modal${className ? '.' + className : ''}`, { role: 'dialog' },
      title ? h('div.modal-header', {}, h('h2', {}, title), dismissable ? h('button.modal-close', { 'aria-label': 'Cerrar', onclick: () => { ctx.audio?.play?.('click'); close(); } }, '✕') : null) : null,
      body, h('button.modal-more', { type: 'button', 'aria-label': 'Ver más', onclick: () => { body.scrollBy({ top: Math.max(120, body.clientHeight * 0.7), behavior: 'smooth' }); } }, '⬇ Hay más abajo'), btns);
    const backdrop = h('div.modal-backdrop', { onclick: (e) => { if (dismissable && e.target === backdrop) close(); } }, box);
    layer().appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('open'));
    // Aviso «Hay más abajo» cuando el contenido no cabe (pantallas bajas): nada importante queda escondido sin pista.
    const moreCheck = () => { const more = body.scrollHeight - body.clientHeight > 6 && body.scrollTop + body.clientHeight < body.scrollHeight - 6; box.classList.toggle('has-more', more); };
    body.addEventListener('scroll', moreCheck, { passive: true });
    setTimeout(moreCheck, 60); setTimeout(moreCheck, 500);
    const api = { close, el: box, body };
    try { const ro = new ResizeObserver(moreCheck); api.ro = ro; ro.observe(body); if (body.firstElementChild) ro.observe(body.firstElementChild); } catch { /* sin ResizeObserver */ }
    // Escape cierra solo el modal de arriba si se puede cerrar.
    function onKey(e) {
      if (e.key === 'Escape' && dismissable && stack[stack.length - 1] === api) { e.preventDefault(); e.stopPropagation(); close(); }
    }
    document.addEventListener('keydown', onKey);
    stack.push(api);
    return api;
  }
  function confirm(title, text, { okLabel = 'Aceptar', cancelLabel = 'Cancelar', peligro = false } = {}) {   // [web] peligro: lo que no se deshace, en rojo; lo amarillo, quedarse
    return new Promise((resolve) => open({ title, content: text, onClose: (v) => resolve(v === true), actions: [{ label: cancelLabel, primary: peligro, value: false }, { label: okLabel, primary: !peligro, className: peligro ? 'btn-red' : '', value: true }] }));
  }
  function alert(title, text, okLabel = '¡Vale!') {
    return new Promise((resolve) => open({ title, content: text, onClose: () => resolve(), actions: [{ label: okLabel, primary: true }] }));
  }
  // Capas propias a pantalla completa (p. ej. la revelación de cosméticos) que no usan open(): se apuntan aquí para que
  // closeAll() y count las vean igual que a un modal. Devuelve la función para quitarse de la pila.
  function register(close) {
    const api = { close: () => { const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1); close(); } };
    stack.push(api);
    return () => { const i = stack.indexOf(api); if (i >= 0) stack.splice(i, 1); };
  }
  return { open, confirm, alert, register, closeAll: () => [...stack].forEach((m) => m.close()), get count() { return stack.length; } };
}
