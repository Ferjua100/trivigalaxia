// Clásicos · VOLVER (docs/CLASICOS.md §2.6): cada pantalla vuelve siempre al mismo sitio, se llegue como se llegue, y sin dar vueltas en redondo.
//
//   volver(ctx, '/clasicos')               a esa pantalla. Si es de donde se venía, es el «atrás» del navegador; si no, ocupa el sitio de la de ahora.
//                                          Así, después de volver, el «atrás» del navegador no lleva otra vez a lo que se acaba de dejar
//   BackTo(ctx, '/clasicos', 'Texto')      el botón de arriba a la izquierda de los menús, con el nombre de a dónde va
//   invitaAlLlegar(code) · tocaInvitar(code)   que al abrirse esa sala salga la ventana de invitar · ¿toca? (una sola vez)
//   salaAparte(code) · aparte              se va a otra pantalla sin dejar la sala de espera: una banda lleva de vuelta hasta que se cierre o empiece · cuál es
import { Button } from '/js/ui/index.js';
import { router } from '/js/core/router.js';
import { tables } from '/js/online/tables-client.js';
import * as vuelta from '/js/online/vuelta.js';

/* ---------- de dónde se viene ---------- */
// El navegador no lo dice. Cada entrada de su historial lleva su lugar y la ruta desde la que se abrió (history.state: { k, from }, core/router.js), y aquí se
// apunta qué pantalla hay en cada una. Si no se sabe, no se usa el «atrás».
const paths = new Map();
const cameFrom = () => paths.get((history.state?.k ?? 0) - 1) ?? history.state?.from ?? null;

/* ---------- dos toques seguidos ---------- */
// El segundo llega con la pantalla nueva ya puesta, y se lo llevaría lo que hay en el mismo sitio (otro botón de volver, el perfil…): no cuenta. Ni el segundo Escape.
const SOON = 700, SEEN = 350, EDGE = 12;               // ms desde que se vuelve · ms desde que se ve la pantalla nueva · píxeles alrededor del botón
let going = false, until = -Infinity, spot = null;     // se está volviendo · hasta cuándo no cuenta otro · el sitio del último botón tocado
const inSpot = ({ clientX: x, clientY: y }) => !!spot && x > spot.left - EDGE && x < spot.right + EDGE && y > spot.top - EDGE && y < spot.bottom + EDGE;
function second(e) {
  const tap = e.type === 'click';
  if (tap ? !e.detail : e.key !== 'Escape') return;    // detail 0: con el teclado
  const when = Math.min(e.timeStamp, performance.now());      // cuándo se tocó: en un aparato lento se atiende bastante después
  if (when < until && (!tap || inSpot(e))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  if (tap) { spot = e.target.closest?.('button, a')?.getBoundingClientRect() ?? null; until = -Infinity; }      // tocar en otro sitio («Seguir jugando») acaba con la espera
}
window.addEventListener('click', second, true);
window.addEventListener('keydown', second, true);

function note() {
  const path = router.current?.path, k = path && history.state?.k;
  if (typeof k === 'number') paths.set(k, path);
  if (going) { going = false; until = Math.max(until, performance.now() + SEEN); }
}
router.onChange(note);
if (!router.coming) note();

export function volver(ctx, to) {
  if (going && (router.coming || performance.now() < until)) return undefined;      // `coming`: aún se está abriendo la pantalla a la que se vuelve
  going = true; until = performance.now() + SOON;
  return cameFrom() === to && history.length > 1 ? history.back() : ctx.navigate(to, { replace: true });
}

export const BackTo = (ctx, to, label, { ariaLabel = `Volver a ${label}`, ...o } = {}) => Button({
  label, icon: 'back', variant: 'secondary', size: 'sm', sound: 'back', class: 'cla-atras', ariaLabel, dataset: { act: 'volver' }, onClick: () => { volver(ctx, to); }, ...o,
});

/* ---------- «Invitar a un amigo» al crear la sala ---------- */
// No va en la dirección: al recargar saldría otra vez, y también a quien la copiara.
let asking = null;
export function invitaAlLlegar(code) { asking = code; }
export function tocaInvitar(code) {
  if (asking !== code) return false;
  asking = null;
  return true;
}

/* ---------- la sala, abierta mientras se hace otra cosa ---------- */
const BAND = 'classics-sala';
export let aparte = null;
let away = null;
/** Si la sala sigue en el historial, se vuelve a esa: con otra encima, al salir de ella el «atrás» abriría la de antes. */
function toRoom(code) {
  const path = `/clasicos/mesa/${code}`, k = history.state?.k ?? 0, at = cameFrom() === path ? k - 1 : Math.max(...[...paths].filter(([n, p]) => n < k && p === path).map(([n]) => n));
  if (Number.isFinite(at)) history.go(at - k); else router.navigate(path);
}
export function salaAparte(code) {
  away?.();
  let company = null;
  const show = (room) => {
    const n = (room?.people.length ?? 1) - 1;
    if (company === null || (n && !company)) vuelta.olvida(null);      // si antes dijo «Ahora no», al irse otra vez y cuando llega alguien también hace falta
    company = n > 0;
    vuelta.volver(BAND, { code, title: company ? '¡Ya hay alguien en tu sala!' : 'Tu sala sigue abierta', text: `El código es ${code}`, back: 'Volver a tu sala', path: ['/clasicos/mesa/:code', { params: { code } }], go: () => toRoom(code), there: /^\/clasicos\/mesa\// });
  };
  const off = tables.on('room', (room) => { if (room?.code === code && room.phase === 'lobby') show(room); else away?.(); });
  away = () => { off(); away = aparte = null; vuelta.volver(BAND, null); };
  aparte = code;
  if (tables.room?.code === code) show(tables.room); else tables.resume(code).catch(() => away?.());      // al recargar la página aún no se sabe quién hay
}
