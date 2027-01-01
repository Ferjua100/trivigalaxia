// Guerras de clanes (design/clan_wars/ARCHITECTURE.md §9.2): lo que se VE en la pestaña «⚔️ Guerra» del clan, en la ventana
// «Resultado de la guerra» y en la clasificación del profe. Sin red: todo sale de un modelo (ctx.clanWar.load + chests).
//   - Piezas puras (sin DOM, con pruebas): warTabPlan, deckLabel, rewardText, rankLabel, memberRows, standingLine, warResultText.
//   - Pintado: renderWarTab(model, handlers, env), standingsList, deckChip, resultBody.
//   - LIGAS (design/war_leagues): leagueEmblem, leagueBox (cabecera de la pestaña), leagueChip, leaguesBody (ventana «Ligas»),
//     promotionBody (celebración de la subida); leaguePlan (puro).
// env = { content, cardMini(def, opts) → Node, badge(id, size) → Node }.
import { h, imgWithFallback } from './dom.js';
import { WAR_MESSAGES } from '../net/clanWarLogic.js';
import { leagueProgressText, promotionText } from '../net/clanLeagueLogic.js';

const fmt = (n) => (Number(n) || 0).toLocaleString('es-ES', { useGrouping: 'always' });
/** «1 punto» · «2.400 puntos». */
export const pointsWord = (n) => `${fmt(n)} ${Number(n) === 1 ? 'punto' : 'puntos'}`;
const lower1 = (s) => (s ? s[0].toLowerCase() + s.slice(1) : '');
/** Frase completa: con su punto final si no acaba ya en . ! ? o … */
export const sentence = (s) => { const t = String(s || '').trim(); return !t || /[.!?…]$/.test(t) ? t : `${t}.`; };

/** «1.º», «2.º»… */
export const rankLabel = (rank) => `${Math.max(1, Number(rank) || 1)}.º`;
const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };
export const rankIcon = (rank) => MEDALS[rank] || rankLabel(rank);

/** Estado de un mazo de guerra: { key: 'available'|'used'|'short', text }. */
export function deckLabel(d) {
  if (!d?.complete) return { key: 'short', text: `Incompleto (${(d?.cards || []).length}/8)` };
  if (d.used) return { key: 'used', text: 'Otro día' };   // [web] hoy ya ha jugado las 4
  return { key: 'available', text: 'Disponible' };
}

/** «1.000 de oro + 20 gemas + Cofre épico». */
export function rewardText(reward, content = null) {
  if (!reward) return '';
  const parts = [];
  if (reward.gold) parts.push(`${fmt(reward.gold)} ${reward.gold === 1 ? 'moneda' : 'monedas'}${reward.leagueBonus ? ` (+${reward.leagueBonus.pct} %${reward.leagueBonus.league ? ` por la liga ${reward.leagueBonus.league}` : ' por la liga'})` : ''}`);
  if (reward.gems) parts.push(`${fmt(reward.gems)} monedas`);
  if (reward.chest) parts.push(content?.rewards?.chestsById?.[reward.chest]?.name || 'un cofre');
  return parts.join(' + ');
}

/** Una línea de la clasificación (también para el profe): «1.º Los Pumas · 1.200 puntos · 5 jugadores». */
export function standingLine(c) {
  return `${rankLabel(c.rank)} ${c.name || 'Clan'} · ${fmt(c.points)} ${c.points === 1 ? 'punto' : 'puntos'} · ${c.players} ${c.players === 1 ? 'jugador' : 'jugadores'}`;
}

/**
 * Miembros de mi clan esta semana: primero los que ya están en la guerra (más puntos arriba) y luego el resto («Sin batallas»).
 * roster = [{ uid, nick }] (miembros del clan). → [{ uid, nick, points, battles, today, enrolled, me }]
 */
