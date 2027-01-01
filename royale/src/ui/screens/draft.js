// Pantalla «Elección» SIN CONEXIÓN, contra la IA (design/draft/SPEC.md §2, ARCHITECTURE §3.4).
// params: { mode? ('classic'|'touchdown'), difficulty?, arenaId?, stadiumId?, seed?, modeId? }
//  - Sin `mode` (tarjeta «Elección» de Modos de juego): pregunta «¿Clásico o Touchdown?» + dificultad.
//  - Con `mode`: fase de elección (4 parejas) → «¡Tu mazo!» → batalla de ese modo con los mazos elegidos, todo a nivel 9.
// Elección es una VARIANTE: la batalla es la Batalla libre (Clásico) o el Partido amistoso (Touchdown) de siempre.
// Nunca da ni quita trofeos. El rival es la IA y siempre lleva la etiqueta «IA».
import { h, clear } from '../dom.js';
import { sfx } from '../components/shell.js';
import { hashString } from '../../core/rng.js';
import { DRAFT_MODES, generateDraft, aiPicks, draftConfig } from '../../draft/draft.js';
import { DRAFT_TEXT, DRAFT_MODE_LABEL } from '../../draft/draftText.js';
import { buildBattleConfig } from '../../battle/battleSetup.js';
import { createDraftView } from '../draftView.js';
import { DIFFICULTIES, difficultySeg, getBattleDifficulty, setBattleDifficulty, modeLockState, getLockInfo } from './play.js';
import { startTouchdownMatch } from './touchdownMath.js';

const DIFF_IDS = DIFFICULTIES.map((d) => d.id);
const safe = (fn, d = null) => { try { const v = fn(); return v ?? d; } catch { return d; } };

/** Dificultad guardada del Partido amistoso de Touchdown (la misma que usa su ventana). */
export function tdFriendlyDifficulty(ctx) {
  const d = safe(() => ctx.store.get()?.settings?.tdFriendlyDifficulty, null);
  return DIFF_IDS.includes(d) ? d : 'normal';
}

/** Bloqueo de cada modo para la Elección (los mismos de Batalla libre y de Touchdown). → { locked, reason } */
export function draftModeLock(ctx, mode) {
  const info = safe(() => getLockInfo(ctx), {});
  const byId = ctx.content?.modesById || {};
  const def = mode === 'touchdown' ? (byId.touchdown || (ctx.content?.modes || []).find((m) => m.handler === 'touchdown')) : byId.classic;
  if (!def) return { locked: true, reason: 'Este modo no está disponible ahora mismo.' };
  if (mode === 'touchdown' && !(ctx.router?.has?.('touchdownBattle') ?? true)) return { locked: true, reason: 'Este modo no está disponible ahora mismo.' };
  const l = modeLockState(def, info);
  return { locked: !!l.locked, reason: l.reason || '' };
}

/**
 * Nombre del rival que saldrá en la batalla (el de siempre de cada modo). Se calcula con la misma semilla que usará la
 * batalla, y además viaja en `opponentName`. Pura salvo el contenido. Touchdown ya incluye « (IA)».
 */
export function draftRivalName(content, { mode, seed, difficulty, arenaId = null, stadiumId = null } = {}) {
  try {
    const cfg = mode === 'touchdown'
      ? buildBattleConfig(content, { modeId: 'touchdown', practice: true, difficulty, stadiumId, seed, arenaId }, {})
      : buildBattleConfig(content, { modeId: 'classic', arenaId, difficulty, seed }, {});
    const n = cfg?.names?.[1];
    if (typeof n === 'string' && n.trim()) return n.trim();
  } catch (e) { console.warn('[draft] nombre del rival', e); }
  return mode === 'touchdown' ? 'Rival (IA)' : 'Rival';
}

/** Parámetros de la batalla que sigue a la elección (puro; lo prueban los tests). → { screen, params } */
export function draftBattleRoute({ mode, seed, difficulty, arenaId = null, stadiumId = null, opponentName = null, decks }) {
  const draft = { mode, seed, decks: [decks[0].slice(), decks[1].slice()] };
  const name = opponentName ? { opponentName } : {};
  if (mode === 'touchdown') return { screen: 'touchdownBattle', params: { practice: true, difficulty, ...(stadiumId ? { stadiumId } : {}), seed, ...name, draft } };
  return { screen: 'battle', params: { modeId: 'classic', ...(arenaId ? { arenaId } : {}), difficulty, seed, ...name, draft } };
}

let cleanup = null;

