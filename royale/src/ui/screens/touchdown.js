// 3.0 Touchdown Royale: pantalla de presentación del modo (TOUCHDOWN_SPEC.md §8.1).
//   1. Portada: key art, «TOUCHDOWN ROYALE» y el estadio elegido.
//   2. Barra de trofeos Touchdown: progreso al siguiente estadio y fila de emblemas (bloqueados en gris con su umbral).
//   3. «¡JUGAR TOUCHDOWN!» (partido por trofeos: la IA mejora con tus trofeos) y «Partido amistoso» (Fácil/Normal/Difícil, sin trofeos).
//   4. Estadísticas: victorias, derrotas, % de victorias, racha (mejor racha), touchdowns anotados, más touchdowns en un partido.
//   5. Selector de estadio (solo cambia cómo se ve el campo).
//   6. Pestañas: Camino (camino de estadios), Misiones (diarias/semanales/hitos + Pizarra del entrenador), Logros, Cofres.
//   7. Primera visita: «¿Cómo se juega?» con 3 pasos (imágenes sin texto, textos en HTML).
// Las matemáticas nunca interrumpen el combate, pero están antes y después de cada partido: Calentamiento del entrenador
// (antes de jugar: +1 de energía inicial por acierto), Ronda de premio (resultados: más oro), cofres con reto y la Pizarra.
// Contador «Multiplicaciones acertadas» (save.touchdown.mathCorrect) junto a las estadísticas.
// Ronda de premio pendiente (p. ej. se recargó en los resultados antes de jugarla): se ofrece aquí, encima de las estadísticas.
// params: { tab?: 'road'|'missions'|'achievements'|'chests' }
import { clear } from '../dom.js';
import { h, imgWithFallback, sfx, dot } from '../components/shell.js';
import { rewardPills, showRewardModal, progressBar, blockIfChestsFull, burst } from './missions.js';
import { DIFFICULTIES, getLockInfo, modeLockState } from './play.js';
import { openChestModal, chestStatusEl, startChestTicker } from './chests.js';
import { showStadiumReveal } from './touchdownResults.js';
import { startTouchdownMatch, runPrizeRound } from './touchdownMath.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';
import { tdMathConfig, prizeLabel, prizeMultiplier, tablesText, stadiumTables } from '../../progression/touchdownMath.js';

export const TD_TABS = [
  { id: 'road', label: 'Camino', icon: '🛤️' },
  { id: 'missions', label: 'Misiones', icon: '📋' },
  { id: 'achievements', label: 'Logros', icon: '🏅' },
  { id: 'chests', label: 'Cofres', icon: '🎁' },
];
const TAB_IDS = TD_TABS.map((t) => t.id);
const fmtN = (n) => (Number(n) || 0).toLocaleString('es-ES');
const n0 = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Tiras de estadísticas (puras): [{ id, label, value }]. */
export function statsStrip(stats = {}) {
  const wins = n0(stats.wins); const losses = n0(stats.losses);
  const rate = Number.isFinite(stats.winRate) ? Math.round(stats.winRate) : (wins + losses + n0(stats.draws) ? Math.round((wins / (wins + losses + n0(stats.draws))) * 100) : 0);
  return [
    { id: 'wins', label: 'Victorias', value: fmtN(wins) },
    { id: 'losses', label: 'Derrotas', value: fmtN(losses) },
    { id: 'winRate', label: '% de victorias', value: `${rate} %` },
    { id: 'streak', label: 'Racha', value: `${n0(stats.winStreak)}`, sub: `Mejor racha: ${n0(stats.bestWinStreak)}` },
    { id: 'record', label: 'Touchdowns anotados', value: fmtN(stats.touchdownsScored) },
    { id: 'most', label: 'Más touchdowns en un partido', value: fmtN(stats.mostTouchdownsInMatch) },
  ];
}

/** Progreso hacia el siguiente estadio (puro): { from, to, pct, label, next }. */
export function stadiumProgress(stadiums = [], trophies = 0) {
  const list = stadiums.slice().sort((a, b) => (a.trophies || 0) - (b.trophies || 0));
  const t = n0(trophies);
  let cur = list[0] || null;
  for (const s of list) if (t >= (s.trophies || 0)) cur = s;
  const next = list.find((s) => (s.trophies || 0) > t) || null;
  const from = cur?.trophies || 0; const to = next?.trophies || from;
  const pct = next && to > from ? Math.max(0, Math.min(1, (t - from) / (to - from))) : 1;
  return { current: cur, next, from, to, pct, label: next ? `${fmtN(t)} / ${fmtN(to)}` : `${fmtN(t)} · ¡Todos los estadios!` };
}

/** «5 h», «2 d», «20 min» (cuánto falta para las misiones nuevas). */
export function resetText(ms) {
  const m = Math.max(1, Math.ceil((Number(ms) || 0) / 60000));
  if (m >= 1440) return `${Math.floor(m / 1440)} d`;
  if (m >= 60) return `${Math.floor(m / 60)} h`;
  return `${m} min`;
}

/** Estado de bloqueo del modo (práctica del tutorial, nivel…) usando las mismas reglas que la pantalla de Modos. */
function lockOf(ctx) {
  const mode = ctx.content.modesById?.touchdown || (ctx.content.modes || []).find((m) => m.handler === 'touchdown');
  return mode ? modeLockState(mode, getLockInfo(ctx)) : { locked: false };
}

