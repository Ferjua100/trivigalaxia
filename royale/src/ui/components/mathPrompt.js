// Ventana de pregunta matemática. ctx.ui.mathPrompt.ask(opts) → Promise.
// opts: { context, difficulty?, table?, tables?, focus?, opId?, title?, subtitle?, allowCancel?, compact?, showStreak?,
//         questions?, minCorrect?, answerMode?, timeLimit? (s | 0 | 'auto'), record? (true), icon?,
//         correctDelayMs?, wrongAutoMs? (0 = botón), mount? (HTMLElement: incrustado), controller? ({} → .cancel()), onAnswer? ((r, índice) al responder), factKey?, factKeys? ([clave por pregunta]), noHint?,
//         onResult? ((resultado, índice) → nada; varias preguntas: tras cada una, también la cancelada) }
// Una pregunta  → { correct, quality, question, ms, cancelled, answer, timedOut, fast, streak }
// Varias (questions > 1) → { passed, correctCount, results, correct: passed, quality, cancelled }
import { h, clear } from '../dom.js';
import { gemText } from '../gemIcon.js';

// ---------- lógica pura (testeable sin DOM) ----------
export function keypadInput(value, key, { maxLen = 6, decimal = false } = {}) {
  const v = String(value ?? '');
  if (key === 'back') return v.slice(0, -1);
  if (key === 'clear') return '';
  if (key === ',' || key === '.') {
    if (!decimal || v.includes(',')) return v;
    return (v || '0') + ',';
  }
  if (/^\d$/.test(key)) {
    if (v.replace(',', '').length >= maxLen) return v;
    if (v === '0') return key; // sin ceros a la izquierda
    return v + key;
  }
  return v;
}
const PRAISE = ['¡Genial!', '¡Muy bien!', '¡Correcto!', '¡Bravo!', '¡Así se hace!', '¡Perfecto!'];
const PRAISE_FAST = ['¡Rapidísimo!', '¡Como un rayo!', '¡Velocidad mágica!'];
const ENCOURAGE = ['¡Casi! Mira cómo se hace:', '¡No pasa nada! Fíjate:', '¡Buen intento! Así se calcula:'];
export function feedbackText({ correct, fast, timedOut }, r = Math.random()) {
  if (timedOut) return '¡Se acabó el tiempo! Mira:';
  const list = correct ? (fast ? PRAISE_FAST : PRAISE) : ENCOURAGE;
  return list[Math.floor(r * list.length) % list.length];
}
export function summarizeMulti(results, minCorrect) {
  const correctCount = results.filter((r) => r.correct).length;
  const q = results.length ? results.reduce((s, r) => s + (r.quality || 0), 0) / results.length : 0;
  return { passed: correctCount >= minCorrect, correctCount, results, correct: correctCount >= minCorrect, quality: Math.round(q * 100) / 100, cancelled: results.some((r) => r.cancelled) };
}

// Cuadrícula de puntos (filas × columnas) para explicar visualmente.
export function renderDots(rows, cols, { max = 100 } = {}) {
  if (!rows || !cols || rows * cols > max) return null;
  const grid = h('div.mp-dots', { style: { gridTemplateColumns: `repeat(${cols}, 1fr)` }, 'aria-label': `${rows} filas de ${cols}` });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    grid.appendChild(h('span.mp-dot', { style: `animation-delay:${(r * cols + c) * 12}ms`, class: r % 2 ? 'alt' : '' }));
  }
  return h('div.mp-dots-wrap', {}, grid, h('div.mp-dots-label', {}, `${rows} ${rows === 1 ? 'fila' : 'filas'} de ${cols}`));
}

