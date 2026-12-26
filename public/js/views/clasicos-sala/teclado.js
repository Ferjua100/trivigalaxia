// Clásicos · EL TECLADO DE NÚMEROS: calcular, «¿Y tú?» y Repasar (contrato: docs/CLASICOS.md §10.4).
//
//   createPad({ op, card, clock, label, extra, onSubmit }) → { el, box, value, lock(sí), clear(), shake(), destroy() }
//     op: { text } · card: la carta ya dibujada, o null · clock: { el } la barra de tiempo, o null · extra: lo que va entre la operación y las teclas («¡Última!»)
//     onSubmit(numero) se llama con «¡Listo!» o Intro y con algo escrito. Con el teclado de verdad valen las cifras, Retroceso e Intro
import { h, animate } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';
import { iconNode } from '/js/ui/index.js';
import { VALUE_MAX } from '/shared/clasicos/online.js';
import { sayOp, opCls } from './voz.js';

const MAX = String(VALUE_MAX).length;

export function createPad({ op, card = null, clock = null, label = '¡Listo!', extra = null, cls = '', onSubmit }) {
  let written = '', locked = false;
  const box = h('span.cmp-calc__res.is-empty', { tabindex: 0, role: 'textbox', aria: { label: `Resultado de ${sayOp(op.text)}`, live: 'polite' } }, '?');
  const show = () => { box.textContent = written || '?'; box.classList.toggle('is-empty', !written); };
  const press = (k) => {
    if (locked) return;
    if (k === 'del') written = written.slice(0, -1);
    else if (written.length < MAX) written = written === '0' ? k : written + k;
    show();
  };
  const send = () => { if (locked) return; if (!written) { box.focus({ preventScroll: true }); wiggle(); return; } onSubmit(Number(written)); };
  const wiggle = () => animate(box, [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 260, easing: 'out', fill: 'none' });
  // pulsar con el dedo o el ratón no se lleva el foco: después, Intro sigue siendo «¡Listo!»
  const key = (inside, k, name, extraCls = '') => h('button', { type: 'button', class: ['cmp-tecla', extraCls], aria: { label: name }, dataset: { k }, 'on:pointerdown': (e) => e.preventDefault(), 'on:mousedown': (e) => e.preventDefault(), 'on:click': () => (k === 'ok' ? send() : press(k)) }, inside);
  const digit = (n) => key(n, n, n);
  const pad = h('div.cmp-teclas', { role: 'group', aria: { label: 'Números' } }, ['1', '2', '3'].map(digit), key(iconNode('backspace'), 'del', 'Borrar', 'is-del'), ['4', '5', '6'].map(digit),
    key(h('span', iconNode('check'), h('small', label)), 'ok', label, 'is-ok'), ['7', '8', '9'].map(digit), key('0', '0', '0', 'is-zero'));
  const el = h('div', { class: ['cmp-calc', { 'has-extra': extra, 'has-card': card }, cls] }, card ? h('span.cmp-calc__carta', card) : null, h('p', { class: opCls(op.text) }, h('span', { aria: { label: sayOp(op.text) } }, `${op.text} =`), box), clock?.el ?? null, extra, pad);
  /** Con el foco en un botón, Intro es para ese botón. */
  const onButton = () => document.activeElement?.closest?.('button') && el.contains(document.activeElement);
  const off = keys.bind({ ...Object.fromEntries(Array.from({ length: 10 }, (_, n) => [String(n), () => press(String(n))])), Backspace: () => press('del'), Delete: () => press('del'), Enter: () => { if (onButton()) return false; send(); } }, { repeat: false });
  return {
    el, box,
    get value() { return written; },
    lock(on) { locked = on; el.classList.toggle('is-locked', on); },
    clear() { written = ''; show(); },
    shake: wiggle,
    destroy: off,
  };
}
