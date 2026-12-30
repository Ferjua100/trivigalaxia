// TriviGalaxia — motor de audio compartido (WebAudio, sin archivos).
// Un único AudioContext con dos buses (efectos y música), una reverberación generada
// por código y un compresor/limitador final para que nada sature.
//
//   import { audio } from '/js/audio/engine.js';
//   audio.setVolume('music', 0.4);     // 0..1 (curva perceptual)
//   audio.hush(0.12);                 // la música baja mientras suena una pregunta; hush(1) la devuelve
//   audio.unlocked                     // true tras el primer gesto del usuario
//   audio.onUnlock(fn)                 // fn() cuando el audio puede sonar
//
// El contexto se crea con el PRIMER gesto (clic/tecla/toque): antes, todo es silencio y no hay avisos
// del navegador. Al ocultar la pestaña se suspende; al volver, se reanuda.

const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;

let graph = null;         // grafo activo (en vivo u offline)
let live = null;          // grafo en vivo
let unlocked = false;
const unlockSubs = new Set();
const volumes = { sfx: 0.8, music: 0.5 };
let noiseCache = new WeakMap();

let hushed = 1;           // cuánto queda de la música mientras se oye o se graba el sonido de una pregunta

const curve = (v) => { v = Math.min(1, Math.max(0, v)); return v * v; };
const gainOf = (bus) => curve(volumes[bus]) * (bus === 'music' ? hushed : 1);

function makeImpulse(ctx, seconds = 2.2, decay = 2.6) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * seconds);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, decay) * (i < 400 ? i / 400 : 1);
      const n = Math.random() * 2 - 1;
      const k = 0.25 + 0.6 * t;       // la cola se va apagando en agudos: suena cálida, no metálica
      lp += (n - lp) * (1 - k);
      d[i] = lp * env;
    }
  }
  return buf;
}

/**
 * Monta el grafo de sonido en `ctx`. Las reverberaciones tardan en prepararse lo que un tirón que se nota (en un portátil lento, un tercio de segundo) y
 * el contexto nace con el primer clic, así que en vivo se ponen un momento después, de una en una: ese clic suena sin eco y nada se para.
 * Con `now`, todo está listo ya (renderOffline).
 */
function build(ctx, { now = false } = {}) {
  const master = ctx.createGain();
  master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5;
  comp.attack.value = 0.004; comp.release.value = 0.22;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20;
  limiter.attack.value = 0.001; limiter.release.value = 0.08;
  master.connect(comp); comp.connect(limiter); limiter.connect(ctx.destination);

  const sfx = ctx.createGain(); sfx.gain.value = curve(volumes.sfx); sfx.connect(master);
  const music = ctx.createGain(); music.gain.value = gainOf('music'); music.connect(master);

  // reverberación compartida: cada bus tiene su envío para que el volumen de música no afecte a los efectos
  let impulse = null;
  const mkReverb = (dest, wet, afterMs) => {
    const input = ctx.createGain();
    const conv = ctx.createConvolver();
    const fill = () => { conv.buffer = (impulse ??= makeImpulse(ctx)); };
    if (now) fill(); else setTimeout(fill, afterMs);
    const out = ctx.createGain(); out.gain.value = wet;
    input.connect(conv); conv.connect(out); out.connect(dest);
    return input;
  };
  const sfxReverb = mkReverb(sfx, 0.55, 420);
  const musicReverb = mkReverb(music, 0.6, 520);

  // eco suave para la música (corchea con puntillo aproximada; cada pista ajusta el tiempo)
  const delay = ctx.createDelay(1.5); delay.delayTime.value = 0.33;
  const fb = ctx.createGain(); fb.gain.value = 0.32;
  const damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 2400;
  const delayIn = ctx.createGain();
  const delayOut = ctx.createGain(); delayOut.gain.value = 0.5;
  delayIn.connect(delay); delay.connect(damp); damp.connect(fb); fb.connect(delay);
  damp.connect(delayOut); delayOut.connect(music);

  return { ctx, master, sfx, music, sfxReverb, musicReverb, musicDelay: delayIn, delayNode: delay, voices: 0 };
}

