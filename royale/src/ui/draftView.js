// ELECCIÓN (draft): componente compartido de la fase de elección (design/draft/SPEC.md §1.2–1.4, ARCHITECTURE §3.4).
// Lo usa la pantalla local `draft` (contra la IA) y la sala online (screens/online.js runDraft). Pinta: cabecera, «Pareja 2 de 4», temporizador,
// las dos cartas grandes con «👁 Ver carta» y «✔ Para mí», la tira «Tu mazo», el progreso del rival y «¡Tu mazo!».
// La lógica (turnos, plazos, elección automática) vive en la máquina de estados pura src/draft/draftFlow.js.
import { h, clear, imgWithFallback } from './dom.js';
import { renderCard, openCardDetail, typeLabel, CATEGORY_ICON } from './components/cardView.js';
import { DRAFT_PAIRS, DRAFT_SLOT_LABEL, draftConfig, resolveDraft, deckSummary } from '../draft/draft.js';
import { createDraftFlow } from '../draft/draftFlow.js';
import { DRAFT_TEXT } from '../draft/draftText.js';

const TIMEOUT_NOTE_SEC = 5;      // lo que dura a la vista el aviso de «se acabó el tiempo» (dentro de la pantalla)
const TRANSITION_SEC = 0.55;   // la carta elegida y «Para <rival>» se ven un momento antes de pasar a la siguiente pareja
const localNowSec = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

/**
 * createDraftView(ctx, opts) → { el, flow, setRival(picks), state(), allowReadyAgain(), destroy() }
 * opts: { mode, draft, side = 0, rivalName, rivalIsAi = false, online = false, pickSec?, revealSec?,
 *         rivalPicks? (sin conexión: las de la IA, ya decididas),
 *         onPick(i, bit, { auto }) (cada elección mía, también las automáticas), onQuit(), onReady(resolved) }
 *         now() (segundos; online: la hora del servidor, para que el reloj no dependa del dispositivo) y startAt (segundos
 *         de ese mismo reloj: cuándo empieza la primera pareja; online: la creación de la sala, igual para los dos).
 * setRival(picks): elecciones del rival vistas hasta ahora (lista u objeto {'0':1,…}); con 4 + 4 se enseña «¡Tu mazo!».
 */
