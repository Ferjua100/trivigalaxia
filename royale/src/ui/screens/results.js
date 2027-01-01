// Pantalla de resultados del combate: banner, coronas, trofeos, recompensas reveladas una a una, estadísticas de mates.
// params: { summary, granted, modeId, arenaId, next?: {screen, params}, battleParams? }
import { h, imgWithFallback } from '../dom.js';
import { gemIco } from '../gemIcon.js';
import { playVictoryEffect } from '../fx/victoryEffects.js';
import { playCelebration } from '../fx/celebrations.js';
import { renderTitleRibbon } from '../fx/titles.js';
import { registerFxLibrary, prefersReducedMotion } from '../fx/fxCore.js';
import { cosmeticImage, fmt } from '../../core/util.js';
import { framedAvatar, backgroundLayer, cosmeticVisual } from './cosmeticArt.js';
import { rewardPills } from './missions.js';
import { revealCosmetics, revealItemsFromSummary } from './cosmeticReveal.js';
import { tokenPill, tokenIcon, tokenWord, takeTokenGains } from '../eventsView.js';
import { friendlyAgainParams } from '../../progression/onlineStats.js';
import { DRAFT_TEXT } from '../../draft/draftText.js';
import { LEAGUE_TEXT, leagueResultBox } from '../onlineLeagueView.js';
import { duoCrownsEl, duoResultBox, duoRoadButton, duoButtons, duoReasonText } from '../duoResults.js';

let timers = [];
let fxCtls = [];
// Pasos de la animación de entrada que aún no se han ejecutado (para poder saltarla con un toque).
let pending = [];
const later = (fn, ms) => {
  const job = { fn, done: false };
  const run = () => { if (job.done) return; job.done = true; pending = pending.filter((j) => j !== job); fn(); };
  job.run = run;
  pending.push(job);
  const t = setTimeout(run, ms); timers.push(t); return t;
};
/** Ejecuta ya todos los pasos pendientes de la animación (en orden). */
function skipReveal() {
  const jobs = pending.slice();
  for (const j of jobs) j.run();
}

function countUp(el, from, to, ms = 900, prefix = '') {
  const t0 = performance.now();
  const stepFn = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const v = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    el.textContent = `${prefix}${v > 0 && prefix === '' && to > 0 ? '+' : ''}${v}`;
    if (k < 1 && el.isConnected) requestAnimationFrame(stepFn);
  };
  requestAnimationFrame(stepFn);
}

function confetti(layer, { colors = ['#ffd54f', '#fff59d', '#ffffff'], shape = 'star', count = 40, duration = 2.5 } = {}, reduced = false) {
  const n = reduced ? Math.min(12, count) : Math.min(90, count);
  const glyph = { star: '★', crown: '👑', snowflake: '❄', digits: null, rect: null }[shape];
  for (let i = 0; i < n; i++) {
    const c = colors[i % colors.length];
    const el = h('i.rs-confetti', { style: {
      left: `${Math.random() * 100}%`, color: c, background: glyph || shape === 'digits' ? 'transparent' : c,
      animationDuration: `${(duration * (0.7 + Math.random() * 0.6)).toFixed(2)}s`, animationDelay: `${(Math.random() * 0.8).toFixed(2)}s`,
      fontSize: `${14 + Math.random() * 16}px`, '--rot': `${Math.round(Math.random() * 720 - 360)}deg`, '--dx': `${Math.round(Math.random() * 120 - 60)}px`,
    } }, glyph || (shape === 'digits' ? String(Math.floor(Math.random() * 10)) : ''));
    if (!glyph && shape !== 'digits') el.classList.add('rs-rect');
    layer.append(el);
  }
}

/**
 * Frase de ánimo que encaja con lo que ha pasado (no alaba las tablas si no se han respondido bien,
 * ni dice «¡Casi!» tras rendirse al empezar). rand: () => [0,1).
 */
export function encouragement(s = {}, rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length) % list.length];
  const total = (s.mathCorrect || 0) + (s.mathWrong || 0);
  const acc = total ? (s.mathCorrect || 0) / total : 0;
  const goodMath = total >= 3 && acc >= 0.7;
  if (s.result === 'win') {
    if (goodMath) return pick(['¡Eres un crack de las tablas!', '¡Qué batalla tan buena!', '¡Imparable!', '¡Así se juega!']);
    if (total > 0 && acc < 0.5) return pick(['¡Gran victoria! Repasa las tablas y serás aún más fuerte.', '¡Has ganado! Con más aciertos tus cartas saldrán más fuertes.']);
    return pick(['¡Qué batalla tan buena!', '¡Imparable!', '¡Así se juega!']);
  }
  if (s.result === 'lose') {
    if (s.reason === 'surrender') return pick(['¡No te rindas, campeón!', 'La próxima vez, ¡lucha hasta el final!']);
    const close = s.reason === 'towerHp' || ((s.enemyCrowns || 0) - (s.crowns || 0) <= 1 && (s.crowns || 0) > 0);
    const list = ['Cada batalla te hace más fuerte.', '¡No te rindas, campeón!'];
    if (close) list.push('¡Casi! La próxima es tuya.');
    if (total >= 5 && acc >= 0.6) list.push('¡Has practicado mucho las tablas!');
    return pick(list);
  }
  return pick(['¡Qué igualado!', '¡Empate de campeones!']);
}

/** Subtítulo de supervivencia: oleada alcanzada y oleadas superadas (mismos números que los premios). */
export function survivalText(s = {}) {
  const wave = s.wave || 0; const n = s.wavesCleared ?? Math.max(0, wave - 1);
  return `Llegaste a la oleada ${wave} y superaste ${n} oleada${n === 1 ? '' : 's'}`;
}

/** Explicación de por qué terminó el combate, cuando no es evidente por las coronas. */
export function endReasonText(s = {}, { isBoss = false } = {}) {
  const r = s.reason;
  if (r === 'towerHp') return s.result === 'win'
    ? '¡Empate a coronas! Ganas porque a tus torres les queda más vida.'
    : '¡Empate a coronas! Gana quien tiene más vida en sus torres… ¡y al rival le quedaba más!';
  if (r === 'draw') return '¡Empate a coronas y con la misma vida en las torres!';
  if (isBoss && r === 'time') return '¡Se acabó el tiempo! Para ganar hay que derrotar al jefe.';
  if (r === 'surrender') return s.result === 'lose' ? 'Te has rendido.' : 'El rival se ha rendido.';
  if (r === 'rivalLeft') return s.result === 'win' ? 'Tu rival se ha ido de la partida: ¡ganas tú!' : 'Te desconectaste demasiado tiempo: gana tu rival.';
  return null;
}

