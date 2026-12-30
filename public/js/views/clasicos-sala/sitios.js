// Clásicos · QUIÉN JUEGA Y EL CENTRO DE LA MESA: las caras de alrededor, el mazo, el montón y la chapa del color (contrato: docs/CLASICOS.md §10.4).
// Cada pieza se crea una vez y solo se toca lo que cambia.
//
//   createSeats({ onPerson, onCatch }) → { el, update(room, { order, catchable, skipped, ring }), place(L), face(asiento), bubble(asiento, texto, frase), ring(parte) }
//   createCenter({ onDraw })           → { el, orbit, update(room, { mine, glow }), place(L), push(id, op), pull(id), hold(), release(), settle(), top }
import { h, animate, reducedMotion } from '/js/core/dom.js';
import { avatarWithFrame } from '/js/art/index.js';
import { card } from '/shared/clasicos/cartas.js';
import { COLOR_ART, cartaEl, formaEl, reversoEl } from '/js/art/clasicos/cartas.js';
import { SEAT_COLORS, turnRing } from '/js/art/clasicos/mesa.js';
import { orbitMarks } from './colocar.js';
import { catchButton } from './ultima.js';
import { plural, sayCard } from './voz.js';

const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const attr = (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
const hide = (el, on) => { if (el.hidden !== on) el.hidden = on; };
/** «Descansando», «Volviendo…», o nada. */
export const awayText = (p) => (p.resting ? 'Descansando' : p.connected ? '' : 'Volviendo…');

export function createSeats({ onPerson, onCatch }) {
  const el = h('ol.cme__sitios', { aria: { label: 'Quién juega' } }), seats = new Map(), ring = turnRing(), tag = h('small.cme__toca', 'Le toca');     // el aro y la etiqueta son uno solo: van con el turno
  let order = [], L = null, look = '';
  function make(p) {
    const count = h('span'), name = h('b', p.name), backs = h('span.cme__atras', { aria: { hidden: 'true' } }), plate = h('span.cme__placa', { aria: { hidden: 'true' } }, name, h('span.cme__n', h('i'), count)), hold = h('span.cme__cara', avatarWithFrame(p.avatar, null, { size: null }));
    const button = h('button.cme__quien', { type: 'button', dataset: { person: p.id }, 'on:click': () => onPerson(p.id) }, backs, hold, plate);
    const last = h('span.cme__grito', { aria: { hidden: 'true' }, hidden: true }, '¡Última!'), skip = h('span.cme__salto', { aria: { hidden: 'true' }, hidden: true }, 'Pierde turno'), away = h('small.cme__fuera', { aria: { hidden: 'true' }, hidden: true });
    const li = h('li.cme__sitio', { style: { '--pc': SEAT_COLORS[p.seat] } }, button, last, skip, away);
    return { li, button, hold, plate, count, backs, last, skip, away, catch: null, n: 0, at: '' };
  }
  return {
    el,
    update(room, { order: next, catchable = [], skipped = new Set(), turn = null }) {
      const key = next.map((s) => { const p = room.people.find((x) => x.seat === s); return `${s}:${p.name}:${p.avatar}:${p.back}`; }).join('|');
      if (key !== look) {
        look = key; order = next;
        for (const [s, x] of seats) { x.li.remove(); seats.delete(s); }
        for (const s of order) { const x = make(room.people.find((p) => p.seat === s)); seats.set(s, x); el.append(x.li); }
      }
      el.classList.toggle('has-turn', turn !== null);             // los demás, más apagados
      for (const s of order) {
        const x = seats.get(s), p = room.people.find((q) => q.seat === s), n = room.state.counts[s], away = awayText(p), last = room.state.called[s] && n === 1 && room.state.phase !== 'end';
        text(x.count, String(n));
        x.li.classList.toggle('is-turn', turn === s); x.li.classList.toggle('is-out', Boolean(away)); x.li.classList.toggle('is-skipped', skipped.has(s));
        if (turn === s) { if (ring.el.parentNode !== x.hold) { x.hold.append(ring.el); x.plate.prepend(tag); } }
        else if (ring.el.parentNode === x.hold) { ring.el.remove(); tag.remove(); }
        hide(x.last, !last); hide(x.skip, !skipped.has(s)); hide(x.away, !away || skipped.has(s)); text(x.away, away);
        const wanted = Math.min(7, L?.small ? 0 : n);
        if (wanted !== x.n) { x.n = wanted; x.backs.replaceChildren(...Array.from({ length: wanted }, (_, i) => h('i', { style: { transform: `rotate(${(i - (wanted - 1) / 2) * 9}deg)` } }, reversoEl(p.back)))); }
        const w = catchable.find((c) => c.seat === s);
        if (w && !x.catch) { x.catch = catchButton(p.name, () => onCatch(s)); x.li.append(x.catch); } else if (!w && x.catch) { x.catch.remove(); x.catch = null; }
        attr(x.button, 'aria-label', [p.name, plural(n), turn === s ? 'le toca' : '', last ? 'ha dicho ¡Última!' : '', away ? away.toLowerCase().replace('…', '') : ''].filter(Boolean).join(', '));
      }
    },
    place(layout) {
      const small = L?.small; L = layout;
      order.forEach((s, i) => {
        const x = seats.get(s), p = L.seats[i], { line, lift, drop, reach, room } = p.turn, at = `${p.x},${p.y},${p.side},${line},${lift},${drop},${reach},${room}`;
        if (at === x.at) return;
        x.at = at; x.li.dataset.side = p.side; x.li.classList.toggle('is-line', line);
        x.li.style.left = `${p.x}px`; x.li.style.top = `${p.y}px`; x.li.style.setProperty('--z', p.side === 'right' ? order.length - i : 0);      // a la derecha, los de arriba delante: las cartas de uno no tapan el nombre de otro
        for (const [k, v] of Object.entries({ lift, drop, reach, room })) x.li.style.setProperty(`--${k}`, `${v}px`);
      });
      return small !== L.small;                             // hay que volver a pintar los dorsos de detrás
    },
    /** El centro de la cara, para lo que vuela desde ella o hacia ella. */
    face(s) { const p = L.seats[order.indexOf(s)]; return p ? { x: p.x, y: p.y - L.av * 0.275, w: L.av * 0.62, r: 0 } : null; },
    ring: (part) => ring.set(part),
    bubble(s, node) { const x = seats.get(s); if (!x) return false; x.li.querySelector('.cme__gesto')?.remove(); x.li.append(node); return true; },
    has: (s) => seats.has(s),
  };
}

const TURNS = [-2, 6, -8, 4, -5];
export function createCenter({ onDraw }) {
  const label = h('b.cme__robar', { aria: { hidden: 'true' } }, 'Robar'), stack = [h('span'), h('span'), h('span')];
  const deck = h('button.cme__mazo', { type: 'button', dataset: { act: 'robar' }, aria: { keyshortcuts: 'R' }, 'on:click': onDraw }, stack, label);
  const pile = h('div.cme__pila', { role: 'img' }), shape = h('span.cme__forma'), name = h('b'), chip = h('div.cme__color', { aria: { hidden: 'true' } }, shape, name);
  const el = h('div.cme__centro', deck, h('div.cme__der', pile, chip));
  const marks = h('div.cme__flechas'), orbit = h('div.cme__orbita', { aria: { hidden: 'true' } }, h('div.cme__giro', h('i')), marks);
  const cards = [];                                           // las de arriba del montón: { id, op, el }
  let turns = 0, back = null, color, size = '';
  const face = (id, op) => { const c = card(id); return cartaEl({ color: c.color, sign: c.sign, op }, { title: false }); };
  const api = {
    el, orbit, deck,
    get top() { return cards.at(-1)?.id ?? null; },
    /** Una carta encima. Se queda como mucho con las tres últimas. */
    push(id, op = null) {
      const node = h('span', { style: { transform: `rotate(${TURNS[turns++ % TURNS.length]}deg)` } }, face(id, op));
      cards.push({ id, op: op?.text ?? null, el: node }); pile.append(node);
      while (cards.length > 3) cards.shift().el.remove();
    },
    /** La de arriba no vale: se quita. */
    pull(id) { if (cards.at(-1)?.id === id) cards.pop().el.remove(); },
    hold() { cards.at(-1)?.el.classList.add('is-away'); },
    release() { for (const c of cards) c.el.classList.remove('is-away'); },
    /** Se posa: un rebote pequeño. */
    settle() { const top = cards.at(-1)?.el; if (top && !reducedMotion()) { const r = top.style.transform; animate(top, [{ transform: `${r} scale(1.1)` }, { transform: `${r} scale(.97)`, offset: 0.55 }, { transform: r }], { duration: 240, easing: 'out', fill: 'none' }); } },
    update(room, { mine = false, glow = false, back: deckBack = 'galaxia', keepTop = false }) {
      const s = room.state, op = s.ask?.text && s.ask.card === s.top && s.ask.seat === room.you.seat ? { text: s.ask.text, mark: s.ask.mark } : null;
      if (!keepTop) {
        const top = cards.at(-1);
        if (top?.id !== s.top) api.push(s.top, op);
        else if (top.op !== (op?.text ?? null)) { top.op = op?.text ?? null; top.el.replaceChildren(face(s.top, op)); }
        attr(pile, 'aria-label', `En la mesa: ${sayCard(s.top)}${s.color && s.color !== card(s.top).color ? `, color ${COLOR_ART[s.color].name.toLowerCase()}` : ''}`);
      }
      if (back !== deckBack) { back = deckBack; for (const x of stack) x.replaceChildren(reversoEl(back)); }
      stack[0].hidden = s.deck < 3; stack[1].hidden = s.deck < 2; stack[2].hidden = s.deck < 1;
      if (color !== s.color) { color = s.color; chip.hidden = !color; if (color) { shape.replaceChildren(formaEl(color, { fill: 'currentColor' })); name.textContent = COLOR_ART[color].name; } }
      text(label, s.debt ? (mine ? `Robar ${s.debt.n}` : `Van ${s.debt.n}`) : 'Robar');
      deck.classList.toggle('is-glow', glow); attr(deck, 'aria-disabled', String(!mine));
      attr(deck, 'aria-label', `${s.debt && mine ? `Robar ${plural(s.debt.n)}` : 'Robar una carta'}. Quedan ${s.deck}`);
    },
    place(L) {
      const key = `${L.rx},${L.ry}`; if (key === size) return; size = key;
      marks.replaceChildren(...orbitMarks(L).map((m, i) => h('span', { style: { transform: `translate(${m.x}px,${m.y}px) rotate(${m.r}deg)`, '--i': i } }, h('i'))));
    },
  };
  return api;
}
