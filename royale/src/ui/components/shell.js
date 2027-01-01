// Carcasa de la aplicación: barra superior (avatar, nivel, XP, oro, gemas, trofeos), navegación inferior,
// menú «Más», sonido global de botones, desbloqueo de audio y música de menú.
// La lógica pura (contadores de avisos, anillo de XP, interpolación) se exporta para pruebas sin DOM.
import { h as baseH, clear, imgWithFallback as rawImg } from '../dom.js';
import { fmt as fmtNum, cosmeticImage } from '../../core/util.js';

// ------------------------------------------------------------------ Lógica pura

/** Misiones reclamables a partir de ctx.missions.getActive(). */
export function countClaimableMissions(active) {
  if (!active || typeof active !== 'object') return 0;
  let n = 0;
  for (const list of Object.values(active)) if (Array.isArray(list)) n += list.filter((m) => m && m.done && !m.claimed).length;
  return n;
}
/** Logros desbloqueados sin reclamar. */
export function countClaimableAchievements(list) {
  return Array.isArray(list) ? list.filter((a) => a && a.unlocked && !a.claimed).length : 0;
}
/** Ofertas gratuitas aún disponibles en la tienda. */
export function countFreeOffers(offers) {
  if (!Array.isArray(offers)) return 0;
  return offers.filter((o) => o && !o.soldOut && (o.stock == null || (o.purchased || 0) < o.stock) && !(o.price?.gold > 0) && !(o.price?.gems > 0)).length;
}
const safe = (fn, d) => { try { const v = fn(); return v ?? d; } catch { return d; } };

/** Números de los puntos rojos de la navegación. */
export function computeNavBadges(ctx) {
  const missionsOnly = safe(() => countClaimableMissions(ctx.missions?.getActive?.()), 0) || 0;
  const achievements = safe(() => countClaimableAchievements(ctx.achievements?.list?.()), 0) || 0;
  const missions = missionsOnly + achievements;
  // Cofres: cuenta los que están LISTOS para abrir (con tiempos de apertura); sin esa API, todos.
  const chests = safe(() => (ctx.chests?.readyCount ? ctx.chests.readyCount() : ctx.chests?.list?.().length), 0) || 0;
  const cards = safe(() => (ctx.cards?.upgradableIds ? ctx.cards.upgradableIds().length : Object.keys(ctx.store.get().cards || {}).filter((id) => ctx.cards?.canUpgrade?.(id)).length), 0) || 0;
  const shop = safe(() => countFreeOffers(ctx.shop?.getOffers?.()), 0);
  const road = safe(() => ctx.arenas?.roadClaimableCount?.(), 0) || 0;
  return { shop, cards, home: 0, chests, missions, missionsOnly, achievements, road };
}

/** Datos de jugador para la barra superior (tolerante a sistemas ausentes).
 *  ctx.player.xp() = XP dentro del nivel actual; ctx.player.xpToNext() = XP total que pide el nivel. */
export function playerSnapshot(ctx) {
  const s = ctx.store.get();
  const level = safe(() => ctx.player?.level?.(), null) ?? s.profile?.level ?? 1;
  const xp = safe(() => ctx.player?.xp?.(), null) ?? s.profile?.xp ?? 0;
  const isMax = !!safe(() => ctx.player?.isMax?.(), false);
  const need = isMax ? null : (safe(() => ctx.player?.xpToNext?.(), null) || null);
  const trophies = safe(() => ctx.arenas?.trophies?.(), null) ?? s.trophies ?? 0;
  const wallet = safe(() => ctx.wallet?.get?.(), null) || s.wallet || { gold: 0, gems: 0 };
  return { name: s.profile?.name || 'Aprendiz', level, xp, need, isMax: isMax || need == null, xpPct: xpFraction(xp, need), trophies, gold: wallet.gold || 0, gems: wallet.gems || 0 };
}
/** Fracción 0..1 del nivel: xp conseguida en el nivel / xp que pide el nivel (null = nivel máximo). */
export function xpFraction(xp, need) {
  if (need == null || !Number.isFinite(need) || need <= 0) return 1;
  return Math.max(0, Math.min(1, (xp || 0) / need));
}
/** Valor interpolado con salida suave (easeOutCubic). */
export function tweenAt(from, to, t) {
  const k = Math.max(0, Math.min(1, t));
  return Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
}
export const compactNumber = (n) => {
  n = Math.round(n || 0);
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M';
  if (Math.abs(n) >= 1e5) return Math.round(n / 1000) + ' k';
  return fmtNum(n);
};

