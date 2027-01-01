// Pantalla «Modos de juego»: tarjetas de cada modo (content.modes), bloqueo por nivel/arena,
// vista previa de recompensas y lanzamiento (dificultad + arena, jefes, o pantalla propia del modo).
import { clear } from '../dom.js';
import { h, icon, imgWithFallback, rewardPills, sfx, dot, sparkles } from '../components/shell.js';
import { openCompetitiveLocked, lockedSummary, progressBar as cpBar, fmtN } from './competitiveFx.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';

export const DIFFICULTIES = [
  { id: 'easy', label: 'Fácil', emoji: '🙂', color: '#3fd16b' },
  { id: 'normal', label: 'Normal', emoji: '😎', color: '#3a8dff' },
  { id: 'hard', label: 'Difícil', emoji: '🔥', color: '#ff4d5e' },
];
export const BATTLE_HANDLERS = ['classic', 'ladder', 'survival', 'boss'];

/** Estado de bloqueo de un modo. info: { level, isArenaUnlocked(id), arenaName(id), trophies } */
export function modeLockState(mode, info = {}) {
  const u = mode?.unlock || {};
  if (mode?.enabled === false) return { locked: true, reason: 'Este modo no está disponible ahora mismo.', short: 'Cerrado' };
  // Durante las batallas de práctica del tutorial no se juega por trofeos (ni jefes ni carreras).
  // 3.0: Touchdown Royale (handler 'touchdown') también espera a que terminen las prácticas.
  if (info.practicePending && (mode?.screen === 'battle' || mode?.screen === 'arenaRace' || mode?.handler === 'touchdown' || mode?.screen === 'online' || mode?.screen === 'draft')) return { locked: true, reason: info.practiceReason || 'Termina antes las batallas de práctica del tutorial.', short: '🎓 Tutorial' };
  if (u.playerLevel && (info.level || 1) < u.playerLevel) return { locked: true, reason: `Llega al nivel ${u.playerLevel} para desbloquear este modo. ¡Juega batallas para ganar experiencia!`, short: `Nivel ${u.playerLevel}` };
  if (u.arena && info.isArenaUnlocked && !info.isArenaUnlocked(u.arena)) {
    const n = info.arenaName?.(u.arena) || 'la siguiente arena';
    return { locked: true, reason: `Desbloquea ${n} para jugar a este modo.`, short: '🔒 Arena' };
  }
  // Competitivo (2.0): se desbloquea para siempre al llegar a 10.000 trofeos (info.competitiveUnlocked lo decide el sistema).
  if (mode?.handler === 'competitive') {
    const open = info.competitiveUnlocked ?? ((info.trophies || 0) >= (u.trophies || 10000));
    const n = (u.trophies || 10000).toLocaleString('es-ES').replace(/^(\d)(\d{3})$/, '$1.$2');
    return open ? { locked: false, reason: '', short: '' } : { locked: true, kind: 'competitive', reason: `Llega a ${n} trofeos para desbloquear el Competitivo.`, short: `🏆 ${n}` };
  }
  if (u.trophies && (info.trophies || 0) < u.trophies) return { locked: true, reason: `Consigue ${fmtN(u.trophies)} trofeos para desbloquear este modo.`, short: `🏆 ${fmtN(u.trophies)}` };
  return { locked: false, reason: '', short: '' };
}

/** Modos visibles ordenados. */
export function sortedModes(modes = []) {
  // hidden: modos que no salen en la lista (p. ej. las batallas de práctica del tutorial).
  return modes.filter((m) => m && m.enabled !== false && !m.hidden).slice().sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}

