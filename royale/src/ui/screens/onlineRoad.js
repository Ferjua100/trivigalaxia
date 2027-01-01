// Pantalla Caminos Online (id `onlineRoad`, design/online_road/SPEC.md): dos caminos SOLO de partidas online por copas
// contra compañeros, separados de los trofeos contra la IA: «🏰 Clásico» y «🏈 Touchdown». Un premio cada 100 copas Online
// hasta 5.000 (50 hitos por camino) con cosméticos EXCLUSIVOS (nunca en cofres ni tienda). Cada hito se reclama una vez;
// «alcanzado» = récord (best) del modo. Reutiliza el aspecto del Camino de trofeos (tr-*), pastillas de premio,
// blockIfChestsFull, showRewardModal y la revelación de cosméticos.
// params: { mode?: 'classic'|'touchdown', focus?: copas del hito al que ir }
import { h, clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { rewardPills, summaryToReward, convertedPills, CONVERTED_NOTE, showRewardModal, blockIfChestsFull, burst, chestCountOf, freeChestSlots } from './missions.js';
import { cosmeticVisual, sfx, isReduced } from './cosmeticArt.js';
import { revealCosmetics, revealItemsFromSummary, cardRevealItemsFromSummary } from './cosmeticReveal.js';
import { openCosmeticDetail } from './customize.js';
import { renderCard, openCardDetail } from '../components/cardView.js';

export const ONLINE_ROAD_TABS = [
  { id: 'classic', label: 'Clásico', icon: '🏰', title: 'Camino Online Clásico', source: 'onlineRoad', play: 'Clásico' },
  { id: 'touchdown', label: 'Touchdown', icon: '🏈', title: 'Camino Online Touchdown', source: 'onlineTdRoad', play: 'Touchdown' },
];
const tabOf = (mode) => ONLINE_ROAD_TABS.find((t) => t.id === mode) || ONLINE_ROAD_TABS[0];
const SEG = 500;
const MARKS = [1000, 2000, 3000, 4000];
let memoryMode = 'classic';

const safe = (fn, fb) => { try { const v = fn(); return v ?? fb; } catch { return fb; } };
const nonCosmeticReward = (reward = {}) => { const { cosmetic, cosmetics, card, ...rest } = reward || {}; void cosmetic; void cosmetics; void card; return rest; };
const hasAnyReward = (rw = {}) => Object.entries(rw).some(([k, v]) => k !== 'converted' && (Array.isArray(v) ? v.length : v));
const cosmeticIdsOf = (reward = {}) => [...(reward?.cosmetic ? [reward.cosmetic] : []), ...(reward?.cosmetics || [])];
// 3.3: carta exclusiva del paso (reward.card), si la hay y existe.
const cardOf = (ctx, reward = {}) => (reward?.card ? ctx.content.cardsById?.[reward.card] || null : null);

/**
 * Estado de un camino para la vista (puro respecto al DOM): pasos, récord, copas, siguiente hito, progreso.
 * Acepta lo que devuelve ctx.onlineRoad.state(mode) (onlineRoadState) y lo completa si falta algo.
 */
export function onlineRoadView(st = {}) {
  const steps = (Array.isArray(st?.steps) ? st.steps : []).slice().sort((a, b) => (a.trophies || 0) - (b.trophies || 0));
  const best = Math.max(0, Math.floor(Number(st?.best) || 0));
  const trophies = Math.max(0, Math.floor(Number(st?.trophies ?? best) || 0));
  const last = steps.length ? steps[steps.length - 1].trophies : 5000;
  const nextRaw = st?.next;
  const next = (nextRaw && typeof nextRaw === 'object' ? nextRaw : null)
    || (Number.isFinite(nextRaw) ? steps.find((s) => s.trophies === nextRaw) : null)
    || steps.find((s) => !s.reached && best < s.trophies) || null;
  const prevT = next ? Math.max(0, ...steps.filter((s) => s.trophies < next.trophies).map((s) => s.trophies)) : last;
  const pct = next ? Math.max(0, Math.min(1, (best - prevT) / Math.max(1, next.trophies - prevT))) : 1;
  const claimableCount = Number.isFinite(st?.claimableCount) ? st.claimableCount : steps.filter((s) => s.claimable).length;
  return { steps, best, trophies, last, next, prevT, pct, claimableCount };
}

/** Pasos agrupados en tramos de `size` copas: [{ from, to, steps }]. */
export function onlineRoadSegments(steps = [], size = SEG) {
  const out = [];
  for (const s of steps) {
    const i = Math.max(0, Math.ceil((s.trophies || 0) / size) - 1);
    const from = i * size; const to = from + size;
    let seg = out.find((x) => x.from === from);
    if (!seg) { seg = { from, to, steps: [] }; out.push(seg); }
    seg.steps.push(s);
  }
  return out.sort((a, b) => a.from - b.from);
}

const api = (ctx) => ctx.onlineRoad || null;
const stateOf = (ctx, mode) => onlineRoadView(safe(() => api(ctx)?.state?.(mode), null) || {});
const countOf = (ctx, mode) => safe(() => api(ctx)?.claimableCount?.(mode), 0) || 0;

/** Reclama un hito (revelación de cosméticos si los trae). → Promise<summary|null>. */
export async function claimOnlineRoadStep(ctx, mode, step) {
  if (!step?.claimable || !api(ctx)?.claim) return null;
  if (blockIfChestsFull(ctx, step.reward)) return null;
  let sum = null;
  try { sum = api(ctx).claim(mode, step.id); } catch (e) { console.warn('[onlineRoad] claim', e); sum = null; }
  if (!sum) { sfx(ctx, 'error'); return null; }
  await showClaimed(ctx, mode, sum, `🏆 ¡Premio del Camino Online: ${fmt(step.trophies)}!`, `Hito de ${fmt(step.trophies)} copas Online`);
  return sum;
}

async function showClaimed(ctx, mode, sum, title, text) {
  const tab = tabOf(mode);
  // 3.3: primero la carta exclusiva nueva («¡NUEVA CARTA!»), luego los cosméticos.
  const cardItems = cardRevealItemsFromSummary(sum, ctx.content);
  const items = [...cardItems, ...revealItemsFromSummary(sum, ctx.content)];
  const revealedCards = new Set(cardItems.map((c) => c.id));
  const shown = { ...sum, trophies: 0, cards: (sum.cards || []).filter((c) => !revealedCards.has(c.id)) };
  if (!items.length) { showRewardModal(ctx, { title: title.replace(/^🏆\s*/, ''), icon: tab.icon, text, summary: shown }); return; }
  const { converted = [], cosmetics, ...rest } = summaryToReward(shown);
  void cosmetics;
  let extras = null;
  if (hasAnyReward(rest) || converted.length) {
    const pills = rewardPills(ctx, rest);
    for (const p of convertedPills(ctx, converted)) pills.appendChild(p);
    extras = h('div.cr-extras', {}, h('div.cr-extras-title', {}, 'Y además:'), pills,
      sum.chests?.length ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
      converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null);
  }
  await revealCosmetics(ctx, items, { title, source: tab.source, extras });
}

let st = null;

function stepEl(ctx, mode, s, best) {
  const state = s.claimable ? 'is-claimable' : s.claimed ? 'is-claimed' : 'is-locked';
  const cosIds = cosmeticIdsOf(s.reward);
  const rest = nonCosmeticReward(s.reward);
  const card = cardOf(ctx, s.reward);
  const exclusive = cosIds.length > 0 || !!card;
  const el = h(`div.tr-ms.or-step.${state}`, { dataset: { trophies: s.trophies, step: s.id || '' }, class: exclusive ? 'is-exclusive' : '' },
    h('div.tr-dot', {}, s.claimed ? '✔' : s.claimable ? '🎁' : '🔒'),
    h('div.tr-card', {},
      h('div.tr-card-head', {},
        h('span.tr-trophies', {}, `🏆 ${fmt(s.trophies)}`),
        exclusive ? h('span.tr-excl', {}, '⭐ EXCLUSIVO') : null),
      hasAnyReward(rest) ? rewardPills(ctx, rest, { small: true }) : null,
      card ? cardTile(ctx, card) : null,
      cosIds.length ? h('div.tr-cos', {}, cosIds.map((id) => {
        const d = ctx.content.cosmeticsById?.[id];
        if (!d) return null;
        const owned = safe(() => ctx.cosmetics.isOwned(id), false);
        return h(`button.tr-cos-item.t-${d.type}.r-${d.rarity}`, { 'aria-label': `${d.name}${owned ? ', conseguido' : ''}`,
          onclick: () => { sfx(ctx, 'tap'); openCosmeticDetail(ctx, id, { onChange: () => render(ctx, { keepScroll: true }) }); } },
        h('div.tr-cos-vis', {}, cosmeticVisual(d, { size: 's', ctx })),
        h('div.tr-cos-name', {}, d.name),
        h('span.tr-cos-ribbon', {}, 'EXCLUSIVO'),
        owned ? h('span.tr-cos-owned', {}, '✔') : null);
      })) : null,
      h('div.tr-card-foot', {},
        s.claimable ? h('button.btn.btn-green.tr-claim.or-claim', { onclick: (e) => { e.stopPropagation(); onClaim(ctx, mode, s, el); } }, '🎁 ¡Reclamar!')
          : s.claimed ? h('span.tr-state', {}, '✔ Reclamado')
            : h('span.tr-state.is-locked', {}, `🔒 Faltan ${fmt(Math.max(0, s.trophies - best))} 🏆`))));
  return el;
}

/** 3.3: ficha de la carta exclusiva de un paso (dibujo + nombre; abre su ficha). */
function cardTile(ctx, def) {
  const owned = safe(() => ctx.cards.isOwned(def.id), false);
  return h('div.tr-cos.or-card-row', {},
    h(`button.tr-cos-item.or-card-item.r-${def.rarity}`, { 'aria-label': `Carta ${def.name}${owned ? ', conseguida' : ''}`, dataset: { card: def.id },
      onclick: () => { sfx(ctx, 'tap'); openCardDetail(ctx, def.id, { onChange: () => render(ctx, { keepScroll: true }) }); } },
    h('div.tr-cos-vis.or-card-vis', {}, renderCard(def, { size: 's', owned, locked: !owned, reveal: !owned, tilt: false, showLevel: owned, level: safe(() => ctx.cards.level(def.id), 1) })),
    h('div.tr-cos-name', {}, `🃏 ${def.name}`),
    h('span.tr-cos-ribbon', {}, 'CARTA EXCLUSIVA'),
    owned ? h('span.tr-cos-owned', {}, '✔') : null));
}

async function onClaim(ctx, mode, s, el) {
  sfx(ctx, 'click');
  if (!isReduced(ctx)) burst(el, { count: 20, symbols: ['★', '✦', '🏆', '✨'] });
  await claimOnlineRoadStep(ctx, mode, s);
  if (st?.root?.isConnected) render(ctx, { keepScroll: true });
}

/** Suma resúmenes de premios (para enseñar lo de «Reclamar todo» de una vez). */
function mergeSummaries(list) {
  const out = { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], cosmeticItems: [], cosmeticDuplicates: [], convertedChests: [], pendingChests: [] };
  for (const s of list) {
    if (!s) continue;
    out.gold += Number(s.gold) || 0; out.gems += Number(s.gems) || 0; out.xp += Number(s.xp) || 0;
    for (const k of ['cards', 'chests', 'cosmetics', 'cosmeticItems', 'cosmeticDuplicates', 'convertedChests', 'pendingChests']) if (Array.isArray(s[k])) out[k].push(...s[k]);
  }
  return out;
}

