// Pantalla de inicio («lobby»): estandarte del jugador, botones laterales redondos, maqueta de la arena actual,
// bandeja de cofres, fila de acción (mazo · ¡BATALLA! · modos), tutorial de bienvenida y celebraciones
// (subida de nivel, nueva arena, cartas nuevas).
import { clear } from '../dom.js';
import { h, icon, imgWithFallback, rewardPills, sfx, dot, sparkles, burst, openMoreMenu, computeNavBadges, isReduced } from '../components/shell.js';
import { modeLockState, getLockInfo, launchMode, startLadder, ladderMode } from './play.js';
import { modeBadge } from './competitiveFx.js';
import { clanBadgeInfo, maybeStartClanBackground } from '../clanClient.js';
import { onlinePrizeCount } from '../onlineHub.js';
import { puente } from '../../../casa/puente.js';

// ------------------------------------------------------------------ Lógica pura

/** Progreso hacia la siguiente arena. arenas ordenadas; unlocked = ids; → { current, next, pct, have, need } */
export function arenaProgress(arenas = [], unlocked = [], trophies = 0) {
  const un = arenas.filter((a) => unlocked.includes(a.id));
  const current = un[un.length - 1] || arenas[0] || null;
  const next = arenas.find((a) => !unlocked.includes(a.id)) || null;
  if (!next) return { current, next: null, pct: 1, have: trophies, need: 0 };
  const to = next.trophiesRequired || 0;
  // La barra dice «trofeos / trofeos de la siguiente arena» (p. ej. 2650 / 4200), así que se llena en esa misma escala
  // (desde 0): lo que se lee y lo que se ve coinciden, también si una partida antigua tiene arenas abiertas por encima.
  const pct = to > 0 ? Math.max(0, Math.min(1, trophies / to)) : 1;
  return { current, next, pct, have: trophies, need: Math.max(0, to - trophies) };
}

/** Días/horas restantes de un evento, en texto (compartido con la tienda para que ambos digan lo mismo). */
export { timeLeftText } from '../../core/time.js';
import { fmt } from '../../core/util.js';
import { timeLeftText } from '../../core/time.js';
import { convertedPills, CONVERTED_NOTE } from './missions.js';
import { showEventNotices } from './events.js';
import { installTokenFeed } from '../eventsView.js';
import { openChestModal, chestStatusEl, startChestTicker, isLessonChest } from './chests.js';
import { framedAvatar, titleRibbon } from './cosmeticArt.js';
import { takeClassMathNotice } from '../classMathClient.js';

export const TUTORIAL_STEPS = [
  { id: 'welcome', emoji: '👑', title: '¡Bienvenido al reino!', text: 'Eres un aprendiz de héroe. Usa tus cartas y el poder de las <b>multiplicaciones</b> para ganar batallas y descubrir los 8 reinos.', scene: ['🏰', '✖️', '🏰'] },
  { id: 'cards', emoji: '🃏', title: 'Pon tus cartas', text: 'Toca una carta de tu mano y después toca <b>tu lado del campo</b> (la mitad de abajo). ¡Tus tropas caminarán solas hacia las torres del rival!', scene: ['🃏', '👉', '🛡️'] },
  { id: 'energy', emoji: '💧', title: 'La energía', text: 'Cada carta cuesta <b>energía</b> (el número de la gota). La energía se rellena sola con el tiempo. ¡Espera a tener suficiente!', scene: ['💧', '💧', '💧'] },
  { id: 'towers', emoji: '🏰', title: 'Derriba las torres', text: 'Destruye las torres del rival para ganar <b>coronas</b> 👑. Si derribas la torre del rey, ¡ganas al momento! Gana quien tenga más coronas (si hay empate, ¡quien tenga más vida en sus torres!).', scene: ['🏹', '💥', '🏰'] },
  { id: 'math', emoji: '✖️', title: '¡Multiplica y potencia!', text: 'Algunas cartas tienen un símbolo <b>×</b> mágico. Al usarlas aparece una multiplicación: si aciertas, ¡salen <b>potenciadas</b>! Si fallas no pasa nada: la carta sale igual y aprendes la respuesta.', scene: ['7 × 8', '=', '56 ⚡'] },
];

/**
 * Accesos del Inicio («lobby») y dónde está cada uno. badge = clave de lobbyBadges().
 * Todo destino del Inicio antiguo sigue aquí (o en la barra inferior / el menú ☰).
 *  - squares: botones cuadrados junto al estandarte del jugador.
 *  - left / right: botones redondos a los lados de la arena.
 */
export const LOBBY_LINKS = {
  squares: [
    { id: 'achievements', label: 'Logros', aria: 'Logros', emoji: '🏅', badge: 'achievements' },
    { id: 'more', label: 'Menú', aria: 'Menú: ajustes, estadísticas y zona del profesor', emoji: '☰' },
  ],
  left: [
    { id: 'trophyRoad', label: 'Camino', aria: 'Camino de trofeos', art: 'assets/ui/home/icon_trophy_road.webp', emoji: '🛤️', badge: 'road' },
  ],
  right: [
    { id: 'event', label: 'Evento', aria: 'Eventos', art: 'assets/ui/home/icon_event.webp', emoji: '🎪', screen: 'events' },
    { id: 'missions', label: 'Misiones', aria: 'Misiones y logros', art: 'assets/ui/home/icon_missions.webp', emoji: '📜', badge: 'missions' },
  ],
};
/** Pantallas a las que se llega desde el Inicio (además de la barra inferior: shop, cards, chests, missions; towerTroops va por Cartas › Mazos). */
export const LOBBY_DESTINATIONS = ['arenas', 'play', 'decks', 'daily', 'profile', 'chests', 'chestOpen', 'shop',
  ...LOBBY_LINKS.squares.map((l) => l.id), ...LOBBY_LINKS.left.map((l) => l.id), ...LOBBY_LINKS.right.map((l) => l.screen || l.id)];

/** Tiempo restante corto para una ficha: «13 días», «1 día», «5 h», «¡Hoy!» ('' si no hay fecha). Con «días» entero: «d» no lo entiende un niño de 8 años. */
export function shortTimeLeft(end, now = Date.now()) {
  const t = Date.parse(end);
  if (!Number.isFinite(t)) return '';
  const ms = t - now;
  if (ms <= 0) return '';
  const d = Math.floor(ms / 86400000);
  if (d >= 1) return `${d} ${d === 1 ? 'día' : 'días'}`;
  const hh = Math.floor(ms / 3600000);
  return hh >= 1 ? `${hh} h` : '¡Hoy!';
}

/** Orden de los cofres en la bandeja del Inicio: primero los listos, luego el que se abre, luego los cerrados (estable). */
export function trayOrder(list = []) {
  const rank = { ready: 0, unlocking: 1, locked: 2 };
  return list.map((c, i) => ({ c, i })).sort((a, b) => ((rank[a.c?.status] ?? 0) - (rank[b.c?.status] ?? 0)) || a.i - b.i).map((x) => x.c);
}

// ------------------------------------------------------------------ Tutorial

/**
 * Tutorial de bienvenida. Con onPlay, el último botón («¡A jugar!») lleva a la primera batalla;
 * sin él (repaso desde Ajustes) solo cierra («¡Entendido!»).
 */
export function openTutorial(ctx, { onDone, onPlay } = {}) {
  let i = 0;
  let m = null;
  const stage = h('div.tuto');
  // Guía rápida (repaso): ya no marca nada en la partida; el tutorial guiado vive en src/progression/tutorial.js.
  const finish = (how = 'done') => {
    sfx(ctx, 'levelUp');
    m?.close(how);
  };
  const render = () => {
    const st = TUTORIAL_STEPS[i];
    const last = i === TUTORIAL_STEPS.length - 1;
    clear(stage);
    const scene = h('div.tuto-scene', {}, st.scene.map((x, k) => h('span.tuto-scene-item', { style: { animationDelay: `${k * 140}ms` } }, x)));
    sparkles(scene, 5);
    stage.append(
      h('div.tuto-hero', {}, h('span.tuto-emoji', {}, st.emoji)),
      h('h2.tuto-title', {}, st.title),
      scene,
      h('p.tuto-text', { html: st.text }),
      h('div.tuto-dots', {}, TUTORIAL_STEPS.map((_, k) => h(`span.tuto-dot${k === i ? '.active' : ''}`))),
      h('div.tuto-actions', {},
        i > 0 ? h('button.btn.btn-blue', { onclick: () => { i--; sfx(ctx, 'whoosh'); render(); } }, '← Atrás') : h('button.btn.btn-ghost', { onclick: () => finish('skip') }, 'Saltar'),
        h(`button.btn.${last ? 'btn-primary.btn-big' : 'btn-green'}`, { onclick: () => { if (last) finish(onPlay ? 'play' : 'done'); else { i++; sfx(ctx, 'whoosh'); render(); } } }, last ? (onPlay ? '¡A jugar!' : '¡Entendido!') : 'Siguiente →')));
  };
  render();
  m = ctx.ui.modal.open({ content: stage, className: 'tuto-modal', dismissable: false, onClose: (v) => { if (v === 'play' && onPlay) onPlay(); else onDone?.(); } });
  return m;
}