/** Pantallas del menú «Más». */
export const MORE_ITEMS = [
  { id: 'decks', label: 'Mazos', icon: 'decks', emoji: '🗂️', color: '#3a8dff' },
  { id: 'arenas', label: 'Arenas', icon: 'arenas', emoji: '🏟️', color: '#ff8f3a', badge: 'road' },
  { id: 'profile', label: 'Perfil', icon: 'profile', emoji: '🧑‍🚀', color: '#9b5cff' },
  { id: 'achievements', label: 'Logros', icon: 'achievements', emoji: '🏅', color: '#ffb02e', badge: 'achievements' },
  { id: 'mathStats', label: 'Estadísticas', icon: 'stats', emoji: '📊', color: '#3fd16b' },
  { id: 'customize', label: 'Colección', icon: 'customize', emoji: '🎨', color: '#ff4f8b', badge: 'cosmetics' },
  { id: 'settings', label: 'Ajustes', icon: 'settings', emoji: '⚙️', color: '#8fa3b8' },
];

export const NAV_TABS = [
  { id: 'shop', label: 'Tienda', icon: 'shop', emoji: '🏪', color: '#ffb800' },
  { id: 'cards', label: 'Cartas', icon: 'cards', emoji: '🃏', color: '#3a8dff', alsoActive: ['towerTroops', 'decks', 'customize'] },
  { id: 'home', label: 'Batalla', icon: 'sword', emoji: '⚔️', color: '#ff4d5e', center: true, alsoActive: ['play', 'daily', 'arenaRace', 'arenas'] },
  { id: 'chests', label: 'Cofres', icon: 'chests', emoji: '🎁', color: '#9b5cff', alsoActive: ['chestOpen'] },
  { id: 'missions', label: 'Misiones', icon: 'missions', emoji: '📜', color: '#3fd16b', alsoActive: ['achievements'] },
];

/** Pestaña activa para una pantalla (o null). */
export function activeTabFor(screenId) {
  const t = NAV_TABS.find((x) => x.id === screenId || x.alsoActive?.includes(screenId));
  return t ? t.id : null;
}
/** Tema de música para una pantalla: las de combate/resultados gestionan su propia música. */
export function musicFor(screen) {
  if (!screen) return null;
  if (screen.music !== undefined) return screen.music;
  if (['battle', 'results', 'mathChallenge'].includes(screen.id)) return null;
  return 'menu';
}

// ------------------------------------------------------------------ Utilidades DOM (también las usan home/play/settings)

/** h() que acepta variables CSS (--x) en style. */
export function h(tag, props, ...children) {
  if (props && typeof props === 'object' && !Array.isArray(props) && !(typeof Node !== 'undefined' && props instanceof Node) && props.style && typeof props.style === 'object') {
    const vars = {}; const style = {};
    for (const [k, v] of Object.entries(props.style)) (k.startsWith('--') ? vars : style)[k] = v;
    const el = baseH(tag, { ...props, style }, ...children);
    for (const [k, v] of Object.entries(vars)) if (v != null) el.style.setProperty(k, String(v));
    return el;
  }
  return baseH(tag, props, ...children);
}
export function imgWithFallback(src, opts = {}) {
  const el = rawImg(src, opts);
  if (opts.color) el.style.setProperty('--fb-color', opts.color);
  return el;
}
/** Iconos que existen de verdad en assets/icons/ y alias de nombres lógicos → archivo.
 *  Un nombre sin archivo usa directamente el emoji (sin peticiones 404). */
