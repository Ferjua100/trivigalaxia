// Logros: medallas agrupadas por categoría (bronce, plata, oro, diamante), progreso y recompensas.
import { clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { TIERS, TIER_LABEL } from '../../progression/achievements.js';
import { h, imgWithFallback, pgHeader, rewardPills, showRewardModal, burst, sfx, progressBar, blockIfChestsFull, chestCountOf, freeChestSlots } from './missions.js';

const FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'claim', label: 'Por reclamar' },
  { id: 'done', label: 'Conseguidos' },
  { id: 'todo', label: 'En progreso' },
];
export const TD_FILTER = { id: 'touchdown', label: '🏈 Touchdown' };
let lastFilter = 'all';

export function filterEntries(list, f) {
  if (f === 'claim') return list.filter((e) => e.unlocked && !e.claimed);
  if (f === 'done') return list.filter((e) => e.unlocked);
  if (f === 'todo') return list.filter((e) => !e.unlocked);
  if (f === 'touchdown') return list.filter((e) => e.def?.category === 'touchdown');
  return list;
}

const dateFmt = (t) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

const screen = {
  id: 'achievements', title: 'Logros', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root;
    this.filter = params.filter || lastFilter;
    root.classList.add('pg-screen');
    this.render();
    let t = null;
    this.offs = [ctx.bus.on('achievement:unlocked', () => { clearTimeout(t); t = setTimeout(() => { if (root.isConnected && !(ctx.ui.modal?.count)) this.render(); }, 300); })];
  },
  unmount() { (this.offs || []).forEach((f) => f?.()); this.offs = []; },

  render() {
    const { ctx, root } = this;
    const scroll = root.scrollTop;
    clear(root);
    lastFilter = this.filter;
    const all = ctx.achievements.list();
    const sum = ctx.achievements.summary();
    const wrap = h('div.pg-wrap.pg-ach');
    wrap.append(pgHeader(ctx, { title: 'Logros', icon: '🏅', subtitle: 'Medallas para los grandes héroes' }));

    wrap.append(h('div.panel.pg-ach-summary', {},
      h('div.pg-ach-count', {}, h('b', {}, `${sum.unlocked}`), h('span', {}, `/ ${sum.total}`), h('small', {}, 'logros')),
      h('div.pg-ach-bar', {}, progressBar(sum.unlocked, Math.max(1, sum.total), { cls: 'progress-gold', label: `${Math.round((sum.unlocked / Math.max(1, sum.total)) * 100)} %` }),
        h('div.pg-ach-tiers', {}, TIERS.map((t) => h(`span.pg-tier-count.tier-${t}`, {}, h('span.pg-tier-dot'), `${sum.byTier[t]?.unlocked || 0}/${sum.byTier[t]?.total || 0}`)))),
      sum.claimable ? h('button.btn.btn-green.pg-ach-claimall', { onclick: () => this.claimAll() }, `🎁 Reclamar ${sum.claimable}`) : null));

    const chips = h('div.pg-filters');
    // 3.0: chip «Touchdown» (logros del modo Touchdown Royale) si el contenido los tiene.
    const filters = all.some((e) => e.def?.category === 'touchdown') ? [...FILTERS, TD_FILTER] : FILTERS;
    if (!filters.some((f) => f.id === this.filter)) this.filter = 'all';
    for (const f of filters) {
      const n = filterEntries(all, f.id).length;
      chips.append(h(`button.chip${f.id === this.filter ? '.active' : ''}`, { 'aria-pressed': f.id === this.filter ? 'true' : 'false',
        onclick: () => { sfx(ctx, 'tap'); this.filter = f.id; this.render(); } }, f.label, h('span.pg-chip-n', {}, String(n))));
    }
    wrap.append(chips);

    const shown = filterEntries(all, this.filter);
    if (!shown.length) wrap.append(h('div.empty-state.pg-empty', {}, h('div.pg-empty-ic', {}, '🏅'), h('p', {}, this.filter === 'claim' ? 'No tienes premios pendientes. ¡Sigue jugando!' : 'Nada por aquí todavía.')));
    for (const t of TIERS) {
      const items = shown.filter((e) => (e.def.tier || 'bronze') === t);
      if (!items.length) continue;
      items.sort((a, b) => (Number(b.unlocked && !b.claimed) - Number(a.unlocked && !a.claimed)) || (Number(b.unlocked) - Number(a.unlocked)) || (b.progress / b.target - a.progress / a.target));
      const grid = h('div.pg-medals');
      items.forEach((e, i) => grid.append(this.medalEl(e, i)));
      wrap.append(h(`section.pg-tier.tier-${t}`, {}, h('h2.pg-tier-title', {}, h('span.pg-tier-badge'), `Medallas de ${TIER_LABEL[t].toLowerCase()}`), grid));
    }
    root.append(wrap);
    root.scrollTop = scroll;
  },

  medalEl(e, i) {
    const { ctx } = this;
    const d = e.def;
    const tier = d.tier || 'bronze';
    const state = e.claimed ? 'is-claimed' : e.unlocked ? 'is-claimable' : 'is-locked';
    const el = h(`div.pg-medal.tier-${tier}.${state}`, { style: { animationDelay: `${Math.min(i, 12) * 40}ms` }, dataset: { achId: d.id } },
      h('div.pg-medal-art', {}, h('div.pg-medal-ribbon'), h('div.pg-medal-disc', {}, h('span', {}, d.icon || '🏅')), e.unlocked ? h('div.pg-medal-shine') : null),
      h('div.pg-medal-title', {}, d.title),
      h('div.pg-medal-desc', {}, d.description || ''),
      e.unlocked ? h('div.pg-medal-date', {}, `✔ ${e.unlockedAt ? dateFmt(e.unlockedAt) : 'Conseguido'}`) : null,
      // Conseguido, pero el objetivo creció con cartas nuevas (2.0): se ve lo que falta para completarlo otra vez.
      e.unlocked && e.progress < e.target ? progressBar(e.progress, e.target, { cls: 'progress-sm', label: `${fmt(e.progress)} / ${fmt(e.target)} · ¡hay cartas nuevas!` }) : null,
      e.unlocked ? null
        : progressBar(e.progress, e.target, { cls: 'progress-sm', label: `${fmt(e.progress)} / ${fmt(e.target)}` }),
      rewardPills(ctx, d.reward || {}, { small: true, event: true }),
      e.claimed ? h('div.pg-claimed', {}, '✔ Reclamado')
        : e.unlocked ? h('button.btn.btn-green.btn-small.pg-medal-claim', { onclick: () => this.claim(e, el) }, '🎁 Reclamar') : null);
    return el;
  },

  claim(e, el) {
    const { ctx } = this;
    if (blockIfChestsFull(ctx, e.def.reward)) return;
    const sum = ctx.achievements.claim(e.def.id);
    if (!sum) { sfx(ctx, 'error'); return; }
    burst(el, { count: 24, symbols: ['★', '✦', '🏅', '✨'] });
    showRewardModal(ctx, { title: '¡Logro conseguido!', icon: e.def.icon || '🏅', text: e.def.title, summary: sum });
    setTimeout(() => this.render(), 500);
  },

  claimAll() {
    const { ctx } = this;
    const list = ctx.achievements.list().filter((x) => x.unlocked && !x.claimed);
    const total = { gold: 0, gems: 0, xp: 0, chests: [], cards: [], cosmetics: [], convertedChests: [] };
    let n = 0; let skipped = 0;
    for (const e of list) {
      if (chestCountOf(e.def.reward) > freeChestSlots(ctx)) { skipped++; continue; }
      const s = ctx.achievements.claim(e.def.id);
      if (!s) continue;
      n++;
      total.gold += s.gold || 0; total.gems += s.gems || 0; total.xp += s.xp || 0;
      total.chests.push(...(s.chests || [])); total.cards.push(...(s.cards || [])); total.cosmetics.push(...(s.cosmetics || []));
      total.convertedChests.push(...(s.convertedChests || []));
    }
    if (skipped) ctx.ui?.toast?.show?.(`¡Tu cofrera está llena! ${skipped === 1 ? 'Queda 1 logro' : `Quedan ${skipped} logros`} con cofre por reclamar: abre algún cofre primero.`, { icon: '🎁', type: 'warn', duration: 3600 });
    if (!n) { if (skipped) { sfx(ctx, 'error'); this.render(); } return; }
    showRewardModal(ctx, { title: '¡Premios reclamados!', icon: '🏅', text: `Has reclamado ${n} logro${n === 1 ? '' : 's'}.`, summary: total });
    this.render();
  },
};

export default screen;