// Partículas de celebración (estrellas y confeti) en un contenedor.
export function burst(container, { x = 0.5, y = 0.4, count = 22, emojis = ['⭐', '✨', '🌟'] } = {}) {
  if (!container) return;
  const colors = ['var(--gold)', 'var(--green)', 'var(--blue)', 'var(--purple)', 'var(--red)', 'var(--primary)'];
  for (let i = 0; i < count; i++) {
    const star = i % 3 === 0;
    const el = h(star ? 'span.mp-particle.star' : 'span.mp-particle.confetti', {
      // Las variables CSS (--x) deben ir como texto: Object.assign(el.style) no las aplica.
      style: `left:${x * 100}%;top:${y * 100}%;--dx:${(Math.random() - 0.5) * 520}px;--dy:${-120 - Math.random() * 260}px;--rot:${(Math.random() - 0.5) * 900}deg;--c:${colors[i % colors.length]};animation-delay:${Math.random() * 80}ms`,
    }, star ? emojis[i % emojis.length] : '');
    container.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }
}

const CHOICE_COLORS = ['c-blue', 'c-purple', 'c-orange', 'c-teal', 'c-pink', 'c-green'];
const fmt = (v) => (typeof v === 'number' && !Number.isInteger(v) ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v));

export function createMathPrompt(ctx) {
  let chain = Promise.resolve();
  let openCount = 0;
  const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
  const reduced = () => !!ctx.store?.get?.()?.settings?.reducedMotion;

  function ask(opts = {}) {
    const run = () => (Math.max(1, opts.questions || 1) > 1 ? askMulti(opts) : askOne(opts));
    if (opts.mount instanceof HTMLElement) return run(); // incrustado: no hace cola con las ventanas
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  }

  // Monta la capa y devuelve helpers.
  function mountLayer(opts) {
    const compact = !!opts.compact;
    const inline = opts.mount instanceof HTMLElement;
    const layer = inline ? h('div.mp-inline') : h(`div.mp-overlay${compact ? '.mp-compact' : ''}`, { role: 'dialog', 'aria-modal': compact ? 'false' : 'true' });
    const card = h('div.mp-card');
    const fx = h('div.mp-fx');
    layer.append(card, fx);
    (inline ? opts.mount : document.body).appendChild(layer);
    openCount++;
    requestAnimationFrame(() => layer.classList.add('open'));
    return {
      layer, card, fx, compact, inline,
      close() {
        openCount--;
        if (inline) { layer.remove(); return; }
        layer.classList.remove('open'); layer.classList.add('closing'); setTimeout(() => layer.remove(), 220);
      },
    };
  }

  // Renderiza y resuelve una pregunta dentro de `ui`. progress = { index, total, results } (multi).
  function runQuestion(ui, opts, progress = null) {
    return new Promise((resolve) => {
      let question;
      try { question = ctx.math.generate({ context: opts.context || 'training', difficulty: opts.difficulty, table: opts.table, tables: opts.tables, focus: opts.focus, opId: opts.opId, answerMode: opts.answerMode, timeLimit: opts.timeLimit, factKey: opts.factKey || (opts.factKeys?.length ? opts.factKeys[(progress?.index ?? 0) % opts.factKeys.length] || undefined : undefined) }); }
      catch (e) { console.error('[mathPrompt] generate', e); resolve({ correct: false, quality: 0, question: null, ms: 0, cancelled: true }); return; }
      const keypad = question.answerMode === 'keypad';
      const decimal = question.answerKind === 'decimal';
      const maxLen = String(question.answer).replace(',', '').length + 2;
      const start = performance.now();
      let done = false; let typed = ''; let raf = 0; let lastTick = -1; let hintUsed = false;
      let submitted = null; // respuesta ya registrada (aunque se cancele durante la animación de acierto/fallo)

      clear(ui.card);
      ui.card.className = `mp-card${question.display?.long ? ' mp-long' : ''}`;
      // Cabecera
      const head = h('div.mp-head', {},
        h('div.mp-titles', {},
          h('div.mp-title', {}, opts.icon ? h('span.mp-icon', {}, opts.icon) : null, opts.title || defaultTitle(question.context)),
          opts.subtitle ? h('div.mp-subtitle', {}, opts.subtitle) : null),
        progress ? h(`div.mp-progress${progress.total > 5 ? '.wide' : ''}${progress.total >= 4 ? '.many' : ''}`, {}, Array.from({ length: progress.total }, (_, i) => {
          const r = progress.results[i];
          return h(`span.mp-pdot${i === progress.index ? '.current' : ''}${r ? (r.correct ? '.ok' : '.ko') : ''}`, {}, r ? (r.correct ? '✓' : '✕') : String(i + 1));
        })) : null,
        opts.showStreak !== false && question.context !== 'challenge' && (ctx.store?.get?.()?.math?.streak || 0) >= 3 ? h('div.mp-streak', { title: 'Racha' }, `🔥 ${ctx.store.get().math.streak}`) : null,
        opts.allowCancel ? h('button.mp-close', { 'aria-label': 'Cerrar', onclick: () => { play('click'); finish({ cancelled: true }); } }, '✕') : null);
      const timerFill = h('div.mp-timer-fill');
      const timer = question.timeLimit ? h('div.mp-timer', {}, h('span.mp-timer-icon', {}, '⏱️'), h('div.mp-timer-track', {}, timerFill)) : null;
      const slot = h('span.mp-slot', {}, '?');
      const qText = h('div.mp-question', { 'aria-live': 'polite' },
        question.display?.long ? h('div.mp-problem', {}, question.text) : h(`span.mp-q-text${String(question.text || '').length > 9 ? '.mp-wide' : ''}`, {}, question.text),
        h('span.mp-eq', {}, ' = '), slot);
      const feedback = h('div.mp-feedback', { 'aria-live': 'assertive' });
      const answers = h('div.mp-answers');
      const footer = h('div.mp-footer');
      ui.card.append(...[head, timer, qText, feedback, answers, footer].filter(Boolean));

      // Respuestas: opciones o teclado
      const choiceBtns = [];
      if (!keypad) {
        answers.classList.add(`n${question.choices.length}`);
        question.choices.forEach((c, i) => {
          const b = h(`button.mp-choice.${CHOICE_COLORS[i % CHOICE_COLORS.length]}`, { style: { animationDelay: `${i * 60}ms` }, onclick: () => { if (done) return; play('tap'); answer(c, b); } }, fmt(c));
          choiceBtns.push(b); answers.appendChild(b);
        });
      } else {
        answers.classList.add('mp-keypad');
        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? ',' : 'back', '0', decimal ? 'back' : 'ok'];
        for (const k of keys) {
          const label = k === 'back' ? '⌫' : k === 'ok' ? 'OK' : k;
          const cls = k === 'back' ? '.mp-key.mp-key-back' : k === 'ok' ? '.mp-key.mp-key-ok' : '.mp-key';
          answers.appendChild(h(`button${cls}`, { 'data-key': k, 'aria-label': k === 'back' ? 'Borrar' : label, onclick: () => press(k) }, label));
        }
        if (decimal) answers.appendChild(h('button.mp-key.mp-key-ok.wide', { 'data-key': 'ok', onclick: () => press('ok') }, 'OK'));
        slot.classList.add('typing');
      }
      // Pista (modo fácil)
      if (question.difficulty === 'easy' && ctx.math.hint && !opts.noHint) {
        const hint = ctx.math.hint(question);
        if (hint) {
          const hb = h('button.btn.btn-small.mp-hint-btn', { onclick: () => {
            if (hintUsed || done) return; hintUsed = true; play('magic'); hb.disabled = true;
            const box = h('div.mp-hint', {}, h('div.mp-hint-text', {}, '💡 ', hint.text), hint.dots ? renderDots(hint.dots.rows, hint.dots.cols) : null);
            footer.appendChild(box);
          } }, '💡 Pista');
          footer.appendChild(hb);
        }
      }
      if (keypad) footer.appendChild(h('div.mp-kbd-tip', {}, '⌨️ También puedes usar el teclado'));

      function press(k) {
        if (done) return;
        if (k === 'ok') { if (typed === '' || typed.endsWith(',')) { shake(slot); play('error'); return; } play('tap'); answer(typed, null); return; }
        play('click');
        typed = keypadInput(typed, k, { maxLen, decimal });
        slot.textContent = typed || '?';
        slot.classList.toggle('empty', !typed);
        const kb = answers.querySelector(`[data-key="${k}"]`); if (kb) { kb.classList.remove('pressed'); void kb.offsetWidth; kb.classList.add('pressed'); }
      }
      function onKey(e) {
        if (done) return;
        if (ui.inline && document.querySelector('.mp-overlay:not(.closing)')) return; // la ventana flotante tiene prioridad
        if (e.target?.closest?.('input, textarea, select')) return;
        if (e.key === 'Escape' && opts.allowCancel) { e.preventDefault(); finish({ cancelled: true }); return; }
        let handled = true;
        if (keypad) {
          if (/^\d$/.test(e.key)) press(e.key);
          else if (e.key === 'Backspace' || e.key === 'Delete') press('back');
          else if (e.key === 'Enter') press('ok');
          else if ((e.key === ',' || e.key === '.') && decimal) press(',');
          else handled = false;
        } else if (/^[1-6]$/.test(e.key) && choiceBtns[Number(e.key) - 1]) {
          // Atajo: teclas 1-4 eligen la opción en esa posición.
          const b = choiceBtns[Number(e.key) - 1]; play('tap'); answer(question.choices[Number(e.key) - 1], b);
        } else handled = false;
        // La pregunta tiene prioridad: que el combate (teclas 1-4 = cartas) no reciba la misma tecla.
        if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
      }
      window.addEventListener('keydown', onKey, true);
      if (opts.controller) opts.controller.cancel = () => finish({ cancelled: true, external: true });

      function tickTimer() {
        if (done || !question.timeLimit) return;
        const elapsed = performance.now() - start;
        const left = Math.max(0, question.timeLimit * 1000 - elapsed);
        const frac = left / (question.timeLimit * 1000);
        timerFill.style.transform = `scaleX(${frac})`;
        timer.classList.toggle('warn', frac < 0.5 && frac >= 0.25);
        timer.classList.toggle('danger', frac < 0.25);
        const secs = Math.ceil(left / 1000);
        if (secs <= 3 && secs !== lastTick && secs > 0) { lastTick = secs; play('tick'); }
        if (left <= 0) { answer(null, null, true); return; }
        raf = requestAnimationFrame(tickTimer);
      }
      if (question.timeLimit) raf = requestAnimationFrame(tickTimer);

      function answer(value, btn, timedOut = false) {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        const ms = performance.now() - start;
        const res = ctx.math.submit(question, value, ms, { record: opts.record !== false });
        submitted = { res, ms, value, timedOut };
        // Al momento de responder (antes de la animación): quien necesite guardar ya la respuesta (p. ej. el Reto exprés).
        try { opts.onAnswer?.({ correct: res.correct, quality: res.quality, timedOut }, progress?.index ?? 0); } catch (e) { console.warn('[mathPrompt] onAnswer', e); }
        ui.card.classList.add(res.correct ? 'mp-correct' : 'mp-wrong');
        slot.classList.remove('typing', 'empty');
        slot.textContent = fmt(res.correct ? value : question.answer);
        slot.classList.add(res.correct ? 'ok' : 'reveal');
        for (const b of choiceBtns) {
          b.disabled = true;
          if (String(b.textContent) === fmt(question.answer)) b.classList.add('right');
        }
        if (btn && !res.correct) btn.classList.add('wrong');
        answers.querySelectorAll('.mp-key').forEach((k) => { k.disabled = true; });
        const msg = feedbackText({ correct: res.correct, fast: res.fast, timedOut });
        if (res.correct) {
          play('correct'); if (res.fast) setTimeout(() => play('coin'), 120);
          feedback.append(...[h('div.mp-fb-title.ok', {}, res.fast ? '⚡ ' : '⭐ ', msg),
            res.streak >= 3 ? h('div.mp-fb-streak', {}, `🔥 ¡Racha de ${res.streak}!`) : null,
            res.levelChange > 0 ? h('div.mp-fb-level', {}, `🚀 ¡Subes al nivel ${res.level} de mates!`) : null].filter(Boolean));
          const rect = (btn || slot).getBoundingClientRect(); const lr = ui.layer.getBoundingClientRect();
          if (!reduced()) burst(ui.fx, { x: (rect.left + rect.width / 2 - lr.left) / (lr.width || 1), y: (rect.top + rect.height / 2 - lr.top) / (lr.height || 1), count: res.fast ? 30 : 20 });
          setTimeout(() => finish({ res, ms, value, timedOut }), opts.correctDelayMs ?? (ui.compact ? 750 : 1000));
        } else {
          play('wrong');
          shake(ui.card);
          const ex = ctx.math.explain(question);
          // Teclado: recuerda lo que escribió el niño (sin castigo, solo para comparar).
          const yours = keypad && !timedOut && value != null && value !== '' ? h('div.mp-yours', {}, 'Tu respuesta: ', h('s', {}, fmt(value))) : null;
          const exBox = h('div.mp-explain', {},
            h('div.mp-fb-title.ko', {}, timedOut ? '⏰ ' : '💪 ', msg),
            yours,
            h('div.mp-answer-big', {}, `${question.display?.long ? '' : question.text + ' = '}`, h('b', {}, fmt(question.answer))),
            h('div.mp-ex-lines', {}, (ex.lines || []).slice(0, ui.compact ? 1 : 3).map((l) => h('div.mp-ex-line', {}, l))),
            ex.dots && !ui.compact ? renderDots(ex.dots.rows, ex.dots.cols) : null);
          feedback.appendChild(exBox);
          // Combate: sigue solo enseguida (nunca bloquea). Varias preguntas: algo más de tiempo para leer el truco.
          const auto = opts.wrongAutoMs ?? (ui.compact ? 2800 : progress ? 4200 : 0);
          const cont = h('button.btn.btn-primary.btn-big.mp-continue', { onclick: () => { play('click'); finish({ res, ms, value, timedOut }); } }, progress && progress.index < progress.total - 1 ? 'Siguiente ▶' : '¡Entendido!');
          footer.replaceChildren(cont);
          let autoT = 0;
          if (auto) {
            cont.append(h('span.mp-cont-bar', { style: { animationDuration: `${auto}ms` } }));
            autoT = setTimeout(() => finish({ res, ms, value, timedOut }), auto);
          }
          finish.autoT = autoT;
          // Que el botón de continuar quede a la vista (pantallas bajas / tarjetas largas).
          requestAnimationFrame(() => { try { cont.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch { /* nada */ } });
        }
      }
      let finished = false;
      function finish({ res, ms = 0, value = null, timedOut = false, cancelled = false, external = false }) {
        if (finished) return; finished = true; done = true;
        clearTimeout(finish.autoT);
        cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKey, true);
        // Si se cancela (fin del tiempo, fin del combate…) mientras se muestra el acierto/fallo, la respuesta ya
        // contó en las estadísticas: se devuelve como respondida (interrupted) para que también cuente en la puntuación.
        if (cancelled && external && submitted) { ({ res, ms, value, timedOut } = submitted); resolve({ correct: res.correct, quality: res.quality, question, ms: Math.round(ms), cancelled: false, interrupted: true, answer: value, timedOut, fast: res.fast, streak: res.streak, correctAnswer: question.answer }); return; }
        if (cancelled) { resolve({ correct: false, quality: 0, question, ms: performance.now() - start, cancelled: true, answer: null, timedOut: false, fast: false }); return; }
        resolve({ correct: res.correct, quality: res.quality, question, ms: Math.round(ms), cancelled: false, answer: value, timedOut, fast: res.fast, streak: res.streak, correctAnswer: question.answer });
      }
    });
  }

  function shake(el) { el.classList.remove('mp-shake'); void el.offsetWidth; el.classList.add('mp-shake'); }

  async function askOne(opts) {
    const ui = mountLayer(opts);
    try { return await runQuestion(ui, opts); }
    finally { ui.close(); }
  }

  async function askMulti(opts) {
    const total = Math.max(1, opts.questions || 1);
    try { ctx.math.newSession?.(); } catch { /* sin motor */ }
    const minCorrect = Math.min(total, opts.minCorrect ?? total);
    const ui = mountLayer(opts);
    const results = [];
    try {
      for (let i = 0; i < total; i++) {
        const r = await runQuestion(ui, opts, { index: i, total, results });
        results.push(r);
        try { opts.onResult?.(r, i); } catch (e) { console.warn('[mathPrompt] onResult', e); }
        if (r.cancelled || r.interrupted) break;
        // Corta cuando ya no se puede llegar al mínimo (no hace falta seguir sufriendo).
        const remaining = total - i - 1; const ok = results.filter((x) => x.correct).length;
        if (ok + remaining < minCorrect && !opts.playAll) break;
      }
      const sum = summarizeMulti(results, minCorrect);
      if (!sum.cancelled && !ui.compact && opts.showSummary !== false) await showSummary(ui, sum, total, minCorrect);
      return sum;
    } finally { ui.close(); }
  }

  function showSummary(ui, sum, total, minCorrect) {
    return new Promise((resolve) => {
      clear(ui.card); ui.card.className = `mp-card mp-summary ${sum.passed ? 'mp-correct' : 'mp-wrong'}`;
      const stars = h(`div.mp-sum-stars${total > 6 ? '.is-many' : ''}`, {}, Array.from({ length: total }, (_, i) => h(`span.mp-sum-star${sum.results[i]?.correct ? '.on' : ''}`, { style: { animationDelay: `${i * 140}ms` } }, '★')));
      ui.card.append(
        h('div.mp-sum-icon', {}, sum.passed ? '🏆' : '💪'),
        h('h2.mp-sum-title', {}, sum.passed ? (sum.correctCount === total ? '¡Perfecto!' : '¡Reto superado!') : sum.correctCount ? '¡Casi lo tienes!' : '¡Ánimo!'),
        stars,
        h('p.mp-sum-text', {}, sum.passed ? `Has acertado ${sum.correctCount} de ${total}.`
          : `${sum.correctCount ? `Has acertado ${sum.correctCount}.` : 'Esta vez no ha salido.'} Necesitas ${minCorrect} de ${total} para superarlo. ¡Puedes intentarlo otra vez!`),
        h('button.btn.btn-primary.btn-big', { onclick: () => { play('click'); resolve(); } }, sum.passed ? '¡Genial!' : 'Vale'));
      if (sum.passed) { play('victory'); if (!reduced()) burst(ui.fx, { x: 0.5, y: 0.35, count: 36 }); }
    });
  }

  return { ask, get isOpen() { return openCount > 0; }, renderDots };
}