/** Cómo se lanza un modo: 'ladder' | 'battleSetup' | 'boss' | 'competitive' | 'screen' | 'none'. */
export function launchKind(mode, hasScreen = () => true) {
  if (!mode) return 'none';
  if (mode.handler === 'competitive') return 'competitive'; // su propia pantalla (inicio del Competitivo)
  if (mode.screen === 'battle' || (!mode.screen && BATTLE_HANDLERS.includes(mode.handler))) {
    if (mode.handler === 'ladder') return 'ladder';   // sin elegir dificultad: el rival depende de tus trofeos
    if (mode.handler === 'boss') return 'boss';
    return 'battleSetup';
  }
  if (mode.screen && hasScreen(mode.screen)) return 'screen';
  return 'none';
}

/** Recompensa a mostrar en la tarjeta: la tabla de victoria/completar del modo. */
export function previewReward(mode, content = {}) {
  const r = mode?.rewards || {};
  const ref = r.win || r.complete || r.wave || r.stage || r.byStars?.['3'] || null;
  const table = ref?.table ? content.rewards?.tables?.[ref.table] : null;
  if (!table) return null;
  const mult = ref.mult || 1;
  const scale = (v) => (Array.isArray(v) ? v.map((x) => Math.round(x * mult)) : (typeof v === 'number' ? Math.round(v * mult) : v));
  return { gold: scale(table.gold), gems: scale(table.gems), xp: scale(table.xp), trophies: table.trophies, chestChance: table.chestChance };
}

/** «+1 💰 por acierto»: el bonus por cada respuesta correcta que se suma al premio de la tarjeta. */
function perCorrectPill(ctx, mode) {
  const id = mode?.rewards?.perCorrect?.table;
  const t = id ? ctx.content.rewards?.tables?.[id] : null;
  if (!t?.gold) return null;
  const g = Array.isArray(t.gold) ? t.gold[0] : t.gold;
  return h('span.reward-pill.rp-gold.rp-extra', { title: 'Además, ganas oro y experiencia por cada respuesta correcta' }, h('span.rp-icon', {}, '➕'), h('span.rp-text', {}, `${g} 💰 por acierto`));
}

const lockInfo = (ctx) => ({
  level: (() => { try { return ctx.player?.level?.() ?? ctx.store.get().profile?.level ?? 1; } catch { return 1; } })(),
  isArenaUnlocked: (id) => { try { return ctx.arenas?.isUnlocked?.(id) ?? true; } catch { return true; } },
  arenaName: (id) => ctx.content.arenasById?.[id]?.name,
  trophies: ctx.store.get().trophies || 0,
  practicePending: !!ctx.tutorial?.rankedLocked?.(),
  practiceReason: ctx.tutorial?.lockReason?.() || '',
  competitiveUnlocked: (() => { try { return ctx.competitive?.enabled?.() ? ctx.competitive.isUnlocked() : undefined; } catch { return undefined; } })(),
});
export const getLockInfo = lockInfo;

export function getBattleDifficulty(ctx) {
  const save = ctx.store.get();
  const d = save.settings?.battleDifficulty;
  if (DIFFICULTIES.some((x) => x.id === d)) return d;
  // Sin elección guardada: fácil (nunca cambia en silencio; ver maybePromoteDifficulty).
  return 'easy';
}
/**
 * Tras 3 victorias sin haber elegido nunca dificultad, pasa a «Normal» y lo devuelve para avisar al niño.
 * → 'normal' si ha cambiado ahora, null si no.
 */
export function maybePromoteDifficulty(ctx) {
  const save = ctx.store.get();
  if (DIFFICULTIES.some((x) => x.id === save.settings?.battleDifficulty)) return null;
  if ((save.stats?.wins || 0) < 3) return null;
  setBattleDifficulty(ctx, 'normal');
  return 'normal';
}
export function setBattleDifficulty(ctx, d) {
  if (!DIFFICULTIES.some((x) => x.id === d)) return;
  ctx.store.update((s) => { s.settings ||= {}; s.settings.battleDifficulty = d; });
}
export function difficultySeg(ctx, value, onChange) {
  const wrap = h('div.seg.diff-seg', { role: 'radiogroup', 'aria-label': 'Dificultad' });
  const render = (v) => {
    clear(wrap);
    for (const d of DIFFICULTIES) wrap.appendChild(h(`button.diff-${d.id}${d.id === v ? '.active' : ''}`, { role: 'radio', 'aria-checked': String(d.id === v), onclick: () => { render(d.id); onChange(d.id); } }, `${d.emoji} ${d.label}`));
  };
  render(value);
  return wrap;
}

