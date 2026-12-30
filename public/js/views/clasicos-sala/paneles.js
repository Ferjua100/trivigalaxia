// Clásicos · LO QUE SALE ENCIMA DE LA MESA (contrato: docs/CLASICOS.md §10.4 y §12). Un panel cada vez, con el foco dentro y vuelta a la mano al cerrarse.
//
//   createPanels(capa, { back }) → { set(clave, hacer), key, tick(ahora), clear() }     `clave`: mientras no cambie, el panel no se toca. back(): devuelve el foco
//     hacer() → { el, focus?, cancel?, open?, tick?(ahora), destroy? }     cancel: se puede cerrar con Esc o tocando fuera · open: deja tocar la mesa de alrededor
//   timeBar({ endsAt, ms, seconds }, ahora) → { el, tick(ahora), destroy() }         la barra que se gasta (`endsAt` y `ahora`, hora del servidor)
//   colorPanel · doubtPanel · goodPanel · failPanel · swapPanel · catchPanel · alonePanel · restPanel · roundPanel · gesturePanel · mutePanel     cada uno devuelve su nodo
import { h, focusables, reducedMotion } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';
import { Button, iconNode } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { avatarWithFrame, createGuide, icon } from '/js/art/index.js';
import { COLORS, COLOR_NAMES, card } from '/shared/clasicos/cartas.js';
import { CALM_EMOTES } from '/shared/clasicos/online.js';
import { EMOTES, QUICK_PHRASES } from '/shared/constants.js';
import { COLOR_ART, cartaEl, formaEl, reversoEl } from '/js/art/clasicos/cartas.js';
import { SEAT_COLORS } from '/js/art/clasicos/mesa.js';
import { join, plural, sayOp, whole, opCls } from './voz.js';

export function createPanels(layer, { back = () => {} } = {}) {
  let key = null, now = null;
  const close = () => { now?.destroy?.(); now?.el.remove(); now = null; };
  // el tabulador da vueltas dentro del panel
  layer.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !now) return;
    const list = focusables(now.el), first = list[0], last = list.at(-1);
    if (!list.length) return e.preventDefault();
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  layer.addEventListener('click', (e) => { if (e.target === layer) now?.cancel?.(); });
  const off = keys.bind({ Escape: () => { if (!now?.cancel) return false; now.cancel(); } }, { base: true });
  return {
    get key() { return key; },
    get open() { return now !== null; },
    set(next, make) {
      if (next === key) return;
      const had = now !== null, inside = layer.contains(document.activeElement);
      close(); key = next;
      layer.hidden = !next; layer.classList.remove('is-open');
      if (!next) { if (had && (inside || document.activeElement === document.body)) back(); return; }
      now = make();
      layer.classList.toggle('is-open', Boolean(now.open)); layer.dataset.kind = next.split(':')[0];
      layer.replaceChildren(now.el);
      if (!reducedMotion()) now.el.classList.add('is-in');
      if (!anyModalOpen()) { const to = now.focus ?? focusables(now.el)[0]; to?.focus({ preventScroll: true }); }
    },
    tick(at) { now?.tick?.(at); },
    update(room) { now?.update?.(room); },
    clear() { close(); key = null; layer.hidden = true; off(); },
  };
}

export function timeBar({ endsAt, ms, seconds = true }, at) {
  const fill = h('i'), count = seconds ? h('b', { aria: { hidden: 'true' } }) : null, el = h('span.cme-tiempo', { role: 'presentation' }, h('span', fill), count), left = Math.max(0, endsAt - at);
  let anim = null, shown = null;
  if (reducedMotion()) fill.style.transform = `scaleX(${Math.min(1, left / ms)})`;
  else if (left > 0) anim = fill.animate([{ transform: `scaleX(${Math.min(1, left / ms)})` }, { transform: 'scaleX(0)' }], { delay: Math.max(0, left - ms), duration: Math.min(left, ms), fill: 'both' });      // el tiempo empieza detrás de lo que se mueve
  else fill.style.transform = 'scaleX(0)';
  const tick = (now) => {
    const rest = Math.max(0, endsAt - now), s = Math.min(Math.ceil(rest / 1000), Math.ceil(ms / 1000));
    if (s === shown) return;
    shown = s; if (count) count.textContent = String(s);
    if (!anim) fill.style.transform = `scaleX(${Math.min(1, rest / ms)})`;
  };
  tick(at);
  return { el, tick, destroy() { anim?.cancel(); } };
}

