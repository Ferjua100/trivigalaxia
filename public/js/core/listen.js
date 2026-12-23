// TriviGalaxia — oír un sonido de una pregunta (docs/SONIDO.md §4): solo suena uno a la vez en toda la página.
//
//   import { listen } from '/js/core/listen.js';
//   const how = await listen.play(src, { key })   cómo ha acabado: 'ended' | 'stopped' | 'blocked' (el navegador pide un toque) | 'broken'
//   listen.stop(key)                              calla (solo si es ese; sin `key`, lo que sea)
//   listen.is(key)                                ¿es lo que se está oyendo (o cargando)?
//   listen.progress                               0..1 de lo que suena
//   listen.onChange(fn)                           fn() cuando empieza o acaba algo. Devuelve cancelación
//   listen.preload(srcs)                          los descarga ya, para que suenen al momento
//   listen.muted                                  ¿tiene el juego en silencio (ni efectos ni música)? Entonces nada suena SOLO; si pulsa, sí
//
// Se oye aunque la música y los efectos estén apagados, y la música baja mientras tanto. `key` distingue dos botones del mismo
// sonido (por defecto, el propio `src`).

import { audio } from '../audio/engine.js';
import { prefs } from './store.js';
import { tts } from './tts.js';

const HUSHED = 0.12;                       // música mientras suena
const subs = new Set();
const fetched = new Set();                  // lo ya precargado: las salas repiten la lista en cada mensaje
let el = null, now = null;                 // un solo <audio>: Safari lo da por permitido desde el primer toque

const changed = () => { for (const fn of [...subs]) { try { fn(); } catch (e) { console.error('[listen]', e); } } };
function finish(how) {
  if (!now) return;
  const { done } = now;
  now = null;
  audio.hush(1);
  done(how);
  changed();
}
function player() {
  if (el) return el;
  el = new Audio();
  el.preload = 'auto';
  el.addEventListener('ended', () => finish('ended'));
  el.addEventListener('error', () => finish('broken'));
  el.addEventListener('playing', () => { if (now && !now.playing) { now.playing = true; changed(); } });
  return el;
}

export const listen = {
  play(src, { key = src } = {}) {
    this.stop();
    if (!src) return Promise.resolve('broken');
    tts.cancel();
    const node = player();
    return new Promise((done) => {
      const mine = now = { key, src, done, playing: false };
      audio.hush(HUSHED);
      changed();
      node.src = src;                      // también al repetir: vuelve al principio y sale de la caché
      node.play().catch((e) => { if (now === mine) finish(e.name === 'NotAllowedError' ? 'blocked' : 'broken'); });
    });
  },
  stop(key) {
    if (!now || (key !== undefined && now.key !== key)) return;
    el.pause();
    finish('stopped');
  },
  is: (key) => now?.key === key,
  get playing() { return !!now?.playing; },
  get muted() { const on = (bus) => prefs.get(`${bus}On`) && prefs.get(`${bus}Volume`) > 0; return !on('sfx') && !on('music'); },
  get progress() { return now?.playing && el.duration > 0 ? Math.min(1, el.currentTime / el.duration) : 0; },
  onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  preload(srcs) {
    for (const src of srcs ?? []) {
      if (!src || fetched.has(src)) continue;
      fetched.add(src);
      fetch(src, { priority: 'low' }).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))).catch(() => fetched.delete(src));
    }
  },
};

// Safari solo deja sonar sin tocar al <audio> que ya sonó durante un gesto: el primero lo estrena con una nada de silencio.
const SILENCE = 'data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA';
const GESTURES = ['pointerup', 'keydown', 'touchend'];
function unlock() {
  if (now) return;                         // ya hay algo en marcha: se intenta en el siguiente toque
  for (const ev of GESTURES) window.removeEventListener(ev, unlock, true);
  player().src = SILENCE;
  el.play().catch(() => {});
}
if (typeof window !== 'undefined') {
  for (const ev of GESTURES) window.addEventListener(ev, unlock, { capture: true, passive: true });
  window.addEventListener('pagehide', () => listen.stop());
}
