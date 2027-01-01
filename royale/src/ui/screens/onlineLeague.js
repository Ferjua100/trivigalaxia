// Pantalla «Premios de la Liga Online» (id `onlineLeague`, design/competitive_online §4b): los premios PROPIOS del
// Competitivo Online (contra compañeros de clase; nunca IA). Tres bloques, siempre con algo que leer o que tocar:
//   1. Premio de fin de temporada: el pendiente de una temporada acabada (botón «Reclamar») y el que toca en la actual.
//   2. Premio por llegar a cada liga por primera vez: «Reclamar» / «✔ Reclamado» / «🔒 Llega a …» (texto, nunca botón muerto).
//   3. Premio por victoria (con su límite diario) y la protección de las ligas bajas, explicados con números del contenido.
// Con candado (menos copas Online de las que pide el contenido) explica cómo desbloquearlo y lleva a la sala Online.
// No toca el Competitivo contra la IA (save.competitive), ni las copas Online, ni los trofeos.
import { h, clear } from '../dom.js';
import { rewardPills, showRewardModal, summaryToReward, convertedPills, CONVERTED_NOTE } from './missions.js';
import { sfx } from './cosmeticArt.js';
import { revealCosmetics, revealItemsFromSummary } from './cosmeticReveal.js';
import { fmtLeagueN, leagueDaysLeftText, leagueDay, leagueDayChanged, leagueSeasonName } from '../../progression/onlineLeague.js';
import { currentOnlineSession } from '../onlineClient.js';
import { LEAGUE_TEXT, leagueTexts, leagueEmblem, leagueLockLines } from '../onlineLeagueView.js';

const f = fmtLeagueN;
const safe = (fn, fb) => { try { const v = fn(); return v ?? fb; } catch { return fb; } };
/** Premio de contenido → forma de rewardPills ({ gold, gems, chests, cosmetics }). Puro. */
export function leagueRewardShape(rw = {}) {
  const chests = [rw?.chest, ...(rw?.chests || [])].filter(Boolean);
  return { ...(Number(rw?.gold) > 0 ? { gold: Number(rw.gold) } : {}), ...(Number(rw?.gems) > 0 ? { gems: Number(rw.gems) } : {}), ...(Number(rw?.xp) > 0 ? { xp: Number(rw.xp) } : {}),
    ...(chests.length ? { chests } : {}), ...((rw?.cosmetics || []).length ? { cosmetics: rw.cosmetics.slice() } : {}) };
}
/** Estado de la fila de «primera vez» de una liga. Puro. → 'claimable' | 'claimed' | 'locked' */
export const firstRewardStatus = (it) => (it?.claimed ? 'claimed' : it?.claimable ? 'claimable' : 'locked');

async function showClaimed(ctx, sum, title, text) {
  const items = revealItemsFromSummary(sum, ctx.content);
  const shown = { ...sum, trophies: 0 };
  if (!items.length) { showRewardModal(ctx, { title, icon: '🏆', text, summary: shown }); return; }
  const { converted = [], cosmetics, ...rest } = summaryToReward(shown);
  void cosmetics;
  let extras = null;
  if (Object.values(rest).some((v) => (Array.isArray(v) ? v.length : v)) || converted.length) {
    const pills = rewardPills(ctx, rest);
    for (const p of convertedPills(ctx, converted)) pills.appendChild(p);
    extras = h('div.cr-extras', {}, h('div.cr-extras-title', {}, 'Y además:'), pills,
      (sum.chests?.length || sum.pendingChests?.length) ? h('p.pg-reward-note', {}, '🎁 Los cofres te esperan en la sección de Cofres.') : null,
      converted.length ? h('p.pg-reward-note.is-warn', {}, CONVERTED_NOTE) : null);
  }
  await revealCosmetics(ctx, items, { title, source: 'onlineLeague', extras });
}

let st = null;
// «🏆 Volver a la Liga» lleva a ⚔️ Jugar con Competitivo; la flecha «‹» vuelve a 🎁 Premios (design/online_menu §4.5).
const goLobby = (ctx) => ctx.router.go('online', { mode: 'league', tab: 'play' }, { replace: true });
const goPrizes = (ctx) => ctx.router.go('online', { again: true, tab: 'prizes' }, { replace: true });