/**
 * «Reclamar todo»: reclama en orden los hitos listos. Los que traen cofres solo mientras quepan en la cofrera (así ningún
 * cofre se cambia por oro); los que no caben se quedan esperando y se avisa.
 */
async function onClaimAll(ctx, mode, steps) {
  const ready = steps.filter((s) => s.claimable);
  if (!ready.length || !api(ctx)?.claim) return;
  sfx(ctx, 'click');
  let free = freeChestSlots(ctx);
  const sums = []; let left = 0;
  for (const s of ready) {
    const n = chestCountOf(s.reward);
    if (n && n > free) { left++; continue; }
    let sum = null;
    try { sum = api(ctx).claim(mode, s.id); } catch (e) { console.warn('[onlineRoad] claim', e); sum = null; }
    if (!sum) continue;
    free -= n;
    sums.push(sum);
  }
  if (left) ctx.ui?.toast?.show?.(`${left === 1 ? 'Un premio con cofre te espera' : `${left} premios con cofre te esperan`}: abre algún cofre y vuelve a reclamar${left === 1 ? 'lo' : 'los'}.`, { icon: '🎁', type: 'warn', duration: 4200 });
  if (!sums.length) { if (!left) sfx(ctx, 'error'); if (st?.root?.isConnected) render(ctx, { keepScroll: true }); return; }
  const n = sums.length;
  await showClaimed(ctx, mode, mergeSummaries(sums), `🏆 ¡${n} premio${n === 1 ? '' : 's'} del Camino Online!`, `Has reclamado ${n} premio${n === 1 ? '' : 's'} del ${tabOf(mode).title}.`);
  if (st?.root?.isConnected) render(ctx, { keepScroll: true });
}

