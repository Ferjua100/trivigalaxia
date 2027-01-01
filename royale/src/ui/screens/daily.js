// Desafíos diarios: 3 desafíos nuevos cada día, con premio propio y un gran premio por completarlos todos.
import { clear } from '../dom.js';
import { formatDuration } from '../../core/time.js';
import { h, imgWithFallback, pgHeader, rewardPills, showRewardModal, burst, sfx, liveTimer, progressBar } from './missions.js';
import { modeLevel, playerLevel } from './arenas.js';

const TYPE_LABEL = { quiz: 'Reto de mates', challenge: 'Contrarreloj', training: 'Entrenamiento', battle: 'Batalla', survival: 'Supervivencia', boss: 'Jefe' };
const TYPE_COLOR = { quiz: 'purple', challenge: 'purple', training: 'green', battle: 'red', survival: 'blue', boss: 'red' };

/** Opciones para mathPrompt.ask de un desafío de tipo quiz (lógica pura). */
// weakKeys: operaciones falladas del niño (math.getWeakFacts), las mismas que «Para practicar» y «Repasar mis fallos».
export function quizOptions(def, weakTables = [], weakKeys = []) {
  const p = def.params || {};
  const questions = p.questions || 10;
  const opts = { context: 'daily', questions, minCorrect: Math.min(questions, p.minCorrect ?? questions), title: def.title, subtitle: def.description, icon: def.icon, allowCancel: true };
  if (p.table) opts.table = p.table;
  if (p.totalTime) opts.timeLimit = Math.max(4, Math.round((p.totalTime / questions) * 10) / 10);
  if (p.weakOnly && weakKeys.length) {
    // Repaso inteligente: las preguntas salen de las operaciones que más le cuestan (repitiéndolas si hay pocas).
    const keys = [...weakKeys];
    opts.factKeys = Array.from({ length: questions }, (_, i) => keys[i % keys.length]);
  } else if (p.weakOnly && weakTables.length) opts.focus = { tables: weakTables };
  return opts;
}

/** ¿Se ha superado el quiz? (aciertos + tiempo total si lo hay) */
export function quizPassed(def, res) {
  if (!res || res.cancelled) return false;
  const p = def.params || {};
  if (!res.passed) return false;
  if (p.totalTime) { const ms = (res.results || []).reduce((s, r) => s + (r.ms || 0), 0); if (ms > p.totalTime * 1000) return false; }
  return true;
}