export const ICON_FILES = new Set(['book', 'brain', 'chest', 'crown', 'deck', 'energy', 'gems', 'gold', 'logo', 'mission', 'play', 'profile', 'shards', 'shop', 'star', 'sword', 'timer', 'trophy', 'xp']);
export const ICON_ALIASES = {
  cards: 'deck', decks: 'deck', collection: 'book', chests: 'chest', missions: 'mission', stats: 'brain',
};
/** Archivo de un icono lógico o null si no hay ilustración. */
export function iconFile(name) {
  if (!name) return null;
  const f = Object.prototype.hasOwnProperty.call(ICON_ALIASES, name) ? ICON_ALIASES[name] : name;
  return f && ICON_FILES.has(f) ? `assets/icons/${f}.webp` : null;
}
/** Icono de assets/icons/<name>.webp con emoji de respaldo y fondo transparente. */
export function icon(name, emoji, className = '') {
  return imgWithFallback(iconFile(name), { emoji, className: `ui-icon ${className}`, alt: '' });
}
export function dot(n) {
  if (!n) return null;
  return h('span.notification-dot', {}, n > 99 ? '99+' : String(n));
}
export const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
export const isReduced = (ctx) => !!safe(() => ctx.store.get().settings?.reducedMotion, false);

/** Estalla partículas desde el centro de `host` (posición relativa). */
export function burst(host, { count = 18, colors = ['#ffcc33', '#3ee07a', '#5ab4ff', '#ff4f8b', '#ffffff'], spread = 160 } = {}) {
  if (!host || document.body.classList.contains('reduced-motion')) return;
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const r = spread * (0.5 + Math.random() * 0.6);
    const p = h('span.burst-particle', { style: { '--tx': `${Math.cos(a) * r}px`, '--ty': `${Math.sin(a) * r}px`, '--pc': colors[i % colors.length], '--rot': `${Math.round(Math.random() * 720 - 360)}deg`, '--dur': `${0.7 + Math.random() * 0.5}s` } });
    host.appendChild(p);
    setTimeout(() => p.remove(), 1400);
  }
}
/** Añade destellos decorativos a un contenedor. */
export function sparkles(host, n = 6, color) {
  for (let i = 0; i < n; i++) host.appendChild(h(`span.sparkle${i % 2 ? '.star' : ''}`, { style: { '--x': `${8 + Math.random() * 84}%`, '--y': `${8 + Math.random() * 84}%`, '--d': `${(Math.random() * 2).toFixed(2)}s`, '--dur': `${(1.4 + Math.random()).toFixed(2)}s`, '--sc': color || null } }));
  return host;
}

/** Abre el menú «Más» (cajón con accesos a todas las secciones). */
export function openMoreMenu(ctx) {
  sfx(ctx, 'whoosh');
  let m = null;
  const go = (id) => { sfx(ctx, 'tap'); m?.close(); if (ctx.router.has?.(id) !== false) ctx.router.go(id); };
  const badges = { ...safe(() => computeNavBadges(ctx), {}), cosmetics: safe(() => ctx.cosmetics?.stats?.().newCount, 0) || 0 };
  const grid = h('div.more-grid', {}, MORE_ITEMS.map((it, i) => h('button.more-tile', { style: { '--tc': it.color, animationDelay: `${i * 35}ms` }, dataset: { nav: it.id }, onclick: () => go(it.id) },
    h('span.more-tile-icon', {}, icon(it.icon, it.emoji)), h('span.more-tile-label', {}, it.label), it.badge ? dot(badges[it.badge] || 0) : null)));
  const teacher = h('button.btn.btn-small.btn-ghost.more-teacher', { onclick: () => go('teacher') }, '👩‍🏫 Zona del profesor');
  m = ctx.ui.modal.open({ title: 'Menú', content: h('div.more-menu', {}, grid, teacher), className: 'more-modal' });
  return m;
}