// «⚔️ ¡A ganar copas…!» lleva a ⚔️ Jugar con su modo; la flecha «‹» vuelve a 🎁 Premios (design/online_menu §4.5).
function goOnline(ctx, mode) { ctx.router.go('online', { mode, again: true, tab: 'play' }, { replace: true }); }
function goPrizes(ctx) { ctx.router.go('online', { again: true, tab: 'prizes' }, { replace: true }); }

function render(ctx, { keepScroll = false, focus = null } = {}) {
  const root = st?.root; if (!root) return;
  const mode = st.mode;
  const tab = tabOf(mode);
  const prevScroll = root.scrollTop;
  clear(root);
  const v = stateOf(ctx, mode);
  const { steps, best, trophies: cur, last, next } = v;
  const claimable = steps.filter((s) => s.claimable);
  const exclusiveLeft = steps.filter((s) => !s.reached && !s.claimed && (cosmeticIdsOf(s.reward).length || cardOf(ctx, s.reward))).length;
  const nextCard = next ? cardOf(ctx, next.reward) : null;
  const nextCos = next && !nextCard ? cosmeticIdsOf(next.reward).map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean)[0] : null;
  const hasRecord = best > cur;
  const R = { win: 30, loss: 20, protectionBelow: 300, ...(ctx.content.onlineRoad?.trophies || {}), ...(safe(() => api(ctx)?.rules?.(), null) || {}) };

  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); goPrizes(ctx); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🛣️'), 'Camino Online'),
    h('div.eco-head-chip.or-head-chip', { title: `Copas Online ${tab.label}` }, `🏆 ${fmt(cur)}`));

  const tabs = h('div.tabs.pg-tabs.or-tabs', { role: 'tablist' }, ONLINE_ROAD_TABS.map((t) => {
    const n = countOf(ctx, t.id);
    return h(`button.tab.pg-tab.or-tab${t.id === mode ? '.active' : ''}`, { role: 'tab', dataset: { mode: t.id }, 'aria-selected': t.id === mode ? 'true' : 'false',
      onclick: () => { if (t.id === mode) return; sfx(ctx, 'tap'); st.mode = t.id; memoryMode = t.id; render(ctx); } },
    h('span.pg-tab-ic', {}, t.icon), h('span', {}, t.label), n ? h('span.badge.badge-red.pg-tab-badge', {}, String(n)) : null);
  }));

  const summaryLine = h('p.or-summary', {}, h('b', {}, `🏆 ${fmt(cur)} copas Online`), ` · Récord ${fmt(best)}`);
  const hero = h('div.tr-hero.panel.or-hero', { class: `is-${mode}` },
    summaryLine,
    h('div.tr-hero-top', {},
      h('div.tr-hero-big', {}, h('span', {}, tab.icon), h('b', {}, fmt(cur)), last && cur < last ? h('small', {}, `de ${fmt(last)}`) : (last ? h('small', {}, '¡Camino completado!') : null),
        hasRecord ? h('small.tr-record', { title: 'El Camino cuenta tu récord de copas Online' }, `🥇 Récord ${fmt(best)}`) : null),
      h('div.tr-hero-next', {},
        next ? [h('div.tr-hero-label', {}, 'Siguiente premio: ', h('b', {}, `🏆 ${fmt(next.trophies)}`), nextCos || nextCard ? h('span.tr-excl.is-inline', {}, '⭐ EXCLUSIVO') : null),
          nextCard ? h('div.tr-hero-cos.or-hero-card', {}, renderCard(nextCard, { size: 's', owned: false, locked: true, reveal: true, tilt: false }), h('span', {}, `🃏 Carta: ${nextCard.name}`)) : null,
          nextCos ? h('div.tr-hero-cos', {}, cosmeticVisual(nextCos, { size: 's', ctx }), h('span', {}, nextCos.name)) : null,
          h('div.tr-bar', {}, h('div.tr-bar-fill', { style: { width: `${Math.round(v.pct * 100)}%` } }), h('span.tr-bar-text', {}, `${hasRecord ? 'Récord ' : ''}${fmt(best)} / ${fmt(next.trophies)}`))]
          : h('div.tr-hero-label', {}, steps.length ? `🌟 ¡Has completado el ${tab.title}! ¡Eres una leyenda de la clase!` : 'El Camino Online aparecerá pronto.'))),
    h('div.tr-total', { title: 'Progreso total del camino' },
      h('div.tr-total-fill', { style: { width: `${Math.min(100, (best / Math.max(1, last)) * 100)}%` } }),
      MARKS.filter((t) => t < last).map((t) => h('span.tr-total-mark', { style: { left: `${(t / last) * 100}%` } }, fmt(t)))),
    h('div.tr-hero-btns', {},
      claimable.length > 1 ? h('button.btn.btn-primary.or-claimall', { onclick: () => onClaimAll(ctx, mode, steps) }, `🎁 Reclamar todo (${claimable.length})`)
        : claimable.length ? h('button.btn.btn-primary.tr-jump', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-ms.is-claimable')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '🎁 1 premio por reclamar') : null,
      h('button.btn.btn-blue.tr-jump-me', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-here')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '📍 Ir a mi posición'),
      h('button.btn.btn-green.tr-play.or-play', { onclick: () => { sfx(ctx, 'click'); goOnline(ctx, mode); } }, `⚔️ ¡A ganar copas Online ${tab.label}!`)),
    h('p.tr-note', {}, `🌐 Solo cuentan las partidas online «Con trofeos» de ${tab.play} contra compañeros: +${R.win} copas al ganar y −${R.loss} al perder (por debajo de ${R.protectionBelow} no pierdes copas). La IA y las amistosas no cuentan.`),
    h('p.tr-note', {}, `⭐ Los premios EXCLUSIVOS solo se consiguen aquí: nunca salen en cofres ni en la tienda.${mode === 'classic' ? ' Las 5 cartas exclusivas, cuando ya son tuyas, sí salen en tus cofres para mejorarlas.' : ''}${exclusiveLeft === 1 ? ' Te queda 1 hito exclusivo.' : exclusiveLeft ? ` Te quedan ${exclusiveLeft} hitos exclusivos.` : ''}`));

  const track = h('div.tr-road');
  let hereShown = false;
  for (const seg of onlineRoadSegments(steps, SEG)) {
    const reachedAll = seg.steps.every((s) => s.reached || s.claimed);
    track.appendChild(h(`div.tr-seg${reachedAll ? '.is-done' : ''}`, {}, h('span', {}, `${fmt(seg.from)} – ${fmt(Math.min(seg.to, last))} 🏆`)));
    for (const s of seg.steps) {
      if (!hereShown && !s.reached && best < s.trophies) {
        track.appendChild(h('div.tr-here', {}, h('span.tr-here-pin', {}, '📍'), h('span', {}, hasRecord ? `¡Tu récord está aquí! ${fmt(best)} 🏆 · Ahora tienes ${fmt(cur)}` : `¡Estás aquí! ${fmt(best)} 🏆`)));
        hereShown = true;
      }
      track.appendChild(stepEl(ctx, mode, s, best));
    }
  }
  if (steps.length && !hereShown) track.appendChild(h('div.tr-here.is-end', {}, h('span.tr-here-pin', {}, '👑'), h('span', {}, `¡Camino completado! ${fmt(best)} 🏆`)));
  const body = steps.length ? h('div.tr-road-wrap', {}, h('div.tr-line'), h('div.tr-line-fill'), track)
    : h('div.empty-state', {}, h('p', {}, 'El Camino Online aparecerá pronto.'));
  root.appendChild(h('div.eco-page.tr-page.or-page', { class: `is-${mode}` }, header, tabs, hero, body));
  requestAnimationFrame(() => {
    const wrap = root.querySelector('.tr-road-wrap'); const here = root.querySelector('.tr-here'); const fill = root.querySelector('.tr-line-fill');
    if (wrap && here && fill) fill.style.height = `${Math.max(0, here.offsetTop + here.offsetHeight / 2)}px`;
  });
  if (keepScroll) { root.scrollTop = prevScroll; return; }
  requestAnimationFrame(() => {
    const target = (focus != null && root.querySelector(`.tr-ms[data-trophies="${focus}"]`)) || root.querySelector('.tr-ms.is-claimable') || root.querySelector('.tr-here');
    if (target) {
      const r = target.getBoundingClientRect(); const rr = root.getBoundingClientRect();
      const visible = r.top >= rr.top && r.bottom <= Math.min(rr.bottom, window.innerHeight) - 6;
      if (!visible) target.scrollIntoView({ block: 'center' });
    }
    if (focus != null && target?.classList.contains('tr-ms')) { target.classList.add('is-focus'); setTimeout(() => target.classList.remove('is-focus'), 1800); }
  });
}

export default {
  id: 'onlineRoad', title: 'Camino Online', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    const mode = params.mode === 'touchdown' || params.mode === 'classic' ? params.mode : memoryMode;
    memoryMode = mode;
    st = { root, mode };
    render(ctx, { focus: params.focus ?? null });
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (st?.root === root && !ctx.ui.modal?.count && !document.querySelector('.cr-overlay')) render(ctx, { keepScroll: true }); }, 250); };
    st.offs = ['onlineRoad:trophies', 'onlineRoad:claimed', 'cosmetic:unlocked', 'card:unlocked'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { (st?.offs || []).forEach((f) => f?.()); st = null; },
};
