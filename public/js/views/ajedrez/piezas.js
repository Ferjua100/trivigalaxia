// Clásicos · AJEDREZ · trozos que se repiten en la mesa, el final y repasar: cada persona con lo suyo, el reloj, la lista de jugadas y los paneles de encima.
//
//   personEl({ person, color, me, onFace, onClock }) → { el, clock, turn(toca), set({ captured, lead, state }), gesture(texto, kind), destroy() }
//                                           me: soy yo, y se llama «Tú» · turn(true): le toca, con su letrero · turn(false): le toca a la otra persona · turn(null): a nadie
//   clockEl({ onClick }) → { el, set(ms | null, { on, still, chip }) }      ms null: sin reloj. El reloj enseña; no decide nada
//   clockText(ms) · clockWords(ms)          «8:47», «12,4» · «8 minutos y 47 segundos»
//   takenEl(piezas, lead)                   lo comido, junto por clases, y «+3»
//   moveList({ onPick, title }) → { el, set(hist, { at, letters }) }     las jugadas, con el dibujo y la casilla. Solo se rehace lo que cambia. `at`: la señalada (0 es la primera)
//   openPanel(host, { label, cls, onClose, guard }, (cerrar) => hijos) → { el, close() }      una ventanita con el foco dentro; Escape y tocar fuera la cierran
//   round(etiqueta, dibujo, clase, alPulsar)      el botón redondo de arriba
import { h, mount, s as S } from '/js/core/dom.js';
import { avatarWithFrame } from '/js/art/index.js';
import { piezaEl } from '/js/art/clasicos/ajedrez.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { dialogKeys } from './teclado.js';

export { SEAT_COLORS };
export const round = (label, inside, cls, onClick) => h('button.aj-b', { type: 'button', class: cls, aria: { label }, title: label, 'on:click': onClick }, inside);

