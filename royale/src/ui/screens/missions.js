// Pantalla de Misiones: pestañas Diarias / Semanales / Colección / Combate / Matemáticas / Progreso / Especiales.
// También exporta utilidades de interfaz compartidas por las pantallas de progresión (cabecera, premios, celebración).
import { h as baseH, clear, imgWithFallback as rawImg } from '../dom.js';
import { fmt, RARITY_LABEL, RARITY_COLOR, cosmeticImage } from '../../core/util.js';
import { formatDuration } from '../../core/time.js';
import { gemIco } from '../gemIcon.js';
import { tokenPill } from '../eventsView.js';

// ---------------------------------------------------------------- Utilidades compartidas

/** h() que además aplica propiedades CSS personalizadas (--x) de props.style (Object.assign no las aplica). */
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

/** imgWithFallback con el color de respaldo aplicado de verdad. */
export function imgWithFallback(src, opts = {}) {
  const el = rawImg(src, opts);
  if (opts.color) el.style.setProperty('--fb-color', opts.color);
  return el;
}

export const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };

export function pgHeader(ctx, { title, icon, subtitle, back = true, right = null }) {
  return h('div.screen-header.pg-header', {},
    back ? h('button.btn.btn-blue.btn-icon.back-btn.pg-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.back(); } }, '◀') : null,
    icon ? h('span.screen-header-icon', {}, icon) : null,
    h('h1', {}, title, subtitle ? h('span.pg-sub', {}, subtitle) : null),
    right);
}

export function progressBar(value, target, { cls = '', label = null } = {}) {
  const p = target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
  return h(`div.progress.pg-progress${cls ? '.' + cls : ''}`, {},
    h('div.progress-fill', { style: { '--p': String(p) } }),
    h('div.progress-label', {}, label ?? `${fmt(value)} / ${fmt(target)}`));
}

const range = (v) => (Array.isArray(v) ? (v[0] === v[1] ? fmt(v[0]) : `${fmt(v[0])}-${fmt(v[1])}`) : fmt(v));

/**
 * Bonus del evento activo aplicado a una recompensa que aún no se ha dado.
 * → { reward, keys: ['gold'|'gems'|'xp' que cambian], eventName } o null si no hay bonus.
 */
export function eventBoost(ctx, reward) {
  if (!reward || typeof reward !== 'object') return null;
  let p = null;
  try { p = ctx.rewards?.preview?.(reward); } catch { return null; }
  if (!p?.boosted) return null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const keys = ['gold', 'gems', 'xp'].filter((k) => reward[k] != null && !same(reward[k], p.reward[k]));
  return { reward: p.reward, keys, eventName: p.eventName };
}

/** Pastillas de una recompensa genérica (oro, gemas, XP, cofre, cartas, fragmentos, cosmético, trofeos). */
export function rewardPills(ctx, reward = {}, { small = false, event = false } = {}) {
  const c = ctx.content || {};
  // event: vista previa de un premio que aún no se ha dado → se muestra con el bonus del evento activo (marcado con 🎉).
  const ev = event ? eventBoost(ctx, reward) : null;
  if (ev) reward = ev.reward;
  const wrap = h(`div.pg-pills${small ? '.is-small' : ''}`);
  const pill = (cls, icon, text, title) => wrap.appendChild(h(`span.reward-pill.${cls}`, { title: title || '' }, icon instanceof Node ? icon : h('span.rp-icon', {}, icon), h('span', {}, text)));
  const val = (k, label) => [`rp-${k === 'gold' ? 'gold' : k === 'gems' ? 'gems' : 'xp'}${ev?.keys.includes(k) ? '.rp-boost' : ''}`, range(reward[k]) + (ev?.keys.includes(k) ? ' 🎉' : ''), ev?.keys.includes(k) ? `${label} (¡con el bonus de ${ev.eventName || 'evento'}!)` : label];
  if (reward.gold) { const [cls, t, ti] = val('gold', 'Oro'); pill(cls, '💰', t, ti); }
  if (reward.gems) { const [cls, t, ti] = val('gems', 'Gemas'); pill(cls, gemIco(), t, ti); }
  if (reward.xp) { const [cls, t, ti] = val('xp', 'Experiencia'); pill(cls, '⭐', t, ti); }
  if (reward.trophies) pill('rp-trophy', '🏆', range(reward.trophies), 'Trofeos');
  for (const chestId of [reward.chest, ...(reward.chests || [])].filter(Boolean)) {
    const d = c.rewards?.chestsById?.[chestId];
    pill('rp-chest', imgWithFallback(d?.image, { emoji: '🎁', color: d?.color || '#a1887f', className: 'pg-pill-img' }), d?.name || 'Cofre', d?.name);
  }
  // 3.3: `card` (carta concreta: las exclusivas del Camino Online Clásico) y cartas nuevas de un resumen (newCard).
  for (const card of [...(reward.card ? [{ id: reward.card, preview: true }] : []), ...(reward.cards || [])]) {
    const d = c.cardsById?.[card.id];
    if (!d) continue;
    const img = imgWithFallback(d.art, { emoji: d.emoji || '🃏', color: d.color || '#5b6ee1', className: 'pg-pill-img pg-pill-card' });
    if (card.preview) pill('rp-card.rp-exclusive', img, `🃏 ${d.name}`, `Carta ${d.name}`);
    else if (card.newCard) pill('rp-card.rp-new', img, `¡Nueva carta! ${d.name}`, d.name);
    else pill('rp-card', img, `${d.name} ×${card.shards || 1}`, d.name);
  }
  if (reward.shards) {
    const r = reward.shards.rarity || 'common';
    wrap.appendChild(h('span.reward-pill.rp-shards', { style: { '--rc': RARITY_COLOR[r] } }, h('span.rp-icon', {}, '🃏'), h('span', {}, `${reward.shards.amount || 1} fragmento${(reward.shards.amount || 1) === 1 ? '' : 's'} ${(RARITY_LABEL[r] || '').toLowerCase()}`)));
  }
  for (const id of [reward.cosmetic, ...(reward.cosmetics || [])].filter(Boolean)) {
    const d = c.cosmeticsById?.[id];
    if (d) pill(`rp-cosmetic${d.exclusive || d.unlock?.type === 'trophyRoad' ? '.rp-exclusive' : ''}`, imgWithFallback(cosmeticImage(d), { emoji: d.emoji || { title: '🎖️', profileBackground: '🌄', profileFrame: '🖼️', cardFrame: '🃏', towerSkin: '🏰' }[d.type] || '🎨', color: '#9b5cff', className: 'pg-pill-img' }), d.name, d.name);
  }
  return wrap;
}

/** Explosión de partículas sobre un elemento. */
export function burst(host, { count = 20, symbols = ['★', '✦', '💰', '✨'] } = {}) {
  if (!host) return;
  const layer = h('div.pg-burst');
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const d = 60 + Math.random() * 110;
    const s = h('span', { style: { animationDelay: `${Math.random() * 120}ms`, fontSize: `${14 + Math.random() * 14}px` } }, symbols[i % symbols.length]);
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    layer.appendChild(s);
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1300);
}

