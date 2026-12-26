// TriviGalaxia — utilidades comunes de las pantallas SOCIALES (perfil, estadísticas, clasificaciones, amigos).
//
//   import { titleName, leagueName, playerAvatar, achievementIcon, loadPacks, failState, friendActions } from '/js/views/perfil/social.js';
//
// Nada de aquí calcula premios: las acciones de amistad usan la respuesta del servidor (rewards/wallet) y
// después `ctx.session.refresh()`.

import { h } from '/js/core/dom.js';
import { LEAGUES } from '/shared/constants.js';
import { findItem } from '/shared/catalog.js';
import { Button, EmptyState, toast, showRewards, rewardsEmpty } from '/js/ui/index.js';
import { avatarEl, hasIcon, icon } from '/js/art/index.js';
import { ladderIcon } from '/js/art/escalera.js';

/* ------------------------------------------------------------------ */
/* Textos                                                              */
/* ------------------------------------------------------------------ */

/** Nombre visible del título equipado («Aprendiz espacial»). */
export const titleName = (id) => findItem('title', id)?.name ?? 'Aprendiz espacial';

/** Definición de liga por id (cae en la primera si no existe). */
export const leagueOf = (id) => LEAGUES.find((l) => l.id === id) ?? LEAGUES[0];
export const leagueName = (id) => `Liga ${leagueOf(id).name}`;

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/** "2026-12" → «diciembre de 2026». */
export function monthLabel(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(ym ?? '');
  return m ? `${MESES[Number(m[2]) - 1] ?? ''} de ${m[1]}` : '';
}

/** "2026-12-20" → { date (UTC a mediodía), dayNum, letter, weekday, short: '20 dic', long: 'domingo 20 de diciembre' }. */
export function dayParts(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const wd = date.getUTCDay();
  return {
    date, dayNum: Number(m[3]), letter: DIAS_LETRA[wd], weekday: DIAS[wd],
    short: `${Number(m[3])} ${MESES_CORTOS[Number(m[2]) - 1]}`,
    long: `${DIAS[wd]} ${Number(m[3])} de ${MESES[Number(m[2]) - 1]}`,
  };
}