/** Subida de trofeos: «🏆 antes → después», trofeos del rival y barra hacia la siguiente arena (animada). */
function ladderResultBox(ctx, g, s) {
  const arenas = ctx.content.arenas || [];
  const before = g.trophiesBefore ?? 0; const after = g.trophiesAfter ?? before;
  const cur = [...arenas].reverse().find((a) => (a.trophiesRequired || 0) <= after) || arenas[0];
  // Siguiente arena = la primera que aún NO está desbloqueada (una partida migrada puede tener arenas abiertas por encima de sus
  // trofeos: no se le anuncia «100 trofeos más para Pantano» si Pantano ya es suya). Igual que la barra del inicio.
  const unlocked = (id) => { try { return ctx.arenas?.isUnlocked ? ctx.arenas.isUnlocked(id) : false; } catch { return false; } };
  const next = arenas.find((a) => (a.trophiesRequired || 0) > after && !unlocked(a.id)) || null;
  const from = cur?.trophiesRequired || 0; const to = next?.trophiesRequired || from;
  const pctOf = (t) => (next && to > from ? Math.max(0, Math.min(1, (t - from) / (to - from))) : 1);
  const fill = h('div.progress-fill', { style: { '--p': pctOf(Math.max(from, before)) } });
  const box = h('div.rs-ladder', {},
    h('div.rs-ladder-row', {},
      h('span.rs-ladder-now', {}, `🏆 ${before} → `, h('b', {}, String(after))),
      s.opponentTrophies != null ? h('span.rs-ladder-opp', {}, `Rival: 🏆 ${s.opponentTrophies}`) : null),
    h('div.progress.progress-trophy.rs-ladder-bar', {}, fill,
      h('span.progress-label', {}, next ? `${after} / ${to} · ${next.name}` : `${after} 🏆 ¡Última arena!`)),
    next ? h('div.rs-ladder-hint', {}, `¡${Math.max(0, to - after)} trofeos más para ${next.name}!`) : null);
  box._grow = () => { fill.style.setProperty('--p', pctOf(after)); };
  return box;
}

/**
 * Caminos Online: datos de la caja de resultados (puro). o = granted.onlineRoad { mode, before, after, delta, protected };
 * rs = ctx.onlineRoad.state(mode) (opcional). → { label, before, after, delta, deltaText, best, next, from, pctBefore, pctAfter, protectedNote }
 */
export function onlineRoadBoxData(o = {}, rs = null) {
  const mode = o?.mode === 'touchdown' ? 'touchdown' : 'classic';
  const before = Math.max(0, Math.floor(Number(o?.before) || 0));
  const after = Math.max(0, Math.floor(Number(o?.after ?? before) || 0));
  const delta = Number.isFinite(Number(o?.delta)) ? Math.round(Number(o.delta)) : after - before;
  const best = Math.max(after, Math.floor(Number(rs?.best) || 0));
  const steps = (Array.isArray(rs?.steps) ? rs.steps : []).map((x) => Number(x.trophies) || 0).sort((a, b) => a - b);
  const stepsOr = steps.length ? steps : Array.from({ length: 50 }, (_, i) => (i + 1) * 100);
  const next = stepsOr.find((t) => t > best) ?? null;
  const from = next == null ? stepsOr[stepsOr.length - 1] : Math.max(0, ...stepsOr.filter((t) => t < next));
  const pct = (t) => (next == null ? 1 : Math.max(0, Math.min(1, (t - from) / Math.max(1, next - from))));
  return { mode, label: mode === 'touchdown' ? 'copas Online Touchdown' : 'copas Online Clásico', before, after, delta,
    deltaText: delta > 0 ? `+${delta}` : String(delta), best, next, from, pctBefore: pct(Math.min(best, Math.max(before, from))), pctAfter: pct(best),
    protectedNote: o?.protected ? '🛡️ Por debajo de 300 no pierdes copas' : null };
}

/** Caja «🏆 copas Online: antes → después (±n)» con barra al siguiente premio del Camino Online (Clásico y Touchdown). */
/**
 * Guerra de clanes: textos de la caja de resultados (puro). war = { points, left, saved, text, clanName }.
 * → { title, sub, note, pending }
 */
export function warResultData(war = {}) {
  const pts = Math.max(0, Math.floor(Number(war.points) || 0));
  const clan = war.clanName ? `«${war.clanName}»` : 'tu clan';
  return {
    title: war.left ? 'Has abandonado: 0 puntos de guerra' : `+${pts} puntos de guerra para ${clan}`,
    sub: war.left ? 'El mazo queda gastado por hoy.' : pts ? '¡Cada batalla suma para tu clan, también si pierdes!' : 'Esta batalla no ha podido contar para la guerra.',
    note: 'Las batallas de guerra no cambian tus trofeos.',
    pending: !war.left && war.saved === false && war.text ? (/[.!?…]$/.test(war.text) ? war.text : `${war.text}.`) : null,
  };
}
/**
 * Desafío online de un evento: cuadro de resultados. ev = { eventId, result, data: challengeResultData(...), paid: [resúmenes], view }.
 * Enseña las victorias y las vidas tras la partida, el premio recién ganado y, si toca, «¡Desafío superado!» o «Estás fuera».
 */
export function challengeResultBox(ctx, ev) {
  const d = ev?.data;
  if (!d) return h('div.rs-evc-box', { dataset: { counted: 'false' } }, h('div.rs-evc-title', {}, '🏆 Desafío online'), h('div.rs-evc-sub', {}, 'Esta partida no ha podido contar para el desafío.'));
  const sub = d.completed ? '¡Has ganado el desafío! Los premios de campeón ya son tuyos.'
    : d.out ? `Te has quedado sin vidas. Lo ganado hasta aquí es tuyo. Puedes reintentar por ${d.retryGems} gemas.`
      : !d.counted ? 'Esta partida no ha contado para el desafío.'
        : ev.result === 'draw' ? 'Empate: no cuenta ni como victoria ni como derrota.'
          : ev.result === 'win' ? '¡Una victoria más!' : `Derrota: te queda${d.hearts === 1 ? '' : 'n'} ${d.hearts} vida${d.hearts === 1 ? '' : 's'}.`;
  const paid = (ev.paid || []).map((p) => {
    const { cosmetic, cosmetics, card, eventTokens, ...rest } = p.reward || {};
    void cosmetic; void cosmetics; void card; void eventTokens;
    const pills = rewardPills(ctx, rest, { small: true });
    if (p.eventTokens > 0 && ev.eventId) pills.appendChild(tokenPill(ctx, ev.eventId, p.eventTokens, { small: true, plus: true }));
    return h('div.rs-evc-paid', { dataset: { wins: String(p.wins) } }, h('small', {}, p.exclusive ? '⭐ ¡Premio de campeón!' : `🎁 Premio por ${p.wins} ${p.wins === 1 ? 'victoria' : 'victorias'}`), pills);
  });
  let trio = null;
  if (d.completed) {
    const ids = Object.values(ev.view?.exclusive || {}).filter(Boolean);
    const defs = ids.map((id) => ctx.content.cosmeticsById?.[id]).filter(Boolean);
    if (defs.length) trio = h('div.evc-trio', {}, defs.map((c) => h(`div.evc-prize.t-${c.type}`, {}, h('div.evc-prize-vis', {}, cosmeticVisual(c, { size: 's', ctx })), h('b.evc-prize-name', {}, c.type === 'emote' && c.text ? `«${c.text}»` : c.name))));
  }
  return h(`div.rs-evc-box${d.completed ? '.is-completed' : ''}${d.out ? '.is-out' : ''}`, { dataset: { wins: String(d.wins), losses: String(d.losses), completed: String(d.completed), out: String(d.out), counted: String(d.counted) } },
    h('div.rs-evc-title', {}, `🏆 ${d.title}`),
    h('div.evc-progress', {},
      h('div.evc-pips', {}, Array.from({ length: d.target }, (_, i) => h(`span.evc-pip${i < d.wins ? '.on' : ''}`, {}, i < d.wins ? '🏆' : String(i + 1)))),
      h('div.evc-hearts', {}, Array.from({ length: d.maxLosses }, (_, i) => h(`span.evc-heart${i < d.hearts ? '.on' : ''}`, {}, i < d.hearts ? '❤️' : '🖤')))),
    h('div.rs-evc-sub', {}, sub), ...paid, trio);
}

