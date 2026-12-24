// TriviGalaxia · «El Gran Viaje» · LOS OBJETOS EN PANTALLA (docs/TABLERO-ONLINE.md §8.4). Encargo D. Los usan la tarjeta de turno
// (viaje-sala/turno.js, encargo C) y el marco de los minijuegos. Las cuentas son de shared/tablero/mecanicas.js: aquí no se decide nada.
//
//   ItemButton(o) → { el, update({ item, phase, roll, numbers, used }), close(), destroy() }
//        el botón del objeto guardado y, al tocarlo, elegir número. Vale en `turno` (dados, carta) y en `destino` (empujon)
//        o.reach(n) → [{ id, path, name, emblem }]   a dónde lleva ese número (lo calcula la tarjeta de turno con reachable())
//        o.onPreview(n|null)                         enseñarlo en el tablero sin gastar nada
//        o.onUse({ id, n? })                         confirmar → br.act('item', …). `n` no va en 'dados'
//   TwoDice({ numbers, reach, onPreview, onPick(n) }) → { el, destroy() }       fase `numero`: los dos dados y cuál te quedas
//   itemShot({ item, phase, roll, reach, goals, exact }) → { id, n?, text }|null  el truco que ahora mismo salva la tirada: «¡Con Empujón llegas justo a Cronos!»
//        goals: nombres de lo que ya está a tiro (para «Dos dados») · exact: hay que clavar el número (no, en la partida rápida)
//   ItemPick({ cards, have, onPick(id) }) → { el, taken(id), destroy() }        con cuál te quedas (fase `mini-objeto`)
//   itemUsed(host, { id, player, me, ms }) → Promise                            el suceso `objeto`: quién lo usa y qué hace, por encima de todo
// Los estilos se piden solos. Teclado: 1-6 elige, Intro confirma, Escape cierra.
import { h, animate, reducedMotion, useCss, wait, fx } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { Button } from '/js/ui/button.js';
import { listenKeys } from '/js/ui/trivia.js';
import { itemEl, dieFaceEl } from '/js/art/viaje/objetos.js';
import { avatarUse } from '/js/art/tablero/piezas.js';
import { ITEMS, itemNumbers } from '/shared/tablero/mecanicas.js';

const css = () => useCss('/css/views/viaje-minis.css');
const WHEN = { dados: 'turno', carta: 'turno', empujon: 'destino' };
const WAITS = { dados: 'Se usa antes de tirar', carta: 'Se usa antes de tirar', empujon: 'Se usa después de tirar' };
const spots = (reach, n) => (reach?.(n) ?? []).filter(Boolean);
/** «Cronos», «Cronos o Fauna», «Cronos, Fauna y 2 más»: lo mejor va primero, que es lo que se lee. */
function whereTo(list) {
  const names = [...new Set([...list].sort((a, b) => Number(!!b.emblem) - Number(!!a.emblem)).map((x) => x.name).filter(Boolean))];
  return names.length < 3 ? names.join(' o ') : `${names[0]}, ${names[1]} y ${names.length - 2} más`;
}

/** Un número para elegir: la cara del dado, a dónde lleva y, si allí hay un emblema que falta, su estrella. */
function NumberCard({ n, reach, sign = null, onTap, onLook }) {
  const list = spots(reach, n), star = list.some((x) => x.emblem), where = whereTo(list);
  return h('button', { type: 'button', class: ['vo-num', star ? 'is-star' : null], dataset: { n: String(n) }, aria: { label: `El ${n}${where ? `: ${where}` : ''}${star ? '. Hay un emblema que te falta' : ''}`, pressed: 'false' },
    'on:click': () => onTap(n), 'on:pointerenter': (e) => { if (e.pointerType === 'mouse') onLook?.(n); }, 'on:focus': () => onLook?.(n) },
  sign ? h('span.vo-num__sign', sign) : null, dieFaceEl(n, { gold: star }), h('span.vo-num__to', where || 'Adelante'), star ? h('span.vo-num__star', { aria: { hidden: 'true' } }, glyph('star')) : null);
}

