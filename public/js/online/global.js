// TriviGalaxia — avisos GLOBALES del juego online (se engancha una vez desde app.js).
//
//   import('./online/global.js').then((m) => m.initOnlineGlobal());
//
// 1. Mantiene abierto el WebSocket mientras haya sesión (API «Guía rápida» A.3): por él llegan invitaciones,
//    presencia y avisos de amistad en cualquier pantalla.
// 2. INVITACIONES de amigos: tarjeta flotante con «Unirme» / «Ahora no» y la cuenta atrás de los 60 s que dura.
//    Nunca en mitad de una partida (individual, online en marcha o dirigiendo una clase): se guarda y, si al
//    terminar sigue viva, aparece entonces.
// 3. CONTROL PARENTAL EN CALIENTE: si un adulto cambia el permiso online mientras el niño juega, el servidor envía
//    un `session` no pedido (y `room_left` / `queue` con reason `not_allowed`): aviso amable, se refresca la sesión
//    y, si estaba en la cola o en una sala, las propias pantallas vuelven al centro online.
// 4. DEBERES NUEVOS (`homework_new`): aviso con botón a «Mis clases» y el globo del menú al día. En mitad de una partida
//    se guarda y sale al terminar. Los de los deberes nuevos (paradas), en views/deberes/avisos.js. De paso se instalan aquí los globos del menú, para que estén en cualquier pantalla.
// 5. PANEL DEL PROFE (`control_changed`): lo que se apaga o se enciende llega aquí a core/control.js y cada pantalla se
//    repinta sola (onControl). «Campaña» desaparece del menú mientras está apagada (ui/chrome.js). El mismo aviso sirve para
//    los paquetes de la tienda: quien los enseña los vuelve a pedir (onPacksChanged).
// 6. PREGUNTAS CON SONIDO: al encenderlas en Ajustes, el WebSocket se abre otra vez para decirlo (se dice al conectar).
// 7. PREMIOS DEL PROFE (`gift_new`, `help_gift_new` y notices.gifts / helpGifts): la celebración está en online/gifts.js.
//    Los guías nuevos (notices.guides), en online/guide-news.js; los emotes nuevos (notices.emotes), en online/emote-news.js. Lo del clan de la clase, en online/clan-global.js.
// 8. CRUCIGRAMAS, «EL GRAN VIAJE», CLÁSICOS, el TORNEO y el TORNEO DE AJEDREZ: sus avisos los llevan online/cruci-global.js, board-global.js, clasicos-global.js, tournament-global.js
//    y chess-tournament-global.js. Aquí, el saludo del día nuevo para quien entra por ese juego.

import { h, useCss, animate, wait } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { control, packsChanged } from '/js/core/control.js';
import { settings } from '/js/core/settings.js';
import { soundsWanted } from '/js/core/sounds-wanted.js';
import { ws } from '/js/core/ws.js';
import { sfx } from '/js/audio/sfx.js';
import { toast } from '/js/ui/toast.js';
import { Button } from '/js/ui/button.js';
import { avatarEl } from '/js/art/index.js';
import { installNavBadges } from '/js/views/inicio/comun.js';
import { roomClient as rc } from './room-client.js';
import { giftArrived, initGifts } from './gifts.js';
import { initGuideNews } from './guide-news.js';
import { initEmoteNews } from './emote-news.js';
import { initClan } from './clan-global.js';

const PLAYING = ['countdown', 'question', 'reveal', 'scoreboard'];
/** Las pantallas en las que se está jugando de principio a fin. En las salas del Trivial y de clase, depende de la fase. */
const IN_GAME = new Set(['partida', 'tutorial', 'cruci-partida', 'cruci-sala', 'viaje-sala', 'clasicos-sala', 'torneo-sala', 'torneo-pizarra', 'pizarra-deberes', 'pizarra-crucigrama', 'royale', 'birds',
  'torneo-ajedrez', 'torneo-ajedrez-pizarra', 'torneo-ajedrez-mandos']);      // en la pizarra y en los mandos del torneo de ajedrez no sale nunca nada: los ve toda la clase
const MODE_TEXT = { private: 'Sala privada', class: 'Modo clase', quick: 'Batalla rápida' };

