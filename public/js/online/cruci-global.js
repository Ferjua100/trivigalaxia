// TriviGalaxia — avisos GLOBALES de los crucigramas entre amigos. Lo carga una vez online/global.js.
//
// 1. INVITACIONES a una sala de crucigramas: la misma tarjeta que las de preguntas, con su cuenta atrás. Nunca en mitad de una
//    partida: se guarda y, si al terminar sigue viva, sale entonces.
// 2. CRUCIGRAMAS ENVIADOS (`cw_send_new`, `cw_send_done`, `cw_send_gesture`): un aviso corto con botón a la bandeja y el globo del menú
//    al día. En mitad de una partida también esperan; si llegan varios, sale uno solo.
//    Un mensaje secreto llega igual, sin su texto: «Un mensaje de Nora».
// 3. LA CARRERA QUE DEJASTE TERMINADA (`cw_race_over`): quien acabó y se fue sin esperar a los demás se entera de cómo quedó.
// 4. PARA EL PROFE (`cw_message_alert`): hay una queja o una posible petición de ayuda en los mensajes de una de sus clases. Sin nombres.
import { h, useCss, animate, wait } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { sfx } from '/js/audio/sfx.js';
import { toast } from '/js/ui/toast.js';
import { GuideBeside } from '/js/ui/guides.js';
import { Button } from '/js/ui/button.js';
import { avatarEl } from '/js/art/index.js';
import { SEND_GESTURES } from '/shared/crosswords.js';
import { roomClient as rc } from './room-client.js';
import { cruciRooms as cr } from './cruci-client.js';
import { busyPlaying } from './global.js';
import * as avisos from './global.js';      // una pestaña de la versión anterior no tiene onBusy: así enlaza igual (docs/CLIENT.md §4.10 quater)

const MODE_TEXT = { race: 'Carrera de crucigramas', duo: 'Crucigrama a dúo' };

let started = false;
const seen = new Set();          // invitaciones ya enseñadas o descartadas
const waiting = new Map();       // id → invitación por enseñar
let card = null;                 // { id, inv, el, timer }
let poll = 0;
let news = [];                   // avisos de envíos por contar
let closeNews = null;