const face = (p, extra = '') => h('span', { class: ['cmp-cara', extra], style: { '--pc': SEAT_COLORS[p?.seat ?? 0] } }, avatarWithFrame(p?.avatar ?? 'lumi', null, { size: null }));
const panel = (cls, label, ...kids) => h('div', { class: ['cmp', cls], role: 'dialog', aria: { label } }, kids);
const drawing = (sign, w) => { const c = card(sign); return h('span', { class: w }, cartaEl(c, { title: false })); };
const chip = (color) => h('i', { class: ['cme-chapa', `is-${color}`] }, formaEl(color), COLOR_NAMES[color]);

/* ───────── elegir ───────── */
/** `warn`: echar ahora un +4 sería un farol; se dice solo a quien lo va a echar, con el color que lo delata. */
export function colorPanel({ hand, best, warn = null, onPick }) {
  const count = (c) => hand.filter((id) => card(id).color === c).length;
  const button = (c) => { const n = count(c); return h('button', { type: 'button', class: ['cmp-color__b', `is-${c}`, { 'is-best': c === best }], dataset: { color: c }, 'on:click': () => onPick(c) }, h('span', formaEl(c, { fill: 'currentColor' })), h('b', COLOR_ART[c].name), h('small', n ? `Tienes ${n}` : 'No tienes')); };
  const buttons = COLORS.map(button);
  const el = panel('cmp-color', '¿Qué color pones?', h('h2', '¿Qué color pones?'), warn ? h('p.cmp-color__ojo', h('span', formaEl(warn, { fill: 'currentColor' })), `Tienes ${COLOR_NAMES[warn]}: si no se lo cree, robas tú 4`) : null, h('div.cmp-color__cuatro', buttons));
  return { el, focus: buttons[COLORS.indexOf(best)] ?? buttons[0] };
}
/** Con el 7 de casa: con quién cambio mis cartas. */
export function swapPanel({ people, counts, onPick }) {
  return panel('cmp-gente', '¿Con quién cambias tus cartas?', h('h2', '¿Con quién cambias tus cartas?'), h('div.cmp-gente__lista', people.map((p) => h('button.cmp-gente__b', { type: 'button', dataset: { seat: p.seat }, 'on:click': () => onPick(p.seat) }, face(p), h('b', p.name), h('small', plural(counts[p.seat]))))));
}
/** La tecla P con varias personas a la vez. */
export function catchPanel({ people, onPick }) {
  return panel('cmp-gente', '¿A quién pillas?', h('h2', '¿A quién pillas?'), h('div.cmp-gente__lista', people.map((p) => h('button.cmp-gente__b', { type: 'button', dataset: { seat: p.seat }, 'on:click': () => onPick(p.seat) }, face(p), h('b', p.name), h('small', 'Le queda una')))));
}

