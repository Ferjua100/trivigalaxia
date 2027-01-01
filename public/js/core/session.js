// TriviGalaxia — sesión del jugador: carga «me» desde el servidor, lo deja en el almacén y
// aplica lo que cuelga de él (tema equipado y ajustes de la cuenta).
//
//   import { session } from '/js/core/session.js';
//   await session.load();                  // GET /api/me → store.me (o null si es invitado)
//   session.setMe(res.user);               // tras registrarse / entrar (la respuesta trae `user`)
//   await session.refresh();               // tras cualquier acción que cambie monedas, XP, equipados...
//   session.patch({ coins: 320 });         // retoque local inmediato (optimista)
//   await session.saveSettings();          // sube los ajustes locales a la cuenta (PATCH /api/me/settings)
//   await session.logout();                // POST /api/auth/logout y vuelta a la portada
//   session.levelNews                      // la novedad del Camino de niveles pendiente de enseñar (o null)
//   session.levelNewsSeen();               // ya se ha enseñado: POST /api/me/level-news/seen y fuera de store.meta
//
// store.me    → el jugador tal cual lo da el servidor (docs/API.md, GET /api/me → user): { id, username, grade, coins, gems, xp,
//               level, xpInLevel, xpToNext, trophies, bestTrophies, league, equipped: { avatar, frame, theme, title }, streak, stars,
//               ownedPacks, powerups, settings, flags, permissions, isAdmin, isTeacher } o null (invitado).
// store.meta  → lo demás que devuelve GET /api/me: { notices: { chests, ..., levelNews }, newDay, day, week, nextDayInMs, serverTime,
//               control: { packsOff, modesOff, difficultiesOff } } (lo apagado por el profe; se lee con core/control.js)
//
// SIN SERVIDOR (desarrollo con tools/dev-static.mjs): session.devMock(true) guarda un jugador de mentira
// en localStorage que se usa SOLO si no hay servidor de verdad (/api/me falla por red, `no_server` o lo sirve dev-static). session.devMock(false) lo quita.

import { store } from './store.js';
import { api } from './api.js';
import { ws } from './ws.js';
import { settings } from './settings.js';
import { keepVisit } from './visits.js';
import { applyTheme } from './theme.js';
import { setGuide } from '../art/guias/index.js';
import { loadLines } from '../art/guias/frases/index.js';
import { levelFromXp } from '/shared/constants.js';
import { DEFAULT_EQUIPPED } from '/shared/catalog.js';

const MOCK_KEY = 'tg:dev:mock-me';
// Lo que queda por mandar de las partidas guardadas (core/partida-guardada.js), de cada juego que las tiene. De Birds, además, los resultados sin cobrar (core/birds-cuenta.js)
const GUARDADAS = [
  { claves: ['tg:birds:pendiente', 'tg:birds:partidas'], cargar: () => import('./birds-partida.js') },
  { claves: ['tg:royale:pendiente'], cargar: () => import('./royale-partida.js') },
];

// Misma forma que `user` en GET /api/me (docs/API.md), para que las vistas hechas contra el simulacro valgan con el servidor.
const MOCK_ME = {
  id: 0, username: 'Astro_Dev', grade: 4, coins: 1250, gems: 18, xp: 2360, trophies: 420, bestTrophies: 480, league: 'plata',
  equipped: { ...DEFAULT_EQUIPPED },
  streak: { current: 9, best: 9, lastDay: null, shieldAvailable: true }, stars: 14,
  ownedPacks: ['mates', 'lengua', 'naturaleza', 'cultura'],
  powerups: { fifty: 2, freeze: 2, double: 0, shield: 1, skip: 0 },
  settings: {}, flags: { tutorialDone: true },
  permissions: { online: 'all', breakMinutes: 0 },
  isAdmin: false, isTeacher: false, createdAt: '2026-01-01T00:00:00.000Z', mock: true,
};

