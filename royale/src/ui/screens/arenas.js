// Pantalla Arenas: camino de trofeos vertical con las 8 arenas, sus jefes, cartas, enemigos, tablas e hitos.
import { clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { getBattleDifficulty } from './play.js';
import { h, imgWithFallback, pgHeader, progressBar, rewardPills, burst, sfx } from './missions.js';
import { claimRoadMilestone } from './trophyRoad.js';

export const DIFF_LABEL = { easy: 'Fácil', normal: 'Normal', hard: 'Difícil' };

/** Nivel de jugador que pide un modo (game_modes.json → unlock.playerLevel). */
export function modeLevel(ctx, modeId) { return ctx.content.modesById?.[modeId]?.unlock?.playerLevel || 1; }
export function playerLevel(ctx) { try { return ctx.player?.level?.() || ctx.store.get().profile?.level || 1; } catch { return 1; } }

/** Agrupa los hitos del camino de trofeos entre arenas: { arenaId: [hitos posteriores a esa arena] }. */
export function groupRoad(arenas, road) {
  const groups = Object.fromEntries(arenas.map((a) => [a.id, { arrival: null, after: [] }]));
  for (const m of road) {
    if (m.arena && groups[m.arena]) { groups[m.arena].arrival = m; continue; }
    let owner = arenas[0];
    for (const a of arenas) if ((a.trophiesRequired || 0) <= m.trophies) owner = a;
    if (owner) groups[owner.id].after.push(m);
  }
  return groups;
}

export function arenaBanner(arena, className = '') {
  return imgWithFallback(arena.banner, { emoji: arena.theme?.emoji || '🏰', color: arena.theme?.primary || '#4caf50', className: `pg-banner ${className}`, alt: arena.name });
}

const screen = {
  id: 'arenas', title: 'Arenas', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root;
    root.classList.add('pg-screen');
    this.fresh = new Set(ctx.arenas.consumeJustUnlocked?.() || []);
    this.didMountScroll = false;
    this.render(params.arenaId);
    // Si los trofeos cambian con la pantalla abierta (p. ej. un premio), se redibuja y se anima la arena nueva.
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => {
      if (!root.isConnected) return;
      for (const id of ctx.arenas.consumeJustUnlocked?.() || []) this.fresh.add(id);
      const focus = [...this.fresh].pop();
      this.render(focus, { keepScroll: !focus });
    }, 250); };
    this.offs = ['trophies:changed', 'arena:unlocked'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { (this.offs || []).forEach((f) => f?.()); this.offs = []; },

  render(focusId, { keepScroll = false } = {}) {
    const prevScroll = this.root.scrollTop;
    const { ctx, root } = this;
    clear(root);
    const arenas = ctx.arenas.list();
    const trophies = ctx.arenas.trophies();
    const best = ctx.arenas.bestTrophies?.() ?? trophies;
    const current = ctx.arenas.current();
    const next = ctx.arenas.nextArena();
    const groups = groupRoad(arenas, ctx.arenas.road());
    const roadClaim = ctx.arenas.roadClaimableCount?.() || 0;

    const wrap = h('div.pg-wrap.pg-arenas');
    wrap.append(pgHeader(ctx, { title: 'Camino de arenas', icon: '🗺️', subtitle: 'Gana trofeos en la Subida de trofeos para viajar a nuevos reinos', back: false }));

    // Resumen de trofeos
    const prevReq = current?.trophiesRequired || 0;
    const nextReq = next?.trophiesRequired;
    wrap.append(h('div.panel.pg-trophy-panel', {},
      h('div.pg-trophy-big', {}, h('span.pg-trophy-ic', {}, '🏆'), h('b', {}, fmt(trophies)), h('small', {}, 'trofeos'),
        best > trophies ? h('small.pg-trophy-best', {}, `Récord: ${fmt(best)}`) : null),
      h('div.pg-trophy-next', {},
        next ? h('div.pg-trophy-next-label', {}, 'Siguiente: ', h('b', {}, next.name), ` (🏆 ${fmt(nextReq)})`) : h('div.pg-trophy-next-label', {}, '¡Has llegado a la última arena! 🌟'),
        next ? progressBar(Math.max(0, trophies - prevReq), Math.max(1, nextReq - prevReq), { cls: 'progress-trophy', label: `${fmt(trophies)} / ${fmt(nextReq)}` }) : null,
        h('div.pg-road-btns', {},
          h('button.btn.btn-blue.btn-small.pg-road-open', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('trophyRoad'); } }, '🛤️ Camino de trofeos (hasta 10.000)'),
          roadClaim ? h('button.btn.btn-primary.btn-small.pg-road-jump', { onclick: () => { sfx(ctx, 'click'); root.querySelector('.pg-node.is-claimable')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, `🎁 ${roadClaim} premio${roadClaim === 1 ? '' : 's'} por reclamar`) : null))));

    const road = h('div.pg-road');
    road.append(h('div.pg-road-line'));
    arenas.forEach((a, i) => {
      road.append(this.arenaEl(a, i, groups[a.id], a.id === current?.id));
      for (const m of groups[a.id].after) road.append(this.nodeEl(m, trophies));
    });
    wrap.append(road);
    root.append(wrap);

    // Desplazamiento a la arena actual / nueva
    // Con premios por reclamar se queda arriba (se ve el botón «🎁 N premios por reclamar»); si no, va a la arena
    // pedida, a la más nueva recién desbloqueada o a la actual.
    const focusEl = focusId ? root.querySelector(`[data-arena-id="${focusId}"]`) : null;
    const newest = [...root.querySelectorAll('.pg-arena.is-new')].pop();
    const target = focusEl || (roadClaim && !this.didMountScroll ? null : (newest || root.querySelector('.pg-arena.is-current')));
    if (keepScroll) root.scrollTop = prevScroll;
    else if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'center' }));
    else if (roadClaim && !this.didMountScroll) root.scrollTop = 0;
    this.didMountScroll = true;
    if (this.fresh.size) {
      setTimeout(() => { sfx(ctx, 'unlock'); for (const el of root.querySelectorAll('.pg-arena.is-new')) burst(el, { count: 30, symbols: ['★', '✦', '🏆', '✨'] }); }, 450);
      this.fresh.clear();
    }
  },

  nodeEl(m, trophies) {
    const { ctx } = this;
    const state = m.claimed ? 'is-claimed' : m.claimable ? 'is-claimable' : 'is-locked';
    const el = h(`div.pg-node.${state}`, {},
      h('div.pg-node-dot', {}, m.claimed ? '✔' : m.claimable ? '🎁' : '🔒'),
      h('div.pg-node-card', {},
        h('div.pg-node-trophies', {}, `🏆 ${fmt(m.trophies)}`),
        rewardPills(ctx, m.reward, { small: true, event: true }),
        m.claimable ? h('button.btn.btn-green.btn-small.pg-node-claim', { onclick: () => this.claimRoad(m, el) }, '¡Reclamar!')
          : m.claimed ? h('span.pg-node-state', {}, 'Reclamado') : h('span.pg-node-state', {}, `Faltan ${fmt(Math.max(0, m.trophies - trophies))}`)));
    return el;
  },

  claimRoad(m, el) {
    const { ctx } = this;
    // Misma reclamación que el Camino de trofeos (con revelación de los cosméticos exclusivos).
    claimRoadMilestone(ctx, m, { onDone: () => { if (this.root?.isConnected) this.render(null, { keepScroll: true }); } })
      .then((sum) => { if (sum && el?.isConnected) burst(el, { count: 24 }); });
  },

  arenaEl(a, i, group, isCurrent) {
    const { ctx } = this;
    const c = ctx.content;
    const unlocked = ctx.arenas.isUnlocked(a.id);
    const pr = ctx.arenas.progress(a.id);
    const boss = c.bossesById?.[a.boss];
    const lvl = playerLevel(ctx);
    const isNew = this.fresh.has(a.id);
    const cls = [unlocked ? 'is-unlocked' : 'is-locked', isCurrent ? 'is-current' : '', isNew ? 'is-new' : ''].filter(Boolean).join('.');
    const el = h(`div.pg-arena.${cls}`, { dataset: { arenaId: a.id }, style: { '--ac': a.theme?.primary || '#4caf50', '--ac2': a.theme?.secondary || '#8bc34a', animationDelay: `${i * 40}ms` } });

    // Banner
    const hero = h('div.pg-arena-hero', {},
      arenaBanner(a),
      h('div.pg-arena-shade'),
      h('div.pg-arena-num', {}, String(a.order ?? i + 1)),
      h('div.pg-arena-titles', {},
        h('h2.pg-arena-name', {}, a.name),
        h('div.pg-arena-req', {}, `🏆 ${fmt(a.trophiesRequired || 0)}`)),
      isCurrent ? h('div.ribbon.ribbon-gold.pg-arena-ribbon', {}, '¡Estás aquí!') : null,
      !unlocked ? h('div.pg-arena-lock', {}, h('div.pg-lock-ic', {}, '🔒'), h('div', {}, `Faltan ${fmt(Math.max(0, (a.trophiesRequired || 0) - ctx.arenas.trophies()))} trofeos`)) : null,
      isNew ? h('div.pg-arena-newtag', {}, '¡NUEVA ARENA!') : null);
    el.append(hero);

    const body = h('div.pg-arena-body');
    if (a.description) body.append(h('p.pg-arena-desc', {}, a.description));

    // Jefe
    if (boss) {
      body.append(h(`div.pg-boss${pr.bossDefeated ? '.is-defeated' : ''}`, {},
        h('div.pg-boss-portrait', {}, imgWithFallback(boss.portrait, { emoji: boss.emoji || '👑', color: boss.color || '#8e24aa', className: 'pg-boss-img', alt: boss.name }),
          pr.bossDefeated ? h('div.pg-boss-stamp', {}, 'Derrotado') : null),
        h('div.pg-boss-info', {}, h('div.pg-label', {}, 'Jefe de la arena'), h('div.pg-boss-name', {}, boss.name), boss.title ? h('div.pg-boss-title', {}, boss.title) : null)));
    }

    // Cartas que desbloquea
    const cards = (a.unlockCards || []).map((id) => c.cardsById?.[id]).filter(Boolean);
    if (cards.length) {
      const row = h('div.pg-arena-cards');
      for (const d of cards) {
        const owned = ctx.cards?.isOwned?.(d.id);
        const mini = ctx.ui.cardView?.renderCardMini
          ? ctx.ui.cardView.renderCardMini(d, { level: ctx.cards?.level?.(d.id) || 1, showLevel: false, showCost: true, className: owned ? '' : 'pg-card-unowned', onClick: () => { sfx(ctx, 'tap'); ctx.ui.cardView.openCardDetail?.(ctx, d.id); } })
          : imgWithFallback(d.art, { emoji: d.emoji, color: d.color, className: 'pg-card-fallback' });
        row.append(h('div.pg-arena-card', { title: d.name }, mini, h('span.pg-arena-card-name', {}, d.name)));
      }
      body.append(h('div.pg-section', {}, h('div.pg-label', {}, unlocked ? '🃏 Cartas de esta arena (salen en cofres)' : '🃏 Cartas que podrán salir en cofres'), row));
    }

    // Enemigos + tablas
    const enemies = (a.enemies || []).map((id) => c.enemiesById?.[id]).filter(Boolean);
    const tables = a.mathFocus?.tables || [];
    body.append(h('div.pg-arena-extra', {},
      enemies.length ? h('div.pg-section', {}, h('div.pg-label', {}, '👾 Enemigos'), h('div.pg-enemies', {},
        enemies.map((e) => h('div.pg-enemy', { title: e.name }, imgWithFallback(e.sprite, { emoji: e.emoji || '👾', color: e.color || '#666', className: 'pg-enemy-img', alt: e.name }), h('span', {}, e.name))))) : null,
      tables.length ? h('div.pg-section', {}, h('div.pg-label', {}, '✖️ Tablas'), h('div.pg-tables', {}, tables.map((t) => h('span.pg-table-chip', {}, `×${t}`)))) : null));

    if (group?.arrival) {
      const m = group.arrival;
      body.append(h(`div.pg-arrival${m.claimable ? '.is-claimable' : m.claimed ? '.is-claimed' : ''}`, {},
        h('span.pg-label', {}, '🎉 Premio de llegada'), rewardPills(ctx, m.reward, { small: true, event: true }),
        m.claimable ? h('button.btn.btn-green.btn-small', { onclick: (e) => this.claimRoad(m, e.currentTarget.parentElement) }, '¡Reclamar!') : m.claimed ? h('span.pg-node-state', {}, '✔ Reclamado') : null));
    }

    // Acciones
    if (unlocked) {
      const raceTotal = ctx.arenas.raceStages?.(a.id)?.length || a.race?.stages?.length || 0;
      const raceDone = ctx.arenas.raceStage(a.id);
      const bossLvl = modeLevel(ctx, 'boss'); const raceLvl = modeLevel(ctx, 'arenaRace');
      const actions = h('div.pg-arena-actions', {},
        h('button.btn.btn-primary.btn-big.pg-play', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('battle', { modeId: 'classic', arenaId: a.id, difficulty: getBattleDifficulty(ctx), onFinishRoute: { screen: 'arenas', params: { arenaId: a.id } } }); } }, '⚔️ Batalla libre aquí'),
        boss ? (lvl >= bossLvl
          ? h('button.btn.btn-red.pg-boss-btn', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('battle', { modeId: 'boss', arenaId: a.id, bossId: boss.id, difficulty: getBattleDifficulty(ctx), onFinishRoute: { screen: 'arenas', params: { arenaId: a.id } } }); } }, pr.bossDefeated ? '👑 Revancha con el jefe' : '👑 Desafiar al jefe')
          : h('button.btn.btn-red.is-disabled.pg-boss-btn', { onclick: () => { sfx(ctx, 'error'); ctx.ui.toast.show(`Los jefes se desbloquean en el nivel ${bossLvl}`, { icon: '🔒', type: 'warn' }); } }, `🔒 Jefe (nivel ${bossLvl})`)) : null,
        raceTotal ? (lvl >= raceLvl
          ? h('button.btn.btn-blue.pg-race-btn', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('arenaRace', { arenaId: a.id }); } }, `🏁 Carrera ${raceDone}/${raceTotal}`)
          : h('button.btn.btn-blue.is-disabled.pg-race-btn', { onclick: () => { sfx(ctx, 'error'); ctx.ui.toast.show(`La Carrera de arenas se desbloquea en el nivel ${raceLvl}`, { icon: '🔒', type: 'warn' }); } }, `🔒 Carrera (nivel ${raceLvl})`)) : null);
      body.append(actions);
      if (pr.wins) body.append(h('div.pg-arena-wins', {}, `🏅 ${pr.wins} victoria${pr.wins === 1 ? '' : 's'} aquí`));
    }
    el.append(body);
    return el;
  },
};

export default screen;
