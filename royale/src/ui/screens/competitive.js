// Pantalla «Competitivo — Arena de Campeones» (2.0). Un único inicio sencillo (nada de menús infinitos):
//   bloqueado → candado con barra «trofeos / 10.000» y botón a la Subida de trofeos;
//   desbloqueado → emblema + división + barra de puntos, ¡Batalla! (Rival IA), Temporada, y 3 botones: Ligas y premios,
//   Clasificación (tú + 49 Rivales IA) y Estadísticas (con historial de temporadas y mejores resultados).
// params: { fromBattle? } → al volver de una batalla anima los puntos y la subida/bajada.
import { clear } from '../dom.js';
import { h, imgWithFallback, sfx, rewardPills, sparkles } from '../components/shell.js';
import { startLadder } from './play.js';
import { emblemEl, rankVars, progressBar, lockedSummary, playResultReveal, fmtN } from './competitiveFx.js';
import { daysLeftText, dayNumber, rankLabel } from '../../progression/competitive.js';
import { now as clockNow } from '../../core/time.js';
import { LEAGUE_TEXT } from '../onlineLeagueView.js';

let rootEl = null;
let offs = [];

const dateText = (d) => { try { return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }); } catch { return ''; } };
const chestName = (ctx, id) => ctx.content.rewards?.chestsById?.[id]?.name || 'Cofre';
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

function header(ctx, sub = 'Arena de Campeones') {
  return h('div.screen-header.cp-header', {},
    h('button.btn.btn-icon.btn-small.btn-blue.back-btn', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); ctx.router.back('home'); } }, '←'),
    h('span.screen-header-icon', {}, '🏆'),
    h('h1', {}, 'Competitivo', h('small.cp-header-sub', {}, sub)));
}

// Enlace al OTRO competitivo (design/competitive_online §7): el Competitivo Online se juega contra compañeros de clase
// en la sala Online y tiene su propio progreso. Aquí (contra la IA) nada cambia. null si no hay sala Online.
function onlineLink(ctx) {
  let on = false; try { on = !!ctx.onlineLeague?.enabled?.() && (ctx.router?.has?.('online') ?? true); } catch { on = false; }
  if (!on) return null;
  return h('button.btn.btn-blue.cp-online-link', { onclick: () => { sfx(ctx, 'tap'); ctx.router.go('online', { mode: 'league', explainLock: true }); } }, LEAGUE_TEXT.fromAiLink);
}

// ------------------------------------------------------------------ Bloqueado
function lockedView(ctx) {
  const s = lockedSummary(ctx);
  const ranks = ctx.content.competitive?.ranks || [];
  return h('div.page.cp-page.is-locked', {},
    header(ctx),
    h('section.cp-card.cp-locked', {},
      h('div.cp-locked-top', {}, emblemEl(ranks[0], 'is-big.is-dim'), h('span.cp-lock-icon', { 'aria-hidden': 'true' }, '🔒')),
      h('h2', {}, 'Competitivo — Arena de Campeones'),
      h('p.cp-locked-text', {}, ctx.content.competitive?.mode?.lockedCard?.text || 'Llega a 10.000 trofeos para entrar.'),
      progressBar(s.pct, s.label, 'cp-bar-trophy.is-big'),
      h('p.cp-left', {}, s.leftText),
      h('button.btn.btn-primary.btn-big.cp-cta', { onclick: () => { sfx(ctx, 'deploy'); startLadder(ctx); } }, '🏆 Jugar a la Subida de trofeos'),
      h('div.cp-locked-ranks', {}, h('div.cp-mini-title', {}, `${ranks.length} ligas te esperan`), h('div.cp-locked-emblems', {}, ranks.map((r) => h('div.cp-mini-rank', {}, emblemEl(r, 'is-mini.is-dim'), h('span', {}, r.name))))),
      h('p.cp-honesty', {}, '🤖 En este modo todos los rivales son IA (robots del juego). Aquí no hay jugadores online.'),
      onlineLink(ctx)));
}

