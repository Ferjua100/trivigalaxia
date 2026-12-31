// TriviGalaxia — PREMIOS DEL PROFE: la celebración del alumno (docs/CONTROL.md §1.4). La arranca online/global.js.
//
// Los premios sin ver viven en `store.meta.notices.gifts` = [{ id, coins, reason }] (monedas) y en `helpGifts` = [{ id, help, amount,
// reason }] (ayudas de crucigramas), de GET /api/me. Los avisos `gift_new` y `help_gift_new` del
// WebSocket solo sirve para volver a pedir /api/me: así el saldo ya está al día y, si se ha visto en otro dispositivo, no
// se repite. Se enseñan juntos, una sola vez, y nunca encima de otra cosa: ni de una partida o una lección, ni de los resultados, ni de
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
import { coinEl, guideEl } from '/js/art/index.js';
import { busyPlaying } from './global.js';
import { CONTROL } from '/shared/constants.js';

// Los nombres y dibujos de las ayudas llegan aparte: quien solo juega al Trivial no los descarga.
const helpKit = () => Promise.all([import('/shared/crosswords.js'), import('/js/art/crucigramas/iconos.js')]);

const NOT_HERE = new Set(['deberes', 'partida', 'tutorial', 'resultados', 'sala', 'clase', 'cola', 'registro-codigo', 'adultos', 'cruci-partida', 'cruci-sala', 'cruci-cola', 'viaje-sala', 'clasicos-sala', 'clasicos-cola', 'torneo-sala', 'torneo-pizarra', 'torres-batalla', 'birds']);
const REASONS = new Map(CONTROL.giftReasons.map((r) => [r.id, r.label]));
const POLL_MS = 1500;
const LOOK_MS = 700;             // si algo la cierra antes (un cambio de pantalla), no cuenta como vista

const seen = new Set();          // ya enseñados en esta visita: el id de las monedas, 'h<id>' el de las ayudas
let unsaved = [];                // vistos, pero el servidor aún no lo sabe
let stale = false;               // ha llegado un premio y falta pedir /api/me
let showing = false, timer = 0;

function pending() {
  if (!session.authed || session.me.isTeacher) return [];
  const { gifts, helpGifts } = store.get('meta')?.notices ?? {};
  return [...(gifts ?? []).map((g) => ({ ...g, key: g.id })), ...(helpGifts ?? []).map((g) => ({ ...g, key: `h${g.id}` }))].filter((g) => !seen.has(g.key));
}
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
const free = () => !document.hidden && !NOT_HERE.has(router.current?.name) && !busyPlaying() && !store.get('greeting') && !anyModalOpen() && !document.querySelector('.rewards') && !typing();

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
  const list = unsaved; unsaved = [];
  const helpIds = list.filter((g) => g.help).map((g) => g.id);
  try { await api.post('/me/gifts/seen', { ids: list.filter((g) => !g.help).map((g) => g.id), ...(helpIds.length && { helpIds }) }); } catch (e) { if (e?.isNetwork || e?.status >= 500) unsaved.push(...list); }
}

async function celebrate(gifts) {
  await useCss('/css/views/online-global.css');
  const total = gifts.reduce((n, g) => n + (g.coins ?? 0), 0), helps = gifts.filter((g) => g.help);
  const [{ HELPS }, { helpIconEl }] = helps.length ? await helpKit() : [{}, {}];
  if (!free()) return;
  const label = (g) => REASONS.get(g.reason) ?? 'Premio';
  const helpName = (g) => `${g.amount} × ${HELPS[g.help]?.name ?? 'Ayuda'}`;
  const helpCount = helps.reduce((n, g) => n + g.amount, 0);
  const what = [total && plural(total, 'moneda', 'monedas'), helps.length && (helps.length === 1 ? helpName(helps[0]) : plural(helpCount, 'ayuda', 'ayudas'))].filter(Boolean).join(' y ');
  const start = performance.now();
  const m = openModal({
    title: `¡Tu profe te ha dado ${what}!`, size: 'sm', class: 'onglobal-gift', sound: false,
    hero: h('span.onglobal-gift__hero', { aria: { hidden: 'true' } }, guideEl({ size: 128, mood: 'celebrate', animated: true }), h('span.onglobal-gift__coin', total ? coinEl({ size: null }) : helpIconEl(helps[0].help, { size: null }))),
    content: [
      gifts.length === 1 ? h('p.onglobal-gift__why', label(gifts[0]))
        : h('ul.onglobal-gift__list', gifts.map((g) => h('li', h('b', g.help ? helpName(g) : `+${g.coins.toLocaleString('es-ES')}`), h('span', label(g))))),
      helps.length ? h('p.onglobal-gift__note', 'Las ayudas son para los crucigramas. Ya están guardadas.') : null,
    ],
    actions: [Button({ label: '¡Gracias!', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => m.close('ok') })],
  });
  sfx.play('achievement');
  particles.confetti({ count: 90 });
  const result = await m.closed;
  if (result !== 'ok' && performance.now() - start < LOOK_MS) return;           // no ha dado tiempo a verla
  for (const g of gifts) seen.add(g.key);
  unsaved.push(...gifts);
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
