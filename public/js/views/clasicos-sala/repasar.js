// Clásicos · REPASAR «Las que se te han resistido» (contrato: docs/CLASICOS.md §4.9). Sin reloj, sin monedas y sin nadie mirando.
//
//   openReview(items, { send }) → Promise<{ gone: [key] }>     se cumple al cerrarlo
//     items: [{ key, text, result, trick }] (final.you.calc.resisted, o las de «Partidas»)
//     send(key, value) → { right, result, trick, gone }: por defecto, POST /api/classics/review. `gone`: ya la ha hecho bien dos veces y sale de la lista
//
// Se hacen de una en una; la que se falla vuelve al final. Cada una sale aquí hasta que se acierta una vez.
import { h, animate, useCss } from '/js/core/dom.js';
import { api } from '/js/core/api.js';
import { Button, openModal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { cardSfx } from '/js/audio/clasicos.js';
import { createPad } from './teclado.js';
import { plural, sayOp, whole, opCls } from './voz.js';

const post = (key, value) => api.post('/classics/review', { key, value });

export async function openReview(items, { send = post } = {}) {
  await useCss('/css/views/clasicos-mesa.css');
  const left = [...items], total = left.length, gone = [];
  if (!total) return { gone };
  let pad = null, again = null;
  const count = h('p.cmp-repaso__n', { role: 'status' }), body = h('div.cmp-repaso__caja'), box = h('div.cmp-repaso', count, body);
  const trick = (t) => h('p.cmp-calc__truco', icon('cerebro', { size: null }), h('span', h('b', 'Un truco: '), whole(t)));
  const modal = openModal({ title: 'Las que se te han resistido', content: box, size: 'md', class: 'cmp-ventana', onClose: () => { pad?.destroy(); } });
  const swap = (...nodes) => { pad?.destroy(); pad = null; body.replaceChildren(...nodes); animate(body, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 220, fill: 'none' }); };
  const button = (label, onClick, act) => Button({ label, size: 'lg', block: true, onClick, attrs: { 'data-act': act } });

  function ask() {
    if (!left.length) return end();
    const item = left[0]; again = null;
    count.textContent = left.length === 1 ? (total === 1 ? 'Solo una' : 'La última') : `Quedan ${left.length}`;
    const hint = h('div.cmp-repaso__truco', Button({ label: 'Ver truco', icon: 'cerebro', size: 'sm', variant: 'secondary', onClick: () => { hint.replaceChildren(trick(item.trick)); pad.box.focus({ preventScroll: true }); }, attrs: { 'data-act': 'truco' } }));
    const next = createPad({ op: { text: item.text }, extra: hint, cls: 'is-repaso', onSubmit: async (value) => {
      if (again) return;
      next.lock(true);
      const r = await Promise.resolve(send(item.key, value)).catch((e) => ({ error: e }));
      if (!modal.isOpen || pad !== next) return;
      if (r?.error && r.error.status !== 404) { next.lock(false); count.textContent = r.error.message ?? 'No se ha podido comprobar. Inténtalo otra vez.'; return; }
      const right = r?.error ? value === item.result : r.right;                  // 404: ya no estaba en su lista (la ha sacado en otro sitio). Se sigue igual
      left.shift(); if (!right) left.push(item); else if (r?.gone || r?.error) gone.push(item.key);
      answer(item, value, right, r);
    } });
    swap(next.el); pad = next; next.box.focus({ preventScroll: true });
  }
  function answer(item, value, right, r) {
    cardSfx.play(right ? 'bien' : 'casi');
    const go = button(left.length ? 'Seguir' : 'Terminar', ask, 'seguir');
    swap(h('div', { class: ['cmp-calc', right ? 'is-good' : 'is-soft'], role: 'status' },
      h('p.cmp-calc__casi', right ? (r?.gone ? '¡Dominada!' : '¡Bien!') : '¡Casi!'),
      h('p', { class: opCls(item.text) }, h('span', { aria: { label: `${sayOp(item.text)} son` } }, `${item.text} =`), h('b.cmp-calc__buena', String(item.result))),
      right ? h('p.cmp-calc__tuya', r?.gone ? 'Ya no te hace falta repasarla' : 'Otro día la haces bien una vez más, y sale de la lista') : h('p.cmp-calc__tuya', 'Has puesto ', h('b', String(value))),
      right ? null : trick(item.trick)), go);
    go.focus({ preventScroll: true });
  }
  function end() {
    count.textContent = '';
    const done = button('Cerrar', () => modal.close(), 'cerrar');
    swap(h('div.cmp-calc.is-good', { role: 'status' }, h('p.cmp-calc__casi', '¡Repasadas!'), h('p.cmp-calc__tuya', gone.length ? `${plural(gone.length, 'ha salido', 'han salido')} de tu lista` : 'La próxima vez te saldrán mejor')), done);
    done.focus({ preventScroll: true });
  }
  ask();
  await modal.closed;
  return { gone };
}