// ------------------------------------------------------------------ Cola de avisos (toasts)

/** Clave para agrupar avisos parecidos: el texto antes de «:» («¡Logro desbloqueado: X!» → «¡logro desbloqueado»). */
export function toastGroupKey(text) {
  const t = String(text ?? '');
  const i = t.indexOf(':');
  return i > 0 && i < 40 ? t.slice(0, i).trim().toLowerCase() : null;
}
/**
 * Saca el siguiente aviso de la cola fusionando los que esperan del mismo grupo.
 * queue: [{ text, opts }] (se modifica). → { text, opts, merged } | null
 */
export function takeMergedToast(queue) {
  const first = queue.shift();
  if (!first) return null;
  // Los avisos `replace` (confirmaciones de lo que el niño acaba de tocar, p. ej. «¡Listo! Ya usas: X») nunca se juntan:
  // diría el nombre de otra cosa.
  const key = first.opts?.replace ? null : toastGroupKey(first.text);
  let merged = 0;
  if (key) {
    for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].opts?.replace && toastGroupKey(queue[i].text) === key) { queue.splice(i, 1); merged++; }
  }
  const text = merged ? `${first.text} (y ${merged} más)` : first.text;
  return { text, opts: { ...(first.opts || {}), duration: Math.max(first.opts?.duration || 2600, merged ? 3400 : 0) }, merged };
}
/**
 * Envuelve toast.show con una cola: como mucho `maxVisible` avisos a la vez, sin duplicados,
 * y los avisos parecidos que esperan se juntan en uno («¡Logro desbloqueado: X! (y 4 más)»).
 */
export function createToastQueue(baseShow, { dismiss = () => {}, maxVisible = 3, stagger = 220, now = () => Date.now(), schedule = (fn, ms) => setTimeout(fn, ms), blocked = () => false, hardBlocked = () => false, maxHoldMs = 20000 } = {}) {
  const queue = [];
  const visible = new Map(); // texto → hasta cuándo
  const tags = new Map(); // texto visible → etiqueta
  let lastShown = 0; let pumping = false;
  function pump() {
    if (pumping) return;
    if (!queue.length || visible.size >= maxVisible) return;
    // Retenidos mientras `blocked()` (una ventana abierta), salvo los que llevan demasiado esperando.
    // `hardBlocked()` (una pregunta de mates en pantalla) los retiene sin límite: nunca tapan una pregunta.
    if (hardBlocked() || (blocked() && now() - (queue[0].at ?? now()) < maxHoldMs)) { pumping = true; schedule(() => { pumping = false; pump(); }, 300); return; }
    const wait = lastShown + stagger - now();
    if (wait > 0) { pumping = true; schedule(() => { pumping = false; pump(); }, wait); return; }
    const t = takeMergedToast(queue);
    if (!t) return;
    // Avisos que ya no son verdad cuando por fin les toca salir (opts.stale()): se descartan.
    try { if (t.opts.stale?.()) { pump(); return; } } catch { /* se muestra */ }
    const dur = t.opts.duration || 2600;
    visible.set(t.text, now() + dur);
    if (t.opts.tag) tags.set(t.text, t.opts.tag);
    lastShown = now();
    try { baseShow(t.text, t.opts); } catch { /* sin capa de avisos */ }
    schedule(() => { visible.delete(t.text); tags.delete(t.text); pump(); }, dur + 320);
    pump();
  }
  function show(text, opts = {}) {
    if (text == null || text === '') return;
    const str = String(text);
    // `replace` + `tag`: el aviso nuevo sustituye a los de la misma etiqueta (en cola o en pantalla): gana el último.
    if (opts.replace && opts.tag) {
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].opts?.tag === opts.tag) queue.splice(i, 1);
      for (const [t, tg] of tags) if (tg === opts.tag) { visible.delete(t); tags.delete(t); }
      try { dismiss(opts.tag); } catch { /* sin capa de avisos */ }
    }
    if (visible.has(str) || queue.some((q) => q.text === str)) return;
    // Los avisos de error (y los marcados `immediate`: confirmaciones de un botón de la propia ventana, p. ej. «¡Código copiado!»)
    // responden a lo que el niño acaba de tocar: salen ya, aunque haya una ventana abierta.
    if ((opts.type === 'warn' || opts.immediate) && blocked()) {
      const dur = opts.duration || 2600;
      visible.set(str, now() + dur);
      if (opts.tag) tags.set(str, opts.tag);
      try { baseShow(str, opts); } catch { /* sin capa de avisos */ }
      schedule(() => { visible.delete(str); tags.delete(str); pump(); }, dur + 320);
      return;
    }
    queue.push({ text: str, opts, at: now() });
    pump();
  }
  /** Quita los avisos con esa etiqueta, en cola y en pantalla (sin etiqueta: todos). */
  function dismissTag(tag) {
    for (let i = queue.length - 1; i >= 0; i--) if (tag == null || queue[i].opts?.tag === tag) queue.splice(i, 1);
    for (const [t, tg] of [...tags]) if (tag == null || tg === tag) { visible.delete(t); tags.delete(t); }
    if (tag == null) visible.clear();
    try { dismiss(tag); } catch { /* sin capa de avisos */ }
  }
  return { show, dismiss: dismissTag, get pending() { return queue.length; }, get visibleCount() { return visible.size; } };
}