// ------------------------------------------------------------------ estado de la pantalla
let rootEl = null;
let offs = [];
let tab = 'road';
let stopTicker = null;
let introShownThisVisit = false;
let introModal = null;   // la introducción se cierra si se sale de la pantalla (no tapa la siguiente)

const tdApi = (ctx) => ctx.touchdown;
const safe = (fn, d) => { try { const v = fn(); return v ?? d; } catch { return d; } };

function rerender(ctx) { if (rootEl && !(ctx.ui.modal?.count)) render(ctx); }

// ------------------------------------------------------------------ introducción
export function openIntro(ctx, { onClose } = {}) {
  const intro = ctx.content.touchdown?.ui?.intro || [];
  const steps = intro.length ? intro : [
    { image: 'assets/touchdown/stadiums/td_estadio_real/diorama.webp', title: 'Despliega', text: 'Despliega tropas en tu mitad del campo.' },
    { image: 'assets/touchdown/ball.webp', title: 'Avanzan solas', text: 'Tus tropas avanzan solas hacia la zona de anotación rival.' },
    { image: 'assets/touchdown/td_burst.webp', title: '¡Anota!', text: '¡Cruza la línea y anota! Gana quien marque 3 touchdowns.' },
  ];
  const body = h('div.td-intro', {},
    h('div.td-intro-steps', {}, steps.map((s, i) => h('div.td-intro-step', { style: { animationDelay: `${i * 120}ms` } },
      h('div.td-intro-num', {}, String(i + 1)),
      imgWithFallback(s.image, { emoji: ['🧙', '🏃', '🏈'][i] || '🏈', color: '#2e7d32', className: 'td-intro-img', alt: '' }),
      h('b.td-intro-title', {}, s.title || ''),
      h('p.td-intro-text', {}, s.text || '')))),
    h('ul.td-intro-rules', {},
      h('li', {}, '⏱️ 3 minutos. Si hay empate: ¡muerte súbita! El próximo touchdown gana.'),
      h('li', {}, '🃏 Cada carta hace lo mismo de siempre. No hay torres: ¡defiende tu zona!'),
      h('li.td-intro-math', {}, '📋 Antes de cada partido, Calentamiento del entrenador: 3 multiplicaciones. ¡Cada acierto te da +1 de energía al empezar! (Puedes saltarlo.)'),
      h('li.td-intro-math', {}, '💰 Al terminar, Ronda de premio: 3 multiplicaciones. ¡Si las aciertas todas, ganas el doble de monedas!'),
      h('li', {}, '🧮 Durante el partido no hay preguntas: ¡solo a jugar!')));
  sfx(ctx, 'whoosh');
  return ctx.ui.modal.open({ title: '¿Cómo se juega?', content: body, className: 'modal-wide.td-intro-modal',
    onClose: () => { try { tdApi(ctx)?.markIntroSeen?.(); } catch { /* nada */ } onClose?.(); },
    actions: [{ label: '¡A jugar!', primary: true, className: 'btn-big' }] });
}

// ------------------------------------------------------------------ jugar
function guardLock(ctx) {
  const lock = lockOf(ctx);
  if (!lock.locked) return false;
  sfx(ctx, 'error');
  ctx.ui.toast.show(lock.reason, { icon: '🔒', type: 'warn', duration: 3200 });
  return true;
}
function playRanked(ctx) {
  if (guardLock(ctx)) return;
  sfx(ctx, 'tap');
  // Calentamiento del entrenador (3 multiplicaciones o «Saltar») y al combate.
  startTouchdownMatch(ctx, {}, { stadiumId: safe(() => tdApi(ctx)?.currentStadium?.()?.id, null) });
}
// draft: «Touchdown con Elección» (design/draft §2.1): misma ventana (dificultad), pero antes del partido se eligen las cartas.
function openFriendly(ctx, { draft = false } = {}) {
  if (guardLock(ctx)) return;
  let diff = (() => { const d = ctx.store.get()?.settings?.tdFriendlyDifficulty; return DIFFICULTIES.some((x) => x.id === d) ? d : 'normal'; })();
  const seg = h('div.seg.diff-seg.td-diff-seg', { role: 'radiogroup', 'aria-label': 'Dificultad del rival' });
  const draw = () => {
    clear(seg);
    for (const d of DIFFICULTIES) seg.append(h(`button.diff-${d.id}${d.id === diff ? '.active' : ''}`, { role: 'radio', 'aria-checked': String(d.id === diff), dataset: { diff: d.id },
      onclick: () => { sfx(ctx, 'tap'); diff = d.id; draw(); } }, `${d.emoji} ${d.label}`));
  };
  draw();
  const body = h('div.td-friendly', {},
    h('p', {}, draft ? DRAFT_TEXT.tdLine : '🤝 Un partido para practicar contra la IA. No cambia tus trofeos Touchdown ni cuenta para misiones.'),
    h('h3.setup-label', {}, '¿Qué rival quieres?'), seg);
  ctx.ui.modal.open({ title: draft ? DRAFT_TEXT.tdTitle : 'Partido amistoso', content: body, className: `td-friendly-modal${draft ? '.td-draft-modal' : ''}`,
    actions: [{ label: 'Volver' }, { label: draft ? DRAFT_TEXT.start : '🏈 ¡A jugar!', primary: true, className: 'btn-big', onClick: () => {
      try { ctx.store.update((s) => { s.settings ||= {}; s.settings.tdFriendlyDifficulty = diff; }); } catch { /* nada */ }
      sfx(ctx, 'tap');
      // El amistoso se juega en el estadio elegido (el mismo que muestra la portada). Antes, el calentamiento.
      const stadiumId = safe(() => tdApi(ctx)?.currentStadium?.()?.id, null);
      if (draft) { ctx.router.go('draft', { mode: 'touchdown', difficulty: diff, ...(stadiumId ? { stadiumId } : {}) }); return; }
      setTimeout(() => startTouchdownMatch(ctx, { practice: true, difficulty: diff, ...(stadiumId ? { stadiumId } : {}) }, { stadiumId }), 30);
    } }] });
}

