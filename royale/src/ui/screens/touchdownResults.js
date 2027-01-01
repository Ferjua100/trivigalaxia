// 3.0 Touchdown Royale: resultados (TOUCHDOWN_SPEC.md §8.5). Victoria «¡VICTORIA!» + «3 - 1», trofeos Touchdown con
// contador animado (+5 «¡Sin encajar!»), celebración equipada, estadio nuevo a pantalla completa, balones del cofre
// (x/3), premios y botones «Jugar otra vez» / «Volver». Derrota amable («¡Buen partido!»), «Tu estadio te protege» con
// el suelo. Empate. Amistoso: sin trofeos ni premios (se dice claramente).
// Ronda de premio (si el partido dio oro: por trofeos; el amistoso no da oro): 3 multiplicaciones de las tablas del estadio
// → oro del partido × 2 (3/3), × 1,5 (2), × 1,25 (1) o normal (0); o «Cobrar sin jugar». El oro extra se da una sola vez
// (ctx.touchdown.claimPrizeRound con la clave del partido). «Jugar otra vez» pasa antes por el Calentamiento del entrenador.
// params: { summary, granted, practice, difficulty, stadiumId, cosmetics: { celebration, victoryEffect, title }, deck }
import { h, imgWithFallback } from '../dom.js';
import { playCelebration } from '../fx/celebrations.js';
import { registerFxLibrary, prefersReducedMotion } from '../fx/fxCore.js';
import { rewardPills, summaryToReward } from './missions.js';
import { tokenPill, takeTokenGains } from '../eventsView.js';
import { startTouchdownMatch, runPrizeRound } from './touchdownMath.js';
import { tdMathConfig, prizeLabel, prizeMultiplier, tablesText, stadiumTables } from '../../progression/touchdownMath.js';
import { friendlyAgainParams } from '../../progression/onlineStats.js';
import { onlineRoadResultBox, onlineRoadButton } from './results.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';

let timers = [];
let fxCtls = [];
let rootEl = null;

const n0 = (v) => Math.max(0, Math.floor(Number(v) || 0));

/** Textos principales de la pantalla (puros, para las pruebas). */
export function resultCopy(summary = {}, granted = {}, { playerName = 'Tú', practice = false, friendly = false, online = false, draft = false } = {}) {
  const result = summary.result || granted.result || 'draw';
  const score = n0(summary.score ?? granted.score);
  const enemy = n0(summary.enemyScore ?? granted.enemyScore);
  const tdWord = (n) => `${n} touchdown${n === 1 ? '' : 's'}`;
  const title = result === 'win' ? '¡VICTORIA!' : result === 'lose' ? 'Derrota' : 'Empate';
  let sub;
  const walkover = summary.reason === 'rivalLeft' || summary.reason === 'surrender';
  if (result === 'win') sub = summary.reason === 'overtime' || (summary.overtime && result === 'win') ? '¡Ganaste en la muerte súbita!' : enemy === 0 && !walkover ? '¡Partido perfecto, sin encajar!' : `¡Bien jugado, ${playerName}!`;
  else if (result === 'lose') sub = summary.reason === 'surrender' ? '¡La próxima vez será! Cada partido te hace mejor.' : `¡Buen partido! Anotaste ${tdWord(score)}.`;
  else sub = score ? `¡Qué igualado! Anotaste ${tdWord(score)}.` : '¡Qué igualado! Nadie consiguió anotar.';
  const lines = [];
  if (friendly && draft) lines.push('🃏 Elección: es amistosa. No se ganan ni se pierden trofeos (ni hay Ronda de premio).');
  else if (friendly) lines.push('🤝 Amistosa: no se ganan ni se pierden trofeos (ni hay Ronda de premio).');
  else if (practice && draft) lines.push(DRAFT_TEXT.tdResult);
  else if (practice) lines.push('🤝 Partido amistoso: no cambia tus trofeos Touchdown.');
  else if (granted.abandoned) lines.push('Saliste antes de terminar: cuenta como derrota.');
  // Online por copas (Caminos Online): no hay estadios que protejan; la protección es «por debajo de 300» (va en su caja).
  const onlineRanked = !practice && !friendly && (online || !!granted.onlineRoad);
  if (!onlineRanked && !practice && !friendly && result === 'lose' && (granted.protected || granted.floorApplied) && !(granted.trophyDelta < 0)) lines.push('🛡️ Tu estadio te protege');
  return { result, title, sub, score, enemy, scoreLine: `${score} - ${enemy}`, lines };
}