// ------------------------------------------------------------------ Carcasa

export function createShell(ctx, appEl) {
  clear(appEl);
  // Avisos en cola: una subida grande (muchos logros, arenas y misiones a la vez) no llena la pantalla.
  if (ctx.ui?.toast?.show && !ctx.ui.toast.__queued) {
    const base = ctx.ui.toast;
    // Retenidos con una ventana abierta o el Profe Búho señalando algo; sin límite mientras hay una pregunta de mates.
    const q = createToastQueue((text, opts) => base.show(text, opts), { dismiss: (tag) => base.dismiss?.(tag), maxVisible: 2,
      blocked: () => (ctx.ui?.modal?.count || 0) > 0 || !!document.querySelector('.coach-layer.show.is-dim'),
      hardBlocked: () => !!document.querySelector('.mp-overlay:not(.closing)') });
    ctx.ui.toast = { ...base, show: q.show, dismiss: (tag) => q.dismiss(tag), __queued: true, get pending() { return q.pending; } };
  }
  appEl.classList.add('has-shell');
  const shown = { gold: null, gems: null, trophies: null, level: null };
  const tweens = {};

  // --- Barra superior: insignia de nivel (estrella) + barra de XP, trofeos, oro +, gemas + y menú ☰.
  // En el Inicio los trofeos van en el estandarte del jugador y el ☰ junto a él (ver css/home.css).
  const levelEl = h('span.tb-level', {}, '1');
  const xpText = h('span.progress-label.tb-xp-text', {}, '');
  const xpBar = h('div.progress.progress-sm.tb-xp-bar', {}, h('div.progress-fill'), xpText);
  const goldVal = h('span.tb-val', {}, '0');
  const gemsVal = h('span.tb-val', {}, '0');
  const trophyVal = h('span.tb-val', {}, '0');
  const goShop = (focus) => { sfx(ctx, 'tap'); ctx.router.go('shop', focus ? { focus } : {}); };

  const topbar = h('header.topbar', {},
    h('button.tb-player', { 'aria-label': 'Tu nivel y experiencia: ver perfil', dataset: { nav: 'profile', currency: 'xp' }, onclick: () => { sfx(ctx, 'tap'); ctx.router.go('profile'); } },
      h('span.tb-star', { 'aria-hidden': 'true' }, h('span.tb-star-shape'), levelEl),
      h('div.tb-player-info', {}, xpBar)),
    h('div.tb-res', {},
      h('button.counter.tb-counter.tb-trophies', { 'aria-label': 'Trofeos y arenas', dataset: { currency: 'trophies', nav: 'arenas' }, onclick: () => { sfx(ctx, 'tap'); ctx.router.go('arenas'); } },
        h('span.counter-icon', {}, icon('trophy', '🏆')), trophyVal),
      h('div.counter.tb-counter.tb-gold', { dataset: { currency: 'gold' } }, h('span.counter-icon', {}, icon('gold', '💰')), goldVal,
        h('button.tb-plus', { 'aria-label': 'Conseguir oro', onclick: () => goShop('gold') }, '+')),
      h('div.counter.tb-counter.tb-gems', { dataset: { currency: 'gems' } }, h('span.counter-icon', {}, icon('gems', '💎')), gemsVal,
        h('button.tb-plus', { 'aria-label': 'Conseguir gemas', onclick: () => goShop('gems') }, '+')),
      h('button.btn.btn-icon.btn-small.btn-ghost.tb-more', { 'aria-label': 'Menú', dataset: { nav: 'more' }, onclick: () => openMoreMenu(ctx) }, '☰')));

  // --- Navegación inferior
  const navBtns = {};
  const nav = h('nav.bottom-nav', {}, NAV_TABS.map((t) => {
    const b = h(`button.nav-tab${t.center ? '.nav-center' : ''}`, { style: { '--tc': t.color }, dataset: { tab: t.id, nav: t.id }, 'aria-label': t.label,
      onclick: () => { if (ctx.router.current === t.id) return; sfx(ctx, 'tap'); ctx.router.go(t.id); } },
    h('span.nav-icon', {}, icon(t.icon, t.emoji)), h('span.nav-label', {}, t.label), h('span.nav-dot'));
    navBtns[t.id] = b;
    return b;
  }));

  const content = h('main.shell-content');
  const frame = h('div.shell-frame', {}, topbar, h('div.shell-stage', {}, content), nav);
  appEl.appendChild(h('div.shell-side.shell-side-l', {}, sparkles(h('div.shell-side-deco'), 5)));
  appEl.appendChild(h('div.shell-side.shell-side-r', {}, sparkles(h('div.shell-side-deco'), 5)));
  appEl.appendChild(frame);

  // --- Tweens de números
  function setNumber(key, el, value) {
    const prev = shown[key];
    shown[key] = value;
    if (prev == null || isReduced(ctx) || prev === value) { el.textContent = compactNumber(value); return; }
    const counter = el.closest('.counter');
    if (counter) { counter.classList.remove('tb-up', 'tb-down'); void counter.offsetWidth; counter.classList.add(value > prev ? 'tb-up' : 'tb-down'); }
    cancelAnimationFrame(tweens[key]);
    const t0 = performance.now(); const dur = Math.min(1200, 400 + Math.abs(value - prev) * 2);
    const step = (now) => {
      const t = (now - t0) / dur;
      el.textContent = compactNumber(tweenAt(prev, value, t));
      if (t < 1) tweens[key] = requestAnimationFrame(step);
    };
    tweens[key] = requestAnimationFrame(step);
  }

  function refreshTop() {
    const p = playerSnapshot(ctx);
    if (shown.level != null && p.level > shown.level) { levelEl.classList.remove('pop-in'); void levelEl.offsetWidth; levelEl.classList.add('pop-in'); }
    shown.level = p.level;
    levelEl.textContent = String(p.level);
    xpBar.querySelector('.progress-fill').style.setProperty('--p', String(p.xpPct));
    xpText.textContent = p.isMax ? '¡Nivel máximo!' : `${compactNumber(p.xp)} / ${compactNumber(p.need)}`;
    setNumber('gold', goldVal, p.gold);
    setNumber('gems', gemsVal, p.gems);
    setNumber('trophies', trophyVal, p.trophies);
  }
  let currentScreen = null;
  function refreshBadges() {
    const b = computeNavBadges(ctx);
    // En el Inicio los logros por recoger ya se avisan en su cuadrado «Logros»: la pestaña cuenta solo las misiones
    // (igual que el botón redondo «Misiones»), para no mostrar el mismo premio dos o tres veces en la misma pantalla.
    if (currentScreen?.id === 'home') b.missions = b.missionsOnly || 0;
    for (const [id, btn] of Object.entries(navBtns)) {
      const slot = btn.querySelector('.nav-dot');
      const n = b[id] || 0;
      // (3.0: los relojes de los cofres empiezan solos, ya no hay aviso «⏳ ¡Empieza a abrir un cofre!».)
      const key = String(n);
      if (slot.dataset.n === key) continue;
      slot.dataset.n = key;
      clear(slot);
      const d = dot(n);
      if (d) slot.appendChild(d);
    }
  }
  function applySettings() {
    const rm = isReduced(ctx);
    document.body.classList.toggle('reduced-motion', rm);
  }
  let pending = null;
  function refresh() {
    pending = null;
    try { refreshTop(); } catch (e) { console.warn('[shell] barra superior', e); }
    try { refreshBadges(); } catch (e) { console.warn('[shell] avisos', e); }
    applySettings();
  }
  const schedule = () => { if (!pending) pending = setTimeout(refresh, 60); };
  for (const evt of ['state:changed', 'wallet:changed', 'trophies:changed', 'player:levelUp', 'chest:opened', 'chest:added', 'chest:ready', 'card:upgraded', 'card:unlocked', 'mission:completed', 'mission:claimed', 'achievement:unlocked', 'cosmetic:equipped', 'shop:purchased', 'profile:changed']) ctx.bus.on(evt, schedule);
  ctx.bus.on('app:ready', schedule);

  // --- Pantalla activa (currentScreen se declara arriba: refreshBadges la lee)
  function onScreen(screen) {
    currentScreen = screen;
    const showTop = screen?.showTopBar !== false;
    const showNav = screen?.showNav !== false;
    appEl.classList.toggle('no-topbar', !showTop);
    appEl.classList.toggle('no-nav', !showNav);
    appEl.dataset.screen = screen?.id || '';
    const active = activeTabFor(screen?.id);
    for (const [id, btn] of Object.entries(navBtns)) btn.classList.toggle('active', id === active);
    const theme = musicFor(screen);
    if (theme) { try { ctx.audio?.playMusic?.(theme); } catch { /* nada */ } }
    schedule();
  }

  // --- Primer gesto → desbloquea audio. Clic global en botones.
  const unlockOnce = () => {
    try { ctx.audio?.unlock?.(); } catch { /* nada */ }
    if (safe(() => ctx.audio?.unlocked, false)) { document.removeEventListener('pointerdown', unlockOnce, true); document.removeEventListener('keydown', unlockOnce, true); }
  };
  document.addEventListener('pointerdown', unlockOnce, true);
  document.addEventListener('keydown', unlockOnce, true);
  document.addEventListener('click', (e) => {
    const b = e.target?.closest?.('.btn, .tab, .chip, .seg button, .modal-close');
    if (b && !b.disabled && !b.classList.contains('no-sfx')) sfx(ctx, 'click');
  }, true);

  // Pantalla completa móvil: evita que el teclado virtual deje la vista desplazada.
  window.addEventListener('resize', () => { appEl.style.setProperty('--vh', `${window.innerHeight * 0.01}px`); });

  refresh();
  return {
    content, topbar, nav,
    onScreen, refresh,
    openMore: () => openMoreMenu(ctx),
    get currentScreen() { return currentScreen; },
  };
}