/* ───── el reloj ───── */
export function clockText(ms) {
  if (ms <= 0) return '0:00';
  if (ms < 20_000) { const d = Math.ceil(ms / 100); return `${Math.floor(d / 10)},${d % 10}`; }
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
export function clockWords(ms) {
  const sec = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(sec / 60), s = sec % 60, a = m ? `${m} ${m === 1 ? 'minuto' : 'minutos'}` : '', b = s || !m ? `${s} ${s === 1 ? 'segundo' : 'segundos'}` : '';
  return [a, b].filter(Boolean).join(' y ');
}
const arena = () => S('svg', { viewBox: '0 0 24 24', class: 'aj-arena', 'aria-hidden': 'true' }, S('path', { d: 'M6 3H18M6 21H18M7.5 3V6.500Q7.500 9 12 12Q16.500 9 16.500 6.500V3M7.500 21V17.500Q7.500 15 12 12Q16.500 15 16.500 17.500V21', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), S('path', { d: 'M8.500 20.500Q9 17.500 12 16.500Q15 17.500 15.500 20.500Z', fill: 'currentColor' }));
export function clockEl({ onClick = null } = {}) {
  const text = h('b'), el = onClick ? h('button.aj-reloj', { type: 'button', aria: { label: '¿Cuánto tiempo queda?' }, title: '¿Cuánto tiempo queda?', dataset: { act: 'tiempo' }, 'on:click': onClick }, arena(), text) : h('span.aj-reloj', { aria: { hidden: 'true' } }, arena(), text);
  let was = '', state = '';
  return {
    el,
    set(ms, { on = false, chip = null } = {}) {
      const next = chip ?? (ms === null ? '' : clockText(ms)), low = ms !== null && !chip && on && ms < 60_000, key = `${on}${low}${!!chip}${next === ''}`;
      if (next !== was) { was = next; text.textContent = next; }
      if (key !== state) { state = key; el.classList.toggle('es-on', on); el.classList.toggle('es-poco', low); el.classList.toggle('es-chapa', !!chip); el.hidden = next === ''; }
    },
  };
}

/* ───── lo comido ───── */
const KINDS = ['q', 'r', 'b', 'n', 'p'];
export function takenEl(list, lead = 0) {
  const mine = [...list], groups = KINDS.map((k) => mine.filter((x) => x.toLowerCase() === k)).filter((l) => l.length), black = mine.length && mine[0] === mine[0].toLowerCase();
  return h('span.aj-comidas', { role: 'img', aria: { label: mine.length ? `Se ha comido ${mine.length}${lead > 0 ? `. Lleva ${lead} de más` : ''}` : 'Aún no ha comido ninguna' } },
    groups.map((l) => h('span', { class: [black ? 'es-b' : 'es-w', { 'es-muchas': l.length > 3 }] }, l.map((x) => piezaEl(x, { title: false })))), lead > 0 ? h('b', `+${lead}`) : null);
}

/* ───── una persona ───── */
export function personEl({ person, color, me = false, onFace = null, onClock = null }) {
  const side = color === 'w' ? 'blancas' : 'negras', called = me ? 'Tú' : person.name;
  const face = [avatarWithFrame(person.avatar, person.frame ?? null, { size: null }), h('i.aj-cara__color', { class: `es-${color}` }, piezaEl(`${color}K`, { title: false }))];
  const cara = onFace ? h('button.aj-cara', { type: 'button', aria: { label: `${person.name}, con ${side}. Sus gestos` }, dataset: { act: 'persona' }, 'on:click': onFace }, face) : h('span.aj-cara', { aria: { hidden: 'true' } }, face);
  cara.style.setProperty('--pc', SEAT_COLORS[person.seat] ?? '#fff');
  const name = h('span.aj-nombre', { class: { 'es-largo': called.length > 9 } }, h('b', called), h('small', side)), toca = h('span.aj-toca', me ? 'Te toca' : 'Le toca'), line = h('span.aj-persona__l'), clock = clockEl({ onClick: onClock });
  const el = h('div.aj-persona', { class: { 'es-yo': me }, role: 'group', aria: { label: `${called}, con ${side}` } }, cara, h('span.aj-persona__t', h('span.aj-quien', name, toca), line), clock.el);
  let taken = null, note = null, timer = 0, mine;
  return {
    el, clock,
    turn(yes) { if (yes === mine) return; mine = yes; el.classList.toggle('es-turno', yes === true); el.classList.toggle('es-espera', yes === false); },
    set({ captured = '', lead = 0, state = '' } = {}) {
      el.classList.toggle('es-fuera', !!state);
      const key = `${captured}|${lead}`;
      if (state !== note || key !== taken) { note = state; taken = key; mount(line, state ? h('small', state) : takenEl(captured, lead)); }
    },
    gesture(text, kind, ms) { el.querySelector('.aj-gesto')?.remove(); const g = h('span.aj-gesto', { class: kind === 'phrase' ? 'es-frase' : 'es-emoji', aria: { hidden: 'true' } }, text); el.append(g); clearTimeout(timer); timer = setTimeout(() => g.remove(), ms); },
    destroy() { clearTimeout(timer); },
  };
}

/* ───── las jugadas ───── */
const code = (letter) => (letter === letter.toUpperCase() ? 'w' : 'b') + letter.toUpperCase();
/** «♞ f3», «♞ ×b5», «0-0»… o, con letras, «Cf3». */
function moveKids({ move, san }, letters) {
  if (letters || move.castle) return [h('span', san)];
  const tail = san.replace(/^[RDTAC]/, '').replace('x', '×');
  return [h('i.aj-jug__p', { class: `es-${code(move.piece)[0]}` }, piezaEl(code(move.piece), { title: false })), h('span', tail)];
}
export function moveList({ onPick = null, title = 'Jugadas' } = {}) {
  const ol = h('ol.aj-lista', { tabindex: onPick ? undefined : '0', aria: { label: title } }), empty = h('p.aj-lista__vacia', 'Aquí verás las jugadas.');
  const el = h('section.aj-jugadas', { aria: { label: title } }, h('h2', { aria: { hidden: 'true' } }, title), empty, ol);
  let shown = [], letters = null, on = null, wanted = null;
  const items = [];
  function add(x, i) {
    let row = ol.children[i >> 1];
    if (!row) { row = h('li', h('i', { aria: { hidden: 'true' } }, String((i >> 1) + 1))); ol.append(row); }
    const kids = moveKids(x, letters), label = `Jugada ${(i >> 1) + 1}: ${x.words}`;
    const b = onPick ? h('button.aj-jug', { type: 'button', dataset: { i }, aria: { label }, 'on:click': () => onPick(i) }, kids) : h('span.aj-jug', { dataset: { i } }, h('span.sr-only', x.words), h('span', { aria: { hidden: 'true' }, class: 'aj-jug__d' }, kids));
    row.append(b); items.push(b);
  }
  function follow() {
    if (!wanted || !ol.isConnected) return;
    // hacia abajo, por filas enteras: con el hueco del final justo para que la de arriba no salga nunca cortada
    const row = ol.firstElementChild?.offsetHeight ?? 0, tall = ol.clientHeight;
    ol.style.paddingBottom = '';
    if (row && ol.scrollHeight > tall + 2) {
      const over = (ol.scrollHeight - tall) % row;
      if (over) ol.style.paddingBottom = `${parseFloat(getComputedStyle(ol).paddingBottom) + row - over}px`;
      ol.scrollTop = Math.max(0, Math.round((wanted.closest('li').offsetTop - (tall - row) / 2) / row)) * row;
    }
    if (ol.scrollWidth > ol.clientWidth + 2) ol.scrollLeft = wanted.closest('li').offsetLeft - ol.offsetLeft - ol.clientWidth / 2 + wanted.closest('li').offsetWidth / 2;
  }
  const watch = new ResizeObserver(follow); watch.observe(ol);
  return {
    el,
    set(hist, { at = hist.length - 1, letters: how = false } = {}) {
      let same = how === letters ? 0 : -1;
      if (same === 0) while (same < shown.length && same < hist.length && shown[same].san === hist[same].san && shown[same].color === hist[same].color) same += 1;
      if (same < shown.length) { ol.replaceChildren(); items.length = 0; shown = []; letters = how; same = 0; on = null; }
      for (let i = same; i < hist.length; i += 1) add(hist[i], i);
      shown = hist.slice(); empty.hidden = hist.length > 0; ol.hidden = !hist.length;
      const next = items[at] ?? null;
      if (next !== on) { on?.classList.remove('es-on'); on?.removeAttribute('aria-current'); on = next; on?.classList.add('es-on'); on?.setAttribute('aria-current', 'true'); wanted = on ?? items[0] ?? null; follow(); }
    },
    destroy() { watch.disconnect(); },
  };
}

/* ───── lo que sale encima ───── */
export function openPanel(host, { label, cls = '', onClose = null, guard = 0, dim = true } = {}, make) {
  const back = document.activeElement, born = performance.now(); let open = true;
  const close = (how = null) => {
    if (!open) return;
    open = false; off(); veil.remove();
    if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
    onClose?.(how);
  };
  const box = h('div.aj-panel', { class: cls, role: 'dialog', tabindex: '-1', aria: { modal: 'true', label } });
  const veil = h('div.aj-velo', { class: dim ? 'es-panel' : 'es-panel es-claro', 'on:pointerdown': (e) => { if (e.target === veil) { e.preventDefault(); close(); } } }, box);
  // un toque de más al abrirse no decide nada
  if (guard) box.addEventListener('click', (e) => { if (performance.now() - born < guard) { e.preventDefault(); e.stopPropagation(); } }, true);
  const off = dialogKeys(box, { onCancel: () => close() });
  mount(box, make(close)); host.append(veil);
  (box.querySelector('[data-autofocus]') ?? box).focus({ preventScroll: true });
  return { el: veil, close };
}