// ------------------------------------------------------------------ bloques
function hero(ctx, sd) {
  const td = ctx.content.touchdown || {};
  return h('section.td-hero', { style: { '--sc': sd?.theme?.primary || '#2e7d32' } },
    imgWithFallback(td.mode?.banner || 'assets/touchdown/key_art.webp', { emoji: '🏈', color: '#1b5e20', className: 'td-hero-img', alt: 'Touchdown Royale' }),
    h('div.td-hero-shade'),
    h('div.td-hero-crowd', { 'aria-hidden': 'true' }),
    h('div.td-hero-text', {},
      h('h1.td-hero-title', {}, 'TOUCHDOWN ROYALE'),
      sd ? h('div.td-hero-stadium', {}, imgWithFallback(sd.diorama, { emoji: sd.emoji || '🏟️', color: sd.theme?.primary || '#2e7d32', className: 'td-hero-emblem', alt: '' }), h('span', {}, sd.name)) : null));
}

function trophyBar(ctx, stadiums, trophies) {
  const pr = stadiumProgress(stadiums, trophies);
  return h('section.td-trophybar', {},
    h('div.td-tro-row', {},
      h('span.td-tro-val', { dataset: { tdTrophies: String(trophies) } }, '🏆 ', h('b', {}, fmtN(trophies))),
      h('span.td-tro-lbl', {}, 'trofeos Touchdown'),
      pr.next ? h('span.td-tro-next', {}, `Siguiente: ${pr.next.name}`) : h('span.td-tro-next', {}, '¡Todos los estadios!')),
    h('div.progress.td-tro-progress', {}, h('div.progress-fill', { style: { '--p': String(pr.pct) } }), h('span.progress-label', {}, pr.label)),
    h('div.td-emblems', {}, stadiums.map((s) => h(`div.td-emblem${s.unlocked ? '' : '.is-locked'}${s.selected ? '.is-selected' : ''}`, { title: s.unlocked ? s.name : `${s.name}: ${fmtN(s.trophies)} trofeos` },
      imgWithFallback(s.diorama, { emoji: s.emoji || '🏟️', color: s.theme?.primary || '#2e7d32', className: 'td-emblem-img', alt: s.name }),
      h('span.td-emblem-lbl', {}, s.unlocked ? s.name.replace(/^Estadio\s+/, '') : `🔒 ${fmtN(s.trophies)}`)))));
}

function playBlock(ctx) {
  const lock = lockOf(ctx);
  const diff = safe(() => tdApi(ctx).difficulty(), null);
  const pending = safe(() => tdApi(ctx).isPending(), false) && ctx.router.current === 'touchdown';
  return h('section.td-play', {},
    h(`button.btn.btn-primary.btn-big.td-play-btn${lock.locked ? '.is-locked' : ''}`, { disabled: pending ? true : null, dataset: { tdPlay: 'ranked' }, onclick: () => playRanked(ctx) },
      h('span.td-play-text', {}, lock.locked ? `🔒 ${ctx.content.touchdown?.ui?.playButton || '¡JUGAR TOUCHDOWN!'}` : (ctx.content.touchdown?.ui?.playButton || '¡JUGAR TOUCHDOWN!')),
      h('span.td-play-sub', {}, lock.locked ? lock.short || lock.reason : `🤖 Rival IA · ${diff?.name || 'Normal'} · ¡Mejora con tus trofeos!`)),
    h('div.td-play-row', {},
      h('button.btn.btn-blue.td-friendly-btn', { dataset: { tdPlay: 'friendly' }, onclick: () => openFriendly(ctx) }, '🤝 Partido amistoso'),
      (ctx.router.has?.('draft') ?? false) && ctx.content.draft ? h('button.btn.btn-blue.td-draft-btn', { dataset: { tdPlay: 'draft' }, onclick: () => openFriendly(ctx, { draft: true }) }, DRAFT_TEXT.tdButton) : null,
      h('button.btn.btn-blue.td-howto-btn', { onclick: () => openIntro(ctx) }, '❓ ¿Cómo se juega?'),
      h('button.btn.btn-blue.td-cosmetics-btn', { onclick: () => { sfx(ctx, 'tap'); ctx.router.go('customize', { tab: 'tdScoreEffect' }); } }, '🎨 Cosméticos')));
}