// ------------------------------------------------------------------ Píldoras de recompensa (compartido)

/** Texto de un valor de recompensa: número o rango [min, max]. */
export function rangeText(v) {
  if (Array.isArray(v)) { const [a, b] = v; return a === b ? compactNumber(a) : `${compactNumber(a)}–${compactNumber(b)}`; }
  return compactNumber(v);
}
const hasValue = (v) => (Array.isArray(v) ? v.some((x) => x > 0) : v > 0);

/** Cómo se llama cada tipo de cosmético al ganarlo («Nuevo emote: ¡Uy!»). */
export const COSMETIC_KIND = { emote: 'Nuevo emote', avatar: 'Nuevo avatar', profileFrame: 'Nuevo marco', towerSkin: 'Nuevas torres', battlefield: 'Nuevo campo',
  cardFrame: 'Nuevo marco de cartas', victoryEffect: 'Nuevo efecto de victoria', celebration: 'Nueva celebración', profileBackground: 'Nuevo fondo', title: 'Nuevo título',
  tdScoreEffect: 'Nuevo efecto de touchdown', tdStadiumSkin: 'Nueva decoración de estadio' };

/** Lista normalizada de piezas de una recompensa genérica (§6.8) o de una tabla de recompensas. */
export function rewardParts(reward = {}, content = {}) {
  const parts = [];
  if (!reward || typeof reward !== 'object') return parts;
  if (hasValue(reward.gold)) parts.push({ kind: 'gold', icon: 'gold', emoji: '💰', text: rangeText(reward.gold) });
  if (hasValue(reward.gems)) parts.push({ kind: 'gems', icon: 'gems', emoji: '💎', text: rangeText(reward.gems) });
  if (hasValue(reward.xp)) parts.push({ kind: 'xp', icon: 'xp', emoji: '⭐', text: `${rangeText(reward.xp)} XP` });
  if (hasValue(reward.trophies)) parts.push({ kind: 'trophy', icon: 'trophy', emoji: '🏆', text: `+${rangeText(reward.trophies)}` });
  if (reward.chest) { const c = content.rewards?.chestsById?.[reward.chest]; parts.push({ kind: 'chest', image: c?.image, emoji: '🎁', text: c?.name || 'Cofre', color: c?.color }); }
  else if (reward.chestChance > 0) parts.push({ kind: 'chest', icon: 'chests', emoji: '🎁', text: reward.chestChance >= 1 ? 'Cofre' : `Cofre ${Math.round(reward.chestChance * 100)} %` });
  if (reward.cosmetic) { const c = content.cosmeticsById?.[reward.cosmetic]; parts.push({ kind: 'cosmetic', image: cosmeticImage(c), emoji: c?.emoji || '🎨', text: c ? `${COSMETIC_KIND[c.type] || 'Nuevo objeto'}: ${c.name}` : 'Cosmético' }); }
  for (const c of reward.cards || []) { const d = content.cardsById?.[c.id]; parts.push({ kind: 'card', image: d?.art, emoji: d?.emoji || '🃏', text: `${d?.name || 'Carta'} ×${c.shards || 1}`, color: d?.color }); }
  if (reward.shards?.amount) parts.push({ kind: 'card', emoji: '🃏', text: `${reward.shards.amount} fragmentos` });
  return parts;
}
/** opts.event: vista previa de un premio aún no dado → valores con el bonus del evento activo, marcados con 🎉. */
export function rewardPills(ctx, reward, opts = {}) {
  let boostedKeys = []; let eventName = null;
  if (opts.event && reward && typeof reward === 'object') {
    const p = safe(() => ctx.rewards?.preview?.(reward), null);
    if (p?.boosted) {
      boostedKeys = ['gold', 'gems', 'xp'].filter((k) => reward[k] != null && JSON.stringify(reward[k]) !== JSON.stringify(p.reward[k]));
      eventName = p.eventName; reward = p.reward;
    }
  }
  return rewardParts(reward, ctx.content || {}).slice(0, opts.max || 8).map((p) => {
    const boost = boostedKeys.includes(p.kind);
    return h(`span.reward-pill.rp-${p.kind}${boost ? '.rp-boost' : ''}`, boost ? { title: `¡Con el bonus de ${eventName || 'evento'}!` } : {},
      p.image ? imgWithFallback(p.image, { emoji: p.emoji, color: p.color || '#5b6ee1', className: 'rp-img', alt: '' }) : h('span.rp-icon', {}, icon(p.icon, p.emoji)),
      h('span.rp-text', {}, boost ? `${p.text} 🎉` : p.text));
  });
}
