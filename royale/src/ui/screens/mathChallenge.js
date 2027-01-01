// Retos matemáticos cronometrados: Contrarreloj 60 s, Racha perfecta y Tabla maestra.
// params: { modeId?, variant?, table?, onFinish?(result), dailyId? }
import { h, clear } from '../dom.js';
import { mathHeader, starsEl, rewardChips, grantSafe, burst } from '../components/mathPrompt.js';
import { availableChallenges, resolveChallenge, starsFor, tableQueue, challengeReward } from '../../math/challenges.js';
import { createRng } from '../../core/rng.js';
import { dayKey } from '../../core/time.js';

const DAILY_REWARD_CAP = 10;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'mathChallenge', title: 'Retos de mates', showTopBar: true, showNav: false,
  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.params = params; this.alive = true; this.controller = {}; this.timers = [];
    const mode = params.modeId ? ctx.content?.modesById?.[params.modeId] : null;
    const ch = resolveChallenge(mode, params.variant);
    if (ch) this.prepare(ch, params.table); else this.renderMenu();
  },
  unmount() { this.alive = false; this.controller?.cancel?.(); this.timers.forEach(clearInterval); document.querySelector('.ch-countdown')?.remove(); },

  best(id) { return this.ctx.store.get().math?.challenges?.[id] || { best: 0, bestStars: 0, plays: 0 }; },
  // Récord a comparar en una partida: el de esa tabla (Tabla maestra) o el global del reto.
  recordFor(id, table) {
    const b = this.best(id);
    if (table == null) return b;
    const t = b.tables?.[table];
    return { best: t?.best || 0, bestStars: t?.stars || 0, plays: t ? 1 : 0 };
  },

  renderMenu() {
    const { ctx, root } = this;
    clear(root);
    const list = availableChallenges(ctx.content?.modes || []);
    const screen = h('div.mx-screen');
    screen.appendChild(mathHeader(ctx, 'Retos de mates', '¡Pon a prueba tu velocidad y tu puntería!'));
    const grid = h('div.ch-modes');
    for (const ch of list) {
      const b = this.best(ch.id);
      grid.appendChild(h(`button.ch-mode.${ch.cls}`, { onclick: () => { ctx.audio?.play?.('click'); this.prepare(ch); } },
        h('div.ic', {}, ch.icon), h('h3', {}, ch.name), h('p', {}, ch.description),
        h('div.best', {}, starsEl(b.bestStars), b.plays ? `Récord: ${b.best} ${ch.scoreLabel}` : '¡Sin jugar todavía!')));
    }
    screen.appendChild(grid);
    screen.appendChild(h('div.mx-panel', {}, h('div.mx-row', {},
      h('div.mx-grow', {}, h('h2', {}, '¿Cómo se ganan estrellas?'), h('p.mx-dim', {}, 'Cada reto tiene 3 estrellas. Cuantas más consigas, mejor recompensa. Las preguntas se adaptan a tu nivel.')),
      h('button.btn.btn-green', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('training'); } }, '🎯 Entrenar antes'))));
    root.appendChild(screen);
  },

  prepare(ch, table) {
    if (ch.needsTable && !table) return this.renderTablePick(ch);
    this.run(ch, table ? Number(table) : null);
  },

  renderTablePick(ch) {
    const { ctx, root } = this;
    clear(root);
    const stats = ctx.math.getStats();
    const screen = h('div.mx-screen');
    screen.appendChild(mathHeader(ctx, ch.name, '¿Qué tabla quieres dominar?', { onBack: () => (this.params.modeId || this.params.variant ? ctx.router.back() : this.renderMenu()) }));
    const recs = this.best(ch.id).tables || {};
    const grid = h('div.mx-tables.ch-table-grid');
    for (const t of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const ts = stats.tables[t];
      const rec = recs[t];
      grid.appendChild(h(`button.mx-table-card.mx-status-${ts?.status || 'new'}`, { dataset: { table: String(t) }, 'aria-label': `Tabla del ${t}`, onclick: () => { ctx.audio?.play?.('click'); this.run(ch, t); } },
        rec?.best === 10 ? h('span.crown', {}, '👑') : null,
        h('span.lbl', {}, 'Tabla del'), h('span.n', {}, String(t)), starsEl(rec?.stars || 0),
        h('span.lbl', {}, rec ? `Récord: ${rec.best}/10` : '¡A por ella!')));
    }
    screen.appendChild(h('div.mx-panel', {},
      h('div.mx-row.ch-pick-intro', {}, h('div.ic', {}, ch.icon), h('div.mx-grow', {}, h('h2', {}, 'Elige una tabla'),
        h('p.mx-dim', {}, `Te preguntaré sus 10 multiplicaciones desordenadas. ${ch.stars[0]} aciertos = ★ · ${ch.stars[1]} = ★★ · ${ch.stars[2]} = ★★★`))),
      grid));
    root.appendChild(screen);
  },

  async countdown() {
    const el = h('div.ch-countdown');
    document.body.appendChild(el);
    for (const n of ['3', '2', '1', '¡Ya!']) {
      if (!this.alive) break;
      el.replaceChildren(h('span', {}, n));
      this.ctx.audio?.play?.(n === '¡Ya!' ? 'whoosh' : 'countdown');
      await sleep(n === '¡Ya!' ? 500 : 750);
    }
    el.remove();
  },

  async run(ch, table) {
    const { ctx, root } = this;
    clear(root);
    ctx.math.newSession?.();
    const best = this.recordFor(ch.id, table);
    const screen = h('div.mx-screen.tr-session');
    let stopped = false;
    screen.appendChild(mathHeader(ctx, ch.name, table ? `Tabla del ${table}` : ch.description, { onBack: () => { stopped = true; this.controller.cancel?.(); } }));
    const scoreEl = h('b', {}, '0');
    const clockCell = h('div.cell.clock', {}, h('small', {}, ch.duration && ch.id === 'time_attack' ? 'Tiempo' : 'Pregunta'), h('b', {}, ch.id === 'time_attack' ? String(ch.duration) : '1'));
    const scoreCell = h('div.cell', { style: { position: 'relative' } }, h('small', {}, ch.id === 'perfect_streak' ? 'Racha' : 'Aciertos'), scoreEl);
    const starsCell = h('div.cell', {}, h('small', {}, 'Estrellas'), starsEl(0));
    screen.appendChild(h('div.ch-hud', {}, clockCell, scoreCell, starsCell, h('div.cell', {}, h('small', {}, 'Récord'), h('b', {}, String(best.best)))));
    const stage = h('div.tr-stage');
    screen.appendChild(stage);
    root.appendChild(screen);
    ctx.audio?.playMusic?.('battle');

    await this.countdown();
    if (!this.alive) return;

    let score = 0; let answered = 0; let timeUp = false;
    const results = [];
    const updateHud = () => {
      scoreEl.textContent = String(score);
      starsCell.replaceChild(starsEl(starsFor(score, ch.stars)), starsCell.lastChild);
    };
    const popScore = () => { const p = h('div.ch-score-pop', {}, '+1'); scoreCell.appendChild(p); setTimeout(() => p.remove(), 800); };

    if (ch.id === 'time_attack') {
      const end = performance.now() + ch.duration * 1000;
      let lastSec = ch.duration;
      const iv = setInterval(() => {
        const left = Math.max(0, end - performance.now()); const sec = Math.ceil(left / 1000);
        clockCell.lastChild.textContent = String(sec);
        clockCell.classList.toggle('danger', sec <= 10);
        if (sec !== lastSec && sec <= 5 && sec > 0) ctx.audio?.play?.('tick');
        lastSec = sec;
        if (left <= 0) { clearInterval(iv); timeUp = true; this.controller.cancel?.(); }
      }, 100);
      this.timers.push(iv);
      while (this.alive && !stopped && !timeUp) {
        const r = await ctx.ui.mathPrompt.ask({ mount: stage, context: 'challenge', timeLimit: 0, answerMode: 'choices', title: '¡Rápido!', icon: '⚡', controller: this.controller, correctDelayMs: 450, wrongAutoMs: 1300 });
        if (r.cancelled) break;
        results.push(r); answered++;
        if (r.correct) { score++; popScore(); }
        updateHud();
      }
      clearInterval(iv);
    } else if (ch.id === 'perfect_streak') {
      while (this.alive && !stopped) {
        clockCell.lastChild.textContent = String(answered + 1);
        const r = await ctx.ui.mathPrompt.ask({ mount: stage, context: 'challenge', timeLimit: ch.questionTime ?? 'auto', answerMode: 'choices', title: score >= 3 ? `¡Racha de ${score}!` : '¡Sin fallar!', icon: '🔥', controller: this.controller, correctDelayMs: 550, wrongAutoMs: 0 });
        if (r.cancelled) break;
        results.push(r); answered++;
        if (!r.correct) break;
        score++; popScore(); updateHud();
      }
    } else if (ch.id === 'table_master') {
      const queue = tableQueue(table, createRng(Date.now()));
      for (let i = 0; i < queue.length && this.alive && !stopped; i++) {
        clockCell.lastChild.textContent = `${i + 1}/${queue.length}`;
        const r = await ctx.ui.mathPrompt.ask({ mount: stage, context: 'challenge', table, factKey: queue[i], timeLimit: ch.questionTime ?? 'auto', answerMode: 'choices', title: `Tabla del ${table}`, icon: '👑', controller: this.controller, correctDelayMs: 600, wrongAutoMs: 2200 });
        if (r.cancelled) break;
        results.push(r); answered++;
        if (r.correct) { score++; popScore(); }
        updateHud();
      }
    }
    ctx.audio?.stopMusic?.();
    if (!this.alive) return;
    if (stopped && !answered) { if (this.params.modeId || this.params.variant) ctx.router.back(); else this.renderMenu(); return; }
    this.finish(ch, table, score, results, stopped && !timeUp);
  },

  finish(ch, table, score, results, abandoned) {
    const { ctx, root, params } = this;
    const stars = abandoned ? 0 : starsFor(score, ch.stars);
    const prev = this.recordFor(ch.id, table);
    const isRecord = !abandoned && score > prev.best;
    const today = dayKey();
    let granted = null; let capped = false; let dailySum = null; let dailyMissed = false;
    const dailyDef = params.dailyId ? ctx.daily?.def?.(params.dailyId) : null;
    ctx.store.update((s) => {
      s.math.challenges = s.math.challenges || {};
      const b = s.math.challenges[ch.id] || { best: 0, bestStars: 0, plays: 0 };
      b.plays++; if (!abandoned) { b.best = Math.max(b.best, score); b.bestStars = Math.max(b.bestStars, stars); }
      if (!abandoned && table) {
        b.tables = b.tables || {};
        const tr = b.tables[table] || { best: 0, stars: 0 };
        b.tables[table] = { best: Math.max(tr.best, score), stars: Math.max(tr.stars, stars) };
      }
      s.math.challenges[ch.id] = b;
      if (!abandoned) { s.stats = s.stats || {}; s.stats.challengesCompleted = (s.stats.challengesCompleted || 0) + 1; }
    });
    if (!abandoned) {
      const day = ctx.store.get().math.challengeRewards;
      const count = day?.day === today ? day.count : 0;
      const decision = challengeReward(ch, stars, ctx.content?.rewards?.tables || {}, results.filter((r) => r.correct).length);
      if (decision && count < DAILY_REWARD_CAP) {
        granted = grantSafe(ctx, decision, 'challenge');
        ctx.store.update((s) => { s.math.challengeRewards = { day: today, count: count + 1 }; });
      } else if (decision) capped = true;
      // Desafío diario lanzado desde aquí: se completa antes de avisar al resto para poder enseñar su premio.
      if (params.dailyId && typeof params.onFinish !== 'function' && ctx.daily?.complete) {
        try { dailySum = ctx.daily.complete(params.dailyId, score) || null; } catch (e) { console.error(e); }
        if (!dailySum) dailyMissed = !(ctx.daily.getChallenges?.() || []).find((c) => c.id === params.dailyId)?.done;
      }
      ctx.bus.emit('challenge:completed', { challengeId: ch.modeId || ch.id, variant: ch.id, score, stars, table: table || null });
      const result = { score, stars, variant: ch.id, modeId: ch.modeId, table, correct: results.filter((r) => r.correct).length, answered: results.length };
      if (typeof params.onFinish === 'function') { try { params.onFinish(result); } catch (e) { console.error(e); } }
    }

    clear(root);
    const screen = h('div.mx-screen.tr-session');
    const fx = h('div.mp-fx');
    const panel = h('div.mx-panel.tr-summary', {},
      h('div.icon', {}, stars === 3 ? '🏆' : stars >= 1 ? '🌟' : '💪'),
      h('h2', {}, abandoned ? 'Reto abandonado' : stars === 3 ? '¡Increíble!' : stars >= 1 ? '¡Reto completado!' : '¡Buen intento!'),
      starsEl(stars, 3, 'mx-big-stars'),
      h('div.tr-sum-grid', {},
        h('div.tr-sum-cell', {}, h('b', {}, String(score)), ch.id === 'perfect_streak' ? 'Seguidas' : 'Aciertos'),
        h('div.tr-sum-cell', {}, h('b', {}, String(results.length)), 'Respondidas'),
        h('div.tr-sum-cell', {}, h('b', {}, String(Math.max(prev.best, abandoned ? 0 : score))), 'Récord')),
      isRecord ? h('div.mp-fb-level', {}, '🎉 ¡Nuevo récord!') : null,
      h('p.mx-dim', {}, `Estrellas: ${ch.stars[0]} ★ · ${ch.stars[1]} ★★ · ${ch.stars[2]} ★★★`),
      granted ? h('div', {}, h('p.mx-dim', {}, '¡Recompensa!'), rewardChips(ctx, granted)) : null,
      capped ? h('p.mx-dim', {}, 'Hoy ya has conseguido todas las recompensas de retos. ¡Vuelve mañana!') : null,
      dailySum ? h('div.ch-daily.ok', {}, h('p', {}, `🌟 ¡Desafío diario superado: ${dailyDef?.title || ''}!`), rewardChips(ctx, dailySum)) : null,
      dailyMissed && !abandoned && dailyDef ? h('div.ch-daily', {}, h('p', {}, `🌟 Desafío diario: ${dailyDef.description || dailyDef.title}`), h('p.mx-dim', {}, '¡Casi! Pulsa «Otra vez» para intentarlo de nuevo.')) : null,
      h('div.mx-row', { style: { justifyContent: 'center', marginTop: '8px' } },
        ...(() => {
          const again = (primary) => h(`button.btn${primary ? '.btn-primary.btn-big' : ''}`, { onclick: () => { ctx.audio?.play?.('click'); this.run(ch, table); } }, '🔁 Otra vez');
          if (params.dailyId && typeof params.onFinish !== 'function') {
            // Lanzado desde «Desafíos diarios»: volver allí es lo principal si ya está superado.
            const done = !!(ctx.daily?.getChallenges?.() || []).find((c) => c.id === params.dailyId)?.done;
            const toDaily = (primary) => h(`button.btn${primary ? '.btn-primary.btn-big' : ''}`, { onclick: () => { ctx.audio?.play?.('click'); ctx.router.go('daily', {}, { replace: true }); } }, '🌟 Volver a desafíos');
            return done ? [toDaily(true), again(false)] : [again(true), toDaily(false)];
          }
          return [again(true),
            h('button.btn.btn-blue', { onclick: () => { ctx.audio?.play?.('click'); this.renderMenu(); } }, 'Otros retos'),
            h('button.btn', { onclick: () => { ctx.audio?.play?.('click'); ctx.router.back(); } }, 'Salir')];
        })()));
    screen.append(panel, fx);
    root.appendChild(screen);
    ctx.audio?.play?.(stars >= 1 ? 'victory' : 'defeat');
    if (stars >= 1 && !ctx.store.get().settings?.reducedMotion) burst(panel, { x: 0.5, y: 0.2, count: 18 + stars * 10 });
  },
};