/** Ronda de premio que quedó sin jugar (recarga en los resultados): se puede jugar o cobrar aquí. El oro base ya se dio. */
let prizeBusy = false;
function pendingPrizeBlock(ctx) {
  const pr = safe(() => tdApi(ctx).prizeRound(), null);
  if (!pr?.key) return null;
  const content = ctx.content;
  const cfg = tdMathConfig(content).prizeRound;
  const tables = safe(() => tdApi(ctx).mathTables(pr.stadiumId), null) || stadiumTables(content, pr.stadiumId);
  const done = (r) => {
    prizeBusy = false;
    if (r) {
      const msg = r.correct == null ? `Monedas cobradas: 💰 ${fmtN(r.total)}`
        : r.mult > 1 ? `¡${r.correct} de ${cfg.questions}! ${prizeLabel(r.mult)} · Monedas del partido: 💰 ${fmtN(r.total)}`
          : `¡Buen intento! Monedas del partido: 💰 ${fmtN(r.total)}`;
      if (r.bonus > 0) sfx(ctx, 'coin');
      try { ctx.ui.toast.show(msg, { icon: '💰', type: r.bonus > 0 ? 'reward' : 'info', duration: 2600 }); } catch { /* nada */ }
    }
    rerender(ctx);
  };
  const rows = [];
  for (let n = cfg.questions; n >= 1; n--) rows.push(h('li', {}, h('b', {}, `${n} acierto${n === 1 ? '' : 's'}:`), ` ${prizeLabel(prizeMultiplier(n, content))}`));
  return h('section.td-prize.td-prize-pending', { dataset: { prizeKey: pr.key } },
    h('div.td-prize-title', {}, '💰 ¡Tienes una ronda de premio!'),
    h('p.td-prize-text', {}, `Del último partido. Responde ${cfg.questions} multiplicaciones (tablas del ${tablesText(tables)}) y gana más monedas.`),
    h('ul.td-prize-table', {}, rows),
    h('div.td-prize-total', {}, 'Monedas del partido: ', h('b', {}, `💰 ${fmtN(pr.baseGold)}`)),
    h('div.td-prize-btns', {},
      h('button.btn.btn-primary.td-prize-play', { onclick: async () => {
        if (prizeBusy) return;
        prizeBusy = true; sfx(ctx, 'tap');
        let r = null;
        try { r = await runPrizeRound(ctx, { key: pr.key, stadiumId: pr.stadiumId }); } catch (e) { console.warn('[touchdown] ronda', e); }
        done(r);
      } }, '🧮 ¡Jugar la ronda!'),
      h('button.btn.btn-blue.btn-small.td-prize-skip', { onclick: () => {
        if (prizeBusy) return;
        prizeBusy = true; sfx(ctx, 'tap');
        done(safe(() => tdApi(ctx).claimPrizeRound(pr.key, null), null));
      } }, 'Cobrar sin jugar')));
}

function statsBlock(ctx) {
  const stats = safe(() => tdApi(ctx).stats(), {}) || {};
  const items = statsStrip(stats);
  const top = stats.topCard ? ctx.content.cardsById?.[stats.topCard.cardId] : null;
  const hist = (safe(() => tdApi(ctx).history(), []) || []).slice(0, 5);
  const mathN = safe(() => tdApi(ctx).mathCorrect(), 0) || 0;
  return h('section.td-stats', {},
    h('div.td-mathcount', { dataset: { tdMath: String(mathN) } },
      h('span.td-mathcount-ic', { 'aria-hidden': 'true' }, '🧮'),
      h('span.td-mathcount-txt', {}, 'Multiplicaciones acertadas: ', h('b', {}, fmtN(mathN))),
      h('small.td-mathcount-sub', {}, 'Calentamientos, rondas de premio y cofres')),
    h('div.td-stats-grid', {}, items.map((it) => h(`div.td-stat.is-${it.id}`, {}, h('b.td-stat-val', {}, it.value), h('span.td-stat-lbl', {}, it.label), it.sub ? h('small.td-stat-sub', {}, it.sub) : null))),
    (top || hist.length) ? h('div.td-stats-extra', {},
      top ? h('div.td-topcard', {}, imgWithFallback(top.art, { emoji: top.emoji || '🃏', color: top.color || '#3a8dff', className: 'td-topcard-img' }), h('span', {}, `Tu mejor anotador: ${top.name} (${stats.topCard.count})`)) : null,
      hist.length ? h('div.td-history', { 'aria-label': 'Últimos partidos' }, hist.map((m) => h(`span.td-hist.is-${m.result}`, { title: `${m.result === 'win' ? 'Victoria' : m.result === 'lose' ? 'Derrota' : 'Empate'} ${m.score?.[0] ?? 0} - ${m.score?.[1] ?? 0}` },
        `${m.score?.[0] ?? 0}-${m.score?.[1] ?? 0}`))) : null) : null);
}

