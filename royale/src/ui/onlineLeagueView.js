// COMPETITIVO ONLINE / LIGA ONLINE — piezas de interfaz (design/competitive_online/SPEC.md §1-§5, ARCHITECTURE §7).
// Sin estado de red: la sala (screens/online.js), los resultados, la pantalla de premios (screens/onlineLeague.js) y la Zona
// del profesor les pasan los datos. Aquí SOLO hay compañeros de clase: nunca IA ni nombres inventados.
//  - LEAGUE_TEXT / leagueTexts(cfg)        textos (puros; también para las pruebas)
//  - leagueModeInfo(ctx, support)          estado del tercer botón de la sala: candado, subtítulo y barra
//  - leagueLockLines(cfg, progress)        líneas de la ventana del candado («3.200 / 5.000 copas Online»…)
//  - openLeagueLock / openLeagueCelebration / openLeagueSeasonEnd   ventanas
//  - leaguePanel(ctx, o)                   cuerpo de la sala con «🏆 Competitivo» elegido (mi liga, temporada, premios, jugar);
//                                          o.compact: la tarjeta de la sala ordenada (reglas y enlace a la IA en «❓», premios en «🎁»)
//  - leagueHelpParts(cfg)                  textos de «❓ ¿Cómo funciona?» del Competitivo
//  - leagueRankingCard / leagueRankingList ranking de la clase (lo reutiliza la Zona del profesor)
//  - leagueResultBox(ctx, outcome)         cuadro de los resultados (puntos antes → después y barra a la siguiente liga)
// Nunca append(null): los hijos opcionales pasan por h(), que los descarta.
import { h, imgWithFallback } from './dom.js';
import { fmtLeagueN, leagueLockText, leagueDaysLeftText, leagueResultLine, leagueProgress, leagueDay, leagueDayChanged } from '../progression/onlineLeague.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
const f = fmtLeagueN;

/** Textos fijos del Competitivo Online (los que dependen del contenido salen de leagueTexts). Puros. */
export const LEAGUE_TEXT = {
  modeName: 'Competitivo', modeIcon: '🏆', title: 'Competitivo Online', progressName: 'Liga Online',
  chipRanked: '🏆 Por liga', chipFriendly: '🤝 Amistosa · Competitivo', battleRanked: '🏆 Liga Online',
  search: '🔎 Buscar rival de liga', searching: 'Buscando rival de liga…',
  searchWait: 'Buscando a un compañero que también quiera jugar por la Liga Online…',
  lonely: 'Nadie más está buscando Competitivo ahora mismo. Seguimos esperando…',
  lonelyHint: 'Dile a un compañero que pulse «🔎 Buscar rival de liga», o rétale desde la sala.',
  rankedPick: 'cuenta para la Liga Online (se ganan y se pueden perder puntos de liga).',
  friendlyPick: 'mismas reglas del Competitivo, pero no cuenta.',
  rankedLine: '🏆 Competitivo · Por liga: cuenta para la Liga Online',
  friendlyLine: '🏆 Competitivo · 🤝 Amistosa: no cuenta',
  friendlyNote: 'Amistosa: no cuenta para la Liga Online.',
  friendlyEmpty: '🤝 Amistosa de Competitivo: no cuenta para la Liga Online ni da premios. ¡Buen entrenamiento!',
  foundRanked: '🏆 Competitivo · Por liga', foundFriendly: '🏆 Competitivo · 🤝 Amistosa',
  mateSearching: 'buscando Competitivo',
  rewards: '🎁 Premios de la Liga', rewardsTitle: 'Premios de la Liga Online',
  ranking: '🏆 Ranking de la clase', refresh: '🔄 Actualizar', refreshing: 'Actualizando…', refreshed: 'Actualizado hace un momento',
  backToLeague: '🏆 Volver a la Liga',
  aiLink: '🤖 ¿Buscas el Competitivo contra la IA? → Arena de Campeones',
  fromAiLink: '👥 ¿Quieres competir contra tus compañeros? → Competitivo Online (sala de la clase)',
  top: '¡Estás en la liga más alta!',
  abandonBtn: 'Abandonar (cuenta como derrota en la Liga Online)',
  abandoned: 'Partida de liga abandonada: cuenta como derrota en la Liga Online.',
  left: 'Saliste de la partida de liga: cuenta como derrota en la Liga Online.',
  over: 'Estuviste fuera demasiado tiempo: cuenta como derrota en la Liga Online.',
  autoRejected: 'Te han retado por liga, pero todavía no tienes el Competitivo Online. ¡Pídeles una 🤝 Amistosa!',
  seasonClosedNote: '🏁 Ha terminado una temporada de la Liga Online: tu premio te espera en «🎁 Premios de la Liga».',
  /** «Lucía todavía no ha desbloqueado…» (reto por liga a quien no lo tiene). */
  mateLocked: (nick, need) => `${nick || 'Tu compañero'} todavía no ha desbloqueado el Competitivo Online (necesita ${f(need || 5000)} copas Online). Podéis jugar una 🤝 Amistosa.`,
  left1: (n, name) => (Number(n) === 1 ? `Te falta 1 punto para ${name || 'la siguiente liga'}` : `Te faltan ${f(n)} para ${name || 'la siguiente liga'}`),
  todayRewards: (n, max) => `Premios de hoy: ${f(Math.min(n, max))} / ${f(max)}`,
  teacherEmpty: 'Todavía ningún alumno de esta clase ha jugado al Competitivo Online esta temporada.',
  /** «Tu puesto: 22.º de 22» (siempre visible encima de la lista del ranking). */
  myPlace: (pos, total) => `Tu puesto: ${f(pos)}.º de ${f(total)}`,
  /** Los dos se han retado a la vez, pero cada uno con un tipo de partida distinto. */
  crossed: (nick) => `${nick || 'Tu compañero'} también te ha retado, pero a otro tipo de partida. ¡Poneos de acuerdo y probad otra vez!`,
  removeAsk: (nick) => `¿Quitar a ${nick || 'este alumno'} del ranking de esta temporada? Si sigue en la clase y juega otra partida de liga, volverá a salir.`,
};

