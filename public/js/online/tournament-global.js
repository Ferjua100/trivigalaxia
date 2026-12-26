// TriviGalaxia — AVISOS GLOBALES DEL TORNEO (docs/TORNEO.md §9): las invitaciones de amigos y la vuelta a un torneo empezado, desde cualquier
// pantalla. Lo pone en marcha online/global.js, una vez, al lado de los de Crucigramas y «El Gran Viaje», y con sus reglas: nunca en mitad de una
// partida. Pequeño: el cliente del torneo no se trae hasta que hace falta.
import { h, useCss, animate, wait } from '/js/core/dom.js';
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

const client = () => import('./tournament-client.js').then((m) => m.tournaments);
/** Donde ya se está con el torneo, o ya se ve cómo volver. */
const THERE = /^#?\/(torneo|clase|online|unirse|sala)(\/|$|\?)/;
let started = false, card = null, poll = 0;      // card: { id, el, timer }
let offered = null, closeOffer = null;           // código del torneo al que ya se ha ofrecido volver, y cómo quitar el aviso
const seen = new Set();                          // invitaciones ya enseñadas o descartadas
const waiting = new Map();                       // id → invitación por enseñar

function closeCard(answer) {
  if (!card) return;
  const c = card; card = null;
  clearInterval(c.timer);
  animate(c.el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(.96)' }], { duration: 180, easing: 'in' }).finished.then(() => c.el.remove());
  if (answer === 'no') client().then((to) => to.act('inviteReply', { inviteId: c.id, accept: false })).catch(() => {});
  setTimeout(pump, 250);
}

async function accept(inv) {
  try {
    const to = await client();
    await to.connect();
    await to.act('inviteReply', { inviteId: inv.id, accept: true });
    closeCard('yes');
    sfx.play('join');
    await router.navigate('/torneo/:code', { params: { code: to.tour?.code ?? inv.code } });
  } catch (e) {
    closeCard('error');
    toast.error(e?.code === 'invite_expired' || e?.code === 'room_not_found' ? 'Esa invitación ya no vale. ¡Pídele otra a tu amigo!' : (e?.message ?? 'No se ha podido entrar en el torneo.'), { id: 'invitacion' });
  }
}

async function show(inv) {
  await useCss('/css/views/online-global.css');
  if (card || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
  waiting.delete(inv.id);
  const { from = {} } = inv, name = from.username ?? 'Un amigo', total = Math.max(1000, rc.remaining(inv.expiresAt));
  const left = h('b.onglobal-invite__left', String(Math.ceil(total / 1000))), bar = h('i');
  const el = h('aside.onglobal-invite', { role: 'alertdialog', aria: { label: `Invitación de ${name}` } },
    h('span.onglobal-invite__avatar', avatarEl(from.avatar ?? from.equipped?.avatar ?? 'lumi', { size: 56 })),
    h('div.onglobal-invite__text', h('strong', `¡${name} te invita a jugar!`), h('span', 'Torneo · caduca en ', left, ' s')),
    h('div.onglobal-invite__actions',
      Button({ label: 'Unirme', icon: 'jugar', size: 'sm', sound: 'clickBig', dataset: { act: 'unirme' }, onClick: () => accept(inv) }),
      Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', dataset: { act: 'ahora-no' }, onClick: () => closeCard('no') })),
    h('span.onglobal-invite__bar', { aria: { hidden: 'true' } }, bar));
  document.body.appendChild(el);
  sfx.play('notify');
  animate(el, [{ opacity: 0, transform: 'translateY(-26px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'spring' });
  const tick = () => {
    const ms = rc.remaining(inv.expiresAt);
    left.textContent = String(Math.ceil(ms / 1000));
    bar.style.transform = `scaleX(${Math.min(1, ms / total).toFixed(3)})`;
    if (ms <= 0 && card?.id === inv.id) closeCard('expired');
  };
  card = { id: inv.id, el, timer: setInterval(tick, 250) };
  tick();
}

function pump() {
  for (const [id, inv] of waiting) if (rc.remaining(inv.expiresAt) <= 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  if (!card && !busyPlaying() && session.authed) show(waiting.values().next().value);
}

function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id)) return;
  seen.add(inv.id);
  waiting.set(inv.id, inv);
  pump();
}

/** Quien ha abierto el juego en otra página, con su torneo en marcha: un aviso, una vez, con el botón de volver. */
function offerBack(room) {
  if (!room) { offered = null; closeOffer?.(); closeOffer = null; return; }
  if (offered === room.code || room.phase === 'finished' || THERE.test(location.hash) || busyPlaying()) return;
  offered = room.code;
  const path = room.role === 'host' ? '/clase/torneo/:code' : '/torneo/:code';
  closeOffer = toast('¡Tu torneo sigue en marcha!', { type: 'info', id: 'torneo-volver', icon: 'online', duration: 12_000, action: { label: 'Volver', onClick: () => router.navigate(path, { params: { code: room.code } }) } });
}

export function initTournamentGlobal() {
  if (started) return;
  started = true;
  rc.on('to_invite', (m) => onInvite(m.invite));
  rc.on('to_invite_closed', (m) => { waiting.delete(m.inviteId); if (card?.id === m.inviteId) closeCard('gone'); });
  rc.on('to_session', (m) => {
    // un adulto (o su profe) lo ha apagado: las invitaciones que quedaran ya no valen
    if (!m.canCreate || !m.on) { waiting.clear(); closeCard('off'); } else for (const inv of m.invites ?? []) onInvite(inv);
    offerBack(m.room);
  });
  store.subscribe('me', (me) => { if (!me) { waiting.clear(); closeCard('logout'); offered = null; } });
  router.onChange(() => wait(700).then(pump));
  if (rc.connected) ws.send('to_session', {}, { queue: false });      // lo que se dijera antes de cargar esto no se oyó
}