/* ───────── ¿te crees el +4? ───────── */
export function doubtPanel({ by, me, color, bar, onAccept, onDoubt }) {
  const goes = (n, who) => h('span.cmp-duda__van', h('b', String(n)), h('span.cmp-duda__mazo', reversoEl(), reversoEl()), iconNode('flecha-derecha'), face(who));
  const button = (cls, art, title, text, onClick) => h('button', { type: 'button', class: ['cmp-duda__b', cls], dataset: { act: cls.slice(3) }, 'on:click': onClick }, h('span.cmp-duda__dibujo', { aria: { hidden: 'true' } }, art), h('b', title), h('small', text));
  const yes = button('is-si', goes(4, me), 'Me lo creo', 'Robas 4 y pierdes el turno', onAccept);
  const no = button('is-no', [h('span.cmp-duda__lupa', iconNode('buscar')), h('span.cmp-duda__o', goes(4, by), goes(6, me))], '¡No me lo creo!', `Si tenía, roba 4 ${by.name}. Si no, robas 6`, onDoubt);
  const el = panel('cmp-duda', `¿Te crees el +4 de ${by.name}?`, drawing('w+4.1', 'cmp-duda__carta'), h('h2', `¿Te crees el +4 de ${by.name}?`), h('p', 'Solo vale si no tenía ninguna carta de color ', chip(color), '.'), bar.el, h('div.cmp-duda__dos', yes, no));
  return { el, focus: yes };
}

/* ───────── calcular: bien y mal (el teclado, en ./teclado.js) ───────── */
export const lastRow = (button, text = 'Te queda una: ¡dilo!') => h('div.cmp-calc__ultima', h('span', text), button);
export const goodPanel = ({ text, result, last = null }) => h('div', { class: ['cmp-calc', 'is-good'], role: 'dialog', aria: { label: `¡Bien! ${sayOp(text)} son ${result}` } }, h('p.cmp-calc__casi', '¡Bien!'), h('p', { class: opCls(text) }, `${text} =`, h('b.cmp-calc__buena', String(result))), last);
/** `drawn`: cuántas se roban · `again`: era la última carta y aún se puede. */
export function failPanel({ cardId, text, mark, result, value, trick, drawn, again, back, onClose }) {
  const c = card(cardId), go = Button({ label: 'Seguir', size: 'lg', block: true, onClick: onClose, attrs: { 'data-act': 'seguir' } });
  const pay = drawn ? h('p.cmp-calc__pago', h('span.cmp-calc__dos', { aria: { hidden: 'true' } }, reversoEl(back), reversoEl(back)), h('span', h('b', again ? `Robas ${drawn} y sigues: aún puedes` : `Robas ${plural(drawn)}`), again ? null : h('small', 'La que has echado se queda en la mesa.'))) : null;
  const el = h('div', { class: ['cmp-calc', 'is-fail', 'has-card'], role: 'dialog', aria: { label: `${value === null ? 'Se ha acabado el tiempo. ' : ''}Era ${result}` } },
    h('span.cmp-calc__carta', cartaEl({ color: c.color, sign: c.sign, op: { text, mark } }, { title: false })),
    h('div.cmp-calc__cuenta', h('p.cmp-calc__casi', value === null ? 'Se ha acabado el tiempo' : '¡Casi!'), h('p', { class: opCls(text) }, h('span', { aria: { label: `${sayOp(text)} son` } }, `${text} =`), h('b.cmp-calc__buena', String(result))), value === null ? null : h('p.cmp-calc__tuya', 'Has puesto ', h('b', String(value)))),
    h('p.cmp-calc__truco', icon('cerebro', { size: null }), h('span', h('b', 'Un truco: '), whole(trick))), pay, go);
  return { el, focus: go };
}

