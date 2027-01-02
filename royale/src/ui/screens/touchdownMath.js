// Touchdown Royale (3.0): multiplicaciones antes y después de cada partido (el combate sigue SIN preguntas).
//  - runWarmup: Calentamiento del entrenador (antes de jugar). Ventana con «Saltar» y «¡A calentar!»; después N preguntas con
//    ctx.ui.mathPrompt (tablas del estadio). Cada acierto = +1 de energía inicial SOLO para el jugador (de 5 hasta 8).
//  - startTouchdownMatch: calentamiento → pantalla touchdownBattle con playerStartElixir / warmupBonus.
//  - runPrizeRound: Ronda de premio de los resultados (oro del partido × 1 / 1,25 / 1,5 / 2 según los aciertos).
// Todas las respuestas pasan por ctx.math.submit (emiten math:answered y cuentan en las estadísticas adaptativas) y los
// aciertos suben el contador «Multiplicaciones acertadas» (ctx.touchdown.addMathCorrect).
import { h } from '../dom.js';
import { tdMathConfig, stadiumTables, tablesText, warmupStartElixir, warmupBonus as bonusOf, prizeMultiplier, prizeLabel } from '../../progression/touchdownMath.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
let busy = false;

function stadiumOf(ctx, stadiumId) {
  const td = ctx.content?.touchdown || {};
  return td.stadiumsById?.[stadiumId] || (td.stadiums || []).find((s) => s.id === stadiumId) || null;
}
function tablesFor(ctx, stadiumId) {
  try { const t = ctx.touchdown?.mathTables?.(stadiumId); if (Array.isArray(t) && t.length) return t; } catch { /* nada */ }
  return stadiumTables(ctx.content, stadiumId);
}
function countCorrect(ctx) {
  return ({ correct }) => { if (correct) { try { ctx.touchdown?.addMathCorrect?.(1); } catch { /* nada */ } } };
}

/**
 * Calentamiento del entrenador. → Promise<{ correct, bonus, startElixir, skipped } | null>
 * null = el niño cerró la ventana sin elegir o cerró una pregunta con la ✕ (no se juega). «Saltar» = 0 aciertos (energía inicial normal).
 */
export function runWarmup(ctx, { stadiumId = null, espera = null, controller = {} } = {}) {   // [web] espera: { elegir, total } segundos; hay un compañero esperando
  const cfg = tdMathConfig(ctx.content);
  const w = cfg.warmup;
  const result = (correct, skipped = false) => ({ correct, bonus: bonusOf(correct, ctx.content), startElixir: warmupStartElixir(correct, ctx.content), skipped });
  if (!ctx.ui?.mathPrompt?.ask || !ctx.ui?.modal?.open) return Promise.resolve(result(0, true));
  const tables = tablesFor(ctx, stadiumId);
  const sd = stadiumOf(ctx, stadiumId);
  return new Promise((resolve) => {
    const reloj = espera && h('p.td-warmup-wait', { 'aria-live': 'off' }), control = controller, t0 = Date.now(); let fuera = null; let corre = 0;   // [web]
    const queda = (s) => Math.max(0, Math.ceil(s - (Date.now() - t0) / 1000));
    const body = h('div.td-warmup', {},
      h('p.td-warmup-lead', {}, `¡Calienta antes del partido con ${w.questions} operaciones!`),
      h('div.td-warmup-rule', {},
        h('span.td-warmup-bolt', { 'aria-hidden': 'true' }, '⚡'),
        h('div', {}, h('b', {}, `+${w.perCorrect} de energía por cada acierto`),
          h('small', {}, `Empiezas el partido con ${w.baseElixir} de energía; con el calentamiento, hasta ${w.maxElixir}. Si fallas, no pierdes nada.`))),
      h('div.td-warmup-tables', {}, `${sd?.emoji || '🏟️'} ${sd?.name || 'Estadio'}: tablas del ${tablesText(tables)}`), reloj);
    sfx(ctx, 'whoosh');
    if (espera) {
      const pinta = () => { const s = queda(espera.elegir); reloj.textContent = `Tu compañero te espera: el partido empieza sin calentar en ${s} s.`; if (!s) ventana?.close?.('skip'); };
      corre = setInterval(pinta, 500); setTimeout(pinta, 0);
    }
    const ventana = ctx.ui.modal.open({ title: '📋 Calentamiento del entrenador', content: body, className: 'td-warmup-modal',
      onClose: async (v) => {
        clearInterval(corre);
        if (v === 'skip') { resolve(result(0, true)); return; }
        if (v !== 'go') { resolve(null); return; }
        let correct = 0; let cancelled = false;
        const onCorrect = countCorrect(ctx);
        if (espera) fuera = setTimeout(() => { fuera = true; control.cancel?.(); }, Math.max(0, espera.total * 1000 - (Date.now() - t0)));
        try {
          const res = await ctx.ui.mathPrompt.ask({ controller: control, context: w.context || 'mission', tables, questions: w.questions, minCorrect: 0, playAll: true, showSummary: false,
            timeLimit: 0, allowCancel: true, title: 'Calentamiento del entrenador', icon: '⚡',
            subtitle: `Cada acierto: +${w.perCorrect} de energía · tablas del ${tablesText(tables)}`,
            onAnswer: (r) => { if (r?.correct) correct++; onCorrect(r || {}); } });
          cancelled = !!res?.cancelled;
        } catch (e) { console.warn('[touchdown] calentamiento', e); }
        // La ✕ de una pregunta es «volver», no «a jugar»: no empieza el partido (los aciertos ya contaron en las estadísticas).
        if (fuera !== true) clearTimeout(fuera);
        if (cancelled && fuera !== true) { resolve(null); return; }
        const out = result(correct);
        try {
          ctx.ui.toast?.show?.(out.bonus > 0 ? `¡${correct} de ${w.questions}! Empiezas con +${out.bonus} de energía.` : '¡Buen intento! Empiezas con la energía de siempre.',
            { icon: '⚡', type: out.bonus > 0 ? 'reward' : 'info', duration: 2200 });
        } catch { /* nada */ }
        resolve(out);
      },
      actions: [{ label: 'Saltar ⏭', className: 'td-warmup-skip', value: 'skip' }, { label: '🧮 ¡A calentar!', primary: true, className: 'btn-big.td-warmup-go', value: 'go' }] });
  });
}