function unlockedArenas(ctx) {
  const list = ctx.arenas?.list?.() || ctx.content.arenas || [];
  return list.filter((a) => { try { return ctx.arenas?.isUnlocked?.(a.id) ?? true; } catch { return true; } });
}
function currentArenaId(ctx) {
  try { return ctx.arenas?.current?.()?.id || ctx.content.arenas?.[0]?.id; } catch { return ctx.content.arenas?.[0]?.id; }
}

/** Modo Subida de trofeos (el único que da trofeos). */
export function ladderMode(ctx) {
  return ctx.content.modesById?.ladder || (ctx.content.modes || []).find((m) => m.handler === 'ladder') || null;
}

/** Trofeos, arena actual, siguiente arena y suelo (para la tarjeta de la Subida de trofeos y el inicio). */
export function ladderInfo(ctx) {
  const s = ctx.store.get();
  const trophies = (() => { try { return ctx.arenas?.trophies?.() ?? s.trophies ?? 0; } catch { return s.trophies || 0; } })();
  const arena = (() => { try { return ctx.arenas?.current?.() || ctx.content.arenas?.[0] || null; } catch { return ctx.content.arenas?.[0] || null; } })();
  const next = (() => { try { return ctx.arenas?.nextArena?.() || null; } catch { return null; } })();
  const floor = (() => { try { return ctx.arenas?.trophyFloor?.() ?? 0; } catch { return 0; } })();
  return { trophies, arena, next, floor, wins: s.stats?.ladderWins || 0, battles: s.stats?.ladderBattles || 0 };
}

/** Lanza una batalla de la Subida de trofeos en tu arena actual (sin dificultad: el rival sale de tus trofeos). */
export function startLadder(ctx, extra = {}) {
  if (ctx.tutorial?.guardRanked?.()) return false;
  const mode = ladderMode(ctx);
  const { arena } = ladderInfo(ctx);
  ctx.router.go('battle', { modeId: mode?.id || 'ladder', arenaId: arena?.id, ...extra });
  return true;
}