// ------------------------------------------------------------------ Celebraciones (cola global)

const celebrate = { installed: false, queue: [], cards: [], troops: [], showing: false, timer: null, shownArenas: new Set(), announced: new Set() };

function canCelebrate(ctx) {
  const sc = ctx.shell?.currentScreen;
  if (!sc || sc.showNav === false) return false;
  // El tutorial guiado tiene prioridad: las celebraciones esperan a que el Profe Búho termine.
  if (ctx.tutorialUi?.busy?.()) return false;
  if ((ctx.ui.modal?.count || 0) !== 0) return false;
  if (document.querySelector('.cp-celebrate')) return false;   // la celebración de las 10.000 copas va a pantalla completa
  // Deja que terminen los avisos (misiones, logros…) para que no tapen la ventana; como mucho unos segundos.
  const busy = (ctx.ui.toast?.pending || 0) > 0 || (document.getElementById('toast-layer')?.childElementCount || 0) > 0;
  if (!busy) { celebrate.waitSince = 0; return true; }
  celebrate.waitSince ||= Date.now();
  if (Date.now() - celebrate.waitSince > 7000) { celebrate.waitSince = 0; return true; }
  return false;
}
/** ¿Se puede abrir ya la ventana de «Novedades»? (sin tutorial ni otra ventana abierta; los toasts no la frenan). */
function newsCanShow(ctx) {
  const sc = ctx.shell?.currentScreen;
  if (!sc || sc.showNav === false) return false;
  if (ctx.tutorialUi?.busy?.()) return false;
  if (document.querySelector('.cp-celebrate')) return false;
  return (ctx.ui.modal?.count || 0) === 0;
}
function pump(ctx, delay = 500) {
  clearTimeout(celebrate.timer);
  celebrate.timer = setTimeout(() => {
    if (celebrate.showing) return;
    // «Novedades» (partida migrada): SOLO en el Inicio y nada más cargar, antes que los avisos (no espera a que se vayan
    // los toasts, que la retrasaban ~7 s y la hacían saltar encima de otra pantalla). Si el niño ya ha salido del
    // Inicio, se queda en la cola hasta que vuelva.
    const newsAt = celebrate.queue.findIndex((q) => q.type === 'news');
    if (newsAt >= 0 && ctx.router?.current === 'home' && newsCanShow(ctx)) {
      celebrate.queue.splice(newsAt, 1);
      celebrate.showing = true;
      const done = () => { celebrate.showing = false; pump(ctx, 350); };
      try { showNews(ctx, done); } catch (e) { console.error(e); done(); }
      return;
    }
    // Las arenas de la migración salen seguidas de «Novedades» (como ella, sin esperar a que se vayan los avisos).
    const migratedNext = ctx.router?.current === 'home' && celebrate.queue.some((q) => q.type === 'arena' && q.migrated);
    if (!(migratedNext ? newsCanShow(ctx) : canCelebrate(ctx))) { if (celebrate.queue.length || celebrate.cards.length || celebrate.troops.length) pump(ctx, 600); return; }
    // Tropas de torre nuevas: «¡Nueva tropa de torre: X!». Si viene una ventana de arena nueva, esperan a que se
    // cierre (un aviso encima tapaba sus botones) y se omiten las que esa ventana ya ha enseñado.
    // Solo en el Inicio (hablan de su tarjeta) y solo las que siguen sin ver: si el niño ya abrió la pantalla Tropa de
    // torre, o se ha ido a otra pantalla (p. ej. un combate), el aviso se descarta (opts.stale) o se quita (dismiss).
    if (celebrate.troops.length && !celebrate.queue.some((q) => q.type === 'arena') && ctx.router?.current === 'home') {
      const unseenNow = () => { try { return new Set(ctx.towerTroops?.unseen?.() || []); } catch { return new Set(); } };
      const unseen = unseenNow();
      const troops = celebrate.troops.splice(0).map((id) => ctx.content.towerTroopsById?.[id])
        .filter((t) => t && unseen.has(t.id) && !celebrate.shownArenas.has(t.unlockArena) && !celebrate.announced.has(t.id));
      troops.forEach((t) => celebrate.announced.add(t.id));
      const stale = () => ctx.router?.current !== 'home' || !troops.some((t) => unseenNow().has(t.id));
      const opts = { type: 'reward', tag: TROOP_TOAST_TAG, stale };
      if (troops.length > 1) ctx.ui.toast.show(`¡Tienes ${troops.length} tropas de torre nuevas! Míralas en el botón «Tropa» del Inicio.`, { ...opts, icon: '🏰', duration: 4600 });
      else if (troops.length) ctx.ui.toast.show(`¡Nueva tropa de torre: ${troops[0].name}! Elígela en el botón «Tropa» del Inicio.`, { ...opts, icon: troops[0].emoji || '🏰', duration: 4200 });
      if (troops.length && celebrate.queue.length) { pump(ctx, 400); return; }
    }
    // Las cartas que trae una arena nueva ya salen (con su nombre) en la ventana de la arena: sin aviso aparte.
    const shownByArena = new Set(celebrate.queue.filter((q) => q.type === 'arena').flatMap((q) => ctx.content.arenasById?.[q.arenaId]?.unlockCards || []));
    const ids = celebrate.cards.splice(0).filter((id) => !shownByArena.has(id));
    if (ids.length) {
      const first = ctx.content.cardsById?.[ids[0]];
      ctx.ui.toast.show(ids.length > 1 ? `¡${ids.length} cartas nuevas en tu colección!` : `¡Carta nueva: ${first?.name || 'sorpresa'}!`, { icon: first?.emoji || '🃏', type: 'reward', duration: 3000 });
      // Si después viene una ventana, espera a que el aviso termine.
      if (celebrate.queue.length) { pump(ctx, 400); return; }
    }
    // Evento terminado (3.5): fichas cambiadas por oro y premios del Camino recogidos solos. Una ventana por evento.
    const evAt = celebrate.queue.findIndex((q) => q.type === 'eventEnded');
    if (evAt >= 0) {
      celebrate.queue = celebrate.queue.filter((q) => q.type !== 'eventEnded');
      let notices = [];
      try { notices = ctx.events?.consumeNotices?.() || []; } catch { notices = []; }
      if (notices.length) {
        celebrate.showing = true;
        const done = () => { celebrate.showing = false; pump(ctx, 350); };
        showEventNotices(ctx, notices).then(done, done);
        return;
      }
    }
    // Fuera del Inicio, las «Novedades» esperan (no se mezclan con las demás ventanas).
    const heldNews = celebrate.queue.filter((q) => q.type === 'news');
    if (heldNews.length) celebrate.queue = celebrate.queue.filter((q) => q.type !== 'news');
    const next = takeCelebration(celebrate.queue, (id) => ctx.content.arenasById?.[id]?.order || 0);
    if (heldNews.length) celebrate.queue.unshift(...heldNews);
    if (!next) { if (heldNews.length && ctx.router?.current === 'home') pump(ctx, 600); return; }
    celebrate.showing = true;
    const done = () => { celebrate.showing = false; pump(ctx, 350); };
    try {
      if (next.type === 'level') showLevelUp(ctx, next, done);
      else if (next.type === 'arena') showArenaUnlocked(ctx, next, done);
      else if (next.type === 'news') showNews(ctx, done);
      else done();
    } catch (e) { console.error(e); done(); }
  }, delay);
}

/** Suma recompensas genéricas (oro/gemas/xp y listas de cofres y cosméticos). */
export function sumRewards(list = []) {
  const out = { gold: 0, xp: 0, chests: [], cosmetics: [] };
  for (const r of list) {
    if (!r) continue;
    for (const k of ['gold', 'xp']) if (typeof r[k] === 'number') out[k] += r[k];
    if (r.chest) out.chests.push(r.chest);
    if (r.cosmetic) out.cosmetics.push(r.cosmetic);
  }
  return out;
}
/**
 * Saca la siguiente celebración de la cola juntando las del mismo tipo que esperan:
 * varias subidas de nivel → una (nivel final + premios sumados); varias arenas → una (la más alta + cuántas más).
 * queue: [{ type: 'level'|'arena', ... }] (se modifica).
 */
