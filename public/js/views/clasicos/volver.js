// Clásicos · VOLVER (docs/CLASICOS.md §2.6): cada pantalla vuelve siempre al mismo sitio, se llegue como se llegue, y sin dar vueltas en redondo.
//
//   volver(ctx, '/clasicos')               a esa pantalla. Si es de donde se venía, es el «atrás» del navegador; si no, ocupa el sitio de la de ahora.
//                                          Así, después de volver, el «atrás» del navegador no lleva otra vez a lo que se acaba de dejar
//   BackTo(ctx, '/clasicos', 'Texto')      el botón de arriba a la izquierda de los menús, con el nombre de a dónde va
//   salaAparte(code)                       se va a otra pantalla sin dejar la sala de espera: una banda lleva de vuelta hasta que se cierre o empiece
import { Button } from '/js/ui/index.js';
import { router } from '/js/core/router.js';
import { tables } from '/js/online/tables-client.js';
import * as vuelta from '/js/online/vuelta.js';

/* ---------- de dónde se viene ---------- */
// El navegador no lo dice. Cada entrada de su historial lleva su lugar (history.state.k, core/router.js): aquí se apunta qué pantalla hay en cada una.
// Lo que no se ha visto pasar, no se sabe, y entonces no se usa el «atrás».
const paths = new Map();
let moved = -Infinity;
function note() {
  const path = router.current?.path, k = path && history.state?.k;
  if (typeof k !== 'number') return;
  paths.set(k, path); moved = -Infinity;
}
router.onChange(note);
if (!router.coming) note();

const cameFrom = () => paths.get((history.state?.k ?? 0) - 1) ?? null;
export function volver(ctx, to) {
  if (performance.now() - moved < 700) return undefined;      // dos toques seguidos: con el «atrás» del navegador se saldría de más
  if (cameFrom() !== to) return ctx.navigate(to, { replace: true });
  moved = performance.now();
  return router.back(to);
}

export const BackTo = (ctx, to, label, { ariaLabel = `Volver a ${label}`, ...o } = {}) => Button({
  label, icon: 'back', variant: 'secondary', size: 'sm', sound: 'back', class: 'cla-atras', ariaLabel, dataset: { act: 'volver' }, onClick: () => { volver(ctx, to); }, ...o,
});

/* ---------- la sala, abierta mientras se hace otra cosa ---------- */
const BAND = 'classics-sala';
let away = null;
export function salaAparte(code) {
  away?.(); vuelta.olvida(null);          // si antes dijo «Ahora no», esta vez también hace falta
  const show = (room) => {
    const n = (room?.people.length ?? 1) - 1;
    vuelta.volver(BAND, { code, title: n > 0 ? '¡Ya hay alguien en tu sala!' : 'Tu sala sigue abierta', text: `El código es ${code}`, path: ['/clasicos/mesa/:code', { params: { code } }], there: /^\/clasicos\/mesa\// });
  };
  const off = tables.on('room', (room) => { if (room?.code === code && room.phase === 'lobby') show(room); else away?.(); });
  away = () => { off(); away = null; vuelta.volver(BAND, null); };
  show(tables.room);
}