export function memberRows(myClan, roster = [], myUid = null) {
  const seen = new Set();
  const rows = (myClan?.members || []).map((m) => { seen.add(m.uid); return { uid: m.uid, nick: m.nick, points: m.points || 0, battles: m.battles || 0, today: m.today || 0, enrolled: true, me: m.uid === myUid }; });
  rows.sort((a, b) => b.points - a.points || b.battles - a.battles || String(a.nick).localeCompare(String(b.nick), 'es'));
  for (const r of roster || []) if (r?.uid && !seen.has(r.uid)) rows.push({ uid: r.uid, nick: r.nick || 'Jugador', points: 0, battles: 0, today: 0, enrolled: false, me: r.uid === myUid });
  return rows;
}

/** Texto del cofre de guerra de una semana (ctx.clanWar.chests). → { key, title, text, button } | null */
export function chestInfo(c, content = null, { current = false, weeksAgo = 0 } = {}) {
  if (!c) return null;
  const title = weeksAgo === 1 ? '🎁 Cofre de la guerra pasada' : weeksAgo > 1 ? '🎁 Cofre de una guerra anterior' : '🎁 Cofre de guerra';
  const prize = rewardText(c.reward, content);
  const place = c.rank ? `Tu clan ${current && c.state === 'wait' ? 'va' : 'quedó'} ${rankLabel(c.rank)}` : '';
  if (c.state === 'ready') return { key: 'ready', title, text: `${place}. Premio: ${prize}.`, button: 'Recoger' };
  // Listo, pero aún no se sabe la liga del clan (sin red): no se deja recoger sin su extra de oro; se vuelve a mirar solo.
  if (c.leagueLoading) return { key: 'wait', title, text: `${c.rank ? `Tu clan quedó ${rankLabel(c.rank)}. ` : ''}Cargando el premio de tu liga… En un momento podrás recogerlo.`, button: null };
  // La guerra sigue y aún no ha jugado: no se promete un premio que no va a recibir, se dice qué hace falta.
  if (c.state === 'wait' && c.needBattle) return { key: 'wait', title, text: `${place}. Juega al menos 1 batalla de guerra esta semana para ganar el cofre.`, button: null };
  if (c.state === 'wait') return { key: 'wait', title, text: `${place}. Premio si acaba así: ${prize}. Se recoge al terminar la guerra.`, button: null };
  if (c.state === 'claimed') return { key: 'claimed', title, text: `Ya has recogido este cofre${prize ? ` (${prize})` : ''}.`, button: null };
  // Guerra ya cerrada sin batallas: en pasado (ya no se puede jugar para ese cofre).
  if (c.reason === 'noBattles') return { key: 'none', title, text: WAR_MESSAGES.noBattlesPast, button: null };
  return null;
}

/**
 * Qué enseña la pestaña «Guerra» para un modelo (puro). Nunca hay una sección vacía: cada parte que no se puede enseñar
 * trae su frase, y un botón apagado siempre lleva su motivo debajo.
 * → { title, countdown, restText, wins, notice: { kind, text, retry } | null, ranking: { show, title, empty },
 *     decks: { show, line, edit }, search: { show, enabled, label, reason }, members: { show, title }, chests: [...], foot }
 */
