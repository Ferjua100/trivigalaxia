// TriviGalaxia — CELEBRAR UN EMOTE NUEVO (docs/EMOTES.md §6). Hermano de online/guide-news.js, con sus mismas reglas. La arranca online/global.js.
//
// Los que faltan por celebrar viven en el servidor (`notices.emotes` de GET /api/me = `pending` de GET /api/emotes) hasta que se cierra esta
// ventana. Salen todos juntos, una sola vez, y nunca en mitad de una partida ni encima de otra cosa:
//   · las pantallas finales, la tienda y los cofres llaman a emoteNews(rewards) detrás de guideNews(), con el mismo `signal`: si se pasa a otra cosa, se quita
//     sola y queda pendiente;
//   · lo demás (lo ya ganado antes, otro dispositivo, un premio del profe) espera a una pantalla tranquila.
// Solo se dan por celebrados al pulsar un botón o Escape. Si la cierra un cambio de pantalla, o el dibujo no llega, sale en la siguiente.
import { h, useCss, animate, reducedMotion, wait } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { api } from '/js/core/api.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { sfx } from '/js/audio/sfx.js';
import { particles } from '/js/fx/particles.js';
import { anyModalOpen, openModal } from '/js/ui/modal.js';
import { Button } from '/js/ui/button.js';
import { toast } from '/js/ui/toast.js';
import { comoSeConsigue, findEmote } from '/shared/emotes.js';
import { busyPlaying } from './global.js';

/** Las de guide-news.js y, además, las del ajedrez y las pizarras. */
const NOT_HERE = new Set(['deberes', 'partida', 'tutorial', 'resultados', 'sala', 'clase', 'cola', 'registro-codigo', 'adultos', 'cruci-partida', 'cruci-sala', 'cruci-cola', 'viaje-sala', 'clasicos-sala', 'clasicos-cola', 'torneo-sala', 'torneo-pizarra', 'torres-batalla', 'birds',
  'ajedrez-leccion', 'ajedrez-retos', 'torneo-ajedrez', 'torneo-ajedrez-mandos', 'torneo-ajedrez-pizarra', 'pizarra-deberes', 'pizarra-crucigrama']);
const POLL_MS = 1500;
const ART_MS = 4000;              // lo que se espera a los dibujos
const RETRY_MS = 15000;           // si no llegan, o no hay conexión, se vuelve a probar pasado este rato
const done = new Set();           // ya celebrados en esta visita, aunque el servidor aún no lo sepa ('id de la cuenta:emote')
let unsaved = [], showing = null, timer = 0, notBefore = 0;

const key = (id) => `${session.me?.id}:${id}`;
const list = ({ ids, before } = {}) => ({ ids: (ids ?? []).filter((id) => findEmote(id) && !done.has(key(id))), before });
const pending = () => (session.authed ? list(store.get('meta')?.notices?.emotes ?? undefined) : { ids: [] });
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
const quiet = () => !anyModalOpen() && !document.querySelector('.rewards');
const free = () => !document.hidden && !NOT_HERE.has(router.current?.name) && !busyPlaying() && !store.get('greeting') && quiet() && !typing();

/** Tras los premios de una partida o una compra: si traen un emote, lo celebra ahora. Resuelve al cerrarse, también si se corta con `signal`. Nunca falla. */
export async function emoteNews(rewards, { signal } = {}) {
  if (rewards?.emotes?.length && session.authed && !signal?.aborted) await celebrate(() => !signal?.aborted && quiet(), signal);
}
/** Lo que falta por celebrar, preguntado al servidor: otra pestaña puede haberlo celebrado ya. */
async function ask() {
  const who = session.me?.id, { pending: p } = await api.get('/emotes', { timeout: 6000, retries: 1 }), meta = store.get('meta');
  if (session.me?.id !== who) return list();
  if (meta) store.set('meta', { ...meta, notices: { ...meta.notices, emotes: p } });
  return list(p ?? undefined);
}

async function pump() {
  if (!session.authed) unsaved = [];
  if (!unsaved.length && !pending().ids.length) { clearInterval(timer); timer = 0; return; }
  timer ||= setInterval(pump, POLL_MS);
  if (unsaved.length) save();
  if (pending().ids.length && performance.now() >= notBefore && free()) celebrate(free);
}
async function save() {
  const ids = unsaved; unsaved = [];
  try { await api.post('/emotes/seen', { ids }); } catch (e) { if (e?.isNetwork || e?.status >= 500) { unsaved.push(...ids); timer ||= setInterval(pump, POLL_MS); } }
}

const celebrate = (still, signal) => (showing ??= show(still, signal).catch(() => { notBefore = performance.now() + RETRY_MS; }).finally(() => { showing = null; }));      // sin conexión: saldrá después