// ------------------------------------------------------------------ Desbloqueado
function rankCard(ctx) {
  const st = ctx.competitive.state();
  const pr = ctx.competitive.progress();
  const rank = pr.rank;
  const capCfg = ctx.content.competitive?.protection?.lossCapPerDay?.points || 0;
  const capHit = capCfg > 0 && st.lossToday?.points >= capCfg && st.lossToday?.day === dayNumber(clockNow());
  const shieldMax = ctx.content.competitive?.protection?.rankShield?.losses || 3;
  return h('section.cp-card.cp-rank', { style: rankVars(rank), dataset: { rank: rank?.id || '' } },
    h('div.cp-rank-glow', { 'aria-hidden': 'true' }),
    emblemEl(rank, 'is-hero'),
    h('div.cp-rank-info', {},
      h('div.cp-rank-league', {}, `Liga ${rank?.name || ''}`),
      h('div.cp-rank-div', {}, pr.division?.name || ''),
      h('div.cp-rank-points', {}, h('b', { dataset: { points: String(st.points) } }, fmtN(st.points)), ' puntos'),
      progressBar(pr.pct, pr.next ? `${fmtN(st.points)} / ${fmtN(pr.to)} pts` : '¡La liga más alta!', 'cp-rank-bar'),
      h('div.cp-rank-next', {}, pr.next ? `Faltan ${fmtN(pr.toGo)} puntos para ${pr.next.name}` : '¡Eres Leyenda! Defiende tu puesto.'),
      h('div.cp-chips', {},
        h(`span.cp-chip.cp-shield${st.shield ? '' : '.is-off'}`, { title: 'Escudo: derrotas que no restan puntos al subir de liga' }, '🛡️ ', [...Array(shieldMax)].map((_, i) => h(`span.cp-shield-piece${i < st.shield ? '.on' : ''}`))),
        h(`span.cp-chip.cp-streak${st.streak >= 2 ? '.is-hot' : ''}`, { title: 'Victorias seguidas' }, `🔥 Racha ${st.streak}`),
        capHit ? h('span.cp-chip.cp-cap', {}, '😴 Hoy ya no pierdes más puntos') : null)));
}

function seasonCard(ctx) {
  const s = ctx.competitive.season();
  const st = ctx.competitive.state();
  const rw = ctx.competitive.nextSeasonReward();
  const best = ctx.content.competitive?.ranks?.[st.season.bestRankIndex];
  return h('button.cp-card.cp-season', { onclick: () => { sfx(ctx, 'tap'); openSeason(ctx); }, 'aria-label': `Temporada: ${s.name}` },
    h('div.cp-season-top', {}, h('span.cp-season-icon', {}, '📅'), h('div', {}, h('div.cp-season-name', {}, s.name), h('div.cp-season-left', {}, s.aheadOfClock ? `Termina el ${dateText(s.end)} (la fecha del aparato cambió)` : `${daysLeftText(s.daysLeft)} · termina el ${dateText(s.end)}`)), h('span.cp-go', {}, '▶')),
    rw ? h('div.cp-season-reward', {}, h('span.cp-mini-title', {}, `Premio de temporada (mejor liga: ${best?.name || ''})`),
      rewardPills(ctx, { gold: rw.gold, gems: rw.gems, chest: rw.chest }, { max: 3 })) : null);
}

