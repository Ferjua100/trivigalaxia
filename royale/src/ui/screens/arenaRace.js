// Carrera de arenas: elige una arena desbloqueada y supera sus etapas una tras otra hasta el gran premio.
// Las recompensas de etapa/carrera y el avance (ctx.arenas.advanceRace) los aplica battle/battleResults.js al ganar.
import { clear } from '../dom.js';
import { fmt } from '../../core/util.js';
import { h, imgWithFallback, pgHeader, rewardPills, burst, sfx, progressBar } from './missions.js';
import { DIFF_LABEL, modeLevel, playerLevel, arenaBanner } from './arenas.js';
import { puente } from '../../../casa/puente.js';

/** Texto amable de los modificadores de una etapa. */
export function modifierTexts(mods = {}) {
  const pct = (m) => `${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)} %`;
  const out = [];
  if (mods.aiElixirMult && mods.aiElixirMult !== 1) out.push(`⚡ Energía rival ${pct(mods.aiElixirMult)}`);
  if (mods.playerElixirMult && mods.playerElixirMult !== 1) out.push(`🔋 Tu energía ${pct(mods.playerElixirMult)}`);
  if (mods.aiLevelBonus) out.push(`💪 Rival +${mods.aiLevelBonus} nivel`);
  if (mods.durationMult && mods.durationMult !== 1) out.push(`⏱️ Tiempo ${pct(mods.durationMult)}`);
  if (mods.towerHpMult && mods.towerHpMult !== 1) out.push(`🏰 Tus torres ${pct(mods.towerHpMult)}`);
  if (mods.enemyTowerHpMult && mods.enemyTowerHpMult !== 1) out.push(`🏯 Torres rivales ${pct(mods.enemyTowerHpMult)}`);
  if (mods.doubleElixir) out.push('⚡ ¡Energía doble!');
  if (mods.mathGateCooldownMult && mods.mathGateCooldownMult !== 1) out.push(`🧮 Preguntas ${mods.mathGateCooldownMult < 1 ? 'más' : 'menos'} frecuentes`);
  return out;
}

/** Parámetros de combate para una etapa (lógica pura). */
export function stageBattleParams(arena, index) {
  const stage = arena?.race?.stages?.[index];
  if (!stage) return null;
  return {
    modeId: stage.boss ? 'boss' : 'arenaRace', arenaId: arena.id, difficulty: stage.aiDifficulty || 'normal', raceStage: index,
    modifiers: stage.modifiers || {}, ...(stage.boss ? { bossId: arena.boss } : {}),
    onFinishRoute: { screen: 'arenaRace', params: { arenaId: arena.id } },
  };
}

let lastArena = null;
const seenStage = {};