async function show(still, signal) {
  const { ids, before } = await ask();
  if (!ids.length) return;
  const { emoteEl, emoteStill, loadEmote } = await import('/js/art/emotes/index.js');      // al abrir el juego no se pide nada de los emotes
  // sin los dibujos no hay celebración que valga: se espera un poco y, si no llegan, se deja para otro rato
  const ready = await Promise.race([Promise.all([useCss('/css/emote-news.css'), ...ids.map(loadEmote)]).then(([, ...art]) => art.every(Boolean)), wait(ART_MS)]);
  if (!ready) { notBefore = performance.now() + RETRY_MS; return; }
  if (!still()) return;
  const many = ids.length > 1, emotes = ids.map(findEmote), calm = reducedMotion();
  let one = emotes[0], moving = null;

  // el elegido, en grande y moviéndose; si son varios, los demás esperan su turno debajo, quietos
  const big = h('span.em-burbuja'), name = h('strong.emote-nuevo__nombre'), what = h('span'), why = h('span.emote-nuevo__por');
  const put = Button({ label: 'Ponerlo en mi rueda', icon: 'anadir', size: 'lg', shine: true, dataset: { act: 'poner' }, attrs: { 'data-autofocus': '' }, onClick: () => m.close('poner') });
  const pick = (emote) => {
    one = emote;
    moving?.destroy();
    moving = emoteEl(emote.id, { size: null });
    big.replaceChildren(moving);
    name.textContent = emote.name; what.textContent = `${emote.hace}.`; why.textContent = emote.obtain[0] === 'entrada' ? '' : `Se consigue así: ${comoSeConsigue(emote).replace(/^./, (c) => c.toLowerCase())}.`;
    for (const b of row?.children ?? []) b.setAttribute('aria-pressed', String(b.dataset.emote === emote.id));
  };
  const row = many ? h('div.emote-nuevo__fila', { role: 'group', aria: { label: 'Tus emotes nuevos' } }, emotes.map((emote) => h('button.emote-nuevo__uno', {
    type: 'button', dataset: { emote: emote.id }, aria: { label: emote.name }, 'on:click': () => { sfx.play('click'); pick(emote); },
  }, emoteStill(emote.id, { size: null })))) : null;
  const m = openModal({
    title: many ? (before ? `¡${ids.length} emotes te estaban esperando!` : `¡Tienes ${ids.length} emotes nuevos!`) : before ? '¡Este emote te estaba esperando!' : '¡Emote nuevo!',
    size: 'lg', class: ['emote-nuevo', many && 'son-varios'], sound: false, dismissible: false,
    content: [
      h('div.emote-nuevo__escena', h('div.emote-nuevo__dibujo', { aria: { hidden: 'true' } }, big), h('div.emote-nuevo__texto', { role: many ? 'status' : null }, name, what, why)),
      row,
      h('p.emote-nuevo__que', many ? 'Toca uno para verlo moverse. Están todos en Mi colección, en «Mis emotes».' : 'Ponlo en tu rueda y mándalo en las partidas. Lo tienes en Mi colección.'),
    ],
    actions: [Button({ label: 'Luego', variant: 'ghost', dataset: { act: 'luego' }, onClick: () => m.close('luego') }), put],
  });
  const esc = (e) => { if (e.key === 'Escape') m.close('luego'); };      // en el documento: tras un toque fuera, el foco no está dentro
  document.addEventListener('keydown', esc, true);
  const cut = () => m.close();
  signal?.addEventListener('abort', cut);
  pick(one);
  sfx.play('unlock');
  if (!calm) {
    particles.confetti({ count: 110 });
    animate(big, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.1)', opacity: 1 }, { transform: 'none' }], { duration: 560, easing: 'out', fill: 'none' });
  }
  const result = await m.closed;
  document.removeEventListener('keydown', esc, true); signal?.removeEventListener('abort', cut);
  moving?.destroy();
  if (!result) return;                               // la ha cerrado un cambio de pantalla o de la sala: sigue pendiente
  for (const x of ids) done.add(key(x));
  unsaved.push(...ids);
  save();
  if (result !== 'poner' || signal?.aborted) return;
  try { await (await import('/js/views/coleccion/rueda.js')).ponerEnRueda(one, { signal }); } catch { toast.error('No se ha podido ahora. Puedes ponerlo en Mi colección, en «Mis emotes».', { id: 'rueda' }); }
}

export function initEmoteNews() {
  store.subscribe('meta', () => { if (pending().ids.length) setTimeout(pump, 400); }, { immediate: true });
  router.onChange(() => setTimeout(pump, 900));
}