/** Convierte un resumen concedido en recompensa mostrable (el oro de los cofres convertidos va aparte, en `converted`). */
export function summaryToReward(sum = {}) {
  const converted = sum.convertedChests || [];
  const convGold = converted.reduce((s, c) => s + (c.gold || 0), 0);
  return { gold: Math.max(0, (sum.gold || 0) - convGold), gems: sum.gems || 0, xp: sum.xp || 0, trophies: sum.trophies || 0, chests: [...(sum.chests || []), ...(sum.pendingChests || [])], cards: (sum.cards || []).map((c) => ({ id: c.id, shards: c.shards, ...(c.newCard ? { newCard: true } : {}) })), cosmetics: sum.cosmetics || [], converted };
}

/** Nº de cofres que trae una recompensa (sin conceder). */
export function chestCountOf(reward = {}) { return [reward?.chest, ...(reward?.chests || [])].filter(Boolean).length; }
/** Huecos libres en la cofrera (Infinity si no hay sistema de cofres). */
export function freeChestSlots(ctx) {
  if (!ctx.chests?.count) return Infinity;
  return Math.max(0, (ctx.chests.max || 4) - ctx.chests.count());
}
/**
 * Si la recompensa trae cofres que no caben, avisa (como la tienda) y devuelve true: así el premio no se pierde
 * y el niño puede reclamarlo después de abrir algún cofre.
 */
export function blockIfChestsFull(ctx, reward) {
  const n = chestCountOf(reward);
  if (!n || freeChestSlots(ctx) >= n) return false;
  sfx(ctx, 'error');
  ctx.ui?.toast?.show?.('¡Tu cofrera está llena! Abre algún cofre y vuelve a reclamarlo: el premio te espera.', { icon: '🎁', type: 'warn', duration: 3600 });
  return true;
}
/** Pastillas «Cofre X → 💰N» de cofres que no cabían y se cambiaron por oro. */
export function convertedPills(ctx, list = []) {
  return list.map((cv) => {
    const d = ctx.content?.rewards?.chestsById?.[cv.chestId];
    return h('span.reward-pill.rp-converted', { title: 'Tu cofrera estaba llena: el cofre se ha cambiado por oro' },
      imgWithFallback(d?.image, { emoji: '🎁', color: d?.color || '#a1887f', className: 'pg-pill-img' }),
      h('span', {}, `${d?.name || 'Cofre'} → 💰${cv.gold || 0}`));
  });
}
export const CONVERTED_NOTE = '🎁 Tu cofrera estaba llena (8/8): el cofre se ha cambiado por oro. ¡Abre alguno para que quepan los nuevos!';