const DEFAULTS = {
  honesty: '👥 En el Competitivo Online juegas solo contra compañeros de tu clase. Aquí nunca hay IA.',
  lockIntro: 'Juega por la Liga Online contra tus compañeros de clase.',
  lockHow: 'Gana partidas con «🔎 Buscar rival» en Clásico o en Touchdown: cada victoria da copas Online.',
  rulesOld: 'El Competitivo Online necesita las reglas nuevas del servidor. Díselo a tu profe: tiene que copiar las reglas otra vez desde la Zona del profesor. Clásico y Touchdown funcionan igual que siempre.',
  unlocked: 'Ya puedes jugar la Liga Online contra tus compañeros de clase.',
  rewardsCapped: 'Ya has conseguido los premios de hoy. ¡Los puntos de liga siguen contando!',
  unchanged: 'Tus copas Online y tus trofeos no cambian.',
  rankingHeader: '👥 Solo compañeros de tu clase',
  rankingEmpty: 'Todavía nadie ha jugado esta temporada. ¡Sé el primero!',
  rankingOnlyMe: 'Eres el primero de tu clase esta temporada. ¡Anima a tus compañeros!',
  rankingNotPlayed: 'Juega una partida de liga para entrar en el ranking.',
  rankingError: 'No se pudo cargar el ranking. Revisa la conexión y pulsa Actualizar.',
  seasonHint: 'Al acabar recibes un premio según tu mejor liga y los puntos bajan un poco.',
  battleRules: '⚖️ Reglas del Competitivo: 3 torres, 3 minutos, todas las cartas a nivel 9 para los dos. Juegas con tu mazo.',
  oldVersion: 'tiene una versión antigua del juego y todavía no puede jugar al Competitivo Online. En Clásico y Touchdown sí podéis jugar.',
  abandon: 'Si no vuelves, cuenta como derrota en la Liga Online.',
};
/** Textos del contenido (content/competitive_online.json → texts) con su valor por defecto: nunca «undefined». Puro. */
export function leagueTexts(cfg) {
  const t = cfg?.texts || {};
  const out = {};
  for (const [k, d] of Object.entries(DEFAULTS)) out[k] = typeof t[k] === 'string' && t[k].trim() ? t[k] : d;
  return out;
}