/** Ventana de preparación de batalla (Batalla libre/supervivencia): dificultad + arena. */
export function openBattleSetup(ctx, mode) {
  let diff = getBattleDifficulty(ctx);
  let arenaId = currentArenaId(ctx);
  // 2.0: con muchas arenas (hasta 20) la más nueva va primero: la actual (la elegida) se ve sin tener que buscarla.
  const arenas = unlockedArenas(ctx).slice().sort((a, b) => (unlockedArenas(ctx).length > 6 ? (b.order ?? 0) - (a.order ?? 0) : 0));
  const arenaGrid = h('div.setup-arenas');
  const renderArenas = () => {
    clear(arenaGrid);
    for (const a of arenas) {
      arenaGrid.appendChild(h(`button.setup-arena${a.id === arenaId ? '.active' : ''}`, { onclick: () => { sfx(ctx, 'tap'); arenaId = a.id; renderArenas(); } },
        imgWithFallback(a.banner, { emoji: '🏟️', color: a.theme?.primary || '#4caf50', className: 'setup-arena-img', alt: a.name }),
        h('span.setup-arena-name', {}, a.name),
        a.id === arenaId ? h('span.setup-arena-check', {}, '✓') : null));
    }
  };
  renderArenas();
  const isSurvival = mode.handler === 'survival';
  const best = ctx.store.get().stats?.survivalBestWave || 0;
  const friendly = mode.handler === 'classic';
  // Elección (design/draft §2.1): interruptor solo en la Batalla libre. Apagado (por defecto): todo como siempre.
  const canDraft = mode.id === 'classic' && mode.handler === 'classic' && (ctx.router.has?.('draft') ?? false) && !!ctx.content.draft;
  let withDraft = false;
  let modal = null;
  const draftToggle = canDraft ? h('button.setup-draft', { type: 'button', role: 'switch', 'aria-checked': 'false', dataset: { draftToggle: 'off' },
    onclick: () => {
      withDraft = !withDraft; sfx(ctx, 'tap');
      draftToggle.classList.toggle('active', withDraft);
      draftToggle.setAttribute('aria-checked', String(withDraft));
      draftToggle.dataset.draftToggle = withDraft ? 'on' : 'off';
      const go = modal?.el?.querySelector('.setup-go');
      if (go) go.textContent = withDraft ? DRAFT_TEXT.start : '⚔️ ¡A luchar!';
    } },
  h('span.setup-draft-knob', { 'aria-hidden': 'true' }),
  h('span.setup-draft-text', {}, h('b', {}, DRAFT_TEXT.toggle), h('small', {}, DRAFT_TEXT.toggleLine))) : null;
  const body = h('div.battle-setup', {},
    h('div.setup-mode', { style: { '--mc': mode.color || '#3a8dff' } }, h('span.setup-mode-icon', {}, icon(`mode_${mode.id}`, mode.icon || '⚔️')), h('p', {}, mode.description || '')),
    friendly ? h('div.setup-note', {}, '🏆 No da trofeos — ¡ideal para practicar! Para subir copas, juega la Subida de trofeos.') : null,
    isSurvival && best ? h('div.setup-best', {}, `🏅 Tu récord: oleada ${best}`) : null,
    h('h3.setup-label', {}, '¿Qué rival quieres?'),
    difficultySeg(ctx, diff, (d) => { diff = d; setBattleDifficulty(ctx, d); }),
    arenas.length > 1 ? h('h3.setup-label', {}, '¿En qué arena?') : null,
    arenas.length > 1 ? arenaGrid : null,
    draftToggle);
  modal = ctx.ui.modal.open({ title: mode.name, content: body, className: 'modal-wide.setup-modal',
    actions: [{ label: 'Volver' }, { label: '⚔️ ¡A luchar!', primary: true, className: 'btn-big.setup-go', onClick: () => {
      sfx(ctx, 'deploy');
      if (withDraft) ctx.router.go('draft', { mode: 'classic', arenaId, difficulty: diff });
      else ctx.router.go('battle', { modeId: mode.id, arenaId, difficulty: diff });
    } }] });
}

/** Lo que da ganar a un jefe: la 1.ª vez, tabla boss_win + premio del jefe; después, una victoria normal. */
export function bossRewardPreview(ctx, boss, defeated) {
  const tables = ctx.content.rewards?.tables || {};
  const asR = (v) => (Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1] ?? v[0]) || 0] : [Number(v) || 0, Number(v) || 0]);
  const add = (a, b) => { const x = asR(a); const y = asR(b); const r = [x[0] + y[0], x[1] + y[1]]; return r[0] === r[1] ? r[0] : r; };
  if (defeated) { const t = tables.battle_win || {}; return { gold: t.gold, xp: t.xp, chestChance: t.chestChance }; }
  const t = tables[ctx.content.modesById?.boss?.rewards?.win?.table || 'boss_win'] || {};
  return { gold: add(t.gold || 0, boss.rewards?.gold || 0), gems: add(t.gems || 0, boss.rewards?.gems || 0), xp: add(t.xp || 0, boss.rewards?.xp || 0), chest: boss.rewards?.chest, trophies: t.trophies };
}

