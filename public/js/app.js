// TriviGalaxia — arranque del cliente.
// Orden: ajustes → tema → fondo estelar → rutas → sesión → router → cromo/música por ruta → service worker.

import { h } from './core/dom.js';
import { artIcon } from './ui/glyphs.js';
import { store, prefs } from './core/store.js';
import { api } from './core/api.js';
import { ws } from './core/ws.js';
import { keys } from './core/keys.js';
import { tts } from './core/tts.js';
import { settings } from './core/settings.js';
import { applyTheme } from './core/theme.js';
import { router } from './core/router.js';
import { registerRoutes } from './core/routes.js';
import { session } from './core/session.js';
import { MAP, backPath, blockedPath, blockedText, entryPath, forgetGame, noticesReady, setGame } from './core/games.js';
import { placeholderView, notFoundView, errorView } from './core/fallback.js';
import { audio } from './audio/engine.js';
import { sfx } from './audio/sfx.js';
import { music } from './audio/music.js';
import { starfield } from './fx/starfield.js';
import { particles } from './fx/particles.js';
import { hyperspace, shake, flash, floatText } from './fx/screen.js';
import { chrome } from './ui/chrome.js';
import { toast } from './ui/toast.js';
import { closeAllModals } from './ui/modal.js';
import { GAME_NAME } from '/shared/constants.js';

const $ = (id) => document.getElementById(id);
let lastSessionTry = 0;

/* ---------- 0. direcciones sin «#» ---------- */
// En el aula se dicta «dominio/unirse/CÓDIGO» sin almohadilla: el servidor sirve index.html en esas rutas y aquí se
// pasan al router por hash (que es el que manda), conservando el código.
{
  const p = location.pathname.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  if (p && p !== '/index.html' && (!location.hash || location.hash === '#' || location.hash === '#/')) {
    history.replaceState(null, '', '/' + location.search + '#' + p);
  }
}

/* ---------- 1. ajustes, tema y fondo ---------- */
settings.init();
applyTheme('galaxia');
starfield.start($('bg-canvas'));

/* ---------- 2. router ---------- */
registerRoutes(router);
router.configure({
  isAuthed: () => session.authed,
  guestHome: '/',
  userHome: entryPath,          // con la sesión puesta y sin dirección concreta: a elegir juego (docs/CRUCIGRAMAS.md §6.8)
  fallback: backPath,
  // un juego apagado por el profe (o que este servidor no tiene) no se abre: aviso y al inicio del Trivial
  async detour(route) {
    if (!blockedPath(route)) return null;
    if (!noticesReady()) await session.refresh();   // recién entrado aún no se sabe qué juegos hay
    const to = blockedPath(route);
    if (to) toast(blockedText(route.game), { type: 'info', id: 'juego-apagado', duration: 6000 });
    return to;
  },
  defaultTransition: 'pop',
  placeholder: () => placeholderView,
  notFound: () => notFoundView,
  errorView,
  isDev: () => session.isDev,
  // el servidor no contestó al arrancar: no sabemos si hay sesión → «Sin conexión» con reintento (nunca la portada)
  authUnknown: () => session.unknown,
  resolveAuth: () => {
    if (!session.unknown || Date.now() - lastSessionTry < 2000) return null;
    lastSessionTry = Date.now();
    return session.load({ timeout: 20000 });   // al reintentar, más paciencia: puede que el servidor solo vaya lento
  },
  // todo lo que una vista necesita, en ctx (además de params, query, navigate, store, api, ws...)
  extendCtx(ctx) {
    Object.assign(ctx, { session, settings, prefs, sfx, music, tts, particles, chrome, fx: { shake, flash, floatText, hyperspace, particles, starfield } });
  },
});