function stadiumPicker(ctx, stadiums) {
  return h('section.td-picker', {},
    h('h2.td-sec-title', {}, '🏟️ Estadios', h('small', {}, ' Elige dónde jugar (solo cambia cómo se ve)')),
    h('div.td-picker-row', {}, stadiums.map((s) => h(`button.td-stadium${s.unlocked ? '' : '.is-locked'}${s.selected ? '.is-selected' : ''}`, {
      dataset: { stadium: s.id }, 'aria-pressed': s.selected ? 'true' : 'false', 'aria-label': s.unlocked ? `${s.name}${s.selected ? ' (elegido)' : ''}` : `${s.name}: se desbloquea con ${s.trophies} trofeos Touchdown`,
      style: { '--sc': s.theme?.primary || '#2e7d32' },
      onclick: () => {
        if (!s.unlocked) { sfx(ctx, 'error'); ctx.ui.toast.show(`Consigue ${fmtN(s.trophies)} trofeos Touchdown para jugar en el ${s.name}.`, { icon: '🔒', type: 'warn' }); return; }
        sfx(ctx, 'tap');
        tdApi(ctx).selectStadium(s.id);
        render(ctx);
      } },
    imgWithFallback(s.banner, { emoji: s.emoji || '🏟️', color: s.theme?.primary || '#2e7d32', className: 'td-stadium-img', alt: s.name }),
    h('span.td-stadium-name', {}, s.name),
    s.unlocked ? (s.selected ? h('span.td-stadium-tag', {}, '✓ Elegido') : null) : h('span.td-stadium-lock', {}, `🔒 ${fmtN(s.trophies)} 🏆`)))));
}

// ---------- Pestaña Camino ----------
function roadTab(ctx) {
  const rs = safe(() => tdApi(ctx).roadState(), { steps: [] });
  const td = ctx.content.touchdown || {};
  const best = safe(() => tdApi(ctx).bestTrophies(), 0);
  const stadiumAt = (t) => (td.stadiums || []).find((s) => (s.trophies || 0) === t && t > 0);
  const claimAll = rs.claimableCount > 1 ? h('button.btn.btn-green.td-claimall', { onclick: () => {
    const sum = tdApi(ctx).claimAllRoad();
    if (!sum?.steps?.length) { sfx(ctx, 'error'); return; }
    showRewardModal(ctx, { title: '¡Premios del camino!', icon: '🛤️', text: `Has reclamado ${sum.steps.length} premios.`, summary: sum });
    render(ctx);
  } }, `🎁 Reclamar todo (${rs.claimableCount})`) : null;
  const list = h('div.td-road', {}, rs.steps.map((st) => {
    const sd = st.stadium ? td.stadiumsById?.[st.stadium] : stadiumAt(st.trophies);
    const state = st.claimed ? 'is-claimed' : st.claimable ? 'is-claimable' : 'is-locked';
    const el = h(`div.td-step.${state}${sd ? '.is-stadium' : ''}`, { dataset: { step: st.id } },
      h('div.td-step-tro', {}, h('b', {}, fmtN(st.trophies)), h('small', {}, '🏆')),
      h('div.td-step-body', {},
        sd ? h('div.td-step-stadium', {}, imgWithFallback(sd.diorama, { emoji: sd.emoji || '🏟️', color: sd.theme?.primary || '#2e7d32', className: 'td-step-stadium-img' }), h('b', {}, sd.name)) : null,
        rewardPills(ctx, st.reward || {}, { small: true })),
      st.claimed ? h('span.td-step-done', {}, '✓') : st.claimable
        ? h('button.btn.btn-green.btn-small.td-step-claim', { onclick: () => {
          if (blockIfChestsFull(ctx, st.reward)) return;
          const sum = tdApi(ctx).claimRoad(st.id);
          if (!sum) { sfx(ctx, 'error'); return; }
          burst(el, { count: 18 });
          showRewardModal(ctx, { title: '¡Premio del camino!', icon: '🛤️', text: `${fmtN(st.trophies)} trofeos Touchdown`, summary: sum });
          setTimeout(() => render(ctx), 400);
        } }, '🎁 Reclamar')
        : h('span.td-step-lock', {}, '🔒'));
    return el;
  }));
  return h('div.td-tab-road', {},
    h('div.td-tab-head', {}, h('h2.td-sec-title', {}, '🛤️ Camino de estadios'), h('span.dim', {}, `Tu récord: ${fmtN(best)} 🏆`), claimAll),
    rs.steps.length ? list : h('div.empty-state', {}, h('p', {}, 'El camino aparecerá pronto.')));
}

// ---------- Pestaña Misiones ----------
async function runCoachBoard(ctx) {
  const cb = tdApi(ctx)?.coachBoard;
  if (!cb || !ctx.ui?.mathPrompt?.ask) return;
  let st = cb.state();
  if (st.done) { ctx.ui.toast.show('¡Hoy ya has completado la Pizarra! Vuelve mañana.', { icon: '✅', type: 'info' }); return; }
  let last = null;
  while (!st.done) {
    let res;
    try {
      // Se puede salir a mitad (✕, Escape): lo contestado se guarda y la Pizarra sigue donde se dejó.
      res = await ctx.ui.mathPrompt.ask({ context: cb.config().context || 'mission', record: false, title: 'Pizarra del entrenador', icon: '📋', allowCancel: true,
        subtitle: `Pregunta ${Math.min(st.questions, st.answered + 1)} de ${st.questions} · necesitas ${st.minCorrect} aciertos` });
    } catch { res = { cancelled: true }; }
    if (!res || res.cancelled || !res.question) {
      if (res?.cancelled) ctx.ui.toast.show(st.answered ? `Pizarra en pausa: llevas ${st.answered} de ${st.questions}. Sigue cuando quieras.` : 'Pizarra cerrada. ¡Ábrela cuando quieras!', { icon: '📋', type: 'info', duration: 2600 });
      break;
    }
    last = cb.answer(res.question, res.answer, res.ms || 0);
    if (!last) break;
    st = last.state;
    if (last.finished) break;
  }
  if (last?.finished) {
    if (last.success) {
      const b = last.bonus;
      const txt = b?.type === 'chestCut' ? `¡Jugada maestra! Tu ${ctx.content.rewards?.chestsById?.[b.chestId]?.name || 'cofre Touchdown'} se abre antes.` : b?.type === 'gold' ? `¡Jugada maestra! Ganas ${b.gold} monedas.` : '¡Jugada maestra!';
      showRewardModal(ctx, { title: '¡Pizarra completada!', icon: '📋', text: txt, summary: { ...(last.reward || {}), gold: (last.reward?.gold || 0) + (b?.type === 'gold' ? b.gold : 0) } });
    } else ctx.ui.toast.show(`Necesitas ${st.minCorrect} aciertos. ¡Inténtalo otra vez!`, { icon: '💪', type: 'info', duration: 3000 });
  }
  render(ctx);
}

