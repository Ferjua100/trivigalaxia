// Pantalla «Camino 2 vs 2» (id `duoRoad`, design/two_v_two/SPEC.md §8): los premios de las copas 2 vs 2 (30 hitos hasta
// 5.000). Mismo aspecto y mismas piezas que el Camino Online (tr-*, pastillas de premio, revelación de cosméticos), con su
// color (azul y verde, los dos compañeros). «Alcanzado» = récord de copas 2 vs 2. Cada hito se reclama UNA vez; los hitos
// cerrados dicen cuánto falta (nunca un botón muerto). Los cofres que no caben se guardan (ctx.duo los deja pendientes).
// params: { focus?: copas del hito al que ir }
import { h, clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { rewardPills, summaryToReward, showRewardModal, burst } from './missions.js';
import { cosmeticVisual, sfx, isReduced } from './cosmeticArt.js';
import { revealCosmetics, revealItemsFromSummary } from './cosmeticReveal.js';
import { openCosmeticDetail } from './customize.js';
import { onlineRoadView, onlineRoadSegments } from './onlineRoad.js';

const SEG = 1000;
const MARKS = [1000, 2000, 3000, 4000];
const safe = (fn, fb) => { try { const v = fn(); return v ?? fb; } catch { return fb; } };
const cosIdsOf = (reward = {}) => [...(reward?.cosmetic ? [reward.cosmetic] : []), ...(reward?.cosmetics || [])];
const plainReward = (reward = {}) => { const { cosmetic, cosmetics, ...rest } = reward || {}; void cosmetic; void cosmetics; return rest; };
const hasAny = (rw = {}) => Object.entries(rw).some(([k, v]) => k !== 'converted' && (Array.isArray(v) ? v.length : v));

/** Texto del hito cerrado (SPEC §8): «Te faltan 120 copas 2 vs 2». */
export function duoRoadMissing(step, best) { return `Te faltan ${fmt(Math.max(0, (Number(step?.trophies) || 0) - (Number(best) || 0)))} copas 2 vs 2`; }

let st = null;

async function showClaimed(ctx, sum, title, text) {
  const items = revealItemsFromSummary(sum, ctx.content);
  const shown = { ...sum, trophies: 0 };
  const pending = Number(sum.chestsPending) || 0;
  const pendingNote = pending ? `📦 ${pending === 1 ? 'Un cofre no cabía y te espera' : `${pending} cofres no cabían y te esperan`} guardado${pending === 1 ? '' : 's'}: abre un cofre y entrará solo.` : null;
  if (!items.length) { showRewardModal(ctx, { title: title.replace(/^👫\s*/, ''), icon: '👫', text: pendingNote ? `${text} ${pendingNote}` : text, summary: shown }); return; }
  const { cosmetics, converted, ...rest } = summaryToReward(shown);
  void cosmetics; void converted;
  let extras = null;
  if (hasAny(rest)) {
    extras = h('div.cr-extras', {}, h('div.cr-extras-title', {}, 'Y además:'), rewardPills(ctx, rest),
      sum.chests?.length ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
      pendingNote ? h('p.pg-reward-note', {}, pendingNote) : null);
  }
  await revealCosmetics(ctx, items, { title, source: 'duoRoad', extras });
}

async function onClaim(ctx, s, el) {
  sfx(ctx, 'click');
  if (!isReduced(ctx)) burst(el, { count: 20, symbols: ['★', '✦', '🏆', '✨'] });
  const sum = safe(() => ctx.duo.claim(s.id), null);
  if (!sum) sfx(ctx, 'error');
  else await showClaimed(ctx, sum, `👫 ¡Premio del Camino 2 vs 2: ${fmt(s.trophies)}!`, `Hito de ${fmt(s.trophies)} copas 2 vs 2.`);
  if (st?.root?.isConnected) render(ctx, { keepScroll: true });
}

async function onClaimAll(ctx) {
  sfx(ctx, 'click');
  const sum = safe(() => ctx.duo.claimAll(), null);
  const n = sum?.steps?.length || 0;
  if (!n) { sfx(ctx, 'error'); if (st?.root?.isConnected) render(ctx, { keepScroll: true }); return; }
  await showClaimed(ctx, sum, `👫 ¡${n} premio${n === 1 ? '' : 's'} del Camino 2 vs 2!`, `Has reclamado ${n} premio${n === 1 ? '' : 's'} del Camino 2 vs 2.`);
  if (st?.root?.isConnected) render(ctx, { keepScroll: true });
}

function stepEl(ctx, s, best) {
  const state = s.claimable ? 'is-claimable' : s.claimed ? 'is-claimed' : 'is-locked';
  const cosIds = cosIdsOf(s.reward).filter((id) => ctx.content.cosmeticsById?.[id]);
  const rest = plainReward(s.reward);
  const el = h(`div.tr-ms.or-step.duo-step.${state}`, { dataset: { trophies: s.trophies, step: s.id || '' }, class: cosIds.length ? 'is-exclusive' : '' },
    h('div.tr-dot', {}, s.claimed ? '✔' : s.claimable ? '🎁' : '🔒'),
    h('div.tr-card', {},
      h('div.tr-card-head', {},
        h('span.tr-trophies', {}, `🏆 ${fmt(s.trophies)}`),
        cosIds.length ? h('span.tr-excl', {}, '⭐ EXCLUSIVO') : null),
      hasAny(rest) ? rewardPills(ctx, rest, { small: true }) : null,
      cosIds.length ? h('div.tr-cos', {}, cosIds.map((id) => {
        const d = ctx.content.cosmeticsById[id];
        const owned = safe(() => ctx.cosmetics.isOwned(id), false);
        return h(`button.tr-cos-item.t-${d.type}.r-${d.rarity}`, { 'aria-label': `${d.name}${owned ? ', conseguido' : ''}`,
          onclick: () => { sfx(ctx, 'tap'); openCosmeticDetail(ctx, id, { onChange: () => render(ctx, { keepScroll: true }) }); } },
        h('div.tr-cos-vis', {}, cosmeticVisual(d, { size: 's', ctx })),
        h('div.tr-cos-name', {}, d.name),
        h('span.tr-cos-ribbon', {}, 'EXCLUSIVO'),
        owned ? h('span.tr-cos-owned', {}, '✔') : null);
      })) : null,
      h('div.tr-card-foot', {},
        s.claimable ? h('button.btn.btn-green.tr-claim.duo-claim', { onclick: (e) => { e.stopPropagation(); onClaim(ctx, s, el); } }, '🎁 ¡Reclamar!')
          : s.claimed ? h('span.tr-state', {}, '✔ Reclamado')
            : h('button.tr-state.is-locked.duo-step-locked', { onclick: () => { sfx(ctx, 'tap'); ctx.ui?.toast?.show?.(`${duoRoadMissing(s, best)}.`, { icon: '🔒', type: 'info' }); } }, `🔒 Faltan ${fmt(Math.max(0, s.trophies - best))} 🏆`))));
  return el;
}

// «👫 ¡A jugar 2 vs 2!» lleva a ⚔️ Jugar con 2 vs 2; la flecha «‹» vuelve a 🎁 Premios (design/online_menu §4.5).
function goPlay(ctx) { ctx.router.go('online', { mode: 'duo', again: true, tab: 'play' }, { replace: true }); }
function goPrizes(ctx) { ctx.router.go('online', { again: true, tab: 'prizes' }, { replace: true }); }

function render(ctx, { keepScroll = false, focus = null } = {}) {
  const root = st?.root; if (!root) return;
  const prevScroll = root.scrollTop;
  clear(root);
  const v = onlineRoadView(safe(() => ctx.duo.road(), null) || {});
  const { steps, best, trophies: cur, last, next } = v;
  const claimable = steps.filter((s) => s.claimable);
  const nextCos = next ? cosIdsOf(next.reward).map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean)[0] : null;
  const exclusiveLeft = steps.filter((s) => !s.reached && !s.claimed && cosIdsOf(s.reward).length).length;
  const hasRecord = best > cur;
  const R = { win: 30, loss: 20, protectionBelow: 300, ...(ctx.content.duo?.trophies || {}) };

  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); goPrizes(ctx); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🛣️'), 'Camino 2 vs 2'),
    h('div.eco-head-chip.or-head-chip', { title: 'Copas 2 vs 2' }, `🏆 ${fmt(cur)}`));

  const hero = h('div.tr-hero.panel.or-hero.duo-road-hero', {},
    h('p.or-summary', {}, h('b', {}, `🏆 ${fmt(cur)} copas 2 vs 2`), ` · Récord ${fmt(best)}`),
    h('div.tr-hero-top', {},
      h('div.tr-hero-big', {}, h('span', {}, '👫'), h('b', {}, fmt(cur)), last && best < last ? h('small', {}, `de ${fmt(last)}`) : (steps.length ? h('small', {}, '¡Camino completado!') : null),
        hasRecord ? h('small.tr-record', { title: 'El Camino cuenta tu récord de copas 2 vs 2' }, `🥇 Récord ${fmt(best)}`) : null),
      h('div.tr-hero-next', {},
        next ? [h('div.tr-hero-label', {}, 'Siguiente premio: ', h('b', {}, `🏆 ${fmt(next.trophies)}`), nextCos ? h('span.tr-excl.is-inline', {}, '⭐ EXCLUSIVO') : null),
          nextCos ? h('div.tr-hero-cos', {}, cosmeticVisual(nextCos, { size: 's', ctx }), h('span', {}, nextCos.name)) : null,
          h('div.tr-bar', {}, h('div.tr-bar-fill', { style: { width: `${Math.round(v.pct * 100)}%` } }), h('span.tr-bar-text', {}, `${hasRecord ? 'Récord ' : ''}${fmt(best)} / ${fmt(next.trophies)}`))]
          : h('div.tr-hero-label', {}, steps.length ? '🌟 ¡Has completado el Camino 2 vs 2! ¡Sois un equipo de leyenda!' : 'El Camino 2 vs 2 aparecerá pronto.'))),
    steps.length ? h('div.tr-total', { title: 'Progreso total del camino' },
      h('div.tr-total-fill', { style: { width: `${Math.min(100, (best / Math.max(1, last)) * 100)}%` } }),
      MARKS.filter((t) => t < last).map((t) => h('span.tr-total-mark', { style: { left: `${(t / last) * 100}%` } }, fmt(t)))) : null,
    h('div.tr-hero-btns', {},
      claimable.length > 1 ? h('button.btn.btn-primary.or-claimall.duo-claimall', { onclick: () => onClaimAll(ctx) }, `🎁 Reclamar todo (${claimable.length})`)
        : claimable.length ? h('button.btn.btn-primary.tr-jump', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-ms.is-claimable')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '🎁 1 premio por reclamar') : null,
      steps.length ? h('button.btn.btn-blue.tr-jump-me', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.tr-here')?.scrollIntoView({ behavior: isReduced(ctx) ? 'auto' : 'smooth', block: 'center' }); } }, '📍 Ir a mi posición') : null,
      h('button.btn.btn-green.tr-play.duo-road-play', { onclick: () => { sfx(ctx, 'click'); goPlay(ctx); } }, '👫 ¡A jugar 2 vs 2!')),
    h('p.tr-note', {}, `👫 Solo cuentan las partidas 2 vs 2 con tus compañeros de clase: +${R.win} copas al ganar y −${R.loss} al perder (por debajo de ${R.protectionBelow} no pierdes copas). Ganan o pierden los dos del equipo. Si tu compañero se va y pierdes, no pierdes copas.`),
    h('p.tr-note', {}, `⭐ Los premios EXCLUSIVOS solo se consiguen aquí: nunca salen en cofres ni en la tienda.${exclusiveLeft === 1 ? ' Te queda 1 hito exclusivo.' : exclusiveLeft ? ` Te quedan ${exclusiveLeft} hitos exclusivos.` : ''}`));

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
      track.appendChild(stepEl(ctx, s, best));
    }
  }
  if (steps.length && !hereShown) track.appendChild(h('div.tr-here.is-end', {}, h('span.tr-here-pin', {}, '👑'), h('span', {}, `¡Camino completado! ${fmt(best)} 🏆`)));
  const body = steps.length ? h('div.tr-road-wrap', {}, h('div.tr-line'), h('div.tr-line-fill'), track)
    : h('div.empty-state', {}, h('p', {}, 'El Camino 2 vs 2 aparecerá pronto. ¡Mientras tanto, a jugar con tus compañeros!'));
  root.appendChild(h('div.eco-page.tr-page.or-page.duo-road-page', {}, header, hero, body));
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
  id: 'duoRoad', title: 'Camino 2 vs 2', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    st = { root };
    render(ctx, { focus: params.focus ?? null });
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (st?.root === root && !ctx.ui.modal?.count && !document.querySelector('.cr-overlay')) render(ctx, { keepScroll: true }); }, 250); };
    st.offs = ['duo:trophies', 'duo:claimed', 'cosmetic:unlocked'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { (st?.offs || []).forEach((f) => f?.()); st = null; },
};
