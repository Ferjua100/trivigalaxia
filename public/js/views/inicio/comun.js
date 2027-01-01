// TriviGalaxia — ayudas comunes del bucle diario (inicio, recompensa diaria, ruleta, misiones y cofres).
//
//   import { missionIcon, fmtLeft, fmtClock, Countdown, snapshot, applyWallet, installNavBadges, loadError, CHEST_ICON } from './inicio/comun.js';
//
// Nada de esto calcula premios: solo pinta lo que dice el servidor (iconos, cuentas atrás, saldos).

import { h, fmtNumber, plural } from '/js/core/dom.js';
import { store } from '/js/core/store.js';
import { currentGame } from '/js/core/games.js';
import { chrome } from '/js/ui/chrome.js';
import { Button, EmptyState, toast } from '/js/ui/index.js';
import { POWERUPS, CHESTS } from '/shared/constants.js';

/* ---------- nombres e iconos (el servidor manda emojis de referencia: aquí se cambian por el arte) ---------- */
export const CHEST_ICON = { wood: 'cofre-madera', silver: 'cofre-plata', gold: 'cofre-oro' };
export const CHEST_ORDER = ['wood', 'silver', 'gold'];
export const chestName = (type) => CHESTS[type]?.name ?? 'Cofre';
export const powerupName = (id) => POWERUPS[id]?.name ?? 'Comodín';
/** Solo la palabra en singular o plural (sin el número; `plural()` de dom.js lo incluye). */
export const pl = (n, one, many) => (Math.abs(n) === 1 ? one : many);
export const KIND_NAMES = { avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título' };

const MISSION_ICONS = [
  // Multiplica Birds (antes que los de siempre, que comparten alguna palabra)
  ['birds-bien', 'check'], ['birds-seguidas', 'fuego'], ['birds-tabla', 'cerebro'], ['birds-enemigos', 'escudo'], ['birds-niveles', 'bandera'], ['birds-redondo', 'estrella'], ['birds-pajaros', 'jugar'],
  ['birds-jefes', 'trofeo'], ['birds-objetos', 'buscar'],
  ['aciertos', 'check'], ['partidas', 'jugar'], ['puntos', 'estrella'], ['combo', 'fuego'], ['rapidas', 'rayo'],
  ['perfecta', 'corona'], ['planetas', 'planeta'], ['reto', 'calendario'], ['campana', 'bandera'], ['estrellas', 'estrella'],
  ['supervivencia', 'corazon'], ['contrarreloj', 'cronometro'], ['escalera', 'flecha-arriba'], ['repaso', 'cerebro'], ['online', 'online'], ['dias', 'calendario'],
  // crucigramas
  ['hechos', 'crucigrama'], ['filas', 'editar'], ['secreta', 'candado-abierto'], ['diario', 'calendario'],
];
/** Icono del arte para una misión (por su id: `d-combo-5`, `w-online-3`...). */
export function missionIcon(mission) {
  const id = String(mission?.id ?? '');
  for (const [key, icon] of MISSION_ICONS) if (id.includes(`-${key}`)) return icon;
  return 'misiones';
}

/* ---------- tiempo ---------- */
/** «6 h 12 min», «12 min», «45 s» (para notas pequeñas). */
export function fmtLeft(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60);
  if (hh >= 24) { const d = Math.floor(hh / 24); return `${plural(d, 'día', 'días')}${hh % 24 ? ` ${hh % 24} h` : ''}`; }
  if (hh > 0) return `${hh} h ${mm} min`;
  if (mm > 0) return `${mm} min`;
  return `${s} s`;
}
/** «06:12:45» (reloj grande). Con días: «2 d 06:12:45». */
export function fmtClock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(s / 86400);
  const p = (n) => String(n).padStart(2, '0');
  const base = `${p(Math.floor((s % 86400) / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  return d > 0 ? `${d} d ${base}` : base;
}

/**
 * Cuenta atrás viva. `ms` = lo que falta según el servidor en el momento de crearla.
 * o: { format = fmtLeft, onEnd(), class, label (texto accesible) } · Propiedad `left` (ms que faltan).
 * Se actualiza cada segundo y se para sola al salir de la vista.
 */
export function Countdown(ctx, ms, o = {}) {
  const endsAt = performance.now() + Math.max(0, ms ?? 0);
  const format = o.format ?? fmtLeft;
  const el = h('span', { class: ['t-num', o.class], aria: { hidden: o.label ? 'true' : undefined } }, format(ms ?? 0));
  let ended = false;
  const tick = () => {
    const left = endsAt - performance.now();
    const txt = format(left);
    if (el.textContent !== txt) el.textContent = txt;
    if (left <= 0 && !ended) { ended = true; o.onEnd?.(); }
  };
  ctx.interval(tick, 1000);
  ctx.on(document, 'visibilitychange', () => { if (!document.hidden) tick(); });
  Object.defineProperty(el, 'left', { get: () => Math.max(0, endsAt - performance.now()) });
  return el;
}

/* ---------- saldos ---------- */
/** Totales ANTES de una acción con premio (para `showRewards({ before })`). */
export const snapshot = (me) => ({ xp: me?.xp ?? 0, coins: me?.coins ?? 0, gems: me?.gems ?? 0 });

/** Aplica al momento el `wallet` de una respuesta del servidor (la barra superior se repinta sola). */
export function applyWallet(ctx, wallet) {
  if (!wallet || !ctx.session.me) return;
  const { coins, gems, xp, trophies } = wallet;
  ctx.session.patch({ coins, gems, xp, ...(trophies != null ? { trophies } : {}) });
}

/** ¿El premio trae algo más que monedas y XP? (entonces merece la secuencia completa de `showRewards`) */
export function isBigReward(r) {
  if (!r) return false;
  return r.gems > 0 || r.levelUps?.length > 0 || r.chests?.length > 0 || r.items?.length > 0 || r.packs?.length > 0 || r.achievements?.length > 0
    || Object.values(r.powerups ?? {}).some((n) => n > 0) || Object.values(r.helps ?? {}).some((n) => n > 0);
}

/** Frase corta con lo que da un día del calendario: «100 monedas + 50/50». */
export function dayRewardText(d) {
  const parts = [];
  if (d.coins > 0) parts.push(plural(d.coins, 'moneda', 'monedas'));
  if (d.gems > 0) parts.push(plural(d.gems, 'gema', 'gemas'));
  if (d.powerup) parts.push(`comodín ${powerupName(d.powerup)}`);
  if (d.chest) parts.push(chestName(d.chest).toLowerCase());
  return parts.join(' + ');
}

/* ---------- avisos en la navegación ---------- */
let badgesOn = false;
/** Mantiene los globos de la navegación principal al día con `notices` de GET /api/me (una sola vez por sesión de página). */
export function installNavBadges() {
  if (badgesOn) return;
  badgesOn = true;
  const paint = () => {
    if (!store.get('me') || !chrome.visible) return;
    const n = store.get('meta')?.notices ?? {};
    try {
      const profe = store.get('me').isTeacher ? (Number(n.messageAlerts?.n) || 0) + (Number(n.messageAlerts?.waiting) || 0) : 0;       // mensajes de sus clases por revisar, y alumnos que esperan su visto bueno
      chrome.nav.setBadge('perfil', Number(n.achievements) || 0);
      // globo rojo de los deberes: en todos los juegos menos Multiplication Royale, que en su inicio es el juego entero. Con más de 9, «9+»
      const deberes = store.get('me').isTeacher ? 0 : Number(n.homeworkPending) || 0, start = (sum) => chrome.nav.setBadge('inicio', deberes && sum + deberes > 9 ? '9+' : sum + deberes);
      if (currentGame().id === 'crosswords') {
        // en su inicio están los envíos y «Tus premios»; a los amigos se va desde el perfil; el del día tiene su pestaña
        start((Number(n.missions) || 0) + (Number(n.chests) || 0) + (n.dailyReward ? 1 : 0) + (Number(n.crosswords?.sends) || 0) + profe);
        chrome.nav.setBadge('diario', n.crosswords?.daily && n.crosswords.daily !== 'done' ? 1 : 0);
        chrome.nav.setBadge('perfil', (Number(n.achievements) || 0) + (Number(n.friendRequests) || 0));
        return;
      }
      chrome.nav.setBadge('online', Number(n.friendRequests) || 0);
      // viniendo del mapa, cada aviso en el sitio donde se recoge; lo de jugar ya lo dice «Hoy»
      if (currentGame().home === '/juegos') { start(0); chrome.nav.setBadge('tienda', Number(n.chests) || 0); return; }
      if (currentGame().id === 'torres') { chrome.nav.setBadge('inicio', 0); return; }
      if (currentGame().id === 'classics') {
        // la ruleta está en el inicio del Trivial: aquí un punto rojo no llevaría a ninguna parte
        start((Number(n.missions) || 0) + (Number(n.chests) || 0) + (n.dailyReward ? 1 : 0) + profe);
        return;
      }
      start((Number(n.missions) || 0) + (Number(n.chests) || 0) + (n.dailyReward ? 1 : 0) + (n.wheel ? 1 : 0) + profe);
    } catch { /* el cromo aún no está */ }
  };
  store.subscribe('meta', paint, { immediate: true });
  store.subscribe('route', () => setTimeout(paint, 0));
}

/* ---------- doble clic ---------- */
/**
 * Tapa la pantalla un instante con una lámina invisible: al cerrar un modal con doble clic, el segundo clic ya no
 * «atraviesa» y pulsa lo que hubiera debajo (una tarjeta de modo, un botón de recoger...).
 */
export function clickShield(ms = 450) {
  // por encima de la app y su navegación, por debajo de modales y recompensas (que siguen respondiendo)
  const el = h('div', { aria: { hidden: 'true' }, style: { position: 'fixed', inset: '0', zIndex: '105', background: 'transparent' } });
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
/**
 * Protege la página mientras un modal está abierto y un instante después de cerrarse: el modal del sistema deja pasar los
 * clics durante su animación de salida, y un doble clic en «¡Vale!» acababa pulsando lo de debajo.
 */
export function guardModal(m) {
  const guard = () => clickShield(650);
  document.addEventListener('click', guard, true);
  Promise.resolve(m.closed).finally(() => { clickShield(300); document.removeEventListener('click', guard, true); });
  return m;
}

/* ---------- estados de carga con error ---------- */
/** Estado «no hemos podido cargar» con «Reintentar». `retry` puede ser async. */
export function loadError(ctx, err, retry, o = {}) {
  const net = err?.isNetwork;
  return EmptyState({
    kind: net ? 'conexion' : 'error', size: o.size ?? 170, class: o.class,
    title: o.title ?? (net ? '¡Ups! No hay conexión' : 'No hemos podido cargarlo'),
    text: o.text ?? (net ? 'Comprueba el wifi y vuelve a intentarlo.' : ctx.api.messageOf(err)),
    action: Button({ label: 'Reintentar', icon: 'recargar', onClick: retry, attrs: { 'data-autofocus': '' } }),
  });
}
/** Versión pequeña (para un panel lateral): una línea y un botón. */
export function loadErrorSmall(ctx, err, retry) {
  return h('div.tg-load-err', { role: 'alert' },
    h('span', err?.isNetwork ? 'Sin conexión. ' : 'No se ha podido cargar. '),
    Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', variant: 'secondary', onClick: retry }));
}

/** Aviso de error de una acción (reclamar, girar, abrir). Devuelve true si era «ya estaba hecho» (409). */
export function actionError(ctx, err) {
  if (err?.name === 'AbortError') return false;
  const conflict = ctx.api.is(err, 'conflict') || ctx.api.is(err, 'not_found');
  if (ctx.api.is(err, 'unauthorized')) return false;        // la app ya avisa y vuelve a la portada
  if (conflict) toast(ctx.api.messageOf(err), { type: 'info', id: 'accion' });
  else toast.error(err?.isNetwork ? 'No hay conexión. Inténtalo otra vez en un momento.' : ctx.api.messageOf(err), { id: 'accion' });
  return conflict;
}
