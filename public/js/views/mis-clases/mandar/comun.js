// TriviGalaxia — MANDAR DEBERES · piezas que comparten sus pantallas (docs/DEBERES.md §14).
//
//   Sheet({ title, content, done, onClose })     hoja al lado (en el móvil, desde abajo) con el foco dentro: es un Modal vestido de otra manera
//   SubScreen({ title, subtitle, back, … })      una pantalla dentro de la de mandar: «Las 10 de Matemáticas», «Elegir una a una»…
//   Face(persona) · Faces(personas, n)           caras de la clase
//   sent(ctx, { … })                             «Mandados a 3.º B…» con Deshacer: vive fuera de la pantalla, porque se vuelve a la clase
//   keepFocus(host, pinta)                       repinta sin quitarle el foco a quien usa el teclado (por `data-k`)
//   KINDS                                        cómo se dibuja cada clase de parada

import { h, mount, s } from '/js/core/dom.js';
import { Button, ScreenHeader, glyph, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon, planetEl } from '/js/art/index.js';
import { paradaEl, tipoDe } from '/js/art/deberes.js';
import { ASSIGNMENTS, stopLabel } from '/shared/assignments.js';
import { packNames, packOf, planetsOf, taskName } from './estado.js';

/* ───────── caras ───────── */
export const Face = (person, cls) => h('span.mnd-cara', { class: cls, aria: { hidden: 'true' } }, avatarEl(person?.avatar, { size: null }));
export const Faces = (people, n = 3) => h('span.mnd-caras', { aria: { hidden: 'true' } }, people.slice(0, n).map((one) => Face(one)));

/* ───────── dibujos ───────── */
/** Una parada de la receta, como la entienden los dibujos de los deberes. */
export const artOf = (task, start) => tipoDe({ kind: task.kind, label: stopLabel(task, packNames(start)), packs: (task.packIds ?? []).slice(0, 1).map((id) => packOf(start, id)).filter(Boolean) });
export const TaskArt = (task, start) => paradaEl(artOf(task, start));
/** Su nombre y, pequeño, el del planeta, como en «Temas»: hay quien busca «Matemáticas» y quien busca «Númerix». */
export const TaskName = (task, start) => { const planets = planetsOf(task, start); return [taskName(task, start), planets ? [' ', h('small.mnd-planeta', planets)] : null]; };
export const Planet = (pack) => planetEl(pack, { size: null, animated: false });

/* ───────── hojas y pantallas de dentro ───────── */
/**
 * @param {{ title: string, content: any, done?: string|null, doneButton?: HTMLElement, onClose?: () => void, class?: string }} o  done: texto del botón de abajo («Listo»); null = sin botón
 * @returns {{ close(): Promise, body: HTMLElement, el: HTMLElement }}
 */
export function Sheet({ title, content, done = 'Listo', doneButton = null, onClose, class: cls }) {
  const m = openModal({
    title, content, align: 'left', class: ['mnd-hoja', cls].filter(Boolean).join(' '), onClose,
    actions: doneButton ? [doneButton] : done ? [Button({ label: done, block: true, dataset: { act: 'listo' }, onClick: () => m.close() })] : null,
  });
  m.backdrop.classList.add('mnd-hoja-fondo');
  return m;
}

