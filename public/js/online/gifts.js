// TriviGalaxia — MONEDAS DE PREMIO: la celebración del alumno (docs/CONTROL.md §1.4). La arranca online/global.js.
//
// Los premios sin ver viven en `store.meta.notices.gifts` = [{ id, coins, reason }] (GET /api/me). El aviso `gift_new` del
// WebSocket solo sirve para volver a pedir /api/me: así el saldo ya está al día y, si se ha visto en otro dispositivo, no
// se repite. Se enseñan juntos, una sola vez, y nunca encima de otra cosa: ni de una partida, ni de los resultados, ni de
// una ventana abierta, ni de la celebración del día nuevo (`store.greeting`, views/inicio.js).

import { h, plural, useCss } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { api } from '/js/core/api.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { sfx } from '/js/audio/sfx.js';
import { particles } from '/js/fx/particles.js';
import { anyModalOpen, openModal } from '/js/ui/modal.js';
import { Button } from '/js/ui/button.js';
import { coinEl, lumiEl } from '/js/art/index.js';
import { CONTROL } from '/shared/constants.js';

const NOT_HERE = new Set(['partida', 'tutorial', 'resultados', 'sala', 'clase', 'cola', 'registro-codigo', 'adultos']);
const REASONS = new Map(CONTROL.giftReasons.map((r) => [r.id, r.label]));
const POLL_MS = 1500;
const LOOK_MS = 700;             // si algo la cierra antes (un cambio de pantalla), no cuenta como vista

const seen = new Set();          // ya enseñados en esta visita
let unsaved = [];                // vistos, pero el servidor aún no lo sabe
let stale = false;               // ha llegado un premio y falta pedir /api/me
let showing = false, timer = 0;

const pending = () => (session.authed && !session.me.isTeacher ? (store.get('meta')?.notices?.gifts ?? []).filter((g) => !seen.has(g.id)) : []);
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
const free = () => !document.hidden && !NOT_HERE.has(router.current?.name) && !store.get('greeting') && !anyModalOpen() && !document.querySelector('.rewards') && !typing();

async function pump() {
  if (showing) return;
  if (!session.authed) { stale = false; unsaved = []; }
  if (!stale && !unsaved.length && !pending().length) { clearInterval(timer); timer = 0; return; }
  timer ||= setInterval(pump, POLL_MS);
  if (unsaved.length) save();
  if (!free()) return;
  showing = true;
  try {
    if (stale) { stale = false; await session.refresh(); }
    const gifts = pending();
    if (gifts.length && free()) await celebrate(gifts);
  } finally { showing = false; }
}

async function save() {
  const ids = unsaved; unsaved = [];
  try { await api.post('/me/gifts/seen', { ids }); } catch (e) { if (e?.isNetwork || e?.status >= 500) unsaved.push(...ids); }
}

async function celebrate(gifts) {
  await useCss('/css/views/online-global.css');
  const total = gifts.reduce((n, g) => n + g.coins, 0);
  const label = (g) => REASONS.get(g.reason) ?? 'Premio';
  const start = performance.now();
  const m = openModal({
    title: `¡Tu profe te ha dado ${plural(total, 'moneda', 'monedas')}!`, size: 'sm', class: 'onglobal-gift', sound: false,
    hero: h('span.onglobal-gift__hero', { aria: { hidden: 'true' } }, lumiEl({ size: 128, mood: 'celebrate', animated: true }), h('span.onglobal-gift__coin', coinEl({ size: null }))),
    content: gifts.length === 1 ? h('p.onglobal-gift__why', label(gifts[0]))
      : h('ul.onglobal-gift__list', gifts.map((g) => h('li', h('b', `+${g.coins.toLocaleString('es-ES')}`), h('span', label(g))))),
    actions: [Button({ label: '¡Gracias!', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close('ok') })],
  });
  sfx.play('achievement');
  particles.confetti({ count: 90 });
  const result = await m.closed;
  if (result !== 'ok' && performance.now() - start < LOOK_MS) return;           // no ha dado tiempo a verla
  for (const g of gifts) seen.add(g.id);
  unsaved.push(...gifts.map((g) => g.id));
  save();
}

export function giftArrived() {
  if (!session.authed || session.me?.isTeacher) return;
  stale = true;
  setTimeout(pump, 150 + Math.random() * 850);          // un premio a toda la clase llega a la vez a todos
}

export function initGifts() {
  store.subscribe('meta', () => { if (pending().length) setTimeout(pump, 400); }, { immediate: true });
  router.onChange(() => setTimeout(pump, 900));
}