/** Ventana de celebración con lo que se ha ganado. */
export function showRewardModal(ctx, { title = '¡Recompensa!', icon = '🎁', text = '', summary = null, reward = null } = {}) {
  const { converted = [], ...rw } = reward || summaryToReward(summary || {});
  const hasAny = Object.values(rw).some((v) => (Array.isArray(v) ? v.length : v)) || converted.length > 0;
  const pills = rewardPills(ctx, rw);
  for (const p of convertedPills(ctx, converted)) pills.appendChild(p);
  const hero = h('div.pg-reward-hero', {}, h('div.pg-reward-rays'), h('div.pg-reward-icon', {}, icon));
  const body = h('div.pg-reward-modal', {}, hero, text ? h('p.pg-reward-text', {}, text) : null,
    hasAny ? pills : h('p.dim', {}, '¡Bien hecho!'),
    (summary?.chests?.length) ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
    converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null);
  sfx(ctx, summary?.chests?.length ? 'chestOpen' : 'coin');
  const m = ctx.ui.modal.open({ title, content: body, className: 'pg-reward-dialog',
    actions: [
      ...(summary?.chests?.length && ctx.router?.has?.('chests') ? [{ label: '🎁 Ver cofres', onClick: () => { ctx.router.go('chests'); } }] : []),
      { label: '¡Genial!', primary: true },
    ] });
  setTimeout(() => burst(hero, { count: 24 }), 120);
  return m;
}

/** Ejecuta fn cada segundo mientras el elemento siga en el documento. */
export function liveTimer(el, fn) {
  fn();
  const id = setInterval(() => { if (!el.isConnected) { clearInterval(id); return; } fn(); }, 1000);
  return () => clearInterval(id);
}

// ---------------------------------------------------------------- Pantalla

const TABS = [
  { id: 'daily', label: 'Diarias', icon: '☀️' },
  { id: 'weekly', label: 'Semanales', icon: '🔁' },
  { id: 'collection', label: 'Colección', icon: '📖' },
  { id: 'combat', label: 'Combate', icon: '⚔️' },
  { id: 'math', label: 'Matemáticas', icon: '🧮' },
  { id: 'progression', label: 'Progreso', icon: '⭐' },
  { id: 'special', label: 'Especiales', icon: '🎉' },
];
let lastTab = 'daily';

/** Ordena filas: por reclamar → en curso (más avanzadas primero) → reclamadas. */
export function sortRows(rows) {
  const rank = (r) => (r.done && !r.claimed ? 0 : r.claimed ? 2 : 1);
  return [...rows].sort((a, b) => rank(a) - rank(b) || (b.progress / b.target) - (a.progress / a.target));
}

/**
 * Fila de una misión (la usan Misiones y la pestaña Misiones del evento). onClaim(r, el) al pulsar «Reclamar».
 * 3.5: si la misión da fichas de un evento (reward.eventTokens), lleva su pastilla «N copos».
 */
export function missionRow(ctx, r, i = 0, { onClaim = null } = {}) {
  const d = r.def;
  const state = r.claimed ? 'is-claimed' : r.done ? 'is-done' : 'is-progress';
  const el = h(`div.pg-mission.${state}`, { style: { animationDelay: `${i * 50}ms` }, dataset: { missionId: d.id } });
  let action;
  if (r.claimed) action = h('div.pg-claimed', {}, h('span', {}, '✔'), 'Reclamada');
  else if (r.done) action = h('button.btn.btn-green.pg-claim-btn', { onclick: (e) => { e.stopPropagation(); onClaim?.(r, el); } }, '🎁 Reclamar');
  else action = h('div.pg-mission-pct', {}, `${Math.floor((r.progress / r.target) * 100)}%`);
  const pills = rewardPills(ctx, d.reward || {}, { small: true, event: true });
  const tokens = Math.max(0, Math.floor(Number(d.reward?.eventTokens) || 0));
  let tokenEvent = false; try { tokenEvent = !!(d.eventId && ctx.events?.tokenDef?.(d.eventId)); } catch { tokenEvent = false; }
  if (tokens && tokenEvent) pills.appendChild(tokenPill(ctx, d.eventId, tokens, { small: true }));
  el.append(
    h('div.pg-mission-icon', {}, d.icon || '📜'),
    h('div.pg-mission-main', {},
      h('div.pg-mission-title', {}, d.title),
      h('div.pg-mission-desc', {}, d.description || ''),
      r.locked ? h('div.pg-mission-lock', {}, `🔒 Se desbloquea en el nivel ${r.needLevel}`) : null,
      progressBar(r.progress, r.target, { cls: r.done ? 'progress-green' : 'progress-gold' }),
      pills),
    h('div.pg-mission-action', {}, action));
  return el;
}