/** Explica el reinicio suave de la temporada: de cuántos puntos a cuántos y por qué (los trofeos no cambian). */
function resetLine(ctx, p) {
  const comp = ctx.content.competitive;
  let from = Number(p.finalPoints);
  if (!Number.isFinite(from)) { try { from = Number((ctx.competitive.state()?.history || []).find((x) => x.index === p.seasonIndex)?.finalPoints); } catch { from = NaN; } }
  let to = Number(p.resetPoints);
  if (!Number.isFinite(to)) { try { to = Number(ctx.competitive.state()?.points); } catch { to = NaN; } }
  if (!Number.isFinite(from) || !Number.isFinite(to) || to >= from) return null;
  return h('span.cp-pending-reset', {}, `🔄 Temporada nueva: tus puntos bajan de ${fmtN(from)} a ${fmtN(to)} (${rankLabel(comp, to)}) para que todos vuelvan a subir. ${comp?.ranksById?.[p.rankId]?.name ? `¡Tu emblema de ${comp.ranksById[p.rankId].name} queda en tu historial` : '¡Tu récord queda en tu historial'} y tus trofeos 🏆 no cambian!`);
}

function pendingRewardBanner(ctx) {
  const p = ctx.competitive.pendingSeasonReward();
  if (!p) return null;
  const all = [p, ...(p.extra || [])];
  const gold = all.reduce((a, r) => a + (r.gold || 0), 0); const gems = all.reduce((a, r) => a + (r.gems || 0), 0);
  const el = h('section.cp-card.cp-pending', {},
    h('div.cp-pending-icon', {}, imgWithFallback(ctx.content.rewards?.chestsById?.[p.chest]?.image, { emoji: '🎁', color: '#7e57c2', className: 'cp-pending-img' })),
    h('div.cp-pending-text', {}, h('b', {}, `¡Fin de la ${p.seasonName}!`), h('span', {}, `Llegaste a ${ctx.content.competitive?.ranksById?.[p.rankId]?.name || ''}. Recoge tu premio: ${fmtN(gold)} 💰 · ${fmtN(gems)} 💎${p.chest ? ` · ${chestName(ctx, p.chest)}` : ''}`),
      resetLine(ctx, p)),
    h('button.btn.btn-primary.cp-claim', { onclick: () => {
      const r = ctx.competitive.claimSeasonReward();
      if (!r) return;
      sfx(ctx, 'snd_seasonEnd'); sfx(ctx, 'coin');
      const chestBit = !r.chests.length ? '' : r.chestsPending >= r.chests.length
        ? ` y ${r.chests.length === 1 ? 'un cofre que' : `${r.chests.length} cofres que`} te ${r.chests.length === 1 ? 'espera' : 'esperan'} en Cofres (abre uno para hacer sitio)`
        : ` y ${r.chests.length === 1 ? 'un cofre listo' : `${r.chests.length} cofres listos`} para abrir`;
      ctx.ui.toast.show(`¡Premio de temporada! +${fmtN(r.gold)} 💰 +${fmtN(r.gems)} 💎${chestBit}`, { icon: '🎁', type: 'success', duration: 4500 });
      render(ctx);
    } }, '🎁 Recoger'));
  sparkles(el, 5);
  return el;
}

function deckProblem(ctx) {
  let ok = true;
  try { const deck = ctx.decks?.getActive?.() || []; ok = ctx.decks?.isValid ? ctx.decks.isValid(deck) : deck.length === 8; } catch { ok = false; }
  return ok ? null : 'Tu mazo de batalla necesita 8 cartas distintas.';
}