/* ───────── la mesa parada ───────── */
export function alonePanel({ people, onWait, onEnd }) {
  const names = join(people.map((p) => p.name)), many = people.length > 1, title = many ? `${names} no están. ¿Les esperas?` : `${names} no está. ¿Le esperas?`;
  const wait = Button({ label: 'Esperar un poco más', size: 'lg', block: true, onClick: onWait, attrs: { 'data-act': 'esperar' } });
  return { el: panel('cmp-solos', title, h('span.cmp-solos__caras', people.slice(0, 3).map((p) => face(p))), h('h2', title), h('p', 'La mesa está en pausa. No se pierde nada.'), h('div.cmp-solos__b', wait, Button({ label: 'Terminar aquí', size: 'lg', variant: 'secondary', block: true, onClick: onEnd, attrs: { 'data-act': 'terminar' } }))), focus: wait };
}
export function restPanel({ guide, onBack }) {
  const g = createGuide({ guide, size: '100%', mood: 'sleep', title: null });
  const el = h('button.cmp-descanso', { type: 'button', dataset: { act: 'volver' }, 'on:click': onBack }, h('span.cmp-descanso__caja', h('span.cmp-descanso__guia', { aria: { hidden: 'true' } }, g.el), h('b', 'Descansando'), h('span', 'Toca para volver a jugar')));
  return { el, focus: el, destroy: () => g.destroy() };
}
/** Entre rondas: quién ha ganado esta, cómo va la partida y cuánto falta. */
export function roundPanel({ room, bar }) {
  const { round, counts, gone } = room.state, seat = room.you.seat, won = round.winners ?? [], names = won.map((s) => room.people.find((p) => p.seat === s)?.name).filter(Boolean);
  const title = won.length === 1 && won[0] === seat ? '¡La ronda es tuya!' : won.includes(seat) ? `La ronda es de ${join(['ti', ...names.filter((_, i) => won[i] !== seat)])}` : `${names.length > 1 ? 'Han ganado' : 'Ha ganado'} ${join(names)}`;
  const people = room.people.filter((p) => p.seat !== null && !gone[p.seat]).sort((a, b) => round.scores[b.seat] - round.scores[a.seat] || a.seat - b.seat);
  const el = panel('cmp-ronda', title, h('small.cmp-ronda__n', round.of ? `Ronda ${round.n} de ${round.of}` : `Ronda ${round.n}`), h('h2', title),
    h('ul.cmp-ronda__lista', people.map((p) => h('li', { class: { 'is-won': won.includes(p.seat), 'is-me': p.seat === seat } }, face(p), h('b', p.name), h('small', won.includes(p.seat) ? icon('corona', { size: null, title: 'Ha ganado la ronda' }) : `${plural(counts[p.seat])}`), h('span', `${round.scores[p.seat]} puntos`)))),
    h('p.cmp-ronda__pie', 'Repartimos en un momento'), bar.el);
  el.tabIndex = -1;
  return { el, focus: el };
}

/* ───────── gestos ───────── */
/** `calm`: mientras alguien calcula y un ratito después de un fallo, solo ánimos (lo aplica el servidor). */
export function gesturePanel({ onSend }) {
  const emojis = EMOTES.map((e) => h('button.cmp-gestos__e', { type: 'button', dataset: { id: e }, 'on:click': () => onSend('emote', e) }, h('span.emoji', e))), phrases = QUICK_PHRASES.map((t) => h('button.cmp-gestos__f', { type: 'button', dataset: { id: t }, 'on:click': () => onSend('phrase', t) }, t));
  const note = h('p.cmp-gestos__calma', 'Mientras calcula, solo ánimos.'), box = h('div.cmp-gestos__frases', phrases);
  const el = panel('cmp-gestos', 'Gestos y frases', h('div.cmp-gestos__emojis', emojis), note, box);
  let was = null;
  return { el, focus: emojis[0], calm(on) { if (on === was) return; was = on; box.hidden = on; note.hidden = !on; for (const b of emojis) b.hidden = on && !CALM_EMOTES.includes(b.dataset.id); if (on && document.activeElement?.closest?.('[hidden]')) emojis[0].focus({ preventScroll: true }); } };
}
export function mutePanel({ person, muted, onMute }) {
  return panel('cmp-persona', person.name, face(person, 'is-grande'), h('h2', person.name), person.level ? h('p', `Nivel ${person.level}`) : null,
    Button({ label: muted ? `Volver a ver los gestos de ${person.name}` : `No ver los gestos de ${person.name}`, icon: muted ? 'sound' : 'mute', variant: 'secondary', block: true, onClick: onMute, attrs: { 'data-act': 'silenciar' } }));
}