const screen = {
  id: 'arenaRace', title: 'Carrera de arenas', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root;
    root.classList.add('pg-screen');
    const unlocked = ctx.arenas.list().filter((a) => ctx.arenas.isUnlocked(a.id) && a.race?.stages?.length);
    this.arenaId = [params.arenaId, lastArena, ctx.arenas.current()?.id].find((id) => unlocked.some((a) => a.id === id)) || unlocked[0]?.id;
    this.render();
  },
  unmount() {},

  render() {
    const { ctx, root } = this;
    clear(root);
    const wrap = h('div.pg-wrap.pg-race');
    wrap.append(pgHeader(ctx, { title: 'Carrera de arenas', icon: '🏁', subtitle: 'Supera todas las etapas y gana el gran cofre' }));
    const lvl = playerLevel(ctx); const need = modeLevel(ctx, 'arenaRace');
    if (lvl < need) {
      wrap.append(h('div.panel.pg-locked-panel', {}, h('div.pg-locked-ic', {}, '🔒'),
        h('h2', {}, `Se desbloquea en el nivel ${need}`),
        h('p', {}, 'Gana batallas y completa misiones para subir de nivel.'),
        progressBar(ctx.player?.xp?.() || 0, ctx.player?.xpToNext?.() || 1, { cls: 'progress-gold', label: `Nivel ${lvl}` }),
        h('button.btn.btn-primary.btn-big', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('battle', { modeId: 'ladder', arenaId: ctx.arenas.current()?.id }); } }, '⚔️ ¡A jugar!')));
      root.append(wrap); return;
    }
    const arenas = ctx.arenas.list().filter((a) => a.race?.stages?.length);
    const picker = h('div.pg-race-picker');
    for (const a of arenas) {
      const un = ctx.arenas.isUnlocked(a.id);
      const total = a.race.stages.length; const done = ctx.arenas.raceStage(a.id);
      picker.append(h(`button.pg-race-pick${a.id === this.arenaId ? '.active' : ''}${un ? '' : '.is-locked'}`, {
        style: { '--ac': a.theme?.primary || '#4caf50' }, 'aria-pressed': a.id === this.arenaId ? 'true' : 'false',
        onclick: () => {
          if (!un) { sfx(ctx, 'error'); ctx.ui.toast.show(`Necesitas ${fmt(a.trophiesRequired)} trofeos para ${a.name}`, { icon: '🔒', type: 'warn' }); return; }
          sfx(ctx, 'tap'); this.arenaId = a.id; this.render();
        } },
      arenaBanner(a, 'pg-race-pick-img'), h('span.pg-race-pick-name', {}, a.name),
      h('span.pg-race-pick-state', {}, un ? (done >= total ? '🏆 ¡Completa!' : `${done}/${total}`) : '🔒')));
    }
    wrap.append(picker);
    const arena = ctx.arenas.def(this.arenaId);
    if (arena) { lastArena = arena.id; wrap.append(this.mapEl(arena)); }
    root.append(wrap);
    requestAnimationFrame(() => {
      picker.querySelector('.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
      const cur = root.querySelector('.pg-stage.is-current, .pg-stage.just-done');
      if (cur && cur.getBoundingClientRect().bottom > root.getBoundingClientRect().bottom) cur.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  },

  mapEl(arena) {
    const { ctx } = this;
    const stages = arena.race.stages;
    const done = ctx.arenas.raceStage(arena.id);
    const complete = done >= stages.length;
    const prev = seenStage[arena.id];
    seenStage[arena.id] = done;
    const justAdvanced = prev != null && done > prev ? prev : -1;
    const chest = ctx.content.rewards?.chestsById?.[arena.race.reward];
    const tables = ctx.content.rewards?.tables || {};
    const stageTable = tables[ctx.content.modesById?.arenaRace?.rewards?.stage?.table || 'race_stage'] || {};
    const completeTable = tables[ctx.content.modesById?.arenaRace?.rewards?.complete?.table || 'race_complete'] || {};
    const prog = ctx.arenas.progress(arena.id);

    const box = h('div.pg-race-board', { style: { '--ac': arena.theme?.primary || '#4caf50', '--ac2': arena.theme?.secondary || '#8bc34a' } });
    box.append(h('div.pg-race-hero', {}, arenaBanner(arena), h('div.pg-arena-shade'),
      h('div.pg-race-hero-text', {}, h('h2', {}, arena.name), h('div', {}, `${done} de ${stages.length} etapas`, prog.raceCompletions ? ` · completada ${prog.raceCompletions} ${prog.raceCompletions === 1 ? 'vez' : 'veces'}` : ''))));

    const path = h('div.pg-race-path');
    const stagesBox = h('div.pg-race-stages'); // la línea discontinua solo une las etapas (no cruza el premio final)
    path.append(stagesBox);
    stages.forEach((st, i) => {
      const abierta = i === done || (puente.profe && i > done);   // [web] un profe puede enseñar cualquier etapa
      const state = i < done ? 'is-done' : abierta ? 'is-current' : 'is-locked';
      const side = i % 2 === 0 ? 'left' : 'right';
      const mods = modifierTexts(st.modifiers);
      const node = h(`div.pg-stage.${state}.side-${side}${i === justAdvanced ? '.just-done' : ''}${st.boss ? '.is-boss' : ''}`, { style: { animationDelay: `${i * 70}ms` } },
        h('div.pg-stage-dot', {}, i < done ? '✔' : st.boss ? '👑' : String(i + 1)),
        h('div.pg-stage-card', {},
          h('div.pg-stage-title', {}, st.boss ? `Etapa ${i + 1}: ¡El jefe!` : `Etapa ${i + 1}`),
          h('div.pg-stage-tags', {},
            h(`span.pg-diff.d-${st.aiDifficulty || 'normal'}`, {}, DIFF_LABEL[st.aiDifficulty] || 'Normal'),
            h('span.pg-stage-lvl', {}, `Rival nivel ${st.aiLevel || arena.aiLevel || 1}`),
            mods.map((m) => h('span.pg-mod', {}, m))),
          abierta && !complete ? h('div.pg-stage-play', {},
            rewardPills(ctx, { gold: stageTable.gold, xp: stageTable.xp }, { small: true, event: true }),
            h('button.btn.btn-primary.pg-stage-btn', { onclick: () => this.play(arena, i) }, '⚔️ ¡Jugar etapa!')) : null,
          i < done ? h('div.pg-stage-state', {}, '¡Superada!') : null,
          i > done && !abierta ? h('div.pg-stage-state', {}, '🔒 Supera la anterior') : null));
      stagesBox.append(node);
    });
    // Premio final
    const final = h(`div.pg-stage.pg-stage-final${complete ? '.is-done' : ''}`, {},
      h('div.pg-final-chest', {}, imgWithFallback(chest?.image, { emoji: '🎁', color: chest?.color || '#ffcc33', className: 'pg-final-img', alt: chest?.name || 'Cofre' })),
      h('div.pg-stage-card', {},
        h('div.pg-stage-title', {}, complete ? '¡Carrera completada!' : 'Gran premio'),
        rewardPills(ctx, { chest: arena.race.reward, gold: completeTable.gold, xp: completeTable.xp }, { small: true, event: true }),
        complete ? h('button.btn.btn-blue.pg-restart', { onclick: () => {
          sfx(ctx, 'click');
          ctx.ui.modal.confirm('¿Repetir la carrera?', 'Empezarás de nuevo desde la etapa 1 y podrás volver a ganar todos los premios.', { okLabel: '¡Sí, otra vez!', cancelLabel: 'Ahora no' })
            .then((ok) => { if (ok && ctx.arenas.resetRace(arena.id)) { seenStage[arena.id] = 0; this.render(); } });
        } }, '🔁 Repetir carrera') : null));
    path.append(final);
    box.append(path);
    if (justAdvanced >= 0) setTimeout(() => {
      const el = path.querySelector('.just-done'); if (el) { sfx(ctx, complete ? 'victory' : 'unlock'); burst(el, { count: 26, symbols: ['★', '✦', '🏁', '✨'] }); }
      if (complete) burst(final, { count: 34, symbols: ['🎁', '★', '🏆', '✨'] });
    }, 500);
    return box;
  },

  play(arena, i) {
    const { ctx } = this;
    const p = stageBattleParams(arena, i);
    if (!p) return;
    sfx(ctx, 'click');
    if (ctx.tutorial?.guardRanked?.()) return;
    ctx.router.go('battle', p);
  },
};

export default screen;
