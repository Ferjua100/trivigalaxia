// TriviGalaxia — AVISOS GLOBALES DEL TORNEO DE AJEDREZ (docs/TORNEO-AJEDREZ.md §13): «¡Empieza la ronda 3!» con «Entrar» a la clase conectada al abrir
// el día (`ct_opened`), las invitaciones con amigos (`ct_invite`) y la vuelta a un torneo abierto, desde cualquier pantalla. Lo pone en marcha
// online/global.js, una vez, al lado de los demás, y con sus reglas: nunca en mitad de una partida ni de unos deberes (busyPlaying, onBusy).
// Pequeño: el cliente del torneo (chess-tournament-client.js) no se trae hasta que se entra; a entrar se va a su pantalla, que es quien pide el sitio.
// Una mesa de torneo (`batch`) no sale como «¡Tu partida sigue en marcha!»: sale el torneo (§7.1).
import { h, useCss, wait } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { sfx } from '/js/audio/sfx.js';
import { Button } from '/js/ui/button.js';
import { avatarEl } from '/js/art/index.js';
import { roomClient as rc } from './room-client.js';
import { busyPlaying, onBusy } from './global.js';
import { deTorneo, volver } from './vuelta.js';

const ROOM = '/ajedrez/torneo/:code', OPEN_MS = 10 * 60_000;
/** Donde ya se está con el torneo, o ya se ve cómo volver: sus pantallas, el menú del Ajedrez y Mis clases, que llevan su tarjeta. */
const THERE = /^\/(ajedrez(\/torneo\/.*)?|mis-clases.*)$/;
let started = false, card = null, poll = 0;      // card: { id, one, el, timer }
const seen = new Set(), waiting = new Map();     // avisos ya enseñados o descartados · id → aviso por enseñar: { id, code, title, text, face, until }

