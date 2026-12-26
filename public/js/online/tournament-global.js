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
import { busyPlaying, onBusy } from './global.js';
import { volver } from './vuelta.js';

const client = () => import('./tournament-client.js').then((m) => m.tournaments);
/** Donde ya se está con el torneo, o ya se ve cómo volver. */
const THERE = /^\/(torneo\/|clase|online|sala)/;
let started = false, card = null, poll = 0;      // card: { id, inv, el, timer }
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
  if (card) card.accepted = true;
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
  if (card || busyPlaying() || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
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
  card = { id: inv.id, inv, el, timer: setInterval(tick, 250) };
  tick();
}

function pump() {
  for (const [id, inv] of waiting) if (rc.remaining(inv.expiresAt) <= 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  if (!card && !busyPlaying() && session.authed) show(waiting.values().next().value);
}

/** Ha empezado una partida con la tarjeta puesta: se quita y, si al acabar aún vale, vuelve a salir. */
function putBack() { if (card && !card.accepted) { waiting.set(card.id, card.inv); closeCard('busy'); } }

/** Volver a invitar a la misma sala anula la invitación de antes: se quita, esté esperando o a la vista, para que «Unirme» no falle. */
function dropOld({ code, from }) {
  const same = (old) => old.code === code && old.from?.id === from?.id;
  for (const [id, old] of waiting) if (same(old)) waiting.delete(id);
  if (card && !card.accepted && same(card.inv)) closeCard('gone');
}
function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id)) return;
  seen.add(inv.id);
  dropOld(inv);
  waiting.set(inv.id, inv);
  pump();
}

/** Con su torneo en marcha y en otra pantalla: la banda de vuelta (online/vuelta.js). */
function offerBack(room) {
  if (!room || room.phase === 'finished') { volver('tournament', null); return; }
  const { code } = room, waitingRoom = room.phase === 'lobby', path = room.role === 'host' && room.kind === 'class' ? '/clase/torneo/:code' : '/torneo/:code';
  volver('tournament', { code, title: waitingRoom ? `Sigues en el torneo ${code}` : '¡Tu torneo sigue en marcha!', text: waitingRoom ? 'Te están esperando.' : 'Tu sitio está guardado.', back: 'Volver al torneo', path: [path, { params: { code } }], there: THERE });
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
  rc.on('to_state', (m) => offerBack({ ...m.tour, role: m.you.role }));
  for (const gone of ['to_left', 'to_kicked', 'to_closed']) rc.on(gone, () => offerBack(null));
  store.subscribe('me', (me) => { if (!me) { waiting.clear(); closeCard('logout'); offerBack(null); } });
  onBusy(putBack);
  router.onChange(() => wait(700).then(pump));
  if (rc.connected) ws.send('to_session', {}, { queue: false });      // lo que se dijera antes de cargar esto no se oyó
}