export function takeCelebration(queue, arenaOrder = (id) => 0) {
  const first = queue.shift();
  if (!first) return null;
  // Arenas que trajo la migración de una partida antigua (2.0): se celebran UNA A UNA, de la más baja a la más alta.
  if (first.type === 'arena' && first.migrated) {
    for (let i = 0; i < queue.length; i++) if (queue[i].type === 'arena' && queue[i].arenaId === first.arenaId) { queue.splice(i, 1); i--; }
    return { type: 'arena', arenaId: first.arenaId, arenaIds: [first.arenaId], count: 1, migrated: true };
  }
  const same = [first];
  for (let i = 0; i < queue.length; i++) if (queue[i].type === first.type) { same.push(queue[i]); queue.splice(i, 1); i--; }
  if (first.type === 'level') {
    const levels = same.map((x) => x.level || 0);
    return { type: 'level', level: Math.max(...levels), from: Math.min(...levels), count: same.length, rewards: same.map((x) => x.reward).filter(Boolean),
      converted: same.flatMap((x) => x.summary?.convertedChests || []) };
  }
  if (first.type === 'arena') {
    const ids = [...new Set(same.map((x) => x.arenaId).filter(Boolean))].sort((a, b) => arenaOrder(a) - arenaOrder(b));
    return { type: 'arena', arenaId: ids[ids.length - 1] || first.arenaId, arenaIds: ids, count: ids.length };
  }
  return first;
}

function showLevelUp(ctx, { level, count = 1, rewards = [], reward, converted = [] }, done) {
  const hero = h('div.celebrate-hero.celebrate-level', {}, h('div.celebrate-rays'), h('div.celebrate-star', {}, h('span', {}, String(level))));
  sparkles(hero, 8);
  const all = reward ? [reward, ...rewards] : rewards;
  const sum = sumRewards(all);
  // Cofres que no cabían (cofrera llena): se muestran como «Cofre → oro», no como cofre recibido.
  for (const cv of converted) { const i = sum.chests.indexOf(cv.chestId); if (i >= 0) sum.chests.splice(i, 1); }
  const pills = [
    ...rewardPills(ctx, { gold: sum.gold, xp: sum.xp }, { event: true }),
    ...sum.chests.flatMap((c) => rewardPills(ctx, { chest: c })),
    ...convertedPills(ctx, converted),
    ...sum.cosmetics.flatMap((c) => rewardPills(ctx, { cosmetic: c })),
  ];
  const body = h('div.celebrate', {}, hero,
    h('h2.celebrate-title', {}, count > 1 ? `¡Has subido ${count} niveles!` : '¡Has subido de nivel!'),
    h('p.celebrate-text', {}, `Ahora eres nivel ${level}. ¡Tus aventuras te hacen más fuerte!`),
    pills.length ? h('div.celebrate-rewards', {}, h('div.celebrate-sub', {}, count > 1 ? 'Tus premios:' : 'Tu premio:'), h('div.row.center-row', {}, pills)) : null,
    converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null,
    newModesAt(ctx, level, count).length ? h('div.celebrate-unlocks', {}, newModesAt(ctx, level, count).map((m) => h('span.celebrate-unlock', {}, `${m.icon || '🎮'} ¡Nuevo modo: ${m.name}!`))) : null);
  sfx(ctx, 'levelUp');
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal', onClose: done, actions: [{ label: '¡Genial!', primary: true }] });
  requestAnimationFrame(() => burst(hero, { count: 26 }));
}
/** Modos que se desbloquean al llegar a los niveles (level-count, level]. */
function newModesAt(ctx, level, count = 1) {
  return (ctx.content.modes || []).filter((m) => m.enabled !== false && (m.unlock?.playerLevel || 1) > level - count && (m.unlock?.playerLevel || 1) <= level && (m.unlock?.playerLevel || 1) > 1);
}

function showArenaUnlocked(ctx, { arenaId, arenaIds = [], count = 1, migrated = false }, done) {
  const a = ctx.content.arenasById?.[arenaId];
  if (!a) { done(); return; }
  const ids = arenaIds.length ? arenaIds : [arenaId];
  // Ya celebrada: fuera de la lista guardada de celebraciones pendientes (arenas que dio la migración).
  try { ctx.arenas?.markCelebrated?.(ids); } catch { /* nada */ }
  let stepText = '';
  if (migrated) {
    celebrate.migratedShown = (celebrate.migratedShown || 0) + 1;
    const total = Math.max(celebrate.migratedShown, celebrate.migratedTotal || 0);
    if (total > 1) stepText = ` · ${celebrate.migratedShown} de ${total}`;
  }
  // Las tropas de torre de estas arenas salen en esta ventana: sin aviso aparte después.
  for (const id of ids) celebrate.shownArenas.add(id);
  for (const t of newTroopsAt(ctx, ids)) celebrate.announced.add(t.id);
  // (las cartas de la arena principal, la más alta, van primero; luego las de las otras arenas, de la más alta a la más baja)
  const newCards = [arenaId, ...ids.filter((id) => id !== arenaId).reverse()].flatMap((id) => ctx.content.arenasById?.[id]?.unlockCards || []).map((id) => ctx.content.cardsById?.[id]).filter(Boolean);
  const hero = h('div.celebrate-hero.celebrate-arena', {}, h('div.celebrate-rays'),
    imgWithFallback(a.banner, { emoji: '🏟️', color: a.theme?.primary || '#4caf50', className: 'celebrate-banner', alt: a.name }));
  sparkles(hero, 8);
  const mini = (d) => {
    let el = null;
    try { el = ctx.ui.cardView?.renderCardMini?.(d, { size: 's' }) || null; } catch { el = null; }
    if (!el) return null;
    return h('div.celebrate-card', {}, el, h('span.celebrate-card-name', {}, d.name));
  };
  const body = h('div.celebrate', {}, hero,
    h('div.ribbon.ribbon-gold.celebrate-ribbon', {}, count > 1 ? `¡${count} arenas nuevas!` : `¡Nueva arena!${stepText}`),
    h('h2.celebrate-title', {}, a.name),
    // La tropa de torre nueva, justo bajo el título: así se ve sin desplazar la ventana (en pantallas bajas las
    // cartas de abajo pueden quedar fuera de la vista).
    newTroopsAt(ctx, ids).length ? h('div.celebrate-unlocks.is-top', {}, newTroopsAt(ctx, ids).map((t) => h('span.celebrate-unlock', {}, `${t.emoji || '🏰'} ¡Nueva tropa de torre: ${t.name}!`))) : null,
    h('p.celebrate-text', {}, count > 1 ? `¡Has viajado muy lejos! También se han abierto: ${ids.filter((id) => id !== a.id).map((id) => ctx.content.arenasById?.[id]?.name).filter(Boolean).join(', ')}.` : (a.description || '¡Un nuevo reino te espera!')),
    newCards.length ? h('div.celebrate-sub', {}, '¡Estas cartas ya pueden salirte en los cofres!') : null,
    newCards.length ? h('div.celebrate-cards', {}, newCards.slice(0, count > 1 ? 8 : 6).map((d) => mini(d) || h('span.reward-pill', {}, `${d.emoji || '🃏'} ${d.name}`))) : null,
    null);
  sfx(ctx, 'unlock');
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal', onClose: done,
    actions: [{ label: 'Ver arenas', onClick: () => { setTimeout(() => ctx.router.go('arenas'), 50); } }, { label: '¡Vamos!', primary: true }] });
  requestAnimationFrame(() => burst(hero, { count: 30 }));
}

/**
 * «Novedades» de la 2.0 (una vez) para las partidas migradas con el regalo de bienvenida (meta.update2Gift). Si la
 * partida venía de la 1.0, resume también lo de la 1.1.0 (cartas y Cofre del Festival): una sola ventana, no dos.
 */
