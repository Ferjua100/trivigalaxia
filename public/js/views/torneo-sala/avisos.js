// TriviGalaxia · Modo torneo · LO QUE VA ENCIMA de cualquier pantalla (docs/TORNEO.md §6.1, §9 y §12.2): pausa, silencio, la vuelta tras actualizar y
// «¿Sigues ahí?».   Overlay(env) → { el, update(), destroy() }
import { h, mount, animate, reducedMotion } from '/js/core/dom.js';
import { Button, toast } from '/js/ui/index.js';
import { Cara, Guia } from '/js/ui/torneo/piezas.js';
import { backText } from '/js/views/sala/comun.js';
import { yo } from './comun.js';

export function Overlay(env) {
  const { to } = env, el = h('div.tor-encima', { hidden: true, role: 'dialog', aria: { modal: 'true' } });
  let key = '', from = null, busy = false;
  async function here() {
    if (busy) return;
    busy = true;
    try { await to.act('here', {}); } catch (e) { if (e?.isNetwork) toast('No hay conexión. Prueba otra vez.', { type: 'info', id: 'torneo' }); } finally { busy = false; }
  }
  const quiet = (title, text, look, { shh = false } = {}) => {
    const me = yo(env);
    return h('section.tor-pant.tor-calla', { class: { 'is-shh': shh } }, h('div.tor-calla__g', Guia(me, look), shh ? h('span.tor-calla__s', { aria: { hidden: 'true' } }, 'Shhh') : null), h('h1', { tabindex: -1 }, title), text ? h('p', text) : null);
  };
  function make() {
    const { tour, you } = to, { by } = tour.paused ?? {};
    if (by === 'hush') return ['hush', () => quiet('Silencio en la nave.', 'Seguimos en un momento.', 'sleep', { shh: true })];
    if (by === 'restart') { const text = tour.restart ? `${backText(tour.restart)}.` : 'Seguimos en un momento.'; return [`restart|${text}`, () => quiet('¡Ya estamos de vuelta!', text, 'cheer')]; }
    if (by) return ['pause', () => quiet('Pausa', 'Seguimos donde estabais.', 'happy')];
    if (you.status === 'idle') return ['idle', () => h('section.tor-pant.tor-aqui', Cara(yo(env), { animated: true }), h('h1', { tabindex: -1 }, '¿Sigues ahí?'), h('p', 'Toca y seguimos.'), Button({ label: '¡Estoy aquí!', icon: 'check', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'estoy-aqui' }, onClick: here }))];
    return null;
  }
  function update() {
    const now = to.tour ? make() : null, next = now?.[0] ?? '';
    if (next === key) return;
    const opens = !key;
    key = next;
    if (!now) {
      el.hidden = true; el.replaceChildren(); env.block(false);
      if (from?.isConnected) from.focus({ preventScroll: true });
      from = null;
      return;
    }
    if (opens) { from = document.activeElement; env.block(true); }
    mount(el, now[1]()); el.hidden = false;
    el.setAttribute('aria-label', el.querySelector('h1').textContent);
    (el.querySelector('.btn') ?? el.querySelector('h1')).focus({ preventScroll: true });
    if (opens && !reducedMotion()) animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  }
  return { el, update, destroy() { env.block(false); } };
}
