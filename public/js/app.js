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

const $ = (id) => document.getElementById(id);

/* ---------- 1. ajustes, tema y fondo ---------- */
settings.init();
applyTheme('galaxia');
starfield.start($('bg-canvas'));

/* ---------- 2. router ---------- */
registerRoutes(router);
router.configure({
  isAuthed: () => session.authed,
  guestHome: '/',
  userHome: '/inicio',
  defaultTransition: 'pop',
  placeholder: () => placeholderView,
  notFound: () => notFoundView,
  errorView,
  // todo lo que una vista necesita, en ctx (además de params, query, navigate, store, api, ws...)
  extendCtx(ctx) {
    Object.assign(ctx, { session, settings, prefs, sfx, music, tts, particles, chrome, fx: { shake, flash, floatText, hyperspace, particles, starfield } });
  },
});

// transición «salto al hiperespacio»: las estrellas se estiran, destello, y aparece la pantalla nueva
router.setTransition('hyperspace', async ({ outEl, swap }) => {
  sfx.play('hyperspace');
  const hs = hyperspace({ duration: 900 });
  outEl?.animate?.([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.12)' }], { duration: 380, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' });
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

router.onChange((info) => {
  closeAllModals();
  chrome.apply(info.route);
  document.documentElement.dataset.route = info.name ?? '';
  applyMusic(info.route.music);
  announcer.textContent = '';
  setTimeout(() => { announcer.textContent = document.title.replace(/ · TriviGalaxia$/, ''); }, 120);
});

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
  if ((auth === 'user' && !me) || (auth === 'guest' && me)) router.navigate(me ? '/inicio' : '/', { replace: true });
  else chrome.apply(router.current.route);
});

// aviso de «sin conexión»
let netBanner = null;
function showOffline(off) {
  if (off && !netBanner) {
    netBanner = h('div.net-banner', { role: 'status' }, artIcon('sin-conexion'), 'Sin conexión. Reintentando…');
    document.body.appendChild(netBanner);
  } else if (!off && netBanner) {
    netBanner.remove(); netBanner = null;
    toast.success('¡Conexión recuperada!', { id: 'red', duration: 2200 });
  }
}
window.addEventListener('tg:offline', () => showOffline(true));
window.addEventListener('tg:online', () => showOffline(false));
if (navigator.onLine === false) showOffline(true);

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