function defaultTitle(context) {
  return ({ deploy: '¡Potencia tu carta!', ability: '¡Activa el poder!', chest: '¡Abre el cofre!', boss: '¡Rompe el escudo!', challenge: '¡Reto!', training: 'Entrenamiento', mission: 'Misión', daily: 'Reto diario' })[context] || '¿Cuánto es?';
}

// ---------- piezas de interfaz compartidas por las pantallas de mates ----------
export function mathHeader(ctx, title, sub, { onBack, right } = {}) {
  return h('div.mx-header', {},
    h('button.mx-back', { 'aria-label': 'Volver', onclick: () => { ctx.audio?.play?.('click'); (onBack || (() => ctx.router.back()))(); } }, '◀'),
    h('h1', {}, title, sub ? h('span.mx-sub', {}, sub) : null),
    right || null);
}
export function starsEl(n, max = 3, cls = '') {
  return h(`span.mx-stars${cls ? '.' + cls : ''}`, { 'aria-label': `${n} de ${max} estrellas` }, Array.from({ length: max }, (_, i) => h(`span.s${i < n ? '.on' : ''}`, { style: { animationDelay: `${i * 180}ms` } }, '★')));
}
export function toggleEl(label, checked, onChange) {
  const input = h('input', { type: 'checkbox' }); input.checked = !!checked;
  input.addEventListener('change', () => onChange(input.checked));
  return h('label.mx-toggle', {}, input, h('span.mx-switch'), h('span', {}, label));
}
export function segEl(options, value, onChange) {
  const wrap = h('div.mx-seg', { role: 'radiogroup' });
  for (const o of options) {
    const b = h(`button${o.value === value ? '.on' : ''}`, { role: 'radio', 'aria-checked': String(o.value === value), onclick: () => {
      wrap.querySelectorAll('button').forEach((x) => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onChange(o.value);
    } }, o.label);
    wrap.appendChild(b);
  }
  return wrap;
}
// Fichas visuales de un resumen de recompensas (GrantedSummary de ctx.rewards.grant).
export function rewardChips(ctx, summary) {
  if (!summary) return null;
  const chips = [];
  const converted = summary.convertedChests || [];
  const gold = Math.max(0, (summary.gold || 0) - converted.reduce((s, c) => s + (c.gold || 0), 0));
  if (gold) chips.push(`💰 +${gold}`);
  if (summary.gems) chips.push(`💎 +${summary.gems}`);
  if (summary.xp) chips.push(`⭐ +${summary.xp} XP`);
  for (const c of summary.cards || []) chips.push(`🃏 ${ctx.content?.cardsById?.[c.id]?.name || c.id} ×${c.shards}`);
  for (const ch of summary.chests || []) chips.push(`🎁 ${ctx.content?.rewards?.chestsById?.[ch]?.name || 'Cofre'}`);
  for (const cv of converted) chips.push(`🎁 ${ctx.content?.rewards?.chestsById?.[cv.chestId]?.name || 'Cofre'} → 💰${cv.gold || 0} (¡cofrera llena!)`);
  if (!chips.length) return null;
  return h('div.tr-reward', {}, chips.map((t, i) => h('span.rw', { style: { animationDelay: `${i * 120}ms` } }, gemText(t))));
}
// Concede una recompensa de tabla o un objeto de recompensa de forma tolerante (los sistemas pueden faltar).
export function grantSafe(ctx, { tableId, reward, mult = 1, bonus = null }, source) {
  try {
    let rw = reward;
    if (tableId) rw = ctx.rewards?.rollTable?.(tableId, { arenaId: ctx.arenas?.current?.()?.id });
    if (!rw) return null;
    if (mult !== 1) rw = { ...rw, gold: rw.gold ? Math.round(rw.gold * mult) : rw.gold, xp: rw.xp ? Math.round(rw.xp * mult) : rw.xp };
    if (bonus) rw = { ...rw, gold: (rw.gold || 0) + (bonus.gold || 0), xp: (rw.xp || 0) + (bonus.xp || 0) };
    if (ctx.rewards?.grant) return ctx.rewards.grant(rw, source);
    // Respaldo mínimo si el sistema de recompensas no existe.
    if (rw.gold || rw.gems) ctx.wallet?.add?.({ gold: rw.gold || 0, gems: rw.gems || 0 }, source);
    if (rw.xp) ctx.player?.addXp?.(rw.xp);
    return { gold: rw.gold || 0, gems: rw.gems || 0, xp: rw.xp || 0, cards: [], chests: [] };
  } catch (e) { console.warn('[math] recompensa no concedida', e); return null; }
}