const screen = {
  id: 'daily', title: 'Desafíos diarios', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.timers = []; this.busy = false;
    root.classList.add('pg-screen');
    this.render();
  },
  unmount() { this.timers.forEach((t) => t()); this.timers = []; },

  render() {
    const { ctx, root } = this;
    this.timers.forEach((t) => t()); this.timers = [];
    clear(root);
    const list = ctx.daily.getChallenges();
    const doneCount = list.filter((c) => c.done).length;
    const streak = ctx.daily.streak();
    const wrap = h('div.pg-wrap.pg-daily');
    const timer = h('b');
    wrap.append(pgHeader(ctx, { title: 'Desafíos diarios', icon: '🌟', subtitle: '¡Tres retos nuevos cada día!',
      right: h('div.pg-daily-meta', {},
        h(`div.pg-streak${streak ? '.is-hot' : ''}`, { title: 'Días seguidos completando los 3 desafíos' }, h('span.pg-streak-ic', {}, '🔥'), h('b', {}, String(streak)), h('small', {}, streak === 1 ? 'día' : 'días')),
        h('div.pg-reset', {}, h('small', {}, 'Nuevos en'), timer)) }));
    this.timers.push(liveTimer(timer, () => {
      const ms = ctx.daily.msUntilReset();
      timer.textContent = formatDuration(ms);
      if (ms <= 1000) setTimeout(() => { if (root.isConnected) this.render(); }, 1500);
    }));

    const lvl = playerLevel(ctx); const need = modeLevel(ctx, 'daily');
    if (lvl < need) {
      wrap.append(h('div.panel.pg-locked-panel', {}, h('div.pg-locked-ic', {}, '🔒'),
        h('h2', {}, `Los desafíos diarios se desbloquean en el nivel ${need}`),
        h('p', {}, '¡Juega una batalla o entrena para conseguir experiencia!'),
        progressBar(ctx.player?.xp?.() || 0, ctx.player?.xpToNext?.() || 1, { cls: 'progress-gold', label: `Nivel ${lvl} · ${ctx.player?.xp?.() || 0} / ${ctx.player?.xpToNext?.() || 0} XP` }),
        h('div.pg-locked-actions', {},
          h('button.btn.btn-primary.btn-big', { onclick: () => { sfx(ctx, 'click'); if (ctx.tutorial?.guardRanked?.()) return; ctx.router.go('battle', { modeId: 'ladder', arenaId: ctx.arenas.current()?.id }); } }, '🏆 Subida de trofeos'),
          h('button.btn.btn-green.btn-big', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('training'); } }, '🎯 Entrenar'))));
    }

    const grid = h(`div.pg-daily-grid${lvl < need ? '.is-preview' : ''}`);
    list.forEach((c, i) => grid.append(this.cardEl(c, i, lvl >= need, list.length)));
    wrap.append(grid);

    // Gran premio
    const bonus = ctx.daily.bonus();
    if (bonus) {
      const claimed = ctx.daily.bonusClaimed();
      const dots = h('div.pg-bonus-dots', {}, list.map((c) => h(`span.pg-bonus-dot${c.done ? '.on' : ''}`, {}, c.done ? '✔' : '')));
      wrap.append(h(`div.panel.pg-bonus${claimed ? '.is-claimed' : ''}`, {},
        h('div.pg-bonus-ic', {}, claimed ? '🏆' : '🎁'),
        h('div.pg-bonus-main', {},
          h('div.pg-bonus-title', {}, claimed ? '¡Gran premio conseguido!' : 'Completa los 3 y gana el gran premio'),
          rewardPills(ctx, bonus, { small: true, event: true })),
        dots));
    }
    wrap.append(h('p.pg-daily-hint', {}, `Has completado ${ctx.daily.totalCompleted()} ${ctx.daily.totalCompleted() === 1 ? 'desafío' : 'desafíos'} en total. ¡Vuelve mañana para mantener tu racha! 🔥`));
    root.append(wrap);
    if (doneCount === list.length && list.length) root.querySelector('.pg-bonus')?.classList.add('is-celebrate');
  },

  cardEl(c, i, enabled, total = 3) {
    const { ctx } = this;
    const d = c.def;
    const color = TYPE_COLOR[c.type] || 'blue';
    const el = h(`div.pg-dcard.t-${color}${c.done ? '.is-done' : ''}`, { style: { animationDelay: `${i * 90}ms` }, dataset: { challengeId: c.id } },
      h('div.pg-dcard-top', {}, h('span.pg-dcard-type', {}, TYPE_LABEL[c.type] || 'Desafío'), h('span.pg-dcard-num', {}, `${i + 1}/${total}`)),
      h('div.pg-dcard-icon', {}, d.icon || '⭐'),
      h('div.pg-dcard-title', {}, d.title),
      h('div.pg-dcard-desc', {}, d.description || ''),
      c.target > 1 ? progressBar(c.progress, c.target, { cls: c.done ? 'progress-green' : 'progress-gold' }) : null,
      h('div.pg-dcard-reward', {}, h('span.pg-label', {}, 'Premio'), rewardPills(ctx, ctx.daily.rewardPreview?.(c.id) || d.reward || {}, { small: true, event: true })),
      c.done ? h('div.pg-dcard-done', {}, h('span.pg-check', {}, '✔'), '¡Completado!')
        : h('button.btn.btn-primary.btn-big.pg-dcard-play', { disabled: !enabled, onclick: () => this.play(c, el) }, c.type === 'training' && c.progress > 0 ? '▶ Seguir' : '▶ ¡Jugar!'));
    return el;
  },

  async play(c, el) {
    const { ctx } = this;
    if (this.busy) return;
    sfx(ctx, 'click');
    const l = ctx.daily.launch(c.id);
    if (!l) return;
    if (!l.quiz) { ctx.router.go(l.screen, l.params); return; }
    this.busy = true;
    try {
      let weak = [];
      try { weak = Object.entries(ctx.math.getStats()?.tables || {}).filter(([, t]) => t.status === 'needs_practice' || t.status === 'learning').map(([n]) => Number(n)); } catch { /* nada */ }
      let weakKeys = [];
      try { weakKeys = (ctx.math.getWeakFacts?.(10) || []).map((w) => w.key).filter(Boolean).sort(() => Math.random() - 0.5); } catch { /* nada */ }
      const res = await ctx.ui.mathPrompt.ask(quizOptions(c.def, weak, weakKeys));
      if (!this.root.isConnected) return;
      if (quizPassed(c.def, res)) {
        const sum = ctx.daily.complete(c.id, res.correctCount);
        if (sum) {
          burst(el, { count: 26 });
          showRewardModal(ctx, { title: sum.dailyAll ? '¡Los 3 desafíos!' : '¡Desafío superado!', icon: sum.dailyAll ? '🏆' : (c.def.icon || '⭐'),
            text: sum.dailyAll ? '¡Has completado todos los desafíos de hoy! Aquí tienes el gran premio.' : c.def.title, summary: sum });
        }
      } else if (!res?.cancelled) {
        sfx(ctx, 'wrong');
        const p = c.def.params || {};
        const slow = res?.passed && p.totalTime;
        ctx.ui.toast.show(slow ? `¡Casi! Tienes que hacerlo en menos de ${p.totalTime} segundos.` : '¡Casi! Inténtalo otra vez, tú puedes 💪', { icon: '💪', type: 'warn', duration: 3200 });
      }
    } catch (e) { console.error('[daily]', e); }
    finally { this.busy = false; if (this.root.isConnected) this.render(); }
  },
};

export default screen;