/** «💰 200 + 💎 15 + Cofre de oro + título «Estrella…»» (puro). */
export function leagueRewardText(content, reward = {}) {
  const parts = [];
  if (Number(reward?.gold) > 0) parts.push(`💰 ${f(reward.gold)}`);
  if (Number(reward?.gems) > 0) parts.push(`💰 ${f(reward.gems)}`);
  for (const id of [reward?.chest, ...(reward?.chests || [])].filter(Boolean)) parts.push(content?.rewards?.chestsById?.[id]?.name || 'Cofre');
  for (const id of reward?.cosmetics || []) { const d = content?.cosmeticsById?.[id]; if (d) parts.push(`${d.type === 'title' ? 'título ' : ''}«${d.name}»`); }
  return parts.join(' + ');
}

/**
 * Estado del tercer botón de la sala. support = 'ok' | 'rulesOld' | null (lo que se sabe del servidor).
 * → { show, lock: null | 'trophies' | 'rulesOld', sub (texto de debajo), pct (0..1, solo con candado de copas), aria }
 */
export function leagueModeInfo(ctx, support = null) {
  const L = ctx?.onlineLeague;
  if (!L?.enabled?.()) return { show: false, lock: 'off', sub: '', pct: 0, aria: '' };
  const cfg = L.config();
  const up = L.unlockProgress();
  if (!up.unlocked) return { show: true, lock: 'trophies', sub: `${f(up.best)} / ${f(up.need)}`, pct: Math.max(0, Math.min(1, up.best / Math.max(1, up.need))), aria: `Competitivo, bloqueado: ${leagueLockText(up)}` };
  if (support === 'rulesOld') return { show: true, lock: 'rulesOld', sub: 'reglas antiguas', pct: 0, aria: 'Competitivo, bloqueado: necesita las reglas nuevas del servidor' };
  const pr = L.progress();
  return { show: true, lock: null, sub: `${pr.league.name} · ${f(pr.points)} pts`, pct: 0, aria: `Competitivo: ${cfg.name}, ${pr.league.name}, ${f(pr.points)} puntos de liga` };
}

/** Líneas de la ventana del candado (puro). → { bar, record, how, left } */
export function leagueLockLines(cfg, up) {
  const t = leagueTexts(cfg);
  return {
    intro: t.lockIntro,
    bar: leagueLockText(up),
    record: `Tu récord: 🏰 Clásico Online ${f(up?.bestClassic)} · 🏈 Touchdown Online ${f(up?.bestTouchdown)}. Vale el mayor de los dos.`,
    how: t.lockHow,
    left: Number(up?.left) === 1 ? 'Te falta 1 copa Online.' : `Te faltan ${f(up?.left)} copas Online.`,
  };
}

// ---------------------------------------------------------------------------------------------- DOM

const vars = (lg) => ({ '--rank-color': lg?.color || '#90a4ae', '--rank-accent': lg?.accent || '#eceff1' });
/** Emblema de una liga (arte reutilizado de leagues.json; respaldo: emoji y color). */
export function leagueEmblem(league, cls = '') {
  return h(`div.cp-emblem${cls ? `.${cls}` : ''}`, { style: vars(league), title: league?.name || '' },
    imgWithFallback(league?.emblem, { emoji: league?.emoji || '🏆', color: league?.color || '#90a4ae', className: 'cp-emblem-img', alt: league?.name || '' }));
}
const bar = (pct, label, cls = '') => h(`div.cp-bar${cls ? `.${cls}` : ''}`, {}, h('div.cp-bar-fill', { style: { '--p': Math.max(0, Math.min(1, pct || 0)) } }), h('span.cp-bar-label', {}, label));
const avatarOf = (content, id) => { const d = id ? content?.cosmeticsById?.[id] : null; return { src: d?.image || d?.art?.[0]?.path || null, emoji: d?.emoji || '👥' }; };
const avatarEl = (a, cls = 'ol-avatar') => h(`div.${cls}`, {}, imgWithFallback(a.src, { emoji: a.emoji || '👥', color: '#3a8dff', className: 'ol-avatar-img' }));

function confetti(host, count = 26) {
  if (!host) return;
  const layer = h('div.pg-burst');
  const symbols = ['★', '✦', '🏆', '✨', '🎉'];
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const d = 60 + Math.random() * 120;
    const s = h('span', { style: { animationDelay: `${Math.random() * 120}ms`, fontSize: `${14 + Math.random() * 14}px` } }, symbols[i % symbols.length]);
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
    layer.appendChild(s);
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1300);
}
const reduced = (ctx) => { try { return !!ctx.store.get().settings?.reducedMotion; } catch { return false; } };