export function warResultBox(war) {
  const d = warResultData(war);
  return h(`div.rs-war-box${war.left ? '.is-left' : ''}`, { dataset: { points: String(war.left ? 0 : Math.max(0, Number(war.points) || 0)), saved: String(!!war.saved) } },
    h('div.rs-war-points', {}, h('span', { 'aria-hidden': 'true' }, '⚔️ '), d.title),
    h('div.rs-war-sub', {}, d.sub),
    d.pending ? h('div.rs-war-pending', {}, `📡 ${d.pending}`) : null,
    h('div.rs-war-note', {}, d.note));
}

export function onlineRoadResultBox(ctx, o) {
  let rs = null;
  try { rs = ctx.onlineRoad?.state?.(o?.mode === 'touchdown' ? 'touchdown' : 'classic') || null; } catch { rs = null; }
  const d = onlineRoadBoxData(o, rs);
  const f = fmt;
  const fill = h('div.progress-fill', { style: { '--p': d.pctBefore } });
  const box = h('div.rs-online-road', { dataset: { mode: d.mode } },
    h('div.rs-online-road-row', {},
      h('span.rs-online-road-now', {}, `🏆 ${d.label}: ${f(d.before)} → `, h('b', {}, f(d.after))),
      h(`span.rs-online-road-delta${d.delta < 0 ? '.is-neg' : d.delta === 0 ? '.is-zero' : ''}`, {}, `(${d.deltaText})`)),
    h('div.progress.progress-trophy.rs-online-road-bar', {}, fill,
      h('span.progress-label', {}, d.next != null ? `${d.best > d.after ? 'Récord ' : ''}${f(d.best)} / ${f(d.next)} · siguiente premio` : `${f(d.best)} 🏆 ¡Camino Online completado!`)),
    d.next != null ? h('div.rs-online-road-hint', {}, `¡${f(Math.max(0, d.next - d.best))} copas Online más para el siguiente premio del Camino Online!`) : null,
    d.protectedNote ? h('div.rs-online-protect', {}, d.protectedNote) : null);
  box._grow = () => { fill.style.setProperty('--p', d.pctAfter); };
  return box;
}

/** Botón «🛣️ Camino Online (N)» si hay premios del Camino Online por reclamar (si no, null). */
export function onlineRoadButton(ctx, mode, { cls = 'rs-road', onGo = null } = {}) {
  let n = 0;
  try { n = Number(ctx.onlineRoad?.claimableCount?.(mode)) || 0; } catch { n = 0; }
  if (!n || !(ctx.router?.has?.('onlineRoad') ?? true)) return null;
  return h(`button.${cls}.is-online.rs-online-road-btn`, { onclick: (e) => { e.stopPropagation(); onGo?.(); try { ctx.audio?.play?.('click'); } catch { /* nada */ } ctx.router.go('onlineRoad', { mode }, { replace: true }); } },
    h('span.rs-road-icon', {}, '🛣️'),
    h('span.rs-road-text', {}, h('b', {}, `Camino Online (${n})`), h('small', {}, `¡${n === 1 ? 'Tienes un premio' : `Tienes ${n} premios`} por reclamar! Toca para recogerlo${n === 1 ? '' : 's'}.`)),
    h('span.rs-road-go', {}, '▶'));
}

const DUO_NOTE = (level) => `Cartas a nivel ${level || 9} para los cuatro. Las copas 2 vs 2 son solo de este modo.`;

// Consejos de juego para después de perder (cortos y en positivo).
const TIPS = [
  'Defiende cerca de tus torres: ¡tus torres también disparan!',
  'Espera a tener mucha energía y ataca con varias cartas juntas.',
  'Las cartas con «×» salen más fuertes si aciertas la operación.',
  'Usa los hechizos sobre grupos de enemigos para aprovecharlos.',
  'Pon una tropa fuerte delante y las que disparan detrás.',
  'Truco: pon tropas detrás de tu torre del rey para separarlas (cada una va por un lado).',
  'Contra enemigos voladores, usa cartas que ataquen al aire.',
  'Mejora tus cartas en la colección para que sean más fuertes.',
];