function missionRow(ctx, r) {
  const d = r.def;
  const el = h(`div.td-mission${r.claimed ? '.is-claimed' : r.done ? '.is-done' : ''}`, { dataset: { mission: d.id } },
    h('span.td-mission-ic', {}, d.icon || '🏈'),
    h('div.td-mission-body', {},
      h('b.td-mission-title', {}, d.title || d.id),
      d.description ? h('small.td-mission-desc', {}, d.description) : null,
      progressBar(r.progress, r.target, { cls: 'progress-sm' }),
      rewardPills(ctx, d.reward || {}, { small: true })),
    r.claimed ? h('span.td-step-done', {}, '✓') : r.done
      ? h('button.btn.btn-green.btn-small', { onclick: () => {
        if (blockIfChestsFull(ctx, d.reward)) return;
        const sum = tdApi(ctx).missions.claim(d.id);
        if (!sum) { sfx(ctx, 'error'); return; }
        burst(el, { count: 16 });
        showRewardModal(ctx, { title: '¡Misión completada!', icon: d.icon || '🏈', text: d.title || '', summary: sum });
        setTimeout(() => render(ctx), 400);
      } }, '🎁 Reclamar') : null);
  return el;
}

function missionsTab(ctx) {
  const m = tdApi(ctx)?.missions;
  const act = safe(() => m.getActive(), { daily: [], weekly: [], milestone: [] });
  const times = safe(() => m.resetTimes(), {});
  const cb = safe(() => tdApi(ctx).coachBoard.state(), null);
  const section = (title, rows, left) => (rows.length ? h('section.td-missions-sec', {},
    h('h3.td-sub-title', {}, title, left ? h('small.dim', {}, ` · ${left}`) : null), rows.map((r) => missionRow(ctx, r))) : null);
  const inMs = (ms) => (Number.isFinite(ms) && ms > 0 ? `nuevas en ${resetText(ms)}` : '');
  const coach = cb ? h(`section.td-coach${cb.done ? '.is-done' : ''}`, {},
    h('div.td-coach-board', { 'aria-hidden': 'true' }, h('span', {}, '× ÷'), h('span', {}, 'X O')),
    h('div.td-coach-body', {},
      h('b', {}, `📋 ${cb.title || 'Pizarra del entrenador'}`),
      h('p', {}, cb.description || `Responde ${cb.questions} preguntas fuera del partido. Con ${cb.minCorrect} aciertos, tu próximo cofre Touchdown se abre antes (o ganas monedas).`),
      cb.done ? h('span.td-coach-done', {}, '✅ ¡Hecha por hoy! Vuelve mañana.')
        : h('button.btn.btn-primary.td-coach-btn', { onclick: () => { sfx(ctx, 'tap'); runCoachBoard(ctx); } }, cb.answered ? `Seguir (${cb.answered}/${cb.questions})` : '🧮 ¡Empezar la Pizarra!'))) : null;
  return h('div.td-tab-missions', {},
    coach,
    section('Diarias', act.daily || [], inMs(times.daily)),
    section('Semanales', act.weekly || [], inMs(times.weekly)),
    section('Hitos', act.milestone || [], ''),
    !(act.daily?.length || act.weekly?.length || act.milestone?.length) ? h('div.empty-state', {}, h('p', {}, 'Las misiones de Touchdown aparecerán pronto.')) : null);
}