export function ItemButton(o) {
  css();
  const pic = h('span.vo-btn__pic', { aria: { hidden: 'true' } }), name = h('b'), note = h('small');
  const btn = h('button.vo-btn', { type: 'button', 'on:click': tap }, pic, h('span.vo-btn__txt', name, note));
  const el = h('div.vo', btn);
  let s = {}, box = null, chosen = null, sent = false;
  el.hidden = true;

  const usable = () => !!s.item && !s.used && !sent && s.phase === WHEN[s.item] && (s.item !== 'empujon' || (s.numbers ?? itemNumbers('empujon', s.roll)).length > 0);
  function tap() {
    if (!usable()) { fx.wiggle(btn); return; }
    if (s.item === 'dados') { sfx.play('powerup'); return use({ id: 'dados' }); }
    if (box) close(); else open();
  }
  async function use(what) {
    sent = true; paint(); close(false);
    try { await o.onUse?.(what); } catch { /* lo cuenta quien lo manda */ } finally { sent = false; paint(); }
  }
  function choose(n) {
    if (!box) return;
    chosen = n; sfx.play('select', { index: n });
    for (const c of box.querySelectorAll('.vo-num')) { const on = c.dataset.n === String(n); c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); }
    const go = box.querySelector('.vo-pop__go'); go.disabled = false; go.querySelector('.vo-pop__n').textContent = `¡Usar el ${n}!`;
    o.onPreview?.(n);
  }
  function open() {
    const nums = s.numbers ?? itemNumbers(s.item, s.roll), push = s.item === 'empujon';
    const cards = nums.map((n) => NumberCard({ n, reach: o.reach, sign: push ? (n > s.roll ? `${s.roll} + 1` : `${s.roll} − 1`) : null, onTap: choose }));
    const go = Button({ label: h('span.vo-pop__n', 'Elige un número'), variant: 'success', class: 'vo-pop__go', disabled: true, onClick: () => { if (chosen) { sfx.play('powerup'); use({ id: s.item, n: chosen }); } } });
    box = h('div', { class: ['vo-pop', `vo-pop--${cards.length}`], role: 'group', aria: { label: ITEMS[s.item].name } },
      h('div.vo-pop__top', h('p', push ? '¿Un paso más o uno menos?' : '¿Qué número quieres?'), h('button.vo-pop__x', { type: 'button', title: 'Cerrar', aria: { label: 'Cerrar sin gastarlo' }, 'on:click': () => close() }, glyph('close'))),
      h('div.vo-pop__nums', cards), go);
    el.append(box); btn.setAttribute('aria-expanded', 'true'); sfx.play('pop');
    animate(box, [{ opacity: 0, transform: 'translateY(14px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'spring', fill: 'backwards' });
    cards.forEach((c, i) => animate(c, [{ opacity: 0, transform: 'translateY(-26px) rotate(-14deg)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 60 + i * 45, easing: 'spring', fill: 'backwards' }));
    listenKeys(box, (key) => {
      if (key === 'Escape') { close(); return true; }
      if (key === 'Enter' && chosen && !document.activeElement?.matches?.('button')) { go.click(); return true; }
      if (/^[1-6]$/.test(key) && nums.includes(Number(key))) { choose(Number(key)); return true; }
      return false;
    });
    (cards.find((c) => c.classList.contains('is-star')) ?? cards[0])?.focus({ preventScroll: true });
  }
  function close(back = true) {
    if (!box) return;
    box.remove(); box = null; chosen = null;
    btn.setAttribute('aria-expanded', 'false'); o.onPreview?.(null);
    if (back && el.isConnected) btn.focus({ preventScroll: true });
  }
  function paint() {
    const it = ITEMS[s.item], on = usable();
    el.hidden = !it; if (!it) return;
    if (pic.dataset.id !== it.id) { pic.dataset.id = it.id; pic.replaceChildren(itemEl(it.id, { title: null })); name.textContent = it.name; }
    btn.classList.toggle('is-ready', on); btn.setAttribute('aria-disabled', String(!on));
    if (it.id === 'dados') btn.removeAttribute('aria-expanded'); else if (!btn.hasAttribute('aria-expanded')) btn.setAttribute('aria-expanded', 'false');
    note.textContent = s.used ? 'Uno por turno' : on ? it.text : s.phase === WHEN[it.id] ? 'Aquí no cambia nada' : WAITS[it.id];
  }
  return {
    el, close,
    update(next) { const was = `${s.item}/${s.phase}/${s.roll}/${s.used}`; s = { ...s, ...next }; if (was !== `${s.item}/${s.phase}/${s.roll}/${s.used}`) close(false); paint(); },
    destroy() { close(false); el.remove(); },
  };
}

export function TwoDice({ numbers, reach, onPreview, onPick }) {
  css();
  let done = false;
  const pick = (n) => {
    if (done) return; done = true; sfx.play('powerup');
    for (const c of el.querySelectorAll('.vo-num')) { c.classList.toggle('is-on', c.dataset.n === String(n)); c.classList.toggle('is-out', c.dataset.n !== String(n)); c.disabled = true; }
    onPreview?.(null);
    Promise.resolve(onPick?.(n)).catch(() => { done = false; for (const c of el.querySelectorAll('.vo-num')) { c.disabled = false; c.classList.remove('is-out', 'is-on'); } });
  };
  const cards = [...new Set(numbers)].map((n) => NumberCard({ n, reach, onTap: pick, onLook: (x) => { if (!done) onPreview?.(x); } }));
  const el = h('div.vo-two', { role: 'group', aria: { label: 'Dos dados' } }, h('p.vo-two__q', '¿Con cuál te quedas?'), h('div.vo-two__row', cards));
  cards.forEach((c, i) => animate(c, [{ opacity: 0, transform: `translate(${i ? 40 : -40}px, -60px) rotate(${i ? 160 : -160}deg)` }, { opacity: 1, transform: 'translateY(0) rotate(0) scale(1.08, .9)', offset: 0.72 }, { opacity: 1, transform: 'none' }], { duration: 620, delay: i * 90, easing: 'out', fill: 'backwards' }));
  listenKeys(el, (key) => { const n = Number(key); if (!numbers.includes(n)) return false; pick(n); return true; });
  return { el, destroy() { if (!done) onPreview?.(null); el.remove(); } };
}

export function itemShot({ item, phase, roll, reach, goals = [], exact = true }) {
  if (!item || phase !== WHEN[item]) return null;
  if (item === 'dados') return goals.length ? { id: item, text: '¡Dos dados: dos oportunidades de clavarlo!' } : null;
  if (item === 'empujon' && spots(reach, roll).some((x) => x.emblem)) return null;      // ya llega sin gastarlo
  for (const n of itemNumbers(item, roll)) { const spot = spots(reach, n).find((x) => x.emblem); if (spot) return { id: item, n, text: `¡Con ${ITEMS[item].name} llegas ${exact ? 'justo ' : ''}a ${spot.name}!` }; }
  return null;
}

export function ItemPick({ cards, have = null, onPick }) {
  css();
  let gone = null;
  const list = cards.map((id, i) => h('button', { type: 'button', class: ['vo-card', `vo-card--${id}`, id === have ? 'is-mine' : null], dataset: { id }, 'on:click': () => pick(id) },
    h('span.vo-card__art', { aria: { hidden: 'true' } }, itemEl(id, { title: null })), h('b.vo-card__name', ITEMS[id].name), h('span.vo-card__text', ITEMS[id].text),
    id === have ? h('span.vo-card__tag', 'Ya es tuyo') : null, cards.length > 1 ? h('kbd.kbd.kbd--auto.vo-card__key', { aria: { hidden: 'true' } }, String(i + 1)) : null));
  const el = h('div', { class: ['vo-cards', `vo-cards--${cards.length}`], role: 'group', aria: { label: 'Objetos' } }, list);
  const show = (id) => { gone = id; for (const c of list) { const on = c.dataset.id === id; c.classList.toggle('is-on', on); c.classList.toggle('is-out', !on); c.disabled = true; } };
  function pick(id) {
    if (gone || cards.length < 2) { if (cards.length === 1) api.taken(id); return; }
    show(id); sfx.play('buy'); fx.bump(list.find((c) => c.dataset.id === id));
    onPick?.(id);
  }
  list.forEach((c, i) => animate(c, [{ opacity: 0, transform: `translateY(60px) rotate(${(i - (list.length - 1) / 2) * 10}deg) scale(.7)` }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120 + i * 110, easing: 'spring', fill: 'backwards' }));
  listenKeys(el, (key) => { const id = cards[Number(key) - 1]; if (!id || gone) return false; pick(id); return true; });
  const api = {
    el,
    taken(id, { quiet = false } = {}) { if (gone === id && !quiet) return; const first = !gone; show(id); if (first && !quiet) { sfx.play('buy'); fx.bump(list.find((c) => c.dataset.id === id)); } },
    /** No ha llegado: se puede volver a elegir. */
    untake() { gone = null; for (const c of list) { c.classList.remove('is-on', 'is-out'); c.disabled = false; } },
    destroy() { el.remove(); },
  };
  return api;
}

/** Lo que se ve cuando alguien gasta su objeto: sale en grande, hace su gracia y se va. `player`: { name, avatar }. */
export async function itemUsed(host, { id, player, me = false, ms = 1000 }) {
  if (!ITEMS[id]) return;
  await css();
  const art = itemEl(id, { title: null }), name = String(player?.name ?? '').trim();
  const over = h('div', { class: ['vo-used', `vo-used--${id}`], role: 'status' }, h('div.vo-used__card', h('span.vo-used__art', { aria: { hidden: 'true' } }, art), h('p', player?.avatar ? avatarUse(player.avatar) : null, h('span', me ? '¡' : `${name}: ¡`, ITEMS[id].name, '!'))));
  host.append(over); sfx.play('powerup');
  over.style.setProperty('--ms', `${Math.max(400, ms)}ms`);
  requestAnimationFrame(() => over.classList.add('is-go'));
  if (!reducedMotion()) animate(over.firstChild, [{ opacity: 0, transform: 'scale(.4) rotate(-8deg)' }, { opacity: 1, transform: 'scale(1.06) rotate(1deg)', offset: 0.22 }, { opacity: 1, transform: 'none', offset: 0.34 }, { opacity: 1, transform: 'none', offset: 0.84 }, { opacity: 0, transform: 'translateY(-30px) scale(.9)' }], { duration: ms, easing: 'linear' });
  await wait(ms); over.remove();
}
