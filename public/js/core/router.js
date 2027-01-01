// TriviGalaxia — router por hash con parámetros, guardas, carga perezosa, transiciones,
// limpieza de la vista anterior y restauración de foco y scroll.
//
// CONTRATO DE UNA VISTA (public/js/views/<nombre>.js):
//
//   export default async function view(ctx) {
//     const el = h('section.screen', ...);
//     const off = ctx.store.subscribe('me', pintar);
//     ctx.onCleanup(off);                       // todo lo registrado se limpia solo al salir
//     ctx.keys({ Escape: () => ctx.back() });   // atajos que mueren con la vista
//     return { el, destroy() { ... }, onShow() { ... } };   // o simplemente `return el`
//   }
//
// ctx = {
//   params   { id: 'mates' }            parámetros de la ruta (#/planeta/:id), ya decodificados
//   query    { volver: '/tienda' }      parámetros tras «?» en el hash
//   path     '/planeta/mates'           ruta actual
//   route    { name, pattern, auth, title, chrome, music, ...lo que se registró }
//   direction 'forward' | 'back' | 'replace'
//   navigate(to, opts)   ir a otra ruta: navigate('/tienda'), navigate('/planeta/:id', { params: { id } }),
//                        opts: { replace, transition: 'pop'|'fade'|'slide'|'hyperspace'|'none', query, params }
//   back(fallback='/')   volver (o ir a `fallback` si no hay historial dentro de la app). '/inicio' es «el inicio del juego en el que
//                        se está»: ver cfg.fallback
//   store, api, ws       los singletons del núcleo
//   signal               AbortSignal que se aborta al salir (pásalo a api.get/animate/wait)
//   onCleanup(fn)        registra limpieza
//   on(target, tipo, fn, opts)   addEventListener que se quita solo
//   keys(mapa, opts)     atajos de teclado que se quitan solos (ver keys.js)
//   setTitle(texto)      cambia el título del documento («texto · MultiGalaxia»)
//   setLeaveGuard(fn)    fn({ to }) → true/false (o promesa). false = no salir (p. ej. partida en curso)
//   timeout(fn, ms) / interval(fn, ms)   temporizadores que se cancelan solos
// }
// Lo que devuelve la vista: un Node, o { el: Node, destroy?(), onShow?() }.
//   destroy() se llama al salir (después de abortar signal y ejecutar los onCleanup).
//   onShow()  se llama cuando termina la transición de entrada (buen momento para el foco, hablar o abrir un diálogo).
//             Las animaciones de ENTRADA no van aquí: la pantalla ya se ve y se vería dos veces. Llama a fx.stagger()/fx.enter()
//             al construir la vista; el router las lanza en el mismo fotograma en que la monta.

import { GAME_NAME } from '../../../shared/constants.js'; // así vale también en los tests de Node
import { store } from './store.js';
import { api } from './api.js';
import { ws } from './ws.js';
import { keys } from './keys.js';
import { tts } from './tts.js';
import { listen } from './listen.js';
import { animate, flushEntrances, reducedMotion } from './dom.js';

/** Con lo que se avisa a una pantalla de que se ha salido de ella. Siempre el mismo: uno nuevo recuerda desde dónde se creó y retiene un rato la pantalla que se va. */
const GONE = new DOMException('Esta pantalla ya no está', 'AbortError');
/** Lo que se espera a los archivos de una pantalla antes de decir que tarda: si uno se queda colgado, el navegador no lo vuelve a pedir hasta recargar la página. */
const SLOW_MS = 15_000;
const MISSING_RE = /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|MIME type/i;