function showNews2(ctx, done) {
  const c = ctx.content;
  const meta = ctx.store.get()?.meta || {};
  const alsoFestival = !!meta.festivalGift && !meta.newsSeen;
  const newArenas = (c.arenas || []).filter((a) => a.since === '2.0.0');
  const lastArena = (c.arenas || [])[(c.arenas || []).length - 1];
  const newCards = (c.cards || []).filter((d) => d.since === '2.0.0' || (alsoFestival && d.since === '1.1.0'));
  const newLegend = (c.cards || []).filter((d) => d.since === '2.0.0' && d.rarity === 'legendary').length;
  const opened = (ctx.store.get()?.arenas?.pendingCelebrations || []).length;
  const unlockAt = Number(c.competitive?.mode?.unlock?.trophies) || 10000;
  const compOpen = !!ctx.competitive?.isUnlocked?.() || !!ctx.store.get()?.competitive?.unlocked;
  const chestName = c.rewards?.chestsById?.legendary?.name || 'Cofre legendario';
  let giftHere = false; let giftWaiting = false; let festHere = false;
  try { const l = ctx.chests.list() || []; giftHere = l.some((x) => x.source === 'gift:update_2_0' || x.gift === 'update_2_0'); festHere = l.some((x) => x.source === 'gift:festival_reinos' || x.gift === 'festival_reinos'); } catch { /* nada */ }
  try { giftWaiting = (ctx.chests.pending?.() || []).some((p) => p.source === 'gift:update_2_0'); } catch { /* nada */ }
  const items = [
    ['🏟️', `¡${newArenas.length} arenas nuevas! Ya son ${(c.arenas || []).length}, hasta ${lastArena?.name || 'la última'} (${fmt(lastArena?.trophiesRequired)} 🏆).`],
    opened ? ['🔓', opened > 1 ? `Con tus trofeos ya has abierto ${opened} arenas nuevas. ¡Ahora te las enseñamos!` : 'Con tus trofeos ya has abierto una arena nueva. ¡Ahora te la enseñamos!'] : null,
    newCards.length ? ['🃏', `¡${newCards.length} cartas nuevas${newLegend ? `, con ${newLegend} legendarias con poderes especiales` : ''}!`] : null,
    ['🏆', compOpen ? '¡Ya tienes abierto el Competitivo! Sube de liga contra rivales IA.' : `Con ${fmt(unlockAt)} copas se abre el Competitivo: ligas contra rivales IA.`],
    giftHere ? ['🎁', `Regalo de bienvenida: un ${chestName} listo para abrir en Cofres.`]
      : giftWaiting ? ['🎁', `Regalo de bienvenida: un ${chestName}, que llegará en cuanto haya sitio en tus cofres.`]
        : ['🎁', '¡Gracias por volver a jugar!'],
    alsoFestival && festHere ? ['🎪', '¡Y tu Cofre del Festival también te espera en Cofres!'] : null,
    ['💾', 'Tus cartas, cofres, monedas y trofeos siguen igual: ¡no has perdido nada!'],
  ].filter(Boolean);
  const hero = h('div.celebrate-hero.celebrate-level', {}, h('div.celebrate-rays'), h('div.celebrate-star', {}, h('span', {}, '🏆')));
  sparkles(hero, 8);
  const body = h('div.celebrate.home-news', {}, hero,
    h('div.ribbon.ribbon-gold.celebrate-ribbon', {}, '¡Novedades!'),
    h('h2.celebrate-title', {}, '¡Bienvenido al Camino hacia las 10.000 copas!'),
    h('ul.home-news-list', {}, items.map(([i, t]) => h('li', {}, h('span.home-news-i', {}, i), h('span', {}, t)))));
  const markSeen = () => { try { ctx.store.update((sv) => { sv.meta = sv.meta || {}; sv.meta.newsSeen = '2.0.0'; }); } catch { /* nada */ } };
  sfx(ctx, 'unlock');
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal', onClose: () => { markSeen(); done(); },
    actions: [
      (giftHere || festHere) ? { label: '🎁 Ver cofres', onClick: () => { setTimeout(() => ctx.router.go('chests'), 50); } } : { label: '🏟️ Ver arenas', onClick: () => { setTimeout(() => ctx.router.go('arenas'), 50); } },
      { label: '¡Genial!', primary: true }] });
  requestAnimationFrame(() => burst(hero, { count: 26 }));
}

/** «Novedades» (una vez) para las partidas que vienen de antes de la actualización 1.1.0 (migradas con regalo). */
function showNews(ctx, done) {
  if (ctx.store.get()?.meta?.update2Gift) { showNews2(ctx, done); return; }
  const c = ctx.content;
  const newCards = (c.cards || []).filter((d) => d.since === '1.1.0').length;
  const cosN = (c.cosmetics || []).length;
  let inChests = false; let waiting = false;
  try { inChests = (ctx.chests.list() || []).some((x) => x.source === 'gift:festival_reinos' || x.gift === 'festival_reinos'); } catch { /* nada */ }
  try { waiting = (ctx.chests.pending?.() || []).some((p) => p.source === 'gift:festival_reinos'); } catch { /* nada */ }
  const items = [
    newCards ? ['🃏', `¡${newCards} cartas nuevas para tu colección!`] : null,
    ['🎨', `Más de ${Math.floor(cosN / 10) * 10} cosméticos: avatares, marcos, torres, emotes y celebraciones. ¡Salen en los cofres!`],
    ['🛤️', 'El Camino de trofeos trae premios EXCLUSIVOS. Si ya tenías los trofeos, ¡recógelos ya!'],
    inChests ? ['🎁', '¡Tu Cofre del Festival te espera en Cofres, listo para abrir!'] : waiting ? ['🎁', 'Tu Cofre del Festival llegará en cuanto abras un cofre y haya sitio.'] : null,
    ['💾', 'Tus cartas, cofres, monedas y trofeos siguen igual: ¡no has perdido nada!'],
  ].filter(Boolean);
  const hero = h('div.celebrate-hero.celebrate-level', {}, h('div.celebrate-rays'), h('div.celebrate-star', {}, h('span', {}, '🎉')));
  sparkles(hero, 8);
  const body = h('div.celebrate.home-news', {}, hero,
    h('div.ribbon.ribbon-gold.celebrate-ribbon', {}, '¡Novedades!'),
    h('h2.celebrate-title', {}, 'El Festival de los Reinos'),
    h('ul.home-news-list', {}, items.map(([i, t]) => h('li', {}, h('span.home-news-i', {}, i), h('span', {}, t)))));
  const markSeen = () => { try { ctx.store.update((sv) => { sv.meta = sv.meta || {}; sv.meta.newsSeen = '1.1.0'; }); } catch { /* nada */ } };
  sfx(ctx, 'unlock');
  ctx.ui.modal.open({ content: body, className: 'celebrate-modal', onClose: () => { markSeen(); done(); },
    actions: [
      inChests ? { label: '🎁 Ver cofres', onClick: () => { setTimeout(() => ctx.router.go('chests'), 50); } } : { label: '🛤️ Ver el Camino', onClick: () => { setTimeout(() => ctx.router.go('trophyRoad'), 50); } },
      { label: '¡Genial!', primary: true }] });
  requestAnimationFrame(() => burst(hero, { count: 26 }));
}

const TROOP_TOAST_TAG = 'towerTroopNew';

/** Tropas de torre que se desbloquean en esas arenas. */
function newTroopsAt(ctx, arenaIds = []) {
  return (ctx.content.towerTroops || []).filter((t) => arenaIds.includes(t.unlockArena));
}

/** Pone una arena en la cola de celebraciones (sin repetirla). migrated = la dio la migración de una partida antigua. */
function queueArena(arenaId, migrated = false) {
  if (celebrate.queue.some((q) => q.type === 'arena' && q.arenaId === arenaId)) return;
  celebrate.queue.push({ type: 'arena', arenaId, migrated });
  if (migrated) celebrate.migratedTotal = (celebrate.migratedTotal || 0) + 1;
}
/** ¿Quedan celebraciones del Inicio por enseñar? (la de las 10.000 copas espera a que acaben). */
export function celebrationsPending() {
  return celebrate.showing || celebrate.queue.length > 0;
}

/**
 * Instala (una sola vez) los avisos globales de celebración. main.js lo llama ANTES de «app:ready» para no perder los
 * avisos que salen en ese momento (arenas y cartas que trae la migración de una partida antigua); el Inicio lo vuelve a
 * llamar al montarse (no hace nada si ya está instalado).
 */