export function warTabPlan(model = {}, { content = null } = {}) {
  const status = model.status || 'offline';
  const rest = model.phase?.phase === 'rest';
  const ok = status === 'ok';
  const standings = Array.isArray(model.standings) ? model.standings : [];
  const search = model.search || { ok: false, reason: 'offline', text: WAR_MESSAGES.offline };
  let notice = null;
  if (status === 'rules') notice = { kind: 'rules', icon: '🔧', text: sentence(model.text || WAR_MESSAGES.rules), retry: true };
  else if (status === 'noClan') notice = { kind: 'noClan', icon: '🛡️', text: sentence(model.text || WAR_MESSAGES.noClan), retry: false };
  else if (!ok) notice = { kind: 'offline', icon: '📡', text: sentence(model.text || WAR_MESSAGES.offline), retry: true };
  else if (model.otherClan) notice = { kind: 'otherClan', icon: 'ℹ️', text: sentence(WAR_MESSAGES.otherClan), retry: false };
  else if (standings.length < 2) notice = { kind: 'oneClan', icon: '🛡️', text: sentence(WAR_MESSAGES.oneClan), retry: false };
  const battles = Number(model.battlesPerDay) || 0;
  const decksLine = !battles ? 'Completa un mazo (8 cartas) para poder jugar.'
    : rest ? '¡Ya tienes mazo para la próxima guerra!'
      : `Hoy: ${Math.min(battles, Number(model.battlesToday) || 0)} de ${battles} ${battles === 1 ? 'batalla' : 'batallas'}`;
  // El botón de buscar solo se enseña cuando la guerra existe para este jugador; apagado, siempre con su motivo.
  const showSearch = ok && !rest;
  // El motivo va bajo el botón apagado… salvo que el aviso de arriba ya diga esa misma frase (no se repite).
  const reason = search.ok || (notice && notice.kind === search.reason) ? '' : sentence(search.text || WAR_MESSAGES[search.reason] || WAR_MESSAGES.denied);
  const curWk = model.wk;
  const chests = (Array.isArray(model.chests) ? model.chests : []).map((c) => { const i = chestInfo(c, content, { current: c.wk === curWk, weeksAgo: Number.isInteger(curWk) && Number.isInteger(c.wk) ? Math.max(0, curWk - c.wk) : 0 }); return i ? { ...i, wk: c.wk, rank: c.rank } : null; }).filter(Boolean);
  return {
    league: ok ? leaguePlan(model.league) : null,
    title: '⚔️ Guerra de clanes',
    countdown: rest ? `⏳ Siguiente guerra: ${lower1(model.countdown || '')}` : `⏳ ${model.countdown || ''}`,
    restText: rest ? sentence(WAR_MESSAGES.weekend) : '',
    wins: Math.max(0, Number(model.wins) || 0),
    notice,
    ranking: { show: ok && standings.length > 0, title: rest ? '🏁 Clasificación final' : '📊 Clasificación de la clase' },
    decks: { show: true, title: '🃏 Mis mazos de guerra', line: decksLine, edit: '✏️ Editar mazos' },
    search: { show: showSearch, enabled: showSearch && !!search.ok, label: '⚔️ Buscar batalla de guerra', reason: showSearch ? reason : '' },
    members: { show: ok && !!model.myClan, title: '👥 Mi clan esta semana' },
    chests,
    foot: model.otherClan ? '' : (model.changeClanText || WAR_MESSAGES.changeClan),
  };
}

/**
 * LIGAS: qué se enseña de la liga de mi clan (puro). lg = model.league = { points, league, rules } | null.
 * → { name, emblem, points, pointsText, text, progress (0..100), max, bonus, button } | null
 */
export function leaguePlan(lg) {
  const L = lg?.league;
  if (!L) return null;
  return { name: L.name, id: L.id, emblem: L.emblem, index: L.index, points: Number(lg.points) || 0, pointsText: `${pointsWord(lg.points)} de liga`,
    text: leagueProgressText(L), progress: Math.round((Number(L.progress) || 0) * 100), max: !!L.max, bonus: L.chestBonusPct > 0 ? `🎁 +${L.chestBonusPct} % de monedas en el cofre` : '', button: '🏅 Ligas' };
}

/** Texto de «Resultado de la guerra» (la semana pasada). r = ctx.clanWar.lastWeekResult. */
export function warResultText(r) {
  if (!r?.myClan) return 'La guerra de la semana pasada ha terminado.';
  const first = r.rank === 1 && r.myClan.points > 0;
  return first ? `¡«${r.myClan.name}» ha ganado la guerra con ${fmt(r.myClan.points)} puntos!`
    : `«${r.myClan.name}» quedó ${rankLabel(r.rank)} con ${fmt(r.myClan.points)} ${r.myClan.points === 1 ? 'punto' : 'puntos'}.`;
}

// ---------------------------------------------------------------- pintado

/** Emblema de una liga (imagen; si no carga, una medalla). size en px. */
export function leagueEmblem(league, size = 40, cls = '') {
  const el = imgWithFallback(league?.emblem || null, { emoji: '🏅', color: '#6b4fd6', className: `cw-emblem${cls ? ` ${cls}` : ''}`, alt: league?.name ? `Liga ${league.name}` : 'Liga' });
  el.style.width = `${size}px`; el.style.height = `${size}px`;
  el.dataset.league = league?.id || '';
  el.title = league?.name ? `Liga ${league.name}` : 'Liga';
  return el;
}

