// TriviGalaxia — avisos GLOBALES de «Clásicos»: invitaciones de amigos, «¡Tu partida sigue en marcha!» (docs/CLASICOS.md §2.2 y §7) y «Tu mesa», la que reparte el profe (docs/DIBUJA.md §14.3). Lo carga una vez
// online/global.js y va en cada arranque: es pequeño, y el cliente de las mesas no se trae hasta que hace falta. Nunca en mitad de una partida.
import { h, useCss, wait } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { store } from '/js/core/store.js';
import { sfx } from '/js/audio/sfx.js';
import { toast } from '/js/ui/toast.js';
import { Button } from '/js/ui/button.js';
import { avatarEl } from '/js/art/index.js';
import { api } from '/js/core/api.js';
import { ws } from '/js/core/ws.js';
import { roomClient as rc } from './room-client.js';
import { busyPlaying, onBusy } from './global.js';
import { volver } from './vuelta.js';

const TABLE = '/clasicos/mesa/:code';
const client = () => import('./tables-client.js').then((m) => m.tables);
let started = false, card = null, poll = 0;      // card: { id, inv, el, timer }
const seen = new Set(), waiting = new Map();     // invitaciones ya enseñadas · id → invitación por enseñar

/* ---------- invitaciones ---------- */
function closeCard(no) {
  if (!card) return;
  clearInterval(card.timer); card.el.remove();
  if (no) client().then((tables) => tables.replyInvite(no, false)).catch(() => {});
  card = null; setTimeout(pump, 250);
}
async function accept(inv) {
  if (card) card.accepted = true;
  let tables = null;
  try {
    tables = await client();
    const room = await tables.replyInvite(inv.id, true);
    closeCard(); sfx.play('join');
    // la búsqueda o la sala que se deja no se queda detrás: con el «atrás» se abriría otra vez
    await router.navigate(TABLE, { params: { code: room.code }, replace: /^clasicos-(cola|sala)$/.test(router.current?.name) });
  } catch (e) {
    closeCard();
    if (tables?.room?.people.some((p) => p.name === inv.from?.username)) return;      // los dos han dicho que sí a la vez, y ya están juntos
    toast.error(['invite_expired', 'room_not_found'].includes(e?.code) ? 'Esa invitación ya no vale. ¡Pide otra!' : e?.code === 'room_full' ? 'La sala ya está llena. ¡Otra vez será!' : (e?.message ?? 'No se ha podido entrar en la sala.'), { id: 'invitacion' });
  }
}
async function show(inv) {
  const [{ CLASSIC_GAMES }] = await Promise.all([import('/shared/clasicos/online.js'), useCss('/css/views/online-global.css')]);      // el nombre del juego, solo cuando hay una
  if (card || busyPlaying() || !waiting.has(inv.id) || document.querySelector('.onglobal-invite')) return;      // si hay una de las otras a la vista, espera su turno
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
  card = { id: inv.id, inv, el, timer: setInterval(tick, 250) };
  document.body.append(el); sfx.play('notify'); tick();
}
function pump() {
  for (const [id, inv] of waiting) if (rc.remaining(inv.expiresAt) <= 1500) waiting.delete(id);
  if (!waiting.size) { clearInterval(poll); poll = 0; return; }
  poll ||= setInterval(pump, 1500);
  if (!card && !busyPlaying() && session.authed) show(waiting.values().next().value).catch(() => {});      // sin red: se prueba otra vez al poco
}
/** Ha empezado una partida con la tarjeta puesta: se quita y, si al acabar aún vale, vuelve a salir. */
function putBack() { if (card && !card.accepted) { waiting.set(card.id, card.inv); closeCard(); } }
/** Volver a invitar a la misma sala anula la invitación de antes: se quita, esté esperando o a la vista, para que «Unirme» no falle. */
function dropOld({ code, from }) {
  const same = (old) => old.code === code && old.from?.id === from?.id;
  for (const [id, old] of waiting) if (same(old)) waiting.delete(id);
  if (card && !card.accepted && same(card.inv)) closeCard();
}
function onInvite(inv) {
  if (!inv?.id || seen.has(inv.id)) return;
  seen.add(inv.id); dropOld(inv); waiting.set(inv.id, inv); pump();
}

/* ---------- «¡Tu partida sigue en marcha!» ---------- */
let table = null;
const KEPT = { cards: 'Te guardamos el sitio y las cartas.', chess: 'Te guardamos el sitio.', draw: 'Te guardamos el sitio y el dibujo.' };
/** Donde ya se cuenta o sobra: los menús de Clásicos y del ajedrez, la mesa y mientras se busca gente (al encontrarla se va a la mesa). */
const THERE = /^\/(clasicos(\/mesa\/.*|\/[^/]+\/rapida)?|ajedrez)$/;
function setTable(t) {
  table = t && ['playing', 'paused'].includes(t.phase ?? 'playing') && t.you?.seat !== null ? t.code : null;
  volver('classics', table && { code: table, title: '¡Tu partida sigue en marcha!', text: KEPT[t.game] ?? KEPT.cards, path: [TABLE, { params: { code: table } }], there: THERE });
}