export function installCelebrations(ctx) {
  if (celebrate.installed) return;
  celebrate.installed = true;
  ctx.ui.celebrations = { pending: celebrationsPending };
  // Eventos 2.0: fichas ganadas (aviso / resultados) y aviso de fin de evento (también el que quedó sin ver al cerrar).
  installTokenFeed(ctx);
  const queueEnded = () => { if (!celebrate.queue.some((q) => q.type === 'eventEnded')) celebrate.queue.push({ type: 'eventEnded' }); pump(ctx, 700); };
  ctx.bus.on('events:ended', queueEnded);
  try { if ((ctx.store.get()?.events?.notices || []).length) queueEnded(); } catch { /* nada */ }
  ctx.bus.on('player:levelUp', (p) => { celebrate.queue.push({ type: 'level', level: p?.level || 1, reward: p?.reward || null, summary: p?.summary || null }); pump(ctx); });
  ctx.bus.on('arena:unlocked', (p) => { if (p?.arenaId) queueArena(p.arenaId, !!p.migrated); pump(ctx); });
  // Durante el tutorial guiado las cartas nuevas ya las presenta quien las da (el Profe Búho o la apertura del
  // cofre): sin aviso aparte, que saldría minutos después, al acabar el tutorial, como si fuera otra carta.
  ctx.bus.on('card:unlocked', (p) => {
    if (ctx.tutorialUi?.busy?.()) return;
    if (p?.cardId && !celebrate.cards.includes(p.cardId)) celebrate.cards.push(p.cardId);
    pump(ctx, 900);
  });
  ctx.bus.on('ui:navigate', (p) => {
    // El aviso de tropas nuevas habla de la tarjeta del Inicio: fuera del Inicio (o al combatir) se quita.
    if (p?.screen !== 'home') { try { ctx.ui.toast.dismiss?.(TROOP_TOAST_TAG); } catch { /* nada */ } }
    pump(ctx, 700);
  });
  // Tropa de torre nueva (al llegar a su arena): aviso de premio con un acceso a la pantalla.
  ctx.bus.on('towerTroop:unlocked', (p) => {
    if (p?.silent || !p?.id) return;
    if (!celebrate.troops.includes(p.id)) celebrate.troops.push(p.id);
    pump(ctx, 900);
  });
  // Tropas que llegaron antes de instalar los avisos (migración de una partida antigua o sincronización en app:ready):
  // un aviso agrupado una vez por sesión, hasta que se abra la pantalla Tropa de torre (la tarjeta lleva «¡Nueva!»).
  let pending = [];
  try { pending = ctx.towerTroops?.unseen?.() || []; } catch { pending = []; }
  for (const id of pending) if (!celebrate.troops.includes(id)) celebrate.troops.push(id);
  if (pending.length) pump(ctx, 1200);
  // Arenas de la migración que aún no se han celebrado (p. ej. se recargó la página antes de verlas): una a una.
  try {
    const left = (ctx.store.get()?.arenas?.pendingCelebrations || []).filter((id) => ctx.content.arenasById?.[id])
      .sort((a, b) => (ctx.content.arenasById[a].order || 0) - (ctx.content.arenasById[b].order || 0));
    for (const id of left) queueArena(id, true);
    if (left.length) pump(ctx, 800);
  } catch { /* nada */ }
  // Partida que viene de una versión anterior: «Novedades» una sola vez (la de la 2.0 incluye también lo de la 1.1.0).
  try {
    const meta = ctx.store.get()?.meta || {};
    const wants = meta.update2Gift ? meta.newsSeen !== '2.0.0' : (meta.festivalGift && !meta.newsSeen);
    if (wants && !celebrate.queue.some((q) => q.type === 'news')) { celebrate.queue.unshift({ type: 'news' }); pump(ctx, 500); }
  } catch { /* nada */ }
}

// ------------------------------------------------------------------ Pantalla («lobby»)

let rootEl = null;
let offs = [];
let homeChestTicker = null; // cuenta atrás de los cofres del Inicio (se para en unmount)
const TRAY_SLOTS = 4;
const safe = (fn, d) => { try { const v = fn(); return v ?? d; } catch { return d; } };

/** Imagen sin parpadeo al redibujar (si ya está en caché se marca cargada al momento) y con imagen de reserva. */
function art(src, { fallbackSrc = null, emoji = '✨', color = '#5b6ee1', className = '', alt = '' } = {}) {
  const wrap = h('div.img-fallback-wrap.lb-art', { class: className, style: { '--fb-color': color } });
  wrap.appendChild(h('div.img-fallback', {}, h('span', {}, emoji)));
  const load = (url, isFallback) => {
    if (!url) return;
    const img = new Image(); img.alt = alt; img.decoding = 'async'; img.draggable = false;
    img.onload = () => wrap.classList.add('loaded');
    img.onerror = () => { img.remove(); if (!isFallback && fallbackSrc) { wrap.classList.add('is-fallback'); load(fallbackSrc, true); } };
    img.src = url; wrap.appendChild(img);
    if (img.complete && img.naturalWidth) wrap.classList.add('loaded');
  };
  if (src) load(src, false);
  else if (fallbackSrc) { wrap.classList.add('is-fallback'); load(fallbackSrc, true); }
  return wrap;
}

/** Contadores de los avisos del Inicio (todos de APIs reales; 0 si un sistema falta). */
function lobbyBadges(ctx) {
  const b = computeNavBadges(ctx);
  b.cosmetics = safe(() => ctx.cosmetics?.stats?.().newCount, 0) || 0;
  return b;
}

const go = (ctx, screen, params) => { sfx(ctx, 'tap'); ctx.router.go(screen, params || {}); };

/** Estandarte del jugador: fondo de perfil, avatar con marco, nombre, título y trofeos (→ perfil). */
function playerBanner(ctx) {
  const s = ctx.store.get();
  const eq = (t) => safe(() => ctx.cosmetics.equippedDef(t), null);
  const anim = !isReduced(ctx);
  const trophies = safe(() => ctx.arenas?.trophies?.(), null) ?? s.trophies ?? 0;
  const ti = eq('title');
  const bgDef = eq('profileBackground');
  const bg = h('div.lb-banner-bg', { style: { background: bgDef?.css || 'linear-gradient(180deg,#3b6fd8,#1d3d8f)' } },
    bgDef?.image ? art(bgDef.image, { emoji: '', color: 'transparent', className: 'lb-banner-bgimg' }) : null);
  return h('button.lb-banner', { dataset: { nav: 'profile' }, 'aria-label': `Tu perfil: ${s.profile?.name || 'Aprendiz'}, ${trophies} trofeos`,
    onclick: () => go(ctx, 'profile', { section: 'style' }) },
  bg, h('div.lb-banner-shade'),
  h('div.lb-banner-av', {}, framedAvatar(ctx, eq('avatar'), eq('profileFrame'), { lazy: false, animate: anim })),
  h('div.lb-banner-info', {},
    h('b.lb-banner-name', {}, s.profile?.name || 'Aprendiz'),
    ti ? h('div.lb-banner-title', {}, titleRibbon(ti, { small: true })) : h('small.lb-banner-title.is-empty', {}, '¡Elige un título!'),
    h('div.lb-trophies.home-trophies', { dataset: { currency: 'trophies' } },
      h('span.lb-trophies-icon', {}, icon('trophy', '🏆')), h('span.lb-trophies-val', {}, fmt(trophies)))));
}

/** Botones cuadrados (Logros, ☰) y placa dorada de los Desafíos del día. */
function squaresAndPlaque(ctx, badges) {
  const sq = h('div.lb-squares', {}, LOBBY_LINKS.squares.map((l) => h(`button.lb-square.is-${l.id}`, {
    dataset: { nav: l.id }, 'aria-label': l.aria, title: l.aria,
    onclick: () => { if (l.id === 'more') openMoreMenu(ctx); else go(ctx, l.id); } },
  h('span.lb-square-icon', { 'aria-hidden': 'true' }, l.emoji), h('span.lb-square-label', {}, l.label), l.badge ? dot(badges[l.badge] || 0) : null)));
  sq.appendChild(mapSquare(ctx));
  return h('div.lb-side-top', {}, sq, puente.profe && !puente.ensena ? tutorialPlaque(ctx) : dailyPlaque(ctx));
}

/** [web] Un profe tiene aquí el tutorial, para enseñarlo cuando quiera. Los desafíos del día siguen en «Modos». */
function tutorialPlaque(ctx) {
  return h('button.lb-plaque.is-profe', { 'aria-label': 'Ver el tutorial. Cuenta de profe: todo abierto', onclick: () => { sfx(ctx, 'tap'); puente.tutorial(); } },
    h('span.lb-plaque-icon', { 'aria-hidden': 'true' }, h('span', {}, '🎓')),
    h('span.lb-plaque-body', {}, h('span.lb-plaque-title', {}, 'Ver el tutorial'), h('span.lb-plaque-sub', {}, 'Cuenta de profe: todo abierto')));
}

/** [web] Tercer botón cuadrado junto al perfil: volver al mapa de juegos de MultiGalaxia. */
function mapSquare(ctx) {
  return h('button.lb-square.is-account.hm-account', { dataset: { nav: 'mapa' }, 'aria-label': 'Volver al mapa de juegos', title: 'Volver al mapa de juegos', onclick: () => { sfx(ctx, 'tap'); puente.mapa(); } },
    h('span.lb-square-icon', { 'aria-hidden': 'true' }, '🗺️'), h('span.lb-square-label', {}, 'Mapa'));
}