function decorate(user) {
  if (!user) return null;
  const lv = levelFromXp(user.xp ?? 0);
  return { ...user, equipped: { ...DEFAULT_EQUIPPED, ...(user.equipped ?? {}) }, level: lv.level, xpInLevel: lv.xpInLevel ?? lv.into ?? 0, xpToNext: lv.xpToNext ?? lv.needed ?? 0 };
}

let lastTheme = null;
let lastSettingsJson = null;
function applyMe(me) {
  const theme = me?.equipped?.theme ?? 'galaxia';
  if (theme !== lastTheme) { lastTheme = theme; applyTheme(theme); }
  setGuide(me?.equipped?.guide); loadLines();        // sin sesión (tabletas compartidas) o con un servidor que no los conoce, Lumi
  if (me?.settings && Object.keys(me.settings).length) {
    const json = JSON.stringify(me.settings);
    if (json !== lastSettingsJson) { lastSettingsJson = json; settings.fromServer(me.settings); }
  }
}

function readMock() {
  try { const raw = localStorage.getItem(MOCK_KEY); return raw ? { ...MOCK_ME, ...JSON.parse(raw) } : null; } catch { return null; }
}

/** Partidas abiertas que se guardan solas cada poco: al cerrar la sesión se manda lo último (core/partida-guardada.js). */
export const saving = new Set();

/** Lo que hubiera en este ordenador de la partida de otra cuenta, fuera: en un portátil del colegio entran muchos. */
function ofOther(uid) {
  for (const { claves: [clave] } of GUARDADAS) try { const raw = localStorage.getItem(clave); if (raw && JSON.parse(raw).uid !== uid) localStorage.removeItem(clave); } catch { /* sin almacén */ }
}

let unknown = false;     // true: el servidor no contestó y no sabemos si hay sesión (no es lo mismo que «invitado»)