/** Bolitas del cofre Touchdown: [{on}] × cada N victorias; si se ganó el cofre, todas encendidas. */
export function chestBalls(progress = null, earned = false) {
  const every = Math.max(1, n0(progress?.every) || 3);
  const wins = earned ? every : Math.min(every, n0(progress?.wins));
  return Array.from({ length: every }, (_, i) => ({ on: i < wins }));
}

/** Lista de anotaciones del partido para el marcador detallado: [{ side, name (carta), air, overtime }]. */
export function scoringList(summary = {}, content = null) {
  const all = Array.isArray(summary.allTouchdowns) ? summary.allTouchdowns : (summary.touchdowns || []).map((t) => ({ side: 0, ...t }));
  return all.map((t) => {
    const def = content?.cardsById?.[t.cardId] || content?.unitsById?.[t.cardId] || content?.unitsById?.[t.unitDefId] || null;
    return { side: t.side === 1 ? 1 : 0, cardId: t.cardId || null, name: def?.name || 'Tropa', emoji: def?.emoji || '🏈', art: def?.art || null, air: !!t.air, overtime: !!t.overtime };
  });
}

function countUp(el, to, ms = 900) {
  const t0 = performance.now();
  const sign = to > 0 ? '+' : '';
  const stepFn = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const v = Math.round(to * (1 - Math.pow(1 - k, 3)));
    el.textContent = `${v > 0 ? sign : ''}${v}`;
    if (k < 1 && el.isConnected) requestAnimationFrame(stepFn);
  };
  requestAnimationFrame(stepFn);
}

/** Estadio nuevo a pantalla completa (banner del estadio). → Promise al cerrarse. */
export function showStadiumReveal(ctx, stadium, { reduced = false } = {}) {
  return new Promise((resolve) => {
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };
    const body = h('div.td-reveal', { style: { '--sc': stadium.theme?.primary || '#2e7d32' } },
      h(`div.td-reveal-rays${reduced ? '.is-still' : ''}`),
      h('div.td-reveal-ribbon', {}, '¡Nuevo estadio desbloqueado!'),
      h('div.td-reveal-art', {}, imgWithFallback(stadium.banner || stadium.diorama, { emoji: stadium.emoji || '🏟️', color: stadium.theme?.primary || '#2e7d32', className: 'td-reveal-img', alt: stadium.name })),
      h('h2.td-reveal-name', {}, `${stadium.emoji || '🏟️'} ${stadium.name}`),
      stadium.description ? h('p.td-reveal-desc', {}, stadium.description) : null,
      h('p.td-reveal-note', {}, 'Elígelo en la pantalla de Touchdown. ¡Solo cambia cómo se ve el campo!'));
    play('unlock');
    ctx.ui.modal.open({ content: body, className: 'td-reveal-modal', onClose: () => { try { ctx.touchdown?.markStadiumCelebrated?.(stadium.id); } catch { /* nada */ } resolve(); },
      actions: [{ label: '¡Genial!', primary: true, className: 'btn-big' }] });
  });
}