function mountChooser(root, params, ctx) {
  let mode = DRAFT_MODES.includes(params.pre) ? params.pre : 'classic';
  if (draftModeLock(ctx, mode).locked && !draftModeLock(ctx, 'touchdown').locked) mode = 'touchdown';
  let diffC = getBattleDifficulty(ctx);
  let diffT = tdFriendlyDifficulty(ctx);
  const modeRow = h('div.dc-modes', { role: 'radiogroup', 'aria-label': DRAFT_TEXT.askMode });
  const diffBox = h('div.dc-diff');
  const startBtn = h('button.btn.btn-primary.btn-big.dc-start', { onclick: () => start() }, DRAFT_TEXT.start);
  const MODE_INFO = {
    classic: { emoji: '🏰', name: 'Clásico', sub: '¡Derriba las torres!' },
    touchdown: { emoji: '🏈', name: 'Touchdown', sub: '¡Cruza la línea rival!' },
  };
  function pick(m) {
    const lock = draftModeLock(ctx, m);
    if (lock.locked) { sfx(ctx, 'error'); ctx.ui.toast.show(lock.reason || 'Este modo todavía está bloqueado.', { icon: '🔒', type: 'warn', duration: 3200 }); return; }
    sfx(ctx, 'tap'); mode = m; draw();
  }
  function draw() {
    clear(modeRow);
    for (const m of DRAFT_MODES) {
      const lock = draftModeLock(ctx, m);
      const info = MODE_INFO[m];
      modeRow.append(h(`button.dc-mode.dc-mode-${m}${m === mode && !lock.locked ? '.active' : ''}${lock.locked ? '.is-locked' : ''}`,
        { role: 'radio', 'aria-checked': String(m === mode && !lock.locked), dataset: { draftMode: m }, onclick: () => pick(m) },
        h('span.dc-mode-emoji', { 'aria-hidden': 'true' }, lock.locked ? '🔒' : info.emoji),
        h('b.dc-mode-name', {}, info.name),
        h('small.dc-mode-sub', {}, info.sub)));
    }
    clear(diffBox);
    diffBox.append(mode === 'touchdown'
      ? difficultySeg(ctx, diffT, (d) => { diffT = d; safe(() => ctx.store.update((s) => { s.settings ||= {}; s.settings.tdFriendlyDifficulty = d; })); })
      : difficultySeg(ctx, diffC, (d) => { diffC = d; setBattleDifficulty(ctx, d); }));
    const locked = draftModeLock(ctx, mode).locked;
    startBtn.classList.toggle('is-locked', locked);
  }
  function start() {
    const lock = draftModeLock(ctx, mode);
    if (lock.locked) { sfx(ctx, 'error'); ctx.ui.toast.show(lock.reason || 'Este modo todavía está bloqueado.', { icon: '🔒', type: 'warn', duration: 3200 }); return; }
    sfx(ctx, 'deploy');
    ctx.router.go('draft', { mode, difficulty: mode === 'touchdown' ? diffT : diffC, from: 'draft' });
  }
  draw();
  const onlineOk = safe(() => ctx.router.has?.('online'), false) && !safe(() => modeLockState(ctx.content.modesById?.online, getLockInfo(ctx)).locked, true);
  root.append(h('div.page.dc-page', {},
    h('div.screen-header', {},
      h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.back('play'); } }, '←'),
      h('span.screen-header-icon', {}, '🃏'),
      h('h1', {}, 'Elección')),
    h('div.panel.dc-panel', {},
      h('p.dc-lead', {}, DRAFT_TEXT.cardDesc),
      h('div.setup-note.dc-note', {}, DRAFT_TEXT.vsAi),
      h('h2.setup-label.dc-ask', {}, DRAFT_TEXT.askMode),
      modeRow,
      h('h3.setup-label', {}, DRAFT_TEXT.askDiff),
      diffBox,
      startBtn),
    onlineOk ? h('div.panel.dc-online', {},
      h('p', {}, DRAFT_TEXT.onlineHint),
      h('button.btn.btn-blue.dc-online-btn', { onclick: () => { sfx(ctx, 'whoosh'); ctx.router.go('online', {}); } }, DRAFT_TEXT.goOnline)) : null));
}