/** Cabecera, cuerpo y, abajo y siempre a la vista, el botón que cierra. */
export function SubScreen({ title, subtitle, back, actions, class: cls }, ...content) {
  const header = ScreenHeader({ title, subtitle, back, actions });
  const el = h('div.mnd-sub', { class: cls }, header, content);
  el.header = header;
  return el;
}
export const Bottom = (...buttons) => h('div.mnd-abajo', buttons);
export const Title = (iconName, text, id) => h('h3.mnd-h3', { id }, iconName ? icon(iconName, { size: 22 }) : null, text);
export const Field = (iconName, title, ...content) => h('div.mnd-campo', Title(iconName, title), content);
/** Enlace que es un botón: 44 px de alto y subrayado. */
export const TextButton = (label, onClick, o = {}) => h('button.mnd-enlace', { type: 'button', class: o.class, dataset: o.dataset, aria: o.aria, 'on:click': onClick }, o.icon ? icon(o.icon, { size: 20 }) : null, h('span', label));
/** Casilla en una fila: clases, personas de un grupo, tablas. */
export function CheckRow({ label, sub, checked, art, onChange, k }) {
  const el = h('button.mnd-casilla', { type: 'button', role: 'checkbox', aria: { checked: String(!!checked) }, dataset: { k }, 'on:click': () => { const on = el.getAttribute('aria-checked') !== 'true'; if (onChange(on) === false) return; el.setAttribute('aria-checked', String(on)); } },
    h('i', glyph('check')), art ?? null, h('span', h('b', label), sub ? h('small', sub) : null));
  return el;
}
/** Chapa que se enciende y se apaga. */
/** Mandar: un avión de papel. El visto (✓) es para lo que ya está hecho. */
export const sendArt = () => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M2.6 11.2 20.6 3.3c.6-.3 1.2.3 1 .9l-5 16.2c-.2.6-.9.8-1.4.3l-4.4-4.1-2.6 2.9c-.4.4-1.1.2-1.1-.4v-5l9-8-11 7-3-.9c-.5-.2-.6-.8-.1-1Z', fill: 'currentColor' }));
export function Pill({ label, on, art, onClick, k, dataset }) {
  return h('button.mnd-chapa', { type: 'button', aria: { pressed: String(!!on) }, dataset: { k, ...dataset }, 'on:click': onClick }, art ?? null, h('span', label));
}

/* ───────── el foco ───────── */
export function keepFocus(host, paint, fallback = null) {
  const had = host.contains(document.activeElement) ? document.activeElement : null, key = had?.closest('[data-k]')?.dataset.k;
  paint();
  if (!had) return;
  if (had.isConnected) { if (document.activeElement !== had) had.focus({ preventScroll: true }); return; }      // el mismo nodo, vuelto a poner: al quitarlo se le fue el foco
  const same = key && host.querySelector(`[data-k="${CSS.escape(key)}"]:not([disabled])`), next = same || (typeof fallback === 'string' ? host.querySelector(fallback) : fallback);
  next?.focus({ preventScroll: true });
}

/* ───────── «Mandados» ───────── */
let bar = null;
/**
 * El aviso de que han salido, con Deshacer. Dura 10 segundos; con el foco encima, hasta 30 (§18): quien usa el teclado o un lector llega a tiempo.
 * @param {{ strong: string, rest: string, onUndo: ({ late: boolean }) => Promise<void> }} o
 */
export function sent(ctx, { strong, rest, onUndo }) {
  bar?.close();
  const started = Date.now(), left = h('small', { aria: { hidden: 'true' } }, String(ASSIGNMENTS.undoMs / 1000));
  let timer = 0, busy = false;
  const button = h('button', { type: 'button', dataset: { act: 'deshacer' }, 'on:click': undo }, 'Deshacer', left);
  const el = h('div.mnd-aviso', { role: 'status' }, h('i', { aria: { hidden: 'true' } }, glyph('check')), h('p', h('b', strong), ` ${rest}`), button);
  async function undo() {
    if (busy) return;
    busy = true; button.disabled = true;
    try { await onUndo({ late: Date.now() - started > ASSIGNMENTS.undoMs }); close(); } catch (e) {
      close();
      toast.info(e?.details?.reason === 'started' ? 'Ya ha empezado alguien. Puedes cerrarlos desde sus resultados.' : ctx.api.messageOf(e), { id: 'mnd-deshacer' });
    }
  }
  function tick() {
    const ms = Date.now() - started, sec = Math.ceil((ASSIGNMENTS.undoMs - ms) / 1000);
    left.textContent = String(Math.max(0, sec)); left.hidden = sec <= 0;
    if (!busy && ms > (el.contains(document.activeElement) ? ASSIGNMENTS.undoGraceMs : ASSIGNMENTS.undoMs)) close();
  }
  function close() { clearInterval(timer); el.remove(); if (bar?.el === el) bar = null; }
  bar = { el, close };
  document.body.append(el);
  timer = setInterval(tick, 250);
  // La pantalla de la clase entra a la vez y el router le da el foco: el aviso lo recoge cuando ya está puesta.
  const focus = () => { if (el.isConnected) button.focus({ preventScroll: true }); };
  window.addEventListener('tg:route', () => setTimeout(focus, 60), { once: true });
  setTimeout(focus, 700);
  return close;
}
/** Se quita al abrir otra vez la pantalla de mandar. */
export const hideSent = () => bar?.close();

export { mount };