/** Qué empieza, con las palabras de la pizarra. */
function queEmpieza({ round = 0, stage = 'rounds' }) {
  if (stage === 'final') return '¡Empieza la Gran Final!';
  if (stage === 'semis') return '¡Empiezan las semifinales!';
  return round > 1 ? `¡Empieza la ronda ${round}!` : '¡Empieza el torneo de ajedrez!';      // `round`: la que empieza (la suma el servidor, una sola vez)
}
function closeCard() {
  if (!card) return;
  clearInterval(card.timer); card.el.remove(); card = null;
  setTimeout(pump, 250);
}
async function enter(one) {
  if (card) card.accepted = true;
  closeCard(); sfx.play('join');
  await router.navigate(ROOM, { params: { code: one.code } }).catch(() => {});
}
async function show(one) {
  await useCss('/css/views/online-global.css');
  if (card || busyPlaying() || !waiting.has(one.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
  waiting.delete(one.id);
  const total = Math.max(1000, one.until - Date.now()), left = h('b.onglobal-invite__left'), bar = h('i');
  const el = h('aside.onglobal-invite', { role: 'alertdialog', aria: { label: one.title } },
    h('span.onglobal-invite__avatar', avatarEl(one.face ?? 'lumi', { size: 56 })),
    h('div.onglobal-invite__text', h('strong', one.title), one.invite ? h('span', `${one.text} · caduca en `, left, ' s') : h('span', one.text)),
    h('div.onglobal-invite__actions',
      Button({ label: one.invite ? 'Unirme' : 'Entrar', icon: 'jugar', size: 'sm', sound: 'clickBig', dataset: { act: 'entrar' }, onClick: () => enter(one) }),
      Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', dataset: { act: 'ahora-no' }, onClick: () => closeCard() })),
    h('span.onglobal-invite__bar', { aria: { hidden: 'true' } }, bar));
  const tick = () => {
    const ms = one.until - Date.now();
    left.textContent = String(Math.max(0, Math.ceil(ms / 1000))); bar.style.transform = `scaleX(${Math.max(0, Math.min(1, ms / total)).toFixed(3)})`;
    if (ms <= 0 && card?.id === one.id) closeCard();
  };
  card = { id: one.id, one, el, timer: setInterval(tick, 250) };
  document.body.append(el); sfx.play('notify'); tick();
}
function pump() {
  for (const [id, one] of waiting) if (one.until - Date.now() <= 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  // quien ya está en la pantalla de ese torneo no necesita que le avisen
  for (const [id, one] of waiting) if (router.current?.path === `/ajedrez/torneo/${one.code}`) waiting.delete(id);
  if (!card && !busyPlaying() && session.authed && waiting.size) show(waiting.values().next().value).catch(() => {});      // sin red: se prueba otra vez al poco
}
/** Ha empezado una partida con la tarjeta puesta: se quita y, si al acabar aún vale, vuelve a salir. */
function putBack() { if (card && !card.accepted) { waiting.set(card.id, card.one); closeCard(); } }
function add(one) {
  if (!one.code || seen.has(one.id)) return;
  seen.add(one.id);
  // otro aviso del mismo torneo deja sin sentido el de antes
  for (const [id, old] of waiting) if (old.code === one.code) waiting.delete(id);
  if (card && !card.accepted && card.one.code === one.code) closeCard();
  waiting.set(one.id, one); pump();
}
function drop(code) {
  for (const [id, old] of waiting) if (!code || old.code === code) waiting.delete(id);
  if (card && (!code || card.one.code === code)) closeCard();
}

/** Con su torneo abierto y en otra pantalla: la banda de vuelta (online/vuelta.js). La pizarra no la lleva; quien lo lleva sin jugar vuelve a sus mandos. */
function offerBack(m) {
  const tour = m?.tour;
  if (!tour || ['dayend', 'ceremony'].includes(tour.phase) || (!m.you && !m.host)) { volver('chessTournament', null); return; }
  const waitingRoom = tour.phase === 'lobby', path = m.you ? ROOM : `${ROOM}/mandos`;
  volver('chessTournament', { code: tour.code, title: waitingRoom ? 'Sigues en el torneo de ajedrez' : '¡Tu torneo de ajedrez sigue en marcha!', text: waitingRoom ? 'Enseguida empieza.' : 'Tu sitio está guardado.', back: 'Volver al torneo', path: [path, { params: { code: tour.code } }], there: THERE });
}

/**
 * Al cargar en OTRA pantalla (cerró la pestaña, o recargó en el inicio) nadie le manda un `ct_state`: GET /api/me dice si tiene un torneo abierto
 * (notices.chessTournament), y si lo tiene sale la banda de vuelta. No se pide el sitio desde aquí (eso se lo quitaría a otra pestaña): lo pide la
 * pantalla del torneo al llegar.
 */
let told = false;
function askOpen() {
  const room = store.get('meta')?.notices?.chessTournament;
  if (told || !session.authed || !room?.code) return;
  told = true;
  if (room.role === 'board' || ['dayend', 'ceremony'].includes(room.phase)) return;
  offerBack({ tour: { code: room.code, phase: room.phase }, you: room.role === 'player' ? {} : null, host: room.role === 'host' ? {} : null });
}

export function initChessTournamentGlobal() {
  if (started) return;
  started = true;
  store.subscribe('meta', askOpen);
  askOpen();
  // quien lo abre es su docente: a él no hay que avisarle
  rc.on('ct_opened', (m) => { if (session.me?.role === 'teacher' || !m?.code) return; add({ id: `abre:${m.id ?? m.code}:${m.round ?? 0}:${m.stage ?? ''}`, code: m.code, title: queEmpieza(m), text: m.title ? `Torneo de ajedrez · ${m.title}` : 'Torneo de ajedrez', until: Date.now() + OPEN_MS }); });
  rc.on('ct_invite', (m) => { const from = m.from ?? {}; add({ id: `invita:${m.id}`, code: m.code, invite: true, title: `¡${from.username ?? 'Alguien'} te invita a jugar!`, text: 'Torneo de ajedrez', face: from.equipped?.avatar, until: Date.now() + Math.max(1000, rc.remaining(m.expiresAt)) }); });
  rc.on('ct_state', (m) => { told = true; drop(m.tour?.code); offerBack(m); });
  rc.on('ct_left', (m) => { told = true; drop(m?.code); offerBack(null); });
  rc.on('tb_session', (m) => { if (m.table?.batch) deTorneo(m.table.code); });
  rc.on('tb_room', (m) => { if (m.batch) deTorneo(m.code); });
  store.subscribe('me', (me) => { if (!me) { drop(); offerBack(null); } });
  onBusy(putBack);
  router.onChange(() => wait(700).then(pump));
}