const screen = {
  id: 'missions', title: 'Misiones', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.timers = [];
    this.tab = params.tab || lastTab;
    // Desde el botón «Eventos»/«Festival» del Inicio: la cabecera habla de eventos mientras se ve la pestaña «Especiales».
    this.fromEvent = params.from === 'event';
    root.classList.add('pg-screen');
    this.render();
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (root.isConnected && !(ctx.ui.modal?.count)) { const y = root.scrollTop; this.render(); root.scrollTop = y; } }, 300); };
    this.offs = ['mission:completed', 'achievement:unlocked'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { this.timers.forEach((t) => t()); this.timers = []; (this.offs || []).forEach((f) => f?.()); this.offs = []; },

  rowsFor(tab) {
    const a = this.ctx.missions.getActive();
    if (tab === 'daily') return a.daily;
    if (tab === 'weekly') return a.weekly;
    return a.permanent.filter((r) => r.def.kind === tab);
  },

  render() {
    const { ctx, root } = this;
    this.timers.forEach((t) => t()); this.timers = [];
    clear(root);
    const tabs = TABS.filter((t) => t.id !== 'special' || this.rowsFor('special').length);
    if (!tabs.find((t) => t.id === this.tab)) this.tab = 'daily';
    lastTab = this.tab;
    const achClaim = ctx.achievements?.claimableCount?.() || 0;
    const wrap = h('div.pg-wrap');
    const evHead = this.fromEvent && this.tab === 'special';
    const evIcon = (ctx.content.activeEvents || []).length === 1 ? (ctx.content.activeEvents[0].emoji || '🎪') : '🎪';
    wrap.append(pgHeader(ctx, { title: evHead ? '¡Eventos!' : 'Misiones', icon: evHead ? evIcon : '📜',
      subtitle: evHead ? 'Misiones especiales de los eventos de ahora' : 'Cumple objetivos y gana premios', back: false,
      right: h('span.pg-ach-link', {}, h('button.btn.btn-purple', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('achievements'); } }, '🏅 Logros'), achClaim ? h('span.notification-dot', {}, String(achClaim)) : null) }));

    const bar = h('div.tabs.pg-tabs', { role: 'tablist' });
    for (const t of tabs) {
      const n = this.rowsFor(t.id).filter((r) => r.done && !r.claimed).length;
      bar.append(h(`button.tab.pg-tab${t.id === this.tab ? '.active' : ''}`, { role: 'tab', 'aria-selected': t.id === this.tab ? 'true' : 'false',
        onclick: () => { if (t.id === this.tab) return; sfx(ctx, 'tap'); this.tab = t.id; this.fromEvent = false; this.render(); } },
      h('span.pg-tab-ic', {}, t.icon), h('span', {}, t.label), n ? h('span.badge.badge-red.pg-tab-badge', {}, String(n)) : null));
    }
    wrap.append(bar);

    const rows = sortRows(this.rowsFor(this.tab));
    const info = h('div.pg-mission-info');
    if (this.tab === 'daily' || this.tab === 'weekly') {
      const timer = h('b');
      info.append(h('span', {}, this.tab === 'daily' ? '⏰ Nuevas misiones en ' : '⏰ La semana termina en '), timer);
      this.timers.push(liveTimer(timer, () => {
        const ms = ctx.missions.resetTimes()[this.tab];
        timer.textContent = formatDuration(ms);
        if (ms <= 1000) setTimeout(() => this.render(), 1500);
      }));
    } else if (this.tab === 'special') {
      // Cada evento activo tiene su propia cabecera (nombre y fecha de fin) más abajo, sobre sus misiones.
      const evs = ctx.content.activeEvents || [];
      info.append(h('span', {}, evs.length > 1 ? `🎉 Misiones de ${evs.length} eventos` : `${evs[0]?.emoji || '🎉'} Misiones del evento `, evs.length === 1 ? h('b', {}, evs[0].name) : null));
    } else {
      const done = rows.filter((r) => r.claimed).length;
      info.append(h('span', {}, '🎯 Misiones permanentes: '), h('b', {}, `${done} / ${rows.length} completadas`));
    }
    const claimable = rows.filter((r) => r.done && !r.claimed);
    if (claimable.length >= 2) info.append(h('button.btn.btn-green.btn-small.pg-claim-all', { onclick: () => this.claimAll(claimable) }, `🎁 Reclamar todo (${claimable.length})`));
    wrap.append(info);

    const list = h('div.pg-mission-list');
    if (!rows.length) list.append(h('div.empty-state.pg-empty', {}, h('div.pg-empty-ic', {}, '🌙'), h('p', {}, 'No hay misiones en esta sección ahora mismo.')));
    if (this.tab === 'special' && rows.length) {
      // Agrupadas por evento (el que termina antes, primero): cada grupo dice hasta cuándo dura SU evento.
      const evs = [...(ctx.content.activeEvents || [])].sort((a, b) => (Date.parse(a.end) || Infinity) - (Date.parse(b.end) || Infinity));
      const evOf = (d) => evs.find((e) => e.id === d.eventId || (e.missions || []).includes(d.id)) || null;
      const groups = new Map();
      for (const r of rows) { const e = evOf(r.def); const k = e?.id || '_'; if (!groups.has(k)) groups.set(k, { ev: e, rows: [] }); groups.get(k).rows.push(r); }
      const ordered = [...evs.map((e) => groups.get(e.id)).filter(Boolean), groups.get('_')].filter(Boolean);
      let i = 0;
      for (const g of ordered) {
        const ev = g.ev;
        list.append(h('div.pg-event-head', { dataset: { eventId: ev?.id || '' } },
          h('span.pg-event-emoji', {}, ev?.emoji || '🎉'),
          h('span.pg-event-name', {}, ev?.name || 'Misiones especiales'),
          ev?.end ? h('span.pg-event-end', {}, `⏳ hasta el ${new Date(ev.end).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}`) : null));
        for (const r of g.rows) list.append(this.rowEl(r, i++));
      }
    } else rows.forEach((r, i) => list.append(this.rowEl(r, i)));
    wrap.append(list);
    root.append(wrap);
  },

  rowEl(r, i) { return missionRow(this.ctx, r, i, { onClaim: (row, el) => this.claim(row, el) }); },

  claim(r, el) {
    const { ctx } = this;
    if (blockIfChestsFull(ctx, r.def.reward)) return;
    const sum = ctx.missions.claim(r.def.id);
    if (!sum) { sfx(ctx, 'error'); return; }
    el.classList.add('is-claiming');
    burst(el, { count: 22 });
    showRewardModal(ctx, { title: '¡Misión cumplida!', icon: r.def.icon || '📜', text: r.def.title, summary: sum });
    setTimeout(() => this.render(), 650);
  },

  claimAll(rows) {
    const { ctx } = this;
    let total = null; let n = 0; let skipped = 0;
    for (const r of rows) {
      // Las que traen un cofre que ya no cabe se quedan sin reclamar (el premio espera).
      if (chestCountOf(r.def.reward) > freeChestSlots(ctx)) { skipped++; continue; }
      const s = ctx.missions.claim(r.def.id);
      if (!s) continue;
      n++;
      total = total ? { gold: total.gold + (s.gold || 0), gems: total.gems + (s.gems || 0), xp: total.xp + (s.xp || 0), trophies: (total.trophies || 0) + (s.trophies || 0),
        chests: [...total.chests, ...(s.chests || [])], cards: [...total.cards, ...(s.cards || [])], cosmetics: [...total.cosmetics, ...(s.cosmetics || [])],
        convertedChests: [...(total.convertedChests || []), ...(s.convertedChests || [])] } : { gold: 0, gems: 0, xp: 0, chests: [], cards: [], cosmetics: [], convertedChests: [], ...s };
    }
    if (skipped) ctx.ui?.toast?.show?.(`¡Tu cofrera está llena! ${skipped === 1 ? 'Queda 1 misión' : `Quedan ${skipped} misiones`} con cofre por reclamar: abre algún cofre primero.`, { icon: '🎁', type: 'warn', duration: 3600 });
    if (!total) { if (skipped) { sfx(ctx, 'error'); this.render(); } return; }
    showRewardModal(ctx, { title: '¡Todo reclamado!', icon: '🎁', text: `Has reclamado ${n} misi${n === 1 ? 'ón' : 'ones'}.`, summary: total });
    this.render();
  },
};

export default screen;