function ensure() {
  if (live || !AC) return live;
  try {
    const ctx = new AC({ latencyHint: 'interactive' });
    live = build(ctx);
    if (!graph) graph = live;
    ctx.onstatechange = () => { if (ctx.state === 'running' && !unlocked) markUnlocked(); };
  } catch (e) { console.warn('[audio] WebAudio no disponible', e); }
  return live;
}

function markUnlocked() {
  if (unlocked) return;
  unlocked = true;
  for (const fn of [...unlockSubs]) { try { fn(); } catch (e) { console.error('[audio]', e); } }
  unlockSubs.clear();
}

function onGesture() {
  const g = ensure();
  if (!g) return removeGestureListeners();
  if (g.ctx.state === 'suspended' && !document.hidden) g.ctx.resume().then(() => { markUnlocked(); }).catch(() => {});
  else if (g.ctx.state === 'running') markUnlocked();
  if (unlocked) removeGestureListeners();
}
const GESTURES = ['pointerdown', 'keydown', 'touchend'];
function removeGestureListeners() { for (const ev of GESTURES) window.removeEventListener(ev, onGesture, true); }
if (typeof window !== 'undefined' && AC) {
  for (const ev of GESTURES) window.addEventListener(ev, onGesture, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!live) return;
    if (document.hidden) live.ctx.suspend().catch(() => {});
    else if (unlocked) live.ctx.resume().catch(() => {});
  });
}

export const audio = {
  /** ¿Hay WebAudio en este navegador? */
  supported: !!AC,
  /** ¿Puede sonar ya? (hubo un gesto del usuario) */
  get unlocked() { return unlocked; },
  /** Grafo activo { ctx, sfx, music, sfxReverb, musicReverb, musicDelay } o null si aún no hay contexto. */
  get graph() { return graph; },
  get ctx() { return graph?.ctx ?? null; },
  /** Hora del reloj de audio (s). */
  get now() { return graph ? graph.ctx.currentTime : 0; },
  /** ¿Se puede programar sonido ahora mismo? */
  get ready() { return !!graph && (graph !== live || (unlocked && live.ctx.state === 'running')); },
  onUnlock(fn) { if (unlocked) fn(); else unlockSubs.add(fn); return () => unlockSubs.delete(fn); },

  /** Volumen de un bus ('sfx' | 'music'), 0..1. 0 = silencio. */
  setVolume(bus, v) {
    volumes[bus] = Math.min(1, Math.max(0, Number(v) || 0));
    if (live) {
      const g = live[bus].gain; const t = live.ctx.currentTime;
      g.cancelScheduledValues(t); g.setTargetAtTime(gainOf(bus), t, 0.03);
    }
  },
  /** Baja la música sin tocar los ajustes: hush(0.12) mientras se oye algo, hush(0) mientras se graba, hush(1) al acabar. */
  hush(level = 1) { hushed = level; this.setVolume('music', volumes.music); },
  getVolume(bus) { return volumes[bus]; },

  /** Ruido blanco compartido (2 s) para percusiones y soplidos. */
  noiseBuffer() {
    const ctx = graph?.ctx; if (!ctx) return null;
    let buf = noiseCache.get(ctx);
    if (!buf) {
      buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      noiseCache.set(ctx, buf);
    }
    return buf;
  },

  /**
   * Renderiza sin sonar (para pruebas de mezcla): ejecuta `schedule(t0)` contra un contexto offline
   * y devuelve { buffer, peak, rms }. No interfiere con el audio en vivo.
   */
  async renderOffline(seconds, schedule) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new OAC(2, Math.ceil(44100 * seconds), 44100);
    const prev = graph;
    graph = build(ctx, { now: true });
    try { await schedule(0); } finally { graph = prev; }
    const buffer = await ctx.startRendering();
    let peak = 0, sum = 0, n = 0;
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const d = buffer.getChannelData(ch);
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; sum += d[i] * d[i]; n++; }
    }
    return { buffer, peak, rms: Math.sqrt(sum / n) };
  },
};