function dailyPlaque(ctx) {
  const mode = (ctx.content.modes || []).find((m) => m.screen === 'daily');
  if (!ctx.daily || !mode) return null;
  const lock = modeLockState(mode, getLockInfo(ctx));
  const list = safe(() => ctx.daily.getChallenges(), []) || [];
  if (!list.length && !lock.locked) return null;
  const done = list.filter((c) => c.done).length;
  const streak = safe(() => ctx.daily.streak(), 0) || 0;
  const all = list.length && done >= list.length;
  return h(`button.lb-plaque${lock.locked ? '.is-locked' : ''}${all ? '.is-done' : ''}`, {
    dataset: { nav: 'daily' }, 'aria-label': lock.locked ? `Desafíos del día: ${lock.reason}` : `Desafíos del día: ${done} de ${list.length}`,
    onclick: () => {
      if (lock.locked) { sfx(ctx, 'error'); ctx.ui.toast.show(lock.reason, { icon: '🔒', type: 'warn' }); return; }
      go(ctx, 'daily');
    } },
  h('span.lb-plaque-icon', { 'aria-hidden': 'true' }, h('span', {}, all ? '✅' : '🌟'), lock.locked ? h('span.lb-plaque-lock', {}, '🔒') : null),
  h('span.lb-plaque-body', {},
    h('span.lb-plaque-title', {}, 'Desafíos del día'),
    lock.locked ? (/^Nivel \d+$/.test(lock.short || '')
      // Texto largo donde cabe («¡Llega al nivel 2!»); en móvil, corto («🔒 ¡Nivel 2!»). El toque explica el resto.
      ? h('span.lb-plaque-sub', {}, h('span.is-long', {}, `¡Llega al ${lock.short.toLowerCase()}!`), h('span.is-short', {}, `🔒 ¡${lock.short}!`))
      : h('span.lb-plaque-sub', {}, `🔒 ${lock.short || 'Muy pronto'}`))
      : h('span.lb-plaque-bar', {}, h('span.lb-plaque-fill', { style: { '--p': list.length ? done / list.length : 0 } }), h('span.lb-plaque-num', {}, `${done}/${list.length}`))),
  streak > 1 && !lock.locked ? h('span.lb-plaque-streak', { title: `Racha de ${streak} días` }, `🔥${streak}`) : null);
}

/** Botón redondo lateral con su icono dorado, etiqueta, aviso y ficha (nivel, tiempo…). */
function roundBtn(ctx, l, { badge = 0, chip = null, chipKind = '', tag = null, tagKind = '', extraLabel = null, onTap = null } = {}) {
  const screen = l.screen || l.id;
  return h(`button.lb-round.is-${l.id}`, { dataset: { nav: screen }, 'aria-label': [l.aria, extraLabel].filter(Boolean).join(': '), title: l.aria,
    onclick: onTap || (() => go(ctx, screen, l.params)) },
  h(`span.lb-round-ring${l.portrait ? '.is-portrait' : ''}`, {}, art(l.art, { emoji: l.emoji, color: '#f5b52e', className: 'lb-round-img' }),
    chip ? h(`span.lb-round-chip${chipKind ? `.is-${chipKind}` : ''}`, {}, chip) : null,
    tag ? h(`span.lb-round-tag${tagKind ? `.is-${tagKind}` : ''}`, {}, tag) : null,
    badge ? dot(badge) : null),
  h('span.lb-round-label', {}, l.label));
}

/**
 * Evento que anuncia el botón redondo del Inicio y adónde lleva (3.5, Eventos 2.0): siempre a la pantalla `events`, con el
 * evento principal (los que tienen fichas primero; entre iguales, el que acaba antes), para que la cuenta atrás de la
 * ficha sea la del evento que se ve al tocar. Sin eventos activos → null (el botón enseña entonces el próximo evento).
 */
export function eventTarget(ctx) {
  let evs = null;
  try { evs = ctx.events?.active?.() || null; } catch { evs = null; }
  if (!evs) evs = [...(ctx.content?.activeEvents || [])].sort((a, b) => (Date.parse(a.end) || Infinity) - (Date.parse(b.end) || Infinity));
  if (!evs.length) return null;
  return { ev: evs[0], count: evs.length, screen: 'events', params: { event: evs[0].id } };
}

/** 3.0: acceso destacado a Touchdown Royale en el Inicio (ficha «NUEVO» hasta el primer partido; luego, sus trofeos). */
export const TD_LOBBY_LINK = { id: 'touchdown', label: 'Touchdown', aria: 'Touchdown Royale: modo nuevo', art: 'assets/touchdown/icon.webp', emoji: '🏈', screen: 'touchdown' };
/** Ficha del botón de Touchdown (pura): { tag, tagKind } con «NUEVO» si aún no ha jugado, o { chip } con sus trofeos. */
export function touchdownLobbyChip(stats = null, trophies = 0) {
  const played = Math.max(0, Number(stats?.battles) || 0);
  if (!played) return { tag: 'NUEVO', tagKind: 'new' };
  return { chip: `🏆 ${fmt(Math.max(0, Number(trophies) || 0))}` };
}
function touchdownButton(ctx) {
  const mode = ctx.content.modesById?.touchdown || (ctx.content.modes || []).find((m) => m.handler === 'touchdown');
  if (!mode || mode.enabled === false || !ctx.touchdown?.enabled?.() || !(ctx.router?.has?.('touchdown') ?? true)) return null;
  const lock = modeLockState(mode, getLockInfo(ctx));
  const chip = touchdownLobbyChip(safe(() => ctx.touchdown.stats(), null), safe(() => ctx.touchdown.trophies(), 0));
  const claim = (safe(() => ctx.touchdown.claimableCount(), 0) || 0) + (safe(() => ctx.touchdown.missions.claimableCount(), 0) || 0);
  return roundBtn(ctx, TD_LOBBY_LINK, { ...chip, ...(lock.locked ? { tag: '🔒', tagKind: '' } : {}), badge: lock.locked ? 0 : claim,
    extraLabel: lock.locked ? lock.reason : null,
    onTap: () => { sfx(ctx, lock.locked ? 'error' : 'tap'); launchMode(ctx, mode); } });
}

// Online: jugar en directo contra un compañero de clase (la pantalla explica qué hacer si el profe aún no lo ha activado).
export const ONLINE_LOBBY_LINK = { id: 'online', label: 'Online', aria: 'Online: juega con tu clase', art: null, emoji: '🌐', screen: 'online' };
function onlineButton(ctx) {
  const mode = ctx.content.modesById?.online;
  if (!mode || mode.enabled === false || !(ctx.router?.has?.('online') ?? true)) return null;
  const lock = modeLockState(mode, getLockInfo(ctx));
  // Premios Online listos para reclamar: lo mismo que cuenta «🎁 Premios» en la sala (Caminos Online + 2 vs 2 + Liga).
  const claim = lock.locked ? 0 : (safe(() => onlinePrizeCount(ctx), 0) || 0);
  return roundBtn(ctx, ONLINE_LOBBY_LINK, { ...(lock.locked ? { tag: '🔒', tagKind: '' } : {}), badge: claim,
    extraLabel: lock.locked ? lock.reason : (claim ? `${claim} ${claim === 1 ? 'premio' : 'premios'} Online por reclamar` : null),
    onTap: () => { sfx(ctx, lock.locked ? 'error' : 'tap'); launchMode(ctx, mode); } });
}

// Clanes: equipo de compañeros del servidor del profe (la pantalla explica qué falta si Online no está activado o el
// alumno aún no ha entrado en su clase). Mismo candado que Online (terminar las prácticas del tutorial).
export const CLAN_LOBBY_LINK = { id: 'clan', label: 'Clan', aria: 'Clan: tu equipo de la clase', art: null, emoji: '🛡️', screen: 'clan' };
function clanButton(ctx) {
  const mode = ctx.content.modesById?.online;
  if (!(ctx.router?.has?.('clan') ?? true) || (mode && mode.enabled === false)) return null;
  const lock = mode ? modeLockState(mode, getLockInfo(ctx)) : { locked: false };
  const b = lock.locked ? { count: 0, dot: false } : safe(() => clanBadgeInfo(ctx), { count: 0, dot: false });
  const btn = roundBtn(ctx, CLAN_LOBBY_LINK, { ...(lock.locked ? { tag: '🔒', tagKind: '' } : {}), badge: b.count, extraLabel: lock.locked ? lock.reason : (b.count ? `${b.count} avisos` : null),
    onTap: () => {
      if (lock.locked) { sfx(ctx, 'error'); ctx.ui.toast.show(lock.reason, { icon: '🔒', type: 'warn', duration: 3200 }); return; }
      go(ctx, 'clan');
    } });
  if (b.dot) btn.querySelector('.lb-round-ring')?.appendChild(h('span.notification-dot.is-empty.cl-unread-dot', { 'aria-label': 'Mensajes nuevos' }));
  return btn;
}

