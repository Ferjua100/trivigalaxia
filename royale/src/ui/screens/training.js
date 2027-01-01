// Pantalla de entrenamiento: práctica sin presión de tablas concretas o mezcla.
import { h, clear } from '../dom.js';
import { mathHeader, starsEl, toggleEl, segEl, rewardChips, grantSafe } from '../components/mathPrompt.js';
import { trainingRewardDecision, trainingCap, starsFor } from '../../math/challenges.js';
import { TABLE_STATUS_LABEL } from '../../math/mathStats.js';
import { dayKey } from '../../core/time.js';

const TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MASCOTS = ['🦉', '🐲', '🧙', '🦊'];
let memory = { tables: null, mix: true, timed: false, answerMode: 'keypad', count: 10 };

export function sessionStars(correct, total) {
  if (!total) return 0;
  const acc = correct / total;
  return starsFor(acc, [0.6, 0.8, 1]);
}

export default {
  id: 'training', title: 'Entrenamiento', showTopBar: true, showNav: false,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.alive = true; this.controller = {}; this.params = params || {};
    const rules = ctx.content?.modesById?.training?.rules || {};
    if (!memory.touched) memory = { ...memory, count: [10, 20, 0].includes(rules.questionsPerSession) ? rules.questionsPerSession : memory.count, answerMode: rules.answerMode === 'choices' ? 'choices' : memory.answerMode, touched: true };
    if (params.table != null) memory = { ...memory, tables: [Number(params.table)], mix: false };
    if (params.tables?.length) memory = { ...memory, tables: params.tables.map(Number), mix: false };
    // Desafío diario: preelige una sesión con preguntas suficientes para completarlo de una vez.
    const dc = this.dailyChallenge();
    if (dc && !dc.done) {
      const remaining = Math.max(1, (dc.target || 0) - (dc.progress || 0));
      memory = { ...memory, weak: false, count: [10, 20].find((n) => n >= remaining) ?? 0 };
    }
    this.renderSetup();
  },
  unmount() { this.alive = false; this.controller?.cancel?.(); this.offDaily?.(); this.offDaily = null; },

  renderSetup() {
    const { ctx, root } = this;
    clear(root);
    const stats = ctx.math.getStats();
    const sel = new Set(memory.mix ? [] : (memory.tables || []));
    let mix = memory.mix || !sel.size;
    const screen = h('div.mx-screen');
    screen.appendChild(mathHeader(ctx, 'Entrenamiento', 'Practica a tu ritmo, sin prisas', {
      right: h('button.btn.btn-blue.btn-small', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('mathStats'); } }, '📊 Mis progresos'),
    }));
    screen.appendChild(h('div.mx-panel.tr-hero', {},
      h('div.tr-mascot', {}, MASCOTS[new Date().getDate() % MASCOTS.length]),
      h('div', {}, h('h2', {}, '¡Hora de entrenar!'),
        h('p', {}, 'Elige una o varias tablas. Aquí no hay prisa: si fallas, te enseño el truco.'),
        h('p.mx-dim', {}, `Nivel de mates: ${stats.level} · Racha: ${stats.streak} 🔥`))));
    const dc = this.dailyChallenge();
    if (dc) {
      const t = dc.def?.params?.table;
      screen.appendChild(h(`div.ch-daily${dc.done ? '.ok' : ''}`, {},
        h('p', {}, dc.done ? `🌟 ¡Desafío del día completado: ${dc.def.title}!` : `🎯 Desafío del día: acierta ${dc.target}${t != null ? ` de la tabla del ${t}` : ''}`),
        dc.done ? null : h('p.mx-dim', {}, `Llevas ${dc.progress} de ${dc.target}. ¡Vamos a por ello!`)));
    }

    const grid = h('div.mx-tables');
    const startBtn = h('button.btn.btn-primary.btn-big.tr-start', { onclick: () => {
      ctx.audio?.play?.('click');
      memory = { ...memory, tables: [...sel].sort((a, b) => a - b), mix, weak: weakMode, weakKeys: weakMode ? weak.map((w) => w.key) : null };
      this.startSession();
    } }, '¡A entrenar! ▶');
    const refresh = () => {
      grid.querySelectorAll('.mx-table-card').forEach((c) => {
        const t = c.dataset.table;
        c.classList.toggle('sel', t === 'weak' ? weakMode : t === 'mix' ? mix && !weakMode : sel.has(Number(t)));
      });
      startBtn.disabled = !mix && !sel.size && !weakMode;
    };
    const mixCard = h('button.mx-table-card.mix', { dataset: { table: 'mix' }, onclick: () => { ctx.audio?.play?.('tap'); mix = true; weakMode = false; sel.clear(); refresh(); } },
      h('span.n', {}, '🎲'), h('span.lbl', {}, 'Mezcla: de todo un poco'));
    grid.appendChild(mixCard);
    const weak = ctx.math.getWeakFacts ? ctx.math.getWeakFacts(10) : [];
    let weakMode = !!memory.weak && weak.length > 0;
    const weakCard = weak.length ? h('button.mx-table-card.mix.weak', { dataset: { table: 'weak' }, onclick: () => { ctx.audio?.play?.('tap'); weakMode = true; mix = false; sel.clear(); refresh(); } },
      h('span.n', {}, '🧠'), h('span.lbl', {}, `Repasar mis fallos (${weak.length})`)) : null;
    if (weakCard) grid.appendChild(weakCard);
    // Tablas del 11 y del 12 solo si la clase (o este ordenador) las ha elegido en 🧮 Operaciones (SPEC math_class §8).
    let extra = [];
    try { extra = ((ctx.math.getOperations?.() || []).find((o) => o.type === 'multiplication')?.custom?.tables || []).filter((t) => t > 10 && t <= 12); } catch { extra = []; }
    for (const t of [...TABLES, ...extra]) {
      const ts = stats.tables[t] || ctx.math.getTableStats(t);
      const card = h(`button.mx-table-card.mx-status-${ts.status}`, { dataset: { table: String(t) }, 'aria-label': `Tabla del ${t}: ${TABLE_STATUS_LABEL[ts.status]}`, onclick: () => {
        ctx.audio?.play?.('tap'); mix = false; weakMode = false;
        if (sel.has(t)) sel.delete(t); else sel.add(t);
        refresh();
      } },
      ts.status === 'mastered' ? h('span.crown', {}, '👑') : null,
      h('span.lbl', {}, 'Tabla del'), h('span.n', {}, String(t)), starsEl(ts.stars), h('span.lbl', {}, TABLE_STATUS_LABEL[ts.status]));
      grid.appendChild(card);
    }
    screen.appendChild(h('div.mx-panel', {}, h('h2', {}, '1. Elige tablas'), grid,
      h('div.mx-legend', { style: { marginTop: '12px' } },
        ...['mastered', 'learning', 'needs_practice', 'new'].map((s) => h(`span.mx-status-${s}`, {}, TABLE_STATUS_LABEL[s])))));

    screen.appendChild(h('div.mx-panel', {}, h('h2', {}, '2. ¿Cómo quieres jugar?'),
      h('div.tr-options', {},
        h('div.mx-row', {}, h('span.mx-dim', {}, 'Responder con:'), segEl([{ value: 'keypad', label: '🔢 Teclado' }, { value: 'choices', label: '🅰️ Opciones' }], memory.answerMode, (v) => { ctx.audio?.play?.('click'); memory.answerMode = v; })),
        h('div.mx-row', {}, h('span.mx-dim', {}, 'Preguntas:'), segEl([{ value: 10, label: '10' }, { value: 20, label: '20' }, { value: 0, label: '∞' }], memory.count, (v) => { ctx.audio?.play?.('click'); memory.count = v; })),
        toggleEl('⏱️ Con tiempo', memory.timed, (v) => { ctx.audio?.play?.('click'); memory.timed = v; }))));
    screen.appendChild(startBtn);
    root.appendChild(screen);
    refresh();
  },

  async startSession() {
    const { ctx, root } = this;
    const cfg = { ...memory };
    const total = cfg.count || 0; // 0 = sin límite
    const results = [];
    ctx.math.newSession?.();
    // Premios de desafíos diarios que se completan durante la sesión (p. ej. «Entrena la tabla del 7»):
    // se recogen para enseñarlos en el resumen.
    this.offDaily?.();
    this.dailyGranted = null;
    this.offDaily = ctx.bus?.on?.('rewards:granted', ({ source, summary } = {}) => {
      if (!String(source || '').startsWith('daily:') || !summary) return;
      const g = this.dailyGranted ||= { gold: 0, gems: 0, xp: 0, cards: [], chests: [], cosmetics: [], convertedChests: [], all: false };
      for (const k of ['gold', 'gems', 'xp']) g[k] += summary[k] || 0;
      for (const k of ['cards', 'chests', 'cosmetics', 'convertedChests']) g[k].push(...(summary[k] || []));
      if (source === 'daily:allComplete') g.all = true;
    }) || null;
    clear(root);
    const screen = h('div.mx-screen.tr-session');
    const weakKeys = cfg.weak && cfg.weakKeys?.length ? [...cfg.weakKeys].sort(() => Math.random() - 0.5) : null;
    const label = weakKeys ? 'Repaso de fallos' : cfg.mix ? 'Mezcla' : cfg.tables.length === 1 ? `Tabla del ${cfg.tables[0]}` : `Tablas ${cfg.tables.join(', ')}`;
    let stopped = false;
    const finishBtn = h('button.btn.btn-red.btn-small', { onclick: () => { ctx.audio?.play?.('click'); stopped = true; this.controller.cancel?.(); } }, 'Terminar');
    screen.appendChild(mathHeader(ctx, label, total ? `${total} preguntas` : 'Practica libre', { onBack: () => { stopped = true; this.controller.cancel?.(); }, right: finishBtn }));
    const okEl = h('span.chipx.ok', {}, '✓ 0'); const koEl = h('span.chipx.ko', {}, '✕ 0');
    const goalFill = h('div', { style: { width: '0%' } });
    const countEl = h('span.mx-dim', {}, total ? `0 / ${total}` : '0');
    screen.appendChild(h('div.tr-topline', {}, h('div.tr-counter', {}, okEl, koEl), h('div.tr-goal', {}, goalFill), countEl));
    const stage = h('div.tr-stage');
    screen.appendChild(stage);
    root.appendChild(screen);

    while (this.alive && !stopped && (!total || results.length < total)) {
      const r = await ctx.ui.mathPrompt.ask({
        mount: stage, context: 'training', tables: cfg.mix || weakKeys ? undefined : cfg.tables,
        factKey: weakKeys ? weakKeys[results.length % weakKeys.length] : undefined, answerMode: cfg.answerMode,
        timeLimit: cfg.timed ? 'auto' : 0, title: label, icon: '🎯', controller: this.controller,
      });
      if (!this.alive) return;
      if (r.cancelled) break;
      results.push(r);
      const ok = results.filter((x) => x.correct).length;
      okEl.textContent = `✓ ${ok}`; koEl.textContent = `✕ ${results.length - ok}`;
      countEl.textContent = total ? `${results.length} / ${total}` : String(results.length);
      goalFill.style.width = `${total ? (results.length / total) * 100 : Math.min(100, results.length * 5)}%`;
    }
    this.offDaily?.(); this.offDaily = null;
    if (!this.alive) return;
    if (!results.length) { this.renderSetup(); return; }
    this.renderSummary(cfg, results);
  },

  // Estado del desafío diario de entrenamiento (si se lanzó desde «Desafíos diarios»).
  dailyChallenge() {
    const id = this.params?.dailyId;
    if (!id) return null;
    try { return (this.ctx.daily?.getChallenges?.() || []).find((x) => x.id === id) || null; } catch { return null; }
  },

  dailyNote() {
    const c = this.dailyChallenge();
    if (!c) return null;
    return h(`div.ch-daily${c.done ? '.ok' : ''}`, {},
      h('p', {}, c.done ? `🌟 ¡Desafío diario completado: ${c.def.title}!` : `🌟 ${c.def.title}: ${c.progress} de ${c.target}`),
      c.done ? null : h('p.mx-dim', {}, '¡Sigue entrenando esa tabla para completarlo!'));
  },

  summaryButtons() {
    const { ctx } = this;
    const dc = this.dailyChallenge();
    const again = (primary) => h(`button.btn${primary ? '.btn-primary.btn-big' : ''}`, { onclick: () => { ctx.audio?.play?.('click'); this.startSession(); } }, '🔁 Otra vez');
    const choose = h('button.btn.btn-blue', { onclick: () => { ctx.audio?.play?.('click'); this.renderSetup(); } }, 'Elegir tablas');
    const row = (...kids) => h('div.mx-row', { style: { justifyContent: 'center', marginTop: '8px' } }, ...kids);
    if (this.params?.dailyId) {
      const toDaily = (primary) => h(`button.btn${primary ? '.btn-primary.btn-big' : ''}`, { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('daily', {}, { replace: true }); } }, '🌟 Volver a desafíos');
      return dc?.done ? row(toDaily(true), again(false), choose) : row(again(true), choose, toDaily(false));
    }
    return row(again(true), choose, h('button.btn', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.back(); } }, 'Salir'));
  },

  renderSummary(cfg, results) {
    const { ctx, root } = this;
    const correct = results.filter((r) => r.correct).length;
    const wrong = results.length - correct;
    const avgMs = results.reduce((s, r) => s + (r.ms || 0), 0) / results.length;
    const stars = results.length >= 5 ? sessionStars(correct, results.length) : 0;
    const single = !cfg.mix && !cfg.weak && cfg.tables.length === 1;
    const tableParam = single ? cfg.tables[0] : cfg.weak ? 'weak' : 'mix';
    ctx.bus.emit('training:finished', { table: tableParam, tables: cfg.mix || cfg.weak ? null : cfg.tables, correct, wrong });

    // Recompensa con límite diario.
    const today = dayKey();
    const tr = ctx.store.get().math?.training;
    const todayCount = tr?.day === today ? tr.rewarded || 0 : 0;
    const tablesCfg = ctx.content?.rewards?.tables || {};
    const decision = trainingRewardDecision({ correct, todayCount, tables: tablesCfg, mode: ctx.content?.modesById?.training });
    let granted = null;
    if (decision.eligible) {
      granted = grantSafe(ctx, decision, 'training');
      ctx.store.update((s) => { s.math.training = { day: today, rewarded: todayCount + 1 }; });
    }

    clear(root);
    const missedMap = new Map();
    for (const r of results) if (!r.correct && r.question) missedMap.set(r.question.factKey, r.question);
    const missed = [...missedMap.values()];
    const acc = Math.round((correct / results.length) * 100);
    const statsNow = ctx.math.getStats();
    const screen = h('div.mx-screen.tr-session');
    const panel = h('div.mx-panel.tr-summary', {},
      h('div.icon', {}, acc >= 90 ? '🏆' : acc >= 60 ? '🌟' : '💪'),
      h('h2', {}, acc >= 90 ? '¡Entrenamiento brillante!' : acc >= 60 ? '¡Muy buen trabajo!' : '¡Sigue así, cada día mejor!'),
      starsEl(stars, 3, 'mx-big-stars'),
      h('div.tr-sum-grid', {},
        h('div.tr-sum-cell', {}, h('b', { style: { color: '#7dffa2' } }, String(correct)), 'Aciertos'),
        h('div.tr-sum-cell', {}, h('b', { style: { color: '#ff9aa4' } }, String(wrong)), 'Fallos'),
        h('div.tr-sum-cell', {}, h('b', {}, `${acc}%`), 'Precisión'),
        h('div.tr-sum-cell', {}, h('b', {}, `${(avgMs / 1000).toFixed(1).replace('.', ',')} s`), 'Tiempo medio')),
      missed.length ? h('div', {}, h('p.mx-dim', {}, 'Para repasar:'), h('div.tr-missed', {}, missed.slice(0, 10).map((q) => h('span', {}, `${q.text} = ${String(q.answer)}`)))) : null,
      !cfg.mix && !cfg.weak ? h('div.mx-row', { style: { justifyContent: 'center' } }, cfg.tables.map((t) => h('div.tr-sum-cell', {}, h('div.mx-dim', {}, `Tabla del ${t}`), starsEl(statsNow.tables[t]?.stars || 0)))) : null,
      granted ? h('div', {}, h('p.mx-dim', {}, '¡Recompensa de entrenamiento!'), rewardChips(ctx, granted)) : null,
      this.dailyNote(),
      this.dailyGranted ? h('div.ch-daily.ok', {},
        h('p', {}, this.dailyGranted.all ? '🏆 ¡Has completado los 3 desafíos de hoy! Premio del desafío + gran premio:' : '🌟 Premio del desafío diario:'),
        rewardChips(ctx, this.dailyGranted),
        this.dailyGranted.chests.length ? h('p.mx-dim', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null) : null,
      !decision.eligible ? h('p.mx-dim', {}, decision.reason === 'cap'
        ? `Hoy ya has ganado las ${trainingCap(tablesCfg)} recompensas de entrenamiento. ¡Pero lo que aprendes vale más que el oro!`
        : 'Acierta al menos 5 para ganar una recompensa.') : null,
      this.summaryButtons());
    screen.appendChild(panel);
    root.appendChild(screen);
    ctx.audio?.play?.(acc >= 60 ? 'victory' : 'reveal');
  },
};