export function createDraftView(ctx, opts = {}) {
  const { mode = 'classic', draft, side = 0, rivalIsAi = false, online = false } = opts;
  const content = ctx.content;
  const cfg = draftConfig(content);
  const level = cfg.level;
  const pickSec = Math.max(1, Number(opts.pickSec) || cfg.pickSec);
  const revealSec = Math.max(1, Number(opts.revealSec) || cfg.revealSec);
  const rivalName = typeof opts.rivalName === 'string' && opts.rivalName.trim() ? opts.rivalName.trim() : 'tu rival';
  const defOf = (id) => content.cardsById?.[id] || null;
  const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
  const nowSec = typeof opts.now === 'function' ? () => Number(opts.now()) || 0 : localNowSec;
  // Con startAt los dos relojes van a la par; quien llega tarde tiene, como poco, 5 s para su primera pareja.
  const t0 = nowSec();
  const flowStart = Number.isFinite(opts.startAt) ? Math.min(t0 + 3, Math.max(Number(opts.startAt), t0 - Math.max(0, pickSec - 5))) : t0;
  const flow = createDraftFlow({ draft, side, pickSec, now: flowStart });
  if (opts.rivalPicks) flow.setRival(opts.rivalPicks);

  let destroyed = false;
  let detail = null;          // ficha «Ver carta» abierta
  let lockUntil = 0;          // durante la transición entre parejas no se puede pulsar
  let shownIndex = -1;        // pareja pintada
  let shownPhase = '';
  let lastTickSec = null;
  let resolved = null;
  let readySent = false;
  let revealEnds = 0;
  let timer = 0;
  let timeoutNoteUntil = 0;   // hasta cuándo se enseña «¡Tiempo! Se ha elegido una carta por ti.» en la pareja siguiente (o en «¡Tu mazo!»)
  let detailTimer = null;     // online: reloj dentro de la ficha «Ver carta»

  const el = h(`div.dv.dv-${mode}${online ? '.dv-online' : '.dv-local'}`, { dataset: { draftMode: mode } });
  const head = h('header.dv-head', {},
    h('h1.dv-title', {}, DRAFT_TEXT.header(mode)),
    h('span.chip.dv-chip', {}, DRAFT_TEXT.noTrophies),
    h('button.btn.btn-small.btn-blue.dv-quit', { onclick: () => askQuit() }, DRAFT_TEXT.quit));
  const body = h('div.dv-body');
  el.append(head, body);

  // ---------- piezas que se actualizan sin repintar ----------
  const timerNum = h('span.dv-timer-num', { 'aria-live': 'off' }, String(Math.ceil(pickSec)));
  const timerFill = h('div.dv-timer-fill');
  const timerEl = h('div.dv-timer', { role: 'timer', 'aria-label': 'Tiempo para elegir' }, timerNum, h('div.dv-timer-bar', {}, timerFill));
  const rivalEl = h('div.dv-rival');
  const deckStrip = h('div.dv-strip');

  function slotTile(id, { gift = false, empty = false } = {}) {
    const def = id ? defOf(id) : null;
    if (!def) return h(`div.dv-slot.is-empty${gift ? '.is-gift' : ''}`, { 'aria-label': gift ? 'Carta que te dejará tu rival' : 'Hueco libre' }, h('span', {}, gift ? '🎁' : empty ? '?' : ''));
    return h(`div.dv-slot.r-${def.rarity || 'common'}`, { dataset: { cardId: def.id }, title: def.name, 'aria-label': `${def.name}, coste ${def.cost}` },
      imgWithFallback(def.art, { emoji: def.emoji || CATEGORY_ICON[def.category] || '🃏', color: def.color || '#5b6ee1', className: 'dv-slot-art', alt: def.name }),
      h('span.dv-slot-cost', {}, String(def.cost ?? '?')));
  }
  function renderStrip() {
    const st = flow.state();
    clear(deckStrip);
    deckStrip.append(h('div.dv-strip-label', {}, DRAFT_TEXT.yourDeck));
    const row = h('div.dv-strip-row');
    for (let i = 0; i < DRAFT_PAIRS; i++) {
      const bit = st.picks[i];
      row.append(bit === 0 || bit === 1 ? slotTile(draft.pairs[side][i].cards[bit]) : slotTile(null, { empty: true }));
    }
    for (let i = 0; i < DRAFT_PAIRS; i++) row.append(slotTile(null, { gift: true }));
    deckStrip.append(row);
  }
  function renderRival() {
    const st = flow.state();
    clear(rivalEl);
    if (rivalIsAi) rivalEl.append(h('span.dv-rival-text', {}, DRAFT_TEXT.aiReady));
    else rivalEl.append(h('span.dv-rival-text', {}, DRAFT_TEXT.rivalProgress(rivalName, st.rivalCount)));
    rivalEl.dataset.count = String(st.rivalCount);
  }

  function viewCard(id) {
    if (destroyed || !defOf(id)) return;
    try { detail?.close?.(); } catch { /* nada */ }
    play('click');
    // Sin conexión nadie espera: el reloj se para mientras se lee la ficha. Online no se para.
    if (!online) flow.pause(nowSec());
    const mine = openCardDetail(ctx, id, { readOnly: true, level, onClose: () => { if (detail === mine) { detail = null; detailTimer = null; } if (!online) flow.resume(nowSec()); } });
    detail = mine;
    detailTimer = null;
    if (!mine && !online) flow.resume(nowSec());
    // Online el reloj sigue corriendo y la ficha tapa el temporizador: se enseña dentro de la ficha lo que queda para elegir.
    if (mine && online && flow.state().phase === 'pick') {
      const host = mine.el?.querySelector?.('.cd')?.parentElement || null;
      if (host) {
        detailTimer = h('div.dv-detail-timer', { role: 'timer', 'aria-label': 'Tiempo para elegir' }, '');
        host.insertBefore(detailTimer, host.firstChild);
        updateTimer();
      }
    }
  }
  function closeDetail() { const d = detail; detail = null; detailTimer = null; try { d?.close?.(); } catch { /* nada */ } if (!online) flow.resume(nowSec()); }

  function option(pair, bit, i) {
    const def = defOf(pair.cards[bit]);
    const card = renderCard(def, { level, owned: true, size: 'm', tilt: false, onClick: () => viewCard(def?.id), className: 'dv-card' });
    return h('div.dv-option', { dataset: { bit: String(bit), cardId: def?.id || '' } },
      card,
      h('div.dv-meta', {}, h('span.dv-meta-cost', {}, `⚡ ${def?.cost ?? '?'}`), h('span.dv-meta-type', {}, typeLabel(def))),
      h('div.dv-actions', {},
        h('button.btn.btn-small.btn-blue.dv-view', { onclick: () => viewCard(def?.id) }, DRAFT_TEXT.view),
        h('button.btn.btn-primary.dv-mine', { dataset: { pick: String(bit) }, onclick: () => choose(i, bit) }, DRAFT_TEXT.mine)),
      h('div.dv-tag', { 'aria-hidden': 'true' }));
  }

  function renderPick() {
    const st = flow.state();
    const i = st.index;
    const pair = draft.pairs[side][i];
    shownIndex = i; shownPhase = 'pick';
    clear(body);
    body.className = 'dv-body dv-pick';
    body.append(
      h('div.dv-status', {},
        h('div.dv-count', {}, h('b.dv-pairof', {}, DRAFT_TEXT.pairOf(i)), h('span.chip.dv-slot-chip', {}, DRAFT_SLOT_LABEL[pair.slot] || '')),
        timerEl),
      h('p.dv-prompt', {}, rivalIsAi ? DRAFT_TEXT.promptAi : DRAFT_TEXT.prompt(rivalName), i === 0 ? h('small.dv-hint', {}, ` ${DRAFT_TEXT.firstHint}`) : null,
        nowSec() < timeoutNoteUntil ? h('small.dv-hint.dv-timeout', { role: 'status' }, ` ${DRAFT_TEXT.timeout}`) : null),
      h('div.dv-pair', { dataset: { pair: String(i), slot: pair.slot } }, option(pair, 0, i), h('div.dv-or', { 'aria-hidden': 'true' }, 'o'), option(pair, 1, i)),
      h('div.dv-foot', {}, deckStrip, rivalEl));
    renderStrip(); renderRival();
    updateTimer();
  }

  /** Aviso de «se acabó el tiempo» para las pantallas que siguen a la última pareja ([] si no toca: nunca un hijo null). */
  const timeoutNote = (sel) => (nowSec() < timeoutNoteUntil ? [h(sel, { role: 'status' }, DRAFT_TEXT.timeout)] : []);

  function renderWaiting() {
    shownPhase = 'waiting';
    clear(body);
    body.className = 'dv-body dv-waiting';
    const st = flow.state();
    body.append(
      h('div.dv-wait', {}, h('div.dv-wait-spin', { 'aria-hidden': 'true' }, '🃏'),
        h('h2.dv-wait-text', {}, DRAFT_TEXT.waiting(rivalName, st.rivalCount)),
        ...timeoutNote('p.dv-timeout.dv-timeout-reveal')),
      h('div.dv-foot', {}, deckStrip, rivalEl));
    renderStrip(); renderRival();
  }

  function revealRow(title, items, cls) {
    return h(`section.dv-row.${cls}`, {}, h('h3.dv-row-title', {}, title),
      h('div.dv-row-cards', {}, items.map((o) => renderCard(defOf(o.id), { level, owned: true, size: 's', tilt: false, onClick: () => viewCard(o.id), className: 'dv-deck-card' }))));
  }
  let readyBtn = null; let countEl = null;
  function renderReveal() {
    shownPhase = 'reveal';
    closeDetail();
    const st = flow.state();
    const mine = st.picks; const theirs = st.rival;
    resolved = resolveDraft(draft, side === 0 ? mine : theirs, side === 0 ? theirs : mine);
    const origin = resolved.origin[side];
    const sum = deckSummary(content, resolved.decks[side], mode);
    clear(body);
    body.className = 'dv-body dv-reveal';
    head.querySelector('.dv-quit')?.classList.toggle('dv-quit-reveal', true);
    readyBtn = h('button.btn.btn-primary.btn-big.dv-ready', { onclick: () => ready() }, online ? DRAFT_TEXT.ready : (DRAFT_TEXT.go[mode] || DRAFT_TEXT.go.classic));
    countEl = online ? h('div.dv-countdown', {}, DRAFT_TEXT.startsIn(revealSec)) : null;
    body.append(
      h('h2.dv-deck-title', {}, DRAFT_TEXT.deckTitle),
      ...timeoutNote('p.dv-timeout.dv-timeout-reveal'),
      h('div.dv-rows', {},
        revealRow(DRAFT_TEXT.picked, origin.filter((o) => o.from === 'pick'), 'dv-row-pick'),
        revealRow(rivalIsAi ? DRAFT_TEXT.giftedAi : DRAFT_TEXT.gifted(rivalName), origin.filter((o) => o.from === 'gift'), 'dv-row-gift')),
      h('div.dv-summary', {}, h('span.chip.dv-avg', {}, DRAFT_TEXT.avgCost(sum.avgCost)), h('span.chip.dv-levels', {}, DRAFT_TEXT.levels[mode] || DRAFT_TEXT.levels.classic)),
      h('div.dv-go', {}, countEl, readyBtn));
    revealEnds = nowSec() + revealSec;
    play('reveal');
  }
  function ready() {
    if (readySent || destroyed || !resolved) return;
    readySent = true;
    flow.finish();
    closeDetail();
    if (readyBtn) readyBtn.disabled = true;
    play('deploy');
    try { opts.onReady?.(resolved); } catch (e) { console.warn('[draft] onReady', e); }
  }

  function afterPick(i, bit, auto) {
    lockUntil = nowSec() + TRANSITION_SEC;
    // La carta elegida y la que se lleva el rival se marcan un momento.
    const pairEl = body.querySelector('.dv-pair');
    if (pairEl && shownIndex === i) {
      for (const o of pairEl.querySelectorAll('.dv-option')) {
        const mineBit = o.dataset.bit === String(bit);
        o.classList.add(mineBit ? 'is-mine' : 'is-rival');
        const tag = o.querySelector('.dv-tag');
        if (tag) tag.textContent = mineBit ? '✔ ¡Para ti!' : (rivalIsAi ? DRAFT_TEXT.forAi : DRAFT_TEXT.forRival(rivalName));
        for (const b of o.querySelectorAll('button')) b.disabled = true;
      }
    }
    renderStrip();
    play(auto ? 'error' : 'deploy');
    try { opts.onPick?.(i, bit, { auto: !!auto }); } catch (e) { console.warn('[draft] onPick', e); }
  }
  function choose(i, bit) {
    if (destroyed || nowSec() < lockUntil) return;
    // El plazo de la pareja siguiente empieza cuando termina la transición.
    if (!flow.pick(i, bit, nowSec() + TRANSITION_SEC)) return;
    afterPick(i, bit, false);
  }

  function updateTimer() {
    const st = flow.state();
    if (st.phase !== 'pick') return;
    const left = Math.min(pickSec, st.left(nowSec()));
    const secs = Math.ceil(left - 1e-6);
    if (timerNum.textContent !== String(secs)) timerNum.textContent = String(secs);
    timerFill.style.width = `${Math.max(0, Math.min(100, (left / pickSec) * 100))}%`;
    const low = left <= 5;
    if (detailTimer) {
      const txt = DRAFT_TEXT.detailTimer(secs);
      if (detailTimer.textContent !== txt) detailTimer.textContent = txt;
      detailTimer.classList.toggle('is-low', low);
    }
    timerEl.classList.toggle('is-low', low);
    timerEl.classList.toggle('is-paused', st.paused);
    if (low && !st.paused && secs !== lastTickSec && secs > 0 && nowSec() >= lockUntil) { lastTickSec = secs; play('tick'); }
    if (!low) lastTickSec = null;
  }

  function frame() {
    if (destroyed) return;
    const t = nowSec();
    const before = flow.state();
    if (before.phase === 'pick' && t >= lockUntil) {
      const r = flow.tick(t);
      if (r.timedOut != null) {
        closeDetail();
        const bit = flow.state().picks[r.timedOut];
        // El aviso va DENTRO de la pantalla (junto a la frase de la pareja siguiente): un aviso flotante taparía el contador
        // «Pareja 3 de 4» y el reloj.
        // Si era la última pareja, el aviso sale igual dentro de la pantalla siguiente («Esperando…» o «¡Tu mazo!», bajo el
        // título): un aviso flotante taparía el título «¡Tu mazo!».
        timeoutNoteUntil = t + TIMEOUT_NOTE_SEC + (flow.state().phase === 'pick' ? 0 : TRANSITION_SEC);
        afterPick(r.timedOut, bit, true);
      }
    }
    const st = flow.state();
    if (t >= lockUntil) {
      if (st.phase === 'pick' && (shownPhase !== 'pick' || shownIndex !== st.index)) renderPick();
      else if (st.phase === 'waiting' && shownPhase !== 'waiting') renderWaiting();
      else if (st.phase === 'reveal' && shownPhase !== 'reveal') renderReveal();
    }
    if (st.phase === 'pick') updateTimer();
    if (timeoutNoteUntil && t >= timeoutNoteUntil) { timeoutNoteUntil = 0; for (const n of body.querySelectorAll('.dv-timeout')) n.remove(); }
    if (shownPhase === 'reveal' && online && !readySent && countEl) {
      const left = revealEnds - t;
      const txt = DRAFT_TEXT.startsIn(left);
      if (countEl.textContent !== txt) countEl.textContent = txt;
      if (left <= 0) ready();
    }
  }

  async function askQuit() {
    if (destroyed || readySent) return;
    play('click');
    let ok = false;
    try { ok = await ctx.ui.modal.confirm(DRAFT_TEXT.quitTitle, online ? DRAFT_TEXT.quitOnline : DRAFT_TEXT.quitLocal, { peligro: true, okLabel: 'Salir', cancelLabel: 'Seguir eligiendo' }); } catch { ok = false; }
    if (!ok || destroyed || readySent) return;
    try { opts.onQuit?.(); } catch (e) { console.warn('[draft] onQuit', e); }
  }

  renderPick();
  timer = setInterval(frame, 100);

  return {
    el, flow,
    setRival(picks) {
      if (destroyed) return;
      flow.setRival(picks);
      if (shownPhase === 'waiting') { const t = body.querySelector('.dv-wait-text'); if (t) t.textContent = DRAFT_TEXT.waiting(rivalName, flow.state().rivalCount); }
      renderRival();
    },
    state: () => ({ ...flow.state(), shownPhase, resolved, readySent }),
    /** «¡A luchar!» no llegó a empezar la batalla (p. ej. se cerró el calentamiento de Touchdown): se puede volver a pulsar. */
    allowReadyAgain() { if (destroyed) return; readySent = false; if (readyBtn) readyBtn.disabled = false; },
    /** Para pruebas: avanza el dibujo sin esperar al intervalo. */
    refresh: () => frame(),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(timer);
      const d = detail; detail = null;
      try { d?.close?.(); } catch { /* nada */ }
    },
  };
}
