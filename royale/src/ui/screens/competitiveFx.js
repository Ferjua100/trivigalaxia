// Competitivo — Arena de Campeones (2.0): piezas de interfaz compartidas (sin DOM al importar).
//  - emblemEl(rank)                      emblema de liga con respaldo (emoji + color de la liga)
//  - installCompetitiveCelebration(ctx)  celebración a pantalla completa la PRIMERA vez que se llega a 10.000 trofeos
//  - openCompetitiveLocked(ctx, opts)    explicación del candado con barra de progreso y botón a la Subida (nunca un botón muerto)
//  - playResultReveal(host, ctx, result) animación de puntos ± y subida/bajada de división o liga tras una batalla
//  - modeBadge(ctx)                      insignia del botón «Modos» del Inicio
import { h, imgWithFallback, sfx, burst, sparkles, isReduced } from '../components/shell.js';

export const fmtN = (n) => Math.round(Number(n) || 0).toLocaleString('es-ES', { useGrouping: true, minimumFractionDigits: 0 }).replace(/^(\d)(\d{3})$/, '$1.$2');

export function rankVars(rank) { return { '--rank-color': rank?.color || '#90a4ae', '--rank-accent': rank?.accent || '#eceff1' }; }
export function emblemEl(rank, cls = '') {
  return h(`div.cp-emblem${cls ? `.${cls}` : ''}`, { style: rankVars(rank), title: rank?.name || '' },
    imgWithFallback(rank?.emblem, { emoji: rank?.emoji || '🏆', color: rank?.color || '#90a4ae', className: 'cp-emblem-img', alt: rank?.name || '' }));
}
/** Barra de progreso con etiqueta (pct 0..1). */
export function progressBar(pct, label, cls = '') {
  return h(`div.cp-bar${cls ? `.${cls}` : ''}`, {}, h('div.cp-bar-fill', { style: { '--p': Math.max(0, Math.min(1, pct || 0)) } }), h('span.cp-bar-label', {}, label));
}

// ------------------------------------------------------------------ Candado (antes de 10.000 trofeos)

export function lockedSummary(ctx) {
  const p = ctx.competitive?.unlockProgress?.() || { best: 0, need: 10000, left: 10000, pct: 0 };
  return { ...p, label: `${fmtN(p.best)} / ${fmtN(p.need)} 🏆`, leftText: p.left === 1 ? '¡Te falta 1 trofeo para desbloquearlo!' : `¡Te faltan ${fmtN(p.left)} trofeos para desbloquearlo!` };
}
/** Ventana explicativa del modo bloqueado. opts.onLadder() lanza la Subida de trofeos. */
export function openCompetitiveLocked(ctx, { onLadder } = {}) {
  const s = lockedSummary(ctx);
  const ranks = ctx.content?.competitive?.ranks || [];
  const body = h('div.cp-locked-modal', {},
    h('div.cp-locked-emblems', {}, ranks.map((r) => emblemEl(r, 'is-mini.is-dim'))),
    h('p', {}, ctx.content?.competitive?.mode?.lockedCard?.text || 'Llega a 10.000 trofeos para entrar en la Arena de Campeones y competir por ligas contra rivales IA.'),
    progressBar(s.pct, s.label, 'cp-bar-trophy'),
    h('p.cp-left', {}, s.leftText),
    h('p.cp-honesty', {}, '🤖 En este modo todos los rivales son IA (robots del juego). Aquí no hay jugadores online.'));
  return ctx.ui.modal.open({ title: '🔒 Competitivo — Arena de Campeones', content: body, className: 'cp-modal',
    actions: [{ label: 'Volver' }, { label: '🏆 Jugar a la Subida de trofeos', primary: true, className: 'btn-big', onClick: () => { onLadder ? onLadder() : ctx.router.go('play'); } }] });
}

// ------------------------------------------------------------------ Celebración del desbloqueo (una sola vez)

