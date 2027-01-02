// Online (design/online/ARCHITECTURE.md §10.1-10.2): jugar en directo contra un compañero de clase.
// Estados de la pantalla:
//   noconfig  → «Online todavía no está activado» + pasos para el profe (nunca un botón muerto)
//   connecting / error → conectando con el servidor (inicio de sesión anónimo) / error en español con «Reintentar»
//   join      → código de clase (6) + apodo (nada de nombres reales) → Entrar
//   lobby     → quién está en línea (con «Retar»), Clásico / Touchdown, «Buscar rival», estadísticas contra compañeros
//   searching → animación de espera, segundos, «Cancelar»; a los 60 s solo un aviso «Nadie más está buscando… seguimos esperando» (online nunca empareja con la IA)
//   found     → «¡Rival encontrado!» (Touchdown: calentamiento) → «Esperando a <apodo>…» → pantalla onlineBattle
//   rejoin    → partida a medias tras recargar: «Volver a la partida» (antes de que pase el tiempo de desconexión)
//   challenging → reto enviado (⚔️ Retar: «🤝 Amistosa» sin trofeos o «🏆 Con trofeos»), esperando la respuesta
// Partidas AMISTOSAS: solo por reto directo (desde la sala con ⚔️ Retar › Amistosa, desde el clan con ⚔️ Amistosa o con
// «⚔️ Otra amistosa» en los resultados). «Buscar rival» siempre es con trofeos.
// ELECCIÓN (design/draft): variante SIEMPRE amistosa dentro de Clásico y de Touchdown. Se entra con ⚔️ Retar › «🃏 Elección» o
// con «🃏 Buscar Elección» (cola propia del modo elegido). Antes de la partida, fase de elección sincronizada por la sala
// (runDraft): misma semilla, cada cliente envía sus 4 bits; salir, desconectarse o tardar demasiado cancela y vuelve a la sala.
// COMPETITIVO ONLINE (design/competitive_online): tercer modo de la sala («🏆 Competitivo», memory.mode === 'league').
// Bloqueado hasta 5.000 copas Online de récord (o con reglas antiguas en el servidor): candado con su ventana, nunca un
// botón muerto. Elegido, el cuerpo de la sala es la Liga Online (leaguePanel) y el ranking de la clase. En la red es una
// partida clásica (netMode) con match.league = 1 (por liga: «🔎 Buscar rival de liga» o reto «Por liga») | 2 (amistosa de
// Competitivo, solo por reto). Aquí no hay Elección. Solo compañeros de clase: nunca la IA.
// params: { mode?: 'classic'|'touchdown'|'league', rejoin?: pending, notice?: texto,
//           direct?: { kind: 'challenge'|'match', origin: 'lobby'|'clan', mode, rival: { uid, nick, avatar, code? }, match? } }
//   direct = reto amistoso que llega de fuera de la sala: del clan (retar o reto aceptado allí) o de «Otra amistosa».
//   direct.kind === 'war' ({ deck, cid, code }): batalla de GUERRA DE CLANES (design/clan_wars §9.4) desde la pestaña Guerra del
//   clan: busca a un jugador de OTRO clan de la clase (nunca la IA), con el mazo de guerra elegido y los niveles reales.
import { h, clear, imgWithFallback } from '../dom.js';
import { sanitizeNick } from '../../net/nickname.js';
import { puente } from '../../../casa/puente.js';   // [web]
import { startLadder } from './play.js';   // [web]
import { cambiaDeClase, ponProfeJuega, soloMira } from '../../../casa/juego/enlinea.js';
import { conexion } from '../../../casa/juego/firebase.js';
import { fmt } from '../../core/util.js';
import { onlineConfigInfo, connectOnline, currentOnlineSession, publishLeagueRow } from '../onlineClient.js';
import { getOnline, setOnlineIdentity, onlineStatsLine, friendlyStatsLine, hasFriendlyGames, settleOnlinePending, clearOnlinePending, markOnlinePending, freshOnlinePending } from '../../progression/onlineStats.js';
import { settleAbandonedBattle } from '../../battle/battleResults.js';
import { livesText } from '../../progression/eventChallenge.js';
import { runWarmup } from './touchdownMath.js';
import { ONLINE_REJOIN_MS } from '../../progression/touchdownSystem.js';
import { classNoticeText } from './accountView.js';
import { DRAFT_TEXT, DRAFT_MODE_LABEL } from '../../draft/draftText.js';
import { generateDraft, draftConfig, draftProblems } from '../../draft/draft.js';
import { createDraftView } from '../draftView.js';
import { isDraftDenied } from '../../net/draftService.js';
import { onlineSetupProblem } from '../../battle/onlineSetup.js';
import { leagueRankingRows, leagueResultLine } from '../../progression/onlineLeague.js';
import { isLeagueDenied } from '../../net/leagueService.js';
import { LEAGUE_TEXT, leagueTexts, leagueModeInfo, openLeagueLock, openLeagueCelebration, openLeagueSeasonEnd, leaguePanel, leagueRankingCard, leagueHelpParts, leagueSearchButton } from '../onlineLeagueView.js';
import { HUB_TEXT, hubBar, mountHub, unmountHub, onlinePrizeCount, openHowItWorks } from '../onlineHub.js';
import { clanBadgeInfo, maybeStartClanBackground } from '../clanClient.js';
import { showRewardModal } from './missions.js';
import { duoHistoryTitle, duoMateStatus } from '../duoView.js';
import { duoModeButtonInfo, duoSupport, openDuoLock, recheckDuo, publishDuoTrophies, duoMateRowEl, duoPlayParts, duoHelpParts, duoTrophyCount, onDuoInvites, findMate as findDuoMate, inviteMate as inviteDuoMate, renderDuoRejoin, settleDuoRejoin, stopDuoLobby, tryDuoRejoin } from '../duoLobby.js';

/** ¿Hay una cuenta (apodo + PIN) abierta en este dispositivo? Entonces Online usa su apodo y su clase sin preguntar. */
const hasAccount = (ctx) => ctx.account?.state === 'signed';

/** [web] Lo mismo que CLASS_NOTICES, para un profe. */
const PROFE_NOTICES = {
  'sin-clase': 'Aún no tienes ninguna clase. Créala en «Mis clases», en el mapa de MultiGalaxia: aquí se juega solo entre compañeros de clase.',
  elige: '¿Qué clase quieres ver?',
  apagado: 'El juego está apagado. Se enciende en el Panel del profe.',
  closed: 'Has cerrado la sala de esta clase. Ábrela en la Zona del profesor › En línea.',
};

/** Batalla de guerra a medias (recarga o cierre): lo que pasa con los puntos, dicho igual en todas las pantallas. */
export const WAR_REJOIN_TEXT = {
  leave: 'Es una batalla de guerra: si no vuelves, son 0 puntos para tu clan y el mazo queda gastado hoy. No cambia tus trofeos.',
  over: 'Era una batalla de guerra: 0 puntos para tu clan y el mazo queda gastado hoy. No cambia tus trofeos.',
};

const MODES = [
  { id: 'classic', name: 'Clásico', icon: '🏰', desc: 'Derriba las torres del rival' },
  { id: 'touchdown', name: 'Touchdown', icon: '🏈', desc: 'Lleva tus tropas a la zona rival' },
  { id: 'league', name: LEAGUE_TEXT.modeName, icon: LEAGUE_TEXT.modeIcon, desc: 'Liga Online contra tus compañeros' },
  // 2 vs 2 (design/two_v_two): cuarto modo; su cuerpo de la sala lo pinta ../duoLobby.js. Solo personas, nunca IA.
  { id: 'duo', name: '2 vs 2', icon: '👫', desc: 'Dos contra dos con tus compañeros' },
];
/** Modalidad que viaja por la red: el Competitivo Online es una partida clásica (con meta.lg). Puro. */
export const netMode = (id) => (id === 'touchdown' ? 'touchdown' : 'classic');
/** Tipo de partida de Competitivo de un reto o emparejamiento: 1 (por liga) | 2 (amistosa) | 0. Puro. */
export const leagueOf = (x) => (x?.league === 1 || x?.league === 2 ? x.league : 0);
const STATUS_TEXT = { lobby: 'en la sala', searching: 'buscando rival', playing: 'jugando' };
/** Textos de los tres tipos de partida (puros, también para las pruebas). La Elección es siempre amistosa. */
export const KIND_TEXT = {
  friendly: { chip: '🤝 Amistosa', line: 'Amistosa: no se ganan ni se pierden trofeos.' },
  ranked: { chip: '🏆 Con trofeos', line: 'Con trofeos: se ganan y se pierden copas Online, como en «Buscar rival».' },
  draft: { chip: DRAFT_TEXT.chip, line: DRAFT_TEXT.line, pick: 'Cada uno elige 4 cartas y le deja 4 al rival. Siempre amistosa: sin trofeos.',
    search: '🃏 Buscar Elección', searchLine: 'Amistosa: sin trofeos', locked: '🔒 ' },
};
export const kindOf = (friendly, draft = false) => (draft ? KIND_TEXT.draft : friendly ? KIND_TEXT.friendly : KIND_TEXT.ranked);
/** Estado de un compañero en la lista de la sala (puro): «buscando Elección (Clásico)», «buscando rival (Touchdown)»… */
export function mateStatusText(p = {}) {
  // Competitivo Online (presencia lg === 2): cola propia, siempre clásica; no se añade la modalidad.
  if (p.status === 'searching' && p.lg === 2) return LEAGUE_TEXT.mateSearching;
  // 2 vs 2 (presencia tv 1 / 2): «buscando compañero (2 vs 2)» / «en equipo, buscando rivales (2 vs 2)».
  const duo = duoMateStatus(p);
  if (duo) return duo;
  const base = p.status === 'searching' && p.dr === true ? 'buscando Elección' : (STATUS_TEXT[p.status] || 'en la sala');
  return base + (p.status === 'searching' && p.mode ? ` (${p.mode === 'touchdown' ? 'Touchdown' : 'Clásico'})` : '');
}
/** Etiqueta de una línea del historial de la sala (puro): { cls, icon, title }. La Elección manda sobre «Amistosa». */
export function historyTag(x = {}) {
  // 2 vs 2: «✓ 👫» con el título «2 vs 2 · con Marco contra Sara y Hugo» (nunca se confunde con un 1 contra 1).
  if (x.duo) return { cls: '.is-duo', icon: '👫', title: '2 vs 2 · ', full: duoHistoryTitle(x) };
  // Competitivo Online: por liga («Liga Online») o amistosa de Competitivo. Nunca se confunde con una partida con copas.
  if (x.league && x.friendly) return { cls: '.is-friendly.is-league', icon: '🤝🏆', title: 'Amistosa de Competitivo · ' };
  if (x.league) return { cls: '.is-league', icon: '🏆', title: 'Liga Online · ' };
  if (x.draft) return { cls: '.is-friendly.is-draft', icon: '🃏', title: 'Elección · ' };
  if (x.friendly) return { cls: '.is-friendly', icon: '🤝', title: 'Amistosa · ' };
  if (x.war) return { cls: '.is-war', icon: '⚔️', title: 'Guerra de clanes · ' };
  if (x.ev) return { cls: '.is-ev', icon: '🏆', title: 'Desafío online · ' };
  return { cls: '', icon: '', title: '' };
}
const modeLabel = (mode) => (mode === 'touchdown' ? '🏈 Touchdown' : mode === 'league' ? '🏆 Competitivo' : mode === 'duo' ? '👫 2 vs 2' : '🏰 Clásico');
let memory = { mode: 'classic', tab: 'play' };
/** Textos de «❓ ¿Cómo funciona?» de Clásico y Touchdown: los tres párrafos que antes iban encima de los botones (iguales). */
export const LOBBY_HELP = (ctx) => [
  `⚖️ Todas las cartas a nivel ${ctx?.content?.online?.level ?? 9} para los dos: gana quien mejor juega. Juegas con tu mazo.`,
  '🔎 «Buscar rival» es con trofeos (copas Online, aparte de las de la IA). Con ⚔️ Retar eliges: 🏆 Con trofeos, 🤝 Amistosa o 🃏 Elección (las dos sin trofeos).',
  `🃏 Elección: ${KIND_TEXT.draft.pick}`,
];
/** Modalidad de red de la elegida en la sala. */
const nm = () => netMode(memory.mode);
/** Lo que mi presencia dice del Competitivo Online: 1 = desbloqueado, 0 = lo conozco pero aún no. */
const myLeagueFlag = (ctx) => { try { return ctx.onlineLeague?.enabled?.() ? (ctx.onlineLeague.isUnlocked() ? 1 : 0) : null; } catch { return null; } };

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };

/** [web] El juego en línea aún no está: lo mismo en Online, en Clanes y en los desafíos. */
export const comingSoon = (ctx, text) => h('div.ol-card.ol-noconfig', {},
  h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🚀'),
  h('h2', {}, '¡Muy pronto!'),
  h('p', {}, text),
  h('p.ol-dim', {}, 'Mientras tanto, puedes jugar contra la IA en la Subida de trofeos o en Touchdown.'),
  h('div.ol-actions', {}, h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Volver')));

/** Mazo válido para Online: 8 cartas distintas del juego. → texto del problema o null. Puro. */
export function onlineDeckProblem(content, deck) {
  if (!Array.isArray(deck) || deck.length !== 8 || new Set(deck).size !== 8) return 'Tu mazo necesita 8 cartas distintas.';
  if (deck.some((id) => !content?.cardsById?.[id] || content.cardsById[id].token)) return 'Tu mazo tiene una carta que no se puede usar online.';
  return null;
}

function myAvatar(ctx) {
  let def = null;
  try { def = ctx.cosmetics?.equippedDef?.('avatar') || null; } catch { def = null; }
  def ||= ctx.content.cosmeticsById?.[ctx.store.get().profile?.avatar] || null;
  return def ? { id: def.id, src: def.image || def.art?.[0]?.path || null, emoji: def.emoji || '🧒' } : { id: null, src: null, emoji: '🧒' };
}
export function avatarOf(content, id) {
  const def = id ? content.cosmeticsById?.[id] : null;
  return { src: def?.image || def?.art?.[0]?.path || null, emoji: def?.emoji || '👥' };
}
const avatarEl = (a, cls = 'ol-avatar') => h(`div.${cls}`, {}, imgWithFallback(a.src, { emoji: a.emoji || '👥', color: '#3a8dff', className: 'ol-avatar-img' }));

/** Copas Online de la modalidad (Caminos Online: separadas de los trofeos contra la IA). */
export function modeTrophies(ctx, mode) {
  try { const n = Number(ctx.onlineRoad?.trophies?.(mode === 'touchdown' ? 'touchdown' : 'classic')); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0; } catch { return 0; }
}
/** Ficha de copas Online de un compañero (presencia `tr`): solo si llega un número. Puro. */
export function mateTrophyChip(p = {}) {
  const n = Number(p?.tr);
  if (p?.tr == null || !Number.isFinite(n) || n < 0) return null;
  const icon = p.mode === 'touchdown' ? ' 🏈' : p.mode === 'classic' ? ' 🏰' : '';
  return `🏆 ${fmt(Math.floor(n))}${icon}`;
}
function myCosmetics(ctx) {
  const out = {};
  try { const t = ctx.cosmetics?.equipped?.('towerSkin'); if (typeof t === 'string') out.towerSkin = t; } catch { /* nada */ }
  if (!out.towerSkin) { const t = ctx.store.get().cosmetics?.equipped?.towerSkin; if (t) out.towerSkin = t; }
  return out;
}

/** Contenido de la ventana «¡Te han retado!» (también la usa el clan): quién, modalidad y, muy claro, el tipo de partida. */
export function challengeBody(ctx, c) {
  const lg = leagueOf(c);
  if (lg) {
    // Reto de Competitivo Online: se ve el tipo ANTES de aceptar (por liga: cuenta; amistosa: no cuenta).
    return h(`div.ol-challenge-in.is-league${lg === 2 ? '.is-friendly' : ''}`, { dataset: { league: String(lg) } }, avatarEl(avatarOf(ctx.content, c.avatar), 'ol-avatar.ol-avatar-big'),
      h('p', {}, h('b', {}, c.nick || 'Un compañero'), ' te reta a 🏆 Competitivo.'),
      h(`span.ol-kind-chip.is-league${lg === 2 ? '.is-friendly' : ''}`, {}, lg === 2 ? LEAGUE_TEXT.chipFriendly : LEAGUE_TEXT.chipRanked),
      h(`p.ol-kind-line.is-league${lg === 2 ? '.is-friendly' : ''}`, {}, lg === 2 ? LEAGUE_TEXT.friendlyLine : LEAGUE_TEXT.rankedLine),
      h('p.ol-dim', {}, 'Reglas del Competitivo: cartas a nivel 9 para los dos.'));
  }
  const draft = c.draft === true;
  const friendly = c.friendly === true || draft;
  const kind = kindOf(friendly, draft);
  return h(`div.ol-challenge-in${friendly ? '.is-friendly' : ''}${draft ? '.is-draft' : ''}`, {}, avatarEl(avatarOf(ctx.content, c.avatar), 'ol-avatar.ol-avatar-big'),
    h('p', {}, h('b', {}, c.nick || 'Un compañero'), ` te reta a ${c.mode === 'touchdown' ? 'Touchdown' : 'Clásico'}.`),
    draft ? h('span.ol-kind-chip.is-friendly.is-draft', {}, KIND_TEXT.draft.chip) : null,
    h(`p.ol-kind-line${friendly ? '.is-friendly' : ''}${draft ? '.is-draft' : ''}`, {}, draft ? kind.line : `${friendly ? '🤝' : '🏆'} ${kind.line}`),
    h('p.ol-dim', {}, 'Cartas a nivel 9 para los dos.'));
}

/** Contenido de un botón de la ventana «⚔️ Retar»: el tipo de partida y, debajo, qué significa (sin viñetas aparte). */
const kindOpt = (chip, line) => [h('b.ol-kind-opt', {}, chip), h('small.ol-kind-opt-line', {}, line)];

/** Texto del título de campeón de un compañero (su `ti` de la presencia), o null. */
function mateTitle(ctx, p) { try { return ctx.eventChallenge?.titleText?.(p?.ti) || null; } catch { return null; } }

/** [web] En estos momentos el botón de volver al mapa no está: se saldría sin querer. */
const OCUPADA = new Set(['searching', 'found', 'draft', 'challenging', 'rejoining', 'rejoin']);

export default {
  id: 'online', title: 'Online', showTopBar: false, showNav: false,
  get state() { return this.estado; },
  set state(s) { this.estado = s; puente.ocupada?.(OCUPADA.has(s)); },

  mount(root, params = {}, ctx) {
    this.ctx = ctx; this.root = root; this.alive = true; this.params = params || {};
    this.offs = []; this.timers = []; this.classmates = []; this.toBattle = false; this.searchToken = 0;
    // El objeto de la pantalla se reutiliza entre visitas: nada de un reto anterior (aceptado) puede bloquear los nuevos.
    this.challengeModalFor = null; this.challengeTo = null; this.challengeOut = null; this.closeChallengeModal = null;
    this.origin = params.direct?.origin === 'clan' ? 'clan' : params.direct?.origin === 'events' ? 'events' : 'lobby';
    this.war = null;
    this.evc = params.direct?.kind === 'eventChallenge' ? { eventId: params.direct.eventId } : null;
    this.rivalHint = params.direct?.rival || null;
    if (params.mode === 'classic' || params.mode === 'touchdown' || params.mode === 'league' || params.mode === 'duo') memory.mode = params.mode;
    // Sección de la sala (design/online_menu): «⚔️ Jugar» siempre al entrar, salvo que se pida «🎁 Premios» (vuelta de un Camino).
    memory.tab = params.tab === 'prizes' ? 'prizes' : 'play';
    // 2 vs 2: estado de la formación de equipo (invitaciones, espera «Sois N de 4»); lo lleva ../duoLobby.js.
    this.duo = {}; this.memory = memory;
    this.leaguePanelApi = null; this.leagueRankAt = 0; this.leagueSeasonShown = false;
    // Vengo del enlace «Competitivo Online» del Competitivo contra la IA: si está con candado, la sala lo explica al llegar.
    this.leagueExplain = params.mode === 'league' && params.explainLock === true;
    if (params.direct?.mode === 'classic' || params.direct?.mode === 'touchdown') memory.mode = leagueOf(params.direct) ? 'league' : params.direct.mode;
    root.classList.add('ol-root');
    const info = onlineConfigInfo(ctx);
    if (!info.config) {
      // Sin servidor no se puede volver a una partida: se liquida como siempre (derrota) y se explica qué falta.
      if (params.rejoin) { if (params.rejoin.duo === true) settleDuoRejoin(this, false); else this.settleRejoin(false); }
      this.renderNoConfig();
      return;
    }
    // Un 2 vs 2 a medias vuelve a su sala de CUATRO (rejoinDuo), nunca por el camino de las partidas de dos.
    if (params.rejoin?.duo === true) { memory.mode = 'duo'; renderDuoRejoin(this, params.rejoin); return; }
    if (params.rejoin) { this.renderRejoin(params.rejoin); return; }
    if (params.motivo) { this.renderAccountClass(params.motivo); return; }   // [web] estaba dentro y el servidor le ha sacado
    this.start();
  },

  /** Salir de un reto o partida que no sale: a la sala de la clase (con el aviso) o, si se vino del clan, al clan. */
  exitTo(notice = null) {
    const { ctx } = this;
    if (this.origin === 'events') { this.backToEvent(notice); return; }
    this.challengeModalFor = null;
    if (this.origin === 'clan') {
      ctx.router.go('clan', this.war ? { tab: 'war' } : {}, { replace: true });
      if (notice) setTimeout(() => ctx.ui.toast?.show(notice, { icon: '🛡️', type: 'warn', duration: 4000 }), 300);
      return;
    }
    this.renderLobby(notice);
  },

  unmount() {
    this.alive = false;
    this.offClan?.(); this.offClan = null;
    this.root?.classList.remove('ol-root', 'ol-hub-on');
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    for (const t of this.timers.splice(0)) clearTimeout(t);
    this.searchToken++;
    this.challengeOut?.cancel?.().catch?.(() => {});
    this.challengeOut = null;
    this.closeChallengeModal?.();
    // 2 vs 2: fuera de colas, equipo e invitaciones (si no se va a la batalla), para que nadie se quede esperándome.
    try { stopDuoLobby(this); } catch { /* nada */ }
    // Elección a medias (Volver del navegador, otra pantalla): se sale de la elección para que el rival no espere.
    const dr = this.draftRun; this.draftRun = null;
    try { dr?.abort?.(); } catch { /* nada */ }
    this.root?.classList.remove('ol-draft-on', 'draft-root');
    // Desafío: ya se dijo «listo» en la sala y se sale (Volver del navegador, otra pantalla) antes de empezar = abandono:
    // derrota del desafío para quien se va (su rival, si la partida arranca, gana). Se sale de la sala por si aún no empezó.
    const evw = this.evWaiting;
    this.evWaiting = null;
    if (evw && !this.toBattle) {
      evw.room?.leave?.().catch?.(() => {});
      try { settleOnlinePending(this.ctx); } catch (e) { console.warn('[desafío] abandono', e); }
      try { this.ctx.ui?.toast?.show?.(this.ctx.eventChallenge?.messages?.abandoned || 'Saliste del desafío antes de terminar: cuenta como derrota.', { icon: '🏆', type: 'warn', duration: 4200 }); } catch { /* nada */ }
    }
    const s = currentOnlineSession();
    if (s && !this.toBattle) {
      s.cancelSearch?.().catch?.(() => {});
      s.leaveClass?.().catch?.(() => {});
    }
  },

  later(fn, ms) { const t = setTimeout(() => { if (this.alive) fn(); }, ms); this.timers.push(t); return t; },

  frame(title, sub, ...kids) {
    const { ctx, root } = this;
    clear(root);
    unmountHub(root);   // la barra de secciones solo sale en la sala (hubFrame)
    const back = h('button.btn.btn-small.ol-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); if (this.origin === 'events') { this.backToEvent(); return; } ctx.router.go(this.origin === 'clan' ? 'clan' : 'home', this.war ? { tab: 'war' } : {}, { replace: true }); } }, '◀ Volver');
    const page = h('div.ol-page', {},
      h('div.ol-head', {}, back, h('div.ol-head-text', {}, h('h1.ol-title', {}, h('span.ol-globe', { 'aria-hidden': 'true' }, '🌐'), ` ${title}`), sub ? h('p.ol-sub', {}, sub) : null)),
      ...kids.filter(Boolean));
    root.append(page);
    return page;
  },

  // ---------------------------------------------------------------- sin servidor
  renderNoConfig() {
    const { ctx } = this;
    this.state = 'noconfig';
    this.frame('Online', 'Juega en directo contra un compañero de tu clase', comingSoon(ctx, 'Aquí jugarás en directo contra tus compañeros de clase. Lo estamos preparando.'));
  },

  // ---------------------------------------------------------------- conexión
  async start() {
    const { ctx } = this;
    this.state = 'connecting';
    this.frame('Online', 'Conectando con el servidor de la clase…',
      h('div.ol-card.ol-connecting', {}, h('div.ol-spinner', { 'aria-hidden': 'true' }), h('p', {}, 'Conectando…')));
    try {
      this.session = await connectOnline(ctx);
    } catch (e) {
      if (!this.alive) return;
      if (ctx.account?.motivo) { this.renderAccountClass(ctx.account.motivo); return; }   // [web]
      this.renderError(e?.message || 'No se pudo conectar con el servidor. Prueba de nuevo.');
      return;
    }
    if (!this.alive) return;
    const o = getOnline(ctx);
    if (this.params.direct && o.classCode && o.nick) { this.startDirect(this.params.direct); return; }
    // Con CUENTA (apodo + PIN) no se pide nada: entra directo en la sala de su clase con el apodo de la cuenta.
    if (hasAccount(ctx) && !(this.params.mode || this.params.again)) {
      await this.joinClass(o.classCode, o.nick, { quiet: true });
      if (this.params.notice && this.alive) ctx.ui.toast?.show(this.params.notice, { icon: '🏫', type: 'info', duration: 5000 });
      return;
    }
    // Ya en una clase (vuelta de un combate): directo a la sala.
    if (o.classCode && o.nick && (this.params.mode || this.params.again)) {
      const autoSearch = !!this.params.autoSearch;
      this.params = { ...this.params, autoSearch: false };
      await this.joinClass(o.classCode, o.nick, { quiet: true });
      // «🔎 Jugar otra partida» en los resultados: directamente a buscar rival (si no, se queda en la sala).
      if (autoSearch && this.alive && this.state === 'lobby') this.search();
      // Resultados de un 2 vs 2: «🔎 Buscar otro compañero» o «👫 Otra con Marco» (le invita otra vez).
      const duoAuto = this.params.duoAuto === true; const duoInvite = this.params.duoInvite || null;
      this.params = { ...this.params, duoAuto: false, duoInvite: null };
      if (this.alive && this.state === 'lobby' && memory.mode === 'duo') { if (duoInvite?.uid) inviteDuoMate(this, duoInvite); else if (duoAuto) findDuoMate(this); }
      return;
    }
    await this.joinClass(o.classCode, o.nick, { quiet: true });
  },

  /**
   * Reto amistoso que llega de fuera de la sala (params.direct). Desde la sala de la clase («Otra amistosa» tras una partida
   * de la sala): se vuelve a entrar en la sala y se reta. Desde el clan: sin entrar en la sala (el compañero puede ser de otra
   * clase); se reta en la clase del compañero y se escuchan los retos de la mía (por si los dos pulsan «Otra amistosa»).
   */
  async startDirect(d) {
    const { ctx } = this;
    const o = getOnline(ctx);
    const rival = d.rival || {};
    this.params = { ...this.params, direct: null };
    if (!await this.teacherMayPlay()) { if (this.alive) { if (this.origin === 'lobby') await this.joinClass(o.classCode, o.nick, { quiet: true }); else this.exitTo(); } return; }   // [web]
    if (d.kind === 'war') { this.startWar(d); return; }
    if (d.kind === 'eventChallenge') { this.startEventChallenge(d); return; }
    if (this.origin !== 'clan') {
      await this.joinClass(o.classCode, o.nick, { quiet: true });
      if (!this.alive || this.state !== 'lobby') return;
      // «⚔️ Otra amistosa» de Competitivo (league 2): el mismo reto amistoso de Competitivo.
      if (d.kind === 'challenge' && rival.uid && leagueOf(d) === 2) { this.challenge(rival, { league: 2 }); return; }
      if (d.kind === 'challenge' && rival.uid) this.challenge(rival, { friendly: true, draft: d.draft === true });
      return;
    }
    const me = { nick: o.nick, avatar: myAvatar(ctx).id };
    this.session.setIdentity(me);
    this.me = me;
    this.cls = { code: o.classCode, label: '' };
    this.classmates = rival.uid ? [{ uid: rival.uid, nick: rival.nick, avatar: rival.avatar || null }] : [];
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    this.offs.push(this.session.watchChallenges((list) => this.onChallenges(list), o.classCode));
    if (d.kind === 'match' && d.match) { this.onMatched(d.match, d.mode || d.match.mode || nm()); return; }
    if (!rival.uid) { this.exitTo(); return; }
    let code = rival.code || null;
    if (!code) { try { code = await this.session.playerClassCode(rival.uid); } catch { code = null; } }
    if (!this.alive) return;
    if (!code) { this.exitTo(`No se pudo retar a ${rival.nick || 'tu compañero'}. Prueba otra vez.`); return; }
    this.challenge({ ...rival, code }, { friendly: true });
  },

  /** [web] No se puede entrar: por qué, dicho claro, y qué se puede hacer. `motivo`: CLASS_NOTICES, en accountView.js. */
  renderAccountClass(motivo) {
    const { ctx } = this;
    this.state = motivo;
    const boton = (texto, hace, main = false, cls = '') => h(`button.btn${main ? '.btn-primary' : ''}${cls}`, { onclick: () => { sfx(ctx, 'click'); hace(); } }, texto);
    const casa = () => ctx.router.go('home', {}, { replace: true }), entra = async (id) => { await cambiaDeClase(ctx, id); if (this.alive) this.start(); };
    const profe = puente.profe ? PROFE_NOTICES[motivo] : null;
    const botones = motivo === 'elige' ? [...(ctx.account.clases || []).map(({ id, nombre }) => boton(nombre, () => entra(id), true, '.ol-elige')), boton('Volver', casa)]
      : motivo === 'sin-clase' ? [boton('🗺️ Ir al mapa', () => puente.mapa(), true), boton('Volver', casa)]
        : motivo === 'otro-sitio' ? [boton('Jugar aquí', () => this.playHere(), true), boton('Volver', casa)]
          : motivo === 'closed' && puente.profe ? [boton('👩‍🏫 Zona del profesor', () => ctx.router.go('teacher', { tab: 'online' }), true), boton('Volver', casa)]
            : [boton('Volver', casa, true), boton('🔄 Probar otra vez', () => this.start())];
    if (motivo === 'closed' && conexion.saludo?.varias) botones.push(boton('Ir a otra clase', () => entra(null)));
    this.frame('Online', 'Juega en directo contra un compañero de tu clase',
      h('div.ol-card.ol-error.ol-acct-class', { dataset: { motivo }, style: { gridColumn: '1 / -1', justifySelf: 'center', width: '100%', maxWidth: '640px', boxSizing: 'border-box' } },
        h('div.ol-big-icon', { 'aria-hidden': 'true' }, motivo === 'permiso' || motivo === 'closed' ? '🔒' : '🏫'),
        h('h2', {}, motivo === 'elige' ? '¿En qué clase?' : 'Ahora no se puede jugar en línea'),
        h('p.ol-error-text', {}, profe || classNoticeText(motivo) || 'No se pudo entrar. Prueba de nuevo.'),
        motivo === 'elige' || profe ? null : h('p.ol-dim', {}, 'Mientras tanto puedes jugar contra la máquina: tu partida se guarda como siempre.'),
        h('div.ol-actions', {}, ...botones)));
  },

  /** [web] «Jugar aquí»: si había una batalla en marcha, se sigue; si no, a la sala. */
  playHere() {
    const { ctx } = this, p = freshOnlinePending(ctx.store.get(), ONLINE_REJOIN_MS);
    if (p?.duo === true) { memory.mode = 'duo'; tryDuoRejoin(this, p); return; }
    if (p) { this.war = p.war === true ? {} : null; if (p.ev) { this.origin = 'events'; this.evc = { eventId: p.evId || null }; } this.tryRejoin(p); return; }
    if (getOnline(ctx).pending) { try { settleOnlinePending(ctx); } catch { clearOnlinePending(ctx); } }
    this.start();
  },

  /** [web] La sala de su batalla a medias ya no existe: el servidor se paró de golpe. No cuenta para nadie. */
  renderRoomLost() {
    const { ctx } = this, { pending } = getOnline(ctx);
    this.state = 'rejoinOver'; this.searchToken++;
    clearOnlinePending(ctx);
    if (pending?.ev) { try { ctx.eventChallenge?.battleCancelled?.(pending.evId, { room: pending.room }); } catch { /* nada */ } }
    this.frame('La partida terminó', null,
      h('div.ol-card.ol-rejoin-card.ol-rejoin-over.is-lost', {},
        h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🔧'),
        h('h2', {}, 'La partida se ha perdido'),
        h('p', {}, 'Ha sido un fallo nuestro. No cuenta: ni ganas ni pierdes nada.'),
        h('div.ol-actions', {},
          h('button.btn.btn-primary.btn-big.ol-rejoin-lobby', { onclick: () => { sfx(ctx, 'click');
            if (pending?.war === true) this.backToWar(); else if (pending?.ev) this.backToEvent(); else { this.params = { ...this.params, rejoin: null, again: true }; this.start(); } } }, pending?.war === true ? '⚔️ Volver a la guerra' : pending?.ev ? '🏆 Volver al desafío' : '🌐 Ir a la sala de la clase'),
          h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Inicio'))));
  },

  renderError(text) {
    const { ctx } = this;
    this.state = 'error';
    this.frame('Online', null,
      h('div.ol-card.ol-error', {},
        h('div.ol-big-icon', { 'aria-hidden': 'true' }, '📡'),
        h('h2', {}, 'No se pudo entrar'),
        h('p.ol-error-text', {}, text),
        h('div.ol-actions', {},
          h('button.btn.btn-primary', { onclick: () => { sfx(ctx, 'click'); this.start(); } }, '🔄 Reintentar'),
          h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Volver'))));
  },

  // ---------------------------------------------------------------- unirse a la clase
  // [web] El código y el apodo los pone el servidor: aquí no se teclea nada.
  async joinClass(codeIn, nickIn, { quiet = false } = {}) {
    const { ctx } = this;
    const nick = sanitizeNick(nickIn);
    if (!quiet) this.frame('Online', 'Entrando en la clase…', h('div.ol-card.ol-connecting', {}, h('div.ol-spinner'), h('p', {}, 'Entrando…')));
    let r;
    try { r = await this.session.joinClass(codeIn, { nick, avatar: myAvatar(ctx).id, tr: modeTrophies(ctx, memory.mode), mode: nm(), lg: myLeagueFlag(ctx), td: (() => { try { return ctx.duo?.enabled?.() ? ctx.duo.trophies() : null; } catch { return null; } })(), ti: (() => { try { return ctx.eventChallenge?.presenceTitle?.() || null; } catch { return null; } })() }); }
    catch { if (this.alive) this.renderError('No se pudo entrar en la clase. Prueba de nuevo.'); return; }
    if (!this.alive) return;
    if (!r?.ok) { if (r?.closed) { this.watchClosed(r.code); this.renderAccountClass('closed'); } else this.renderError('No se pudo entrar en la clase. Prueba de nuevo.'); return; }
    setOnlineIdentity(ctx, { nick, classCode: r.code });
    // «Empezar curso nuevo» del profe: si la clase tiene un curso más nuevo, las copas Online vuelven a 0 (los premios ya
    // reclamados se quedan). Se avisa al entrar en la sala.
    try { ctx.onlineRoad?.syncClock?.(this.session.fb?.serverNow?.()); } catch { /* nada */ }
    const seasonReset = this.applySeason(r.season);
    // Y en directo: si el profe lo pulsa con el alumno ya en la sala (o jugando), se aplica en ese momento, antes de que
    // otra partida cambie las copas (si no, al volver a entrar parecería un «dispositivo nuevo» y no se pondrían a 0).
    try { this.session.watchSeason?.(r.code, (season) => this.onLiveSeason(season)); } catch { /* nada */ }
    this.cls = { code: r.code, label: r.label || '' };
    this.me = { nick, avatar: myAvatar(ctx).id };
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    this.offs.push(this.session.watchClassmates((list) => { this.classmates = list; this.paintClassmates?.(); }));
    this.offs.push(this.session.watchChallenges((list) => this.onChallenges(list)));
    // 2 vs 2: invitaciones a un equipo (con reglas antiguas la lista está siempre vacía y nada falla).
    try { if (this.session.duoEnabled) this.offs.push(this.session.watchDuoInvites((list) => onDuoInvites(this, list))); } catch { /* nada */ }
    this.watchClosed(r.code);
    maybeStartClanBackground(ctx, 800, true);   // [web] sus compañeros ya le pueden invitar, y le llega
    this.renderLobby();
    if (seasonReset) {
      ctx.ui.toast?.show('¡Curso nuevo! Tus copas Online empiezan de 0.', { icon: '🎓', type: 'info', duration: 4500 });
      this.publishTrophies({ withMode: false });
    }
    // La modalidad elegida va en la presencia: así la ficha de copas de los compañeros dice de qué modalidad son.
    try { this.session.setStatus?.('lobby', nm())?.catch?.(() => {}); } catch { /* nada */ }
  },

  /** [web] Su profe cierra la sala con gente dentro, o la vuelve a abrir: se nota en el momento, sin tocar nada. */
  watchClosed(code) {
    const { fb } = this.session;
    this.offs.push(fb.sdk.onValue(fb.ref(`classes/${code}/meta/closed`), (s) => {
      if (!this.alive || this.toBattle) return;
      if (s.val() === true && this.state !== 'closed') {
        this.searchToken++;
        this.session.cancelSearch?.().catch?.(() => {});
        this.closeChallengeModal?.();
        this.session.leaveClass().catch(() => {});
        this.renderAccountClass('closed');
      } else if (s.val() === false && this.state === 'closed') this.start();
    }, () => {}));
  },

  /** «Curso nuevo» recibido en directo (escucha de meta.season; sigue viva fuera de esta pantalla, p. ej. jugando). */
  onLiveSeason(season) {
    const { ctx } = this;
    if (!this.applySeason(season)) return;
    try { ctx.ui.toast?.show('¡Curso nuevo! Tus copas Online empiezan de 0.', { icon: '🎓', type: 'info', duration: 4500 }); } catch { /* nada */ }
    if (this.alive && this.state === 'lobby') { this.renderLobby(); this.publishTrophies({ withMode: false }); }
  },

  /** Aplica el curso de la clase (meta.season) a las copas Online. → true si se han puesto a 0. */
  applySeason(season) {
    const { ctx } = this;
    if (season == null || !Number.isFinite(Number(season)) || !ctx.onlineRoad?.applySeason) return false;
    try { const res = ctx.onlineRoad.applySeason(Number(season)); return res === true || res?.reset === true; } catch (e) { console.warn('[online] curso', e); return false; }
  },

  /**
   * Publica en la presencia las copas Online de la modalidad elegida y esa modalidad (los compañeros ven «🏆 N 🏰/🏈»).
   * Sin `withMode` solo las copas (p. ej. tras un curso nuevo).
   */
  async publishTrophies({ withMode = true } = {}) {
    const s = this.session;
    if (!s) return;
    try { await s.setPresenceTrophies?.(modeTrophies(this.ctx, memory.mode)); } catch { /* nada */ }
    if (withMode && this.state === 'lobby') { try { await s.setStatus?.('lobby', nm()); } catch { /* nada */ } }
  },

  // ---------------------------------------------------------------- sala de la clase
  /** Hora del servidor (ms) o null si aún no hay sesión. La temporada de la Liga Online SOLO se mueve con esta hora. */
  serverNow() { try { const n = Number(this.session?.fb?.serverNow?.()); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; } },

  /** Lo que se sabe del Competitivo Online en este servidor: 'ok' | 'rulesOld' | null (aún no se ha preguntado). */
  leagueSupport() { try { return this.session?.leagueSupport?.(this.cls?.code) || null; } catch { return null; } },
  /** Candado del tercer modo: null (se puede jugar) | 'trophies' | 'rulesOld' | 'off' (sin contenido). */
  leagueLock() { return leagueModeInfo(this.ctx, this.leagueSupport()).lock; },
  /** Vuelve a preguntar al servidor (el profe puede haber pegado las reglas con el juego abierto). → true si ya se puede. */
  async recheckLeague() {
    try { await this.session?.probeLeague?.(this.cls?.code, { force: true }); } catch { /* nada */ }
    const ok = this.leagueSupport() !== 'rulesOld';
    // Con las reglas nuevas mi presencia ya puede decir si lo tengo desbloqueado (antes el servidor la rechazaba).
    if (ok) { try { const lg = myLeagueFlag(this.ctx); if (lg !== null) this.session?.setPresenceLeague?.(lg)?.catch?.(() => {}); } catch { /* nada */ } }
    return ok;
  },

  /** Toque en «👫 2 vs 2»: con candado (reglas antiguas) se vuelve a preguntar al servidor y se explica; sin él, se elige el modo. */
  async pickDuo() {
    const { ctx } = this;
    if (memory.mode === 'duo' || this.state !== 'lobby') return;
    if (duoSupport(this) === 'rulesOld') {
      const ok = await recheckDuo(this);
      if (!this.alive || this.state !== 'lobby') return;
      if (!ok) { sfx(ctx, 'error'); openDuoLock(ctx); return; }
    }
    sfx(ctx, 'tap');
    memory.mode = 'duo';
    this.renderLobby();
    publishDuoTrophies(this);
  },

  /** Toque en «🏆 Competitivo»: con candado se explica (y se vuelve a preguntar al servidor); sin él, se elige el modo. */
  async pickLeague() {
    const { ctx } = this;
    if (memory.mode === 'league' || this.state !== 'lobby') return;
    const lock = this.leagueLock();
    if (lock === 'trophies' || lock === 'off') {
      sfx(ctx, 'tap');
      openLeagueLock(ctx, { onRoad: (ctx.router.has?.('onlineRoad') ?? true) ? () => ctx.router.go('onlineRoad', { mode: nm() }) : null });
      return;
    }
    if (lock === 'rulesOld') {
      const ok = await this.recheckLeague();
      if (!this.alive || this.state !== 'lobby') return;
      if (!ok) { sfx(ctx, 'error'); openLeagueLock(ctx, { rulesOld: true }); return; }
    }
    sfx(ctx, 'tap');
    memory.mode = 'league';
    this.renderLobby();
    this.publishTrophies();
  },

  /**
   * Llegada desde el enlace «Competitivo Online» con el modo bloqueado: se abre SOLA (una vez) la ventana del candado, para
   * que el enlace lleve siempre a algo que habla del Competitivo Online y dice cuánto falta.
   */
  maybeExplainLeagueLock() {
    const { ctx } = this;
    if (!this.leagueExplain || !this.alive || this.state !== 'lobby') return;
    const lock = this.leagueLock();
    if (!lock) { this.leagueExplain = false; return; }
    if (lock === 'off' || (ctx.ui.modal.count || 0) > 0 || this.challengeModalFor) return;
    this.leagueExplain = false;
    if (lock === 'rulesOld') openLeagueLock(ctx, { rulesOld: true });
    else openLeagueLock(ctx, { onRoad: (ctx.router.has?.('onlineRoad') ?? true) ? () => ctx.router.go('onlineRoad', { mode: nm() }) : null });
  },

  /** Celebración del desbloqueo: una sola vez, en la sala, con el servidor al día y sin otra ventana abierta. */
  maybeCelebrateLeague() {
    const { ctx } = this;
    const L = ctx.onlineLeague;
    if (!this.alive || this.state !== 'lobby' || !L?.shouldCelebrate?.() || this.leagueSupport() !== 'ok') return;
    if ((ctx.ui.modal.count || 0) > 0 || this.challengeModalFor) return;
    openLeagueCelebration(ctx, { onGo: () => { if (this.alive && this.state === 'lobby' && !this.leagueLock()) { memory.mode = 'league'; this.renderLobby(); this.publishTrophies(); } } });
  },

  /** Reclama los premios de fin de temporada pendientes y los enseña. */
  claimLeagueSeason() {
    const { ctx } = this;
    let sum = null;
    try { sum = ctx.onlineLeague.claimSeason(); } catch (e) { console.warn('[liga] premio de temporada', e); }
    if (!sum) return;
    showRewardModal(ctx, { title: '🏁 Premio de temporada', icon: '🏆', text: 'Premio de fin de temporada de la Liga Online.', summary: sum });
    if (this.alive && this.state === 'lobby') this.renderLobby();
  },

  /**
   * Ranking de la clase: publica mi fila (solo la mía), lee la temporada en curso y la pinta. Se llama al entrar, al volver
   * de una partida y con «🔄 Actualizar» (el botón queda en «Actualizando…» al menos refreshMinSec: nunca un botón muerto).
   */
  async refreshLeague({ manual = false } = {}) {
    const { ctx } = this;
    const api = this.leaguePanelApi;
    const L = ctx.onlineLeague;
    if (!api || api.busy || !L) return;
    const cfg = L.config();
    api.busy = true; api.rank.setBusy(true);
    const t0 = Date.now();
    const season = api.season.index; const code = this.cls.code; const me = this.me; const session = this.session;
    try { await publishLeagueRow(ctx, session, { code, nick: me.nick, avatar: me.avatar }); } catch { /* se reintenta en la siguiente */ }
    let result;
    try {
      const node = await Promise.race([session.league.readRanking(season, code), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))]);
      let mine = null; try { mine = L.row({ nick: me.nick, avatar: me.avatar }); } catch { mine = null; }
      result = leagueRankingRows(cfg, node, { uid: session.uid, mine: mine && mine.s === season ? mine : null, season });
    } catch (e) {
      result = { error: true };
      if (isLeagueDenied(e)) { try { await session.probeLeague?.(code, { force: true }); } catch { /* nada */ } }
    }
    if (typeof window !== 'undefined') window.__MR_LEAGUE = { ranking: result, season: api.season, support: this.leagueSupport() };
    if (!result.error) this.leagueRankCache = { code, season, result };
    const live = () => this.alive && this.leaguePanelApi === api;
    if (live()) api.rank.setRanking(result);
    const rest = manual ? Math.max(0, cfg.ranking.refreshMinMs - (Date.now() - t0)) : 0;
    setTimeout(() => { api.busy = false; if (live()) api.rank.setBusy(false); }, rest);
    // Limpieza de temporadas viejas del ranking: como mucho una vez al día por dispositivo.
    try {
      const day = String(Math.floor(Date.now() / 86400000));
      if (!result.error && localStorage.getItem('mr_league_clean') !== day) { localStorage.setItem('mr_league_clean', day); session.league.clean(season, code).catch(() => {}); }
    } catch { /* sin almacenamiento */ }
  },

  /**
   * Página con la barra de secciones «⚔️ Jugar · 🎁 Premios · 🛡️ Clan» (design/online_menu §2): cabecera con «◀ Volver»,
   * «🌐 Online», «Clase 3.º B · Código U7K58P» y el chip «Mi clase» (avatar + apodo ▾). Solo en la sala (estado lobby).
   */
  hubFrame(tab, ...kids) {
    const { ctx, root } = this;
    clear(root);
    const back = h('button.btn.btn-small.ol-back', { 'aria-label': 'Volver', onclick: () => { sfx(ctx, 'click'); if (this.origin === 'events') { this.backToEvent(); return; } ctx.router.go(this.origin === 'clan' ? 'clan' : 'home', this.war ? { tab: 'war' } : {}, { replace: true }); } }, '◀ Volver');
    const sub = HUB_TEXT.sub(this.cls?.label);
    const chip = h('button.ol-myclass', { type: 'button', 'aria-label': 'Mi clase', onclick: () => { sfx(ctx, 'click'); this.openMyClass(); } },
      avatarEl(avatarOf(ctx.content, this.me?.avatar), 'ol-avatar.ol-myclass-av'), h('span.ol-me', {}, this.me?.nick || '¿?'), h('span.ol-myclass-caret', { 'aria-hidden': 'true' }, '▾'));
    const page = h('div.ol-page', {},
      h('div.ol-head', {}, back, h('div.ol-head-text', {}, h('h1.ol-title', {}, h('span.ol-globe', { 'aria-hidden': 'true' }, '🌐'), ` ${HUB_TEXT.title}`), sub ? h('p.ol-sub', {}, sub) : null), chip),
      ...kids.filter(Boolean));
    // [web] Un profe que mira: cualquier botón de buscar, retar o invitar pregunta antes si quiere jugar con la clase
    if (tab === 'play' && soloMira(this.session?.fb)) page.addEventListener('click', (e) => {
      if (!e.target.closest('.ol-step-who button:not(.ol-help), .ol-online button')) return;
      e.preventDefault(); e.stopPropagation();
      this.teacherMayPlay();
    }, true);
    let clanInfo = null;
    if (ctx.router.has?.('clan') ?? true) { try { clanInfo = clanBadgeInfo(ctx) || { count: 0, dot: false }; } catch { clanInfo = { count: 0, dot: false }; } }
    const toTab = (t) => {
      if (this.state !== 'lobby') return;
      if (memory.tab === t) { try { page.scrollTo({ top: 0, behavior: 'smooth' }); } catch { page.scrollTop = 0; } return; }
      memory.tab = t; this.renderLobby(null, { fromTab: true });
    };
    const bar = hubBar(ctx, { active: tab, prizes: onlinePrizeCount(ctx), clan: clanInfo,
      onPlay: () => toTab('play'), onPrizes: () => toTab('prizes'), onClan: () => ctx.router.go('clan') });
    // [web] una invitación que llega estando aquí se nota en el momento
    this.offClan?.();
    this.offClan = ctx.bus.on('clan:badges', () => {
      if (!bar.isConnected) return;
      let info = null; try { info = clanBadgeInfo(ctx); } catch { /* nada */ }
      if (info) bar.querySelector('[data-hub="clan"]')?.replaceWith(hubBar(ctx, { clan: info, onClan: () => ctx.router.go('clan') }).querySelector('[data-hub="clan"]'));
    });
    return mountHub(root, page, bar);
  },

  /** [web] Ventana «🏫 Mi clase»: la clase y el nombre con el que le ven. Quien está en varias puede ir a otra. */
  openMyClass() {
    const { ctx } = this;
    ctx.ui.modal.open({ title: HUB_TEXT.myClassTitle, className: 'ol-myclass-modal',
      content: h('div.ol-myclass-body', {},
        h('p.ol-myclass-line', {}, 'Clase: ', h('b', {}, this.cls?.label || '—')),
        h('p.ol-myclass-line', {}, 'Te ven como: ', h('b', {}, this.me?.nick || '—')),
        h('p.ol-dim.ol-privacy', {}, '🔒 Solo te ve la gente de tu clase: tu nombre en el juego y tu avatar.')),
      actions: [...(conexion.saludo?.varias ? [{ label: HUB_TEXT.changeClass, className: 'ol-change', value: 'change' }] : []), { label: HUB_TEXT.close, primary: true, value: 'close' }],
      onClose: async (v) => {
        if (v !== 'change' || !this.alive || this.state !== 'lobby') return;
        await cambiaDeClase(ctx, null);
        if (this.alive) this.start();
      } });
  },

  /** [web] Un profe entra mirando: ni sale en la sala ni le toca a nadie. Aquí dice que quiere jugar, o que ya no. */
  async setTeacherPlays(si) {
    try { await ponProfeJuega(this.session, si); } catch { this.ctx.ui.toast?.show('No se ha podido cambiar. Prueba otra vez.', { icon: '📡', type: 'warn' }); return false; }
    this.publishTrophies();
    if (this.alive && this.state === 'lobby') this.renderLobby();
    return true;
  },
  /** → true si puede buscar rival o retar: los alumnos, siempre; un profe, si dice que sí. */
  async teacherMayPlay() {
    if (!soloMira(this.session?.fb)) return true;
    const si = await this.ctx.ui.modal.confirm('¿Jugar con la clase?', 'Ahora solo estás mirando. Si juegas, tus alumnos te verán en la sala y les podrás tocar de rival. No ganas ni gastas nada.', { okLabel: 'Jugar con la clase', cancelLabel: 'Seguir mirando' });
    return si && this.alive ? this.setTeacherPlays(true) : false;
  },
  teacherNotice() {
    if (!conexion.saludo?.profe) return null;
    const mira = soloMira(this.session?.fb);
    return h('div.ol-notice.ol-profe', { dataset: { mira: String(mira) } }, h('span', {}, mira ? '👩‍🏫 Estás mirando: tus alumnos no te ven ni les tocas de rival. ' : '👩‍🏫 Estás jugando con la clase: tus alumnos te ven y les puedes tocar de rival. '),
      h('button.btn.btn-small.ol-profe-cambia', { type: 'button', onclick: () => { sfx(this.ctx, 'click'); this.setTeacherPlays(mira); } }, mira ? 'Jugar con la clase' : 'Solo mirar'));
  },

  /** Ventana «❓ ¿Cómo funciona?» del modo elegido: los textos de siempre, palabra por palabra (antes, encima de los botones). */
  openHelp() {
    const { ctx } = this;
    if (memory.mode === 'league' && ctx.onlineLeague) {
      let m = null;
      const ai = (ctx.router.has?.('competitive') ?? true) ? h('button.btn.btn-small.olg-ai-link', { type: 'button', onclick: () => { sfx(ctx, 'click'); m?.close?.(); ctx.router.go('competitive'); } }, LEAGUE_TEXT.aiLink) : null;
      m = openHowItWorks(ctx, { title: `${HUB_TEXT.help} · ${modeLabel('league')}`, parts: leagueHelpParts(ctx.onlineLeague.config()), extra: ai });
      return m;
    }
    if (memory.mode === 'duo') return openHowItWorks(ctx, { title: `${HUB_TEXT.help} · ${modeLabel('duo')}`, parts: duoHelpParts(ctx) });
    return openHowItWorks(ctx, { title: HUB_TEXT.help, parts: LOBBY_HELP(ctx) });
  },

  renderLobby(notice = null, { fromTab = false } = {}) {
    const { ctx } = this;
    this.state = 'lobby';
    this.leaguePanelApi = null;
    const o = getOnline(ctx);
    const L = ctx.onlineLeague;
    // Liga Online al día: desbloqueo (pegajoso) y temporada, SIEMPRE con la hora del servidor.
    const now = this.serverNow();
    let closedSeason = null;
    try {
      const r = L?.ensure?.({ now });
      closedSeason = r?.closedSeason || null;
      if (r?.unlockedNow) this.session.setPresenceLeague?.(1)?.catch?.(() => {});
    } catch (e) { console.warn('[liga] ensure', e); }
    // El modo Competitivo solo se puede tener elegido desbloqueado y con reglas nuevas (si no, vuelve a Clásico).
    if (memory.mode === 'league' && this.leagueLock()) memory.mode = 'classic';
    // 2 vs 2: solo se puede tener elegido con contenido y sin candado de reglas antiguas (si no, vuelve a Clásico).
    const duoInfo = duoModeButtonInfo(this);
    if (memory.mode === 'duo' && (!duoInfo.show || duoInfo.lock)) memory.mode = 'classic';
    const duo = memory.mode === 'duo';
    this.duoSupportShown = duoSupport(this);
    const league = memory.mode === 'league';
    const lgInfo = leagueModeInfo(ctx, this.leagueSupport());
    this.leagueSupportShown = this.leagueSupport();
    const lgTexts = L ? leagueTexts(L.config()) : null;
    const tab = memory.tab === 'prizes' ? 'prizes' : 'play';
    memory.tab = tab;
    const listEl = h('div.ol-list');
    const countEl = h('span.ol-count', {}, '0');
    this.paintClassmates = () => {
      const list = this.classmates || [];
      countEl.textContent = String(list.length);
      if (duo) {   // 2 vs 2: «👫 Invitar» en vez de «⚔️ Retar» (SPEC §2.2)
        if (!list.length) { listEl.replaceChildren(h('p.ol-empty', {}, 'Ahora mismo no hay nadie más en la sala (quien está en «Clan» no sale aquí). Para 2 vs 2 hacen falta cuatro. Pulsa «🔎 Buscar compañero» y espera a que entren.')); return; }
        listEl.replaceChildren(...list.map((p) => duoMateRowEl(this, p)));
        return;
      }
      if (!list.length) { listEl.replaceChildren(h('p.ol-empty', {}, league ? `Ahora mismo no hay nadie más en la sala (quien está en «Clan» no sale aquí). Pulsa «${LEAGUE_TEXT.search}» y espera a que entre alguien.` : 'Ahora mismo no hay nadie más en la sala (quien está en «Clan» no sale aquí). Pulsa «Buscar rival» y espera a que entre alguien.')); return; }
      listEl.replaceChildren(...list.map((p) => {
        // Competitivo: un compañero con una versión antigua (su presencia no dice nada del Competitivo Online) no puede
        // jugarlo: sin botón Retar; al tocarle se explica.
        const oldForLeague = league && p.sameVersion && !(p.lg === 0 || p.lg === 1 || p.lg === 2);
        const canChallenge = p.sameVersion && !oldForLeague && p.status === 'lobby' && this.state === 'lobby';
        // Otra versión del juego: no se le puede retar (ningún tipo de partida); al tocarle se explica por qué.
        const why = !p.sameVersion ? DRAFT_TEXT.otherVersion(p.nick) : oldForLeague ? `${p.nick || 'Tu compañero'} ${lgTexts.oldVersion}` : null;
        const other = !why ? {} : { role: 'button', tabindex: '0', 'aria-label': `${p.nick || 'Compañero'}: ${p.sameVersion ? 'versión antigua del juego' : 'otra versión del juego'}`,
          onclick: () => { sfx(ctx, 'click'); ctx.ui.toast?.show(why, { icon: '🔄', type: 'info', duration: 5000 }); },
          onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } } };
        // En Competitivo no se enseñan las copas Online (son de Clásico y Touchdown).
        const chip = league ? null : mateTrophyChip(p);
        return h(`div.ol-mate${why ? '.is-other' : ''}`, { dataset: { uid: p.uid, ...(league ? { lg: p.lg == null ? 'old' : String(p.lg) } : {}) }, ...other },
          avatarEl(avatarOf(ctx.content, p.avatar)),
          h('div.ol-mate-info', {}, h('div.ol-mate-top', {}, h('b.ol-mate-nick', {}, p.nick || '¿?'), chip ? h('span.ol-mate-tr', { title: 'Copas Online' }, chip) : null,
            // Título de campeón de un Desafío online (solo títulos que existen en el contenido: nunca texto libre).
            mateTitle(ctx, p) ? h('span.ol-mate-title', { title: 'Campeón de un Desafío online', dataset: { title: p.ti } }, `🏆 ${mateTitle(ctx, p)}`) : null),
            h('small', {}, !p.sameVersion ? 'otra versión del juego' : oldForLeague ? 'versión antigua del juego' : mateStatusText(p))),
          canChallenge ? h('button.btn.btn-small.btn-blue.ol-challenge', { onclick: () => { sfx(ctx, 'click'); this.askKind(p); } }, '⚔️ Retar') : null);
      }));
    };
    // Estadísticas de la modalidad elegida (Clásico / Touchdown): se repintan al cambiar de una a otra sin repintar la sala.
    const stats = h('p.ol-stats', {}, onlineStatsLine(o, memory.mode));
    const paintStats = () => { stats.textContent = onlineStatsLine(getOnline(ctx), memory.mode); };
    const modeBtns = MODES.filter((m) => (m.id !== 'league' || lgInfo.show) && (m.id !== 'duo' || duoInfo.show)).map((m) => {
      const desc = h('small.ol-mode-desc', {}, HUB_TEXT.mode[m.id] || m.desc);
      if (m.id === 'duo') {
        // Cuarto modo: 👫 2 vs 2. Con reglas antiguas en el servidor lleva candado y, al tocarlo, se pregunta otra vez y se explica.
        const locked = !!duoInfo.lock;
        return h(`button.ol-mode.ol-mode-duo${duo ? '.on' : ''}${locked ? '.is-locked' : ''}`, { dataset: { mode: 'duo', lock: duoInfo.lock || '' }, 'aria-pressed': String(duo), 'aria-label': duoInfo.aria,
          onclick: () => { this.pickDuo(); } },
        h('span.ol-mode-icon', {}, duoInfo.icon), h('span.ol-mode-name', {}, duoInfo.name), desc, h('small.ol-mode-tr.ol-mode-duo-sub', { title: locked ? 'Reglas antiguas en el servidor' : 'Copas 2 vs 2' }, duoInfo.sub));
      }
      if (m.id === 'league') {
        // Tercer modo: 🏆 Competitivo. Con candado (copas o reglas antiguas) sigue siendo un botón que explica qué falta.
        const locked = !!lgInfo.lock;
        return h(`button.ol-mode.ol-mode-league${league ? '.on' : ''}${locked ? '.is-locked' : ''}`, { dataset: { mode: 'league', lock: lgInfo.lock || '' }, 'aria-pressed': String(league), 'aria-label': lgInfo.aria,
          onclick: () => { this.pickLeague(); } },
        h('span.ol-mode-icon', {}, locked ? '🔒' : m.icon), h('span.ol-mode-name', {}, m.name), desc,
        lgInfo.lock === 'trophies' ? h('span.ol-mode-lockbar', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round(lgInfo.pct * 100)}%` } })) : null,
        h('small.ol-mode-tr.ol-mode-lg', {}, lgInfo.sub));
      }
      return h(`button.ol-mode${memory.mode === m.id ? '.on' : ''}`, { dataset: { mode: m.id }, 'aria-pressed': String(memory.mode === m.id),
        onclick: () => {
          sfx(ctx, 'tap');
          const changed = memory.mode !== m.id; const wasLeague = memory.mode === 'league' || memory.mode === 'duo';
          memory.mode = m.id;
          if (wasLeague) { this.renderLobby(); this.publishTrophies(); return; }   // el paso 2 cambia entero
          modeBtns.forEach((b) => { const on = b.dataset.mode === m.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); paintStats(); if (changed) this.publishTrophies();
        } },
      h('span.ol-mode-icon', {}, m.icon), h('span.ol-mode-name', {}, m.name), desc, h('small.ol-mode-tr', { title: 'Copas Online' }, `🏆 ${fmt(modeTrophies(ctx, m.id))}`));
    });
    const modesEl = h(`div.ol-modes${modeBtns.length > 3 ? '.has-4' : modeBtns.length > 2 ? '.has-3' : ''}`, { role: 'group', 'aria-label': 'Modo de juego' }, modeBtns);
    // Sonda de reglas del Competitivo (una vez por clase): si cambia lo que se sabe, la sala se vuelve a pintar; con el
    // servidor al día, la celebración del desbloqueo (una sola vez).
    if (lgInfo.show) {
      try {
        this.session.probeLeague?.(this.cls.code)?.then?.(() => {
          if (!this.alive || this.state !== 'lobby') return;
          if (this.leagueSupport() !== this.leagueSupportShown) { this.renderLobby(notice); return; }
          this.maybeExplainLeagueLock();
          this.maybeCelebrateLeague();
        })?.catch?.(() => {});
      } catch { /* nada */ }
      if (lgInfo.lock === 'trophies') this.later(() => this.maybeExplainLeagueLock(), 350);
    }
    // Sonda de reglas del 2 vs 2 (una vez por clase): si cambia lo que se sabe, la sala se vuelve a pintar (candado ↔ botón).
    if (duoInfo.show) {
      try {
        this.session.probeDuo?.(this.cls.code)?.then?.(() => {
          if (!this.alive || this.state !== 'lobby') return;
          if (duoSupport(this) !== this.duoSupportShown) this.renderLobby(notice);
        })?.catch?.(() => {});
      } catch { /* nada */ }
    }
    if (closedSeason && !this.leagueSeasonShown) {
      this.leagueSeasonShown = true;
      this.later(() => { if (this.state === 'lobby') openLeagueSeasonEnd(ctx, closedSeason, { onClaim: () => this.claimLeagueSeason() }); }, 500);
    }
    const noticeEl = [notice ? h('div.ol-notice', {}, notice) : null, this.teacherNotice()].filter(Boolean);   // [web]

    // ---- 🎁 Premios: Caminos, Premios de la Liga y «📊 Mis partidas» (design/online_menu §2.5).
    if (tab === 'prizes') {
      this.hubFrame('prizes', noticeEl, this.prizesSection({ o, lgInfo, duoInfo, now }));
      this.paintClassmates();
      return;
    }

    // ---- ⚔️ Jugar: «1 · ¿A qué jugamos?» (los modos de siempre) y «2 · ¿Con quién?» (acción principal + compañeros).
    const step1 = h('section.ol-card.ol-step.ol-step-mode', { 'aria-label': HUB_TEXT.step1 }, h('h2.ol-step-title', {}, HUB_TEXT.step1), modesEl);
    const step2Head = h('div.ol-step-head', {}, h('h2.ol-step-title', {}, HUB_TEXT.step2),
      h('button.btn.btn-small.ol-help', { type: 'button', 'aria-label': '¿Cómo funciona?', onclick: () => { sfx(ctx, 'click'); this.openHelp(); } }, HUB_TEXT.help));
    const onlineCard = h('div.ol-card.ol-online', {}, h('h2.ol-mates-title', {}, `${duo ? HUB_TEXT.matesDuoLead : HUB_TEXT.matesLead} (`, countEl, ')'), listEl);

    // ---- 🏆 Competitivo Online: Liga Online compacta (mi liga, temporada, premios de hoy, buscar rival de liga) y ranking.
    if (league) {
      const season = L.season(now);
      const panel = leaguePanel(ctx, { season, now: now || 0, compact: true });
      const lgSearch = leagueSearchButton(ctx, () => this.search({ league: true }));
      const rank = leagueRankingCard(ctx, { season, onRefresh: () => this.refreshLeague({ manual: true }) });
      this.leaguePanelApi = { rank, season, busy: false };
      this.hubFrame('play', noticeEl,
        h('div.ol-lobby.olg-lobby.ol-play', {}, step1,
          h('section.ol-card.ol-step.ol-step-who', { 'aria-label': HUB_TEXT.step2 }, step2Head, lgSearch, panel, h('p.ol-stats.olg-stats', {}, `👥 ${L.statsLine()}`)),
          h('div.ol-side.olg-side', {}, onlineCard, rank.el)));
      this.root.querySelector('.ol-page')?.classList.add('is-league');
      this.paintClassmates();
      // Al cambiar de sección no se vuelve a preguntar a la red: se pinta el último ranking leído (si es de esta temporada).
      const cache = this.leagueRankCache;
      if (fromTab && cache && cache.code === this.cls.code && cache.season === season.index) rank.setRanking(cache.result);
      else this.refreshLeague();
      return;
    }

    // ---- 👫 2 vs 2: buscar compañero, copas y estadísticas (../duoLobby.js); lista con «👫 Invitar».
    if (duo) {
      this.hubFrame('play', noticeEl,
        h('div.ol-lobby.duo-lobby.ol-play', {}, step1,
          h('section.ol-card.ol-step.ol-step-who', { 'aria-label': HUB_TEXT.step2 }, step2Head, ...duoPlayParts(this)),
          h('div.ol-side', {}, onlineCard)));
      this.root.querySelector('.ol-page')?.classList.add('is-duo');
      this.paintClassmates();
      return;
    }

    // ---- 🏰 Clásico / 🏈 Touchdown: «🔎 Buscar rival» (principal) y «🃏 Buscar Elección» (secundaria, siempre amistosa).
    const search = h('button.btn.btn-primary.btn-big.ol-search', { onclick: () => { sfx(ctx, 'deploy'); this.search(); } },
      h('span.ol-search-label', {}, '🔎 Buscar rival'), h('small.ol-search-sub', {}, HUB_TEXT.rankedSub));
    // «🃏 Buscar Elección»: cola propia del modo elegido, siempre amistosa. Con reglas antiguas en el servidor lleva un
    // candado y, al pulsar, se explica (nunca un botón muerto). La sonda se pregunta una vez por clase.
    const draftLabel = h('span.ol-draft-label', {}, KIND_TEXT.draft.search);
    const draftBtn = h('button.btn.btn-blue.ol-search-draft', { onclick: () => {
      // Con candado se vuelve a preguntar al servidor: el profe puede haber publicado las reglas nuevas con el juego abierto.
      if (this.draftSupport() === 'rulesOld') {
        this.recheckDraft().then((ok) => {
          if (!this.alive || this.state !== 'lobby') return;
          paintDraft();
          if (!ok) { sfx(ctx, 'error'); ctx.ui.toast?.show(DRAFT_TEXT.rulesOld, { icon: '🔒', type: 'warn', duration: 6000 }); return; }
          sfx(ctx, 'deploy'); this.search({ draft: true });
        });
        return;
      }
      sfx(ctx, 'deploy'); this.search({ draft: true });
    } }, draftLabel, h('small.ol-draft-sub', {}, KIND_TEXT.draft.searchLine));
    const paintDraft = () => {
      const locked = this.draftSupport() === 'rulesOld';
      draftBtn.classList.toggle('is-locked', locked);
      draftBtn.setAttribute('aria-label', locked ? `${KIND_TEXT.draft.search}: necesita las reglas nuevas del servidor` : `${KIND_TEXT.draft.search}. ${KIND_TEXT.draft.searchLine}`);
      draftLabel.textContent = `${locked ? KIND_TEXT.draft.locked : ''}${KIND_TEXT.draft.search}`;
    };
    paintDraft();
    try { this.session.probeDraft?.(this.cls.code)?.then?.(() => { if (this.alive && this.state === 'lobby') paintDraft(); })?.catch?.(() => {}); } catch { /* nada */ }
    this.hubFrame('play', noticeEl,
      h('div.ol-lobby.ol-play', {}, step1,
        h('section.ol-card.ol-step.ol-step-who', { 'aria-label': HUB_TEXT.step2 }, step2Head, h('div.ol-search-row', {}, search, draftBtn), stats),
        h('div.ol-side', {}, onlineCard)));
    this.paintClassmates();
  },

  /**
   * Sección «🎁 Premios»: tarjetas grandes de los Caminos y de los Premios de la Liga (con su insignia) y «📊 Mis partidas»
   * (estadísticas de cada modo, amistosas e historial). Cada tarjeta abre la pantalla de siempre; la Liga con candado abre
   * la ventana del candado (nunca un botón muerto). → elemento
   */
  prizesSection({ o, lgInfo, duoInfo }) {
    const { ctx } = this;
    const has = (id) => ctx.router.has?.(id) ?? true;
    const count = (fn) => { try { const n = Number(fn()); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; } catch { return 0; } };
    const card = (cls, title, sub, n, aria, onTap, data = {}) => h(`button.ol-prize${cls}`, { type: 'button', dataset: data, 'aria-label': `${aria}${n ? `: ${n} ${n === 1 ? 'premio' : 'premios'} por reclamar` : ''}`,
      onclick: () => { sfx(ctx, 'click'); onTap(); } },
    h('b.ol-prize-title', {}, title), h('small.ol-prize-sub', {}, sub), n ? h('span.badge.badge-red.ol-prize-badge.ol-road-badge', {}, String(n)) : null);
    const cards = [];
    if (has('onlineRoad')) {
      for (const m of ['classic', 'touchdown']) {
        cards.push(card('.ol-prize-road.ol-road-btn', m === 'touchdown' ? HUB_TEXT.roadTouchdown : HUB_TEXT.roadClassic, HUB_TEXT.onlineTrophies(fmt(modeTrophies(ctx, m))),
          count(() => ctx.onlineRoad?.claimableCount?.(m)), m === 'touchdown' ? 'Camino Online Touchdown' : 'Camino Online Clásico',
          () => ctx.router.go('onlineRoad', { mode: m }), { mode: m }));
      }
    }
    if (duoInfo.show && has('duoRoad')) {
      cards.push(card('.ol-prize-duo.ol-road-btn.duo-road-btn', HUB_TEXT.roadDuo, HUB_TEXT.duoTrophies(fmt(duoTrophyCount(ctx))),
        count(() => ctx.duo.claimableCount()), 'Camino 2 vs 2', () => ctx.router.go('duoRoad', {})));
    }
    if (lgInfo.show && has('onlineLeague')) {
      const L = ctx.onlineLeague;
      let unlocked = false; try { unlocked = !!L.isUnlocked(); } catch { unlocked = false; }
      let sub = `🔒 ${lgInfo.sub}`;
      if (unlocked) { try { const pr = L.progress(); sub = `${pr.league.name} · ${fmt(pr.points)} pts`; } catch { sub = LEAGUE_TEXT.progressName; } }
      const now = this.serverNow();
      cards.push(card(`.ol-prize-league.olg-rewards-btn${unlocked ? '' : '.is-locked'}`, HUB_TEXT.league, sub, unlocked ? count(() => L.claimableCount()) : 0, 'Premios de la Liga',
        () => {
          if (unlocked) { ctx.router.go('onlineLeague', { now: now || undefined }); return; }
          openLeagueLock(ctx, { onRoad: has('onlineRoad') ? () => ctx.router.go('onlineRoad', { mode: nm() }) : null });
        }));
    }
    // «📊 Mis partidas»: lo que antes salía debajo de los botones de la sala (por modo), las amistosas y el historial.
    const lines = [];
    for (const m of ['classic', 'touchdown']) {
      lines.push(h('p.ol-stats.ol-mygames-line', { dataset: { mode: m } }, h('b', {}, `${modeLabel(m)}: `), onlineStatsLine(o, m)));
      if (hasFriendlyGames(o, m)) lines.push(h('p.ol-stats.ol-friendly-stats', { dataset: { mode: m } }, `🤝 ${friendlyStatsLine(o, m)}`));
    }
    if (lgInfo.show) { let t = ''; try { t = ctx.onlineLeague.statsLine(); } catch { t = ''; } if (t) lines.push(h('p.ol-stats.olg-stats', {}, h('b', {}, `${modeLabel('league')}: `), t)); }
    if (duoInfo.show) { let t = ''; try { t = ctx.duo.statsLine(); } catch { t = ''; } if (t) lines.push(h('p.ol-stats.duo-stats', {}, t)); }   // ya empieza por «👫 2 vs 2:»
    const hist = o.history.slice(0, 5);
    const histEl = hist.length ? h('div.ol-history', {}, h('small.ol-dim', {}, 'Últimas partidas:'), h('div.ol-history-row', {}, hist.map((x) => {
      const tag = historyTag(x);
      return h(`span.ol-hist.is-${x.result}${tag.cls}`, { title: tag.full || `${tag.title}${x.rivalNick || ''}` }, `${x.result === 'win' ? '✓' : x.result === 'lose' ? '✕' : '='} ${x.league || x.duo ? '' : (x.mode === 'touchdown' ? '🏈' : '🏰')}${tag.icon} ${x.rivalNick || ''}`);
    }))) : null;
    return h('div.ol-prizes', {},
      h('section.ol-card.ol-prize-box', {}, h('h2', {}, HUB_TEXT.prizesTitle),
        cards.length ? h(`div.ol-prize-grid${cards.length === 1 ? '.is-one' : ''}`, {}, cards) : h('p.ol-empty', {}, 'Juega partidas Online para conseguir premios.')),
      h('section.ol-card.ol-mygames', {}, h('h2', {}, HUB_TEXT.myGames), ...lines, histEl));
  },

  deckOrProblem() {
    const { ctx } = this;
    let deck = [];
    try { deck = ctx.decks?.getActive?.() || []; } catch { deck = []; }
    const p = onlineDeckProblem(ctx.content, deck);
    return { deck: [...deck], problem: p };
  },

  /** Vuelve a preguntar al servidor si ya admite la Elección (al pulsar un botón con candado). → true si ya se puede. */
  async recheckDraft() {
    try { await this.session?.probeDraft?.(this.cls?.code, { force: true }); } catch { /* nada */ }
    return this.draftSupport() !== 'rulesOld';
  },

  /** Lo que se sabe de la Elección en este servidor: 'ok' | 'rulesOld' | null (aún no se ha preguntado). */
  draftSupport() { try { return this.session?.draftSupport?.(this.cls?.code) || null; } catch { return null; } },

  // ---------------------------------------------------------------- buscar rival
  /** «🔎 Buscar rival» (por trofeos) o, con draft, «🃏 Buscar Elección» (cola propia del modo; no hace falta mazo). */
  async search({ draft = false, league = false } = {}) {
    const { ctx } = this;
    if (league) draft = false;   // en Competitivo no hay Elección
    const { problem } = this.deckOrProblem();
    if (problem && !draft) { ctx.ui.toast?.show(`${problem} Prepáralo en Mazos.`, { icon: '🃏', type: 'warn', duration: 3500 }); return; }
    const mode = league ? 'classic' : nm();
    const token = ++this.searchToken;
    this.state = 'searching';
    const t0 = Date.now();
    const secs = h('b.ol-secs', {}, '0');
    const lonely = h('div.ol-lonely');
    const cancel = h('button.btn.btn-red.ol-cancel', { onclick: async () => {
      sfx(ctx, 'click');
      cancel.disabled = true;
      const r = await this.session.cancelSearch().catch(() => ({ matched: null }));
      if (!this.alive || token !== this.searchToken) return;
      if (r?.matched) return;   // ya había rival: la partida sigue («¡Rival encontrado!» llega por onMatched)
      this.searchToken++;
      this.renderLobby();
    } }, 'Cancelar');
    this.frame(league ? LEAGUE_TEXT.searching : draft ? 'Buscando rival para Elección…' : 'Buscando rival…', `${draft ? `${DRAFT_TEXT.chip} · ` : ''}${league ? modeLabel('league') : modeLabel(mode)} · ${conexion.saludo?.clase.nombre ?? 'tu clase'}`,
      h(`div.ol-card.ol-searching${draft ? '.ol-draft-search' : ''}${league ? '.ol-league-search' : ''}`, {},
        league ? h('span.ol-kind-chip.is-league', {}, LEAGUE_TEXT.chipRanked) : null,
        draft ? h('span.ol-kind-chip.is-friendly.is-draft', {}, DRAFT_TEXT.chipNoTrophies) : null,
        h('div.ol-radar', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('span.ol-radar-me', {}, avatarEl(avatarOf(ctx.content, this.me.avatar)))),
        h('p.ol-wait-text', {}, league ? LEAGUE_TEXT.searchWait : draft ? 'Buscando a un compañero que también quiera Elección…' : 'Buscando a un compañero de tu clase…'),
        h('p.ol-dim', {}, 'Llevas ', secs, ' s esperando'),
        league ? h('p.ol-dim.olg-search-note', {}, 'Solo compañeros de tu clase que también busquen Competitivo. Aquí nunca juega la IA.') : null,
        lonely, cancel));
    const tick = () => { if (this.state !== 'searching' || token !== this.searchToken) return; secs.textContent = String(Math.floor((Date.now() - t0) / 1000)); this.later(tick, 500); };
    tick();
    // Online nunca empareja con la IA: si nadie más busca, solo se avisa y se sigue esperando (hasta que llegue alguien o se cancele).
    const onLonely = () => {
      if (!this.alive || token !== this.searchToken) return;
      lonely.replaceChildren(
        h('p.ol-lonely-text', {}, league ? LEAGUE_TEXT.lonely : draft ? 'Nadie más está buscando Elección ahora mismo. Seguimos esperando…' : 'Nadie más está buscando ahora mismo. Seguimos esperando…'),
        h('p.ol-dim', {}, league ? LEAGUE_TEXT.lonelyHint : draft ? 'Dile a un compañero que pulse «🃏 Buscar Elección», o rétale desde la sala.' : 'Dile a un compañero que pulse «🔎 Buscar rival», o rétale desde la sala.'));
      // [web] Con 19 en clase sobra uno: se sigue buscando, y quien quiera lo deja y juega solo, dicho claramente. Nunca se hace pasar a la máquina por un compañero.
      lonely.append(h('button.btn.btn-blue.ol-maquina', { onclick: async (ev) => {
        sfx(ctx, 'click');
        ev.currentTarget.disabled = true;
        const r = await this.session.cancelSearch().catch(() => ({ matched: null }));
        if (!this.alive || token !== this.searchToken || r?.matched) return;
        this.searchToken++;
        if (mode === 'touchdown') ctx.router.go('touchdown', { modeId: 'touchdown' }); else startLadder(ctx);
      } }, '🤖 Jugar contra la máquina'), h('p.ol-dim', {}, 'Si juegas contra la máquina, dejas de buscar.'));
      try { this.session.keepWaiting?.(); } catch { /* nada */ }
    };
    let match;
    try { match = await (league ? this.session.findLeagueMatch({ onLonely }) : draft ? this.session.findDraftMatch(mode, { onLonely }) : this.session.findMatch(mode, { onLonely })); }
    catch (e) {
      // Competitivo con reglas antiguas en el servidor: la cola de liga no existe. Candado y mensaje honesto; lo demás sigue.
      if (league && isLeagueDenied(e)) {
        try { await this.session.probeLeague?.(this.cls.code, { force: true }); } catch { /* nada */ }
        try { await this.session.cancelSearch?.(); } catch { /* nada */ }
        if (this.alive && token === this.searchToken) this.renderLobby(leagueTexts(ctx.onlineLeague.config()).rulesOld);
        return;
      }
      // Elección con reglas antiguas en el servidor: la cola nueva no existe. Mensaje honesto; lo demás sigue funcionando.
      const old = draft && isDraftDenied(e);
      if (old) { try { await this.session.probeDraft?.(this.cls.code, { force: true }); } catch { /* nada */ } }
      try { await this.session.cancelSearch?.(); } catch { /* nada */ }
      if (this.alive && token === this.searchToken) this.renderLobby(old ? DRAFT_TEXT.rulesOld : `No se pudo buscar rival: ${e?.message || 'error de conexión'}. Prueba otra vez.`);
      return;
    }
    if (!this.alive || token !== this.searchToken) return;
    this.onMatched(match, mode);
  },

  // ---------------------------------------------------------------- reto directo
  /**
   * ⚔️ Retar: primero se elige el tipo de partida (por defecto, Amistosa). Tres opciones: 🏆 Con trofeos, 🤝 Amistosa y
   * 🃏 Elección (siempre amistosa; no necesita mazo: las cartas se eligen antes de la partida).
   */
  askKind(p) {
    const { ctx } = this;
    if (memory.mode === 'league') { this.askLeagueKind(p); return; }
    const locked = this.draftSupport() === 'rulesOld';
    const body = h('div.ol-kind', {},
      avatarEl(avatarOf(ctx.content, p.avatar), 'ol-avatar.ol-avatar-big'),
      h('p', {}, `${modeLabel(memory.mode)} contra `, h('b', {}, p.nick || 'tu compañero'), '. ¿Qué partida queréis jugar?'));
    ctx.ui.modal.open({ title: p.nick ? `⚔️ Retar a ${p.nick}` : '⚔️ Retar', content: body, className: 'ol-kind-modal',
      onClose: (v) => {
        if (!this.alive || this.state !== 'lobby') return;
        if (v === 'draft' && this.draftSupport() === 'rulesOld') {
          this.recheckDraft().then((ok) => {
            if (!this.alive || this.state !== 'lobby') return;
            if (!ok) { sfx(ctx, 'error'); ctx.ui.toast?.show(DRAFT_TEXT.rulesOld, { icon: '🔒', type: 'warn', duration: 6000 }); return; }
            this.renderLobby();   // sin candado
            this.challenge(p, { friendly: true, draft: true });
          });
          return;
        }
        if (v === 'friendly' || v === 'ranked' || v === 'draft') this.challenge(p, { friendly: v !== 'ranked', draft: v === 'draft' });
      },
      // Tres botones grandes apilados, cada uno con su explicación dentro (design/online_menu §2.8). Mismos valores y clases.
      actions: [{ label: kindOpt(KIND_TEXT.ranked.chip, HUB_TEXT.kind.ranked), value: 'ranked', className: 'ol-kind-ranked' },
        { label: kindOpt(KIND_TEXT.friendly.chip, HUB_TEXT.kind.friendly), primary: true, value: 'friendly', className: 'ol-kind-friendly' },
        { label: kindOpt(`${locked ? KIND_TEXT.draft.locked : ''}${KIND_TEXT.draft.chip}`, KIND_TEXT.draft.pick), value: 'draft', className: `ol-kind-draft${locked ? '.is-locked' : ''}` }] });
  },

  /**
   * ⚔️ Retar en 🏆 Competitivo: dos opciones (aquí no hay Elección). «🏆 Por liga» cuenta para la Liga Online; «🤝 Amistosa»
   * tiene las mismas reglas y no cuenta. A quien aún no lo tiene desbloqueado (presencia lg 0) solo se le puede retar en
   * amistosa: «Por liga» sale con candado y, al tocarlo, se explica (la ventana sigue abierta).
   */
  askLeagueKind(p) {
    const { ctx } = this;
    const mateLocked = p.lg === 0;
    const need = ctx.onlineLeague?.config?.().unlock?.onlineTrophies || 5000;
    const body = h('div.ol-kind.olg-kind', {},
      avatarEl(avatarOf(ctx.content, p.avatar), 'ol-avatar.ol-avatar-big'),
      h('p', {}, '🏆 Competitivo contra ', h('b', {}, p.nick || 'tu compañero'), '. ¿Qué partida queréis jugar?'),
      mateLocked ? h('p.ol-dim.olg-kind-locked', {}, LEAGUE_TEXT.mateLocked(p.nick, need)) : null);
    ctx.ui.modal.open({ title: p.nick ? `⚔️ Retar a ${p.nick}` : '⚔️ Retar', content: body, className: 'ol-kind-modal.olg-kind-modal',
      onClose: (v) => {
        if (!this.alive || this.state !== 'lobby') return;
        if (v === 'lg-ranked') this.challenge(p, { league: 1 });
        else if (v === 'lg-friendly') this.challenge(p, { league: 2 });
      },
      actions: [
        { label: kindOpt(`${mateLocked ? '🔒 ' : ''}${LEAGUE_TEXT.chipRanked}`, HUB_TEXT.kind.lgRanked), value: 'lg-ranked', primary: !mateLocked, className: `olg-kind-ranked${mateLocked ? '.is-locked' : ''}`,
          onClick: () => { if (!mateLocked) return true; sfx(ctx, 'error'); ctx.ui.toast?.show(LEAGUE_TEXT.mateLocked(p.nick, need), { icon: '🔒', type: 'info', duration: 5500 }); return false; } },
        { label: kindOpt('🤝 Amistosa', HUB_TEXT.kind.lgFriendly), value: 'lg-friendly', primary: mateLocked, className: 'olg-kind-friendly' }] });
  },

  /**
   * Envía el reto (p = { uid, nick, avatar, code? }; code = clase del compañero si no es la mía). draft = Elección.
   * league = 1 (por liga) | 2 (amistosa de Competitivo): reto de Competitivo Online (siempre clásico, sin Elección).
   */
  challenge(p, { friendly = false, draft = false, league = 0 } = {}) {
    const { ctx } = this;
    league = league === 1 || league === 2 ? league : 0;
    if (league) { draft = false; friendly = league === 2; }
    const mode = league ? 'classic' : nm();
    if (draft) friendly = true;
    const { problem } = draft ? { problem: null } : this.deckOrProblem();
    if (problem) { ctx.ui.toast?.show(`${problem} Prepáralo en Mazos.`, { icon: '🃏', type: 'warn', duration: 3500 }); if (this.origin === 'clan') this.exitTo(); return; }
    const token = ++this.searchToken;
    this.state = 'challenging';
    this.challengeTo = { uid: p.uid, mode, friendly: !!friendly, draft: !!draft, league, nick: p.nick };
    this.rivalHint = { uid: p.uid, nick: p.nick, avatar: p.avatar || null, code: p.code || null };
    const secs = Math.max(10, ctx.content.online?.matchmaking?.challengeSec || 30);
    const cancel = async () => { this.searchToken++; this.challengeTo = null; await this.challengeOut?.cancel?.().catch(() => {}); this.challengeOut = null; if (this.alive) this.exitTo(); };
    const kind = league ? { chip: league === 2 ? LEAGUE_TEXT.chipFriendly : LEAGUE_TEXT.chipRanked, line: league === 2 ? LEAGUE_TEXT.friendlyNote : LEAGUE_TEXT.rankedLine } : kindOf(friendly, draft);
    this.frame('Reto enviado', `${league ? modeLabel('league') : modeLabel(mode)} contra ${p.nick}`,
      h('div.ol-card.ol-searching', {},
        h('div.ol-radar', { 'aria-hidden': 'true' }, h('i'), h('i'), h('span.ol-radar-me', {}, avatarEl(avatarOf(ctx.content, p.avatar)))),
        h(`span.ol-kind-chip${friendly ? '.is-friendly' : ''}${draft ? '.is-draft' : ''}${league ? '.is-league' : ''}`, {}, kind.chip),
        friendly || league ? h('p.ol-dim', {}, kind.line) : null,
        h('p.ol-wait-text', {}, `Esperando la respuesta de ${p.nick}…`),
        h('button.btn.btn-red.ol-cancel', { onclick: () => { sfx(ctx, 'click'); cancel(); } }, 'Cancelar')));
    try {
      this.challengeOut = this.session.challenge(p.uid, mode, (a) => {
        if (!this.alive || token !== this.searchToken) return;
        this.challengeOut = null; this.challengeTo = null;
        if (a.state === 'accepted' && a.match) this.onMatched(a.match, mode);
        else { sfx(ctx, 'error'); this.exitTo(`${p.nick} ha dicho «Ahora no».${this.origin === 'clan' ? '' : ' ¡Prueba con «Buscar rival»!'}`); }
      }, { friendly: league ? false : !!friendly, draft: !!draft, league, code: p.code || undefined,
        // El servidor no aceptó el reto. En Elección casi siempre son las reglas antiguas: se dice claro y se recuerda.
        onError: (e) => {
          if (!this.alive || token !== this.searchToken) return;
          this.searchToken++; this.challengeTo = null;
          const out = this.challengeOut; this.challengeOut = null; try { out?.stop?.(); } catch { /* nada */ }
          const old = draft && isDraftDenied(e);
          // Reto de Competitivo con reglas antiguas en el servidor: candado de reglas y mensaje honesto.
          if (league && isLeagueDenied(e)) {
            Promise.resolve(this.session.probeLeague?.(p.code || this.cls?.code, { force: true })).catch(() => {}).then(() => {
              if (this.alive) this.exitTo(this.leagueSupport() === 'rulesOld' ? leagueTexts(ctx.onlineLeague.config()).rulesOld : `No se pudo retar a ${p.nick}. Prueba otra vez.`);
            });
            return;
          }
          const done = () => { if (this.alive) this.exitTo(old ? DRAFT_TEXT.rulesOld : `No se pudo retar a ${p.nick}. Prueba otra vez.`); };
          if (old) Promise.resolve(this.session.probeDraft?.(p.code || this.cls?.code, { force: true })).catch(() => {}).then(done); else done();
        } });
    } catch (e) { this.challengeTo = null; this.exitTo(`No se pudo retar a ${p.nick} (${e?.message || 'error'}).`); return; }
    const where = this.origin === 'clan' ? ' Tiene que estar en el Clan o en Online.' : league ? ' ¡Prueba con «Buscar rival de liga»!' : ' ¡Prueba con «Buscar rival»!';
    this.later(() => {
      if (token !== this.searchToken || this.state !== 'challenging') return;
      // ¿Me estaba retando él a la vez, pero a otro tipo de partida? Entonces «no ha contestado» sería mentira.
      const crossed = this.challengeTo?.crossed === true;
      this.searchToken++; this.challengeTo = null; this.challengeOut?.cancel?.().catch(() => {}); this.challengeOut = null;
      this.exitTo(crossed ? LEAGUE_TEXT.crossed(p.nick) : `${p.nick} no ha contestado.${where}`);
    }, secs * 1000);
  },

  onChallenges(list) {
    const { ctx } = this;
    let valid = (list || []).filter((x) => x && x.v === this.session.version && (x.mode === 'classic' || x.mode === 'touchdown'));
    // Reto «Por liga» a quien aún no tiene el Competitivo Online (no debería llegar: quien reta lo ve con candado): se
    // rechaza solo. Una Amistosa de Competitivo sí se puede aceptar (así se prueba el modo).
    let unlocked = false; try { unlocked = !!ctx.onlineLeague?.isUnlocked?.(); } catch { unlocked = false; }
    if (!unlocked) {
      this.leagueRejected ||= new Set();
      for (const x of valid.filter((c) => leagueOf(c) === 1)) {
        const key = `${x.fromUid}:${x.at || ''}`;
        if (this.leagueRejected.has(key)) continue;
        this.leagueRejected.add(key);
        this.session.answerChallenge(x.fromUid, false, 'classic', { league: 1, code: x.code }).catch(() => {});
        if (this.alive && this.state === 'lobby') ctx.ui.toast?.show(LEAGUE_TEXT.autoRejected, { icon: '🔒', type: 'info', duration: 5000 });
      }
      valid = valid.filter((c) => leagueOf(c) !== 1);
    }
    // Los dos se han retado a la vez (p. ej. los dos pulsan «Otra amistosa»): el de uid más bajo acepta el reto del otro y
    // retira el suyo; el otro recibe la respuesta a su reto. Así sale UNA partida.
    const t = this.challengeTo;
    if (this.alive && this.state === 'challenging' && t) {
      const c = valid.find((x) => x.fromUid === t.uid && leagueOf(x) === (t.league || 0) && (leagueOf(x) ? true : (x.mode === t.mode && x.friendly === t.friendly && (x.draft === true) === (t.draft === true))));
      if (c && this.session.uid < c.fromUid) {
        this.searchToken++; this.challengeTo = null;
        const out = this.challengeOut; this.challengeOut = null;
        out?.cancel?.().catch?.(() => {});
        this.session.answerChallenge(c.fromUid, true, c.mode, { friendly: c.friendly, draft: c.draft === true, league: leagueOf(c), code: c.code }).then((m) => {
          if (m && this.alive) this.onMatched(m, c.mode); else if (this.alive) this.exitTo();
        }).catch(() => { if (this.alive) this.exitTo('No se pudo empezar la partida. Prueba otra vez.'); });
      } else if (!c && valid.some((x) => x.fromUid === t.uid)) {
        // Él también me reta, pero a OTRO tipo de partida (p. ej. yo «Por liga» y él «Amistosa»): no sale partida. Se apunta
        // para decirlo claro al acabar la espera (en vez de «no ha contestado») y se avisa ya.
        if (!t.crossed) { t.crossed = true; const el = this.root?.querySelector?.('.ol-wait-text'); if (el) el.textContent = LEAGUE_TEXT.crossed(t.nick); }
      }
      return;
    }
    if (!this.alive || this.state !== 'lobby' || this.challengeModalFor) return;
    const c = valid[0];
    if (!c) return;
    this.challengeModalFor = c.fromUid;
    sfx(ctx, 'unlock');
    let answered = false;
    const answer = async (accept) => {
      if (answered) return; answered = true;
      this.closeChallengeModal = null;
      // Elección: no hace falta un mazo válido (las cartas se eligen antes de la partida).
      const deckProblem = () => (c.draft === true ? null : this.deckOrProblem().problem);
      try {
        const m = await this.session.answerChallenge(c.fromUid, accept && !deckProblem(), c.mode, { friendly: c.friendly, draft: c.draft === true, league: leagueOf(c), code: c.code });
        // El aviso de reto ya está contestado: se libera YA (la Elección se juega en esta misma pantalla y puede volver a la
        // sala sin remontarla; si quedara puesto, este niño no volvería a recibir ningún reto).
        if (accept && m && this.alive) { this.challengeModalFor = null; memory.mode = leagueOf(c) ? (unlocked ? 'league' : memory.mode) : c.mode; this.searchToken++; this.rivalHint = { uid: c.fromUid, nick: c.nick, avatar: c.avatar || null }; this.onMatched(m, c.mode); return; }
        if (accept && deckProblem()) ctx.ui.toast?.show(`${this.deckOrProblem().problem} Prepáralo en Mazos.`, { icon: '🃏', type: 'warn' });
      } catch { /* nada */ }
      this.challengeModalFor = null;
    };
    const handle = ctx.ui.modal.open({ title: '⚔️ ¡Te han retado!', content: challengeBody(ctx, c), className: 'ol-challenge-modal',
      onClose: (v) => answer(v === 'yes'),
      actions: [{ label: 'Ahora no', value: 'no' }, { label: '✔ Aceptar', primary: true, value: 'yes' }] });
    this.closeChallengeModal = () => { try { handle?.close?.('no'); } catch { /* nada */ } };
    this.later(() => { if (!answered) { try { handle?.close?.('no'); } catch { answer(false); } } }, Math.max(10, ctx.content.online?.matchmaking?.challengeSec || 30) * 1000);
  },

  // ---------------------------------------------------------------- rival encontrado
  async onMatched(match, mode) {
    const { ctx } = this;
    const token = ++this.searchToken;
    this.state = 'found';
    // Elección: siempre amistosa (venga de un reto de Elección o de la cola de Elección).
    const league = leagueOf(match);   // Competitivo Online: 1 = por liga, 2 = amistosa de Competitivo
    if (league) mode = 'classic';
    const draft = !league && match.draft === true;
    const friendly = !league && (match.friendly === true || draft);
    const rivalUid = match.host === this.session.uid ? match.guest : match.host;
    const hint = this.rivalHint?.uid === rivalUid ? this.rivalHint : null;
    const mate = (this.classmates || []).find((p) => p.uid === rivalUid) || hint || {};
    const rivalNick = mate.nick || 'tu rival';
    let status = null;
    // afterDraft: la elección ya está hecha; ni el título ni la línea vuelven a explicarla (parecería que empieza otra vez).
    const paintFound = (text, { afterDraft = false } = {}) => {
      status = h('p.ol-wait-text', {}, text);
      this.frame(afterDraft ? '¡Mazo listo!' : '¡Rival encontrado!', `${league ? (league === 2 ? LEAGUE_TEXT.foundFriendly : LEAGUE_TEXT.foundRanked) : modeLabel(mode)} · cartas a nivel ${ctx.content.online?.level ?? 9} para todos`,
        h(`div.ol-card.ol-found${draft ? '.ol-draft-found' : ''}${league ? '.ol-league-found' : ''}`, { dataset: league ? { league: String(league) } : {} },
          league ? h(`span.ol-kind-chip.is-league${league === 2 ? '.is-friendly' : ''}`, {}, league === 2 ? `${LEAGUE_TEXT.chipFriendly} · no cuenta` : `${LEAGUE_TEXT.chipRanked} · cuenta para la Liga Online`)
          : draft ? h('span.ol-kind-chip.is-friendly.is-draft', {}, DRAFT_TEXT.chipNoTrophies)
            : friendly ? h('span.ol-kind-chip.is-friendly', {}, `${KIND_TEXT.friendly.chip} · sin trofeos`) : null,
          h('div.ol-versus', {},
            h('div.ol-vs-side', {}, avatarEl(avatarOf(ctx.content, this.me.avatar), 'ol-avatar.ol-avatar-big'), h('b', {}, this.me.nick), h('small', {}, 'Tú')),
            h('div.ol-vs-mid', {}, 'VS'),
            h('div.ol-vs-side.is-rival', {}, avatarEl(avatarOf(ctx.content, mate.avatar), 'ol-avatar.ol-avatar-big'), h('b.ol-rival-nick', {}, rivalNick), h('small', {}, '👥 Compañero'))),
          draft && !afterDraft ? h('p.ol-dim.ol-draft-line', {}, KIND_TEXT.draft.pick) : null,
          status));
    };
    sfx(ctx, 'unlock');
    paintFound('Preparando la partida…');
    let { deck, problem } = this.deckOrProblem();
    let room;
    try {
      let arenaId = null; let stadiumId = null;
      try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
      try { stadiumId = ctx.touchdown?.currentStadium?.()?.id || null; } catch { /* nada */ }
      room = await this.session.prepareRoom(match, mode, { arenaId, stadiumId });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      if (e?.code === 'room-timeout') { this.exitTo('Tu rival se ha desconectado. ¡Busca otro!'); return; }
      // Competitivo con reglas antiguas (la sala de liga no se puede crear): candado de reglas y mensaje honesto.
      if (league && match.host === this.session.uid && isLeagueDenied(e)) {
        try { await this.session.probeLeague?.(match.code || this.cls?.code, { force: true }); } catch { /* nada */ }
        await this.session.setStatus('lobby', nm()).catch(() => {});
        if (this.alive && token === this.searchToken) this.exitTo(this.leagueSupport() === 'rulesOld' ? leagueTexts(ctx.onlineLeague.config()).rulesOld : 'No se pudo preparar la partida. Prueba otra vez.');
        return;
      }
      // Elección con reglas antiguas (la sala de Elección no se puede crear): mensaje honesto.
      if (draft && match.host === this.session.uid && isDraftDenied(e)) {
        try { await this.session.probeDraft?.(room?.code || match.code || this.cls?.code, { force: true }); } catch { /* nada */ }
        await this.session.setStatus('lobby', nm()).catch(() => {});
        if (this.alive && token === this.searchToken) this.exitTo(DRAFT_TEXT.rulesOld);
        return;
      }
      this.exitTo(`No se pudo preparar la partida (${e?.message || 'error'}).`);
      return;
    }
    if (!this.alive || token !== this.searchToken) return;
    // Elección: fase de elección sincronizada por la sala. El mazo que se publica es el resultante (las reglas piden uno),
    // pero el rival lo IGNORA: los dos lo calculan con la semilla de la sala y las elecciones.
    let watch = null;   // Elección: vigilancia del rival hasta que la partida arranca (runDraft)
    if (draft) {
      const resolved = await this.runDraft(room, { mode, rivalNick, token });
      if (!resolved) return;   // cancelada: ya se volvió a la sala con su aviso
      watch = resolved.watch || null;
      if (!this.alive || token !== this.searchToken) { watch?.stop(); return; }
      deck = resolved.decks[room.mySide].slice(); problem = null;
      this.state = 'found';
      // El rival sale («q») o se cae después de elegir (en «¡Tu mazo!», en el calentamiento, esperando): aviso y a la sala.
      watch?.gone.then(async (notice) => {
        if (!this.alive || token !== this.searchToken) return;
        this.searchToken++;
        try { ctx.ui.modal.closeAll?.(); } catch { /* nada */ }
        await room.leave?.().catch?.(() => {});
        await this.session.setStatus('lobby', nm()).catch(() => {});
        if (this.alive) { sfx(ctx, 'error'); this.exitTo(notice); }
      });
      paintFound('¡Mazo listo!', { afterDraft: true });
    }
    // Touchdown: calentamiento del entrenador (cada uno el suyo; su energía inicial viaja en la sala).
    let startElixir = null;
    if (mode === 'touchdown') {
      status.textContent = 'Calentamiento antes del partido…';
      let w = null;
      // [web] el rival se va mientras tanto: la ventana se cierra y se dice
      const offSala = this.session.fb.sdk.onValue(this.session.fb.ref(room.path('meta/status')), (s) => {
        if (s.val() !== 'ended' || !this.alive || token !== this.searchToken) return;
        this.searchToken++;
        try { ctx.ui.modal.closeAll?.(); control.cancel?.(); } catch { /* nada */ }
        watch?.stop();
        room.leave?.().catch?.(() => {});
        this.session.setStatus('lobby', nm()).catch(() => {});
        sfx(ctx, 'error'); this.exitTo(`${rivalNick} no ha llegado al partido. ¡Busca otro rival!`);
      }, () => {});
      const control = {};
      try { w = await runWarmup(ctx, { stadiumId: room.meta.stadiumId || null, espera: { elegir: 20, total: 40 }, controller: control }); } catch { w = null; } finally { offSala(); }
      if (!this.alive || token !== this.searchToken) return;
      startElixir = w && Number.isFinite(w.startElixir) ? w.startElixir : null;
    }
    status.textContent = draft ? `Esperando a ${rivalNick} para empezar…` : `Esperando a ${rivalNick}…`;
    try {
      await this.session.publishMe(room, { nick: this.me.nick, avatar: this.me.avatar, deck: problem ? deck.slice(0, 8) : deck, ready: true,
        // Competitivo: no se enseñan copas Online (no se juegan); el progreso es de la Liga Online.
        trophies: league ? null : modeTrophies(ctx, mode), startElixir, cosmetics: myCosmetics(ctx), towerTroopId: (() => { try { return ctx.towerTroops?.selected?.() || null; } catch { return null; } })() });
      const start = await this.session.startMatch(room);
      if (!this.alive || token !== this.searchToken) return;
      // Elección: una sala que arranca sin el rival o sin las elecciones leídas no es una partida (nunca una batalla contra nadie).
      if (draft && onlineSetupProblem(ctx.content, start.setup)) { const e = new Error('partida no válida'); e.code = 'draft-read'; throw e; }
      watch?.stop();   // la partida arranca: ya vigila el combate
      const rival = start.players?.[rivalUid] || {};
      this.toBattle = true;
      ctx.router.go('onlineBattle', { mode, room, start, classCode: room.code || this.cls.code, origin: this.origin,
        me: { nick: this.me.nick, avatar: this.me.avatar }, rival: { uid: rivalUid, nick: rival.nick || rivalNick, avatar: rival.avatar || mate.avatar || null, trophies: rival.trophies ?? null, cosmetics: rival.cosmetics || {},
          code: hint?.code || (this.origin === 'clan' ? null : this.cls.code) } },
      { replace: true });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      this.searchToken++;
      watch?.stop();
      await room.leave?.().catch?.(() => {});
      await this.session.setStatus('lobby').catch(() => {});
      if (!this.alive) return;
      if (e?.code === 'draft-read') { this.exitTo('No se pudo preparar la partida. Prueba otra vez.'); return; }
      this.exitTo(e?.code === 'deck' ? e.message : `${rivalNick} no ha llegado a la partida.${this.origin === 'clan' ? '' : ' ¡Busca otro rival!'}`);
    }
  },

  // ---------------------------------------------------------------- Elección: fase de elección sincronizada
  /**
   * Fase de elección online (design/draft/ARCHITECTURE.md §4.4). Las parejas salen de la semilla de la sala (las mismas en
   * los dos dispositivos); cada elección mía (también las automáticas por tiempo) se escribe en la sala como un bit, y se ve
   * el progreso real del rival. El reloj es la hora del servidor, anclada a la creación de la sala.
   * → mazos resueltos ({ decks, picks, origin }) o null si se canceló (ya se volvió a la sala con su aviso):
   *   el rival sale («q»), se desconecta goneSec, no termina en maxWaitSec, yo pierdo la conexión goneSec o pulso «Salir».
   * No se marca partida pendiente ni se registra resultado: la partida aún no ha empezado.
   */
  async runDraft(room, { mode, rivalNick, token }) {
    const { ctx, root } = this;
    const cfg = draftConfig(ctx.content);
    const fb = this.session.fb;
    const stillMine = () => this.alive && token === this.searchToken;
    const bail = async (notice) => {
      await room.leave?.().catch?.(() => {});
      await this.session.setStatus('lobby', nm()).catch(() => {});
      if (stillMine()) { this.searchToken++; this.exitTo(notice); }
      return null;
    };
    let draft = null;
    try { draft = generateDraft(ctx.content, { mode, seed: room.meta.seed }); if (draftProblems(ctx.content, draft).length) draft = null; } catch (e) { console.warn('[elección]', e); draft = null; }
    if (!draft) return bail(DRAFT_TEXT.failed);
    try { room.trackConnection(); } catch { /* nada */ }
    const createdAt = await Promise.race([room.createdAt?.() ?? null, new Promise((r) => setTimeout(() => r(null), 2500))]).catch(() => null);
    if (!stillMine()) { await room.leave?.().catch?.(() => {}); return null; }
    const serverSec = () => fb.serverNow() / 1000;
    const testSec = Number(typeof window !== 'undefined' ? window.__MR_DRAFT_SEC : NaN);
    const pickSec = Number.isFinite(testSec) && testSec > 0 ? testSec : Math.max(20, cfg.pickSec);   // [web] hay que leer dos cartas
    const goneMs = cfg.goneSec * 1000;
    return new Promise((resolve) => {
      // done = la fase de elección ha terminado (cancelada o con los mazos resueltos). Con los mazos resueltos la vigilancia
      // del rival SIGUE (post) hasta que la partida arranca de verdad: si sale o se cae en «¡Tu mazo!» o en el calentamiento,
      // el otro no se queda esperando una partida que no va a empezar (watch.gone → aviso y vuelta a la sala).
      let done = false; let post = false; let over = false; let view = null; let timer = 0; let offDraft = null; let offConn = null;
      let goneResolve = null;
      const gone = new Promise((r) => { goneResolve = r; });
      const closeView = () => {
        try { view?.destroy(); } catch { /* nada */ }
        root.classList.remove('ol-draft-on', 'draft-root');
        if (typeof window !== 'undefined' && window.__MR_DRAFT?.online) window.__MR_DRAFT = null;
      };
      const cleanup = () => {
        over = true;
        clearInterval(timer);
        try { offDraft?.(); offConn?.(); } catch { /* nada */ }
        closeView();
        if (this.draftRun === run) this.draftRun = null;
      };
      const within = (p, ms = 2500) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms))]);
      const cancel = async (notice, { quit = false } = {}) => {
        if (over) return;
        // Ya con los mazos resueltos: lo decide onMatched (sale de la sala y vuelve a la sala de la clase con el aviso).
        if (post) { cleanup(); goneResolve(notice || DRAFT_TEXT.failed); return; }
        if (done) return;
        done = true; cleanup();
        this.state = 'found';
        if (quit) await within(room.quitDraft());
        await within(room.leave?.());
        await within(this.session.setStatus('lobby', nm()));
        if (stillMine()) { this.searchToken++; if (notice) sfx(ctx, 'error'); this.exitTo(notice); }
        resolve(null);
      };
      // Salida de la pantalla antes de que empiece la partida (unmount): el rival lo ve al momento; aquí no se pinta nada.
      const run = { abort: () => { if (over) return; const wasPost = post; done = true; cleanup(); room.quitDraft?.().catch?.(() => {}); room.leave?.().catch?.(() => {}); if (!wasPost) resolve(null); } };
      // Lo que recibe onMatched junto a los mazos: gone (promesa con el aviso si el rival se va antes de empezar) y stop()
      // (la partida arranca: se deja de vigilar SIN salir de la sala).
      const watch = { gone, stop: () => { if (!over) cleanup(); } };
      this.draftRun = run;
      this.state = 'draft';
      view = createDraftView(ctx, { mode, draft, side: room.mySide, rivalName: rivalNick, online: true, pickSec, revealSec: cfg.revealSec,
        now: serverSec, startAt: createdAt ? createdAt / 1000 + 1 : undefined,
        // Cada elección (del niño o por tiempo) viaja como un bit; el SDK la reintenta sola si la red parpadea.
        onPick: (i, bit) => { room.writeDraftPick(i, bit).catch((e) => console.warn('[elección] no se pudo enviar', e?.message || e)); },
        onQuit: () => cancel(null, { quit: true }),
        onReady: (resolved) => { if (done) return; done = true; post = true; closeView(); resolve({ ...resolved, watch }); } });
      clear(root);
      root.classList.add('ol-draft-on', 'draft-root');
      root.append(h('div.ol-draft', {}, view.el));
      const t0 = serverSec();
      if (typeof window !== 'undefined') window.__MR_DRAFT = { online: true, draft, flow: view.flow, view, mode, seed: room.meta.seed, side: room.mySide, room: room.room };
      offDraft = room.watchDraft((all) => {
        if (over) return;
        const theirs = all?.[room.rivalUid] || null;
        if (theirs && theirs.q === true) { cancel(DRAFT_TEXT.rivalQuit(rivalNick)); return; }
        if (!post) view.setRival(theirs);
      });
      let rivalConn = null; let rivalBadSince = null; let meOffSince = null;
      offConn = room.watchConn((c) => { rivalConn = c?.[room.rivalUid] || null; });
      timer = setInterval(() => {
        if (over) return;
        if (!stillMine()) { run.abort(); return; }
        const now = Date.now();
        // Yo sin conexión demasiado tiempo: se cancela (sin derrota: la partida no había empezado).
        if (fb.connected) meOffSince = null;
        else if (meOffSince == null) meOffSince = now;
        else if (now - meOffSince > goneMs) { cancel(DRAFT_TEXT.meOffline); return; }
        if (!fb.connected) return;   // sin red no se sabe nada del rival
        // Rival desconectado (o que no ha llegado a entrar en la sala) demasiado tiempo.
        const off = rivalConn ? rivalConn.online === false : true;
        if (!off) rivalBadSince = null;
        else if (rivalBadSince == null) rivalBadSince = now;
        else if (now - rivalBadSince > (rivalConn ? goneMs : Math.max(goneMs, 15000))) { cancel(DRAFT_TEXT.rivalOffline(rivalNick)); return; }
        // Rival que no termina de elegir.
        if (!post && view.state().rivalCount < 4 && serverSec() - t0 > Math.max(4 * pickSec + 20, cfg.maxWaitSec)) cancel(DRAFT_TEXT.rivalSlow(rivalNick));
      }, 500);
    });
  },

  // ---------------------------------------------------------------- guerra de clanes
  /**
   * Batalla de guerra (desde la pestaña Guerra del clan). d = { deck: 0..3, cid, code }. Sin entrar en la sala de la clase.
   * Solo empareja con un jugador de OTRO clan de la clase que también esté buscando; NUNCA con la IA: si no hay nadie, se
   * avisa y se sigue esperando hasta «Cancelar». Si la guerra termina mientras se espera, la búsqueda se para.
   */
  async startWar(d) {
    const { ctx } = this;
    const o = getOnline(ctx);
    const war = ctx.clanWar;
    this.origin = 'clan';
    this.war = { deck: d.deck, cid: d.cid, code: d.code || o.classCode };
    const me = { nick: o.nick, avatar: myAvatar(ctx).id };
    this.me = me;
    this.cls = { code: this.war.code, label: '' };
    this.classmates = [];
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    if (!war || !this.war.cid || !Number.isInteger(d.deck)) { this.exitTo('No se pudo preparar la batalla de guerra.'); return; }
    const token = ++this.searchToken;
    this.state = 'searching';
    this.watchClosed(this.war.code);   // [web]
    const t0 = Date.now();
    const secs = h('b.ol-secs', {}, '0');
    const lonely = h('div.ol-lonely');
    const stop = async (notice = null) => {
      const r = await war.cancelSearch(this.session).catch(() => ({ matched: null }));
      if (!this.alive || token !== this.searchToken) return;
      if (r?.matched) return;   // ya había rival: la batalla sigue
      this.searchToken++;
      this.exitTo(notice);
    };
    const cancel = h('button.btn.btn-red.ol-cancel', { onclick: () => { sfx(ctx, 'click'); cancel.disabled = true; stop(); } }, 'Cancelar');
    this.frame('Buscando batalla de guerra…', `⚔️ Guerra de clanes · Mazo ${d.deck + 1} · ${conexion.saludo?.clase.nombre ?? 'tu clase'}`,
      h('div.ol-card.ol-searching.ol-war-search', {},
        h('div.ol-radar', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('span.ol-radar-me', {}, avatarEl(avatarOf(ctx.content, me.avatar)))),
        h('p.ol-wait-text', {}, 'Buscando a un rival de otro clan de tu clase…'),
        h('p.ol-dim', {}, 'Llevas ', secs, ' s esperando'),
        h('p.ol-dim.ol-war-levels', {}, 'En la guerra cada uno juega con los niveles de sus cartas.'),
        lonely, cancel));
    const tick = () => {
      if (this.state !== 'searching' || token !== this.searchToken) return;
      secs.textContent = String(Math.floor((Date.now() - t0) / 1000));
      // Viernes a medianoche (hora del servidor) con la búsqueda abierta: se acabó la guerra de esta semana.
      let open = true; try { open = war.phase(this.session).canBattle; } catch { open = true; }
      if (!open) { stop(war.messages.ended); return; }
      this.later(tick, 500);
    };
    tick();
    const onLonely = () => {
      if (!this.alive || token !== this.searchToken) return;
      lonely.replaceChildren(h('p.ol-lonely-text', {}, war.messages.lonely), h('p.ol-dim', {}, 'Avisa a tus compañeros de otros clanes.'));
      try { this.session.keepWaiting?.(); } catch { /* nada */ }
    };
    let found;
    try { found = await war.search(this.session, { code: this.war.code, cid: this.war.cid, deck: d.deck, nick: me.nick, avatar: me.avatar, onLonely }); }
    catch (e) { if (this.alive && token === this.searchToken) { this.searchToken++; this.exitTo(e?.message || war.messages.denied); } return; }
    if (!this.alive || token !== this.searchToken) return;
    this.onWarMatched(found);
  },

  /** Rival de otro clan encontrado: sala de guerra, mi mazo de guerra con mis niveles reales, y a la batalla. */
  async onWarMatched({ match, war, entry }) {
    const { ctx } = this;
    const token = ++this.searchToken;
    this.state = 'found';
    const rivalUid = match.host === this.session.uid ? match.guest : match.host;
    const status = h('p.ol-wait-text', {}, 'Preparando la batalla…');
    const rivalNickEl = h('b.ol-rival-nick', {}, 'Rival');
    const rivalAv = h('div.ol-vs-av', {}, avatarEl(avatarOf(ctx.content, null), 'ol-avatar.ol-avatar-big'));
    sfx(ctx, 'unlock');
    this.frame('¡Rival encontrado!', '⚔️ Batalla de guerra · cada uno con los niveles de sus cartas',
      h('div.ol-card.ol-found.ol-war-found', {},
        h('span.ol-kind-chip.is-war', {}, '⚔️ Guerra de clanes · sin trofeos'),
        h('div.ol-versus', {},
          h('div.ol-vs-side', {}, avatarEl(avatarOf(ctx.content, this.me.avatar), 'ol-avatar.ol-avatar-big'), h('b', {}, this.me.nick), h('small', {}, 'Tú')),
          h('div.ol-vs-mid', {}, 'VS'),
          h('div.ol-vs-side.is-rival', {}, rivalAv, rivalNickEl, h('small', {}, '🛡️ De otro clan'))),
        status));
    let room;
    try {
      let arenaId = null;
      try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
      room = await this.session.prepareRoom(match, 'classic', { arenaId });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      this.exitTo(e?.code === 'room-timeout' ? 'Tu rival se ha desconectado. No has gastado el mazo: ¡busca otra batalla!' : `No se pudo preparar la batalla (${e?.message || 'error'}).`);
      return;
    }
    if (!this.alive || token !== this.searchToken) return;
    status.textContent = 'Esperando a tu rival…';
    try {
      await this.session.publishMe(room, { nick: this.me.nick, avatar: this.me.avatar, ...entry, ready: true, cosmetics: myCosmetics(ctx) });
      const start = await this.session.startMatch(room);
      if (!this.alive || token !== this.searchToken) return;
      const rival = start.players?.[rivalUid] || {};
      this.toBattle = true;
      // El mazo se gasta al EMPEZAR la batalla (la pantalla de combate lo apunta en la partida y en el servidor).
      ctx.router.go('onlineBattle', { mode: 'classic', room, start, classCode: room.code || war.code, origin: 'clan', war,
        me: { nick: this.me.nick, avatar: this.me.avatar }, rival: { uid: rivalUid, nick: rival.nick || 'Rival', avatar: rival.avatar || null, trophies: null, cosmetics: rival.cosmetics || {}, code: null } },
      { replace: true });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      await room.leave?.().catch?.(() => {});
      this.exitTo(e?.code === 'deck' ? e.message : 'Tu rival no ha llegado a la batalla. No has gastado el mazo: ¡busca otra!');
    }
  },

  // ---------------------------------------------------------------- desafío online de un evento
  /** De vuelta a la pestaña «Desafío online» del evento (con un aviso, si lo hay). */
  backToEvent(notice = null) {
    const { ctx } = this;
    ctx.router.go('events', { ...(this.evc?.eventId ? { event: this.evc.eventId } : {}), tab: 'challenge' }, { replace: true });
    if (notice) setTimeout(() => ctx.ui.toast?.show(notice, { icon: '🏆', type: 'warn', duration: 4200 }), 300);
  },

  /**
   * Partida del Desafío online de un evento (desde la pestaña «Desafío online»). d = { eventId }. Sin entrar en la sala de la
   * clase. Solo empareja con otro compañero que esté buscando en el MISMO desafío (y que no sea el rival anterior); NUNCA con
   * la IA: si no hay nadie, se avisa y se sigue esperando hasta «Cancelar».
   */
  async startEventChallenge(d) {
    const { ctx } = this;
    const o = getOnline(ctx);
    const C = ctx.eventChallenge;
    this.origin = 'events';
    this.evc = { eventId: d.eventId };
    const me = { nick: o.nick, avatar: myAvatar(ctx).id };
    this.me = me;
    this.cls = { code: o.classCode, label: '' };
    this.classmates = [];
    for (const f of this.offs.splice(0)) { try { f?.(); } catch { /* nada */ } }
    const view = (() => { try { return C?.view?.(d.eventId) || null; } catch { return null; } })();
    if (!C || !view) { this.exitTo('No se pudo preparar el desafío.'); return; }
    const { problem } = this.deckOrProblem();
    if (problem) { this.exitTo(`${problem} Prepáralo en Mazos.`); return; }
    const token = ++this.searchToken;
    this.state = 'searching';
    const t0 = Date.now();
    const secs = h('b.ol-secs', {}, '0');
    const lonely = h('div.ol-lonely');
    const blocked = h('div.ol-lonely.ol-ev-blocked');
    this.watchClosed(this.cls.code);   // [web]
    const stop = async (notice = null) => {
      const r = await C.cancelSearch(this.session).catch(() => ({ matched: null }));
      if (!this.alive || token !== this.searchToken) return;
      if (r?.matched) return;   // ya había rival: la partida sigue
      this.searchToken++;
      this.exitTo(notice);
    };
    const cancel = h('button.btn.btn-red.ol-cancel', { onclick: () => { sfx(ctx, 'click'); cancel.disabled = true; stop(); } }, 'Cancelar');
    this.frame(C.messages.searching, `${view.emoji || '🏆'} ${view.name || 'Desafío online'}`,
      h('div.ol-card.ol-searching.ol-ev-search', { dataset: { event: d.eventId } },
        h('span.ol-kind-chip.is-ev', {}, `🏆 Desafío · sin trofeos · cartas a nivel ${ctx.content.online?.level ?? 9}`),
        h('div.ol-radar', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('span.ol-radar-me', {}, avatarEl(avatarOf(ctx.content, me.avatar)))),
        h('p.ol-wait-text', {}, 'Buscando a un compañero que también esté en el desafío…'),
        h('p.ol-dim', {}, 'Llevas ', secs, ' s esperando'),
        h('p.ol-dim.ol-ev-progress', {}, `Llevas ${view.wins} de ${view.target} victorias · ${livesText(view.maxLosses - view.losses, { lower: true })}`),
        lonely, blocked, cancel));
    const tick = () => {
      if (this.state !== 'searching' || token !== this.searchToken) return;
      secs.textContent = String(Math.floor((Date.now() - t0) / 1000));
      this.later(tick, 500);
    };
    tick();
    const onLonely = () => {
      if (!this.alive || token !== this.searchToken) return;
      lonely.replaceChildren(h('p.ol-lonely-text', {}, C.messages.lonely), h('p.ol-dim', {}, 'Aquí nunca juega la IA: hace falta otro compañero.'));
      try { this.session.keepWaiting?.(); } catch { /* nada */ }
    };
    const onBlocked = (on) => {
      if (!this.alive || token !== this.searchToken) return;
      blocked.replaceChildren(...(on ? [h('p.ol-lonely-text', {}, C.messages.rematch)] : []));
    };
    let found;
    try { found = await C.search(this.session, d.eventId, { nick: me.nick, avatar: me.avatar, onLonely, onBlocked }); }
    catch (e) { if (this.alive && token === this.searchToken) { this.searchToken++; this.exitTo(e?.message || C.messages.offline); } return; }
    if (!this.alive || token !== this.searchToken) return;
    this.onEventMatched(found);
  },

  /** Rival del desafío encontrado: sala del desafío (clásico, nivel 9, sin trofeos) y a la batalla. */
  async onEventMatched({ match, ev }) {
    const { ctx } = this;
    const token = ++this.searchToken;
    this.state = 'found';
    const rivalUid = match.host === this.session.uid ? match.guest : match.host;
    const status = h('p.ol-wait-text', {}, 'Preparando la partida…');
    sfx(ctx, 'unlock');
    this.frame('¡Rival encontrado!', `🏆 Desafío online · cartas a nivel ${ctx.content.online?.level ?? 9} para todos`,
      h('div.ol-card.ol-found.ol-ev-found', {},
        h('span.ol-kind-chip.is-ev', {}, '🏆 Desafío · sin trofeos'),
        h('div.ol-versus', {},
          h('div.ol-vs-side', {}, avatarEl(avatarOf(ctx.content, this.me.avatar), 'ol-avatar.ol-avatar-big'), h('b', {}, this.me.nick), h('small', {}, 'Tú')),
          h('div.ol-vs-mid', {}, 'VS'),
          h('div.ol-vs-side.is-rival', {}, avatarEl(avatarOf(ctx.content, null), 'ol-avatar.ol-avatar-big'), h('b.ol-rival-nick', {}, 'Rival'), h('small', {}, '👥 Compañero'))),
        status));
    const { deck, problem } = this.deckOrProblem();
    let room;
    try {
      let arenaId = null;
      try { arenaId = ctx.arenas?.current?.()?.id || null; } catch { /* nada */ }
      room = await this.session.prepareRoom(match, 'classic', { arenaId });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      // Sala que no llega a formarse: NO es una partida (ni victoria ni derrota).
      this.exitTo(e?.code === 'room-timeout' ? 'Tu rival se ha desconectado. No cuenta: ¡busca otro!' : `No se pudo preparar la partida (${e?.message || 'error'}). No cuenta: prueba otra vez.`);
      return;
    }
    if (!this.alive || token !== this.searchToken) return;
    status.textContent = 'Esperando a tu rival…';
    // Desde que se dice «listo», la partida cuenta: si se cierra el juego o se sale mientras se espera al rival es un abandono
    // (derrota del desafío; al rival que se queda le cuenta la victoria). Si la partida no llega a empezar estando aquí, no cuenta.
    const C = ctx.eventChallenge;
    markOnlinePending(ctx, { mode: 'classic', room: room.room, classCode: room.code || this.cls.code, rivalNick: null, ev: ev.key, evId: ev.eventId });
    try { C?.battleStarted?.(ev.eventId, { room: room.room, opp: rivalUid }); } catch (e) { console.warn('[desafío] empezar', e); }
    this.evWaiting = { room, ev };
    try {
      await this.session.publishMe(room, { nick: this.me.nick, avatar: this.me.avatar, deck: problem ? deck.slice(0, 8) : deck, ready: true,
        trophies: null, startElixir: null, cosmetics: myCosmetics(ctx), towerTroopId: (() => { try { return ctx.towerTroops?.selected?.() || null; } catch { return null; } })() });
      const start = await this.session.startMatch(room);
      if (!this.alive || token !== this.searchToken) return;
      const rival = start.players?.[rivalUid] || {};
      this.toBattle = true;
      this.evWaiting = null;
      ctx.router.go('onlineBattle', { mode: 'classic', room, start, classCode: room.code || this.cls.code, origin: 'events', ev,
        me: { nick: this.me.nick, avatar: this.me.avatar }, rival: { uid: rivalUid, nick: rival.nick || 'Rival', avatar: rival.avatar || null, trophies: null, cosmetics: rival.cosmetics || {}, code: null } },
      { replace: true });
    } catch (e) {
      if (!this.alive || token !== this.searchToken) return;
      // La partida no ha llegado a empezar y seguimos aquí: no cuenta (ni derrota ni victoria).
      this.evWaiting = null;
      clearOnlinePending(ctx);
      try { C?.battleCancelled?.(ev.eventId, { room: room.room }); } catch (e2) { console.warn('[desafío] cancelar', e2); }
      await room.leave?.().catch?.(() => {});
      this.exitTo(e?.code === 'deck' ? e.message : 'Tu rival no ha llegado a la partida. No cuenta: ¡busca otro!');
    }
  },

  // ---------------------------------------------------------------- volver a una partida a medias
  renderRejoin(pending) {
    const { ctx } = this;
    this.state = 'rejoin';
    const war = pending.war === true;   // batalla de guerra de clanes: sin copas; se vuelve a la pestaña Guerra
    const evc = typeof pending.ev === 'string' && !!pending.ev;   // partida del Desafío online de un evento
    if (evc) { this.origin = 'events'; this.evc = { eventId: pending.evId || null }; }
    // Competitivo Online por liga: no volver = derrota en la Liga Online (las copas Online no cambian).
    const lg = !war && !evc && pending.league === 1;
    const lgAbandon = lg ? leagueTexts(ctx.onlineLeague?.config?.()).abandon : null;
    const go = h('button.btn.btn-primary.btn-big.ol-rejoin', { onclick: () => { sfx(ctx, 'click'); this.tryRejoin(pending); } }, war ? '▶ Volver a la batalla' : '▶ Volver a la partida');
    this.frame(war ? 'Batalla de guerra a medias' : evc ? 'Partida del desafío a medias' : 'Partida a medias', null,
      h(`div.ol-card.ol-rejoin-card${war ? '.is-war' : ''}`, {},
        h('div.ol-big-icon', { 'aria-hidden': 'true' }, '⏱️'),
        h('h2', {}, `Tu ${war ? 'batalla de guerra' : 'partida'} contra ${pending.rivalNick || 'tu compañero'} sigue en marcha`),
        h('p', {}, war ? 'Vuelve ya: si tardas, tu rival gana la batalla.' : 'Vuelve ya: si tardas, tu rival gana la partida.'),
        war ? h('p.ol-dim.ol-rejoin-war', {}, WAR_REJOIN_TEXT.leave) : null,
        evc ? h('p.ol-dim.ol-rejoin-ev', {}, ctx.eventChallenge?.messages?.rejoin || 'Si no vuelves, cuenta como derrota en el desafío.') : null,
        lg ? h('p.ol-dim.ol-rejoin-league', {}, `🏆 ${lgAbandon}`) : null,
        h('div.ol-actions', {}, go,
          evc ? h('button.btn.ol-rejoin-leave', { onclick: () => { sfx(ctx, 'click'); this.settleRejoin(true); this.backToEvent(); } }, 'Abandonar (derrota en el desafío)')
          : war ? h('button.btn.ol-rejoin-leave', { onclick: () => { sfx(ctx, 'click'); this.settleRejoin(true); this.backToWar(); } }, 'Abandonar (0 puntos de guerra)')
            : h('button.btn.ol-rejoin-leave', { onclick: () => { sfx(ctx, 'click'); this.settleRejoin(true); ctx.router.go('home', {}, { replace: true }); } }, lg ? LEAGUE_TEXT.abandonBtn : 'Abandonar (cuenta como derrota)'))));
    // Mientras se decide, se mira la sala: si el rival ya ganó, la pantalla lo dice (y no promete una partida que acabó).
    const token = ++this.searchToken;
    const watch = async () => {
      if (!this.alive || token !== this.searchToken || this.state !== 'rejoin') return;
      let st = 'playing';
      try { const s = await connectOnline(ctx); st = await s.pendingStatus(pending.classCode, pending.room); } catch { st = 'playing'; }
      if (!this.alive || token !== this.searchToken || this.state !== 'rejoin') return;
      if (st === 'gone') { this.renderRoomLost(); return; }   // [web]
      if (st !== 'playing') { this.renderRejoinOver(pending); return; }
      this.later(watch, 3000);
    };
    watch();
  },

  /** La partida a medias ya terminó (el rival ganó por abandono): se explica y cuenta como derrota. */
  renderRejoinOver(pending) {
    const { ctx } = this;
    this.state = 'rejoinOver';
    this.searchToken++;
    const delta = this.settleRejoin(false);
    sfx(ctx, 'error');
    const rival = pending.rivalNick || 'Tu compañero';
    if (pending.war === true) {
      this.frame('La batalla terminó', null,
        h('div.ol-card.ol-rejoin-card.ol-rejoin-over.is-war', {},
          h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🏳️'),
          h('h2', {}, `${rival} ganó la batalla`),
          h('p', {}, `Estuviste fuera demasiado tiempo. ${WAR_REJOIN_TEXT.over}`),
          h('p.ol-dim', {}, '¡Ánimo! En la siguiente batalla, no cierres el juego hasta el final.'),
          h('div.ol-actions', {},
            h('button.btn.btn-primary.btn-big.ol-rejoin-war-back', { onclick: () => { sfx(ctx, 'click'); this.backToWar(); } }, '⚔️ Volver a la guerra'),
            h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Inicio'))));
      return;
    }
    if (typeof pending.ev === 'string' && pending.ev) {
      this.frame('La partida terminó', null,
        h('div.ol-card.ol-rejoin-card.ol-rejoin-over.is-ev', {},
          h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🏳️'),
          h('h2', {}, `${rival} ganó la partida`),
          h('p', {}, 'Estuviste fuera demasiado tiempo: cuenta como derrota en el desafío.'),
          h('p.ol-dim', {}, '¡Ánimo! En la siguiente partida, no cierres el juego hasta el final.'),
          h('div.ol-actions', {},
            h('button.btn.btn-primary.btn-big.ol-rejoin-ev-back', { onclick: () => { sfx(ctx, 'click'); this.backToEvent(); } }, '🏆 Volver al desafío'),
            h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Inicio'))));
      return;
    }
    const lgOver = pending.league === 1;
    const lgLine = lgOver ? this.leagueSettleLine() : null;
    this.frame('La partida terminó', null,
      h(`div.ol-card.ol-rejoin-card.ol-rejoin-over${lgOver ? '.is-league' : ''}`, {},
        h('div.ol-big-icon', { 'aria-hidden': 'true' }, '🏳️'),
        h('h2', {}, `${rival} ganó la partida`),
        h('p', {}, lgOver ? LEAGUE_TEXT.over : 'Estuviste fuera demasiado tiempo: cuenta como derrota.' + (delta ? ` (${delta} copas Online)` : '')),
        lgLine ? h('p.ol-rejoin-league-line', {}, lgLine) : null,
        h('p.ol-dim', {}, '¡Ánimo! En la siguiente partida, no cierres el juego hasta el final.'),
        h('div.ol-actions', {},
          h('button.btn.btn-primary.btn-big.ol-rejoin-lobby', { onclick: () => { sfx(ctx, 'click'); if (lgOver) memory.mode = 'league'; this.params = { ...this.params, rejoin: null, again: true, mode: lgOver ? 'league' : pending.mode }; this.start(); } }, '🌐 Ir a la sala de la clase'),
          h('button.btn', { onclick: () => { sfx(ctx, 'click'); ctx.router.go('home', {}, { replace: true }); } }, 'Inicio'))));
  },

  async tryRejoin(pending) {
    const { ctx } = this;
    this.state = 'rejoining'; this.searchToken++;
    this.frame('Volviendo a la partida…', null, h('div.ol-card.ol-connecting', {}, h('div.ol-spinner'), h('p', {}, 'Conectando…')));
    try {
      this.session = await connectOnline(ctx);
      const r = await this.session.rejoin(pending.classCode, pending.room);
      if (!this.alive) return;
      if (!r && (await this.session.pendingStatus(pending.classCode, pending.room)) === 'gone') { this.renderRoomLost(); return; }   // [web]
      if (!r || r.ended) { this.renderRejoinOver(pending); return; }
      const o = getOnline(ctx);
      const rivalUid = r.room.rivalUid;
      const rp = (await r.room.load())?.players || {};
      const rival = rp[rivalUid] || {};
      this.toBattle = true;
      ctx.router.go('onlineBattle', { mode: r.meta.mode, room: r.room, start: { setup: r.setup, meta: r.meta, players: rp, startAt: r.meta.startAt }, initial: r.initial,
        classCode: pending.classCode, me: { nick: o.nick || rp[r.room.uid]?.nick || 'Tú', avatar: rp[r.room.uid]?.avatar || null },
        rival: { uid: rivalUid, nick: rival.nick || pending.rivalNick || 'Rival', avatar: rival.avatar || null, trophies: rival.trophies ?? null, cosmetics: rival.cosmetics || {} }, rejoined: true }, { replace: true });
    } catch (e) {
      if (!this.alive) return;
      this.settleRejoin(false);   // el aviso lo da renderLobbyAfterRejoin (un solo mensaje)
      if (pending.war === true) {   // batalla de guerra: de vuelta a la pestaña Guerra, con lo que pasa con los puntos
        this.backToWar();
        setTimeout(() => { try { ctx.ui.toast?.show(`No se pudo volver (${e?.message || 'sin conexión'}). ${WAR_REJOIN_TEXT.over}`, { icon: '🏳️', type: 'warn', duration: 5000 }); } catch { /* nada */ } }, 300);
        return;
      }
      if (typeof pending.ev === 'string' && pending.ev) { this.backToEvent(`No se pudo volver (${e?.message || 'sin conexión'}): cuenta como derrota en el desafío.`); return; }
      this.renderLobbyAfterRejoin(pending.league === 1 ? `No se pudo volver (${e?.message || 'sin conexión'}): cuenta como derrota en la Liga Online.` : `No se pudo volver (${e?.message || 'sin conexión'}): cuenta como derrota.`);
    }
  },

  /** Batalla de guerra a medias: vuelta a la pestaña Guerra del clan (y se liquida la batalla pendiente cuando se pueda). */
  backToWar() {
    const { ctx } = this;
    try { ctx.clanWar?.settle?.(currentOnlineSession())?.catch?.(() => {}); } catch { /* se liquidará al abrir el clan */ }
    ctx.router.go('clan', { tab: 'war' }, { replace: true });
  },

  renderLobbyAfterRejoin(text) {
    const { ctx } = this;
    ctx.ui.toast?.show(text, { icon: '🏳️', type: 'warn', duration: 4500 });
    this.params = { ...this.params, rejoin: null, again: true };
    this.start();
  },

  /** Línea de la Liga Online de la última partida por liga liquidada («🏆 Liga Online: −10 puntos → Oro (370 pts).»), o null. */
  leagueSettleLine() {
    const r = this.lastSettled?.leagueResult;
    if (!r) return null;
    try { return leagueResultLine(this.ctx.onlineLeague.config(), r); } catch { return null; }
  },

  /** Liquida la partida a medias como derrota (online + copas Online de su modalidad). → cambio de copas Online (≤ 0). */
  settleRejoin(showToast) {
    const { ctx } = this;
    const p = getOnline(ctx).pending;
    if (!p) return 0;
    const mode = p.mode === 'touchdown' ? 'touchdown' : 'classic';
    const before = modeTrophies(ctx, mode);
    // Lo que quedara a medias de la modalidad (las partidas online ya no tocan los trofeos contra la IA).
    try { if (mode === 'touchdown') ctx.touchdown?.settleAbandoned?.({ force: true }); else settleAbandonedBattle(ctx); } catch (e) { console.warn(e); }
    let now = null;
    try { const fb = currentOnlineSession()?.fb; if (fb?.uid) now = fb.serverNow(); } catch { now = null; }
    this.lastSettled = null;
    try { this.lastSettled = settleOnlinePending(ctx, { now }); } catch { clearOnlinePending(ctx); }
    const delta = modeTrophies(ctx, mode) - before;
    // Competitivo Online por liga: derrota en la Liga Online (una sola vez por sala); las copas Online no cambian.
    if (showToast && p.league === 1 && p.war !== true && !(typeof p.ev === 'string' && p.ev)) {
      const line = this.leagueSettleLine();
      ctx.ui.toast?.show(`${LEAGUE_TEXT.abandoned}${line ? ` ${line}` : ''}`, { icon: '🏳️', type: 'warn', duration: 5000 });
      return 0;
    }
    if (showToast && typeof p.ev === 'string' && p.ev) { ctx.ui.toast?.show(ctx.eventChallenge?.messages?.abandoned || 'Saliste del desafío antes de terminar: cuenta como derrota.', { icon: '🏳️', type: 'warn', duration: 4500 }); return delta; }
    if (showToast && p.war === true) { ctx.ui.toast?.show(`Batalla de guerra abandonada. ${WAR_REJOIN_TEXT.over}`, { icon: '🏳️', type: 'warn', duration: 4500 }); return delta; }
    if (showToast) ctx.ui.toast?.show(`Partida online abandonada: cuenta como derrota${delta ? ` (${delta} copas Online)` : ''}.`, { icon: '🏳️', type: 'warn', duration: 4000 });
    return delta;
  },
};
