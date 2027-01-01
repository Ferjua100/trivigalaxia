// TriviGalaxia — vistas de respaldo del router: «en construcción», 404 simpática y error.
// Usan a Lumi (la mascota) si el arte está disponible; si no, un planeta de marcador.

import { h } from './dom.js';
import { ws } from './ws.js';
import { loadArt, safeArt } from './art.js';
import { session } from './session.js';
import { gameHome } from './games.js';
import { Button } from '../ui/button.js';
import { Panel } from '../ui/panel.js';
import { Placeholder } from '../ui/layout.js';

async function mascot(mood, size = 190) {
  await loadArt();
  const m = safeArt('createMascot', { size, mood });
  if (m?.el) return { el: m.el, destroy: () => m.destroy?.() };
  return { el: Placeholder({ shape: 'planet', size: '9rem', label: 'Lumi' }), destroy() {} };
}

function scene({ art, kicker, title, text, actions, extra }) {
  return h('section.view--center.fallback',
    h('div.fallback__art', art),
    h('div.fallback__body',
      kicker ? h('p.fallback__kicker', kicker) : null,
      h('h1.fallback__title', { tabindex: '-1' }, title),
      h('p.fallback__text', text),
      extra ?? null,
      h('div.fallback__actions', actions)));
}

const home = () => (session.authed ? gameHome() : '/');

/** Ruta registrada cuya vista aún no existe. */
export async function placeholderView(ctx) {
  const m = await mascot('think');
  ctx.setTitle(ctx.route.title ?? 'En construcción');
  const el = scene({
    art: m.el,
    kicker: 'Pantalla en construcción',
    title: ctx.route.title ?? 'Próximamente',
    text: 'Lumi todavía está montando esta parte de la galaxia. ¡Vuelve muy pronto!',
    // la ruta del archivo y el enlace al kit solo tienen sentido para quien desarrolla, nunca para un niño
    extra: session.isDev ? h('p.fallback__path', h('code', `#${ctx.path}`), ' → ', h('code', `/js/views/${ctx.route.name}.js`)) : null,
    actions: [
      Button({ label: 'Volver', icon: 'back', variant: 'secondary', sound: 'back', onClick: () => ctx.back(home()) }),
      session.isDev ? Button({ label: 'Kit de componentes', variant: 'ghost', onClick: () => ctx.navigate('/dev/kit') }) : null,
    ].filter(Boolean),
  });
  return { el, destroy: m.destroy };
}

/** 404: ruta desconocida. */
export async function notFoundView(ctx) {
  const m = await mascot('surprised');
  const el = scene({
    art: m.el,
    kicker: 'Planeta no encontrado',
    title: '¡Ups! Aquí solo hay polvo de estrellas',
    text: 'Esta ruta se ha perdido por el espacio. Vamos a llevarte de vuelta a un lugar conocido.',
    actions: [
      Button({ label: 'Ir al inicio', icon: 'aventura', size: 'lg', attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate(home(), { replace: true, transition: 'hyperspace' }) }),
      Button({ label: 'Volver atrás', variant: 'ghost', sound: 'back', onClick: () => ctx.back(home()) }),
    ],
  });
  return { el, destroy: m.destroy };
}

/**
 * Safari se acuerda de que un archivo de JavaScript falló y ya no lo vuelve a pedir: por mucho que se reintente, esa pantalla sigue
 * «Sin conexión» hasta que se recarga la página. Chrome y Firefox sí lo piden otra vez. Así que el primer reintento es normal, que no
 * pierde nada, y si vuelve a fallar con el servidor contestando, se recarga. Sola, solo una vez cada dos minutos y pantalla: si el
 * fallo es de verdad, no se queda recargando sin parar. Con el botón, siempre.
 */
const RELOAD_KEY = 'tg:recarga', RELOAD_EVERY = 120_000, STUCK_FOR = 60_000;
let lastModule = null;      // { path, at } de la última pantalla cuyos archivos no llegaron
function stuckModule(error, path) {
  if (!error?.isModule) return false;
  const again = lastModule?.path === path && Date.now() - lastModule.at < STUCK_FOR;
  lastModule = { path, at: Date.now() };
  return again;
}
function mayReload(path) {
  try {
    const was = JSON.parse(sessionStorage.getItem(RELOAD_KEY) ?? 'null');
    if (was?.path === path && Date.now() - was.at < RELOAD_EVERY) return false;
    sessionStorage.setItem(RELOAD_KEY, JSON.stringify({ path, at: Date.now() }));
    return true;
  } catch { return false; }      // sin dónde apuntarlo no se recarga sola: queda el botón
}

/** La vista falló al cargarse o al pintarse. */
export async function errorView(error, ctx) {
  const m = await mascot('sad-soft', 170);
  const offline = !navigator.onLine || !!error?.isNetwork;
  const slow = !!error?.isSlow, stuck = slow || stuckModule(error, ctx.path);      // slow: un archivo no contesta. Si llega, el router abre la pantalla
  const retry = () => ctx.navigate(ctx.path, { force: true, replace: true, query: ctx.query, transition: 'fade' });
  const el = scene({
    art: m.el,
    kicker: slow ? 'Un momento' : offline ? 'Sin conexión' : 'Algo ha fallado',
    title: slow ? 'Esta pantalla tarda en cargar' : offline ? 'No llegamos a la nave nodriza' : 'Esta pantalla se ha mareado',
    text: slow ? 'Internet va muy lento o se ha cortado. Espera un poco: si vuelve, se abre sola. Si no, pulsa «Reintentar».' : offline ? 'Puede que se haya ido Internet o que estemos actualizando el juego. En cuanto vuelva, seguimos solos.' : 'No es culpa tuya. Prueba otra vez y, si sigue igual, avisa a una persona adulta.',
    extra: !offline && error?.message ? Panel({ variant: 'sunk', pad: 'sm', class: 'fallback__detail' }, h('code', String(error.code ? `${error.code}: ` : '') + String(error.message).slice(0, 240))) : null,
    actions: [
      Button({ label: 'Reintentar', icon: 'recargar', attrs: { 'data-autofocus': '' }, onClick: stuck ? () => location.reload() : retry }),
      Button({ label: 'Ir al inicio', variant: 'ghost', onClick: () => ctx.navigate(home(), { replace: true }) }),
    ],
  });
  if (offline) {
    // reintento automático: al volver la red (evento del navegador, del cliente de la API o del WebSocket), al
    // volver a la pestaña y con un sondeo al servidor cada 3-5 s (puede haber una clase esperando)
    let busy = false, gap = slow ? 15_000 : stuck ? 300 : 3000, timer = 0;
    const probe = async () => {
      if (busy || ctx.signal.aborted) return;
      busy = true;
      try {
        const res = await fetch('/healthz', { cache: 'no-store', signal: ctx.signal });
        if (res.ok && !stuck) { retry(); return; }
        if (res.ok && mayReload(ctx.path)) { location.reload(); return; }
      } catch { /* sigue sin conexión */ } finally { busy = false; }
      if (!ctx.signal.aborted) { gap = 5000; clearTimeout(timer); timer = setTimeout(probe, gap); }
    };
    timer = setTimeout(probe, gap);
    ctx.onCleanup(() => clearTimeout(timer));
    ctx.on(window, 'online', probe);
    ctx.on(window, 'tg:online', probe);
    ctx.on(document, 'visibilitychange', () => { if (!document.hidden) probe(); });
    ctx.onCleanup(ws.onStatus((st) => { if (st === 'open') probe(); }));
  }
  return { el, destroy: m.destroy };
}
