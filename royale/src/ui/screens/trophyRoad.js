// Pantalla Camino de trofeos (id `trophyRoad`): 39 hitos hasta 10.000 🏆 en tramos de 1.000, barra de progreso,
// marcador «Estás aquí», premios con cosméticos EXCLUSIVOS (cinta dorada; nunca en cofres ni tienda) y reclamación
// manual con revelación. Retroactivo: si tu récord ya pasa un hito, está listo para reclamar.
import { h, clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { rewardPills, summaryToReward, convertedPills, CONVERTED_NOTE, showRewardModal, blockIfChestsFull, burst } from './missions.js';
import { cosmeticVisual, sfx, isReduced } from './cosmeticArt.js';
import { revealCosmetics, revealItemsFromSummary } from './cosmeticReveal.js';
import { openCosmeticDetail } from './customize.js';

/** Recompensa sin los cosméticos (se enseñan aparte, con su arte). */
function nonCosmeticReward(reward = {}) { const { cosmetic, cosmetics, ...rest } = reward || {}; void cosmetic; void cosmetics; return rest; }
const hasAnyReward = (rw = {}) => Object.entries(rw).some(([k, v]) => k !== 'converted' && (Array.isArray(v) ? v.length : v));

/**
 * Reclama un hito del Camino con revelación de sus cosméticos. → Promise<summary|null>
 * (lo usan esta pantalla y la de Arenas).
 */
export async function claimRoadMilestone(ctx, m, { onDone } = {}) {
  if (!m?.claimable) return null;
  if (!m.bonusOnly && blockIfChestsFull(ctx, m.reward)) return null;
  const sum = ctx.arenas.claimRoad(m.index);
  if (!sum) { sfx(ctx, 'error'); return null; }
  const items = revealItemsFromSummary(sum, ctx.content);
  // sum.trophies es el umbral del hito, no un premio: no se pinta como «+100 🏆».
  const shown = { ...sum, trophies: 0 };
  const { converted = [], cosmetics, ...rest } = summaryToReward(shown);
  void cosmetics;
  if (!items.length) {
    showRewardModal(ctx, { title: '¡Premio del Camino!', icon: '🏆', text: `Hito de ${fmt(m.trophies)} trofeos`, summary: shown });
    onDone?.(sum);
    return sum;
  }
  let extras = null;
  if (hasAnyReward(rest) || converted.length) {
    const pills = rewardPills(ctx, rest);
    for (const p of convertedPills(ctx, converted)) pills.appendChild(p);
    extras = h('div.cr-extras', {}, h('div.cr-extras-title', {}, `Y además, del hito de ${fmt(m.trophies)} 🏆:`), pills,
      sum.chests?.length ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
      converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null);
  }
  await revealCosmetics(ctx, items, { title: `🏆 ¡Premio del Camino: ${fmt(m.trophies)}!`, source: 'trophyRoad', extras });
  onDone?.(sum);
  return sum;
}

let st = null;

function milestoneEl(ctx, m, best) {
  const state = m.claimable ? 'is-claimable' : m.claimed ? 'is-claimed' : 'is-locked';
  const got = m.claimed && !m.bonusOnly ? ctx.store.get().arenas?.roadGot?.[m.trophies] : null;   // lo cobrado con bonus de evento
  const rest = { ...nonCosmeticReward(m.bonusOnly ? {} : m.reward), ...(got || {}) };
  const cosIds = m.bonusOnly ? m.pendingCosmetics : m.cosmetics;
  const arena = m.arena ? ctx.content.arenasById?.[m.arena] : null;
  const el = h(`div.tr-ms.${state}`, { dataset: { trophies: m.trophies }, class: m.exclusive ? 'is-exclusive' : '' },
    h('div.tr-dot', {}, m.claimed ? '✔' : m.claimable ? '🎁' : '🔒'),
    h('div.tr-card', {},
      h('div.tr-card-head', {},
        h('span.tr-trophies', {}, `🏆 ${fmt(m.trophies)}`),
        arena ? h('span.tr-arena', {}, `${arena.theme?.emoji || '🏟️'} ¡Llegas a ${arena.name}!`) : null,
        m.exclusive ? h('span.tr-excl', {}, '⭐ EXCLUSIVO') : null),
      // Lo ya reclamado se enseña tal cual se recibió (sin el bonus del evento de ahora).
      hasAnyReward(rest) ? rewardPills(ctx, rest, { small: true, event: !m.claimed }) : null,
      cosIds.length ? h('div.tr-cos', {}, cosIds.map((id) => {
        const d = ctx.content.cosmeticsById?.[id];
        if (!d) return null;
        const owned = ctx.cosmetics.isOwned(id);
        return h(`button.tr-cos-item.t-${d.type}.r-${d.rarity}`, { 'aria-label': `${d.name}${owned ? ', conseguido' : ''}`, onclick: () => { sfx(ctx, 'tap'); openCosmeticDetail(ctx, id, { onChange: () => render(ctx, { keepScroll: true }) }); } },
          h('div.tr-cos-vis', {}, cosmeticVisual(d, { size: 's', ctx })),
          h('div.tr-cos-name', {}, d.name),
          d.exclusive || d.unlock?.type === 'trophyRoad' ? h('span.tr-cos-ribbon', {}, 'EXCLUSIVO') : null,
          owned ? h('span.tr-cos-owned', {}, '✔') : null);
      })) : null,
      m.bonusOnly ? h('p.tr-bonus', {}, '✨ ¡Novedad de la actualización! Ya tenías este hito: ahora trae premios nuevos.') : null,
      h('div.tr-card-foot', {},
        m.claimable ? h('button.btn.btn-green.tr-claim', { onclick: (e) => { e.stopPropagation(); onClaim(ctx, m, el); } }, m.bonusOnly ? '🎁 ¡Reclamar lo nuevo!' : '🎁 ¡Reclamar!')
          : m.claimed ? h('span.tr-state', {}, '✔ Reclamado')
            : h('span.tr-state.is-locked', {}, `🔒 Faltan ${fmt(Math.max(0, m.trophies - best))} 🏆`))));
  return el;
}

async function onClaim(ctx, m, el) {
  sfx(ctx, 'click');
  if (!isReduced(ctx)) burst(el, { count: 20, symbols: ['★', '✦', '🏆', '✨'] });
  await claimRoadMilestone(ctx, m);
  if (st?.root?.isConnected) render(ctx, { keepScroll: true });
}

function render(ctx, { keepScroll = false, focus = null } = {}) {
  const root = st?.root; if (!root) return;
  const prev = root.scrollTop;
  clear(root);
  const road = ctx.arenas.road();
  const prog = ctx.arenas.roadProgress();
  const best = prog.best;
  // Trofeos de ahora (los de la barra superior) y récord: el Camino avanza con el récord, pero se enseñan los dos.
  const cur = Math.max(0, Math.round(ctx.arenas.trophies?.() ?? best));
  const hasRecord = best > cur;
  const last = prog.last || 10000;
  const claimable = road.filter((m) => m.claimable);
  const exclusiveLeft = road.filter((m) => !m.reached && m.exclusive).length;
  const next = prog.next;
  const nextCos = next ? (next.cosmetics || []).map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean)[0] : null;
  const segs = ctx.arenas.roadSegments(1000);

  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.back('arenas'); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🛤️'), 'Camino de trofeos'),
    h('div.eco-head-chip', { title: 'Tus trofeos' }, `🏆 ${fmt(cur)}`));

  const hero = h('div.tr-hero.panel', {},
    h('div.tr-hero-top', {},
      h('div.tr-hero-big', {}, h('span', {}, '🏆'), h('b', {}, fmt(cur)), h('small', {}, `de ${fmt(last)}`),
        hasRecord ? h('small.tr-record', { title: 'El Camino cuenta tu récord de trofeos' }, `🥇 Récord ${fmt(best)}`) : null),
      h('div.tr-hero-next', {},
        next ? [h('div.tr-hero-label', {}, 'Siguiente premio: ', h('b', {}, `🏆 ${fmt(next.trophies)}`), next.exclusive ? h('span.tr-excl.is-inline', {}, '⭐ EXCLUSIVO') : null),
          nextCos ? h('div.tr-hero-cos', {}, cosmeticVisual(nextCos, { size: 's', ctx }), h('span', {}, nextCos.name)) : null,
          h('div.tr-bar', {}, h('div.tr-bar-fill', { style: { width: `${Math.round(prog.pct * 100)}%` } }), h('span.tr-bar-text', {}, `${hasRecord ? 'Récord ' : ''}${fmt(best)} / ${fmt(next.trophies)}`))]
          : h('div.tr-hero-label', {}, '🌟 ¡Has completado el Camino de trofeos! ¡Eres una leyenda!'))),
    h('div.tr-total', { title: 'Progreso total del camino' },
      h('div.tr-total-fill', { style: { width: `${Math.min(100, (best / last) * 100)}%` } }),
      [1000, 2500, 5000, 7500].filter((t) => t < last).map((t) => h('span.tr-total-mark', { style: { left: `${(t / last) * 100}%` } }, fmt(t)))),
    h('div.tr-hero-btns', {},
      claimable.length ? h('button.btn.btn-primary.tr-jump', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-ms.is-claimable')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } },
        `🎁 ${claimable.length} premio${claimable.length === 1 ? '' : 's'} por reclamar`) : null,
      h('button.btn.btn-blue.tr-jump-me', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-here')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '📍 Ir a mi posición'),
      h('button.btn.btn-green.tr-play', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('home'); } }, '⚔️ ¡A ganar trofeos!')),
    h('p.tr-note', {}, `⭐ Los premios EXCLUSIVOS solo se consiguen aquí: nunca salen en cofres ni en la tienda.${exclusiveLeft ? ` Te quedan ${exclusiveLeft} hitos exclusivos.` : ''}`));

  const track = h('div.tr-road');
  let hereShown = false;
  for (const seg of segs) {
    const reachedAll = seg.milestones.every((m) => m.reached);
    const segTo = Math.min(seg.to, last);
    track.appendChild(h(`div.tr-seg${reachedAll ? '.is-done' : ''}`, {}, h('span', {}, segTo > seg.from ? `${fmt(seg.from)} – ${fmt(segTo)} 🏆` : `${fmt(seg.from)} 🏆`)));
    for (const m of seg.milestones) {
      if (!hereShown && !m.reached) { track.appendChild(h('div.tr-here', {}, h('span.tr-here-pin', {}, '📍'), h('span', {}, hasRecord ? `¡Tu récord está aquí! ${fmt(best)} 🏆 · Ahora tienes ${fmt(cur)}` : `¡Estás aquí! ${fmt(best)} 🏆`))); hereShown = true; }
      track.appendChild(milestoneEl(ctx, m, best));
    }
  }
  if (!hereShown) track.appendChild(h('div.tr-here.is-end', {}, h('span.tr-here-pin', {}, '👑'), h('span', {}, `¡Camino completado! ${fmt(best)} 🏆`)));
  root.appendChild(h('div.eco-page.tr-page', {}, header, hero, h('div.tr-road-wrap', {}, h('div.tr-line'), h('div.tr-line-fill'), track)));
  // Línea de progreso hasta «Estás aquí».
  requestAnimationFrame(() => {
    const wrap = root.querySelector('.tr-road-wrap'); const here = root.querySelector('.tr-here'); const fill = root.querySelector('.tr-line-fill');
    if (wrap && here && fill) fill.style.height = `${Math.max(0, here.offsetTop + here.offsetHeight / 2)}px`;
  });
  if (keepScroll) { root.scrollTop = prev; return; }
  // Desplazamiento: al hito pedido, al primer premio por reclamar o a «Estás aquí».
  requestAnimationFrame(() => {
    const target = (focus != null && root.querySelector(`.tr-ms[data-trophies="${focus}"]`)) || root.querySelector('.tr-ms.is-claimable') || root.querySelector('.tr-here');
    // Solo se desplaza si el objetivo no se ve ya: con pocos trofeos el título y la tarjeta de progreso quedan a la vista.
    if (target) {
      const r = target.getBoundingClientRect(); const rr = root.getBoundingClientRect();
      const visible = r.top >= rr.top && r.bottom <= Math.min(rr.bottom, window.innerHeight) - 6;
      if (!visible) target.scrollIntoView({ block: 'center' });
    }
    if (focus != null && target?.classList.contains('tr-ms')) { target.classList.add('is-focus'); setTimeout(() => target.classList.remove('is-focus'), 1800); }
  });
}

export default {
  id: 'trophyRoad', title: 'Camino de trofeos', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    st = { root };
    render(ctx, { focus: params.focus ?? null });
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (st?.root === root && !ctx.ui.modal?.count && !document.querySelector('.cr-overlay')) render(ctx, { keepScroll: true }); }, 250); };
    st.offs = ['trophies:changed', 'cosmetic:unlocked'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { (st?.offs || []).forEach((f) => f?.()); st = null; },
};