/** Ventana «Tu Rival IA» antes de la batalla (sin esperas falsas: el rival se elige al momento). */
function openMatch(ctx) {
  const problem = deckProblem(ctx);
  if (problem) {
    ctx.ui.modal.open({ title: '🃏 Revisa tu mazo', content: h('p', {}, problem), actions: [{ label: 'Volver' }, { label: 'Ir a Mazos', primary: true, onClick: () => ctx.router.go('cards', { tab: 'decks' }) }] });
    return;
  }
  const m = ctx.competitive.findOpponent();
  const comp = ctx.content.competitive;
  const myRank = ctx.competitive.rank();
  const oppRank = comp.ranksById?.[m.rankId] || myRank;
  const st = ctx.competitive.state();
  const save = ctx.store.get();
  const avatar = ctx.content.cosmeticsById?.[save.cosmetics?.equipped?.avatar || save.profile?.avatar];
  const side = (cls, name, pic, rank, line, badge) => h(`div.cp-vs-side.${cls}`, { style: rankVars(rank) },
    h('div.cp-vs-pic', {}, pic, emblemEl(rank, 'is-badge')), h('div.cp-vs-name', {}, name), badge, h('div.cp-vs-line', {}, line));
  const body = h('div.cp-match', {},
    h('div.cp-vs', {},
      side('me', save.profile?.name || 'Tú', imgWithFallback(avatar?.image, { emoji: avatar?.emoji || '🧒', color: '#3a8dff', className: 'cp-vs-img' }), myRank, `${ctx.competitive.division()?.name || ''} · ${fmtN(st.points)} pts`, null),
      h('div.cp-vs-mid', {}, 'VS'),
      side('opp', m.name, h('div.cp-vs-img.cp-robot', {}, comp.rivals?.avatarEmoji || '🤖'), oppRank, `${oppRank?.name || ''} · ≈ ${fmtN(m.rating)} pts`, h('span.cp-ai-badge', {}, comp.rivals?.badge || '🤖 IA'))),
    h('p.cp-match-note', {}, `⚖️ Cartas, torres y tropa de torre a nivel ${m.level} para los dos: ¡gana quien juega mejor!`),
    h('p.cp-honesty', {}, '🤖 Es un Rival IA: un robot del juego que juega como un rival de tu liga. En este modo no hay jugadores online.'));
  ctx.ui.modal.open({ title: 'Tu Rival IA', content: body, className: 'cp-modal.cp-match-modal',
    actions: [{ label: 'Volver' }, { label: '⚔️ ¡A luchar!', primary: true, className: 'btn-big', onClick: () => { sfx(ctx, 'deploy'); ctx.competitive.startBattle(m); } }] });
}