/* ---------- invitaciones ---------- */
function closeCard(answer) {
  if (!card) return;
  const c = card; card = null;
  clearInterval(c.timer);
  animate(c.el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(.96)' }], { duration: 180, easing: 'in' }).finished.then(() => c.el.remove());
  if (answer === 'no') cr.replyInvite(c.id, false);
  setTimeout(pump, 250);
}

async function accept(inv) {
  if (card) card.accepted = true;
  try {
    const snap = await cr.replyInvite(inv.id, true);
    closeCard('yes');
    sfx.play('join');
    await router.navigate('/crucigramas/sala/:code', { params: { code: snap.room.code } });
  } catch (e) {
    closeCard('error');
    toast.error(e?.code === 'invite_expired' || e?.code === 'room_not_found' ? 'Esa invitación ya no vale. ¡Pídele otra a tu amigo!' : (e?.message ?? 'No se ha podido entrar en la sala.'), { id: 'invitacion' });
  }
}

async function show(inv) {
  await useCss('/css/views/online-global.css');
  if (card || busyPlaying() || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
  waiting.delete(inv.id);
  const name = inv.from?.username ?? 'Un amigo', total = Math.max(1000, cr.remaining(inv.expiresAt));
  const left = h('b.onglobal-invite__left', String(Math.ceil(total / 1000)));
  const bar = h('i');
  const el = h('aside.onglobal-invite', { role: 'alertdialog', aria: { label: `Invitación de ${name}` } },
    h('span.onglobal-invite__avatar', avatarEl(inv.from?.equipped?.avatar ?? 'lumi', { size: 56, frame: inv.from?.equipped?.frame ?? null })),
    h('div.onglobal-invite__text', h('strong', `¡${name} te invita a jugar!`), h('span', `${MODE_TEXT[inv.mode] ?? 'Crucigrama'} · caduca en `, left, ' s')),
    h('div.onglobal-invite__actions',
      Button({ label: 'Unirme', icon: 'jugar', size: 'sm', sound: 'clickBig', dataset: { act: 'unirme' }, onClick: () => accept(inv) }),
      Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', dataset: { act: 'ahora-no' }, onClick: () => closeCard('no') })),
    h('span.onglobal-invite__bar', { aria: { hidden: 'true' } }, bar));
  document.body.appendChild(el);
  sfx.play('notify');
  animate(el, [{ opacity: 0, transform: 'translateY(-26px) scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'spring' });
  const tick = () => {
    const ms = cr.remaining(inv.expiresAt);
    left.textContent = String(Math.ceil(ms / 1000));
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ms / total)).toFixed(3)})`;
    if (ms <= 0 && card?.id === inv.id) closeCard('expired');
  };
  card = { id: inv.id, inv, el, timer: setInterval(tick, 250) };
  tick();
}

function pump() {
  const now = cr.serverNow();
  for (const [id, inv] of waiting) if (inv.expiresAt <= now + 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  if (card || busyPlaying() || !session.authed) return;
  show(waiting.values().next().value);
}

/** Ha empezado una partida con la tarjeta puesta: se quita y, si al acabar aún vale, vuelve a salir. */
function putBack() { if (card && !card.accepted) { waiting.set(card.id, card.inv); closeCard('busy'); } }

function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id) || cr.room?.code === inv.code) return;
  seen.add(inv.id);
  if (seen.size > 200) seen.delete(seen.values().next().value);
  waiting.set(inv.id, inv);
  pump();
}

/* ---------- crucigramas enviados ---------- */
const TEXT = {
  new: (name, m) => (m.kind === 'message' ? `Un mensaje de ${name}. ¡Descúbrelo en su crucigrama!` : `${name} te ha enviado un crucigrama.`),
  done: (name, m) => `¡${name} ha terminado tu crucigrama!${m.helps ? ' Has ganado una ayuda.' : ''}`,
  gesture: (name, m) => `${name} te dice: «${SEND_GESTURES[m.i] ?? '¡Muy bien!'}»`,
};
function onNews(kind, m) {
  if (!session.authed) return;
  session.refresh();               // notices.crosswords.sends: el globo del menú
  news.push({ text: TEXT[kind](m.from?.username ?? 'Un amigo', m), guide: m.from?.equipped?.guide });
  tellNews();
}
function tellNews() {
  if (!news.length || busyPlaying() || !session.authed) return;
  // con la bandeja delante, la propia pantalla lo enseña
  if (router.current?.name === 'cruci-envios') { news = []; return; }
  const list = news; news = [];
  closeNews = toast(list.length === 1 ? list[0].text : `Tienes ${list.length} novedades en «De tus amigos».`, {
    type: 'info', icon: (list.length === 1 && GuideBeside(list[0].guide)) || 'amigos', id: 'cruci-envios', sound: 'notify', duration: 8000,
    action: { label: 'Verlo', onClick: () => router.navigate('/crucigramas/envios') },
  });
}

/* ---------- la carrera que dejó terminada ---------- */
function onRaceOver({ place, won, coins }) {
  if (!session.authed) return;
  session.refresh();               // lo que ha cobrado
  toast(`${won ? '¡Has ganado la carrera!' : `La carrera ha terminado: has quedado en el puesto ${place}.`}${coins ? ` +${coins} monedas` : ''}`, { type: 'success', icon: 'trofeo', id: 'cruci-carrera', sound: 'notify', duration: 7000 });
}

/* ---------- avisos para el profe ---------- */
function onAlert({ groupId, kind, urgent }) {
  if (!session.authed || !session.me?.isTeacher) return;
  session.refresh();               // notices.messageAlerts
  if (router.current?.name === 'mis-clases' && String(router.current.params?.id) === String(groupId)) return;      // la propia pestaña lo enseña
  toast(kind === 'help' ? `Puede que un alumno de una de tus clases pida ayuda.${urgent ? ' Míralo hoy.' : ''}` : 'Hay un mensaje de una de tus clases por revisar.', { type: 'info', icon: 'clase', id: 'cruci-profe', sound: urgent ? 'notify' : false, duration: 12_000, action: { label: 'Verlo', onClick: () => router.navigate(`/mis-clases/${groupId}`, { query: { ver: 'mensajes' } }) } });
}

function onWaiting() { if (session.authed && session.me?.isTeacher) session.refresh(); }      // un alumno nuevo espera: el número del menú, sin interrumpir

/* ---------- su profe le ha dado el visto bueno ---------- */
let approved = false;
function tellApproved() {
  if (!approved || busyPlaying() || !session.authed) return;
  approved = false;
  toast('¡Tu profe te ha dado el visto bueno! Ya puedes escribir con tus palabras.', { type: 'success', icon: 'clase', id: 'cruci-visto', sound: 'notify', duration: 8000,
    ...(router.current?.name !== 'cruci-mensaje' && { action: { label: 'Escribir', onClick: () => router.navigate('/crucigramas/mensaje') } }) });
}

export function initCrosswordGlobal() {
  if (started) return;
  started = true;
  cr.on('invite', onInvite);
  rc.on('cw_send_new', (m) => onNews('new', m));
  rc.on('cw_send_done', (m) => onNews('done', m));
  rc.on('cw_send_gesture', (m) => onNews('gesture', m));
  rc.on('cw_race_over', onRaceOver);
  rc.on('cw_message_alert', onAlert);
  rc.on('class_waiting', onWaiting);
  rc.on('class_approved', (m) => { if (m.messages === false) return; approved = true; tellApproved(); });
  // un adulto (o su profe) lo ha apagado: las invitaciones que quedaran ya no valen
  cr.on('session', (m) => { if (!m.canRooms || !m.on) { waiting.clear(); closeCard('off'); } });
  store.subscribe('me', (me) => { if (!me) { waiting.clear(); news = []; approved = false; closeCard('logout'); } });
  avisos.onBusy?.(putBack);
  avisos.onBusy?.(() => closeNews?.());
  router.onChange(() => { if (busyPlaying() || router.current?.name === 'cruci-envios') closeNews?.(); wait(700).then(() => { pump(); tellNews(); tellApproved(); }); });
  // si la conexión ya estaba abierta cuando se cargó este archivo, lo que se dijera antes no se oyó
  if (rc.connected) cr.connect().catch(() => {});
}
