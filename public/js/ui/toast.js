// TriviGalaxia — avisos emergentes (toasts).
//
//   import { toast } from '/js/ui/index.js';
//   toast('¡Guardado!');                                    // info
//   toast('¡Misión completada!', { type: 'success' });
//   toast('No tienes monedas suficientes', { type: 'error' });
//   toast('+50', { type: 'coin', icon: 'coin' });
//   const cerrar = toast('Sin conexión', { type: 'warn', duration: 0 });   // 0 = fijo hasta cerrar()
//   toast('Amigo conectado', { action: { label: 'Invitar', onClick } });
//   toast.success(msg) · toast.error(msg) · toast.warn(msg) · toast.info(msg)

import { h, animate } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';

const ICONS = { info: 'info', success: 'check', error: 'cross', warn: 'warn', coin: 'coin', plain: null };
const SOUNDS = { info: 'toast', success: 'toast', error: 'error', warn: 'toast', coin: 'coin', plain: null };
const MAX = 4;
const live = [];

function rootEl() {
  let r = document.getElementById('toast-root');
  if (!r) { r = h('div#toast-root', { role: 'region', aria: { label: 'Avisos' } }); document.body.appendChild(r); }
  return r;
}

/**
 * @param {string|Node} message
 * @param {object} o { type: 'info'|'success'|'error'|'warn'|'coin'|'plain', icon, duration=3600 (ms; 0 = no se va solo),
 *                     action: { label, onClick }, sound (nombre o false), id (sustituye a otro aviso con el mismo id) }
 * @returns {() => void} función para cerrarlo
 */
export function toast(message, o = {}) {
  const type = o.type ?? 'info';
  const root = rootEl();
  if (o.id) { const prev = live.find((t) => t.id === o.id); prev?.close(true); }
  const icon = o.icon !== undefined ? o.icon : ICONS[type];
  let timer = 0, gone = false;
  const el = h('div', { class: ['toast', `toast--${type}`], role: type === 'error' ? 'alert' : 'status', aria: { live: type === 'error' ? 'assertive' : 'polite' } },
    icon ? h('span.toast__icon', iconNode(icon)) : null,
    h('span.toast__text', message),
    o.action ? h('button.toast__action', { type: 'button', 'on:click': () => { sfx.play('click'); o.action.onClick?.(); close(); } }, o.action.label) : null);
  const entry = { id: o.id, el, close };
  function close(instant) {
    if (gone) return; gone = true;
    clearTimeout(timer);
    const i = live.indexOf(entry); if (i >= 0) live.splice(i, 1);
    if (instant === true) { el.remove(); return; }
    animate(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(.9)' }], { duration: 200, easing: 'in' }).finished.then(() => el.remove());
  }
  root.appendChild(el);
  live.push(entry);
  while (live.length > MAX) live[0].close();
  animate(el, [{ opacity: 0, transform: 'translateY(-28px) scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'spring' });
  const sound = o.sound === undefined ? SOUNDS[type] : o.sound;
  if (sound) sfx.play(sound);
  const duration = o.duration ?? Math.max(3600, String(el.textContent).length * 70);
  const arm = () => { if (duration > 0) timer = setTimeout(close, duration); };
  arm();
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', arm);
  el.addEventListener('click', (e) => { if (!e.target.closest('.toast__action') && duration > 0) close(); });
  return close;
}
toast.info = (m, o) => toast(m, { ...o, type: 'info' });
toast.success = (m, o) => toast(m, { ...o, type: 'success' });
toast.error = (m, o) => toast(m, { ...o, type: 'error' });
toast.warn = (m, o) => toast(m, { ...o, type: 'warn' });
/** Cierra todos. */
toast.clear = () => { for (const t of [...live]) t.close(); };