// transición «salto al hiperespacio»: las estrellas se estiran, destello, y aparece la pantalla nueva
router.setTransition('hyperspace', async ({ outEl, swap }) => {
  sfx.play('hyperspace');
  const hs = hyperspace({ duration: 900 });
  outEl?.animate?.([{ opacity: 0, transform: 'scale(1.12)' }], { duration: 380, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' });
  await hs.peak;
  const inEl = swap();
  inEl.animate?.([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'backwards' });
  await hs.done;
});

/* ---------- 3. reacciones globales ---------- */
let wantedMusic = null;
function applyMusic(name) {
  if (name === false || name === undefined) return;          // la vista decide
  wantedMusic = name;
  if (!audio.unlocked) return;                               // sonará tras el primer gesto
  if (name === null) music.stop(); else if (music.current !== name) music.play(name);
}
audio.onUnlock(() => { if (wantedMusic && music.current !== wantedMusic) music.play(wantedMusic, { fade: 1.6 }); });

// anuncio discreto para lectores de pantalla en cada cambio de pantalla
const announcer = h('div.sr-only', { id: 'route-announcer', role: 'status', aria: { live: 'polite', atomic: 'true' } });
document.body.appendChild(announcer);

/** Ha entrado en un juego: el servidor lo recuerda como el último y le quita lo de «Nuevo» (docs/MAPA-JUEGOS.md §5). Si falla, da igual. */
const CLASSROOM = /^\/(mis-clases|pizarra|clase)\b/;      // cosas del profe que van en el menú del Trivial: no es jugar
function noteVisit({ path, route: { game } }) {
  const { notices } = store.get('meta') ?? {}, menu = notices?.gamesMenu;
  if (!game || !menu || CLASSROOM.test(path) || (menu.last === game && !menu.fresh.includes(game))) return;
  store.patch('meta', { notices: { ...notices, gamesMenu: { ...menu, last: game, fresh: menu.fresh.filter((id) => id !== game) } } });
  api.post('/games-menu/visit', { gameId: game }).catch(() => {});
}

router.onChange((info) => {
  closeAllModals();
  if (session.authed) { setGame(info.name === 'juegos' ? MAP.id : info.route.game, { played: !CLASSROOM.test(info.path) }); noteVisit(info); }   // antes que el menú, que es el de ese juego
  chrome.apply(info.route);
  document.documentElement.dataset.route = info.name ?? '';
  applyMusic(info.route.music);
  announcer.textContent = '';
  setTimeout(() => { announcer.textContent = document.title.replace(` · ${GAME_NAME}`, ''); }, 120);
});

// en un panel táctil el dedo resbala al apretar: con 5 píxeles el navegador se ponía a arrastrar el enlace (o la imagen) y el clic se perdía
document.addEventListener('dragstart', (ev) => { if (ev.target.closest?.('a[href], img')) ev.preventDefault(); });

// la sesión caducó (cualquier 401 de la API): a la portada, sin dramas
window.addEventListener('tg:unauthorized', () => {
  if (!session.authed || session.mocked) return;
  session.setMe(null);
  ws.close();
  toast('Tu sesión se ha cerrado. ¡Entra otra vez para seguir jugando!', { type: 'warn', id: 'sesion', duration: 6000 });
  router.navigate('/', { replace: true });
});

// al cambiar entre jugador e invitado, las guardas se reevalúan en la ruta actual
store.subscribe('me', (me, prev) => {
  if (!!me === !!prev || !router.current) return;
  const auth = router.current.route?.auth;
  // recién entrado, los avisos aún no han llegado: `#/juegos` los pide y, si solo hay un juego, sigue hasta su inicio
  if ((auth === 'user' && !me) || (auth === 'guest' && me)) router.navigate(me ? (noticesReady() ? entryPath() : '/juegos') : '/', { replace: true });
  else chrome.apply(router.current.route);
});

// el profe apaga un juego con alguien dentro: aviso y al inicio del Trivial. Lo que está en marcha se termina (core/games.js)
store.subscribe('me', (me) => { if (!me) forgetGame(); });
store.subscribe('meta', () => {
  const route = router.current?.route;
  const to = session.authed && noticesReady() ? blockedPath(route) : null;
  if (!to) return;
  toast(blockedText(route.game), { type: 'info', id: 'juego-apagado', duration: 6000 });
  router.navigate(to, { replace: true });
});

// rato de juego para el aviso de descanso (SPEC §6 y §10): empieza a contar en cuanto hay sesión (arranque, entrar o
// registrarse) y en cualquier pantalla, también en el online. trackPlay es idempotente; el módulo se carga al hacer falta.
let playUid = null;
store.subscribe('me', (me) => {
  if (!me?.id || me.id === playUid) return;
  playUid = me.id;
  import('./views/inicio/descanso.js').then((m) => m.trackPlay(me.id)).catch(() => { playUid = null; });
}, { immediate: true });

// aviso de «sin conexión»
let netBanner = null;
function showOffline(off) {
  if (off && !netBanner) {
    netBanner = h('div.net-banner', { role: 'status' }, artIcon('sin-conexion'), ws.restarting ? 'Estamos actualizando el juego. Volvemos enseguida.' : 'Sin conexión. Reintentando…');
    document.body.appendChild(netBanner);
  } else if (!off && netBanner) {
    netBanner.remove(); netBanner = null;
    toast.success('¡Conexión recuperada!', { id: 'red', duration: 2200 });
  }
}
window.addEventListener('tg:offline', () => showOffline(true));
window.addEventListener('tg:online', () => showOffline(false));
if (navigator.onLine === false) showOffline(true);
// el WebSocket reconectado es la mejor prueba de que el servidor ha vuelto
ws.onStatus((st) => { if (st === 'open' && store.get('online') === false) api.probe(); });

window.addEventListener('tg:rate-limited', () => toast.warn('¡Vas muy deprisa! Espera un momentito.', { id: 'prisa' }));

/* ---------- 4. service worker ---------- */
async function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const off = new URLSearchParams(location.search).get('sw') === 'off';
  if (off) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
    if (window.caches) for (const n of await caches.keys()) await caches.delete(n);
    // la página actual seguía controlada por el SW viejo: una recarga y queda limpia de verdad
    if (navigator.serviceWorker.controller) location.reload();
    return;
  }
  // primera visita: lo descargado hasta que el service worker toma el mando no ha pasado por él; se le dice qué tiene que guardar
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(() => {
      navigator.serviceWorker.controller?.postMessage({ keep: performance.getEntriesByType('resource').map((entry) => entry.name) });
    }, 1500), { once: true });
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    // comprobar si hay versión nueva al volver a la pestaña (como mucho cada 10 min)
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - last > 600000) { last = Date.now(); reg.update().catch(() => {}); }
    });
  } catch (e) { console.info('[sw] no registrado:', e?.message ?? e); }
}

/* ---------- 5. ¡despegue! ---------- */
async function boot() {
  const bootEl = $('boot');
  try {
    lastSessionTry = Date.now();
    await Promise.all([session.load(), chrome.init({ navigate: (to) => router.navigate(to) })]);
  } catch (e) { console.error('[arranque]', e); }
  router.start($('view'));
  // el telón se retira cuando la primera pantalla ya está puesta
  const done = () => { bootEl?.classList.add('is-done'); setTimeout(() => bootEl?.remove(), 600); };
  const off = router.onChange(() => { off(); requestAnimationFrame(done); });
  setTimeout(done, 4000);
  if (document.readyState === 'complete') setupServiceWorker(); else window.addEventListener('load', setupServiceWorker, { once: true });
}

// para depurar desde la consola y para las pruebas automáticas
window.TG = { router, store, prefs, api, ws, keys, tts, settings, session, audio, sfx, music, starfield, particles, chrome, toast, fx: { shake, flash, floatText, hyperspace } };

boot();
import('./online/global.js').then((m) => m.initOnlineGlobal()).catch((e) => console.info('[online] avisos globales no cargados:', e?.message ?? e));   // invitaciones y control parental en cualquier pantalla