/** Con el resultado puesto ya no se juega; a solas en la espera, todavía no: si dos amigos se invitan a la vez, cada uno desde su sala, les tiene que salir. */
const idle = ({ phase }, people = null) => phase === 'finished' || (phase === 'lobby' && people?.length < 2);
/** En las que no se está jugando todo el rato: el mensaje que dice cómo va cada una, y si se puede avisar. */
const PHASES = {
  'cruci-sala': ['cw_room', (m) => idle(m.room, m.room.players)], 'viaje-sala': ['bd_room', (m) => idle(m.room, m.room.players)], 'clasicos-sala': ['tb_room', (m) => idle(m, m.people)], 'torneo-sala': ['to_state', (m) => idle(m.tour)],
  'torneo-ajedrez': ['ct_state', (m) => ['dayend', 'ceremony'].includes(m.tour?.phase)],      // con el día cerrado o la Copa dada ya no se interrumpe nada (docs/TORNEO-AJEDREZ.md §13)
};
const over = new Set();          // pantallas de IN_GAME en las que ahora se puede avisar
const studies = new Set();       // lecciones y retos de ajedrez a medias
const busyFns = [];
let busy = false;                // lo que se vio la última vez que se miró

let started = false;
const seen = new Set();          // invitaciones ya mostradas o descartadas
const waiting = new Map();       // id → invitación pendiente de enseñar
let card = null;                 // { id, inv, el, timer }
let pollTimer = 0;

/** fn() al empezar algo que no se interrumpe: al entrar en una partida, al empezar la de la sala en la que se espera y con «Otra partida». */
export const onBusy = (fn) => busyFns.push(fn);
/** Una lección o un reto (`key`) que empieza o que se deja: mientras, no se interrumpe (views/ajedrez/escuela.js). */
export function studying(key, on) { if (on) studies.add(key); else studies.delete(key); lookBusy(); }
/** En una pantalla de IN_GAME sin sala (views/royale.js, views/birds.js): con el resultado puesto (`si`) ya se puede avisar; al empezar otra, no. */
export function resultadoPuesto(name, si) { if (si) over.add(name); else over.delete(name); lookBusy(); if (si) pump(); }
/** ¿El jugador está en mitad de una partida? (ahí no se interrumpe) `study: false`, sin contar lecciones ni retos: la banda «Tu partida sigue en marcha» sí sale ahí. */
export function busyPlaying(study = true) {
  if (study && studies.size) return true;
  const name = router.coming?.name ?? router.current?.name;      // yendo a una partida, ya cuenta
  if (IN_GAME.has(name)) return !over.has(name);
  const phase = rc.room?.phase;
  return (name === 'sala' || name === 'clase') && PLAYING.includes(phase);
}

/** Se mira en cada cambio de pantalla y de fase. Lo que hubiera puesto encima, con la partida ya empezada estorba: cada archivo de avisos guarda lo suyo. */
function lookBusy() {
  const now = busyPlaying();
  if (now === busy) return;
  busy = now;
  if (now) for (const fn of busyFns) fn();
}

function closeCard(result) {
  if (!card) return;
  const c = card; card = null;
  clearInterval(c.timer);
  animate(c.el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px) scale(.96)' }], { duration: 180, easing: 'in' }).finished.then(() => c.el.remove());
  if (result === 'no') { try { rc.replyInvite(c.id, false); } catch { /* sin conexión: caduca sola */ } }
  setTimeout(pump, 250);
}

async function accept(inv) {
  if (card) card.accepted = true;
  try {
    if (rc.queue) await rc.queueLeave().catch(() => {});
    const snap = await rc.replyInvite(inv.id, true);
    closeCard('yes');
    sfx.play('join');
    await router.navigate('/sala/:code', { params: { code: snap?.room?.code ?? inv.code } });
  } catch (e) {
    closeCard('error');
    toast.error(e?.code === 'invite_expired' ? 'Esa invitación ya ha caducado. ¡Pídele otra a tu amigo!' : (e?.message ?? 'No se ha podido entrar en la sala.'), { id: 'invitacion' });
  }
}