/** Lista de jefes por arena para el modo jefe. */
export function openBossPicker(ctx, mode) {
  let diff = getBattleDifficulty(ctx);
  const arenas = ctx.arenas?.list?.() || ctx.content.arenas || [];
  let m = null;
  const rows = arenas.map((a, i) => {
    const boss = ctx.content.bossesById?.[a.boss];
    if (!boss) return null;
    let unlocked = true; try { unlocked = ctx.arenas?.isUnlocked?.(a.id) ?? true; } catch { /* nada */ }
    let defeated = false; try { defeated = !!ctx.arenas?.progress?.(a.id)?.bossDefeated || (ctx.store.get().stats?.bossesDefeated || []).includes(boss.id); } catch { /* nada */ }
    return h(`button.boss-row${unlocked ? '' : '.is-locked'}${defeated ? '.is-defeated' : ''}`, {
      style: { '--bc': boss.color || a.theme?.primary || '#ff6f00', animationDelay: `${i * 50}ms` },
      onclick: () => {
        if (!unlocked) { sfx(ctx, 'error'); ctx.ui.toast.show(`Llega a ${a.name} para retar a ${boss.name}.`, { icon: '🔒', type: 'warn' }); return; }
        sfx(ctx, 'deploy'); m?.close();
        ctx.router.go('battle', { modeId: mode.id, bossId: boss.id, arenaId: a.id, difficulty: diff });
      } },
    h('div.boss-portrait', {}, imgWithFallback(boss.portrait || boss.sprite, { emoji: boss.emoji || '👑', color: boss.color || '#ff6f00', alt: boss.name }), unlocked ? null : h('span.boss-lock', {}, '🔒')),
    h('div.boss-info', {},
      h('div.boss-name', {}, boss.name),
      h('div.boss-title', {}, boss.title || ''),
      h('div.boss-arena', {}, `🏟️ ${a.name}`),
      h('div.boss-rewards', {}, defeated ? h('span.boss-reward-note', {}, 'Revancha: premio de victoria normal') : null,
        rewardPills(ctx, bossRewardPreview(ctx, boss, defeated), { event: true }))),
    defeated ? h('span.boss-defeated', {}, '✓ ¡Derrotado!') : unlocked ? h('span.boss-go', {}, '⚔️') : null);
  }).filter(Boolean);
  const body = h('div.boss-picker', {},
    h('p.dim', {}, mode.description || ''),
    h('div.boss-diff', {}, difficultySeg(ctx, diff, (d) => { diff = d; setBattleDifficulty(ctx, d); })),
    rows.length ? h('div.boss-list', {}, rows) : h('div.empty-state', {}, h('div.empty-icon', {}, '👑'), h('h3', {}, 'No hay jefes todavía')));
  m = ctx.ui.modal.open({ title: '👑 Jefes de las arenas', content: body, className: 'modal-wide.boss-modal' });
  return m;
}

/** Lanza un modo (usado por la pantalla y por accesos directos de otras pantallas). */
export function launchMode(ctx, mode) {
  const lock = modeLockState(mode, lockInfo(ctx));
  if (lock.locked && lock.kind === 'competitive') { sfx(ctx, 'tap'); openCompetitiveLocked(ctx, { onLadder: () => startLadder(ctx) }); return false; }
  if (lock.locked) { sfx(ctx, 'error'); ctx.ui.toast.show(lock.reason, { icon: '🔒', type: 'warn', duration: 3200 }); return false; }
  const kind = launchKind(mode, (id) => ctx.router.has?.(id) ?? true);
  if (kind === 'ladder') { sfx(ctx, 'deploy'); startLadder(ctx); }
  else if (kind === 'competitive') { sfx(ctx, 'whoosh'); ctx.router.go('competitive'); }
  else if (kind === 'battleSetup') openBattleSetup(ctx, mode);
  else if (kind === 'boss') openBossPicker(ctx, mode);
  else if (kind === 'screen') { sfx(ctx, 'whoosh'); ctx.router.go(mode.screen, { modeId: mode.id }); }
  else { sfx(ctx, 'error'); ctx.ui.toast.show('Este modo todavía no se puede jugar en esta versión.', { icon: '🛠️', type: 'warn' }); return false; }
  return true;
}