function mountDraft(root, params, ctx) {
  const content = ctx.content;
  const mode = params.mode;
  const backTo = mode === 'touchdown' && params.from !== 'draft' ? 'touchdown' : 'play';
  const leave = (msg) => {
    if (msg) { try { ctx.ui.toast.show(msg, { icon: '🃏', type: 'warn', duration: 3200 }); } catch { /* nada */ } }
    ctx.router.back(backTo);
  };
  // Los bloqueos de siempre (prácticas del tutorial, Touchdown sin desbloquear): nunca se entra por un atajo.
  const lock = draftModeLock(ctx, mode);
  if (lock.locked) { setTimeout(() => leave(lock.reason), 0); return; }

  const difficulty = DIFF_IDS.includes(params.difficulty) ? params.difficulty : (mode === 'touchdown' ? tdFriendlyDifficulty(ctx) : getBattleDifficulty(ctx));
  const seed = Number.isFinite(params.seed) ? (params.seed >>> 0) : hashString(`${Date.now()}_${Math.random()}`);
  let arenaId = params.arenaId && content.arenasById?.[params.arenaId] ? params.arenaId : safe(() => ctx.arenas?.current?.()?.id, null);
  arenaId ||= content.arenas?.[0]?.id || null;
  const stadiumId = mode === 'touchdown' ? (params.stadiumId || safe(() => ctx.touchdown?.currentStadium?.()?.id, null)) : null;

  let draft = null; let rival = null;
  try {
    draft = generateDraft(content, { mode, seed, vsAi: true, aiDifficulty: difficulty });
    rival = aiPicks(content, draft, 1, { difficulty });
  } catch (e) {
    console.error('[draft] no se pudo generar', e);
    setTimeout(() => leave(DRAFT_TEXT.failed), 0);
    return;
  }
  const opponentName = draftRivalName(content, { mode, seed, difficulty, arenaId, stadiumId });
  // Clásico: el nombre no dice que es una máquina → etiqueta «🤖 IA». Touchdown ya lleva « (IA)».
  const rivalLabel = /\(IA\)/.test(opponentName) ? opponentName : `${opponentName} (🤖 IA)`;
  const cfg = draftConfig(content);
  const testSec = Number(typeof window !== 'undefined' ? window.__MR_DRAFT_SEC : NaN);
  const picks = [];
  let gone = false;

  const view = createDraftView(ctx, {
    mode, draft, side: 0, rivalName: rivalLabel, rivalIsAi: true, online: false, rivalPicks: rival,
    pickSec: Number.isFinite(testSec) && testSec > 0 ? testSec : cfg.pickSec,
    onPick: (i, bit) => { picks[i] = bit; },
    onQuit: () => { if (gone) return; gone = true; sfx(ctx, 'click'); ctx.router.back(backTo); },
    onReady: (resolved) => {
      if (gone) return; gone = true;
      // En la batalla y en los resultados el rival también lleva la etiqueta: «Nombre (IA)».
      const route = draftBattleRoute({ mode, seed, difficulty, arenaId, stadiumId, opponentName: /\(IA\)/.test(opponentName) ? opponentName : `${opponentName} (IA)`, decks: resolved.decks });
      if (typeof window !== 'undefined' && window.__MR_DRAFT) window.__MR_DRAFT.resolved = resolved;
      if (mode === 'touchdown') {
        // Calentamiento del entrenador (como cualquier partido de Touchdown) y al campo. Si se cierra el calentamiento, se
        // puede volver a pulsar «¡Al campo!» (el mazo ya está elegido).
        startTouchdownMatch(ctx, route.params, { stadiumId, replace: true }).then((ok) => { if (!ok) reopen(); }).catch(() => reopen());
      } else ctx.router.go(route.screen, route.params, { replace: true });
    },
  });
  // El calentamiento se canceló: «¡Al campo!» vuelve a estar disponible.
  function reopen() { if (ctx.router.current !== 'draft') return; gone = false; view.allowReadyAgain(); }
  root.classList.add('draft-root');
  root.append(view.el);
  if (typeof window !== 'undefined') window.__MR_DRAFT = { draft, flow: view.flow, view, picks, rival, resolved: null, mode, seed, difficulty, opponentName };
  cleanup = () => { gone = true; view.destroy(); root.classList.remove('draft-root'); };
}

export default {
  id: 'draft', title: 'Elección', showTopBar: false, showNav: false,

  mount(root, params = {}, ctx) {
    cleanup = null;
    if (DRAFT_MODES.includes(params.mode)) mountDraft(root, params, ctx);
    else mountChooser(root, params, ctx);
  },

  unmount() { try { cleanup?.(); } catch (e) { console.warn(e); } cleanup = null; if (typeof window !== 'undefined' && window.__MR_DRAFT) window.__MR_DRAFT = null; },
};