function render(ctx) {
  if (!st) return;
  const { root } = st;
  const L = ctx.onlineLeague;
  const cfg = L.config();
  const t = leagueTexts(cfg);
  const keep = root.scrollTop || 0;   // quien se desplaza es la pantalla (.screen): al repintar tras reclamar no salta arriba
  clear(root);
  root.classList.add('olr-page');   // sin pisar las clases del router (.screen, .screen-in)
  const header = h('div.eco-head', {},
    h('button.eco-back', { 'aria-label': 'Volver a los premios Online', onclick: () => { sfx(ctx, 'click'); goPrizes(ctx); } }, '‹'),
    h('h1.eco-title', {}, h('span.eco-title-icon', {}, '🏆'), LEAGUE_TEXT.rewardsTitle));

  // ---- Con candado: cómo se desbloquea (nunca una pantalla vacía).
  if (!L.isUnlocked()) {
    const up = L.unlockProgress();
    const lines = leagueLockLines(cfg, up);
    const pct = Math.max(0, Math.min(100, Math.round((up.best / Math.max(1, up.need)) * 100)));
    root.append(header, h('div.olr-scroll', {}, h('div.olr-card.olr-locked', {},
      h('div.olr-lock-icon', {}, '🔒'),
      h('p.olr-lock-intro', {}, t.lockIntro),
      h('div.cp-bar.cp-bar-trophy.is-big.olg-lock-bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(up.need), 'aria-valuenow': String(Math.min(up.best, up.need)) },
        h('div.cp-bar-fill', { style: { '--p': pct / 100 } }), h('span.cp-bar-label', {}, lines.bar || `${f(up.best)} / ${f(up.need)} copas Online`)),
      h('p.olr-lock-how', {}, t.lockHow), h('p.olr-lock-left', {}, lines.left),
      h('button.btn.btn-primary.btn-big.olr-go', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('online', {}, { replace: true }); } }, '🌐 Ir a la sala Online'))));
    return;
  }

  const rw = L.rewards();
  const pr = L.progress();
  const stt = L.state();
  const started = stt.season.index >= 0;
  // Los días que quedan solo se dicen con la hora del servidor (st.now); sin ella, solo el nombre de la temporada.
  const season = started ? (st.now ? safe(() => L.season(st.now), null) : { name: safe(() => leagueSeasonName(cfg, stt.season.index), 'Temporada'), daysLeft: null }) : null;

  // ---- 1. Fin de temporada.
  const seasonCard = h('section.olr-card.olr-season', {},
    h('h2.olr-h', {}, '🏁 Premio de fin de temporada'),
    season ? h('p.olr-sub', {}, season.daysLeft != null ? `${season.name} · ${leagueDaysLeftText(season.daysLeft)}` : season.name) : h('p.olr-sub', {}, 'La temporada empieza al entrar en la sala Online con conexión.'),
    rw.season ? h('div.olr-row.is-claimable.olr-season-pending', {},
      h('div.olr-row-text', {}, h('b', {}, rw.season.rewards.length > 1 ? `¡Tienes ${rw.season.rewards.length} premios de temporada!` : '¡Tienes un premio de temporada!'),
        rewardPills(ctx, { gold: rw.season.gold, gems: rw.season.gems, chests: rw.season.chests }, { small: true })),
      h('button.btn.btn-green.olr-claim.olr-claim-season', { onclick: () => claimSeason(ctx) }, 'Reclamar')) : null,
    rw.current ? h('div.olr-row.olr-season-now', {},
      leagueEmblem(rw.current.league, 'is-tiny'),
      h('div.olr-row-text', {}, h('b', {}, `Al acabar la temporada (mejor liga: ${rw.current.league.name})`), rewardPills(ctx, leagueRewardShape(rw.current.reward), { small: true })))
      : h('p.olr-hint', {}, 'Juega al menos una partida de liga esta temporada para llevarte el premio del final.'),
    h('p.olr-hint', {}, t.seasonHint));

  // ---- 2. Primera vez en cada liga.
  const list = h('div.olr-list', {}, rw.first.map((it) => {
    const s = firstRewardStatus(it);
    const lg = it.league;
    return h(`div.olr-row.olr-first.is-${s}`, { dataset: { league: lg.id, status: s } },
      leagueEmblem(lg, 'is-tiny'),
      h('div.olr-row-text', {}, h('b', {}, `Liga ${lg.name}`), h('small', {}, lg.minPoints > 0 ? `desde ${f(lg.minPoints)} puntos de liga` : 'al empezar'),
        rewardPills(ctx, leagueRewardShape(lg.firstReward), { small: true })),
      s === 'claimable' ? h('button.btn.btn-green.olr-claim', { dataset: { league: lg.id }, onclick: () => claimFirst(ctx, lg) }, 'Reclamar')
        : s === 'claimed' ? h('span.olr-state.is-claimed', {}, '✔ Reclamado')
          : h('span.olr-state.is-locked', {}, `🔒 Te faltan ${f(Math.max(0, lg.minPoints - pr.points))} puntos`));
  }));
  const firstCard = h('section.olr-card.olr-firsts', {},
    h('h2.olr-h', {}, '🎁 Premio por llegar a cada liga'),
    h('p.olr-sub', {}, `Se da una sola vez por liga. Ahora tienes ${f(pr.points)} puntos de liga (Liga ${pr.league.name}).`), list);

  // ---- 3. Premio por victoria y protección.
  const mr = cfg.matchRewards || {};
  const maxWins = Number(mr.dailyRewardedWins) || 0;
  const winsToday = st.now ? (!leagueDayChanged(stt.day?.n, leagueDay(st.now)) ? Math.min(maxWins, Number(stt.day?.wins) || 0) : 0) : null;
  const safeLeagues = cfg.leagues.filter((l) => !(Number(l.loss) > 0)).map((l) => l.name);
  const winCard = h('section.olr-card.olr-wins', {},
    h('h2.olr-h', {}, '⚔️ Premio por victoria'),
    h('div.olr-row', {}, h('div.olr-row-text', {}, h('b', {}, 'Cada victoria de liga'), rewardPills(ctx, leagueRewardShape(mr.win), { small: true }))),
    maxWins > 0 ? h('p.olr-hint', {}, `Las ${maxWins} primeras victorias de cada día dan el premio completo; después solo experiencia. Los puntos de liga cuentan siempre.`) : null,
    winsToday != null && maxWins > 0 ? h('p.olr-hint.olr-today', {}, LEAGUE_TEXT.todayRewards(winsToday, maxWins)) : null,
    safeLeagues.length ? h('p.olr-hint.olr-protect', {}, `🛡️ En ${safeLeagues.join(' y ')} no se pierden puntos al perder.${Number(cfg.protection?.lossCapPerDay) > 0 ? ` Y nunca más de ${f(cfg.protection.lossCapPerDay)} puntos en un día.` : ''}`) : null,
    h('p.olr-hint.is-dim', {}, t.unchanged));

  root.append(header, h('div.olr-scroll', {}, seasonCard, firstCard, winCard,
    h('button.btn.btn-primary.btn-big.olr-go', { onclick: () => { sfx(ctx, 'click'); goLobby(ctx); } }, LEAGUE_TEXT.backToLeague)));
  if (keep) root.scrollTop = keep;
}

