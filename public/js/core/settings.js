// TriviGalaxia — ajustes del jugador (sonido, música, voz, reducir movimiento, dislexia,
// alto contraste). Se guardan en localStorage (prefs) y se aplican como clases en <html>
// y como volúmenes en el motor de audio.
//
//   import { settings } from '/js/core/settings.js';
//   settings.get('musicVolume');            settings.all();
//   settings.set('dyslexia', true);          settings.set({ sfxVolume: .6, musicOn: false });
//   settings.toggle('highContrast');
//   const off = settings.subscribe((todos, cambiados) => ...);
//   settings.fromServer(me.settings);        // mezcla los ajustes guardados en la cuenta (formato del servidor)
//   api.patch('/me/settings', settings.toServer());   // y al revés

import { prefs } from './store.js';
import { audio } from '../audio/engine.js';
import { SOUNDS_VERSION } from '/shared/sounds.js';

export const SETTING_KEYS = ['sfxVolume', 'musicVolume', 'sfxOn', 'musicOn', 'voice', 'questionSounds', 'reduceMotion', 'dyslexia', 'highContrast', 'largeText'];

/** Lo que se declara al servidor junto a `formats`: 1 = sabe poner las preguntas con sonido y las quiere; 0 = sabe, pero no las quiere (API.md §0.6). */
export const soundsWanted = () => (prefs.get('questionSounds') === false ? 0 : SOUNDS_VERSION);

const root = document.documentElement;
const mqReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const mqContrast = window.matchMedia?.('(prefers-contrast: more)');
const subs = new Set();
let started = false;

function effectiveReduceMotion() {
  const v = prefs.get('reduceMotion');
  return v === 'auto' || v == null ? !!mqReduce?.matches : !!v;
}

function apply() {
  const p = prefs.get();
  const reduce = effectiveReduceMotion();
  root.classList.toggle('reduce-motion', reduce);
  root.classList.toggle('allow-motion', p.reduceMotion === false);
  root.classList.toggle('dyslexia', !!p.dyslexia);
  root.classList.toggle('high-contrast', !!p.highContrast);
  root.classList.toggle('large-text', !!p.largeText);
  audio.setVolume('sfx', p.sfxOn ? p.sfxVolume : 0);
  audio.setVolume('music', p.musicOn ? p.musicVolume : 0);
  window.dispatchEvent(new CustomEvent('tg:settings', { detail: { ...p, reduceMotionEffective: reduce } }));
}

export const settings = {
  /** Aplica los ajustes guardados y empieza a escuchar cambios. Llamar una vez al arrancar. */
  init() {
    if (started) return this;
    started = true;
    if (prefs.get('highContrast') === false && mqContrast?.matches && localStorage.getItem('tg:prefs:v1') == null) {
      prefs.set('highContrast', true); // primera visita: respeta la preferencia del sistema
    }
    apply();
    mqReduce?.addEventListener?.('change', apply);
    prefs.subscribe((now, prev) => {
      apply();
      const changed = {};
      for (const k of SETTING_KEYS) if (now[k] !== prev[k]) changed[k] = now[k];
      if (Object.keys(changed).length) for (const fn of [...subs]) { try { fn(this.all(), changed); } catch (e) { console.error('[settings]', e); } }
    });
    return this;
  },
  get(key) { return prefs.get(key); },
  /** Solo las claves de ajustes (sin lastMode, etc.). */
  all() { const p = prefs.get(); const o = {}; for (const k of SETTING_KEYS) o[k] = p[k]; return o; },
  /** settings.set('clave', valor) o settings.set({ ... }). Persiste y aplica al instante. */
  set(key, value) {
    const partial = typeof key === 'object' ? key : { [key]: value };
    const clean = {};
    for (const k in partial) {
      if (!SETTING_KEYS.includes(k)) continue;
      let v = partial[k];
      if (k.endsWith('Volume')) v = Math.min(1, Math.max(0, Number(v) || 0));
      else if (k === 'reduceMotion') v = v === 'auto' ? 'auto' : !!v;
      else v = !!v;
      clean[k] = v;
    }
    prefs.set(clean);
  },
  toggle(key) { this.set(key, !prefs.get(key)); return prefs.get(key); },
  /** ¿Se está reduciendo el movimiento ahora mismo (ajuste o sistema)? */
  get reducedMotion() { return effectiveReduceMotion(); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  /**
   * Mezcla los ajustes guardados en la cuenta (formato del servidor, `me.settings`):
   *   { sound, music, sfxVolume: 0-100, musicVolume: 0-100, voice, questionSounds, reduceMotion, dyslexiaFont, highContrast, largeText,
   *     difficulty, lastMode, lastPacks }
   * Los traduce al formato local (volúmenes 0..1, sfxOn/musicOn, dyslexia). `reduceMotion: false` del servidor
   * significa «lo que diga el sistema» ('auto'), no «forzar movimiento».
   */
  fromServer(obj) {
    if (!obj || typeof obj !== 'object') return;
    const p = {};
    if (typeof obj.sound === 'boolean') p.sfxOn = obj.sound;
    if (typeof obj.music === 'boolean') p.musicOn = obj.music;
    if (Number.isFinite(obj.sfxVolume)) p.sfxVolume = obj.sfxVolume > 1 ? obj.sfxVolume / 100 : obj.sfxVolume;
    if (Number.isFinite(obj.musicVolume)) p.musicVolume = obj.musicVolume > 1 ? obj.musicVolume / 100 : obj.musicVolume;
    if (typeof obj.voice === 'boolean') p.voice = obj.voice;
    if (typeof obj.questionSounds === 'boolean') p.questionSounds = obj.questionSounds;
    if (typeof obj.reduceMotion === 'boolean') p.reduceMotion = obj.reduceMotion ? true : (prefs.get('reduceMotion') === true ? 'auto' : prefs.get('reduceMotion'));
    if (typeof obj.dyslexiaFont === 'boolean') p.dyslexia = obj.dyslexiaFont;
    if (typeof obj.highContrast === 'boolean') p.highContrast = obj.highContrast;
    if (typeof obj.largeText === 'boolean') p.largeText = obj.largeText;
    this.set(p);
    const extra = {};
    if (obj.difficulty !== undefined && obj.difficulty !== null) extra.lastDifficulty = obj.difficulty;
    if (obj.lastMode) extra.lastMode = obj.lastMode;
    if (Array.isArray(obj.lastPacks)) extra.lastPacks = obj.lastPacks;
    if (Object.keys(extra).length) prefs.set(extra);
  },
  /** Los ajustes actuales en el formato que espera PATCH /api/me/settings (ver fromServer). */
  toServer() {
    const p = prefs.get();
    return {
      sound: !!p.sfxOn, music: !!p.musicOn,
      sfxVolume: Math.round(p.sfxVolume * 100), musicVolume: Math.round(p.musicVolume * 100),
      voice: !!p.voice, questionSounds: !!p.questionSounds, reduceMotion: p.reduceMotion === true, dyslexiaFont: !!p.dyslexia,
      highContrast: !!p.highContrast, largeText: !!p.largeText,
    };
  },
};