async function show(inv) {
  await useCss('/css/views/online-global.css');
  if (card || busyPlaying() || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
  waiting.delete(inv.id);
  const total = Math.max(1000, rc.remaining(inv.expiresAt));
  const left = h('b.onglobal-invite__left', String(Math.ceil(total / 1000)));
  const bar = h('i');
  const el = h('aside.onglobal-invite', { role: 'alertdialog', aria: { label: `Invitación de ${inv.from?.username ?? 'un amigo'}` } },
    h('span.onglobal-invite__avatar', avatarEl(inv.from?.equipped?.avatar ?? 'lumi', { size: 56, frame: inv.from?.equipped?.frame ?? null })),
    h('div.onglobal-invite__text',
      h('strong', `¡${inv.from?.username ?? 'Un amigo'} te invita a jugar!`),
      h('span', `${MODE_TEXT[inv.mode] ?? 'Sala'} · caduca en `, left, ' s')),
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
    bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ms / total)).toFixed(3)})`;
    if (ms <= 0 && card?.id === inv.id) closeCard('expired');
  };
  card = { id: inv.id, inv, el, timer: setInterval(tick, 250) };
  tick();
}

/** Enseña la siguiente invitación viva si ahora no se molesta a nadie. */
function pump() {
  const now = rc.serverNow();
  for (const [id, inv] of waiting) if (inv.expiresAt <= now + 1500) waiting.delete(id);     // caducadas (o a punto)
  if (!waiting.size) { clearInterval(pollTimer); pollTimer = 0; return; }
  if (!pollTimer) pollTimer = setInterval(pump, 1500);
  if (card || busyPlaying() || !session.authed) return;
  show(waiting.values().next().value);
}

/** Ha empezado una partida con la tarjeta puesta: se quita y, si al acabar aún vale, vuelve a salir. La que ya se ha aceptado, no: lo que empieza es la suya. */
function putBack() { if (card && !card.accepted) { waiting.set(card.id, card.inv); closeCard('busy'); } }

/** Volver a invitar a la misma sala anula la invitación de antes: se quita, esté esperando o a la vista, para que «Unirme» no falle. */
function dropOld({ code, from }) {
  const same = (old) => old.code === code && old.from?.id === from?.id;
  for (const [id, old] of waiting) if (same(old)) waiting.delete(id);
  if (card && !card.accepted && same(card.inv)) closeCard('gone');
}
/** El profe ha puesto o quitado «Hoy jugamos a esto» (docs/MAPA-JUEGOS.md §4): se cambia en el mapa, sin sacar a nadie de donde esté. */
function onFeatured({ featured }) {
  const { notices } = store.get('meta') ?? {};
  if (notices?.gamesMenu && Array.isArray(featured)) store.patch('meta', { notices: { ...notices, gamesMenu: { ...notices.gamesMenu, featured } } });
}

function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id)) return;
  seen.add(inv.id);
  if (seen.size > 200) seen.delete(seen.values().next().value);
  // ya estoy en esa sala (acepté desde otra pestaña): nada que enseñar
  if (rc.room?.code === inv.code) return;
  dropOld(inv);
  waiting.set(inv.id, inv);
  pump();
}

const PERMISSION_TEXT = {
  off: 'Un adulto ha apagado el juego online. ¡Puedes seguir jugando a todo lo demás!',
  'private-only': 'Un adulto ha cambiado el juego online: ahora solo puedes jugar en salas con código.',
  all: '¡Un adulto ha activado el juego online completo!',
};

function onPermission({ to }) {
  if (!session.authed) return;
  toast(PERMISSION_TEXT[to] ?? 'Un adulto ha cambiado los permisos del juego online.', { type: to === 'all' ? 'success' : 'info', icon: 'adultos', id: 'online-permiso', duration: 7000 });
  session.refresh();
  if (to === 'off') { waiting.clear(); closeCard('off'); }
}

// Cuenta de profe activada o desactivada en la Zona de adultos (quizá en otra pestaña): /api/me al día, sin aviso
// (la propia zona de adultos ya confirma el cambio).
function onTeacher() {
  if (session.authed) session.refresh();
}

function onNotAllowed() {
  toast(PERMISSION_TEXT[rc.session?.onlinePermission] ?? PERMISSION_TEXT.off, { type: 'info', icon: 'adultos', id: 'online-permiso', duration: 7000 });
}

/* ---------- deberes nuevos ---------- */
let newHomework = [];            // avisos por enseñar
let closeHomework = null;        // el aviso que está en pantalla: sobra en «Mis clases» y en mitad de una partida
function onHomework(m) {
  if (!session.authed || session.me?.isTeacher) return;
  newHomework.push(m);
  session.refresh();             // notices.homeworkPending → globo del menú y tarjeta del inicio
  tellHomework();
}
function tellHomework() {
  if (!newHomework.length || busyPlaying() || !session.authed) return;
  const list = newHomework, last = list.at(-1); newHomework = [];
  closeHomework = toast(list.length === 1 ? `Tienes deberes nuevos de ${last.groupName}: «${last.title}».` : `Tienes ${list.length} deberes nuevos.`, {
    type: 'info', icon: 'mochila', id: 'deberes', sound: 'notify', duration: 9000,
    action: ['/mis-clases', '/deberes'].includes(router.current?.path) ? undefined : { label: 'Verlos', onClick: () => router.navigate('/mis-clases') },
  });
}

/* ---------- panel del profe ---------- */
let refreshTimer = 0;
function onControlChanged(m) {
  control.set(m.control);
  packsChanged();
  if (!session.authed) return;
  // Los avisos (ruleta, reto, repaso) también cambian. Con un respiro al azar: el aviso les llega a todos a la vez.
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => session.refresh(), 400 + Math.random() * 1600);
}

/** En mitad de una partida se espera a que acabe. */
function tellSounds() {
  if (rc.connected && soundsWanted() && ws.saidSounds === 0 && !busyPlaying()) rc.reconnect().catch(() => {});
}

export function initOnlineGlobal() {
  if (started) return;
  started = true;
  installNavBadges();
  initGifts();
  initGuideNews();
  initEmoteNews();
  initClan();
  // socket abierto toda la visita mientras haya sesión real
  store.subscribe('me', (me, prev) => {
    if (me && !me.mock && (!prev || prev.id !== me.id || rc.status === 'idle' || rc.status === 'closed')) rc.connect().catch(() => {});
    if (!me) { waiting.clear(); newHomework = []; closeCard('logout'); }
  }, { immediate: true });
  for (const [name, [type, free]] of Object.entries(PHASES)) rc.on(type, (m) => {
    if (free(m)) over.add(name); else over.delete(name);
    lookBusy();
  });
  onBusy(putBack);
  onBusy(() => closeHomework?.());
  router.onChange(lookBusy);
  rc.on('invite', onInvite);
  rc.on('homework_new', onHomework);
  rc.on('gift_new', giftArrived);
  rc.on('help_gift_new', giftArrived);
  rc.on('games_featured', onFeatured);
  rc.on('control_changed', onControlChanged);
  // al volver de un corte de red pudo perderse algún aviso
  rc.on('status', (status, prev) => { if (status === 'open' && prev === 'reconnecting' && session.authed) { session.refresh(); packsChanged(); } });
  rc.on('permission', onPermission);
  rc.on('teacher', onTeacher);
  rc.on('room_left', (m) => { if (m.reason === 'not_allowed') onNotAllowed(); });
  rc.on('queue', (m) => { if (m.status === 'left' && m.reason === 'not_allowed') onNotAllowed(); });
  rc.on('room', lookBusy);
  router.onChange(() => { if (['/mis-clases', '/deberes'].includes(router.current?.path) || busyPlaying()) closeHomework?.(); wait(600).then(() => { pump(); tellHomework(); tellSounds(); }); });
  settings.subscribe((all, changed) => { if ('questionSounds' in changed) tellSounds(); });
  // En pestañas con la versión anterior estos archivos no llegan a pedirse nunca: no conocen las pantallas de crucigramas.
  router.onChange(() => { if (router.current?.name === 'cruci-inicio') wait(700).then(() => import('/js/views/inicio/saludo.js')).then((m) => m.greetDay('cruci-inicio')).catch(() => {}); });
  import('/js/views/deberes/avisos.js').then((m) => m.initAssignmentNotices({ busyPlaying, onBusy })).catch(() => {});
  import('./cruci-global.js').then((m) => m.initCrosswordGlobal()).catch(() => {});
  import('./board-global.js').then((m) => m.initBoardGlobal()).catch(() => {});
  import('./clasicos-global.js').then((m) => m.initClassicsGlobal()).catch(() => {});
  import('./tournament-global.js').then((m) => m.initTournamentGlobal()).catch(() => {});
  import('./chess-tournament-global.js').then((m) => m.initChessTournamentGlobal()).catch(() => {});
}