function sideButtons(ctx, badges) {
  // La tropa de torre se elige y mejora en Cartas › Mazos (fila «Torres / Tropa de torre»).
  const [road] = LOBBY_LINKS.left;
  const [eventL, missions] = LOBBY_LINKS.right;
  const left = [roundBtn(ctx, road, { badge: badges.road }), touchdownButton(ctx), onlineButton(ctx)].filter(Boolean);
  const right = [];
  // Evento (3.5): el botón está SIEMPRE. Con evento activo: su ficha como dibujo, la cuenta atrás y los premios por
  // reclamar (Camino + misiones). Sin evento: «Próximo» y los días que faltan (la pantalla enseña cuál y el calendario).
  const evT = eventTarget(ctx);
  if (ctx.router?.has?.('events') ?? true) {
    if (evT) {
      const { ev, count } = evT;
      const tok = safe(() => ctx.events?.tokenDef?.(ev.id), null);
      const claim = safe(() => ctx.events?.claimableCount?.(), 0) || 0;
      right.push(roundBtn(ctx, { ...eventL, label: count > 1 ? 'Eventos' : 'Evento', aria: ev.name, art: tok?.icon || eventL.art, emoji: tok?.emoji || ev.emoji || eventL.emoji, params: evT.params }, {
        chip: ev.end ? `⏳ ${shortTimeLeft(ev.end) || '¡Hoy!'}` : null, chipKind: 'time', badge: claim,
        extraLabel: [timeLeftText(ev.end), count > 1 ? `y ${count - 1} más` : '', claim ? `${claim} ${claim === 1 ? 'premio' : 'premios'} por reclamar` : ''].filter(Boolean).join(', ') }));
    } else {
      const nx = safe(() => ctx.events?.next?.(), null);
      const days = nx?.start ? Math.max(0, Math.ceil((Date.parse(nx.start) - Date.now()) / 86400000)) : null;
      right.push(roundBtn(ctx, { ...eventL, label: 'Próximo', aria: nx?.ev ? `Próximo evento: ${nx.ev.name}` : 'Eventos' }, {
        chip: days != null ? (days <= 0 ? '¡Hoy!' : `${days} ${days === 1 ? 'día' : 'días'}`) : null, chipKind: 'time',
        extraLabel: nx?.ev && days != null ? (days <= 0 ? 'empieza hoy' : `empieza en ${days} ${days === 1 ? 'día' : 'días'}`) : null }));
    }
  }
  // Solo las misiones por recoger (los logros ya tienen su aviso en el cuadrado «Logros»): cada premio se cuenta una vez.
  right.push(roundBtn(ctx, missions, { badge: badges.missionsOnly }));
  const clanB = clanButton(ctx);
  if (clanB) right.push(clanB);
  return { left: h('div.lb-col.lb-col-l', {}, left), right: h('div.lb-col.lb-col-r', {}, right) };
}

/** Centro: maqueta de la arena actual flotando, placa con su nombre y barra de trofeos a la siguiente (→ arenas). */
function arenaStage(ctx) {
  const s = ctx.store.get();
  const arenas = ctx.arenas?.list?.() || ctx.content.arenas || [];
  const prog = arenaProgress(arenas, s.arenas?.unlocked || [], s.trophies || 0);
  const arena = prog.current || {};
  const num = Math.max(1, arenas.indexOf(arena) + 1);
  const next = prog.next;
  const color = arena.theme?.primary || '#4caf50';
  return h('button.lb-arena', { dataset: { nav: 'arenas' }, style: { '--ac': color, '--ac2': arena.theme?.secondary || '#8bc34a' },
    'aria-label': `Arena ${num}: ${arena.name || ''}. ${next ? `${prog.have} de ${next.trophiesRequired} trofeos para ${next.name}` : '¡Todas las arenas conseguidas!'}`,
    onclick: () => go(ctx, 'arenas') },
  h('span.lb-arena-plate', {}, h('span.lb-arena-num', {}, `Arena ${num}`), h('span.lb-arena-name', {}, arena.name || 'Reino de los Aprendices')),
  h('span.lb-arena-view', {},
    h('span.lb-arena-glow'),
    h('span.lb-arena-shadow'),
    art(arena.diorama, { fallbackSrc: arena.banner, emoji: '🏰', color, className: 'lb-diorama', alt: arena.name || 'Arena' })),
  h('span.lb-trophybar', {},
    h('span.lb-trophybar-icon', {}, icon('trophy', '🏆')),
    h('span.lb-trophybar-track', {},
      h('span.lb-trophybar-fill', { style: { '--p': prog.pct } }),
      h('span.lb-trophybar-text', {}, next ? `${fmt(prog.have)} / ${fmt(next.trophiesRequired)}` : `${fmt(prog.have)} · ¡Todas!`)),
    next ? h('span.lb-trophybar-next', { title: `Siguiente: ${next.name}`, style: { '--nc': next.theme?.primary || '#3b6fd8' } },
      h('span.lb-trophybar-nextimg', {}, art(next.diorama, { fallbackSrc: next.banner, emoji: '🏰', color: next.theme?.primary || '#555', className: 'lb-next-img', alt: '' })),
      h('span.lb-trophybar-lock', { 'aria-hidden': 'true' }, '🔒'),
      h('span.lb-trophybar-nextlbl', {}, `Arena ${arenas.indexOf(next) + 1}`)) : h('span.lb-trophybar-next.is-max', {}, '👑')));
}

/** Bandeja de 4 cofres (los listos primero). Hueco vacío: explica cómo conseguir cofres. */
function chestTray(ctx) {
  const list = trayOrder(safe(() => ctx.chests.list(), []) || []);
  const extra = Math.max(0, list.length - TRAY_SLOTS);
  const state = { ready: '¡listo para abrir!', unlocking: 'abriéndose', locked: 'abriéndose' };
  const tap = (c) => {
    sfx(ctx, 'tap');
    if (ctx.chests.status?.(c.uid) === 'ready') ctx.router.go('chestOpen', { uid: c.uid, returnTo: 'home' });
    else openChestModal(ctx, c.uid, { returnTo: 'home' });
  };
  // Hueco vacío: un bocadillo encima del propio hueco (no un aviso arriba del todo, lejos de donde se ha tocado).
  const tray = h('div.lb-tray');
  const empty = (i) => {
    sfx(ctx, 'tap');
    trayHint = { idx: i, until: Date.now() + 3800 };
    showTrayHint(tray);
  };
  const slots = Array.from({ length: TRAY_SLOTS }, (_, i) => {
    const c = list[i];
    if (!c) return h('button.home-chest.is-empty', { onclick: () => empty(i), dataset: { slot: i }, 'aria-label': 'Hueco de cofre libre: gana batallas para conseguir cofres' },
      h('span.home-chest-ghost', { 'aria-hidden': 'true' }), h('span.home-chest-free', {}, 'Libre'), h('span.home-chest-hint', {}, '¡Gana batallas para conseguir cofres!'));
    const d = c.def || ctx.content.rewards?.chestsById?.[c.chestId] || {};
    const status = c.status || 'ready';
    const lesson = isLessonChest(ctx, c.uid);
    const gift = c.gift === 'festival_reinos' || c.source === 'gift:festival_reinos';
    return h(`button.home-chest.is-${status}${lesson ? '.is-lesson' : ''}`, { onclick: () => tap(c), dataset: { chestUid: c.uid }, style: { '--cc': d.color || '#a1887f' },
      'aria-label': `${gift ? 'Cofre del Festival' : d.name || 'Cofre'}, ${state[status] || ''}${d.mathLock ? ', con reto de multiplicar' : ''}`, title: gift ? 'Cofre del Festival' : (d.name || null) },
    status === 'ready' ? h('span.home-chest-rays', { 'aria-hidden': 'true' }) : null,
    art(d.image, { emoji: '🎁', color: d.color || '#a1887f', className: 'home-chest-img', alt: '' }),
    h('span.home-chest-name', {}, gift ? 'Cofre del Festival' : (d.name || 'Cofre')),
    d.mathLock && !lesson ? h('span.home-chest-lock', { title: 'Cofre con hechizo de multiplicar: resuelve un reto para abrirlo' }, '× Reto') : null,
    lesson ? h('span.chest-lesson-tag.is-small', {}, '🎓 ¡Nuevo!') : null,
    c.status ? chestStatusEl(c, { compact: true }) : null);
  });
  tray.append(...slots);
  if (extra) tray.append(h('button.lb-tray-more', { dataset: { nav: 'chests' }, 'aria-label': `Ver todos tus cofres (${extra} más)`, onclick: () => go(ctx, 'chests') }, `+${extra}`));
  // Si la bandeja se redibuja mientras se ve el bocadillo, se vuelve a poner.
  if (trayHint.until > Date.now()) requestAnimationFrame(() => showTrayHint(tray));
  return tray;
}

