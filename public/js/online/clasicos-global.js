// TriviGalaxia — avisos GLOBALES de «Clásicos»: invitaciones de amigos y «¡Tu partida sigue en marcha!» (docs/CLASICOS.md §2.2 y §7). Lo carga una vez
// online/global.js y va en cada arranque: es pequeño, y el cliente de las mesas no se trae hasta que hace falta. Nunca en mitad de una partida.
import { h, useCss, wait } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { sfx } from '/js/audio/sfx.js';
import { toast } from '/js/ui/toast.js';
import { Button } from '/js/ui/button.js';
import { avatarEl } from '/js/art/index.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from './room-client.js';
import { busyPlaying } from './global.js';

const TABLE = '/clasicos/mesa/:code';
const client = () => import('./tables-client.js').then((m) => m.tables);
let started = false, card = null, poll = 0;      // card: { id, el, timer }
const seen = new Set(), waiting = new Map();     // invitaciones ya enseñadas · id → invitación por enseñar

/* ---------- invitaciones ---------- */
function closeCard(no) {
  if (!card) return;
  clearInterval(card.timer); card.el.remove();
  if (no) client().then((tables) => tables.replyInvite(no, false)).catch(() => {});
  card = null; setTimeout(pump, 250);
}
async function accept(inv) {
  try {
    const room = await (await client()).replyInvite(inv.id, true);
    closeCard(); sfx.play('join');
    await router.navigate(TABLE, { params: { code: room.code } });
  } catch (e) {
    closeCard();
    toast.error(['invite_expired', 'room_not_found'].includes(e?.code) ? 'Esa invitación ya no vale. ¡Pide otra!' : (e?.message ?? 'No se ha podido entrar en la sala.'), { id: 'invitacion' });
  }
}
async function show(inv) {
  const [{ CLASSIC_GAMES }] = await Promise.all([import('/shared/clasicos/online.js'), useCss('/css/views/online-global.css')]);      // el nombre del juego, solo cuando hay una
  if (card || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
  waiting.delete(inv.id);
  const from = inv.from ?? {}, name = from.username ?? 'Alguien', left = h('b.onglobal-invite__left'), bar = h('i'), total = Math.max(1000, rc.remaining(inv.expiresAt));
  const el = h('aside.onglobal-invite', { role: 'alertdialog', aria: { label: `Invitación de ${name}` } },
    h('span.onglobal-invite__avatar', avatarEl(from.equipped?.avatar ?? from.avatar ?? 'lumi', { size: 56 })),
    h('div.onglobal-invite__text', h('strong', `¡${name} te invita a jugar!`), h('span', `${CLASSIC_GAMES[inv.game]?.name ?? CLASSIC_GAMES.cards.name} · caduca en `, left, ' s')),
    h('div.onglobal-invite__actions',
      Button({ label: 'Unirme', icon: 'jugar', size: 'sm', sound: 'clickBig', dataset: { act: 'unirme' }, onClick: () => accept(inv) }),
      Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', dataset: { act: 'ahora-no' }, onClick: () => closeCard(inv.id) })),
    h('span.onglobal-invite__bar', { aria: { hidden: 'true' } }, bar));
  const tick = () => {
    const ms = rc.remaining(inv.expiresAt);
    left.textContent = String(Math.ceil(ms / 1000)); bar.style.transform = `scaleX(${Math.min(1, ms / total).toFixed(3)})`;
    if (ms <= 0) closeCard();
  };
  card = { id: inv.id, el, timer: setInterval(tick, 250) };
  document.body.append(el); sfx.play('notify'); tick();
}
function pump() {
  for (const [id, inv] of waiting) if (rc.remaining(inv.expiresAt) <= 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  if (!card && !busyPlaying() && session.authed) show(waiting.values().next().value).catch(() => {});      // sin red: se prueba otra vez al poco
}
function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id)) return;
  seen.add(inv.id); waiting.set(inv.id, inv); pump();
}

/* ---------- «¡Tu partida sigue en marcha!» ---------- */
let table = null, playing = null, band = null, hushed = null;    // playing: a qué juego · hushed: la mesa cuya banda ya se ha cerrado
/** En los menús de Clásicos y del ajedrez la llevan ellos mismos; en una partida, la que sea, nada. */
const hidden = () => !session.authed || !table || hushed === table || busyPlaying() || /^\/(clasicos(\/mesa\/.*|\/ajedrez\/rapida)?|ajedrez)$/.test(router.current?.path ?? '');
async function paintBand() {
  if (hidden()) { band?.remove(); band = null; return; }
  if (band) return;
  await useCss('/css/views/online-global.css');
  if (hidden() || band) return;
  const code = table;
  band = h('aside.onglobal-mesa', { role: 'status' }, h('span', h('b', '¡Tu partida sigue en marcha!'), h('small', playing === 'chess' ? 'Te guardamos el sitio.' : 'Te guardamos el sitio y las cartas.')),
    Button({ label: 'Volver', icon: 'jugar', size: 'sm', dataset: { act: 'volver-mesa' }, onClick: () => router.navigate(TABLE, { params: { code } }) }),
    Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', onClick: () => { hushed = code; paintBand(); } }));
  document.body.append(band);
}
function setTable(t) {
  const next = t && ['playing', 'paused'].includes(t.phase ?? 'playing') && t.you?.seat !== null ? t.code : null;
  if (next !== table) { table = next; playing = t?.game ?? null; band?.remove(); band = null; }
  paintBand();
}

export function initClassicsGlobal() {
  if (started) return;
  started = true;
  rc.on('tb_invite', (m) => onInvite(m.invite));
  rc.on('tb_session', (m) => {
    setTable(m.table);
    if (m.canRooms === false || m.on === false) { waiting.clear(); closeCard(); return; }      // se ha apagado: las que quedaran ya no valen
    for (const inv of m.invites ?? []) onInvite(inv);
  });
  rc.on('tb_room', setTable);
  rc.on('tb_left', () => setTable(null));
  store.subscribe('me', (me) => { if (!me) { waiting.clear(); closeCard(); setTable(null); } });
  store.subscribe('meta', (meta) => { const t = meta?.notices?.classics?.table; if (t && !table && !rc.connected) setTable(t); });
  router.onChange(() => { paintBand(); wait(700).then(pump); });
  if (rc.connected) ws.send('tb_session_get', {}, { queue: false });      // lo que se dijera antes de cargar esto no se oyó
}