// ------------------------------------------------------------------ Ventanas: Ligas, Temporada, Clasificación, Estadísticas
function rewardLine(ctx, r = {}) {
  const parts = [];
  if (r.gold) parts.push(`${fmtN(r.gold)} 💰`);
  if (r.gems) parts.push(`${fmtN(r.gems)} 💎`);
  if (r.chest) parts.push(chestName(ctx, r.chest));
  return parts.join(' · ') || '—';
}
export function openLeagues(ctx) {
  const comp = ctx.content.competitive;
  const st = ctx.competitive.state();
  const cur = ctx.competitive.rank();
  const rows = comp.ranks.map((r) => {
    const reached = st.ranksReached.includes(r.id);
    const cos = (r.cosmetics || []).map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean);
    return h(`div.cp-league-row${reached ? '.is-reached' : '.is-locked'}${r.id === cur?.id ? '.is-current' : ''}`, { style: rankVars(r), dataset: { rank: r.id } },
      emblemEl(r, reached ? 'is-mid' : 'is-mid.is-dim'),
      h('div.cp-league-info', {},
        h('div.cp-league-name', {}, r.name, r.id === cur?.id ? h('span.cp-here', {}, 'Estás aquí') : null, !reached ? h('span.cp-lock-mini', {}, '🔒') : null),
        h('div.cp-league-divs', {}, `Desde ${fmtN(r.minPoints)} pts · ${(r.divisions || []).map((d) => d.name.replace(`${r.name} `, '')).join(' · ')}`),
        h('div.cp-league-rw', {}, h('span', {}, '⭐ Al llegar: '), rewardLine(ctx, r.firstReachReward)),
        h('div.cp-league-rw', {}, h('span', {}, '📅 Fin de temporada: '), rewardLine(ctx, r.seasonReward)),
        cos.length ? h('div.cp-league-cos', {}, cos.map((c) => h(`span.cp-cos-chip${ctx.cosmetics?.isOwned?.(c.id) ? '.is-owned' : ''}`, { title: c.description || '' }, `${ctx.cosmetics?.isOwned?.(c.id) ? '✔ ' : ''}${c.name}`))) : null));
  });
  const p = ctx.content.competitive.points || {};
  const body = h('div.cp-leagues', {},
    h('p.cp-modal-intro', {}, `Gana para sumar puntos (de +${comp.ranks.at(-1)?.points?.win} a +${comp.ranks[0]?.points?.win}). Desde la 2.ª victoria seguida, racha de +${p.streak?.bonusPerWin || 4} hasta +${p.streak?.max || 12}. Los premios de liga son exclusivos: nunca salen en cofres ni en la tienda.`),
    h('div.cp-league-list', {}, rows),
    h('div.cp-protect', {}, h('b', {}, '🛡️ Protecciones'),
      h('ul', {},
        h('li', {}, 'En Aspirante, Bronce y Plata nunca bajas de liga.'),
        h('li', {}, `Al subir de liga, escudo de ${comp.protection?.rankShield?.losses || 3} derrotas que no restan puntos.`),
        h('li', {}, 'Una derrota en el suelo de una división no te baja.'),
        h('li', {}, `Como mucho pierdes ${comp.protection?.lossCapPerDay?.points || 60} puntos al día.`))));
  return ctx.ui.modal.open({ title: '🏅 Ligas y premios', content: body, className: 'modal-wide.cp-modal' });
}
export function openSeason(ctx) {
  const comp = ctx.content.competitive;
  const s = ctx.competitive.season();
  const st = ctx.competitive.state();
  const best = comp.ranks[st.season.bestRankIndex];
  const rw = ctx.competitive.nextSeasonReward();
  const curRank = ctx.competitive.rank();
  const resetTo = comp.seasons?.softReset?.table?.[curRank?.id];
  const body = h('div.cp-season-modal', {},
    h('div.cp-season-hero', {}, h('div.cp-season-big', {}, s.name), h('div.cp-season-dates', {}, `Temporada ${s.number} · del ${dateText(s.start)} al ${dateText(s.end)}`),
      h('div.cp-season-days', {}, s.aheadOfClock ? `La fecha del aparato cambió: esta temporada sigue hasta el ${dateText(s.end)}.` : daysLeftText(s.daysLeft))),
    progressBar(Math.max(0, (s.lengthDays - s.daysLeft) / s.lengthDays), `Día ${s.dayInSeason + 1} de ${s.lengthDays}`, 'cp-season-bar'),
    h('div.cp-season-block', {}, h('b', {}, `Tu mejor liga esta temporada: ${best?.name || ''}`), h('div', {}, 'Premio al terminar: '), rw ? rewardPills(ctx, { gold: rw.gold, gems: rw.gems, chest: rw.chest }, { max: 3 }) : null,
      h('p.dim', {}, 'El premio es el de la MEJOR liga que alcances en la temporada, aunque luego bajes.')),
    h('div.cp-season-block', {}, h('b', {}, '🔄 Al empezar la siguiente temporada'),
      h('p', {}, resetTo == null ? 'En tu liga tus puntos se quedan igual.' : `Tus puntos bajan un poco: como mucho empezarás con ${fmtN(resetTo)} puntos.`),
      h('p.cp-safe', {}, '🏆 Tus trofeos, arenas, cartas y premios NUNCA se tocan.')),
    h('p.dim', {}, 'Las temporadas duran 28 días y siguen el calendario de este dispositivo.'));
  return ctx.ui.modal.open({ title: '📅 Temporada', content: body, className: 'cp-modal' });
}
export function openLeaderboard(ctx) {
  const comp = ctx.content.competitive;
  const lb = ctx.competitive.leaderboard();
  const row = (r) => h(`div.cp-lb-row${r.isMe ? '.is-me' : ''}`, { style: rankVars(comp.ranksById?.[r.rankId]) },
    h('span.cp-lb-pos', {}, `${r.pos}.`),
    emblemEl(comp.ranksById?.[r.rankId], 'is-tiny'),
    // El distintivo «IA» va al lado: sin repetir « (IA)» en el nombre, que así cabe entero en el móvil.
    h('span.cp-lb-name', { title: r.name }, r.isMe ? `${r.name} (Tú)` : r.isAI ? String(r.name).replace(/\s*\(IA\)\s*$/, '') : r.name),
    r.isAI ? h('span.cp-ai-badge', {}, 'IA') : null,
    h('span.cp-lb-pts', {}, `${fmtN(r.points)} pts`));
  const list = [...lb.top.map(row)];
  if (lb.around.length) { list.push(h('div.cp-lb-gap', {}, '…')); list.push(...lb.around.map(row)); }
  const body = h('div.cp-lb', {},
    h('p.cp-honesty', {}, comp.mode?.honesty?.leaderboardNote || 'Clasificación local de este modo: tú y 49 rivales IA. Aquí no hay jugadores online.'),
    h('div.cp-lb-me', {}, `Tu puesto: ${lb.me.pos}.º de ${lb.rows.length}`),
    h('div.cp-lb-list', {}, list),
    h('p.dim', {}, 'Los Rivales IA avanzan un poco cada día de la temporada. Su progreso no depende de lo que hagas tú.'));
  return ctx.ui.modal.open({ title: '📊 Clasificación', content: body, className: 'cp-modal' });
}
export function openStats(ctx) {
  const comp = ctx.content.competitive;
  const st = ctx.competitive.state();
  const ss = ctx.competitive.seasonStats();
  const L = st.lifetime;
  const bests = ctx.competitive.bests();
  const fav = ss.favoriteCardId ? ctx.content.cardsById?.[ss.favoriteCardId] : null;
  const stat = (label, value) => h('div.cp-stat', {}, h('b', {}, value), h('span', {}, label));
  const hist = st.history || [];
  const body = h('div.cp-stats', {},
    h('div.cp-stats-sec', {}, h('h3', {}, '📅 Esta temporada'),
      h('div.cp-stat-grid', {},
        stat('batallas', fmtN(ss.battles)), stat('victorias', fmtN(ss.wins)), stat('derrotas', fmtN(ss.losses)), stat('empates', fmtN(ss.draws)),
        stat('aciertos de mates', ss.mathAccuracy == null ? '—' : `${ss.mathAccuracy}%`), stat('mejor racha', fmtN(ss.bestStreak)), stat('coronas', fmtN(ss.crowns)),
        stat('carta favorita', fav ? `${fav.emoji || '🃏'} ${fav.name}` : '—'))),
    h('div.cp-stats-sec', {}, h('h3', {}, '⭐ Mejores resultados'),
      h('div.cp-stat-grid', {},
        stat('mejor liga', bests.bestRank ? `${bests.bestRank.emoji} ${bests.bestRank.name}` : '—'), stat('más puntos', fmtN(bests.bestPoints)),
        stat('racha más larga', fmtN(bests.bestStreak)), stat('mejor precisión', bests.bestAccuracy ? `${bests.bestAccuracy}%` : '—'),
        stat('temporadas en Leyenda', fmtN(bests.legendSeasons)))),
    h('div.cp-stats-sec', {}, h('h3', {}, '🏅 Toda la vida'),
      h('div.cp-stat-grid', {},
        stat('victorias', fmtN(L.wins)), stat('derrotas', fmtN(L.losses)), stat('empates', fmtN(L.draws)),
        stat('% victorias', `${pct(L.wins, L.wins + L.losses + L.draws)}%`), stat('temporadas jugadas', fmtN(L.seasonsPlayed)))),
    h('div.cp-stats-sec', {}, h('h3', {}, '📜 Historial de temporadas'),
      hist.length ? h('div.cp-history', {}, hist.map((x) => {
        const r = comp.ranks[x.bestRankIndex];
        return h('div.cp-hist-item', { style: rankVars(r), dataset: { season: String(x.index) } }, emblemEl(r, 'is-mid'),
          h('div.cp-hist-name', {}, x.name), h('div.cp-hist-rank', {}, r?.name || ''),
          h('div.cp-hist-line', {}, `${fmtN(x.finalPoints)} pts · ${x.wins} V / ${x.losses} D`),
          h('div.cp-hist-claim', {}, x.rewardsClaimed ? '✔ Premio recogido' : '🎁 Premio por recoger'));
      })) : h('p.dim.cp-hist-empty', {}, `Aún no has terminado ninguna temporada. La primera acaba en ${ctx.competitive.season().daysLeft} días.`)));
  return ctx.ui.modal.open({ title: '📈 Estadísticas', content: body, className: 'modal-wide.cp-modal' });
}