/**
 * Ventana del candado (nunca un botón muerto). rulesOld: el servidor aún no tiene las reglas nuevas.
 * o.onRoad(): «🛣️ Ver Camino Online».
 */
export function openLeagueLock(ctx, { rulesOld = false, onRoad = null } = {}) {
  const L = ctx.onlineLeague;
  const cfg = L.config();
  const t = leagueTexts(cfg);
  if (rulesOld) {
    return ctx.ui.modal.open({ title: '🔒 Competitivo Online', className: 'olg-lock-modal.is-rules',
      content: h('div.olg-lock', {}, h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🔒'), h('p.olg-lock-rules', {}, h('b', {}, t.rulesOld))),
      actions: [{ label: 'Entendido', primary: true }] });
  }
  const up = L.unlockProgress();
  const l = leagueLockLines(cfg, up);
  const body = h('div.olg-lock', {},
    h('p.olg-lock-intro', {}, l.intro),
    bar(up.best / Math.max(1, up.need), l.bar, 'cp-bar-trophy.is-big.olg-lock-bar'),
    h('p.ol-dim.olg-lock-record', {}, l.record),
    h('p.olg-lock-how', {}, h('b', {}, '¿Cómo se consigue? '), l.how, ' ', h('b.olg-lock-left', {}, l.left)));
  return ctx.ui.modal.open({ title: '🔒 Competitivo Online', content: body, className: 'olg-lock-modal',
    actions: [...(onRoad ? [{ label: '🛣️ Ver Camino Online', className: 'olg-lock-road', onClick: () => { onRoad(); } }] : []), { label: 'Entendido', primary: true }] });
}

/**
 * Celebración del desbloqueo (una sola vez: se marca como vista AL MOSTRARSE y entrega el regalo de bienvenida).
 * o.onGo(): «¡Vamos!» (elige el modo Competitivo). → ventana | null (ya celebrada).
 */
export function openLeagueCelebration(ctx, { onGo = null } = {}) {
  const L = ctx.onlineLeague;
  if (!L?.shouldCelebrate?.()) return null;
  const cfg = L.config();
  const t = leagueTexts(cfg);
  const first = cfg.leagues[0];
  let gift = null;
  try { gift = L.markCelebrated(); } catch (e) { console.warn('[liga] celebración', e); }
  const giftText = leagueRewardText(ctx.content, { gold: gift?.gold || 0, gems: gift?.gems || 0, chests: [...(gift?.chests || []), ...(gift?.pendingChests || [])], cosmetics: gift?.cosmetics || [] });
  const hero = h('div.olg-cel-hero', {}, leagueEmblem(first, 'is-big'));
  const body = h('div.olg-cel', {}, hero,
    h('p.olg-cel-text', {}, `Has llegado a ${f(cfg.unlock.onlineTrophies)} copas Online. `, h('b', {}, t.unlocked)),
    giftText ? h('p.olg-cel-gift', {}, 'Regalo de bienvenida: ', h('b', {}, giftText)) : null,
    h('p.ol-dim', {}, t.honesty));
  sfx(ctx, 'unlock'); sfx(ctx, 'levelUp');
  const m = ctx.ui.modal.open({ title: '🎉 ¡Competitivo Online desbloqueado!', content: body, className: 'olg-cel-modal',
    actions: [{ label: 'Luego', value: 'later' }, { label: '¡Vamos!', primary: true, value: 'go', className: 'olg-cel-go' }],
    onClose: (v) => { if (v === 'go') onGo?.(); } });
  if (!reduced(ctx)) [120, 600].forEach((ms) => setTimeout(() => confetti(hero), ms));
  return m;
}

/**
 * Fin de temporada: «🏁 ¡Terminó la Temporada del Trueno! Tu mejor liga: Oro. Tus puntos pasan de 380 a 150.»
 * closed = entrada de cierre (ensure().closedSeason). o.onClaim(): reclama (la pantalla que llama enseña el premio).
 */
export function openLeagueSeasonEnd(ctx, closed, { onClaim = null } = {}) {
  if (!closed) return null;
  const cfg = ctx.onlineLeague.config();
  const lg = cfg.leaguesById[closed.leagueId] || cfg.leagues[0];
  const body = h('div.olg-season-end', {}, leagueEmblem(lg, 'is-big'),
    h('p', {}, 'Tu mejor liga: ', h('b', {}, lg.name), '.'),
    h('p', {}, `Tus puntos pasan de ${f(closed.pointsBefore)} a ${f(closed.pointsAfter)}.`),
    h('p.olg-season-end-reward', {}, 'Tu premio: ', h('b', {}, leagueRewardText(ctx.content, lg.seasonReward) || '¡bien jugado!')),
    h('p.ol-dim', {}, 'Si no lo reclamas ahora, te espera en «🎁 Premios de la Liga».'));
  sfx(ctx, 'unlock');
  return ctx.ui.modal.open({ title: `🏁 ¡Terminó la ${closed.seasonName || 'temporada'}!`, content: body, className: 'olg-season-modal',
    actions: [{ label: 'Luego', value: 'later' }, { label: '🎁 Reclamar premio', primary: true, value: 'claim', className: 'olg-season-claim' }],
    onClose: (v) => { if (v === 'claim') onClaim?.(); } });
}

/**
 * Lista del ranking. result = { rows, me, total } (leagueRankingRows) | { error: true } | null (cargando).
 * o.teacher: vista del profe (sin «Tú», con ✕ por fila → o.onRemove(row)). → elemento
 */
export function leagueRankingList(ctx, result, { teacher = false, onRemove = null } = {}) {
  const cfg = ctx.onlineLeague.config();
  const t = leagueTexts(cfg);
  const box = h('div.olg-rank', { dataset: { state: !result ? 'loading' : result.error ? 'error' : result.total ? 'rows' : 'empty' } });
  if (!result) { box.append(h('p.ol-dim.olg-rank-msg', {}, 'Cargando el ranking…')); return box; }
  if (result.error) { box.append(h('p.olg-rank-msg.is-error', {}, t.rankingError)); return box; }
  if (!result.total) { box.append(h('p.olg-rank-msg.olg-rank-empty', {}, teacher ? LEAGUE_TEXT.teacherEmpty : t.rankingEmpty)); return box; }
  const max = cfg.ranking.maxRows;
  const list = h('div.olg-rank-list', { role: 'list' });
  result.rows.forEach((r, i) => {
    if (i === max) list.append(h('div.olg-rank-gap', { 'aria-hidden': 'true' }, '…'));
    const me = r.isMe && !teacher;
    list.append(h(`div.olg-rank-row${me ? '.is-me' : ''}`, { role: 'listitem', dataset: { uid: r.uid, pos: String(r.pos) }, style: vars(r.league) },
      h('span.olg-rank-pos', {}, `${r.pos}`),
      avatarEl(avatarOf(ctx.content, r.avatar), 'ol-avatar.olg-rank-av'),
      h('b.olg-rank-nick', {}, me ? `Tú (${r.nick})` : r.nick),
      h('span.olg-rank-league', {}, leagueEmblem(r.league, 'is-tiny'), h('span.olg-rank-lname', {}, r.league.name)),
      h('span.olg-rank-pts', { title: 'Puntos de liga' }, f(r.points)),
      teacher && onRemove ? h('button.btn.btn-small.olg-rank-remove', { 'aria-label': `Quitar a ${r.nick} del ranking`, onclick: () => onRemove(r) }, '✕') : null));
  });
  // «Tu puesto»: siempre a la vista, aunque mi fila quede más abajo en la lista (que se desplaza por dentro en móvil).
  const mine = teacher ? null : result.rows.find((r) => r.isMe);
  if (mine) box.append(h('p.olg-rank-mine', { dataset: { pos: String(mine.pos) } }, LEAGUE_TEXT.myPlace(mine.pos, result.total), ' · ', h('b', {}, mine.league.name), ` · ${f(mine.points)} pts`));
  box.append(list);
  if (!teacher) {
    if (result.total === 1 && result.me) box.append(h('p.olg-rank-msg.olg-rank-onlyme', {}, t.rankingOnlyMe));
    else if (!result.me) box.append(h('p.olg-rank-msg.olg-rank-notplayed', {}, t.rankingNotPlayed));
  }
  return box;
}

/**
 * Lleva MI fila al centro de la lista del ranking si queda fuera de la vista (solo mueve la lista, nunca la página).
 * Se repite en el siguiente fotograma por si la tarjeta aún no estaba en el documento.
 */
export function scrollRankingToMe(host) {
  const go = () => {
    try {
      const list = host?.querySelector?.('.olg-rank-list'); const me = list?.querySelector?.('.olg-rank-row.is-me');
      if (!list || !me || !(list.clientHeight > 0) || list.scrollHeight <= list.clientHeight + 1) return;
      const top = me.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;   // posición de mi fila dentro de la lista
      if (top < list.scrollTop || top + me.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = Math.max(0, top - (list.clientHeight - me.offsetHeight) / 2);
    } catch { /* nada */ }
  };
  go();
  try { requestAnimationFrame(go); } catch { /* sin fotogramas (pruebas) */ }
}

/**
 * Tarjeta «🏆 Ranking de la clase · Temporada…» con «🔄 Actualizar».
 * → { el, setRanking(result | { error } | null), setBusy(bool) }
 */
export function leagueRankingCard(ctx, { season = null, onRefresh = null } = {}) {
  const cfg = ctx.onlineLeague.config();
  const t = leagueTexts(cfg);
  const host = h('div.olg-rank-host', {}, leagueRankingList(ctx, null));
  const stamp = h('small.ol-dim.olg-rank-stamp', { role: 'status' });
  const btn = h('button.btn.btn-small.btn-blue.olg-rank-refresh', { onclick: () => { sfx(ctx, 'tap'); onRefresh?.(); } }, LEAGUE_TEXT.refresh);
  const el = h('div.ol-card.olg-rank-card', {},
    h('h2', {}, LEAGUE_TEXT.ranking),
    h('p.olg-rank-head', {}, season?.name ? h('b', {}, season.name) : null, season?.name ? ' · ' : null, t.rankingHeader),
    host, h('div.olg-rank-foot', {}, btn, stamp));
  return {
    el,
    setRanking(result) {
      host.replaceChildren(leagueRankingList(ctx, result)); stamp.textContent = result && !result.error ? LEAGUE_TEXT.refreshed : '';
      scrollRankingToMe(host);
    },
    setBusy(on) { btn.disabled = !!on; btn.textContent = on ? LEAGUE_TEXT.refreshing : LEAGUE_TEXT.refresh; },
  };
}

/**
 * Cuerpo de la sala con «🏆 Competitivo» elegido: mi liga, temporada, premios y jugar.
 * o = { season ({ name, daysLeft }), now (hora del servidor), onSearch(), onRewards(), onAi() }. → elemento
 */
export function leaguePanel(ctx, { season = null, now = 0, onSearch = null, onRewards = null, onAi = null, compact = false } = {}) {
  const L = ctx.onlineLeague;
  const cfg = L.config();
  const t = leagueTexts(cfg);
  const st = L.state();
  const pr = leagueProgress(cfg, st.points);
  const count = (() => { try { return Number(L.claimableCount()) || 0; } catch { return 0; } })();
  const winsToday = now > 0 && leagueDayChanged(st.day.n, leagueDay(now)) ? 0 : st.day.wins;
  const maxWins = cfg.matchRewards.dailyRewardedWins;
  return h('div.olg-panel', { style: vars(pr.league) },
    h('div.olg-mine', {},
      leagueEmblem(pr.league, 'is-big'),
      h('div.olg-mine-text', {},
        h('small.olg-mine-kicker', {}, `${cfg.name} · contra compañeros`),
        h('b.olg-mine-league', {}, pr.league.name),
        h('span.olg-mine-points', {}, `${f(pr.points)} ${pr.points === 1 ? 'punto' : 'puntos'} de liga`))),
    bar(pr.next ? pr.pct / 100 : 1, pr.next ? `${f(pr.points)} / ${f(pr.to)}` : f(pr.points), 'olg-bar'),
    h('p.olg-next', {}, pr.next ? LEAGUE_TEXT.left1(pr.toGo, pr.next.name) : LEAGUE_TEXT.top),
    h('div.olg-season', {},
      h('div.olg-season-top', {}, h('b.olg-season-name', {}, `📅 ${season?.name || 'Temporada'}`), h('span.olg-season-days', {}, leagueDaysLeftText(season?.daysLeft))),
      compact ? null : h('small.ol-dim', {}, t.seasonHint)),
    h('div.olg-actions', {},
      compact || !onRewards ? null : h('button.btn.btn-purple.olg-rewards-btn', { 'aria-label': `Premios de la Liga${count ? `: ${count} por reclamar` : ''}`, onclick: () => { sfx(ctx, 'click'); onRewards?.(); } },
        LEAGUE_TEXT.rewards, count ? h('span.badge.badge-red.olg-rewards-badge', {}, String(count)) : null),
      maxWins > 0 ? h('span.olg-today', { title: 'Las primeras victorias de cada día dan monedas y experiencia' }, LEAGUE_TEXT.todayRewards(winsToday, maxWins)) : null),
    // En la sala ordenada (compact) «🔎 Buscar rival de liga» va ENCIMA de la tarjeta (leagueSearchButton): la acción principal primero.
    compact ? null : leagueSearchButton(ctx, onSearch),
    compact ? null : h('p.ol-fair.olg-rules', {}, t.battleRules),
    // La frase de honestidad se queda a la vista también en la sala ordenada (es corta y es la promesa del modo).
    h('p.olg-honesty', {}, t.honesty),
    !compact && onAi ? h('button.olg-ai-link', { type: 'button', onclick: () => { sfx(ctx, 'click'); onAi(); } }, LEAGUE_TEXT.aiLink) : null);
}

/** «🔎 Buscar rival de liga» (botón principal del Competitivo Online). */
export function leagueSearchButton(ctx, onSearch = null) {
  return h('button.btn.btn-primary.btn-big.ol-search.olg-search', { onclick: () => { sfx(ctx, 'deploy'); onSearch?.(); } }, LEAGUE_TEXT.search);
}

/**
 * Textos de la ventana «❓ ¿Cómo funciona?» con «🏆 Competitivo» elegido (los mismos de siempre, palabra por palabra):
 * temporada, reglas y honestidad. El enlace a la IA lo pone quien abre la ventana. Puro (con el contenido).
 */
export function leagueHelpParts(cfg) {
  const t = leagueTexts(cfg);
  return [t.seasonHint, t.battleRules, t.honesty];
}

/**
 * Cuadro de los resultados de una partida por liga: emblema, puntos antes → después, barra a la siguiente liga y avisos
 * (protección, premios de hoy agotados, «tus copas no cambian»). lg = outcome de ctx.onlineLeague.recordResult. → elemento
 */
export function leagueResultBox(ctx, lg) {
  const cfg = ctx.onlineLeague.config();
  const t = leagueTexts(cfg);
  const pr = leagueProgress(cfg, lg?.after ?? ctx.onlineLeague.state().points);
  const delta = Number(lg?.delta) || 0;
  const cls = lg?.leagueUp ? '.is-up' : lg?.leagueDown ? '.is-down' : '';
  return h(`div.rs-league${cls}`, { style: vars(pr.league), dataset: { delta: String(delta), league: pr.league.id } },
    h('div.rs-league-top', {},
      leagueEmblem(pr.league, 'is-mid'),
      h('div.rs-league-text', {},
        h('div.rs-league-line', {}, leagueResultLine(cfg, lg)),
        h('div.rs-league-now', {}, `${f(lg?.before ?? pr.points)} → `, h('b', {}, f(pr.points)), ' puntos de liga ',
          h(`span.rs-league-delta${delta < 0 ? '.is-neg' : delta === 0 ? '.is-zero' : ''}`, {}, delta > 0 ? `+${f(delta)}` : delta < 0 ? `−${f(-delta)}` : '0')))),
    bar(pr.next ? pr.pct / 100 : 1, pr.next ? `${f(pr.points)} / ${f(pr.to)}` : f(pr.points), 'olg-bar'),
    h('div.rs-league-hint', {}, pr.next ? `${LEAGUE_TEXT.left1(pr.toGo, pr.next.name)}.` : LEAGUE_TEXT.top),
    lg?.reward?.capped ? h('div.rs-league-note', {}, t.rewardsCapped) : null,
    lg?.seasonClosed ? h('div.rs-league-note', {}, LEAGUE_TEXT.seasonClosedNote) : null,
    h('div.rs-league-note.is-dim', {}, t.unchanged));
}
