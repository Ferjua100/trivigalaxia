// TriviGalaxia — LOS DEBERES · el camino de islas (docs/DEBERES.md §15.3 y §18).
//
//   const camino = Camino(ctx, card, { today, cards, … });   camino.el
//
//   .dbr-camino
//     .dbr-camino__cielo     el dibujo (art/deberes.js), de adorno
//     .dbr-camino__cab       volver · título y fecha · la voz
//     .dbr-camino__arriba    la nota, lo que dice el guía o «¿No eres Nora?»: uno detrás de otro, solo lo que haga falta
//     ol.dbr-camino__paradas los botones de verdad, encima de cada isla. Si no caben (letra grande, muchas paradas), en lista (.es-lista)
//     .dbr-pie               la que toca, con el único botón grande
//
// Flechas entre paradas, Intro abre, Escape vuelve. El foco cae en el botón grande.

import { h } from '/js/core/dom.js';
import { Button, IconButton, glyph, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { escenaEl, paradaEl, tipoDe } from '/js/art/deberes.js';
import { Nota } from '/js/ui/nota.js';
import { Dice, VoiceButton, changePerson, sobre } from './comun.js';
import { chestWaits, isSeen, markSeen, voice } from './datos.js';
import { CHEST_ARIA, COMPANION, EACH, FIRST_TIME, PRACTICE, dueText, firstTry, guidePath, isCold, longGone, nextStop, notYou, pathButton, realStops, shortestStop, stopAria, underText } from './textos.js';

const FIRST = 'camino';
const MIN = 0.38;            // por debajo, las islas no se distinguen

/**
 * @param {object} card  el de GET /assignments/mine/:id
 * @param {{ today: string, now: number, cards?: object[], onStop: (stop) => any, onChest: () => any, onFix: () => any, onMessage: () => any, onBack: () => any }} o
 */
export function Camino(ctx, card, { today, now, cards = [], practice = false, onStop, onChest, onFix, onMessage, onBack }) {
  const stops = card.stops, done = card.status === 'done', closed = card.closed && !done;
  const back = !done && longGone(cards.length ? cards : [card], now), first = !isSeen(ctx, FIRST);
  const chestReady = done && (card.chest === 'look' || (card.chest === 'given' && (card.chestSaved === true || chestWaits(ctx, card.id))));
  const stop = done || closed ? null : back && card.status === 'todo' ? shortestStop(card) : nextStop(card);
  const at = stop ? stops.indexOf(stop) : done ? stops.length : -1;
  const says = practice ? PRACTICE.text : guidePath(card, { today, first, back });
  if (first) markSeen(ctx, FIRST);
  const me = ctx.session.me ?? {};
  const askWho = !done && !closed && card.status === 'half' && card.lastAt && isCold(card, now);

  /** Lo que se oye al entrar, o al poner la voz. */
  const read = () => [card.title, card.noteText ? `Tu profe os dice: ${card.noteText}` : '', says, stop ? `Te toca: ${stop.label}` : chestReady ? 'Abre el cofre.' : ''].filter(Boolean).join('. ');

  /* ───────── las paradas ───────── */
  const emblem = (what) => h('span.dbr-isla__art', { aria: { hidden: 'true' } }, paradaEl(what));       // solo en lista: en el dibujo ya está su isla
  const labels = stops.map((x, i) => {
    const now_ = i === at, state = x.gone ? 'gone' : x.status === 'done' ? 'hecha' : now_ ? 'ahora' : 'luego';
    return h('li.dbr-camino__li', h('button.dbr-isla', { type: 'button', class: `es-${state}`, disabled: x.gone || undefined, 'data-focus-key': `parada-${x.id}`, aria: { label: stopAria(x, i, stops.length, { now: now_ }), current: now_ ? 'step' : undefined }, 'on:click': () => tap(x) },
      x.status === 'done' ? h('i.dbr-isla__ok', { aria: { hidden: 'true' } }, glyph('check')) : h('i.dbr-isla__n', { aria: { hidden: 'true' } }, String(i + 1)), h('span', { aria: { hidden: 'true' } }, h('b', x.label), h('small', x.gone ? 'Ya no está' : underText(x, { now: now_ }))), emblem(tipoDe(x))));
  });
  const chest = card.chest || !done ? h('li.dbr-camino__li', h('button.dbr-isla.es-cofre', { type: 'button', class: { 'es-ahora': chestReady, 'es-hecha': done && !chestReady }, 'data-focus-key': 'cofre', aria: { label: done && !chestReady ? CHEST_ARIA.given : chestReady ? CHEST_ARIA.look : CHEST_ARIA.locked }, 'on:click': () => { if (chestReady || done) { ctx.sfx.play('click'); onChest(); } else { ctx.sfx.play('error'); toast('El cofre se abre al terminar las paradas.', { icon: 'regalo' }); } } }, h('span', { aria: { hidden: 'true' } }, h('b', 'El cofre')), emblem({ tipo: 'cofre' }))) : null;
  const list = h('ol.dbr-camino__paradas', { aria: { label: 'Tus paradas' } }, labels, chest);

  async function tap(x) {
    ctx.sfx.play('click');
    if (x.status !== 'done' && closed) return toast(guidePath(card, { today }), { icon: 'mochila' });
    if (x.status !== 'done') return onStop(x);
    const right = Number.isInteger(x.right) ? firstTry(x.right, x.total) : '¡Hecha!';
    if (!card.canRepeat) return toast(`${x.label}: ${right}`, { icon: 'check' });
    const m = openModal({ title: x.label, hero: h('span.dbr-mhero', paradaEl(tipoDe(x))), size: 'sm', content: [h('p.dbr-modal__grande', right), h('p', PRACTICE.text)], actions: [Button({ label: PRACTICE.button, icon: 'recargar', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: async () => { m.close(); await onStop(x); } })] });
    return undefined;
  }

  /* ───────── el botón grande ───────── */
  const fixes = !stop && done && card.canFix > 0, label = pathButton(card, { stop, chest: chestReady });
  const go = Button({ label, icon: stop ? 'jugar' : chestReady ? 'regalo' : fixes ? 'cerebro' : 'back', size: 'lg', shine: true, ariaLabel: stop ? `${label} ${stop.label}` : label, attrs: { 'data-autofocus': '', 'data-focus-key': 'vamos' }, onClick: () => (stop ? onStop(stop) : chestReady ? onChest() : fixes ? onFix() : onBack()) });
  const pie = h('footer.dbr-pie', { class: { 'es-solo': !stop, 'es-larga': stop?.label?.length > 32 } }, h('span.dbr-pie__art', { aria: { hidden: 'true' } }, paradaEl(stop ? tipoDe(stop) : { tipo: 'cofre' })),
    h('div.dbr-pie__txt', { aria: { hidden: 'true' } }, stop ? [h('span', `Parada ${at + 1}`), h('b', stop.label)] : done ? h('b', chestReady ? (card.chest === 'look' ? '¡Todo hecho!' : 'Tu cofre te espera') : '¡Hechos!') : h('b', 'Cerrados')), go);

  /* ───────── arriba ───────── */
  const message = card.messageText ? Button({ label: 'Mensaje de tu profe', icon: sobre(), size: 'sm', variant: card.message?.isNew ? 'primary' : 'secondary', attrs: { 'data-focus-key': 'mensaje' }, onClick: onMessage }) : null;
  const help = IconButton({ icon: icon('adultos', { size: null }), label: 'Para quien acompaña', round: true, class: 'dbr-camino__casa', onClick: () => {
    const m = openModal({ title: 'Para quien acompaña', align: 'left', content: h('p.dbr-modal__texto', COMPANION), actions: [Button({ label: 'Vale', icon: 'check', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
  } });
  /** Sin sitio para la nota (pantalla pequeña o letra grande): un botón que la abre. */
  function openNote() {
    const m = openModal({ title: 'De tu profe', content: Nota(card.noteText), actions: [Button({ label: 'Vale', icon: 'check', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
    voice.say(ctx, card.id, card.noteText);
  }
  const top = [
    askWho ? h('div.dbr-camino__quien', h('span', notYou(me.username)), Button({ label: 'Cambiar de persona', size: 'sm', variant: 'secondary', attrs: { 'data-focus-key': 'cambiar-persona' }, onClick: () => changePerson(ctx) })) : null,
    card.noteText && !done ? h('div.dbr-camino__nota', Nota(card.noteText)) : null,
    card.noteText && !done ? h('div.dbr-camino__carta.dbr-camino__plegada', Button({ label: 'Tu profe os dice…', icon: sobre(), size: 'sm', variant: 'secondary', attrs: { 'data-focus-key': 'nota' }, onClick: openNote })) : null,
    says ? Dice(says, { mood: closed ? 'happy' : 'point', sub: first && says === FIRST_TIME.guide ? FIRST_TIME.text : null, class: 'dbr-camino__dice' }) : null,
    message ? h('div.dbr-camino__carta', message) : null,
  ].filter(Boolean);
  const voz = VoiceButton(ctx, card.id, { read });
  const sky = h('div.dbr-camino__cielo', { aria: { hidden: 'true' } });
  const arriba = h('div.dbr-camino__arriba', top), cab = h('header.dbr-camino__cab',
    IconButton({ icon: 'back', label: 'Volver a tus deberes', round: true, variant: 'secondary', attrs: { 'data-focus-key': 'volver' }, onClick: onBack }),
    h('div', h('h1', { class: { 'es-largo': card.title.length > 22, 'es-muy-largo': card.title.length > 34 } }, card.title), h('p', card.dueDay && !done ? h('span.dbr-camino__dia', icon('calendario', { size: 18 }), h('span', dueText(card, today, { short: true }))) : null, h('em', EACH))), h('div.dbr-camino__bot', voz, help));
  const el = h('section.dbr-camino', { class: { 'es-inicio': top.length > 0 } }, sky, cab, arriba, list, pie);

  /* ───────── colocar ───────── */
  const cross = (a, b) => a.left < b.right + 6 && b.left < a.right + 6 && a.top < b.bottom + 4 && b.top < a.bottom + 4;
  /** El dibujo con todo; si no caben bien, sin lo que sobra arriba y con la nota plegada; y si ni así, en lista. */
  function place() {
    if (!el.offsetWidth) return;
    el.classList.remove('es-lista', 'es-corto', 'es-justo', 'es-minimo');
    if (fits()) return;
    if (top.length) for (const step of ['es-justo', 'es-minimo']) { el.classList.add(step); if (fits()) return; }
    el.classList.remove('es-corto', 'es-justo', 'es-minimo'); el.classList.add('es-lista');
    for (const b of list.querySelectorAll('.dbr-isla')) b.style.left = b.style.top = '';
    sky.replaceChildren(escenaEl({ w: el.offsetWidth, h: el.offsetHeight, paradas: [], ahora: 0, limpio: inside(cab).bottom, fijo: { x: -999, y: -999, s: 0.01 } }).el);
  }
  /** Dónde está algo dentro de la pantalla, aunque esta aún esté entrando (con su animación de escala). */
  function inside(node) {
    const box = el.getBoundingClientRect(), k = box.width / el.offsetWidth || 1, r = node.getBoundingClientRect();
    return { left: (r.left - box.left) / k, right: (r.right - box.left) / k, top: (r.top - box.top) / k, bottom: (r.bottom - box.top) / k };
  }
  function fits() {
    const w = el.offsetWidth, tall = el.offsetHeight, wide = w > tall * 1.15, short = tall < 700, buttons = [...list.querySelectorAll('.dbr-isla')];
    el.classList.toggle('es-corto', short && !wide && stops.length > 3);
    const roof = Math.max(inside(arriba).bottom, inside(cab).bottom), floor = inside(pie).top;
    let up = roof + 14 + (wide ? 20 : (short ? 40 : 100) * 0.62), passed = realStops(card).filter((x) => x.status === 'done').length;
    let down = tall - floor + (wide ? 64 : short ? 26 : 20), scene, rects;
    if (!wide && !short) up = Math.max(up, roof + 10 + 88 * Math.min(1.25, (tall - up - down) / (stops.length + 0.75) / 192, w / 345));     // las banderas del cofre asoman por encima de su isla
    if (!wide && stops.length < 3) up = Math.max(up, roof + w * 0.18);          // el cofre, grande, sin tapar la cabecera
    if (!wide) {                                                            // con una o dos paradas, que las islas no crezcan hasta salirse por los lados
      const spare = tall - up - down - 1.5 * w * 0.285 * (stops.length + 0.75);     // 1,5 = 192 / 128: el paso entre islas y lo que ocupa media isla con su bandera
      if (spare > 0) { up += spare * 0.45; down += spare * 0.55; }
    }
    for (let pass = 0; pass < 2; pass++) {
      scene = escenaEl({ w, h: tall, paradas: stops.map(tipoDe), ahora: at < 0 ? passed : at, abierto: card.chest === 'given' && !chestReady, yo: { avatar: me.equipped?.avatar }, sinMar: me.grade >= 5, limpio: inside(cab).bottom, arriba: up, abajo: down });
      buttons.forEach((b, i) => { const [x, y] = scene.sitios[i], s = scene.s * (i === stops.length ? 1.14 : 1); b.style.left = `${x}px`; b.style.top = `${y + 24 * s}px`; });
      // que ninguna se salga por un lado ni se meta debajo del pie
      for (const b of buttons) { const r = inside(b), dx = r.left < 6 ? 6 - r.left : r.right > w - 6 ? w - 6 - r.right : 0; if (dx) b.style.left = `${parseFloat(b.style.left) + dx}px`; }
      rects = buttons.map(inside);
      const over = Math.max(...rects.map((r) => r.bottom)) + 6 - floor;
      if (over <= 0) break;
      down += over;
    }
    sky.replaceChildren(scene.el);
    return scene.s >= MIN && !rects.some((r, i) => r.bottom > floor || r.top < roof || r.right - r.left > w - 12 || rects.some((o, j) => j > i && cross(r, o)));
  }
  const eye = new ResizeObserver(() => place());
  eye.observe(el); eye.observe(arriba); eye.observe(pie);
  ctx.onCleanup(() => eye.disconnect());
  document.fonts?.ready?.then(() => { if (el.isConnected) place(); });

  function move(ev, by) {
    const all = [...el.querySelectorAll('.dbr-isla:not([disabled])')], i = all.indexOf(document.activeElement);
    if (i < 0 && document.activeElement !== go) return false;
    ev?.preventDefault?.();
    (i < 0 ? all[at] ?? all[0] : all[(i + by + all.length) % all.length])?.focus({ preventScroll: false });
    return true;
  }
  return {
    el, place,
    keys: { Escape: () => onBack(), ArrowRight: (ev) => move(ev, 1), ArrowUp: (ev) => move(ev, 1), ArrowLeft: (ev) => move(ev, -1), ArrowDown: (ev) => move(ev, -1) },
    enter() { place(); voice.say(ctx, card.id, read()); },
  };
}