function compile(pattern) {
  const names = [];
  const src = pattern.replace(/\/+$/, '').split('/').map((seg) => {
    if (seg.startsWith(':')) { names.push(seg.slice(1).replace(/\?$/, '')); return seg.endsWith('?') ? '(?:/([^/]+))?' : '/([^/]+)'; }
    if (seg === '*') { names.push('rest'); return '(?:/(.*))?'; }
    return seg === '' ? '' : '/' + seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');
  return { re: new RegExp('^' + (src || '') + '/?$'), names };
}

function parseHash(hash = location.hash) {
  let raw = hash.replace(/^#/, '');
  if (!raw.startsWith('/')) raw = '/' + raw.replace(/^!/, '');
  const qi = raw.indexOf('?');
  const pathPart = qi === -1 ? raw : raw.slice(0, qi);
  const query = {};
  if (qi !== -1) for (const [k, v] of new URLSearchParams(raw.slice(qi + 1))) query[k] = v;
  let path = pathPart.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/$/, '');
  return { path, query };
}

function buildPath(to, { params, query } = {}) {
  let path = String(to).replace(/^#/, '');
  if (params) path = path.replace(/:([\w]+)\??/g, (_, k) => encodeURIComponent(params[k] ?? ''));
  if (query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    const str = qs.toString();
    if (str) path += (path.includes('?') ? '&' : '?') + str;
  }
  return path.startsWith('/') ? path : '/' + path;
}

export function createRouter() {
  const routes = [];
  const transitions = new Map();
  const listeners = new Set();
  let outlet = null;
  let current = null;      // { el, destroy, onShow, ctx, ctrl, cleanups, guard, info }
  let navToken = 0;
  let coming = null;       // la pantalla que se está abriendo: { token, path, name }
  let curKey = 0;          // lugar de la entrada actual en el historial: al abrir otra después de un «atrás», ocupa el de la que se pierde
  let firstKey = 0;
  let undone = null;       // se está deshaciendo un cambio de URL: lo que hay que hacer cuando llegue su popstate
  let settled = Promise.resolve();   // acaba cuando la URL ya está otra vez en su sitio
  let guardPending = false; // hay un diálogo de guarda abierto por un «atrás» (los siguientes «atrás» esperan a que se cierre)
  let lastReq = null;       // { path, query } de la última navegación pedida (puede no estar pintada aún)
  let pendingTransition = null;
  let started = false;
  const scrollMem = new Map();   // key → { y, focus }
  const cfg = {
    isAuthed: () => !!store.get('me'),
    guestHome: '/',          // adónde va quien no tiene sesión y pide una ruta protegida
    userHome: '/inicio',     // adónde va quien ya tiene sesión y pide una ruta «solo invitados»: una ruta o una función que la dé
    fallback: null,          // (ruta) => ruta: adónde lleva de verdad back(ruta) cuando no hay historial (core/games.js)
    detour: null,            // (opts, path) => ruta|null (o promesa): esta pantalla no se puede abrir ahora; se va a esa otra
    notFound: null,          // loader de la vista 404
    placeholder: null,       // loader de la vista «en construcción» (módulo sin export default; solo si el archivo de verdad no existe)
    errorView: null,         // (error, ctx) => vista  (error.isNetwork → pantalla «Sin conexión» con reintento)
    resolveAuth: null,       // () => promesa|null: antes de aplicar las guardas de sesión (p. ej. reintentar GET /api/me)
    authUnknown: null,       // () => true si no se sabe si hay sesión (servidor inalcanzable): se pinta errorView de conexión
    isDev: null,             // () => true en desarrollo (las rutas con opts.dev solo existen entonces)
    extendCtx: null,         // (ctx) => void  para añadir sfx, music, etc.
    defaultTransition: 'pop',
  };

  /* ---------- transiciones ---------- */
  // Una transición recibe { outEl, inEl, swap, direction } y debe llamar a swap() (quita la vista
  // vieja y monta la nueva) exactamente una vez. swap() devuelve el nodo nuevo ya en el DOM. Si la vista trae sus propias
  // entradas (swap.staged), aquí basta un fundido corto: moverla entera a la vez sería animarla dos veces.
  const quickFade = (el) => animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, fill: 'backwards' }).finished;
  // Las salidas NO fijan el fotograma inicial: si se pulsan varias pestañas seguidas, la vista que se iba ya está a medio
  // apagar (o apagada) y volver a ponerla a opacidad 1 la haría reaparecer de golpe.
  transitions.set('none', async ({ swap }) => { swap(); });
  transitions.set('fade', async ({ outEl, swap }) => {
    if (outEl) await animate(outEl, [{ opacity: 0 }], { duration: 140, easing: 'in' }).finished;
    const inEl = swap();
    await animate(inEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 }).finished;
  });
  transitions.set('pop', async ({ outEl, swap, direction }) => {
    const back = direction === 'back';
    if (outEl) {
      await animate(outEl, [
        { opacity: 0, transform: back ? 'translateY(14px) scale(.985)' : 'translateY(-10px) scale(.985)' },
      ], { duration: 130, easing: 'in' }).finished;
    }
    const inEl = swap();
    if (swap.staged) { await quickFade(inEl); return; }
    await animate(inEl, [
      { opacity: 0, transform: back ? 'translateY(-16px) scale(.985)' : 'translateY(22px) scale(.975)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 380, easing: 'spring', fill: 'backwards' }).finished;
  });
  transitions.set('slide', async ({ outEl, swap, direction }) => {
    const sign = direction === 'back' ? -1 : 1;
    if (outEl) {
      await animate(outEl, [{ opacity: 0, transform: `translateX(${-48 * sign}px)` }],
        { duration: 150, easing: 'in' }).finished;
    }
    const inEl = swap();
    if (swap.staged) { await quickFade(inEl); return; }
    await animate(inEl, [{ opacity: 0, transform: `translateX(${64 * sign}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 360, easing: 'spring', fill: 'backwards' }).finished;
  });

  /* ---------- utilidades ---------- */
  function match(path) {
    for (const r of routes) {
      const m = r.re.exec(path);
      if (!m) continue;
      const params = {};
      r.names.forEach((n, i) => { if (m[i + 1] !== undefined) { try { params[n] = decodeURIComponent(m[i + 1]); } catch { params[n] = m[i + 1]; } } });
      return { route: r, params };
    }
    return null;
  }

  function teardown(view) {
    if (!view || view.dead) return;
    view.dead = true;
    try { view.ctrl.abort(GONE); } catch { /* */ }
    for (const fn of view.cleanups.splice(0).reverse()) { try { fn(); } catch (e) { console.error('[router] limpieza', e); } }
    try { view.destroy?.(); } catch (e) { console.error('[router] destroy', e); }
  }

  function saveScroll() {
    const a = document.activeElement;
    const focus = a && a !== document.body && outlet?.contains(a) ? (a.id ? `#${CSS.escape(a.id)}` : a.dataset.focusKey ? `[data-focus-key="${CSS.escape(a.dataset.focusKey)}"]` : null) : null;
    scrollMem.set(curKey, { y: window.scrollY, focus });
    if (scrollMem.size > 60) scrollMem.delete(scrollMem.keys().next().value);
  }

  function restoreFocusAndScroll(el, direction, key) {
    const mem = direction === 'back' ? scrollMem.get(key) : null;
    window.scrollTo(0, mem ? mem.y : 0);
    let target = null;
    if (mem?.focus) target = outlet.querySelector(mem.focus);
    if (!target) target = el.querySelector?.('[data-autofocus]');
    if (!target) target = outlet;
    try { target.focus({ preventScroll: true }); } catch { /* */ }
    if (mem) requestAnimationFrame(() => window.scrollTo(0, mem.y));
  }

  function emit(info) {
    store.set('route', info);
    for (const fn of [...listeners]) { try { fn(info); } catch (e) { console.error('[router]', e); } }
    window.dispatchEvent(new CustomEvent('tg:route', { detail: info }));
  }

  function makeCtx(info, ctrl, cleanups, viewRef, token) {
    const ctx = {
      params: info.params,
      query: info.query,
      path: info.path,
      route: info.route,
      direction: info.direction,
      navigate: (to, opts) => router.navigate(to, opts),
      /** ¿Se está abriendo ya otra pantalla? Lo que esta haga sola (volver a su inicio…) sobra: manda lo que se ha pedido después. */
      get leaving() { return coming !== null && coming.token !== token; },
      back: (fallback) => router.back(fallback),
      store, api, ws,
      signal: ctrl.signal,
      onCleanup(fn) { if (typeof fn === 'function') cleanups.push(fn); return fn; },
      on(target, type, fn, opts) { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); },
      // Antes de verse, la ventana que haya abierta es de la pantalla que se va y se cierra al llegar: los atajos no pueden irse con ella
      keys(map, opts) { const off = keys.bind(map, current?.cleanups === cleanups ? opts : { ...opts, base: true }); cleanups.push(off); return off; },
      setTitle(t) { document.title = t ? `${t} · ${GAME_NAME}` : GAME_NAME; },
      setLeaveGuard(fn) { viewRef.guard = typeof fn === 'function' ? fn : null; },
      timeout(fn, ms) { const t = setTimeout(fn, ms); cleanups.push(() => clearTimeout(t)); return t; },
      interval(fn, ms) { const t = setInterval(fn, ms); cleanups.push(() => clearInterval(t)); return t; },
    };
    cfg.extendCtx?.(ctx);
    return ctx;
  }

  // loader() devuelve un módulo ({ default: vista }) o directamente la función de vista
  async function loadView(route) {
    const mod = typeof route.loader === 'function' ? await route.loader() : route.loader;
    const fn = typeof mod === 'function' ? mod : (mod?.default ?? mod?.view);
    return typeof fn === 'function' ? fn : null;
  }

  /** Lo mismo, sin esperar para siempre: pasado un rato falla (`isSlow`) y, si los archivos llegan después, `late()`. */
  async function loadInTime(route, late) {
    const loading = loadView(route);
    let timer, slow = false;
    const wait = new Promise((_, no) => { timer = setTimeout(() => { slow = true; no(Object.assign(networkError(), { isSlow: true })); }, SLOW_MS); });
    loading.then(() => { if (slow) late(); }, () => {});
    try { return await Promise.race([loading, wait]); } finally { clearTimeout(timer); }
  }

  // tras confirmar «¿salir?» en un «atrás», la navegación siguiente no vuelve a preguntar
  let bypassGuard = false;
  function takeBypass() { const b = bypassGuard; bypassGuard = false; return b; }

  async function allowLeave(to) {
    if (takeBypass()) return true;
    if (!current?.guard) return true;
    try { return (await current.guard({ to })) !== false; }
    catch { return true; }
  }

  // ¿Falló la carga del módulo de la vista porque el archivo NO existe (404 real) o por la red?
  // «Failed to fetch dynamically imported module» sale en los dos casos: se pregunta al servidor por el archivo.
  async function moduleMissing(route) {
    const url = route.opts?.module;
    if (!url || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });
      return res.status === 404;
    } catch { return false; }
  }

  function networkError(message) {
    const e = new Error(message ?? 'Sin conexión con el servidor');
    e.code = 'network'; e.isNetwork = true;
    return e;
  }

  async function render(direction, transitionName) {
    const token = ++navToken;
    try { return await open(token, direction, transitionName); } finally { if (coming?.token === token) coming = null; }
  }
  async function open(token, direction, transitionName) {
    const { path, query } = parseHash();
    lastReq = { path, query };
    if (cfg.resolveAuth) { try { await cfg.resolveAuth(); } catch { /* */ } if (token !== navToken) return; }
    let found = match(path);
    if (found?.route.opts?.dev && !cfg.isDev?.()) found = null;   // herramientas de desarrollo: solo en desarrollo
    let notFound = false;
    if (!found) { notFound = true; found = { route: { name: '404', pattern: '*', loader: cfg.notFound, opts: { auth: 'any', title: '¡Ups!' } }, params: {} }; }
    const { route, params } = found;
    coming = { token, path, name: route.name };
    const opts = route.opts ?? {};

    // guardas de sesión (si no se sabe si hay sesión porque el servidor no contesta, se pinta «Sin conexión»)
    const authed = !!cfg.isAuthed();
    const unknown = !authed && (opts.auth !== 'any' || opts.known) && !!cfg.authUnknown?.();
    if (opts.auth === 'user' && !authed && !unknown) {
      return router.navigate(cfg.guestHome, { replace: true, query: path !== '/' ? { volver: path } : undefined });
    }
    if (opts.auth === 'guest' && authed) {
      return router.navigate(typeof cfg.userHome === 'function' ? cfg.userHome() : cfg.userHome, { replace: true });
    }
    if (cfg.detour && authed && !notFound) {
      let other = null;
      try { other = await cfg.detour({ name: route.name, ...opts }, path); } catch { /* se abre y que conteste el servidor */ }
      if (token !== navToken) return;
      if (other && other !== path) return router.navigate(other, { replace: true });
    }

    const info = {
      path, query, params,
      name: route.name, pattern: route.pattern,
      route: { name: route.name, pattern: route.pattern, ...opts },
      direction, notFound,
    };
    const key = curKey;
    outlet.setAttribute('aria-busy', 'true');
    const slow = setTimeout(() => outlet.classList.add('is-loading'), 220);

    const ctrl = new AbortController();
    const cleanups = [];
    const viewRef = { guard: null };
    const ctx = makeCtx(info, ctrl, cleanups, viewRef, token);
    let result, error = null, missing = false;
    try {
      if (unknown) throw networkError();
      const fn = await loadInTime(route, () => { if (token === navToken) router.navigate(path, { force: true, replace: true, query, transition: 'fade' }); });
      if (token !== navToken) { clearTimeout(slow); return; }
      if (fn) result = await fn(ctx);
      else if (cfg.placeholder) result = await (await loadView({ loader: cfg.placeholder }))(ctx);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        error = err;
        if (MISSING_RE.test(String(err?.message))) {
          // un import dinámico que falla puede ser un archivo que no existe... o la red: se distingue preguntando
          missing = await moduleMissing(route);
          if (missing) console.info(`[router] la vista de ${path} aún no existe`);
          else { error = Object.assign(networkError(), { isModule: true }); console.info(`[router] sin conexión al abrir ${path}`); }
        } else if (!err?.isNetwork) console.error(`[router] no se pudo abrir ${path}`, err);
      }
    }
    clearTimeout(slow);
    if (token !== navToken) { teardown({ ctrl, cleanups, destroy: result instanceof Node ? null : result?.destroy?.bind(result) }); return; }
    if (error || result == null) {
      try {
        // ¿falta de verdad el archivo de la vista? → «en construcción»; cualquier otro fallo → pantalla de error
        if (missing && cfg.placeholder) result = await (await loadView({ loader: cfg.placeholder }))(ctx);
        else if (cfg.errorView) result = await cfg.errorView(error ?? new Error('La vista no devolvió nada'), ctx);
      } catch (e2) { console.error('[router]', e2); }
      if (result == null) { const d = document.createElement('p'); d.textContent = 'No se ha podido abrir esta pantalla.'; result = d; }
    }
    // mientras se cargaba la vista pudo llegar otra navegación: gana siempre la última
    if (token !== navToken) { teardown({ ctrl, cleanups, destroy: result instanceof Node ? null : result?.destroy?.bind(result) }); return; }
    const el = result instanceof Node ? result : result.el;
    const next = {
      el, destroy: result instanceof Node ? null : result.destroy?.bind(result), onShow: result instanceof Node ? null : result.onShow?.bind(result),
      ctx, ctrl, cleanups, info, get guard() { return viewRef.guard; },
    };
    if (el.nodeType === 1) { el.classList.add('view'); el.dataset.route = route.name ?? ''; }

    // salida de la vista anterior + entrada de la nueva
    let prev = current;
    tts.cancel();
    listen.stop();
    const name = reducedMotion() ? (transitionName === 'none' ? 'none' : 'fade')
      : (transitionName ?? opts.transition ?? cfg.defaultTransition);
    const run = transitions.get(prev ? name : (name === 'none' ? 'none' : 'pop')) ?? transitions.get('pop');
    let swapped = false;
    const swap = () => {
      if (swapped) return el;
      swapped = true;
      // navegación superada durante la animación de salida: no se monta, y la vista nueva se destruye
      if (token !== navToken) { teardown(next); return el; }
      teardown(prev);
      current = next; coming = null;
      outlet.replaceChildren(el);
      swap.staged = el.nodeType === 1 && flushEntrances(el);
      outlet.classList.remove('is-loading');
      outlet.removeAttribute('aria-busy');
      document.title = opts.title ? `${opts.title} · ${GAME_NAME}` : GAME_NAME;
      emit(info);
      restoreFocusAndScroll(el, direction, key);
      return el;
    };
    try { await run({ outEl: prev?.el?.isConnected ? prev.el : null, inEl: el, swap, direction, from: prev?.info ?? null, to: info }); }
    catch (e) { console.error('[router] transición', e); }
    if (!swapped) swap();
    prev = null;   // lo que quede vivo de esta (una animación, su aviso de «ya no está») no debe agarrar también la anterior, y esa a la suya…
    if (token === navToken && current === next) { try { next.onShow?.(); } catch (e) { console.error('[router] onShow', e); } }
  }

  // Deshace un cambio de URL. history.go() produce un popstate que hay que tragarse... si llega:
  // por seguridad, la marca caduca sola para no comerse el siguiente «atrás» del niño.
  function undo(steps) {
    if (!steps) return;            // go(0) recarga la página
    undone?.();
    settled = new Promise((ok) => {
      const timer = setTimeout(() => undone?.(), 700);
      undone = () => { undone = null; clearTimeout(timer); ok(); };
    });
    history.go(steps);
  }

  async function onPop(ev) {
    if (undone) { undone(); return; }
    const readState = () => { const s = history.state; return s && typeof s.k === 'number' ? s.k : null; };
    // ya hay un diálogo de guarda abierto: este «atrás» no abre otro; la URL vuelve a la de la pantalla actual
    if (guardPending) {
      const k = readState();
      if (k !== curKey) undo(k === null ? -1 : curKey - k);
      return;
    }
    let key = ev.state && typeof ev.state.k === 'number' ? ev.state.k : readState();
    const prevKey = curKey;
    // enlace <a href="#/..."> o hash escrito a mano: entrada nueva sin estado
    let isNew = key === null;
    let target = parseHash();
    const sameAs = (a) => a && target.path === a.path && JSON.stringify(target.query) === JSON.stringify(a.query);
    // mismo destino que la última navegación pedida (pintada o aún cargando): no hay nada que hacer
    if (isNew && sameAs(lastReq ?? current?.info)) {
      history.replaceState({ k: curKey }, '');
      return;
    }
    // la URL ya es la de la entrada actual (p. ej. el regreso de un history.go que llegó tarde): nada que hacer
    if (!isNew && key === curKey && sameAs(lastReq ?? current?.info)) return;
    if (current?.guard && !takeBypass()) {
      // Mientras se pregunta «¿salir?», la URL vuelve enseguida a la pantalla actual (así nunca dicen cosas distintas). La entrada que ha
      // añadido un enlace también se deshace: si se reescribiera, la pantalla quedaría dos veces seguidas y harían falta dos «atrás».
      const wantKey = key, wantNew = isNew, want = target;
      undo(isNew ? -1 : curKey - key);
      guardPending = true;
      let ok;
      try { ok = await allowLeave(want.path); } finally { guardPending = false; }
      await settled;       // quien contesta sin preguntar lo hace antes de que la URL haya vuelto
      // mientras el diálogo estaba abierto pudo haber más «atrás»: se recoloca la URL en la entrada actual
      const now = readState();
      if (now !== null && now !== curKey) { undo(curKey - now); await settled; }
      if (!ok) return;
      // confirmado: se hace la navegación que se pidió, ya sin volver a preguntar
      bypassGuard = true;
      if (!wantNew && wantKey !== curKey) { setTimeout(() => { pendingTransition = null; history.go(wantKey - curKey); }, 0); return; }
      router.navigate(want.path, { query: want.query });
      return;
    }
    saveScroll();
    if (isNew) { key = curKey + 1; history.replaceState({ k: key, from: (lastReq ?? current?.info)?.path }, ''); }
    const direction = key < prevKey ? 'back' : 'forward';
    curKey = key;
    if (key < firstKey) firstKey = key;          // tras recargar, por aquí hay más pantallas de la app
    const t = pendingTransition; pendingTransition = null;
    render(direction, t);
  }

  const router = {
    /**
     * Registra una ruta.
     *   router.register('/planeta/:id', () => import('../views/planeta.js'), { name: 'planeta', auth: 'user', title: 'Planeta' })
     * loader: función SIN argumentos que devuelve (o promete) un módulo cuyo export default es la vista:
     *         () => import('../views/x.js')   ·   vista en línea: () => ({ default: (ctx) => h('div', 'hola') })
     * opts:   { name, auth: 'any'|'user'|'guest', title, transition, ...datos libres (chrome, music, nav) }
     *         Todo opts llega a la vista en ctx.route y a los oyentes de router.onChange().
     * Patrones: '/a/:id', '/a/:id?' (opcional), '/a/*' (resto en params.rest). Gana la primera que encaje.
     */
    register(pattern, loader, opts = {}) {
      const { re, names } = compile(pattern);
      const i = routes.findIndex((r) => r.pattern === pattern);
      const entry = { pattern, re, names, loader, opts: { auth: 'any', ...opts }, name: opts.name ?? pattern };
      if (i >= 0) routes[i] = entry; else routes.push(entry);
      return router;
    },
    /**
     * Baja el módulo de la pantalla de una ruta sin abrirla: al ir a ella, ya está en memoria. Promesa<boolean>: false si no hay tal ruta o no ha
     * llegado (sin avisar: al abrirla se pide otra vez). Solo con lo que casi seguro se va a abrir: es bajar un archivo que quizá no haga falta.
     */
    async preload(path) {
      const route = match(path)?.route;
      if (typeof route?.loader !== 'function') return false;
      try { return !!(await route.loader()); } catch { return false; }
    },
    /** Ajusta la configuración: { isAuthed, guestHome, userHome, notFound, placeholder, errorView, extendCtx, defaultTransition } */
    configure(partial) { Object.assign(cfg, partial); return router; },
    /** Añade una transición con nombre (ver comentario de «transiciones»). */
    setTransition(name, fn) { transitions.set(name, fn); return router; },
    /** Arranca: escucha el historial y pinta la ruta actual dentro de `outletEl`. */
    start(outletEl) {
      if (started) return router;
      started = true;
      outlet = outletEl;
      if (!outlet.hasAttribute('tabindex')) outlet.setAttribute('tabindex', '-1');
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      curKey = firstKey = (history.state && typeof history.state.k === 'number') ? history.state.k : 0;
      history.replaceState({ ...history.state, k: curKey }, '');
      window.addEventListener('popstate', onPop);
      render('forward', null);
      return router;
    },
    /**
     * Navega. `to` = '/ruta' (con o sin '#'). opts: { replace, transition, params, query, force }.
     * Devuelve una promesa<boolean>: false si una guarda de salida lo impidió.
     */
    async navigate(to, opts = {}) {
      const path = buildPath(to, opts);
      const here = parseHash();
      const same = current && buildPath(here.path, { query: here.query }) === path;
      if (same && !opts.force) return true;
      if (started && !(await allowLeave(path))) return false;
      if (!started) { location.hash = path; return true; }
      saveScroll();
      // `from`, la ruta de la que se viene: va con la entrada, así que se sabe también después de recargar
      if (opts.replace || same) history.replaceState({ ...history.state, k: curKey }, '', '#' + path);
      else { curKey += 1; history.pushState({ k: curKey, from: parseHash().path }, '', '#' + path); }
      await render(opts.replace ? 'replace' : 'forward', opts.transition ?? null);
      return true;
    },
    /** Vuelve atrás; si la app se abrió directamente en esta pantalla, va a `fallback`. */
    back(fallback = '/', opts = {}) {
      if (curKey > firstKey) { pendingTransition = opts.transition ?? null; history.back(); }
      else router.navigate(cfg.fallback?.(fallback) ?? fallback, { replace: true, ...opts });
    },
    /** Vuelve a montar la vista actual (p. ej. tras iniciar sesión o cambiar de idioma). */
    reload(opts = {}) { return render('replace', opts.transition ?? 'fade'); },
    /** '#/ruta' lista para un href: router.href('/planeta/:id', { params: { id: 'mates' } }) */
    href(to, opts) { return '#' + buildPath(to, opts); },
    /** Ruta actual: { path, params, query, name, route } o null. */
    get current() { return current?.info ?? null; },
    /** La pantalla que se está abriendo, mientras se sigue viendo la de antes: { path, name } o null. */
    get coming() { return coming; },
    /** Lista de rutas registradas (para depurar / el kit). */
    get routes() { return routes.map((r) => ({ pattern: r.pattern, name: r.name, ...r.opts })); },
    /** fn(info) tras cada cambio de pantalla. Devuelve cancelación. */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    parse: parseHash,
  };
  return router;
}

/** Router de la app. Las rutas se registran en core/routes.js. */
export const router = createRouter();