function unlockedView(ctx) {
  const rank = ctx.competitive.rank();
  const tile = (id, icon, label, fn) => h(`button.cp-tile.cp-tile-${id}`, { onclick: () => { sfx(ctx, 'tap'); fn(ctx); } }, h('span.cp-tile-icon', {}, icon), h('span.cp-tile-label', {}, label));
  return h('div.page.cp-page', { style: rankVars(rank) },
    header(ctx),
    h('div.cp-results-host'),
    pendingRewardBanner(ctx),
    h('div.cp-main', {},
      rankCard(ctx),
      h('div.cp-side', {},
        h('button.btn.btn-primary.btn-big.cp-battle', { onclick: () => { sfx(ctx, 'tap'); openMatch(ctx); } },
          h('span.cp-battle-text', {}, '⚔️ ¡Batalla!'), h('span.cp-battle-sub', {}, 'contra un Rival IA · cartas a nivel 9')),
        seasonCard(ctx),
        h('div.cp-tiles', {},
          tile('leagues', '🏅', 'Ligas y premios', openLeagues),
          tile('leaderboard', '📊', 'Clasificación', openLeaderboard),
          tile('stats', '📈', 'Estadísticas', openStats)),
        h('p.cp-honesty', {}, '🤖 En este modo juegas contra Rivales IA (robots del juego), no contra jugadores online. Aquí no se ganan ni se pierden trofeos.'),
        onlineLink(ctx))));
}

