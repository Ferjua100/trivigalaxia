// TriviGalaxia — «¡Tu partida sigue en marcha!»: la banda que lleva de vuelta a una mesa de Clásicos o a un torneo empezados, en cualquier pantalla.
// Una sola para todos los juegos: nadie está sentado en dos sitios a la vez. Dicen qué enseñar clasicos-global.js y tournament-global.js.
//
//   volver('classics', { code, title, text, path, there })   hay un sitio guardado · path: argumentos de navigate() · there: rutas que ya lo cuentan · back: cómo se llama su botón · go: cómo se va, si no es con navigate()
//   volver('classics', null)                                 ya no lo hay
//   olvida(code)                                             ha salido de esa partida sin conexión: el servidor aún no lo sabe, y no se le ofrece volver
//   deTorneo(code)                                           esa mesa es de un torneo de ajedrez (`batch`): no sale como «Tu partida sigue en marcha»; sale el torneo (docs/TORNEO-AJEDREZ.md §7.1)
//   yaDicho(code)                                            lo cuenta ya esta pantalla («Seguir jugando», en el mapa): la banda sobra. null al salir de ella
import { h, useCss } from '/js/core/dom.js';
import { router } from '/js/core/router.js';
import { session } from '/js/core/session.js';
import { Button } from '/js/ui/button.js';
import { busyPlaying } from './global.js';

const places = new Map();                                    // juego → lo que ha dicho
let band = null, shown = null, hushed = null, here = null, watching = false, size = null;      // hushed: el código cuya banda ya se ha cerrado
const batch = new Set();                                     // mesas de torneo: a ellas se vuelve por el torneo

const pick = () => (!session.authed || busyPlaying(false) ? null : [...places.values()].find(({ code, there }) => code !== hushed && code !== here && !batch.has(code) && !there?.test(router.current?.path ?? '')) ?? null);
function hide() { size?.disconnect(); band?.remove(); band = shown = null; document.documentElement.style.removeProperty('--vuelta'); delete document.documentElement.dataset.vuelta; }
async function paint() {
  if (!pick()) { hide(); return; }
  await useCss('/css/views/online-global.css');
  const place = pick(), key = place && `${place.code}|${place.title}`;
  if (key === shown) return;
  hide();
  if (!place) return;
  shown = key;
  band = h('aside.onglobal-mesa', { role: 'status' }, h('span', h('b', place.title), h('small', place.text)),
    Button({ label: 'Volver', ariaLabel: place.back ?? 'Volver a la partida', icon: 'jugar', size: 'sm', dataset: { act: 'volver-partida' }, onClick: () => (place.go ? place.go() : router.navigate(...place.path)) }),
    Button({ label: 'Ahora no', size: 'sm', variant: 'ghost', onClick: () => { hushed = place.code; paint(); } }));
  document.body.append(band);
  // la página deja debajo el sitio que ocupa: así siempre se puede bajar hasta su último botón
  const root = document.documentElement, one = band, measure = () => root.style.setProperty('--vuelta', `${Math.ceil(one.offsetHeight)}px`);
  root.dataset.vuelta = ''; measure();
  size = new ResizeObserver(measure); size.observe(one);
}

export function olvida(code) { hushed = code; paint(); }
export function yaDicho(code) { if (code !== here) { here = code; paint(); } }
export function deTorneo(code) { if (!code || batch.has(code)) return; if (batch.size > 40) batch.clear(); batch.add(code); paint(); }
export function volver(game, place) {
  if (!watching) { watching = true; router.onChange(paint); }
  if (place) places.set(game, place); else places.delete(game);
  paint();
}