/** Texto de progreso del jugador en un modo. */
function modeProgress(ctx, mode) {
  const s = ctx.store.get();
  try {
    if (mode.handler === 'survival') return s.stats?.survivalBestWave ? `🏅 Récord: oleada ${s.stats.survivalBestWave}` : null;
    if (mode.handler === 'boss') {
      const total = (ctx.content.arenas || []).filter((a) => a.boss).length;
      const done = (ctx.content.arenas || []).filter((a) => a.boss && (ctx.arenas?.progress?.(a.id)?.bossDefeated)).length;
      return total ? `👑 ${done}/${total} jefes` : null;
    }
    if (mode.screen === 'daily') { const l = ctx.daily?.getChallenges?.() || []; return l.length ? `✅ ${l.filter((c) => c.done).length}/${l.length} hoy` : null; }
    if (mode.handler === 'ladder') {
      const li = ladderInfo(ctx);
      return `🏆 ${fmtN(li.trophies)} · ${li.arena?.name || ''}${li.next ? ` · Siguiente arena: 🏆 ${fmtN(li.next.trophiesRequired)}` : ' · ¡Última arena!'}`;
    }
    if (mode.handler === 'competitive' && ctx.competitive?.enabled?.()) {
      const r = ctx.competitive.rank(); const d = ctx.competitive.division();
      return `${r?.emoji || '🏆'} ${d?.name || ''} · ${fmtN(ctx.competitive.state().points)} pts · 🤖 Rivales IA`;
    }
    if (mode.handler === 'touchdown' && ctx.touchdown?.enabled?.()) return touchdownProgressText(ctx.touchdown.trophies(), ctx.touchdown.currentStadium?.());
    if (mode.handler === 'classic' && mode.screen === 'battle') return '🚫🏆 No da trofeos (ni los quita)';
    if (mode.screen === 'draft') return '🚫🏆 No da trofeos (ni los quita) · 🤖 Rival IA';
    if (mode.screen === 'arenaRace') { const a = ctx.arenas?.current?.(); const st = a ? ctx.arenas?.raceStage?.(a.id) : 0; const total = a?.race?.stages?.length || 0; return total ? `🏁 Etapa ${Math.min(st + 1, total)}/${total}` : null; }
  } catch { /* nada */ }
  return null;
}

/** Línea de progreso de Touchdown Royale en su tarjeta: trofeos Touchdown (separados de los clásicos) y estadio. */
export function touchdownProgressText(trophies = 0, stadium = null) {
  return `🏈 ${fmtN(Math.max(0, Number(trophies) || 0))} trofeos Touchdown${stadium?.name ? ` · ${stadium.name}` : ''}`;
}

/** Barra de progreso hacia la siguiente arena (tarjeta de la Subida de trofeos). */
function ladderBar(ctx) {
  const li = ladderInfo(ctx);
  const from = li.arena?.trophiesRequired || 0; const to = li.next?.trophiesRequired || 0;
  const pct = li.next && to > from ? Math.max(0, Math.min(1, (li.trophies - from) / (to - from))) : 1;
  return h('div.mode-ladder', {},
    h('div.progress.progress-trophy', {}, h('div.progress-fill', { style: { '--p': pct } }),
      h('span.progress-label', {}, li.next ? `${fmtN(li.trophies)} / ${fmtN(to)} 🏆` : `${fmtN(li.trophies)} 🏆`)),
    li.floor > 0 ? h('span.mode-ladder-floor', { title: 'Nunca bajarás de aquí' }, `🛡️ ${fmtN(li.floor)}`) : null);
}

/** Tarjeta bloqueada del Competitivo: «9.990 / 10.000 🏆» y cuántos trofeos faltan. */
function competitiveLockBar(ctx) {
  const s = lockedSummary(ctx);
  return h('div.mode-comp-lock', {}, cpBar(s.pct, s.label, 'cp-bar-trophy'), h('span.mode-comp-left', {}, s.leftText));
}