// ---------- Pestaña Logros ----------
function achievementsTab(ctx) {
  const list = (safe(() => ctx.achievements.list(), []) || []).filter((e) => e.def?.category === 'touchdown');
  list.sort((a, b) => (Number(b.unlocked && !b.claimed) - Number(a.unlocked && !a.claimed)) || (Number(a.claimed) - Number(b.claimed)) || (b.progress / b.target - a.progress / a.target));
  const rows = list.map((e) => {
    const d = e.def;
    const el = h(`div.td-ach${e.claimed ? '.is-claimed' : e.unlocked ? '.is-done' : ''}`, { dataset: { achId: d.id } },
      h('span.td-mission-ic', {}, d.icon || '🏅'),
      h('div.td-mission-body', {},
        h('b.td-mission-title', {}, d.title),
        d.description ? h('small.td-mission-desc', {}, d.description) : null,
        e.unlocked ? null : progressBar(e.progress, e.target, { cls: 'progress-sm' }),
        rewardPills(ctx, d.reward || {}, { small: true })),
      e.claimed ? h('span.td-step-done', {}, '✓') : e.unlocked
        ? h('button.btn.btn-green.btn-small', { onclick: () => {
          if (blockIfChestsFull(ctx, d.reward)) return;
          const sum = ctx.achievements.claim(d.id);
          if (!sum) { sfx(ctx, 'error'); return; }
          burst(el, { count: 16 });
          showRewardModal(ctx, { title: '¡Logro conseguido!', icon: d.icon || '🏅', text: d.title, summary: sum });
          setTimeout(() => render(ctx), 400);
        } }, '🎁 Reclamar') : null);
    return el;
  });
  const got = list.filter((e) => e.unlocked).length;
  return h('div.td-tab-ach', {},
    h('div.td-tab-head', {}, h('h2.td-sec-title', {}, `🏅 Logros de Touchdown ${got}/${list.length}`),
      ctx.router.has?.('achievements') ? h('button.btn.btn-blue.btn-small', { onclick: () => { sfx(ctx, 'tap'); ctx.router.go('achievements', { filter: 'touchdown' }); } }, 'Ver en Logros') : null),
    rows.length ? h('div.td-list', {}, rows) : h('div.empty-state', {}, h('p', {}, 'Los logros de Touchdown aparecerán pronto.')));
}

// ---------- Pestaña Cofres ----------
function chestsTab(ctx) {
  const td = ctx.content.touchdown || {};
  const cp = safe(() => tdApi(ctx).chestProgress(), { wins: 0, every: 3 });
  const every = Math.max(1, cp.every || 3);
  const winChest = ctx.content.rewards?.chestsById?.[cp.chestId || td.winChest] || td.chests?.[0];
  const tdIds = new Set((td.chests || []).map((c) => c.id));
  const mine = (safe(() => ctx.chests.list(), []) || []).filter((c) => tdIds.has(c.chestId));
  const pend = (safe(() => ctx.chests.pending?.(), []) || []).filter((c) => tdIds.has(c.chestId));
  const open = (c) => {
    sfx(ctx, 'tap');
    if (safe(() => ctx.chests.status(c.uid), '') === 'ready') ctx.router.go('chestOpen', { uid: c.uid, returnTo: 'touchdown' });
    else openChestModal(ctx, c.uid, { returnTo: 'touchdown' });
  };
  return h('div.td-tab-chests', {},
    h('section.td-chestprog', {},
      imgWithFallback(winChest?.image, { emoji: '🎁', color: winChest?.color || '#8d6e63', className: 'td-chestprog-img', alt: winChest?.name || 'Cofre' }),
      h('div', {},
        h('b', {}, `${winChest?.name || 'Cofre Balón'}: ${Math.min(cp.wins, every)}/${every}`),
        h('div.td-balls', {}, Array.from({ length: every }, (_, i) => h(`span.td-ball${i < cp.wins ? '.on' : ''}`))),
        h('small.dim', {}, `Cada ${every} victorias de Touchdown ganas un ${winChest?.name || 'cofre'}.`))),
    mine.length || pend.length ? h('section.td-mychests', {},
      h('h3.td-sub-title', {}, 'Tus cofres de Touchdown'),
      h('div.td-mychests-row', {}, mine.map((c) => {
        const d = c.def || ctx.content.rewards?.chestsById?.[c.chestId] || {};
        return h('button.td-mychest', { onclick: () => open(c), dataset: { chestUid: c.uid } },
          imgWithFallback(d.image, { emoji: '🎁', color: d.color || '#8d6e63', className: 'td-mychest-img', alt: d.name || '' }),
          h('span', {}, d.name || 'Cofre'), d.mathLock ? h('small.td-mychest-lock', {}, '× Reto') : null, chestStatusEl(c, { compact: true }));
      })),
      pend.length ? h('p.dim', {}, `📬 ${pend.length} cofre${pend.length === 1 ? '' : 's'} esperando en el buzón (cuando haya sitio).`) : null) : null,
    h('section.td-chesttypes', {},
      h('h3.td-sub-title', {}, 'Cofres de Touchdown'),
      (td.chests || []).map((c) => h('div.td-chesttype', {},
        imgWithFallback(c.image, { emoji: '🎁', color: c.color || '#8d6e63', className: 'td-chesttype-img', alt: c.name }),
        h('div', {}, h('b', {}, c.name), h('small', {}, c.description || ''),
          c.mathLock ? h('small.td-chest-math', {}, '🧮 Se abre con un reto de multiplicar (fuera del partido).') : null,
          h('small.dim', {}, c.id === (td.winChest || 'td_cofre_balon') ? `Cada ${every} victorias.` : c.id === td.stadiumChest ? 'En el camino de estadios y en misiones.' : c.id === td.championChest ? 'En los grandes premios del camino.' : '')))),
      h('button.btn.btn-blue.btn-small', { onclick: () => { sfx(ctx, 'tap'); ctx.router.go('chests'); } }, '🎁 Ver todos mis cofres')));
}