export default {
  id: 'touchdownResults', title: 'Resultados de Touchdown', showTopBar: false, showNav: false, music: null,

  mount(root, params = {}, ctx) {
    rootEl = root;
    const content = ctx.content;
    const save = ctx.store.get();
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* nada */ } };
    const reduced = !!save.settings?.reducedMotion || prefersReducedMotion();
    const s = params.summary || { result: 'draw', score: 0, enemyScore: 0 };
    const g = params.granted || {};
    // Online amistosa: como un amistoso (sin trofeos, cofre, premios ni Ronda de premio), pero contra un compañero.
    const draftOnline = !!params.online?.draft;   // Elección online: una amistosa con chip propio
    const friendly = !!params.online?.friendly || draftOnline;
    const practice = !!params.practice || !!g.practice || friendly;
    const playerName = params.online?.myNick || save.profile?.name || 'Tú';
    // Online por copas: copas Online Touchdown (su propio Camino), sin estadios, sin «¡Sin encajar! +5».
    const onlineRoad = !practice && g.onlineRoad && typeof g.onlineRoad === 'object' ? { mode: 'touchdown', ...g.onlineRoad } : null;
    const onlineRanked = !practice && !!params.online;
    // Elección sin conexión (design/draft §2.3): un amistoso contra la IA con los mazos de la elección.
    const draftLocal = !params.online && practice && (!!params.draft || !!s.draft);
    const copy = resultCopy(s, g, { playerName, practice, friendly, online: onlineRanked, draft: draftLocal || draftOnline });
    const td = content.touchdown || {};
    const stadium = td.stadiumsById?.[s.stadiumId || params.stadiumId] || (td.stadiums || []).find((x) => x.id === (s.stadiumId || params.stadiumId)) || td.stadiums?.[0] || null;
    registerFxLibrary(content);
    root.classList.add('td-results', `td-res-${copy.result}`);
    if (reduced) root.classList.add('td-reduced');

    // Cosméticos: celebración equipada (la que se usó en el combate) y avatar.
    const byId = (id) => (id ? content.cosmeticsById?.[id] || null : null);
    const eqDef = (type) => { try { return ctx.cosmetics?.equippedDef?.(type) || null; } catch { return null; } };
    const celebration = byId(params.cosmetics?.celebration) || eqDef('celebration');
    const avatar = eqDef('avatar') || content.cosmeticsById?.[save.profile?.avatar];
    const rival = String(s.opponent || 'Rival').replace(/\s*\(IA\)\s*$/, '');

    // ---------- Marcador ----------
    const scoreBox = h('div.td-res-score', {},
      h('div.td-res-team.is-me', {}, h('div.td-res-av', {}, imgWithFallback(avatar?.image, { emoji: avatar?.emoji || '🧒', color: '#3a8dff', className: 'td-res-av-img' })),
        h('span.td-res-name', {}, playerName), h('b.td-res-num', { dataset: { score: String(copy.score) } }, String(copy.score))),
      h('span.td-res-dash', {}, '-'),
      h('div.td-res-team.is-rival', {}, h('div.td-res-av', {}, h('span', {}, td.rivals?.avatarEmoji || '🏈')),
        h('span.td-res-name', {}, rival, h('small', {}, params.online ? ' 👥 Compañero' : ' 🤖 IA')), h('b.td-res-num', {}, String(copy.enemy))));
    const plays = scoringList(s, content);
    const playsBox = plays.length ? h('div.td-res-plays', { 'aria-label': `Touchdowns del partido: ${plays.length}` },
      h('div.td-res-plays-title', {}, `🏈 ${plays.length} touchdown${plays.length === 1 ? '' : 's'} en el partido`),
      h('div.td-res-plays-row', {}, plays.map((p) => h(`span.td-res-play.is-${p.side}`, { title: `${p.side === 0 ? playerName : rival}: ${p.name}` },
        imgWithFallback(p.art, { emoji: p.emoji, color: p.side === 0 ? '#3a8dff' : '#ff4d5e', className: 'td-res-play-img' }),
        p.air ? h('small', {}, '☁️') : null, p.overtime ? h('small', {}, '⏱️') : null)))) : null;

    // ---------- Trofeos ----------
    const trophyNum = h('b.td-res-tro-num', {}, '0');
    const tDelta = onlineRoad ? (Number.isFinite(Number(onlineRoad.delta)) ? Number(onlineRoad.delta) : 0) : g.trophyDelta;
    const tAfter = onlineRoad ? Number(onlineRoad.after) : g.trophiesAfter;
    // Online con copas: la caja de copas Online (antes → después, barra y protección) ya lo cuenta; sin ficha repetida.
    const showTrophies = !practice && !onlineRoad && !onlineRanked && Number.isFinite(g.trophyDelta);
    const trophies = showTrophies ? h(`div.td-res-trophies${tDelta < 0 ? '.neg' : ''}${onlineRoad ? '.is-online' : ''}`, {},
      h('span.td-res-tro-ic', {}, '🏆'), trophyNum, h('small', {}, onlineRoad ? 'copas Online Touchdown' : 'trofeos Touchdown'),
      !onlineRoad && g.shutout && g.trophyDelta > 0 ? h('span.td-res-chip.is-gold', {}, '¡Sin encajar! +5') : null,
      Number.isFinite(tAfter) ? h('span.td-res-total', {}, `Total: ${tAfter}`) : null) : null;
    // Caja con antes → después, barra al siguiente premio del Camino Online y «🛡️ Por debajo de 300…»; botón al Camino.
    const onlineBox = onlineRoad ? onlineRoadResultBox(ctx, onlineRoad) : null;
    const onlineRoadBtn = onlineRoad ? onlineRoadButton(ctx, 'touchdown', { cls: 'rs-road.td-res-road', onGo: () => settlePrize() }) : null;

    // ---------- Cofre (balones x/3) ----------
    let chestBox = null;
    if (!practice && g.chestProgress) {
      const earned = !!g.chestEarned;
      const balls = chestBalls(g.chestProgress, earned);
      const chestDef = content.rewards?.chestsById?.[g.chestEarned || g.chestProgress.chestId] || (td.chests || [])[0] || null;
      chestBox = h(`div.td-res-chest${earned ? '.is-earned' : ''}`, {},
        imgWithFallback(chestDef?.image, { emoji: '🎁', color: chestDef?.color || '#8d6e63', className: 'td-res-chest-img', alt: chestDef?.name || 'Cofre' }),
        h('div.td-res-chest-body', {},
          h('div.td-res-chest-title', {}, earned ? `¡${chestDef?.name || 'Cofre Touchdown'} conseguido!` : `${chestDef?.name || 'Cofre Touchdown'}: ${balls.filter((b) => b.on).length}/${balls.length}`),
          h('div.td-balls', { 'aria-hidden': 'true' }, balls.map((b) => h(`span.td-ball${b.on ? '.on' : ''}`))),
          h('small.dim', {}, earned ? (g.chestPending ? 'Tu cofrera está llena: te espera en el buzón de Cofres.' : 'Ya está en tus Cofres.') : `Gana ${balls.length} partidos para conseguir un cofre.`)));
    }

    // ---------- Premios ----------
    const reward = summaryToReward(g);
    const hasReward = !practice && (reward.gold || reward.xp || reward.chests.length || reward.cards.length || reward.cosmetics.length);
    const pillsHost = h('div.td-res-pills', {}, rewardPills(ctx, { ...reward, trophies: 0 }));
    // 3.5 Eventos: fichas del evento ganadas en este partido (su propia fila, para que la Ronda de premio no las repinte).
    const tokenGains = practice ? [] : takeTokenGains(ctx);
    const tokenRow = tokenGains.length ? h('div.pg-pills.td-res-tokens', {}, tokenGains.map((t) => tokenPill(ctx, t.eventId, t.gained, { plus: true }))) : null;
    const rewardsBox = hasReward || tokenRow ? h('div.td-res-rewards', {}, h('div.td-res-sec', {}, '🎁 Premios'), hasReward ? pillsHost : null, tokenRow) : null;

    // ---------- Ronda de premio ----------
    let prizeKey = null; let prizeBox = null; let prizeDone = true;
    const offer = !practice && g.prizeRound?.key ? (() => { try { return ctx.touchdown?.prizeRound?.(g.prizeRound.key) || null; } catch { return null; } })() : null;
    const showPrizeResult = (r) => {
      prizeDone = true;
      if (!prizeBox || !r) return;
      const extra = Math.max(0, r.bonus || 0);
      if (rewardsBox) { pillsHost.replaceChildren(rewardPills(ctx, { ...reward, gold: (reward.gold || 0) + extra, trophies: 0 })); }
      const q = tdMathConfig(content).prizeRound.questions;
      prizeBox.className = 'td-prize is-done';
      // replaceChildren convierte null en el texto «null»: solo se pasan nodos.
      prizeBox.replaceChildren(...[
        h('div.td-prize-title', {}, r.correct == null ? '💰 Monedas cobradas' : `💰 ${r.correct} de ${q} aciertos`),
        r.correct == null ? null : h('div.td-prize-mult', {}, r.mult > 1 ? `${prizeLabel(r.mult)}` : '¡Buen intento! Te llevas las monedas normales.'),
        h('div.td-prize-total', { dataset: { prizeTotal: String(r.total) } }, 'Monedas del partido: ',
          r.mult > 1 ? h('s', {}, String(r.base)) : null, r.mult > 1 ? ' → ' : null, h('b', {}, `💰 ${r.total}`)),
      ].filter(Boolean));
      if (r.bonus > 0) play('coin');
      if (window.__MR_TD_RESULTS) window.__MR_TD_RESULTS.prize = r;
    };
    if (offer) {
      prizeKey = offer.key; prizeDone = false;
      const cfg = tdMathConfig(content).prizeRound;
      let tables = stadiumTables(content, offer.stadiumId || stadium?.id);
      try { tables = ctx.touchdown?.mathTables?.(offer.stadiumId || stadium?.id) || tables; } catch { /* nada */ }
      const rows = [];
      for (let n = cfg.questions; n >= 1; n--) rows.push(h('li', {}, h('b', {}, `${n} acierto${n === 1 ? '' : 's'}:`), ` ${prizeLabel(prizeMultiplier(n, content))}`));
      const playBtn = h('button.btn.btn-primary.td-prize-play', { onclick: async () => {
        if (prizeDone) return;
        playBtn.disabled = true; skipBtn.disabled = true;
        play('click');
        let r = null;
        try { r = await runPrizeRound(ctx, { key: prizeKey, stadiumId: offer.stadiumId || stadium?.id }); } catch (e) { console.warn('[touchdownResults] ronda', e); }
        if (rootEl !== root) return;
        if (r) showPrizeResult(r); else { playBtn.disabled = false; skipBtn.disabled = false; }
      } }, '🧮 ¡Jugar la ronda!');
      const skipBtn = h('button.btn.btn-blue.btn-small.td-prize-skip', { onclick: () => {
        if (prizeDone) return;
        play('click');
        let r = null;
        try { r = ctx.touchdown?.claimPrizeRound?.(prizeKey, null) || null; } catch (e) { console.warn(e); }
        showPrizeResult(r || { base: offer.baseGold, mult: 1, total: offer.baseGold, bonus: 0, correct: null });
      } }, 'Cobrar sin jugar');
      prizeBox = h('div.td-prize', { dataset: { prizeKey } },
        h('div.td-prize-title', {}, '💰 ¡Ronda de premio!'),
        h('p.td-prize-text', {}, `Responde ${cfg.questions} multiplicaciones (tablas del ${tablesText(tables)}) y gana más monedas.`),
        h('ul.td-prize-table', {}, rows),
        h('div.td-prize-total', {}, 'Monedas del partido: ', h('b', {}, `💰 ${offer.baseGold}`)),
        h('div.td-prize-btns', {}, playBtn, skipBtn));
    }
    /** Si se sale sin jugar la ronda, se cobra el oro normal (ya estaba dado) y la ronda se cierra. */
    const settlePrize = () => {
      if (prizeDone || !prizeKey) return;
      let r = null;
      try { r = ctx.touchdown?.claimPrizeRound?.(prizeKey, null) || null; } catch { /* nada */ }
      showPrizeResult(r || { base: offer.baseGold, mult: 1, total: offer.baseGold, bonus: 0, correct: null });
    };
    const newStadiums = onlineRoad ? [] : (g.newStadiums || []).filter(Boolean);

    // ---------- Botones ----------
    const again = () => {
      play('click');
      // Elección: otra elección (parejas nuevas) con el mismo estadio y dificultad.
      if (draftLocal) { const sid0 = s.stadiumId || params.stadiumId || null; ctx.router.go('draft', { mode: 'touchdown', difficulty: params.difficulty || 'normal', ...(sid0 ? { stadiumId: sid0 } : {}) }, { replace: true }); return; }
      // Amistoso: mismo estadio y dificultad. Por trofeos: el estadio elegido. Antes, el Calentamiento del entrenador.
      const sid = practice ? (s.stadiumId || params.stadiumId || null) : (() => { try { return ctx.touchdown?.currentStadium?.()?.id || null; } catch { return null; } })();
      const p = practice ? { practice: true, difficulty: params.difficulty || 'normal', ...(sid ? { stadiumId: sid } : {}) } : {};
      // La ronda pendiente se cierra solo si de verdad empieza otro partido (si se cierra el calentamiento, sigue aquí).
      startTouchdownMatch(ctx, p, { stadiumId: sid, replace: true, beforeStart: settlePrize });
    };
    const again2 = friendly ? friendlyAgainParams(params.online) : null;
    const buttons = friendly ? h('div.td-res-buttons', {},
      again2 ? h(`button.btn.btn-primary.btn-big.td-res-friendly-again${draftOnline ? '.td-res-draft-again' : ''}`, { onclick: () => { play('click'); ctx.router.go('online', again2, { replace: true }); } }, draftOnline ? DRAFT_TEXT.again : '⚔️ Otra amistosa') : null,
      params.online.origin === 'clan'
        ? h('button.btn.btn-purple.btn-big.td-res-to-clan', { onclick: () => { play('click'); ctx.router.go('clan', {}, { replace: true }); } }, '🛡️ Volver al clan')
        : h('button.btn.btn-blue.btn-big.td-res-online-again', { onclick: () => { play('click'); ctx.router.go('online', { mode: 'touchdown', again: true }, { replace: true }); } }, '🌐 Sala de la clase'),
      h('button.btn.btn-blue.btn-big.td-res-home', { onclick: () => { play('click'); ctx.router.go('home', {}, { replace: true }); } }, '🏠 Inicio'))
      : h('div.td-res-buttons', {},
      // Online: «◀ Volver» lleva a la Sala de la clase; «Jugar otra partida» busca rival directamente.
      h('button.btn.btn-blue.btn-big.td-res-back', { onclick: () => { play('click'); settlePrize(); if (params.online) ctx.router.go('online', { mode: 'touchdown', again: true }, { replace: true }); else ctx.router.go('touchdown', { tab: 'road' }, { replace: true }); } }, '◀ Volver'),
      // Online: sin botón de jugar contra la IA (la revancha es siempre contra compañeros).
      params.online
        ? h('button.btn.btn-primary.btn-big.td-res-online-again', { onclick: () => { play('click'); settlePrize(); ctx.router.go('online', { mode: 'touchdown', again: true, autoSearch: true }, { replace: true }); } }, '🔎 Jugar otra partida')
        : h(`button.btn.btn-primary.btn-big.td-res-again${draftLocal ? '.td-res-draft-again' : ''}`, { onclick: again }, draftLocal ? DRAFT_TEXT.again : practice ? '🤝 Jugar otra vez' : '🏈 Jugar otra vez'));

    const card = h('div.td-res-card', {},
      h('div.td-res-stadium', {}, stadium ? `${stadium.emoji || '🏟️'} ${stadium.name}` : 'Touchdown Royale', draftOnline ? h('span.td-res-chip.td-res-friendly.td-res-draft', {}, DRAFT_TEXT.chipNoTrophies) : friendly ? h('span.td-res-chip.td-res-friendly', {}, '🤝 Amistosa · sin trofeos') : draftLocal ? h('span.td-res-chip.td-res-draft', {}, DRAFT_TEXT.chipNoTrophies) : practice ? h('span.td-res-chip', {}, '🤝 Amistoso') : null),
      h('h1.td-res-title', {}, copy.title),
      h('p.td-res-sub', {}, copy.sub),
      scoreBox,
      playsBox,
      ...copy.lines.map((t) => h('p.td-res-line', {}, t)),
      s.reason === 'rivalLeft' ? h('p.td-res-line.td-res-online', {}, s.result === 'win' ? 'Tu rival se ha ido de la partida: ¡ganas tú!' : 'Te desconectaste demasiado tiempo: gana tu rival.') : null,
      params.online?.statsLine ? h('p.td-res-line.td-res-online', {}, `${friendly ? '🤝' : '🌐'} ${params.online.statsLine}`) : null,
      trophies, onlineBox, onlineRoadBtn, chestBox,
      newStadiums.length ? h('div.td-res-newstadium', {}, `🏟️ ¡Nuevo estadio: ${newStadiums.map((x) => x.name).join(', ')}!`) : null,
      rewardsBox,
      prizeBox,
      buttons);
    const fx = h('div.td-res-fx', { 'aria-hidden': 'true' });
    root.append(h('div.td-res-bg', { style: { '--sc': stadium?.theme?.primary || '#2e7d32' } }, stadium?.banner ? imgWithFallback(stadium.banner, { emoji: '', color: 'transparent', className: 'td-res-bg-img' }) : null), fx, h('div.td-res-wrap', {}, card));

    // ---------- Secuencia ----------
    const at = (fn, ms) => { timers.push(setTimeout(() => { if (rootEl === root) fn(); }, reduced ? Math.min(ms, 120) : ms)); };
    if (copy.result === 'win') {
      play('crowdCheer');
      if (!reduced) for (let i = 0; i < 36; i++) fx.append(h('i.td-confetti', { style: { left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.12}s`, background: ['#3a8dff', '#ffd54f', '#ffffff', '#43a047'][i % 4] } }));
    } else if (copy.result === 'lose') play('crowdAww');
    if (trophies) at(() => { trophies.classList.add('show'); countUp(trophyNum, tDelta || 0, reduced ? 1 : 900); play(tDelta > 0 ? 'coin' : 'whoosh'); }, 450);
    if (onlineBox) at(() => { onlineBox.classList.add('show'); requestAnimationFrame(() => onlineBox._grow?.()); }, 650);
    if (chestBox) at(() => { chestBox.classList.add('show'); if (g.chestEarned) play('chestOpen'); }, 900);
    // Celebración equipada a pantalla completa (≤ 5 s, un toque la salta) solo al ganar.
    let celebDone = Promise.resolve();
    if (copy.result === 'win' && celebration) {
      // Rótulo bajo la escena (ronda 2 de QA: sin él, los dos tercios de abajo quedaban vacíos).
      const caption = h('div.td-celeb-caption', {},
        h('div.td-celeb-title', {}, '¡VICTORIA!'),
        h('div.td-celeb-name', {}, `${celebration.emoji ? `${celebration.emoji} ` : ''}${celebration.name || ''}`),
        tDelta > 0 ? h('div.td-celeb-troph', {}, `🏈 +${tDelta} ${onlineRoad ? 'copas Online Touchdown' : 'trofeos Touchdown'}`) : null);
      const host = h('div.rs-celebration.td-celebration', { 'aria-hidden': 'true' }, caption, h('div.fx-skip-hint', {}, 'Toca para saltar'));
      root.append(host);
      celebDone = new Promise((resolve) => {
        at(() => {
          if (!host.isConnected) { resolve(); return; }
          const w = host.clientWidth || 360; const hh = host.clientHeight || 640;
          // Personaje (a la izquierda) + avatar: el centro se corre a la derecha para que la pareja quede centrada.
          const A = Math.min(w, hh) * 0.27;
          const S = Math.max(60, Math.min(260, Math.max(A * 1.2, Math.min(w, hh) * 0.3)));
          const solo = !/pinguinos|duendes/.test(String(celebration.id || ''));
          const cx = solo ? Math.min(w - A * 0.62 - 10, w / 2 + S * 0.62) : w / 2;
          host.classList.add('show');
          root.classList.add('is-celebrating');
          let ctl = null;
          try {
            ctl = playCelebration(host, celebration, {
              reduced, play, skippable: true, center: { x: cx, y: hh * 0.38 }, avatarSize: A, iconAt: { x: w / 2, y: hh * 0.38, size: Math.min(w, hh) * 0.45 },
              avatar: { src: avatar?.image || null, emoji: avatar?.emoji || '🧒', color: '#3a8dff' }, playerName,
              trophies: tDelta > 0 ? tDelta : 0,
              deckSprites: (params.deck || []).map((id) => content.cardsById?.[id]).filter(Boolean).map((d) => ({ src: d.sprite || d.art, emoji: d.emoji, spell: d.type === 'spell' })),
            });
          } catch (e) { console.warn('[touchdownResults] celebración', e); }
          if (!ctl) { host.remove(); root.classList.remove('is-celebrating'); resolve(); return; }
          fxCtls.push(ctl);
          host.addEventListener('pointerdown', () => ctl.skip?.());
          ctl.done.then(() => { root.classList.remove('is-celebrating'); host.classList.add('hide'); setTimeout(() => host.remove(), 260); resolve(); });
        }, 250);
      });
    }
    // Estadio nuevo: revelación a pantalla completa (después de la celebración).
    if (newStadiums.length) {
      celebDone.then(() => new Promise((r) => at(r, 600))).then(async () => {
        for (const sd of newStadiums) { if (rootEl !== root) return; await showStadiumReveal(ctx, sd, { reduced }); }
      });
    }
    at(() => buttons.classList.add('show'), 600);
    try { ctx.audio?.playMusic?.(copy.result === 'win' ? 'victory' : 'menu'); } catch { /* nada */ }
    if (copy.result === 'win') timers.push(setTimeout(() => { if (ctx.router?.current === 'touchdownResults') { try { ctx.audio?.playMusic?.('menu'); } catch { /* nada */ } } }, 9000));
    window.__MR_TD_RESULTS = { summary: s, granted: g, practice, friendly, copy, prizeKey, prize: null };
  },

  unmount() {
    timers.forEach(clearTimeout); timers = [];
    for (const c of fxCtls.slice()) { try { c.stop?.(); } catch { /* nada */ } }
    fxCtls = []; rootEl = null;
    if (window.__MR_TD_RESULTS) window.__MR_TD_RESULTS = null;
  },
};