/** Chip pequeño «[emblema] Plata 1» (cabecera del clan, lista de clanes, ficha). */
export function leagueChip(league, { size = 22, onClick = null } = {}) {
  if (!league) return null;
  const kids = [leagueEmblem(league, size, 'is-chip'), h('span', {}, league.name)];
  return onClick ? h('button.cl-chip.cw-league-chip', { type: 'button', dataset: { league: league.id }, 'aria-label': `Liga ${league.name}: ver las ligas`, onclick: onClick }, kids)
    : h('span.cl-chip.cw-league-chip', { dataset: { league: league.id } }, kids);
}

/** Cabecera de la liga en la pestaña Guerra: emblema, nombre, puntos, barra «Faltan N puntos para X» y botón «Ligas». */
export function leagueBox(plan, { onLeagues = null } = {}) {
  if (!plan) return null;
  return h(`div.cw-league${plan.max ? '.is-max' : ''}`, { dataset: { league: plan.id, points: String(plan.points) } },
    leagueEmblem(plan, 64, 'is-big'),
    h('div.cw-league-main', {},
      h('div.cw-league-top', {}, h('b.cw-league-name', {}, `Liga ${plan.name}`), h('small.cw-league-points', {}, plan.pointsText),
        plan.bonus ? h('small.cw-league-bonus', {}, plan.bonus) : null),
      h('div.cw-league-bar', { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(plan.progress), 'aria-label': plan.text },
        h('span.cw-league-fill', { style: { width: `${plan.progress}%` } })),
      h('small.cw-league-next', {}, plan.text)),
    onLeagues ? h('button.btn.btn-small.btn-purple.cw-leagues-btn', { type: 'button', onclick: () => onLeagues() }, plan.button) : null);
}

/**
 * Ventana «🏅 Ligas»: las 12 ligas (de la más alta a la más baja) con su emblema, puntos para entrar y extra del cofre; la de mi
 * clan resaltada. list = ctx.clanWar.leagues(); current = liga de mi clan (o null: se ven igual, sin resaltar).
 */
export function leaguesBody(list, { current = null, points = null } = {}) {
  const cur = current?.index ?? -1;
  return h('div.cw-leagues', {},
    h('p.cw-leagues-intro', {}, 'Cada punto de guerra que gana alguien de tu clan suma para la liga. Los puntos de liga nunca se pierden. Cuanto más alta es la liga, más monedas hay en el cofre de guerra.'),
    current ? h('p.cw-leagues-now', {}, `Tu clan: Liga ${current.name}${points != null ? ` · ${pointsWord(points)}` : ''}. ${leagueProgressText(current)}.`) : null,
    h('div.cw-leagues-list', { role: 'list' }, [...(list || [])].reverse().map((l) => h(`div.cw-leagues-row${l.index === cur ? '.is-current' : ''}${cur >= 0 && l.index < cur ? '.is-done' : ''}`,
      { role: 'listitem', dataset: { league: l.id, index: String(l.index) }, 'aria-current': l.index === cur ? 'true' : null },
      leagueEmblem(l, 52),
      h('div.cw-leagues-main', {}, h('b', {}, l.name, l.index === cur ? h('small.cw-leagues-here', {}, 'Tu clan está aquí') : null),
        h('small', {}, l.points ? `Desde ${fmt(l.points)} puntos` : 'Desde 0 puntos (todos los clanes empiezan aquí)')),
      h('span.cw-leagues-bonus', {}, l.chestBonusPct ? `🎁 +${l.chestBonusPct} % de monedas` : '🎁 Cofre normal')))));
}

/** Celebración «¡Vuestro clan sube a Plata 1!» (se enseña una vez). */
export function promotionBody(league) {
  return h('div.cw-promo', { dataset: { league: league?.id || '' } },
    h('div.cw-promo-glow', {}, leagueEmblem(league, 150, 'is-promo')),
    h('p.cw-promo-text', {}, promotionText(league)),
    h('p.cw-promo-sub', {}, league?.chestBonusPct ? `Ahora el cofre de guerra trae +${league.chestBonusPct}\u00a0%\u00a0de\u00a0monedas.` : 'Seguid jugando batallas de guerra para subir.'));
}