/** Suma (o resta) días a un día de juego "YYYY-MM-DD". */
export function shiftDay(day, delta) {
  const p = dayParts(day);
  if (!p) return day;
  const d = new Date(p.date.getTime() + delta * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** Milisegundos → «3 h 12 min», «2 días», «45 min». */
export function fmtCountdown(ms) {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min >= 2880) return `${Math.round(min / 1440)} días`;
  if (min >= 1440) return `1 día y ${Math.floor((min - 1440) / 60)} h`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  return `${Math.max(1, min)} min`;
}

/** Tiempo medio de respuesta en ms → «4,2 s». */
export function fmtSeconds(ms) {
  if (!ms) return '0 s';
  const s = ms / 1000;
  return `${(s < 10 ? Math.round(s * 10) / 10 : Math.round(s)).toLocaleString('es-ES')} s`;
}

/* ------------------------------------------------------------------ */
/* Arte                                                                */
/* ------------------------------------------------------------------ */

/** Avatar (con su marco) de un perfil público `{ username, equipped }`. `size` en px o null (lo dimensiona el CSS). */
export function playerAvatar(p, size = 48, opts = {}) {
  return avatarEl(p?.equipped?.avatar ?? 'lumi', { size, frame: p?.equipped?.frame ?? null, ...opts });
}

// Icono del arte para cada logro (los emojis de los datos no se pintan: cambian en cada dispositivo).
const ACH_ICONS = {
  'primer-acierto': 'check', 'aciertos-100': 'check', 'aciertos-500': 'cerebro', 'respuestas-250': 'editar', 'dificiles-25': 'fuego',
  'combo-5': 'rayo', 'combo-10': 'rayo', 'combo-15': 'rayo', 'rapido-10': 'cronometro', 'rapido-50': 'cronometro',
  'perfecta-1': 'estrella', 'perfectas-5': 'estrella', 'partidas-10': 'jugar',
  'primer-nivel': 'bandera', 'niveles-20': 'aventura', 'estrellas-30': 'estrella', 'niveles-perfectos-5': 'estrella',
  'primer-jefe': 'escudo', 'aventura-5-jefes': 'escudo', 'aventura-completa': 'corona',
  'supervivencia-10': 'corazon', 'contrarreloj-10': 'reloj', 'reto-diario-1': 'calendario', 'reto-perfecto': 'calendario',
  'repaso-1': 'cerebro', 'repaso-limpio-10': 'cerebro',
  'primera-batalla': 'online', 'batallas-10': 'online', 'victorias-online-1': 'trofeo',
  'primer-planeta': 'planeta', 'planetas-10': 'planeta', 'coleccion-15': 'mochila', 'cofres-1': 'cofre-madera', 'primera-compra': 'tienda', 'ruleta-1': 'ruleta',
  'racha-3-dias': 'calendario', 'racha-7-dias': 'calendario', 'racha-30-dias': 'calendario', 'nivel-5': 'aventura', 'nivel-50': 'corona',
  'misiones-5': 'misiones', 'dia-completo-1': 'misiones', 'recompensas-7': 'regalo', 'primer-amigo': 'amigos', 'amigos-5': 'amigos',
};
const ACH_PREFIX = [['liga-', 'trofeo'], ['racha-', 'calendario'], ['combo-', 'rayo'], ['aventura-', 'aventura'], ['niveles-', 'aventura'], ['amigo', 'amigos'], ['reto-', 'calendario'], ['repaso-', 'cerebro'], ['escalera-', 'flecha-arriba']];
// La pantalla de Logros tiene su propia tabla de iconos: si está, se usa esa para que un logro se vea igual en
// todas partes; la de aquí queda de respaldo.
let logros = null;
/** Promesa (nunca falla) que se resuelve cuando la tabla de iconos de Logros está cargada, si existe. */
export const achievementIconsReady = import('/js/views/logros/iconos.js')
  .then((m) => { if (typeof m.iconoLogro === 'function') logros = m; })
  .catch(() => {});
/** Nombre de icono del arte para un logro `{ id, category? }`. */
export function achievementIcon(a) {
  const id = a?.id ?? '';
  let name = null;
  try { name = logros?.iconoLogro(id, a?.category); } catch { /* respaldo */ }
  if (!name || name === 'logros') name = ACH_ICONS[id] ?? ACH_PREFIX.find(([p]) => id.startsWith(p))?.[1] ?? 'logros';
  return hasIcon(name) ? name : 'logros';
}
/** Nivel de la insignia para `badgeEl`: 'bronce' | 'plata' | 'oro' | null (logro de un solo nivel). */
export const achievementTier = (a) => (['bronce', 'plata', 'oro'].includes(a?.tierName) ? a.tierName : null);

// Icono del arte para cada modo de juego (los `icon` de constants.js son emojis de referencia).
export const MODE_ICONS = {
  classic: 'rayo', timeattack: 'cronometro', survival: 'corazon', ladder: 'flecha-arriba', adventure: 'aventura', daily: 'calendario', review: 'cerebro',
  quick: 'online', private: 'sala', class: 'clase', tournament: 'bandera',
};
/** El dibujo de un modo: el suyo propio si lo tiene (la Escalera estelar) o su icono de siempre. `opts` = los de `icon()`. */
export const modeIconEl = (mode, opts = {}) => (mode === 'ladder' ? ladderIcon(opts) : icon(MODE_ICONS[mode] ?? 'jugar', opts));

/* ------------------------------------------------------------------ */
/* Datos                                                               */
/* ------------------------------------------------------------------ */

let packsPromise = null;
/** Planetas por id (`GET /api/packs`, una vez por sesión de página): hace falta para dibujarlos (`planetEl`). */
export function loadPacks(ctx) {
  if (!packsPromise) {
    packsPromise = ctx.api.get('/packs')
      .then((r) => new Map((r.packs ?? []).map((p) => [p.id, p])))
      .catch((e) => { packsPromise = null; throw e; });
  }
  return packsPromise;
}

/* ------------------------------------------------------------------ */
/* Estados                                                             */
/* ------------------------------------------------------------------ */

/** Estado de error amable con «Reintentar». `e` es el error de la API. */
export function failState(ctx, e, retry, o = {}) {
  const net = e?.isNetwork;
  return EmptyState({
    kind: net ? 'conexion' : 'error', size: o.size ?? 180,
    title: o.title ?? (net ? 'No hay conexión' : 'No hemos podido cargarlo'),
    text: o.text ?? (net ? 'Comprueba el wifi y vuelve a probar.' : 'Algo ha salido raro. Prueba otra vez en un momento.'),
    action: Button({ label: 'Reintentar', icon: 'recargar', onClick: retry }),
  });
}

/* ------------------------------------------------------------------ */
/* Acciones de amistad (docs/API.md §14)                               */
/* ------------------------------------------------------------------ */

const walletOf = (ctx) => ({ xp: ctx.session.me?.xp ?? 0, coins: ctx.session.me?.coins ?? 0, gems: ctx.session.me?.gems ?? 0 });

async function celebrate(ctx, res, before, name) {
  if (res?.rewards && !rewardsEmpty(res.rewards)) {
    await showRewards(res.rewards, { before, title: '¡Nuevo amigo!', render: logros?.insigniaLogro ? { achievement: logros.insigniaLogro } : undefined });
  } else {
    ctx.particles.confetti({ count: 50 });
    toast.success(`¡${name} y tú ya sois amigos!`, { id: 'amistad', icon: 'amigos' });
  }
  await ctx.session.refresh();
}

/**
 * Acciones de amistad con sus avisos. Todas devuelven `{ ok, status?, error? }` y nunca lanzan:
 * si falla, enseñan el mensaje del servidor (apto para un niño) en un aviso.
 *   const amistad = friendActions(ctx);
 *   const r = await amistad.request(user);   // r.status: 'pending' | 'accepted'
 */
export function friendActions(ctx) {
  const run = async (fn) => {
    try { return { ok: true, ...(await fn()) }; } catch (e) {
      if (e?.name === 'AbortError') return { ok: false, error: e };
      if (!ctx.api.is(e, 'unauthorized')) toast.error(ctx.api.messageOf(e), { id: 'amistad-error' });
      return { ok: false, error: e };
    }
  };
  return {
    /** Enviar solicitud (si el otro ya me la había enviado, el servidor la acepta en el acto). */
    request: (user) => run(async () => {
      const before = walletOf(ctx);
      const res = await ctx.api.post('/friends/requests', { username: user.username });
      if (res.status === 'accepted') await celebrate(ctx, res, before, user.username);
      else toast.success(`¡Solicitud enviada a ${user.username}!`, { id: 'amistad', icon: 'amigos' });
      return { status: res.status, user: res.user };
    }),
    accept: (user) => run(async () => {
      const before = walletOf(ctx);
      const res = await ctx.api.post(`/friends/requests/${user.id}/accept`);
      await celebrate(ctx, res, before, user.username);
      return { status: res.status, user: res.user };
    }),
    reject: (user) => run(async () => {
      const res = await ctx.api.post(`/friends/requests/${user.id}/reject`);
      toast('Solicitud rechazada.', { type: 'info', id: 'amistad', icon: 'info' });
      ctx.session.refresh();
      return { status: res.status };
    }),
    cancel: (user) => run(async () => {
      const res = await ctx.api.del(`/friends/requests/${user.id}`);
      toast('Solicitud cancelada.', { type: 'info', id: 'amistad', icon: 'info' });
      return { status: res.status };
    }),
    remove: (user) => run(async () => {
      const res = await ctx.api.del(`/friends/${user.id}`);
      toast(`${user.username} ya no está en tu lista de amigos.`, { type: 'info', id: 'amistad', icon: 'info' });
      return { status: res.status };
    }),
  };
}

/** Chip de estado de conexión: solo si el servidor lo da (`true`/`false`); `null` → nada. `cls` = clase base de la vista. */
export function onlineChip(online, cls) {
  if (online !== true && online !== false) return null;
  return h('span', { class: [cls, online ? 'is-on' : 'is-off'] }, h('i', { aria: { hidden: 'true' } }), online ? 'En línea' : 'Sin conexión');
}
