// MENÚ ONLINE ORDENADO (design/online_menu/SPEC.md §2-§3): tres secciones grandes que siempre están en el mismo sitio,
// «⚔️ Jugar · 🎁 Premios · 🛡️ Clan». Solo INTERFAZ: aquí no hay red, ni reglas, ni copas, ni guardado.
//  - HUB_TEXT                         textos cortos de la barra, los pasos, Premios, «❓» y «Mi clase» (puros)
//  - onlinePrizeCount(ctx)            premios Online por reclamar: Caminos Online + Camino 2 vs 2 + Liga (puro, a prueba de fallos)
//  - hubPlan(state)                   ¿sale la barra en este estado de la pantalla? (puro, también para las pruebas)
//  - hubBar(ctx, o)                   barra (abajo en vertical; riel a la izquierda en horizontal y escritorio)
//  - mountHub(root, page, bar)        pone la página y la barra en la pantalla (la página se desplaza por dentro)
//  - openHowItWorks(ctx, title, parts) ventana «❓ ¿Cómo funciona?» (los textos de siempre, palabra por palabra)
//  - openMyClass(ctx, info, o)        ventana «🏫 Mi clase» (clase, código, apodo, privacidad y cambiar de clase / Mi cuenta)
// La sección elegida NO se guarda en la partida: es estado de la pantalla (y el parámetro `tab` de la ruta online).
// Nunca append(null): los hijos opcionales pasan por h(), que los descarta; ningún texto puede decir «null»/«undefined».
import { h } from './dom.js';

const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* sin audio */ } };
const num = (fn) => { try { const n = Number(fn()); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; } catch { return 0; } };
const txt = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** Textos fijos del menú Online (puros; también para las pruebas). Emoji ya presentes en el juego. */
export const HUB_TEXT = {
  play: '⚔️ Jugar', prizes: '🎁 Premios', clan: '🛡️ Clan',
  playIcon: '⚔️', playLabel: 'Jugar', prizesIcon: '🎁', prizesLabel: 'Premios', clanIcon: '🛡️', clanLabel: 'Clan',
  playAria: 'Jugar Online',
  prizesAria: (n) => (n > 0 ? `Premios Online: ${n} por reclamar` : 'Premios Online'),
  clanAria: 'Clan: tu equipo de la clase',
  title: 'Online',
  sub: (label, code) => [txt(label) ? `Clase ${txt(label)}` : '', txt(code) ? `Código ${txt(code)}` : ''].filter(Boolean).join(' · '),
  myClassAria: 'Mi clase: código, apodo y cambiar de clase',
  step1: '1 · ¿A qué jugamos?',
  step2: '2 · ¿Con quién?',
  help: '❓ ¿Cómo funciona?', helpShort: '❓',
  rankedSub: 'Con trofeos: ganas o pierdes copas',
  matesLead: '👥 O reta a alguien de tu clase', matesDuoLead: '👥 O invita a alguien de tu clase',
  mates: (n) => `👥 O reta a alguien de tu clase (${n})`,
  matesDuo: (n) => `👥 O invita a alguien de tu clase (${n})`,
  prizesTitle: '🎁 Tus premios',
  roadClassic: '🛣️ Camino Clásico', roadTouchdown: '🛣️ Camino Touchdown', roadDuo: '👫 Camino 2 vs 2', league: '🏆 Premios de la Liga',
  onlineTrophies: (n) => `🏆 ${n} copas Online`,
  duoTrophies: (n) => `🏆 ${n} copas 2 vs 2`,
  myGames: '📊 Mis partidas',
  myClassTitle: '🏫 Mi clase',
  privacy: '🔒 Tu clase solo ve tu apodo y tu avatar.',
  changeClass: 'Cambiar de clase', toAccount: '☁️ Ir a Mi cuenta', close: 'Cerrar',
  mode: {
    classic: 'Derriba las torres', touchdown: 'Lleva tus tropas a la zona rival', league: 'Liga de tu clase', duo: 'Con un compañero',
  },
  kind: {
    // Las mismas frases que antes iban en viñetas aparte (ahora dentro de cada botón).
    ranked: 'Se ganan y se pierden copas Online',
    friendly: 'Para divertiros. No se ganan ni se pierden trofeos',
    lgRanked: 'Cuenta para la Liga Online',
    lgFriendly: 'Mismas reglas, no cuenta',
  },
};

/**
 * Premios Online por reclamar: Caminos Online (Clásico + Touchdown) + Camino 2 vs 2 (si existe el modo) + Liga Online (si
 * existe). Es lo que cuenta la insignia de «🎁 Premios» y la de la ronda «Online» del Inicio. Nunca lanza. → número ≥ 0
 */
export function onlinePrizeCount(ctx) {
  const road = num(() => ctx?.onlineRoad?.claimableCount?.());
  const duo = num(() => (ctx?.duo?.enabled?.() ? ctx.duo.claimableCount() : 0));
  const league = num(() => (ctx?.onlineLeague?.enabled?.() ? ctx.onlineLeague.claimableCount() : 0));
  return road + duo + league;
}