/** Clasificación: una fila por clan (medallas, escudo, nombre, puntos). myCid se resalta. */
export function standingsList(standings, { myCid = null, badge = null, compact = false } = {}) {
  return h(`div.cw-ranking${compact ? '.is-compact' : ''}`, { role: 'list' }, (standings || []).map((c) => h(`div.cw-rank-row${c.cid === myCid ? '.is-mine' : ''}${c.rank <= 3 ? `.is-top${c.rank}` : ''}`,
    { role: 'listitem', dataset: { cid: c.cid, rank: String(c.rank), points: String(c.points) }, 'aria-label': standingLine(c) },
    h('span.cw-rank-pos', { 'aria-hidden': 'true' }, rankIcon(c.rank)),
    badge ? badge(c.badge, 34) : null,
    c.league ? leagueEmblem(c.league, 30, 'is-rank') : null,
    h('div.cw-rank-main', {},
      h('b.cw-rank-name', {}, c.name || 'Clan', c.cid === myCid ? h('small.cw-rank-me', {}, ' (tu clan)') : null),
      h('small.cw-rank-sub', {}, `${c.league ? `${c.league.name} · ` : ''}👥 ${c.players} · ⚔️ ${c.battles} ${c.battles === 1 ? 'batalla' : 'batallas'}`)),
    h('b.cw-rank-points', {}, fmt(c.points), h('small', {}, c.points === 1 ? ' punto' : ' puntos')))));
}

/** Un mazo de guerra en pequeño: nombre, estado, sus cartas y el coste medio. onClick opcional (elegir mazo). */
export function deckChip(d, env = {}, { onClick = null, tag = 'div' } = {}) {
  const st = deckLabel(d);
  const defs = (d.cards || []).map((id) => env.content?.cardsById?.[id]).filter(Boolean);
  const avg = defs.length ? (defs.reduce((a, c) => a + (Number(c.cost) || 0), 0) / defs.length).toFixed(1).replace('.', ',') : null;
  const minis = Array.from({ length: 8 }, (_, i) => (defs[i] && env.cardMini ? env.cardMini(defs[i], { showLevel: false }) : h('div.cw-slot-empty', { 'aria-hidden': 'true' })));
  const props = { dataset: { deck: String(d.index), state: st.key }, 'aria-label': `Mazo ${d.index + 1}: ${st.text}` };
  if (onClick) { props.onclick = onClick; props.type = 'button'; if (st.key !== 'available') props.disabled = true; }
  return h(`${onClick ? 'button' : tag}.cw-deck.is-${st.key}`, props,
    h('div.cw-deck-head', {}, h('b.cw-deck-name', {}, `Mazo ${d.index + 1}`), avg ? h('small.cw-deck-cost', {}, `⚡ ${avg}`) : null, h(`span.cw-deck-state.is-${st.key}`, {}, st.text)),
    h('div.cw-deck-cards', {}, minis));
}

/**
 * Pestaña «⚔️ Guerra». handlers = { onSearch(), onEditDecks(), onRetry(), onClaim(chest, button) }.
 * env = { content, cardMini, badge, myUid, roster }.
 */