// ------------------------------------------------------------------ render
function render(ctx) {
  const root = rootEl; if (!root) return;
  const keep = root.scrollTop;
  clear(root);
  const api = tdApi(ctx);
  if (!api?.enabled?.()) {
    root.append(h('div.page.td-page', {}, h('div.screen-header', {},
      h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => ctx.router.back('home') }, '←'), h('h1', {}, 'Touchdown Royale')),
    h('div.panel.empty-state', {}, h('div.empty-icon', {}, '🏈'), h('h3', {}, 'Touchdown no está disponible'), h('p', {}, 'Revisa el contenido del juego.'))));
    return;
  }
  const stadiums = safe(() => api.stadiums(), []) || [];
  const sd = stadiums.find((s) => s.selected) || stadiums[0] || null;
  const trophies = safe(() => api.trophies(), 0);
  const roadClaim = safe(() => api.claimableCount(), 0);
  const missClaim = safe(() => api.missions.claimableCount(), 0);
  const achClaim = (safe(() => ctx.achievements.list(), []) || []).filter((e) => e.def?.category === 'touchdown' && e.unlocked && !e.claimed).length;
  const readyChests = (safe(() => ctx.chests.list(), []) || []).filter((c) => (ctx.content.touchdown?.chests || []).some((x) => x.id === c.chestId) && safe(() => ctx.chests.status(c.uid), '') === 'ready').length;
  const badges = { road: roadClaim, missions: missClaim, achievements: achClaim, chests: readyChests };
  const tabs = h('div.td-tabs', { role: 'tablist' }, TD_TABS.map((t) => h(`button.td-tab${t.id === tab ? '.active' : ''}`, { role: 'tab', 'aria-selected': String(t.id === tab), dataset: { tab: t.id },
    onclick: () => { sfx(ctx, 'tap'); tab = t.id; try { ctx.router.setParams?.({ tab }); } catch { /* nada */ } render(ctx); } },
  h('span.td-tab-ic', {}, t.icon), h('span', {}, t.label), badges[t.id] ? dot(badges[t.id]) : null)));
  const body = tab === 'missions' ? missionsTab(ctx) : tab === 'achievements' ? achievementsTab(ctx) : tab === 'chests' ? chestsTab(ctx) : roadTab(ctx);
  root.append(h('div.page.td-page', {},
    h('div.screen-header.td-header', {},
      h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.back('home'); } }, '←'),
      h('span.screen-header-icon', {}, '🏈'),
      h('h1', {}, 'Touchdown Royale', h('span.td-new-chip', {}, 'NUEVO'))),
    hero(ctx, sd),
    trophyBar(ctx, stadiums, trophies),
    playBlock(ctx),
    pendingPrizeBlock(ctx),
    statsBlock(ctx),
    stadiumPicker(ctx, stadiums),
    h('section.td-tabs-wrap', {}, tabs, h('div.td-tab-body', { role: 'tabpanel' }, body))));
  root.scrollTop = keep;
}

export default {
  id: 'touchdown', title: 'Touchdown Royale', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    rootEl = root;
    root.classList.add('td-hub');
    try { if (ctx.store.get()?.settings?.reducedMotion) root.classList.add('td-reduced'); } catch { /* nada */ }
    tab = TAB_IDS.includes(params.tab) ? params.tab : (TAB_IDS.includes(tab) ? tab : 'road');
    try { tdApi(ctx)?.ensure?.(); } catch { /* nada */ }
    render(ctx);
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(() => { if (rootEl === root) { if (ctx.ui.modal?.count) later(); else render(ctx); } }, 150); };
    offs = ['touchdown:trophies', 'touchdown:stadiumSelected', 'touchdown:mathCorrect', 'touchdown:missionCompleted', 'touchdown:missionClaimed', 'touchdown:roadClaimed', 'touchdown:coachBoard',
      'achievement:unlocked', 'achievement:claimed', 'chest:opened', 'chest:added', 'chest:ready', 'chest:timeCut'].map((e) => ctx.bus.on(e, later));
    stopTicker?.();
    stopTicker = startChestTicker(root, ctx, () => { if (rootEl === root && tab === 'chests' && !ctx.ui.modal?.count) render(ctx); });
    // Primera visita: «¿Cómo se juega?». Si hay un estadio desbloqueado sin celebrar (p. ej. tras liquidar un abandono), se enseña.
    const pendingStadium = safe(() => tdApi(ctx).pendingStadiumCelebration(), null);
    if (tdApi(ctx)?.enabled?.() && !safe(() => tdApi(ctx).introSeen(), true) && !introShownThisVisit) {
      introShownThisVisit = true;
      setTimeout(() => { if (rootEl === root) introModal = openIntro(ctx, { onClose: () => { introModal = null; if (rootEl === root) render(ctx); } }); }, 350);
    } else if (pendingStadium) {
      setTimeout(() => { if (rootEl === root && !ctx.ui.modal?.count) showStadiumReveal(ctx, pendingStadium, { reduced: !!ctx.store.get()?.settings?.reducedMotion }).then(() => render(ctx)); }, 400);
    }
  },
  unmount() {
    offs.forEach((f) => f?.()); offs = []; stopTicker?.(); stopTicker = null; rootEl = null; introShownThisVisit = false;
    const m = introModal; introModal = null;
    try { m?.close?.(); } catch { /* nada */ }
  },
};