export const session = {
  /** ¿Hay jugador con sesión? */
  get authed() { return !!store.get('me'); },
  get me() { return store.get('me') ?? null; },
  /** No se sabe si hay sesión: el servidor no ha contestado todavía (sin red, caído, 5xx o tiempo agotado). */
  get unknown() { return unknown && !store.get('me'); },
  /** Desarrollo (tools/dev-static.mjs o jugador simulado): habilita el kit, las maquetas y los detalles técnicos. */
  get isDev() { return !!store.get('meta')?.devStatic || !!store.get('me')?.mock; },

  /** Deja al jugador en el almacén (null = invitado) y aplica su tema y ajustes. */
  setMe(user) {
    const me = decorate(user);
    if (me) ofOther(me.id);
    store.set('me', me);
    applyMe(me);
    return me;
  },

  /** Retoque local (p. ej. restar monedas antes de que conteste el servidor). */
  patch(partial) {
    const cur = store.get('me');
    if (!cur) return null;
    return this.setMe({ ...cur, ...partial });
  },

  /**
   * Carga la sesión. Nunca lanza. opts: los de api.get (p. ej. { timeout }).
   * Solo un 401 de verdad deja al jugador sin sesión. Ante un fallo de red, tiempo agotado o 5xx se conserva el
   * jugador que hubiera (un tropiezo de la red no «cierra la sesión»); si aún no había ninguno, `session.unknown`
   * queda a true y el router enseña «Sin conexión» con reintento en lugar de mandar a la portada.
   */
  async load(opts = {}) {
    const askedAt = performance.now();
    try {
      // optional=1: sin sesión el servidor puede contestar 200 { user: null } en vez de 401 (sin error en la consola)
      const res = await api.get('/me', { silent401: true, retries: 1, ...opts, query: { optional: 1 } });
      unknown = false;
      const { user, ...meta } = res ?? {};
      // el aviso de día nuevo solo viene una vez (al entrar o en la primera petición del día): si nadie lo ha enseñado, se conserva
      if (user && !meta.newDay && this.me?.id === user.id) meta.newDay = store.get('meta')?.newDay ?? null;
      if (user) meta.notices = keepVisit(meta.notices, user.id, askedAt);
      store.set('meta', meta);
      // serverTime llega como fecha ISO: primera estimación del reloj del servidor (el WS la afina con ping/pong)
      const srv = typeof meta.serverTime === 'number' ? meta.serverTime : Date.parse(meta.serverTime);
      if (Number.isFinite(srv) && ws.rtt === null) ws.setClockOffset(srv - Date.now());
      if (!user && meta.devStatic) { const mock = readMock(); if (mock) { store.set('meta', { ...meta, mock: true }); return this.setMe(mock); } }
      return this.setMe(user ?? null);
    } catch (err) {
      if (err?.name === 'AbortError') return this.me;
      if (err?.status === 401) {               // sin sesión (o caducada): invitado
        unknown = false;
        store.set('meta', { notices: {}, newDay: null });
        return this.setMe(null);
      }
      const noServer = err?.isNetwork || err?.code === 'no_server' || err?.status === 503 || err?.status === 404;
      const mock = noServer && !this.me ? readMock() : null;
      if (mock) { unknown = false; store.set('meta', { notices: {}, newDay: null, mock: true }); return this.setMe(mock); }
      // red, tiempo agotado o fallo del servidor: el jugador sigue siendo el que era
      if (this.me) return this.me;
      unknown = true;
      if (!store.get('meta')) store.set('meta', { notices: {}, newDay: null });
      return null;
    }
  },
  refresh() { return this.load(); },

  /** Novedad del Camino de niveles que el servidor guarda hasta que se enseña (docs/NIVELES.md §2.4):
   *  { fromLevel, toLevel, rewards, at } o null. */
  get levelNews() { return (this.authed && store.get('meta')?.notices?.levelNews) || null; },
  /** La novedad ya se ha enseñado: se quita del almacén al momento y se le dice al servidor. No lanza; si falla la red,
   *  el servidor la conserva y volverá a salir en la próxima visita (repetir la llamada no hace daño). */
  async levelNewsSeen() {
    const meta = store.get('meta');
    if (meta?.notices?.levelNews) store.set('meta', { ...meta, notices: { ...meta.notices, levelNews: null } });
    if (!this.authed || this.me.mock) return false;
    try { await api.post('/me/level-news/seen'); return true; } catch { return false; }
  },

  /** Sube los ajustes locales a la cuenta. No lanza (si falla, se quedan en local). */
  async saveSettings(extra = {}) {
    if (!this.authed || this.me.mock) return false;
    try {
      const res = await api.patch('/me/settings', { ...settings.toServer(), ...extra });
      // el servidor devuelve { settings } completos: se guardan en me sin volver a aplicarlos (ya son los locales)
      if (res?.settings && this.me) { lastSettingsJson = JSON.stringify(res.settings); store.set('me', { ...this.me, settings: res.settings }); }
      return true;
    } catch { return false; }
  },

  /** Cierra la sesión y limpia el estado. No navega: quien llama decide (normalmente router.navigate('/')). */
  async logout() {
    // con la sesión aún abierta: la partida guardada que esté en marcha o que quedara por mandar
    for (const { claves, cargar } of GUARDADAS) try { if (claves.some((k) => saving.has(k) || localStorage.getItem(k))) await (await cargar()).despedir(); } catch { /* sin conexión */ }
    ofOther(null);
    try { if (!this.me?.mock) await api.post('/auth/logout'); } catch { /* sin conexión: salimos igualmente */ }
    this.devMock(false);
    ws.close();
    unknown = false;
    store.set('meta', null);
    this.setMe(null);
  },

  /** Desarrollo: activa/desactiva un jugador de mentira para ver pantallas con sesión sin servidor.
   *  `{ persist: false }` lo deja solo en memoria (no sobrevive a una recarga): lo usan las maquetas. */
  devMock(on, overrides = {}, { persist = true } = {}) {
    try {
      if (on && persist) localStorage.setItem(MOCK_KEY, JSON.stringify(overrides));
      else if (!on) localStorage.removeItem(MOCK_KEY);
    } catch { /* */ }
    if (on) this.setMe({ ...MOCK_ME, ...overrides });
    else if (this.me?.mock) this.setMe(null);
  },
  get mocked() { return !!this.me?.mock; },
};
