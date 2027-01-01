import { h } from './dom.js';
// Notificaciones breves. toast.show(text, { icon, type: 'info'|'success'|'reward'|'warn', duration })
// La carcasa (shell.js) los pone en cola y retiene los informativos mientras haya una ventana abierta;
// si aun así sale uno con una ventana abierta (avisos 'warn'), va abajo en el centro para no tapar la ✕.
export function createToast(ctx) {
  return {
    show(text, { icon = '✨', type = 'info', duration = 2600, tag = null } = {}) {
      const layer = document.getElementById('toast-layer');
      if (!layer) return;
      layer.classList.toggle('over-modal', (ctx.ui?.modal?.count || 0) > 0);
      // tag (opcional): permite quitar avisos que dejan de tener sentido (dismiss(tag)), p. ej. al cambiar de pantalla.
      const el = h(`div.toast.toast-${type}`, tag ? { dataset: { toastTag: tag } } : {}, h('span.toast-icon', {}, icon), h('span.toast-text', {}, text));
      layer.appendChild(el);
      requestAnimationFrame(() => el.classList.add('show'));
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, duration);
    },
    /** Quita ya los avisos visibles con esa etiqueta (sin etiqueta: todos). */
    dismiss(tag) {
      for (const el of document.querySelectorAll(tag == null ? '#toast-layer .toast' : `#toast-layer [data-toast-tag="${tag}"]`)) { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }
    },
  };
}
