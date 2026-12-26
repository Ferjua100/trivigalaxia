// TriviGalaxia — LOS DEBERES · los avisos (docs/DEBERES.md §16). Todos dentro del juego, uno por visita y nunca en mitad de una partida, una sala o
// unos deberes. Cuál toca lo decide el servidor (`notice` de GET /assignments/mine): aquí solo se enseña y se le dice que ya se ha visto. No pide nada
// por su cuenta al entrar: aprovecha lo que piden el recuadro y la agenda. Pasada la fecha no hay ningún aviso, y el mensaje del profe no salta:
// espera en el recuadro.
//
//   initAssignmentNotices({ busyPlaying, onBusy })      una vez, desde online/global.js

import { h } from '/js/core/dom.js';
import { api } from '/js/core/api.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { toast } from '/js/ui/toast.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { load, onLoaded } from './datos.js';
import { noticeText } from './textos.js';

let started = false, told = null, waiting = null, busy = () => false, close = null, asking = 0, news = false;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
/** En la agenda ya se ven: «hay nuevos» y «mañana toca» sobran. En el camino, ninguno. */
const place = () => { const path = router.current?.path ?? ''; return path === '/deberes/:id' ? 'path' : ['/deberes', '/mis-clases'].includes(path) ? 'agenda' : 'other'; };

function seen(notice) {
  told = session.me?.id;
  api.post('/assignments/mine/notice', { id: notice.id }).catch(() => { /* saldrá otro día */ });
}
function tell() {
  const notice = waiting;
  if (!notice || !session.authed || session.me?.isTeacher || told === session.me?.id || busy() || document.hidden) return;
  const where = place();
  if (where === 'path') return;
  waiting = null; seen(notice);
  // Ya se ve en la agenda o en el recuadro de Inicio: repetirlo encima solo tapa
  if (notice.kind !== 'globe' && (where === 'agenda' || document.querySelector('.dbr-recuadro:not([hidden])'))) return;
  const { text, go, later } = noticeText(notice, today());
  const to = notice.kind === 'tomorrow' || notice.count === 1 ? `/deberes/${notice.assignmentId}` : '/deberes';
  const message = later ? h('span', text, ' ', h('button.toast__action.dbr-aviso__luego', { type: 'button', 'on:click': () => close?.() }, 'Luego')) : text;
  close = toast(message, { type: notice.kind === 'globe' ? 'success' : 'info', icon: notice.kind === 'globe' ? 'estrella' : 'mochila', id: 'deberes', sound: 'notify', duration: 12_000, action: go ? { label: go, onClick: () => router.navigate(notice.assignmentId || to === '/deberes' ? to : '/deberes') } : undefined });
}

/** Han llegado deberes o un mensaje: a toda la clase a la vez, así que cada cual espera un poco antes de preguntar. */
function ask() {
  clearTimeout(asking);
  asking = setTimeout(() => {
    if (!session.authed || session.me?.isTeacher) return;
    if (busy()) { news = true; return; }
    news = false;
    session.refresh();
    load({ session, api, signal: undefined }).catch(() => {});
  }, Math.random() * 5000);
}

export function initAssignmentNotices({ busyPlaying, onBusy }) {
  if (started) return;
  started = true; busy = busyPlaying;
  onLoaded((data) => { waiting = data.notice ?? null; if (waiting) setTimeout(tell, 900); });
  rc.on('assignment_new', () => { told = null; ask(); });
  rc.on('assignment_feedback', ask);
  onBusy?.(() => close?.());       // una lección de ajedrez empieza con la pantalla ya puesta
  router.onChange(() => { if (busy() || place() !== 'other') close?.(); setTimeout(() => { if (news && !busy()) ask(); tell(); }, 700); });
}