function render(ctx, params = {}) {
  const root = rootEl; if (!root) return;
  clear(root);
  if (!ctx.competitive?.enabled?.()) {
    root.appendChild(h('div.page.cp-page', {}, header(ctx), h('div.panel.empty-state', {}, h('div.empty-icon', {}, '🏆'), h('h3', {}, 'El Competitivo no está disponible'), h('p', {}, 'Falta el contenido del modo.'),
      h('button.btn.btn-primary', { onclick: () => ctx.router.go('home') }, 'Volver al inicio'))));
    return;
  }
  const unlocked = ctx.competitive.isUnlocked();
  root.appendChild(unlocked ? unlockedView(ctx) : lockedView(ctx));
  // Al volver de una batalla, o al entrar después de una batalla que se cortó (recarga o cierre a mitad): el resultado
  // (y su explicación «cuenta como derrota») se enseña una vez, para que el niño sepa por qué cambiaron sus puntos.
  const lr0 = unlocked ? ctx.competitive.lastResult() : null;
  if (unlocked && (params.fromBattle || (lr0?.abandoned && !lr0.shown))) {
    const lr = lr0;
    if (lr && !lr.shown) { ctx.competitive.markResultShown(); playResultReveal(root.querySelector('.cp-results-host'), ctx, lr); }
  }
}

export default {
  id: 'competitive', title: 'Competitivo', showTopBar: true, showNav: true,
  mount(root, params = {}, ctx) {
    rootEl = root;
    try { ctx.competitive?.ensure?.(); } catch (e) { console.warn('[competitive] ensure', e); }
    render(ctx, params);
    offs = ['competitive:seasonEnded', 'competitive:unlocked'].map((e) => ctx.bus.on(e, () => render(ctx)));
  },
  unmount() { offs.forEach((f) => f?.()); offs = []; rootEl = null; },
};