let trayHint = { idx: -1, until: 0 };
let trayHintTimer = null;
/** Bocadillo «¿Cómo consigo cofres?» encima del hueco vacío trayHint.idx de la bandeja. */
function showTrayHint(tray) {
  tray.querySelector('.lb-tray-hint')?.remove();
  const slot = tray.querySelector(`.home-chest.is-empty[data-slot="${trayHint.idx}"]`);
  if (!slot || !tray.isConnected || trayHint.until <= Date.now()) return;
  // Bandeja en columna (horizontal): el hueco ya dice «¡Gana batallas para conseguir cofres!», así que la nota se pone
  // sobre el propio hueco (sin tapar otro cofre) y cuenta solo lo nuevo. En fila (vertical) sale encima con todo.
  const side = getComputedStyle(tray).gridTemplateColumns.trim().split(/\s+/).length === 1;
  const bubble = h(`div.lb-tray-hint${side ? '.is-side' : ''}`, { role: 'status', 'aria-live': 'polite' },
    h('b', {}, side ? '🎁 ¡Más cofres!' : '🎁 ¡Hueco libre!'),
    h('span', {}, side ? 'También salen en las misiones y en el Camino de trofeos.' : 'Gana batallas para conseguir cofres. También salen en misiones y en el Camino de trofeos.'));
  tray.appendChild(bubble);
  if (side) {
    Object.assign(bubble.style, { left: `${slot.offsetLeft}px`, top: `${slot.offsetTop}px`, width: `${slot.offsetWidth}px`, height: `${slot.offsetHeight}px` });
  } else {
    const tw = tray.clientWidth; const bw = Math.min(bubble.offsetWidth || 240, tw);
    const cx = slot.offsetLeft + slot.offsetWidth / 2;
    const left = Math.max(bw / 2, Math.min(tw - bw / 2, cx));
    bubble.style.left = `${left}px`;
    bubble.style.top = `${slot.offsetTop}px`;
    bubble.style.setProperty('--ax', `${cx - left + bw / 2}px`);
  }
  clearTimeout(trayHintTimer);
  trayHintTimer = setTimeout(() => { bubble.classList.add('is-out'); setTimeout(() => bubble.remove(), 250); }, Math.max(300, trayHint.until - Date.now()));
}

/** Fila de acción: mazo (carta del mazo activo + número), ¡BATALLA! y botón de modos. */
function actionRow(ctx) {
  const reduced = isReduced(ctx);
  const deckIds = safe(() => ctx.decks.getActive(), []) || [];
  const deckNum = (safe(() => ctx.decks.activeIndex, 0) || 0) + 1;
  const lead = deckIds.map((id) => ctx.content.cardsById?.[id]).find(Boolean);
  const deckBtn = h('button.lb-deck.home-deck-btn', { dataset: { nav: 'decks' }, 'aria-label': `Mazo ${deckNum}: preparar tu mazo`, onclick: () => go(ctx, 'decks') },
    h('span.lb-deck-card', {}, art(lead?.art, { emoji: lead?.emoji || '🃏', color: lead?.color || '#3a8dff', className: 'lb-deck-img', alt: '' })),
    h('span.lb-deck-label', {}, `Mazo ${deckNum}`));

  // ¡BATALLA! = Subida de trofeos (el único modo que da trofeos). Antes de terminar las prácticas, lanza la siguiente práctica.
  const ladder = ladderMode(ctx);
  const practiceIdx = ctx.tutorial?.rankedLocked?.() ? Math.max(0, ctx.tutorial.practiceIndex()) : -1;
  const practice = practiceIdx >= 0 ? ctx.tutorial.practice(practiceIdx) : null;
  const playBtn = h(`button.lb-battle.home-play-btn${practice ? '.is-practice' : ''}`, {
    'aria-label': practice ? `¡Batalla! Práctica ${practiceIdx + 1}: ${practice.name}` : `¡Batalla! ${ladder?.name || 'Subida de trofeos'}`,
    onclick: () => {
      sfx(ctx, 'deploy');
      burst(playBtn, { count: 16 });
      const launch = () => (practice ? ctx.tutorial.launchPractice() : startLadder(ctx));
      if (reduced) launch(); else setTimeout(launch, 180);
    } },
  h('span.lb-battle-shine', { 'aria-hidden': 'true' }),
  h('span.lb-battle-text', {}, '¡BATALLA!'),
  h('span.lb-battle-sub.home-play-sub', {}, practice ? `🎓 Práctica ${practiceIdx + 1}/${ctx.tutorial.practiceList().length}: ${practice.name}`
    : [h('span.lb-battle-sub-ic', { 'aria-hidden': 'true' }, icon('trophy', ladder?.icon || '🏆')), ' ', ladder?.name || 'Subida de trofeos']));

  const modeBtn = h('button.lb-mode', { dataset: { nav: 'play' }, 'aria-label': 'Elegir otro modo de juego', onclick: () => go(ctx, 'play') },
    h('span.lb-mode-icon', {}, icon('modes', '🎮')), h('span.lb-mode-label', {}, 'Modos'), modeBadge(ctx));
  return h('div.lb-actions', {}, deckBtn, playBtn, modeBtn);
}

function render(ctx, { entering = false } = {}) {
  const root = rootEl; if (!root) return;
  const keepScroll = root.scrollTop;
  clear(root);
  const badges = lobbyBadges(ctx);
  const sides = sideButtons(ctx, badges);
  root.appendChild(h(`div.home-page.lobby${entering && !isReduced(ctx) ? '.is-entering' : ''}`, {},
    h('div.lb-top', {}, playerBanner(ctx), squaresAndPlaque(ctx, badges)),
    h('div.lb-stage', {}, sides.left, arenaStage(ctx), sides.right),
    chestTray(ctx),
    actionRow(ctx)));
  root.scrollTop = keepScroll;
}

export default {
  id: 'home', title: 'Inicio', showTopBar: true, showNav: true,
  mount(root, params, ctx) {
    rootEl = root;
    installCelebrations(ctx);
    render(ctx, { entering: true });
    homeChestTicker?.();
    homeChestTicker = startChestTicker(root, ctx, () => { if (rootEl === root && !ctx.ui.modal?.count) render(ctx); });
    let t = null;
    const rerender = (wait = 120) => { clearTimeout(t); t = setTimeout(() => { if (rootEl !== root) return; if (ctx.ui.modal?.count) rerender(800); else render(ctx); }, wait); };
    offs = ['trophies:changed', 'arena:unlocked', 'chest:opened', 'chest:added', 'chest:ready', 'chest:timeCut', 'daily:completed', 'mission:completed', 'mission:claimed', 'achievement:unlocked', 'achievement:claimed', 'card:upgraded', 'wallet:changed', 'tutorial:step', 'tutorial:done', 'towerTroop:selected', 'towerTroop:upgraded', 'towerTroop:unlocked', 'cosmetic:equipped', 'cosmetic:unlocked', 'cosmetic:seen', 'profile:changed', 'deck:changed', 'touchdown:trophies', 'touchdown:missionCompleted', 'touchdown:roadClaimed', 'onlineRoad:claimed', 'onlineRoad:trophies', 'duo:claimed', 'duo:trophies', 'onlineLeague:claimed', 'onlineLeague:result', 'clan:badges', 'clan:changed', 'clan:received'].map((e) => ctx.bus.on(e, () => rerender()));
    maybeStartClanBackground(ctx);
    // Ajustes de matemáticas de la clase (SPEC math_class §5.5): «Tu profe ha activado: Sumas, Restas…», UNA vez, solo en el
    // Inicio y sin tutorial ni ventanas encima (nunca en batalla). También si los ajustes llegan con el Inicio abierto.
    const classNotice = (wait = 1500) => setTimeout(() => {
      if (rootEl !== root || ctx.router?.current !== 'home') return;
      if (ctx.tutorialUi?.busy?.() || ctx.ui.modal?.count || (ctx.tutorial?.isDone && !ctx.tutorial.isDone())) { classNotice(4000); return; }
      const text = takeClassMathNotice(ctx);
      if (text) ctx.ui.toast.show(text.replace(/^👩‍🏫\s*/, ''), { icon: '👩‍🏫', type: 'info', duration: 6000 });
    }, wait);
    classNotice();
    offs.push(ctx.bus.on('math:classSettings', () => classNotice(800)));
    // Cuenta: el botón cambia con el estado del guardado en la nube (✔ guardado · ↻ guardando · ⚠ sin conexión).
    if (ctx.account?.onChange) offs.push(ctx.account.onChange(() => rerender(300)));
    // El tutorial guiado (bienvenida, prácticas, lecciones) lo dirige src/ui/tutorial/director.js.
  },
  unmount() { clearTimeout(trayHintTimer); trayHint = { idx: -1, until: 0 }; offs.forEach((f) => f?.()); offs = []; homeChestTicker?.(); homeChestTicker = null; rootEl = null; },
};

// Para accesos directos desde otras pantallas (p. ej. «Jugar este modo»).
export { launchMode };