export default {
  id: 'results', title: 'Resultados', showTopBar: false, showNav: false,

  mount(root, params = {}, ctx) {
    const content = ctx.content;
    const play = (n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
    const save = ctx.store.get();
    // Ajuste del juego o preferencia del sistema («reducir movimiento»), igual que la vista previa de la colección.
    const reduced = !!save.settings?.reducedMotion || prefersReducedMotion();
    const s = params.summary || { result: 'draw', crowns: 0, enemyCrowns: 0 };
    const g = params.granted || {};
    const mode = content.modesById?.[params.modeId] || {};
    const arena = content.arenasById?.[params.arenaId] || {};
    const isSurvival = (mode.handler || s.handlerId) === 'survival';
    const tut = g.tutorial || null; // batalla de práctica del tutorial
    const result = s.result;
    // Partida online Amistosa: sin trofeos ni premios; se dice bien claro y se ofrece otra amistosa con el mismo rival.
    // Elección online (design/draft §3.2): una amistosa con chip propio y «🃏 Otra Elección» (reta al mismo rival en Elección).
    const draftOnline = !!params.online?.draft;
    const friendly = !!params.online?.friendly || draftOnline;
    root.classList.add('rs-root', `rs-${result}`);
    if (friendly) root.classList.add('rs-friendly');
    if (draftOnline) root.classList.add('rs-draft');
    // Competitivo Online (design/competitive_online §5.4): 1 = por liga (caja de puntos de liga; ni copas ni trofeos),
    // 2 = amistosa de Competitivo (una amistosa más, con su chip). Siempre contra un compañero real.
    const leagueKindRs = params.online ? (Number(params.online.league) === 1 ? 1 : Number(params.online.league) === 2 ? 2 : 0) : 0;
    if (leagueKindRs) root.classList.add('rs-league-match');
    // Elección sin conexión (design/draft §2.3): Batalla libre con mazos elegidos. Chip propio y «🃏 Otra Elección».
    const draftLocal = !params.online && (params.draft || s.draft || g.draft) ? { mode: 'classic', difficulty: s.difficulty || 'normal', arenaId: params.arenaId, ...(params.draft && typeof params.draft === 'object' ? params.draft : {}) } : null;
    if (draftLocal) root.classList.add('rs-draft');
    // Batalla de GUERRA DE CLANES (design/clan_wars §9.5): puntos para el clan, ningún trofeo; «Seguir» vuelve a la pestaña Guerra.
    const war = params.online?.war && typeof params.online.war === 'object' ? params.online.war : null;
    if (war) root.classList.add('rs-war');
    // Partida del DESAFÍO ONLINE de un evento: sin trofeos; su cuadro enseña victorias, vidas y premios; se vuelve al evento.
    const evc = params.online?.ev && typeof params.online.ev === 'object' ? params.online.ev : null;
    if (evc) root.classList.add('rs-evc');
    // 2 VS 2 online (design/two_v_two §9): equipos, copas 2 vs 2 y botones propios. Nunca «IA» ni «Amistosa».
    const duo = params.online?.duo && typeof params.online.duo === 'object' ? params.online.duo : null;
    if (duo) root.classList.add('rs-duo');

    const fx = h('div.rs-fx');
    const title = isSurvival ? `¡Oleada ${s.wave || 0}!` : result === 'win' ? '¡Victoria!' : result === 'lose' ? 'Derrota' : 'Empate';
    const phrase = encouragement(s);
    const eqDef = (type) => { try { return ctx.cosmetics?.equippedDef?.(type) || null; } catch { return null; } };
    // Los cosméticos que se usaron en el combate (con «Aleatorio» ya resuelto); si no vienen, los equipados.
    const pc = params.cosmetics || {};
    const byId = (id) => (id ? content.cosmeticsById?.[id] || null : null);
    const avatar = eqDef('avatar') || content.cosmeticsById?.[save.profile?.avatar];
    const celebration = byId(pc.celebration) || eqDef('celebration');
    const victory = byId(pc.victoryEffect) || eqDef('victoryEffect');
    const myTitle = byId(pc.title) || eqDef('title') || byId(save.profile?.title);
    const oppTitle = byId(pc.oppTitle);
    const playerName = params.online?.myNick || save.profile?.name || 'Tú';
    registerFxLibrary(content);

    // README §7: el marco de perfil rodea el avatar y el fondo de perfil es el fondo de la tarjeta del jugador.
    const profFrame = eqDef('profileFrame');
    const profBg = eqDef('profileBackground');
    let avatarEl = null;
    if (profFrame) { try { avatarEl = h('div.rs-avatar.has-frame', {}, framedAvatar(ctx, avatar, profFrame, { lazy: false, animate: !reduced })); } catch { avatarEl = null; } }
    if (!avatarEl) avatarEl = h('div.rs-avatar', {}, imgWithFallback(avatar?.image, { emoji: avatar?.emoji || '🧒', color: '#3a8dff', className: 'rs-avatar-img' }));
    let bgEl = null;
    if (profBg) { try { bgEl = backgroundLayer(ctx, profBg, { lazy: false, animate: false }); } catch { bgEl = null; } }
    // Celebración: escena a pantalla completa con el avatar en el centro (se salta tocando). El efecto de victoria se
    // repite después en pequeño alrededor del avatar del héroe.
    const celebHost = result === 'win' && celebration ? h('div.rs-celebration', { 'aria-hidden': 'true' }, h('div.fx-skip-hint', {}, 'Toca para saltar')) : null;
    const victoryHost = result === 'win' ? h('div.rs-victory-mini', { 'aria-hidden': 'true' }) : null;
    const hero = h('div.rs-hero', {},
      h(`div.rs-pcard${bgEl ? '.has-bg' : ''}`, {}, bgEl, bgEl ? h('div.rs-pcard-shade') : null,
        h('div.rs-avatar-wrap', {}, victoryHost, avatarEl),
        // Nombre del jugador y, debajo, su título con cinta.
        h('div.rs-player', {}, h('div.rs-player-name', {}, playerName), myTitle ? renderTitleRibbon(myTitle, { size: 'm' }) : null)),
      h('div.rs-title', {}, title),
      duo ? h('div.rs-sub.rs-friendly-chip.rs-duo-chip', {}, '👫 2 vs 2 · con copas 2 vs 2')
        : draftOnline ? h('div.rs-sub.rs-friendly-chip.rs-draft-chip', {}, DRAFT_TEXT.chipNoTrophies)
        : leagueKindRs === 1 ? h('div.rs-sub.rs-friendly-chip.rs-league-chip', {}, `${LEAGUE_TEXT.battleRanked} · contra un compañero`)
        : leagueKindRs === 2 ? h('div.rs-sub.rs-friendly-chip.rs-league-chip.is-friendly', {}, `${LEAGUE_TEXT.chipFriendly} · no cuenta`)
        : friendly ? h('div.rs-sub.rs-friendly-chip', {}, '🤝 Amistosa · sin trofeos')
        : war ? h('div.rs-sub.rs-friendly-chip.rs-war-chip', {}, '⚔️ Batalla de guerra')
        : evc ? h('div.rs-sub.rs-friendly-chip.rs-evc-chip', {}, '🏆 Desafío online · sin trofeos')
        : params.online ? h('div.rs-sub.rs-online-sub', {}, `🌐 Online con copas · ${arena.name || 'contra un compañero'}`)
        : draftLocal ? h('div.rs-sub.rs-friendly-chip.rs-draft-chip', {}, DRAFT_TEXT.chipNoTrophies)
        : h('div.rs-sub', {}, isSurvival ? survivalText(s) : tut ? `🎓 Batalla de práctica ${tut.index + 1}/${tut.total} · ${tut.name}` : `${mode.name || 'Combate'} · ${arena.name || ''}`),
    );

    // Coronas
    const crowns = isSurvival ? null : duo ? duoCrownsEl(duo) : h('div.rs-crowns', {},
      h('div.rs-crown-side', {}, h('div.rs-crown-label', {}, playerName), h('div.rs-crown-row.me', {}, [0, 1, 2].map(() => h('span.rs-crown', {}, '👑')))),
      h('div.rs-vs', {}, 'VS'),
      h('div.rs-crown-side', {}, h('div.rs-crown-label', {}, s.opponent || 'Rival',
        war ? h('small.rs-opp-trophies.rs-opp-online', {}, ' 🛡️ De otro clan')
          : params.online ? h('small.rs-opp-trophies.rs-opp-online', {}, ` 👥 Compañero${s.opponentTrophies != null ? ` · 🏆 ${s.opponentTrophies}` : ''}`)
          : s.opponentTrophies != null ? h('small.rs-opp-trophies', {}, ` 🤖 IA · 🏆 ${s.opponentTrophies}${s.opponentLevel ? ` · Nv ${s.opponentLevel}` : ''}`) : null),
      oppTitle ? h('div.rs-opp-title', {}, renderTitleRibbon(oppTitle, { size: 's' })) : null,
      h('div.rs-crown-row.enemy', {}, [0, 1, 2].map(() => h('span.rs-crown', {}, '👑'))),
      // Tropa de torre del rival, en la cabecera: se ve sin desplazar (abajo la tapaban los botones fijos).
      s.opponentTrophies != null ? oppTroopRow(content, s) : null),
    );

    // Trofeos. Online por copas (Caminos Online): las copas Online van en su propia caja; nada de Subida de trofeos ni arenas.
    const onlineRoad = !friendly && g.onlineRoad && typeof g.onlineRoad === 'object' ? g.onlineRoad : null;
    const shownDelta = onlineRoad ? 0 : (g.trophyDelta || 0);
    const trophyNum = h('b', {}, '0');
    const trophies = shownDelta ? h(`div.rs-trophies${shownDelta < 0 ? '.neg' : ''}`, {}, h('span.rs-trophy-icon', {}, '🏆'), trophyNum) : null;
    // Subida de trofeos: trofeos antes → después, contra cuántos trofeos tenía el rival y barra hacia la siguiente arena.
    const ladderBox = g.ladder && !onlineRoad ? ladderResultBox(ctx, g, s) : null;
    let onlineBox = onlineRoad ? onlineRoadResultBox(ctx, onlineRoad) : null;
    if (duo) { try { onlineBox = duoResultBox(ctx, duo); } catch (e) { console.warn('[2v2] caja de resultados', e); } }
    // Liga Online: puntos de liga antes → después, liga y barra (solo en partidas por liga).
    let leagueBox = null;
    if (leagueKindRs === 1 && g.league && typeof g.league === 'object' && ctx.onlineLeague) { try { leagueBox = leagueResultBox(ctx, g.league); } catch (e) { console.warn('[liga] caja de resultados', e); } }
    let leagueClaim = 0; if (leagueKindRs === 1) { try { leagueClaim = Number(ctx.onlineLeague?.claimableCount?.()) || 0; } catch { leagueClaim = 0; } }
    const leagueRewardsBtn = leagueClaim > 0 && (ctx.router?.has?.('onlineLeague') ?? true)
      ? h('button.rs-road.is-online.rs-league-rewards', { onclick: (e) => { e.stopPropagation(); play('click'); ctx.router.go('onlineLeague', {}, { replace: true }); } }, `🎁 Premios de la Liga Online (${leagueClaim})`) : null;
    const oppDeck = Array.isArray(s.opponentDeck) && s.opponentDeck.length ? h('div.rs-opp-deck', {},
      h('div.rs-opp-deck-title', {}, `Mazo de ${s.opponent || 'tu rival'}`),
      h('div.rs-opp-deck-cards', {}, s.opponentDeck.map((id) => {
        const d = content.cardsById?.[id] || content.unitsById?.[id];
        return h('div.rs-opp-card', { title: d?.name || id }, imgWithFallback(d?.art || d?.sprite, { emoji: d?.emoji || '🃏', color: d?.color || '#5b6ee1', className: 'rs-opp-card-img', alt: d?.name || '' }));
      }))) : null;
    const newArenas = onlineRoad ? [] : (g.newArenas || []).map((id) => content.arenasById?.[id]).filter(Boolean);
    const arenaChips = newArenas.length ? h('div.rs-new-arenas', {}, newArenas.map((a) => h('div.rs-new-arena', {},
      imgWithFallback(a.banner, { emoji: '🏰', color: a.theme?.primary || '#4caf50', className: 'rs-new-arena-img' }),
      h('div', {}, h('small', {}, '¡Nueva arena!'), h('b', {}, a.name))))) : null;

    // Recompensas
    const rewards = h('div.rs-rewards');
    const items = [];
    // g.gold ya incluye el oro de los cofres convertidos: aquí se muestra aparte (en su propia ficha) para que la suma cuadre.
    const convertedGold = (g.convertedChests || []).reduce((s, c) => s + (c.gold || 0), 0);
    const plainGold = Math.max(0, (g.gold || 0) - convertedGold);
    if (plainGold) items.push({ icon: '💰', cls: 'gold', label: 'Oro', value: plainGold, sound: 'coin' });
    if (g.gems) items.push({ icon: gemIco(), cls: 'gems', label: 'Gemas', value: g.gems, sound: 'coin' });
    if (g.xp) items.push({ icon: '⭐', cls: 'xp', label: 'Experiencia', value: g.xp, sound: 'reveal' });
    // 3.5 Eventos: fichas del evento ganadas en esta batalla (victoria, coronas y multiplicaciones acertadas).
    for (const t of takeTokenGains(ctx)) items.push({ icon: tokenIcon(t.tok), cls: 'evtoken', label: tokenWord(t.tok, t.gained), value: t.gained, sound: 'coin', eventId: t.eventId });
    for (const c of g.chests || []) { const def = content.rewards?.chestsById?.[c]; items.push({ chest: def || { id: c, name: 'Cofre' }, sound: 'rareReveal' }); }
    for (const c of g.cards || []) { const def = content.cardsById?.[c.id]; if (def) items.push({ card: def, shards: c.shards, newCard: c.newCard, sound: c.newCard ? 'rareReveal' : 'reveal' }); }
    for (const id of g.cosmetics || []) { const def = content.cosmeticsById?.[id]; if (def) items.push({ cosmetic: def, sound: 'rareReveal' }); }
    if (g.raceComplete) items.push({ icon: '🏁', cls: 'race', label: '¡Carrera completada!', value: null, sound: 'levelUp' });
    else if (g.raceStage) items.push({ icon: '🏁', cls: 'race', label: `Etapa ${g.raceStage}/${g.raceTotal || '?'}`, value: null, sound: 'unlock' });
    if (g.dailyDone) items.push({ icon: '🌟', cls: 'daily', label: 'Desafío diario', value: null, sound: 'unlock' });
    for (const c of g.convertedChests || []) { const def = content.rewards?.chestsById?.[c.chestId]; items.push({ converted: def || { id: c.chestId, name: 'Cofre' }, gold: c.gold, sound: 'coin' }); }
    if (!items.length && leagueKindRs === 2) rewards.append(h('div.rs-empty.rs-friendly-empty', {}, `🤝 ${LEAGUE_TEXT.friendlyNote} No se ganan ni se pierden puntos, copas ni premios. ¡Buen entrenamiento!`));
    else if (!items.length && leagueKindRs === 1) rewards.append(h('div.rs-empty.rs-league-empty', {}, g.league?.reward?.capped ? 'Ya tienes los premios de hoy. ¡Tus puntos de liga siguen contando!' : 'El premio de la Liga Online es por ganar. ¡A por la siguiente!'));
    else if (!items.length && friendly) rewards.append(h('div.rs-empty.rs-friendly-empty', {}, draftOnline ? '🃏 Elección: es amistosa. No se ganan ni se pierden trofeos ni premios. ¡Buen entrenamiento!' : '🤝 Partida amistosa: no se ganan ni se pierden trofeos ni premios. ¡Buen entrenamiento!'));
    else if (!items.length && duo) rewards.append(h('div.rs-empty', {}, duo.outcome?.abandoned ? 'Saliste antes de terminar: esta vez no hay premio.' : 'Esta vez no hay premios… ¡pero habéis jugado en equipo!'));
    else if (!items.length) rewards.append(h('div.rs-empty', {}, tut ? (tut.replay ? 'Repetir las batallas de práctica no da premios… ¡pero entrenas un montón!' : tut.skipped ? 'Has saltado el tutorial, así que esta práctica no da premio. ¡Los premios te esperan en las batallas por trofeos!' : tut.won ? '¡Práctica ganada!' : '¡Gana la batalla de práctica para conseguir su premio!') : g.noReward === 'early_surrender'
      ? 'Si te rindes nada más empezar no hay premio. ¡Juega un poco más la próxima vez!'
      : 'Esta vez no hay premios… ¡pero has practicado mucho!'));

    function rewardEl(it) {
      if (it.converted) return h('div.rs-reward.converted', { title: 'Tu inventario de cofres estaba lleno' },
        imgWithFallback(it.converted.image, { emoji: '🎁', color: it.converted.color || '#a1887f', className: 'rs-reward-img' }),
        h('div.rs-reward-value', {}, `💰${it.gold}`),
        h('div.rs-reward-label', {}, `${it.converted.name || 'Cofre'}: ¡no cabía! Cambiado por oro`));
      if (it.chest) return h('div.rs-reward.chest', {}, imgWithFallback(it.chest.image, { emoji: '🎁', color: it.chest.color || '#a1887f', className: 'rs-reward-img' }), h('div.rs-reward-label', {}, it.chest.name || 'Cofre'));
      if (it.card) return h('div.rs-reward.card', { style: { '--rc': `var(--r-${it.card.rarity || 'common'})` } },
        imgWithFallback(it.card.art, { emoji: it.card.emoji || '🃏', color: it.card.color || '#5b6ee1', className: 'rs-reward-img' }),
        it.newCard ? h('div.rs-new', {}, '¡NUEVA!') : null,
        h('div.rs-reward-label', {}, it.card.name), h('div.rs-reward-value', {}, `×${it.shards || 1}`));
      if (it.cosmetic) return h('div.rs-reward.cosmetic', {}, imgWithFallback(cosmeticImage(it.cosmetic), { emoji: it.cosmetic.emoji || '🎨', color: '#9b5cff', className: 'rs-reward-img' }), h('div.rs-reward-label', {}, it.cosmetic.name));
      const v = h('div.rs-reward-value', {}, it.value != null ? '+0' : '');
      const el = h(`div.rs-reward.${it.cls}`, {}, h('div.rs-reward-icon', {}, it.icon), v, h('div.rs-reward-label', {}, it.label));
      el._count = () => { if (it.value != null) countUp(v, 0, it.value, 700); };
      return el;
    }

    // Matemáticas
    const total = (s.mathCorrect || 0) + (s.mathWrong || 0);
    const acc = total ? Math.round(((s.mathCorrect || 0) / total) * 100) : null;
    const math = h('div.rs-math', {},
      h('div.rs-math-title', {}, '🧮 Tus operaciones'),
      total ? h('div.rs-math-row', {},
        h('div.rs-math-stat.ok', {}, h('b', {}, String(s.mathCorrect || 0)), h('span', {}, 'aciertos')),
        h('div.rs-math-stat.ko', {}, h('b', {}, String(s.mathWrong || 0)), h('span', {}, 'fallos')),
        h('div.rs-math-stat.acc', {}, h('b', {}, `${acc}%`), h('span', {}, 'precisión')))
        : h('div.rs-math-none', {}, (() => {
          // Solo se sugiere jugar cartas «×» si el mazo de este combate tenía alguna (la práctica 1 no tiene).
          const deck = params.battleParams?.playerDeck || [];
          const hasMath = !deck.length || deck.some((id) => { const d = content.cardsById?.[id]; return !!(d?.mathGate || d?.activeAbility); });
          if (hasMath) return 'En este combate no has respondido operaciones. ¡Juega cartas con «×» para potenciarlas!';
          if (!tut) return 'En este combate no has respondido operaciones.';
          return tut.skipped || tut.replay || tut.index >= (tut.total || 3) - 1 ? 'En esta práctica no había operaciones. ¡En tu mazo de verdad hay cartas mágicas con «×»!'
            : 'En esta práctica no había operaciones. ¡Las cartas mágicas con «×» llegan en la siguiente práctica!';
        })()),
      h('div.rs-battle-stats', {},
        h('span', {}, `⏱️ ${Math.floor((s.durationSec || 0) / 60)}:${String((s.durationSec || 0) % 60).padStart(2, '0')}`),
        isSurvival ? null : h('span', {}, `🏰 ${s.towersDestroyed || 0} torre${s.towersDestroyed === 1 ? '' : 's'}`),
        h('span', {}, (() => { const n = s.cardsPlayed ?? s.unitsDeployed ?? 0; return `🃏 ${n} ${n === 1 ? 'carta jugada' : 'cartas jugadas'}`; })())));

    const next = params.next;
    // Online: «Seguir» vuelve a la Sala de la clase (o al clan, si la amistosa salió de allí), no al inicio.
    const onlineHome = params.online ? (evc ? ['events', { ...(evc.eventId ? { event: evc.eventId } : {}), tab: 'challenge' }] : war ? ['clan', { tab: 'war' }] : friendly && params.online.origin === 'clan' ? ['clan', {}] : ['online', { mode: leagueKindRs ? 'league' : params.online.mode || 'classic', again: true }]) : null;
    const goNext = () => { play('click'); if (leagueKindRs === 1) ctx.router.go('home', {}, { replace: true }); else if (onlineHome) ctx.router.go(onlineHome[0], onlineHome[1], { replace: true }); else if (next?.screen) ctx.router.go(next.screen, next.params || {}, { replace: true }); else ctx.router.go('home', {}, { replace: true }); };
    const isComp = params.battleParams?.rules?.compMatchId != null || !!g.competitive;
    const canRematch = !!params.battleParams && !(params.battleParams.raceStage != null && result === 'win') && !(tut && result === 'win' && !tut.replay);
    const buttons = h('div.rs-buttons', {},
      canRematch ? h(`button.btn.btn-blue.btn-big${draftLocal ? '.rs-draft-again' : ''}`, { onclick: () => {
        play('click');
        // Elección: otra elección con el mismo modo, dificultad y arena (parejas nuevas).
        if (draftLocal) { ctx.router.go('draft', { mode: draftLocal.mode, difficulty: draftLocal.difficulty, arenaId: draftLocal.arenaId }, { replace: true }); return; }
        // Competitivo: nunca se repite el rival guardado (su habilidad era la de tu liga de entonces): pasa por el
        // emparejamiento con tus puntos de AHORA, como el botón «Buscar rival» del Competitivo.
        if (isComp && ctx.competitive?.findOpponent) {
          const m = ctx.competitive.findOpponent();
          ctx.router.go('battle', ctx.competitive.battleParams(m), { replace: true });
          return;
        }
        const { seed, ...bp } = params.battleParams; ctx.router.go('battle', bp, { replace: true });
      } }, draftLocal ? DRAFT_TEXT.again : tut ? (result === 'win' ? '🔁 Otra vez' : '🔁 Reintentar') : g.ladder ? '🏆 Otra batalla' : isComp ? '⚔️ Otro rival' : '⚔️ Revancha') : null,
      // Online: otra partida contra un compañero (vuelve a la sala de la clase con la misma modalidad).
      friendly && friendlyAgainParams(params.online) ? h(`button.btn.btn-blue.btn-big.rs-friendly-again${draftOnline ? '.rs-draft-again' : ''}`, { onclick: () => { play('click'); ctx.router.go('online', friendlyAgainParams(params.online), { replace: true }); } }, draftOnline ? DRAFT_TEXT.again : '⚔️ Otra amistosa') : null,
      friendly && params.online.origin === 'clan' ? h('button.btn.btn-purple.btn-big.rs-to-clan', { onclick: () => { play('click'); ctx.router.go('clan', {}, { replace: true }); } }, '🛡️ Volver al clan') : null,
      params.online && !war && !evc && !(friendly && params.online.origin === 'clan') ? h('button.btn.btn-blue.btn-big.rs-online-again', { onclick: () => { play('click'); ctx.router.go('online', { mode: leagueKindRs ? 'league' : params.online.mode || 'classic', again: true, ...(friendly || leagueKindRs ? {} : { autoSearch: true }) }, { replace: true }); } }, leagueKindRs === 1 ? LEAGUE_TEXT.backToLeague : friendly ? '🌐 Sala de la clase' : '🔎 Jugar otra partida') : null,
      h('button.btn.btn-primary.btn-big.rs-continue', { onclick: goNext }, leagueKindRs === 1 ? '🏠 Inicio' : evc ? '🏆 Volver al desafío' : next?.screen ? 'Seguir ▶' : 'Seguir'));
    // Online: los botones (que vuelven a la sala, no repiten la partida) están quietos y listos desde el principio: un
    // toque rápido en «Buscar otro rival» no cae en otra cosa mientras entran las animaciones.
    if (duo) buttons.replaceChildren(...duoButtons(ctx, duo, play));
    if (params.online) buttons.classList.add('show', 'ready', 'rs-buttons-online');

    const tip = result === 'lose' && !isSurvival ? h('div.rs-tip', {}, h('span.rs-tip-icon', {}, '💡'), h('span', {}, TIPS[Math.floor(Math.random() * TIPS.length)])) : null;
    const reasonText = isSurvival ? null : duo ? duoReasonText(s, duo) : endReasonText(s, { isBoss: (mode.handler || s.handlerId) === 'boss' });
    const notes = [reasonText, params.online?.statsLine ? (duo ? params.online.statsLine : `${leagueKindRs === 1 ? '🏆' : friendly ? '🤝' : '🌐'} ${params.online.statsLine}`) : null, duo ? DUO_NOTE(duo.level) : null, leagueKindRs === 2 ? LEAGUE_TEXT.friendlyNote : null, draftOnline ? 'Elección: cartas a nivel 9 para los dos; no da trofeos.' : null, onlineRoad || leagueBox ? null : g.trophyNote, g.bossRepeat ? 'Ya habías vencido a este jefe: el gran premio es solo la primera vez. ¡Esta vez, premio de victoria!' : null,
      (g.convertedChests || []).length ? '🎁 Tus 4 huecos de cofres estaban llenos: el cofre nuevo se ha cambiado por oro. ¡Abre uno y en su hueco cabrá otro!' : null].filter(Boolean);
    const notesEl = notes.length ? h('div.rs-notes', {}, notes.map((t) => h('div.rs-note', {}, t))) : null;
    const warBox = war ? warResultBox(war) : evc ? challengeResultBox(ctx, evc) : null;
    // Hito del Camino de trofeos alcanzado y sin recoger: aviso con botón (si no, el premio exclusivo pasa desapercibido).
    let roadBox = null;
    if (duo) roadBox = duoRoadButton(ctx, { play });
    else if (onlineRoad) roadBox = onlineRoadButton(ctx, onlineRoad.mode === 'touchdown' ? 'touchdown' : 'classic');
    else if (g.trophyDelta > 0) {
      let ready = [];
      try { ready = (ctx.arenas?.road?.() || []).filter((m) => m.claimable); } catch { ready = []; }
      if (ready.length) {
        const excl = ready.some((m) => (m.bonusOnly ? m.pendingCosmetics : m.cosmetics)?.length);
        roadBox = h('button.rs-road', { onclick: (e) => { e.stopPropagation(); play('click'); ctx.router.go('trophyRoad', {}, { replace: true }); } },
          h('span.rs-road-icon', {}, '🛤️'),
          h('span.rs-road-text', {}, h('b', {}, '¡Premio del Camino listo!'), h('small', {}, excl ? '⭐ ¡Con un premio EXCLUSIVO! Toca para recogerlo.' : 'Toca para recogerlo en el Camino de trofeos.')),
          h('span.rs-road-go', {}, '▶'));
      }
    }
    const tutBox = tut ? h('div.rs-tutorial', { html: tut.unlockedRanked
      ? '🏆 <b>¡Has superado las 3 batallas de práctica!</b> Ya puedes jugar batallas de verdad y <b>subir copas</b>. Pulsa «Seguir»: después, el Profe Búho te enseñará a <b>abrir el cofre</b> 🎁 que acabas de ganar.'
      : tut.advanced ? `✅ <b>¡Práctica superada!</b> Pulsa «Seguir» y luego <b>¡BATALLA!</b> para la siguiente batalla de práctica (${tut.index + 2}/${tut.total}).`
        : tut.skipped ? (tut.won ? '🎓 <b>¡Práctica ganada!</b> Has saltado el tutorial: pulsa «Seguir» y luego <b>¡BATALLA!</b> para jugar por trofeos.'
          : '🎓 Has saltado el tutorial: pulsa «Seguir» y luego <b>¡BATALLA!</b> para jugar por trofeos.')
        : tut.won ? '🎓 ¡Buena práctica! Las batallas de práctica no dan ni quitan trofeos.'
          : '🎓 ¡Casi! En las batallas de práctica no se pierde nada. <b>¡Inténtalo otra vez!</b>' }) : null;
    const panel = h('div.rs-panel', {}, crowns, tutBox, warBox, notesEl, trophies, ladderBox, onlineBox, leagueBox, leagueRewardsBtn, roadBox, arenaChips, h('div.rs-section-title', {}, 'Premios'), rewards, math, oppDeck, h('div.rs-phrase', {}, phrase), tip, buttons);
    root.append(fx, h('div.rs-wrap', {}, hero, panel));
    // Desafío superado: los tres premios de campeón se revelan a lo grande (título, marco dorado y emote).
    if (evc?.completed) {
      const sum = { cosmeticItems: (evc.paid || []).flatMap((p) => p.cosmeticItems || []), cosmetics: (evc.paid || []).flatMap((p) => p.cosmetics || []) };
      const revealItems = revealItemsFromSummary(sum, content);
      if (revealItems.length) timers.push(setTimeout(() => { if (root.isConnected) revealCosmetics(ctx, revealItems, { title: '🏆 ¡Desafío superado!', source: 'eventChallenge' }); }, 2600));
    }
    if (celebHost) root.append(celebHost);

    // ---------- Secuencia animada ----------
    let tms = 300;
    let fxSkip = () => {};
    if (result === 'win') {
      later(() => play('victory'), 100);
      // El efecto de victoria se repite en pequeño detrás del héroe; la celebración, alrededor del avatar (≤ 4 s, se saltan con un toque).
      let fxSkipped = false;
      const startVictoryMini = () => {
        if (fxSkipped || !victory || !victoryHost?.isConnected) return;
        const w = victoryHost.clientWidth || 240; const hh = victoryHost.clientHeight || 200;
        fxCtls.push(playVictoryEffect(victoryHost, victory, { mini: true, reduced, skippable: false, anchors: { enemyKing: { x: w / 2, y: hh * 0.15 }, myKing: { x: w / 2, y: hh * 0.5 } },
          deckArt: (params.summary?.playedCardIds || []).map((id) => content.cardsById?.[id]?.art).filter(Boolean) }));
      };
      fxSkip = () => { fxSkipped = true; };
      if (!victory) timers.push(setTimeout(() => confetti(fx, { colors: ['#ffd54f', '#fff59d', '#ffffff'], shape: 'star', count: 40, duration: 2.5 }, reduced), 150));
      if (celebHost) {
        timers.push(setTimeout(() => {
          if (!celebHost.isConnected) return;
          if (fxSkipped) { celebHost.remove(); startVictoryMini(); return; }
          const w = celebHost.clientWidth || 360; const hh = celebHost.clientHeight || 640;
          let kingTower = null;
          try { kingTower = byId(pc.towerSkin)?.images?.king || ctx.cosmetics?.equippedDef?.('towerSkin')?.images?.king || null; } catch { /* nada */ }
          let deck = params.battleParams?.playerDeck || [];
          if (!deck.length) { try { deck = ctx.decks?.getActive?.() || []; } catch { deck = []; } }
          let frameColor = '#3a8dff';
          try { const pf = ctx.cosmetics?.equippedDef?.('profileFrame'); frameColor = pf?.data?.color || pf?.data?.glow || frameColor; } catch { /* nada */ }
          celebHost.classList.add('show');
          root.classList.add('is-celebrating');
          const ctl = playCelebration(celebHost, celebration, {
            reduced, play, skippable: false, center: { x: w / 2, y: hh * 0.42 }, avatarSize: Math.min(w, hh) * 0.24,
            avatar: { src: avatar?.image || null, emoji: avatar?.emoji || '🧒', color: '#3a8dff' },
            kingTower, frameColor, playerName, trophies: onlineRoad ? Math.max(0, Number(onlineRoad.delta) || 0) : g.trophyDelta > 0 ? g.trophyDelta : 0,
            deckSprites: deck.map((id) => content.cardsById?.[id]).filter(Boolean).map((d) => ({ src: d.sprite || d.art, emoji: d.emoji, spell: d.type === 'spell' })),
          });
          fxCtls.push(ctl);
          ctl.done.then(() => { root.classList.remove('is-celebrating'); celebHost.classList.add('hide'); setTimeout(() => celebHost.remove(), 260); startVictoryMini(); });
        }, 200));
      } else timers.push(setTimeout(startVictoryMini, 200));
    }
    if (crowns) {
      const mine = [...crowns.querySelectorAll('.rs-crown-row.me .rs-crown')];
      const theirs = [...crowns.querySelectorAll('.rs-crown-row.enemy .rs-crown')];
      for (let i = 0; i < 3; i++) {
        if (i < (s.crowns || 0)) later(() => { mine[i].classList.add('on'); play('reveal'); }, tms += 380);
      }
      for (let i = 0; i < (s.enemyCrowns || 0); i++) later(() => theirs[i].classList.add('on'), tms + 100 + i * 120);
      tms += 300;
    }
    if (trophies) later(() => { trophies.classList.add('show'); countUp(trophyNum, 0, shownDelta, 900, shownDelta > 0 ? '+' : ''); play(shownDelta > 0 ? 'coin' : 'whoosh'); }, tms += 350);
    if (ladderBox) later(() => { ladderBox.classList.add('show'); requestAnimationFrame(() => ladderBox._grow?.()); }, tms += 250);
    if (onlineBox) later(() => { onlineBox.classList.add('show'); requestAnimationFrame(() => onlineBox._grow?.()); play((onlineRoad ? onlineRoad.delta : Number(duo?.outcome?.delta) || 0) > 0 ? 'coin' : 'whoosh'); }, tms += 350);
    if (leagueBox) later(() => { leagueBox.classList.add('show'); play(g.league?.leagueUp ? 'levelUp' : (Number(g.league?.delta) || 0) > 0 ? 'coin' : 'whoosh'); }, tms += 350);
    if (arenaChips) later(() => { arenaChips.classList.add('show'); play('unlock'); }, tms += 600);
    items.forEach((it) => {
      later(() => {
        const el = rewardEl(it);
        rewards.append(el);
        requestAnimationFrame(() => el.classList.add('show'));
        el._count?.();
        play(it.sound || 'reveal');
      }, tms += 420);
    });
    later(() => { math.classList.add('show'); }, tms += 400);
    // Los botones solo aceptan toques cuando ya se ven (evita una revancha sin querer durante la animación).
    later(() => { buttons.classList.add('show'); setTimeout(() => buttons.classList.add('ready'), 300); }, tms += 250);
    // Un toque en la pantalla (fuera de los botones) salta la animación y muestra todo.
    const onSkip = (e) => {
      if (e.target.closest?.('.rs-buttons')) return;
      fxSkip(); for (const c of fxCtls.slice()) c.skip?.();   // también salta la celebración y el efecto de victoria
      if (buttons.classList.contains('ready')) return;
      skipReveal();
    };
    root.addEventListener('pointerdown', onSkip);
    try { ctx.audio?.playMusic?.(result === 'win' ? 'victory' : 'menu'); } catch { /* nada */ }
    // La fanfarria de victoria no se repite: al terminar vuelve la música del menú.
    if (result === 'win') timers.push(setTimeout(() => { if (ctx.router?.current === 'results') { try { ctx.audio?.playMusic?.('menu'); } catch { /* nada */ } } }, 9000));
  },

  unmount() { timers.forEach(clearTimeout); timers = []; pending = []; for (const c of fxCtls.slice()) c.stop?.(); fxCtls = []; },
};

/** Tropa de torre del rival (Subida de trofeos) con el nivel de sus torres. */
function oppTroopRow(content, s) {
  const t = content.towerTroopsById?.[s.towerTroopIds?.[1]];
  if (!t) return null;
  return h('div.rs-opp-troop', { dataset: { troop: t.id } },
    imgWithFallback(t.art, { emoji: t.emoji || '🏹', color: t.color || '#43a047', className: 'rs-opp-troop-img', alt: t.name }),
    h('span.rs-opp-troop-text', { title: `Tropa de torre: ${t.name}` }, h('b', {}, t.name), h('small', {}, `🏰 Torres nivel ${s.towerLevels?.[1] || 1}`)));
}
