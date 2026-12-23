// TriviGalaxia — almacén reactivo mínimo + preferencias locales persistentes.
//
//   import { store, prefs } from '/js/core/store.js';
//   store.set('me', jugador);                      // sustituye la clave
//   store.patch('me', { coins: 320 });             // mezcla superficial
//   const off = store.subscribe('me', (me, antes) => pintar(me), { immediate: true });
//   off();                                         // dejar de escuchar
//   prefs.set('lastDifficulty', 2);  prefs.get('lastDifficulty');

export function createStore(initial = {}) {
  const state = { ...initial };
  const subs = new Map(); // clave → Set<fn>
  const emit = (key, value, prev) => {
    for (const fn of [...(subs.get(key) ?? [])]) { try { fn(value, prev, key); } catch (e) { console.error('[store]', e); } }
    for (const fn of [...(subs.get('*') ?? [])]) { try { fn(value, prev, key); } catch (e) { console.error('[store]', e); } }
  };
  return {
    /** Valor actual de una clave (o todo el estado sin argumentos). */
    get(key) { return key === undefined ? state : state[key]; },
    /** Sustituye el valor. Si es idéntico (===) no avisa. */
    set(key, value) {
      const prev = state[key];
      if (prev === value) return value;
      state[key] = value;
      emit(key, value, prev);
      return value;
    },
    /** Mezcla superficial sobre un objeto (crea uno nuevo: los suscriptores reciben el anterior). */
    patch(key, partial) {
      const prev = state[key];
      const next = { ...(prev && typeof prev === 'object' ? prev : {}), ...partial };
      state[key] = next;
      emit(key, next, prev);
      return next;
    },
    /** Actualiza con función: store.update('me', (me) => ({ ...me, coins: me.coins + 5 })) */
    update(key, fn) { return this.set(key, fn(state[key])); },
    /** Escucha una clave ('*' = todas). Devuelve la función para cancelar. */
    subscribe(key, fn, { immediate = false } = {}) {
      if (!subs.has(key)) subs.set(key, new Set());
      subs.get(key).add(fn);
      if (immediate && key !== '*') { try { fn(state[key], undefined, key); } catch (e) { console.error('[store]', e); } }
      return () => subs.get(key)?.delete(fn);
    },
  };
}

/** Estado global de la app. Claves usadas por el núcleo:
 *  me        jugador con sesión (objeto del servidor) o null
 *  online    boolean, hay red (navigator.onLine + fallos de fetch)
 *  ws        estado del WebSocket: 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'
 *  route     ruta actual { path, params, query, name }
 */
export const store = createStore({
  me: null,
  online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  ws: 'idle',
  route: null,
});

/* ------------------------------------------------------------------ */
/* Preferencias locales (localStorage)                                  */
/* ------------------------------------------------------------------ */

const PREFS_KEY = 'tg:prefs:v1';
export const PREF_DEFAULTS = Object.freeze({
  // audio (0..1)
  sfxVolume: 0.8,
  musicVolume: 0.5,
  sfxOn: true,
  musicOn: true,
  voice: false,            // lectura en voz alta
  questionSounds: true,    // que salgan preguntas con sonido (docs/SONIDO.md §3)
  // accesibilidad
  reduceMotion: 'auto',    // 'auto' (sigue al sistema) | true | false
  dyslexia: false,
  highContrast: false,
  largeText: false,
  // recordar elecciones
  lastMode: 'classic',
  lastDifficulty: 'auto',
  lastPacks: [],
});

function readPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const obj = raw ? JSON.parse(raw) : null;
    return obj && typeof obj === 'object' ? obj : {};
  } catch { return {}; }
}

function createPrefs() {
  let data = { ...PREF_DEFAULTS, ...readPrefs() };
  const subs = new Set();
  const save = () => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(data)); } catch { /* modo privado */ } };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== PREFS_KEY) return;
      const prev = data;
      data = { ...PREF_DEFAULTS, ...readPrefs() };
      for (const fn of [...subs]) fn(data, prev);
    });
  }
  return {
    get(key) { return key === undefined ? { ...data } : data[key]; },
    /** prefs.set('clave', valor) o prefs.set({ a: 1, b: 2 }) */
    set(key, value) {
      const partial = typeof key === 'object' ? key : { [key]: value };
      let changed = false;
      const prev = data;
      const next = { ...data };
      for (const k in partial) if (next[k] !== partial[k]) { next[k] = partial[k]; changed = true; }
      if (!changed) return;
      data = next; save();
      for (const fn of [...subs]) { try { fn(data, prev); } catch (e) { console.error('[prefs]', e); } }
    },
    reset() { this.set({ ...PREF_DEFAULTS }); },
    /** fn(actual, anterior) en cada cambio. Devuelve cancelación. */
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

export const prefs = createPrefs();