/**
 * Calentamiento y partido: va a touchdownBattle con la energía inicial del jugador. → Promise<boolean> (false = no se jugó)
 * battleParams: los de siempre ({} por trofeos; { practice, difficulty, stadiumId } amistoso). stadiumId: el que se jugará.
 * beforeStart: se llama justo antes de ir al partido (no si se cancela el calentamiento).
 */
export async function startTouchdownMatch(ctx, battleParams = {}, { stadiumId = null, replace = false, beforeStart = null } = {}) {
  if (busy) return false;
  busy = true;
  try {
    const sid = stadiumId || battleParams.stadiumId || (() => { try { return ctx.touchdown?.currentStadium?.()?.id || null; } catch { return null; } })();
    const w = await runWarmup(ctx, { stadiumId: sid });
    if (!w) return false;
    // beforeStart: lo que hay que cerrar solo si de verdad se juega (p. ej. la Ronda de premio pendiente de los resultados).
    if (typeof beforeStart === 'function') { try { beforeStart(); } catch (e) { console.warn('[touchdown] beforeStart', e); } }
    sfx(ctx, 'deploy');
    ctx.router.go('touchdownBattle', { ...battleParams, playerStartElixir: w.startElixir, warmupBonus: w.bonus }, replace ? { replace: true } : undefined);
    return true;
  } finally { busy = false; }
}

/**
 * Ronda de premio (resultados). → Promise<{ base, mult, total, bonus, correct } | null>
 * null = cerró sin contestar ninguna (la ronda sigue disponible). Si contesta alguna y cierra, se cobra con lo acertado.
 */
export async function runPrizeRound(ctx, { key, stadiumId = null } = {}) {
  const p = tdMathConfig(ctx.content).prizeRound;
  if (!ctx.ui?.mathPrompt?.ask) return ctx.touchdown?.claimPrizeRound?.(key, null) || null;
  const tables = tablesFor(ctx, stadiumId);
  let correct = 0; let answered = 0;
  const onCorrect = countCorrect(ctx);
  try {
    await ctx.ui.mathPrompt.ask({ context: p.context || 'mission', tables, questions: p.questions, minCorrect: 0, playAll: true, showSummary: false,
      timeLimit: 0, allowCancel: true, title: '¡Ronda de premio!', icon: '💰', subtitle: `${p.questions} aciertos: ${prizeLabel(prizeMultiplier(p.questions, ctx.content))} · tablas del ${tablesText(tables)}`,
      onAnswer: (r) => { answered++; if (r?.correct) correct++; onCorrect(r || {}); } });
  } catch (e) { console.warn('[touchdown] ronda de premio', e); }
  if (!answered) return null;
  return ctx.touchdown?.claimPrizeRound?.(key, correct) || null;
}