export function renderWarTab(model, handlers = {}, env = {}) {
  const p = warTabPlan(model, { content: env.content });
  const kids = [];
  kids.push(h('div.cw-head', {},
    h('h3.cw-title', {}, p.title),
    h('span.cw-chip.cw-countdown', { role: 'timer' }, p.countdown),
    h('span.cw-chip.cw-wins', {}, `🏆 Guerras ganadas: ${p.wins}`)));
  if (p.league) kids.push(leagueBox(p.league, { onLeagues: handlers.onLeagues || null }));
  if (p.restText) kids.push(h('p.cw-rest', {}, `🏁 ${p.restText}`));
  for (const c of p.chests) {
    const src = (model.chests || []).find((x) => x.wk === c.wk);
    kids.push(h(`div.cw-chest.is-${c.key}`, { dataset: { wk: String(c.wk), state: c.key } },
      h('div.cw-chest-text', {}, h('b', {}, c.title), h('span', {}, c.text)),
      c.button ? h('button.btn.btn-green.cw-claim', { onclick: (e) => handlers.onClaim?.(src, e.currentTarget) }, c.button) : null));
  }
  if (p.notice) {
    kids.push(h(`div.cw-notice.is-${p.notice.kind}`, { role: 'status', dataset: { kind: p.notice.kind } },
      h('span.cw-notice-icon', { 'aria-hidden': 'true' }, p.notice.icon), h('p', {}, p.notice.text),
      p.notice.retry && handlers.onRetry ? h('button.btn.btn-small.cw-retry', { onclick: () => handlers.onRetry() }, '🔄 Reintentar') : null));
  }
  const play = h('div.cw-section.cw-play', {},
    h('div.cw-section-head', {}, h('h3', {}, p.decks.title), h('button.btn.btn-small.btn-blue.cw-edit', { onclick: () => handlers.onEditDecks?.() }, p.decks.edit)),
    h('div.cw-decks', {}, (model.decks || []).map((d) => deckChip(d, env))),
    h('p.cw-today', {}, p.decks.line),
    p.search.show ? h('button.btn.btn-primary.btn-big.cw-search', { disabled: !p.search.enabled, onclick: () => handlers.onSearch?.() }, p.search.label) : null,
    p.search.show && p.search.reason ? h('p.cw-reason', { role: 'note' }, p.search.reason) : null);
  const side = [];
  if (p.ranking.show) side.push(h('div.cw-section.cw-standings', {}, h('h3', {}, p.ranking.title), standingsList(model.standings, { myCid: model.lockCid || model.cid, badge: env.badge }),
    h('p.ol-dim.cw-how', {}, 'Puntos de todos, repartidos entre los que han entrado esta semana (como poco, entre 3).')));   // [web]
  if (p.members.show) {
    const rows = memberRows(model.myClan, env.roster, env.myUid);
    side.push(h('div.cw-section.cw-members', {}, h('h3', {}, p.members.title),
      h('div.cw-member-list', { role: 'list' }, rows.map((m) => h(`div.cw-member${m.me ? '.is-me' : ''}${m.enrolled ? '' : '.is-idle'}`, { role: 'listitem', dataset: { uid: m.uid, points: String(m.points), battles: String(m.battles) } },
        h('b.cw-member-nick', {}, m.me ? `${m.nick} (tú)` : m.nick),
        h('small.cw-member-sub', {}, m.enrolled && m.battles ? `Hoy: ${m.today} · Semana: ${m.battles} ${m.battles === 1 ? 'batalla' : 'batallas'}` : 'Sin batallas'),
        h('b.cw-member-points', {}, `${fmt(m.points)} pts`))))));
  }
  kids.push(h(`div.cw-grid${side.length ? '' : '.is-single'}`, {}, play, side.length ? h('div.cw-side', {}, side) : null));
  if (p.foot) kids.push(h('p.cw-foot', {}, `ℹ️ ${p.foot}`));
  return h('div.cl-tab-scroll.cw-tab', { dataset: { status: model.status || 'offline', phase: model.phase?.phase || '' } }, kids);
}

/** Cuerpo de la ventana «🏁 Resultado de la guerra» (semana pasada). */
export function resultBody(r, env = {}, { chest = null, noTab = false } = {}) {
  const info = chest ? chestInfo(chest, env.content) : null;
  return h('div.cw-result', {},
    h('p.cw-result-text', {}, warResultText(r)),
    standingsList(r.standings, { myCid: r.lockCid, badge: env.badge, compact: true }),
    info ? h('p.cw-result-chest', {}, info.key === 'ready' ? `🎁 ${info.text} ${noTab ? 'Recógelo aquí, en Clanes.' : 'Recógelo en la pestaña Guerra.'}` : `🎁 ${info.text}`) : null);
}