async function claimFirst(ctx, lg) {
  if (!st || st.busy) return;
  st.busy = true;
  try {
    const sum = safe(() => ctx.onlineLeague.claimFirst(lg.id), null);
    if (!sum) { sfx(ctx, 'error'); ctx.ui.toast?.show('Ese premio todavía no se puede reclamar.', { icon: '🔒', type: 'warn' }); return; }
    await showClaimed(ctx, sum, `¡Liga ${lg.name}!`, `Premio por llegar a la Liga ${lg.name} en la Liga Online.`);
  } finally { if (st) { st.busy = false; render(ctx); } }
}
async function claimSeason(ctx) {
  if (!st || st.busy) return;
  st.busy = true;
  try {
    const sum = safe(() => ctx.onlineLeague.claimSeason(), null);
    if (!sum) { sfx(ctx, 'error'); return; }
    await showClaimed(ctx, sum, 'Premio de temporada', 'Premio de fin de temporada de la Liga Online.');
  } finally { if (st) { st.busy = false; render(ctx); } }
}

export default {
  id: 'onlineLeague', title: 'Premios de la Liga Online', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    // Hora del servidor si hay sesión online viva (solo para enseñar los días que quedan; la temporada no se mueve aquí).
    let now = null;
    try { const n = Number(currentOnlineSession()?.fb?.serverNow?.()); if (Number.isFinite(n) && n > 0) now = n; } catch { now = null; }
    st = { root, now: Number.isFinite(params.now) ? params.now : now, busy: false };
    if (!ctx.onlineLeague?.enabled?.()) { ctx.router.go('online', {}, { replace: true }); return; }
    try { ctx.onlineLeague.ensure(); } catch { /* nada */ }
    render(ctx);
    let t = null;
    const refresh = () => { clearTimeout(t); t = setTimeout(() => { if (st?.root === root && !st.busy && !ctx.ui.modal?.count && !document.querySelector('.cr-overlay')) render(ctx); }, 250); };
    st.offs = ['onlineLeague:result', 'onlineLeague:seasonEnded', 'onlineLeague:claimed'].map((e) => ctx.bus.on(e, refresh));
  },
  unmount() { (st?.offs || []).forEach((fn) => fn?.()); st = null; },
};