function dailyPending(ctx) {
  try { return (ctx.daily?.getChallenges?.() || []).filter((c) => !c.done).length; } catch { return 0; }
}

let rootEl = null;
let offs = [];

function render(ctx) {
  const root = rootEl; if (!root) return;
  clear(root);
  const info = lockInfo(ctx);
  // 3.0: un modo con pantalla propia que esta versión aún no registra (p. ej. «touchdown» antes de su pantalla) no se muestra: nada de botones muertos.
  const modes = sortedModes(ctx.content.modes || []).filter((m) => !m.screen || m.screen === 'battle' || m.handler === 'competitive' || (ctx.router.has?.(m.screen) ?? true));
  const cards = modes.map((mode, i) => {
    const lock = modeLockState(mode, info);
    const pr = previewReward(mode, ctx.content);
    const prog = lock.locked ? null : modeProgress(ctx, mode);
    const featured = mode.handler === 'ladder';
    const comp = mode.handler === 'competitive';
    const card = h(`button.mode-card${lock.locked ? '.is-locked' : ''}${featured ? '.is-featured.is-ladder' : ''}${comp ? '.is-competitive' : ''}`, {
      style: { '--mc': mode.color || '#3a8dff', animationDelay: `${i * 45}ms` },
      dataset: { mode: mode.id },
      onclick: () => {
        if (lock.locked) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
        else sfx(ctx, 'tap');
        launchMode(ctx, mode);
      },
    },
    h('div.mode-card-bg'),
    h('div.mode-icon', {}, icon(`mode_${mode.id}`, mode.icon || '🎮')),
    h('div.mode-body', {},
      h('div.mode-name', {}, mode.name),
      h('div.mode-desc', {}, mode.description || ''),
      pr && !lock.locked ? h('div.mode-rewards', {}, rewardPills(ctx, pr, { max: 4, event: true }), perCorrectPill(ctx, mode)) : null,
      prog ? h('div.mode-progress', {}, prog) : null,
      featured && !lock.locked ? ladderBar(ctx) : null,
      lock.kind === 'competitive' ? competitiveLockBar(ctx) : null),
    lock.locked ? h('div.mode-lock', {}, h('span.mode-lock-icon', {}, '🔒'), h('span', {}, lock.short)) : h('div.mode-go', {}, '▶'),
    mode.screen === 'daily' && !lock.locked ? dot(dailyPending(ctx)) : null);
    if (featured && !lock.locked) sparkles(card, 4);
    return card;
  });
  root.appendChild(h('div.page.play-page', {},
    h('div.screen-header', {},
      h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => ctx.router.back('home') }, '←'),
      h('span.screen-header-icon', {}, '🎮'),
      h('h1', {}, 'Modos de juego')),
    h('p.play-intro.dim', {}, '¡Elige cómo quieres jugar hoy! Cada modo te da premios distintos.'),
    cards.length ? h('div.mode-grid', {}, cards) : h('div.panel.empty-state', {}, h('div.empty-icon', {}, '🎮'), h('h3', {}, 'No hay modos disponibles'), h('p', {}, 'Revisa el contenido del juego.'))));
}

export default {
  id: 'play', title: 'Jugar', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    rootEl = root;
    render(ctx);
    offs = ['player:levelUp', 'arena:unlocked', 'daily:completed', 'competitive:unlocked', 'touchdown:trophies'].map((e) => ctx.bus.on(e, () => render(ctx)));
    if (params.modeId) {
      const mode = ctx.content.modesById?.[params.modeId];
      if (mode) setTimeout(() => { if (rootEl === root) launchMode(ctx, mode); }, 250);
    }
  },
  unmount() { offs.forEach((f) => f?.()); offs = []; rootEl = null; },
};