/* ---------- la sala de espera que se quedó abierta ---------- */
/** Al recargar la página, o al volver a la web, el servidor le sienta otra vez en ella sin que se le pida: la banda lleva de vuelta. */
async function setAside(code) {
  if ((router.coming ?? router.current)?.name === 'clasicos-sala') return;
  const { aparte, salaAparte } = await import('/js/views/clasicos/volver.js');
  if (aparte !== code) salaAparte(code);
}

/* ---------- «Tu mesa»: el profe ha repartido la clase ---------- */
// Una banda en cualquier pantalla. Con una partida a medias espera a que acabe; se quita al entrar o si esa mesa se cierra, y eso lo sabe el servidor: aquí se le pregunta.
const LOOK = 15_000;
let called = null, mesa = null, looking = 0, last = null;      // called: { code, sign } · mesa: la banda · last: la última sala en la que ha estado
const atTable = (code) => (router.coming?.path ?? router.current?.path) === `/clasicos/mesa/${code}`;
/** Jugando de verdad: en la espera de otra mesa, o en la suya ya cerrada, sí se le dice. */
const playing = () => busyPlaying() && !((router.coming ?? router.current)?.name === 'clasicos-sala' && (!last || last.phase === 'lobby'));
function hideMesa() { mesa?.remove(); mesa = null; clearInterval(looking); looking = 0; }
function setCalled(next) { if (next?.code !== called?.code) hideMesa(); called = next ?? null; if (called) showMesa().catch(() => {}); }
/** ¿Sigue siendo la suya? Si el profe la ha cambiado, la nueva; sin red, se queda la que había. */
async function askMine() {
  const before = called, mine = await api.get('/draw', { silent401: true }).then((r) => r.groups.map((g) => g.mine).find(Boolean) ?? null, () => before);
  if (called === before && mine?.code !== before?.code) setCalled(mine);
}
async function showMesa() {
  if (!called || mesa || playing() || !session.authed || atTable(called.code)) return;
  const [{ tuMesaEl }, { SIGNS }] = await Promise.all([import('/js/views/dibuja/fuera.js'), import('/shared/clasicos/dibuja/opciones.js'), useCss('/css/views/dibuja-fuera.css'), useCss('/css/views/dibuja-arte.css')]);
  if (!called || mesa || playing() || atTable(called.code)) return;      // mientras se traía puede haber empezado algo
  const { code, sign } = called;
  mesa = tuMesaEl({ icon: SIGNS[sign] ? sign : 'juegos', name: SIGNS[sign] ?? code, onGo: () => { hideMesa(); router.navigate(TABLE, { params: { code }, replace: /^clasicos-(cola|sala)$/.test(router.current?.name) }); } });
  document.body.append(mesa); sfx.play('notify');
  looking = setInterval(askMine, LOOK);
}
/** Al cambiar de pantalla y al acabar otra partida: se pregunta antes de volver a enseñarla, por si ya no está. */
async function mesaAgain() {
  if (!called) return;
  if (atTable(called.code) || playing()) { hideMesa(); return; }
  if (!mesa) { await askMine(); await showMesa(); }
}

export function initClassicsGlobal() {
  if (started) return;
  started = true;
  rc.on('tb_invite', (m) => onInvite(m.invite));
  rc.on('tb_session', (m) => {
    setTable(m.table);
    if (m.called) setCalled(m.called); else if (!m.table) setCalled(null);
    if (m.table?.mine && m.table.phase === 'lobby') setAside(m.table.code).catch(() => {});      // si el sitio lo lleva otra pestaña, no: se lo quitaría
    if (m.canRooms === false || m.on === false) { waiting.clear(); closeCard(); return; }      // se ha apagado: las que quedaran ya no valen
    for (const inv of m.invites ?? []) onInvite(inv);
  });
  rc.on('tb_called', (m) => setCalled(m.called));
  rc.on('tb_room', (m) => {
    const { code, phase, you, draw } = m, was = last?.phase; last = { phase, batch: draw?.batch === true, seated: you?.seat != null };
    if (code === called?.code && last.seated) setCalled(null); else if (playing()) hideMesa(); else if (called && phase === 'finished' && was !== 'finished') wait(2500).then(mesaAgain);
  });
  rc.on('tb_room', (m) => { setTable(m); if (!m.rid && m.phase === 'lobby' && m.you?.seat != null) setAside(m.code).catch(() => {}); });
  // si ha salido él de la espera de su mesa, el sitio sigue siendo suyo y se le vuelve a ofrecer
  rc.on('tb_left', () => { setTable(null); const back = last?.batch && last.seated && last.phase === 'lobby'; last = null; if (called || back) wait(400).then(askMine).then(mesaAgain); });
  store.subscribe('me', (me) => { if (!me) { waiting.clear(); closeCard(); setTable(null); setCalled(null); } });
  store.subscribe('meta', (meta) => { const t = meta?.notices?.classics?.table; if (t && !table && !rc.connected) setTable(t); });
  router.onChange(() => { if (called && atTable(called.code)) hideMesa(); wait(700).then(pump).then(mesaAgain); });
  onBusy(putBack); onBusy(() => { if (playing()) hideMesa(); });
  if (rc.connected) ws.send('tb_session_get', {}, { queue: false });      // lo que se dijera antes de cargar esto no se oyó
}