/** Estados de las pantallas Online y Clan en los que sale la barra de secciones (SPEC §2). Puro. */
const HUB_STATES = { online: new Set(['lobby']), clan: new Set(['noclan', 'clan']) };
export function hubPlan(screen, state) { return !!HUB_STATES[screen]?.has(state); }

/**
 * Barra de secciones. o = { active: 'play'|'prizes'|'clan', prizes (número), clan: { count, dot } | null (sin clanes),
 * onPlay(), onPrizes(), onClan() }. La sección activa también se puede tocar (vuelve arriba): nunca un botón muerto.
 */
export function hubBar(ctx, { active = 'play', prizes = 0, clan = null, onPlay = null, onPrizes = null, onClan = null } = {}) {
  const item = (id, icon, label, aria, onTap, badge = 0, dot = false) => h(`button.ol-hub-btn${active === id ? '.on' : ''}`, {
    type: 'button', dataset: { hub: id }, 'aria-label': aria, 'aria-current': active === id ? 'page' : null,
    onclick: () => { sfx(ctx, active === id ? 'click' : 'tap'); onTap?.(); } },
  h('span.ol-hub-icon', { 'aria-hidden': 'true' }, icon), h('span.ol-hub-label', {}, label),
  badge > 0 ? h('span.badge.badge-red.ol-hub-badge', { 'aria-hidden': 'true' }, String(badge)) : dot ? h('span.notification-dot.is-empty.ol-hub-dot', { 'aria-hidden': 'true' }) : null);
  const n = Math.max(0, Math.floor(Number(prizes) || 0));
  return h('nav.ol-hub', { 'aria-label': 'Secciones de Online' },
    item('play', HUB_TEXT.playIcon, HUB_TEXT.playLabel, HUB_TEXT.playAria, onPlay),
    item('prizes', HUB_TEXT.prizesIcon, HUB_TEXT.prizesLabel, HUB_TEXT.prizesAria(n), onPrizes, n),
    clan ? item('clan', HUB_TEXT.clanIcon, HUB_TEXT.clanLabel, HUB_TEXT.clanAria, onClan, num(() => clan.count), !!clan.dot) : null);
}

/** Pone la página y la barra en la pantalla: la pantalla deja de desplazarse y lo hace la página (la barra queda fija). */
export function mountHub(root, page, bar) {
  root.classList.add('ol-hub-on');
  page.classList.add('is-hub');
  root.append(page, bar);
  return page;
}
/** Quita el modo «con barra» (estados sin barra: buscar, retar, formularios…). */
export function unmountHub(root) { root?.classList?.remove('ol-hub-on'); }

/**
 * Ventana «❓ ¿Cómo funciona?». parts = textos (o nodos) en orden; los vacíos no salen. actions extra opcionales (p. ej. el
 * enlace al Competitivo contra la IA). Siempre tiene «Entendido».
 */
export function openHowItWorks(ctx, { title = HUB_TEXT.help, parts = [], extra = null } = {}) {
  const body = h('div.ol-help-body', {}, parts.filter((p) => p != null && p !== '' && p !== false).map((p) => (typeof p === 'string' ? h('p.ol-help-line', {}, p) : p)), extra);
  return ctx.ui.modal.open({ title, content: body, className: 'ol-help-modal', actions: [{ label: 'Entendido', primary: true, className: 'ol-help-ok' }] });
}

/**
 * Ventana «🏫 Mi clase»: lo que antes era la barra de la clase. info = { label, code, nick, account (bool) }.
 * o.onChange(): «Cambiar de clase» (sin cuenta) o «☁️ Ir a Mi cuenta» (con cuenta): la misma acción de siempre.
 */
export function openMyClass(ctx, { label = '', code = '', nick = '', account = false } = {}, { onChange = null } = {}) {
  const body = h('div.ol-myclass-body', {},
    txt(label) ? h('p.ol-myclass-line', {}, 'Clase: ', h('b', {}, txt(label))) : null,
    h('p.ol-myclass-line', {}, 'Código: ', h('b.ol-classcode', {}, txt(code) || '—')),
    h('p.ol-myclass-line', {}, 'Tu apodo: ', h('b', {}, txt(nick) || '—')),
    h('p.ol-dim.ol-privacy', {}, HUB_TEXT.privacy));
  return ctx.ui.modal.open({ title: HUB_TEXT.myClassTitle, content: body, className: 'ol-myclass-modal',
    actions: [
      ...(onChange ? [{ label: account ? HUB_TEXT.toAccount : HUB_TEXT.changeClass, className: 'ol-change', value: 'change' }] : []),
      { label: HUB_TEXT.close, primary: true, value: 'close' }],
    onClose: (v) => { if (v === 'change') onChange?.(); } });
}