const BLOCKED_SCREENS = new Set(['battle', 'results', 'chestOpen']);
export function showUnlockCelebration(ctx) {
  const comp = ctx.content?.competitive;
  const first = comp?.ranks?.[0];
  const reduced = isReduced(ctx);
  ctx.competitive?.markCelebrated?.();   // persistido al mostrarse: nunca sale dos veces
  try { ctx.store.saveNow?.(); } catch { /* nada */ }
  let done = false;
  const close = () => { if (done) return; done = true; el.classList.add('closing'); setTimeout(() => el.remove(), 350); document.removeEventListener('keydown', onKey, true); };
  const go = () => { sfx(ctx, 'click'); close(); ctx.router.go('competitive'); };
  const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(); } };
  const fx = h('div.cp-cel-fx');
  const el = h(`div.cp-celebrate${reduced ? '.is-reduced' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': '¡Arena de Campeones desbloqueada!', style: rankVars(first) },
    h('div.cp-cel-rays', { 'aria-hidden': 'true' }), fx,
    h('div.cp-cel-box', {},
      h('div.cp-cel-kicker', {}, '🏆 10.000 copas 🏆'),
      emblemEl(first, 'is-hero.cp-cel-emblem'),
      h('h2.cp-cel-title', {}, '¡Has llegado a las 10.000 copas!'),
      h('p.cp-cel-sub', {}, 'Se abre la Arena de Campeones: compite por ligas contra Rivales IA.'),
      h('button.btn.btn-primary.btn-big.cp-cel-go', { onclick: go }, '¡Vamos!')));
  document.body.appendChild(el);
  document.addEventListener('keydown', onKey, true);
  sfx(ctx, 'snd_rankUp'); sfx(ctx, 'levelUp');
  if (!reduced) {
    sparkles(fx, 14, '#ffd54f');
    [0, 450, 900].forEach((t, i) => setTimeout(() => burst(fx, { count: 26, spread: 220 + i * 60 }), t));
  }
  setTimeout(() => el.querySelector('.cp-cel-go')?.focus?.(), 50);
  return { el, close };
}
/** Vigila cuándo mostrar la celebración: fuera de combate/resultados, sin ventanas abiertas ni tutorial hablando. */
export function installCompetitiveCelebration(ctx) {
  let timer = null; let tries = 0;
  const schedule = (ms = 700) => { clearTimeout(timer); timer = setTimeout(tryShow, ms); };
  function tryShow() {
    if (!ctx.competitive?.shouldCelebrate?.()) return;
    const cur = ctx.router?.current;
    if (!cur || BLOCKED_SCREENS.has(cur) || document.querySelector('.cp-celebrate')) return;
    // Primero las ventanas del Inicio (novedades, arenas nuevas…): la de las 10.000 copas es el final de la fiesta.
    if (ctx.ui?.celebrations?.pending?.()) { schedule(1500); return; }
    const busy = (ctx.ui?.modal?.count || 0) > 0 || !!ctx.tutorialUi?.busy?.() || !!document.querySelector('.mp-overlay:not(.closing)');
    if (busy) { if (tries++ < 40) schedule(1500); return; }
    tries = 0;
    showUnlockCelebration(ctx);
  }
  ctx.bus.on('ui:navigate', (p = {}) => { if (!p.inPlace) schedule(800); });
  ctx.bus.on('competitive:unlocked', () => schedule(800));
  ctx.bus.on('app:ready', () => schedule(1600));
  return { check: tryShow };
}

// ------------------------------------------------------------------ Resultado de una batalla (subir/bajar)

/** Anima el resultado sobre `host` (panel del inicio del Competitivo). → elemento */
export function playResultReveal(host, ctx, res) {
  const comp = ctx.content?.competitive;
  if (!host || !res || !comp) return null;
  const reduced = isReduced(ctx);
  const rank0 = comp.ranksById?.[res.rankBefore]; const rank1 = comp.ranksById?.[res.rankAfter] || rank0;
  const sign = res.delta > 0 ? '+' : '';
  const title = res.rankUp ? `¡Subes a la liga ${rank1?.name}!` : res.rankDown ? `Bajas a ${res.divisionName}` : res.divisionUp ? `¡Subes a ${res.divisionName}!`
    : res.divisionDown ? `Bajas a ${res.divisionName}` : res.result === 'win' ? '¡Victoria!' : res.result === 'draw' ? 'Empate' : res.abandoned ? 'Batalla sin terminar' : '¡Casi!';
  const notes = [];
  if (res.abandoned) notes.push('La batalla no terminó (saliste o se cerró la página): cuenta como derrota.');
  if (res.protectedBy === 'shield') notes.push(`🛡️ ¡Tu escudo te ha protegido! No pierdes puntos (te quedan ${res.shieldLeft}).`);
  else if (res.protectedBy === 'cap') notes.push('😴 ¡Por hoy ya está! Hoy ya no puedes perder más puntos. Descansa y vuelve mañana.');
  else if (res.protectedBy === 'league') notes.push('🛡️ En esta liga nunca bajas de liga.');
  else if (res.protectedBy === 'division') notes.push('🛡️ Te quedas en el suelo de tu división. ¡Una victoria y sigues subiendo!');
  else if (res.protectedBy === 'noLoss') notes.push('🌱 En Aspirante no se pierden puntos.');
  if (res.rankUp) notes.push(`🛡️ Escudo de ${comp.protection?.rankShield?.losses || 3} derrotas activado.`);
  if (res.bonus > 0) notes.push(`🔥 Racha de ${res.streak}: +${res.bonus} extra.`);
  if (res.message && res.result === 'lose' && !res.protectedBy) notes.push(res.message);
  if (res.chestEarned) notes.push(res.chestPending
    ? '🎁 ¡Cofre de Victoria Competitiva! Tu cofrera está llena: te espera en Cofres y llegará solo cuando abras uno.'
    : '🎁 ¡Cofre de Victoria Competitiva! Ya está en tus cofres, listo para abrir.');
  if (res.firstReach?.gems || res.firstReach?.cosmetics?.length || res.firstReach?.chests?.length) {
    const fr = res.firstReach;
    notes.push(`⭐ Premio por llegar a ${rank1?.name}: ${[fr.gems ? `${fr.gems} 💎` : null, fr.chests?.length ? 'un cofre' : null, fr.cosmetics?.length ? `${fr.cosmetics.length} objeto${fr.cosmetics.length === 1 ? '' : 's'} de liga` : null].filter(Boolean).join(' + ')}.`);
  }
  const deltaEl = h(`div.cp-res-delta${res.delta > 0 ? '.is-up' : res.delta < 0 ? '.is-down' : ''}`, {}, `${sign}${res.delta} pts`);
  const pr0 = ctx.competitive.progress();
  const bar = progressBar(0, '', 'cp-res-bar');
  const emb = emblemEl(res.rankUp || res.rankDown ? rank1 : rank1, `is-big${res.rankUp ? '.is-rankup' : res.rankDown ? '.is-rankdown' : ''}`);
  const box = h(`div.cp-result${res.rankUp ? '.is-rankup' : ''}${res.rankDown ? '.is-rankdown' : ''}`, { style: rankVars(rank1), role: 'status' },
    h('div.cp-res-fx'),
    h('div.cp-res-head', {}, emb, h('div', {}, h('div.cp-res-title', {}, title), h('div.cp-res-vs', {}, `${res.result === 'win' ? 'Ganaste' : res.result === 'draw' ? 'Empataste' : 'Perdiste'} contra ${res.opponent || 'Rival IA'}`))),
    deltaEl,
    bar,
    notes.length ? h('div.cp-res-notes', {}, notes.map((t) => h('div.cp-res-note', {}, t))) : null,
    h('button.btn.btn-blue.cp-res-ok', { onclick: () => { sfx(ctx, 'click'); box.classList.add('closing'); setTimeout(() => box.remove(), 300); } }, '¡Entendido!'));
  host.prepend(box);
  const label = (p) => (pr0.next ? `${fmtN(p)} / ${fmtN(pr0.to)} pts` : `${fmtN(p)} pts`);
  const setBar = (p) => {
    const pct = pr0.next && pr0.to > pr0.from ? (p - pr0.from) / (pr0.to - pr0.from) : 1;
    bar.querySelector('.cp-bar-fill').style.setProperty('--p', String(Math.max(0, Math.min(1, pct))));
    bar.querySelector('.cp-bar-label').textContent = label(p);
  };
  if (reduced) setBar(res.after);
  else {
    setBar(res.rankUp || res.divisionUp ? pr0.from : res.rankDown || res.divisionDown ? Math.min(pr0.to, res.before) : res.before);
    requestAnimationFrame(() => requestAnimationFrame(() => setBar(res.after)));
  }
  if (res.rankUp || res.divisionUp) { sfx(ctx, 'snd_rankUp'); if (!reduced) setTimeout(() => burst(box.querySelector('.cp-res-fx'), { count: res.rankUp ? 30 : 16, spread: 200 }), 250); }
  else if (res.protectedBy === 'shield') sfx(ctx, 'snd_shieldSaved');
  else sfx(ctx, res.delta > 0 ? 'coin' : 'reveal');
  return box;
}

// ------------------------------------------------------------------ Insignia del botón «Modos» del Inicio

export function modeBadge(ctx) {
  try {
    if (!ctx.competitive?.enabled?.()) return null;
    if (!ctx.competitive.isUnlocked()) return null;
    const rank = ctx.competitive.rank();
    return h('span.cp-mode-badge', { title: `Competitivo: ${rank?.name || ''}`, 'aria-hidden': 'true', style: rankVars(rank) }, rank?.emoji || '🏆');
  } catch { return null; }
}
