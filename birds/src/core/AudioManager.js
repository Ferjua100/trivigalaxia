// Audio 100 % sintetizado con WebAudio: efectos y música procedural por "ánimo" de mundo.
// - Nunca lanza excepciones si el audio no está disponible.
// - El AudioContext se reanuda en el primer gesto del usuario (requisito de los navegadores).
// - Volúmenes desde SaveManager.settings (music, sfx); escucha 'settings:changed'.

import SaveManager from './SaveManager.js';
import EventBus from './EventBus.js';
import { volumen } from '../../casa/puente.js'; // [web]

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

// Ánimos musicales por mundo: escala, tempo, timbres
const MOODS = {
  forest: { root: 60, scale: [0, 2, 4, 7, 9], bpm: 112, lead: 'triangle', bass: 'sine', prog: [0, 5, 3, 4] },
  desert: { root: 62, scale: [0, 1, 4, 5, 7, 8, 10], bpm: 100, lead: 'sawtooth', bass: 'triangle', prog: [0, 0, 5, 4] },
  crystal: { root: 64, scale: [0, 2, 4, 7, 9, 11], bpm: 96, lead: 'sine', bass: 'sine', prog: [0, 3, 5, 4] },
  kingdom: { root: 60, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 120, lead: 'square', bass: 'triangle', prog: [0, 3, 4, 0] },
  volcano: { root: 57, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 128, lead: 'sawtooth', bass: 'square', prog: [0, 5, 3, 4] },
  island: { root: 65, scale: [0, 2, 4, 7, 9], bpm: 108, lead: 'triangle', bass: 'sine', prog: [0, 4, 5, 3] },
  menu: { root: 67, scale: [0, 2, 4, 7, 9], bpm: 104, lead: 'triangle', bass: 'sine', prog: [0, 3, 4, 4] },
  // ---- EXPANSIÓN 2.0: temas de jefe (los usa BossBase; cada jefe puede registrar el suyo) ----
  boss: { root: 57, scale: [0, 2, 3, 5, 7, 8, 11], bpm: 138, lead: 'square', bass: 'sawtooth', prog: [0, 5, 6, 4] },
  bossFinal: { root: 55, scale: [0, 1, 3, 5, 7, 8, 10], bpm: 146, lead: 'sawtooth', bass: 'square', prog: [0, 3, 5, 4] },
  // temas por defecto de los mundos 7 y 8 (sus dueños los sustituyen desde audio/world7.js y world8.js)
  shadows: { root: 58, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 100, lead: 'triangle', bass: 'sine', prog: [0, 5, 3, 6] },
  galaxy: { root: 64, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 116, lead: 'sine', bass: 'triangle', prog: [0, 4, 5, 3] },
};

/** Temas registrados (nombres válidos para world.music / level.music / AudioManager.playMusic) */
export const MUSIC_THEMES = MOODS;

class AudioManagerClass {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.music = { mood: null, timer: null, nextTime: 0, step: 0 };
    this.lastPlayed = {}; // anti-saturación por efecto
    EventBus.on('settings:changed', () => this.applyVolumes());
  }

  /** Crea el contexto de forma perezosa */
  ensure() {
    if (this.ctx || !this.enabled) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        this.enabled = false;
        return null;
      }
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      // compresor suave para que muchos golpes simultáneos no saturen
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);
      this.musicGain.connect(this.master);
      // buffer de ruido blanco reutilizable (2 s)
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    } catch (e) {
      console.warn('[Audio] WebAudio no disponible', e);
      this.enabled = false;
      this.ctx = null;
    }
    return this.ctx;
  }

  /** Llamar en el primer gesto del usuario */
  unlock() {
    try {
      const ctx = this.ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) {
      /* silencio */
    }
  }

  applyVolumes() {
    if (!this.ctx) return;
    try {
      const s = SaveManager.getSettings();
      const t = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(clamp01(s.sfx) * volumen.efectos, t, 0.05);
      this.musicGain.gain.setTargetAtTime(clamp01(s.music) * 0.35 * volumen.musica, t, 0.1);
    } catch (e) {
      /* silencio */
    }
  }

  // ------------------------------------------------------------------
  // EXPANSIÓN 2.0: registro de efectos y temas desde otros archivos (audio/*.js)
  // ------------------------------------------------------------------

  /**
   * Registra (o sustituye) un efecto: fn(k, opts) se llama con `this` = AudioManager, así puede usar
   * this.tone({...}) y this.noise({...}). k = intensidad 0.15..1. Luego: AudioManager.play(name, opts).
   */
  registerSfx(name, fn) {
    if (typeof name === 'string' && typeof fn === 'function') this.sfx[name] = fn;
  }

  /**
   * Registra un tema musical. def = {root (MIDI), scale:[semitonos], bpm, lead, bass, prog:[grados]}
   * (mismo formato que los temas v1) y opcionalmente step(stepIndex, time, stepDur, dest) para una
   * música totalmente propia (se llama con `this` = AudioManager en cada corchea).
   */
  registerMusic(theme, def) {
    if (typeof theme === 'string' && def && typeof def === 'object') MOODS[theme] = def;
  }

  hasMusic(theme) {
    return !!MOODS[theme];
  }

  get currentMusic() {
    return this.music.mood;
  }

  get ready() {
    return !!(this.ctx && this.ctx.state === 'running');
  }

  // ------------------------------------------------------------------
  // Primitivas de síntesis
  // ------------------------------------------------------------------

  tone({ freq = 440, to = null, dur = 0.2, type = 'sine', vol = 0.3, attack = 0.005, delay = 0, dest = null, detune = 0 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest || this.sfxGain);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noise({ dur = 0.3, vol = 0.3, filter = 'lowpass', freq = 1000, to = null, q = 1, delay = 0, attack = 0.003, dest = null }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfxGain);
    src.start(t0, Math.random() * 1.5);
    src.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------------------
  // Efectos de sonido
  // ------------------------------------------------------------------

  /**
   * Reproduce un efecto por nombre. opts.intensity (0..1) modula volumen.
   * Nombres: stretch, launch, wood, stone, glass, ice, hit, pop, correct, wrong, star, coin,
   * click, explosion, victory, defeat, ability, whoosh, bolt, tnt
   */
  play(name, opts = {}) {
    if (!this.enabled) return;
    try {
      const ctx = this.ensure();
      if (!ctx || ctx.state !== 'running') return;
      // limitar repeticiones del mismo efecto (p.ej. 20 bloques rompiéndose a la vez)
      const now = ctx.currentTime;
      const minGap = opts.minGap ?? 0.035;
      if (this.lastPlayed[name] && now - this.lastPlayed[name] < minGap) return;
      this.lastPlayed[name] = now;
      const k = Math.max(0.15, Math.min(1, opts.intensity ?? 1));
      const fn = this.sfx[name];
      if (fn) fn.call(this, k, opts);
    } catch (e) {
      /* nunca romper el juego por el audio */
    }
  }

  sfx = {
    click(k) {
      this.tone({ freq: 880, to: 1200, dur: 0.07, type: 'sine', vol: 0.25 * k });
      this.tone({ freq: 1760, dur: 0.04, type: 'triangle', vol: 0.08 * k, delay: 0.01 });
    },
    stretch(k, o) {
      // crujido elástico ascendente según el estiramiento
      const p = o.pitch ?? 0.5;
      this.tone({ freq: 180 + p * 260, to: 220 + p * 320, dur: 0.09, type: 'sawtooth', vol: 0.05 * k });
      this.noise({ dur: 0.06, vol: 0.04 * k, filter: 'bandpass', freq: 1200 + p * 1500, q: 6 });
    },
    launch(k) {
      this.noise({ dur: 0.45, vol: 0.35 * k, filter: 'bandpass', freq: 3000, to: 400, q: 1.2 });
      this.tone({ freq: 300, to: 900, dur: 0.18, type: 'triangle', vol: 0.18 * k });
      this.tone({ freq: 120, to: 60, dur: 0.15, type: 'sine', vol: 0.3 * k });
    },
    whoosh(k) {
      this.noise({ dur: 0.35, vol: 0.3 * k, filter: 'bandpass', freq: 800, to: 3500, q: 1.5 });
    },
    ability(k) {
      this.tone({ freq: 500, to: 1500, dur: 0.18, type: 'square', vol: 0.12 * k });
      this.noise({ dur: 0.3, vol: 0.25 * k, filter: 'bandpass', freq: 1500, to: 4000, q: 2 });
    },
    hit(k) {
      this.tone({ freq: 160, to: 70, dur: 0.12, type: 'sine', vol: 0.35 * k });
      this.noise({ dur: 0.08, vol: 0.15 * k, filter: 'lowpass', freq: 1200 });
    },
    wood(k) {
      this.noise({ dur: 0.25, vol: 0.4 * k, filter: 'lowpass', freq: 1400, to: 300, q: 2 });
      this.tone({ freq: 210, to: 90, dur: 0.18, type: 'square', vol: 0.12 * k });
      for (let i = 0; i < 3; i++)
        this.noise({ dur: 0.04, vol: 0.2 * k, filter: 'bandpass', freq: 1800 + Math.random() * 1500, q: 8, delay: 0.03 * i + Math.random() * 0.03 });
    },
    stone(k) {
      this.noise({ dur: 0.4, vol: 0.45 * k, filter: 'lowpass', freq: 700, to: 150, q: 1 });
      this.tone({ freq: 90, to: 45, dur: 0.3, type: 'sine', vol: 0.4 * k });
      this.noise({ dur: 0.15, vol: 0.2 * k, filter: 'bandpass', freq: 2500, q: 3, delay: 0.05 });
    },
    glass(k) {
      for (let i = 0; i < 5; i++) {
        this.tone({ freq: 2000 + Math.random() * 2600, dur: 0.25 + Math.random() * 0.3, type: 'sine', vol: 0.09 * k, delay: Math.random() * 0.12 });
      }
      this.noise({ dur: 0.3, vol: 0.3 * k, filter: 'highpass', freq: 3500, q: 0.7 });
    },
    ice(k) {
      for (let i = 0; i < 3; i++) {
        this.tone({ freq: 1400 + Math.random() * 1600, dur: 0.2, type: 'triangle', vol: 0.08 * k, delay: Math.random() * 0.08 });
      }
      this.noise({ dur: 0.25, vol: 0.3 * k, filter: 'bandpass', freq: 2600, q: 1.2 });
    },
    pop(k) {
      // enemigo eliminado: "pop" gracioso
      this.tone({ freq: 500, to: 1300, dur: 0.12, type: 'sine', vol: 0.4 * k });
      this.tone({ freq: 1300, to: 400, dur: 0.18, type: 'triangle', vol: 0.15 * k, delay: 0.1 });
      this.noise({ dur: 0.1, vol: 0.25 * k, filter: 'bandpass', freq: 900, q: 2 });
    },
    correct(k) {
      [72, 76, 79, 84].forEach((n, i) =>
        this.tone({ freq: NOTE(n), dur: 0.22, type: 'triangle', vol: 0.22 * k, delay: i * 0.07 }),
      );
    },
    wrong(k) {
      this.tone({ freq: 330, to: 220, dur: 0.3, type: 'square', vol: 0.08 * k });
      this.tone({ freq: 247, to: 185, dur: 0.35, type: 'triangle', vol: 0.18 * k, delay: 0.12 });
    },
    star(k, o) {
      const base = 84 + (o.index || 0) * 2;
      this.tone({ freq: NOTE(base), dur: 0.5, type: 'sine', vol: 0.25 * k });
      this.tone({ freq: NOTE(base + 7), dur: 0.5, type: 'triangle', vol: 0.12 * k, delay: 0.05 });
      this.tone({ freq: NOTE(base + 12), dur: 0.6, type: 'sine', vol: 0.1 * k, delay: 0.1 });
    },
    coin(k) {
      this.tone({ freq: 988, dur: 0.08, type: 'square', vol: 0.1 * k });
      this.tone({ freq: 1319, dur: 0.25, type: 'square', vol: 0.1 * k, delay: 0.07 });
    },
    explosion(k) {
      this.noise({ dur: 1.0, vol: 0.7 * k, filter: 'lowpass', freq: 2500, to: 80, q: 0.8, attack: 0.005 });
      this.tone({ freq: 80, to: 30, dur: 0.8, type: 'sine', vol: 0.6 * k });
      this.tone({ freq: 160, to: 40, dur: 0.4, type: 'sawtooth', vol: 0.12 * k });
    },
    bolt(k) {
      this.noise({ dur: 0.5, vol: 0.4 * k, filter: 'highpass', freq: 2000, to: 500, q: 0.8 });
      this.tone({ freq: 1200, to: 120, dur: 0.4, type: 'sawtooth', vol: 0.15 * k });
    },
    victory(k) {
      const mel = [72, 76, 79, 84, 79, 84, 88];
      const dur = [0.12, 0.12, 0.12, 0.25, 0.12, 0.2, 0.6];
      let t = 0;
      mel.forEach((n, i) => {
        this.tone({ freq: NOTE(n), dur: dur[i] + 0.1, type: 'triangle', vol: 0.25 * k, delay: t });
        this.tone({ freq: NOTE(n - 12), dur: dur[i] + 0.1, type: 'sine', vol: 0.15 * k, delay: t });
        t += dur[i];
      });
    },
    defeat(k) {
      [67, 66, 65, 64].forEach((n, i) =>
        this.tone({ freq: NOTE(n), to: i === 3 ? NOTE(60) : null, dur: i === 3 ? 0.7 : 0.28, type: 'triangle', vol: 0.18 * k, delay: i * 0.3 }),
      );
    },
  };

  // ------------------------------------------------------------------
  // Música procedural (planificador con anticipación)
  // ------------------------------------------------------------------

  playMusic(mood = 'forest') {
    if (!this.enabled) return;
    if (this.music.mood === mood && this.music.timer) return;
    this.stopMusic();
    this.music.mood = mood;
    this.music.step = 0;
    this.music.nextTime = 0;
    // El intervalo se crea aunque el contexto aún esté suspendido; programa notas cuando pueda.
    this.music.timer = setInterval(() => this.scheduleMusic(), 90);
  }

  stopMusic() {
    if (this.music.timer) clearInterval(this.music.timer);
    this.music.timer = null;
    this.music.mood = null;
  }

  scheduleMusic() {
    try {
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;
      const m = MOODS[this.music.mood] || MOODS.forest;
      const stepDur = 60 / m.bpm / 2; // corcheas
      if (this.music.nextTime < ctx.currentTime) this.music.nextTime = ctx.currentTime + 0.05;
      while (this.music.nextTime < ctx.currentTime + 0.3) {
        this.musicStep(m, this.music.step, this.music.nextTime, stepDur);
        this.music.step++;
        this.music.nextTime += stepDur;
      }
    } catch (e) {
      /* silencio */
    }
  }

  musicStep(m, step, time, stepDur) {
    if (typeof m.step === 'function') {
      const delay = Math.max(0, time - this.ctx.currentTime);
      return m.step.call(this, step, delay, stepDur, this.musicGain);
    }
    const bar = Math.floor(step / 8) % m.prog.length;
    const inBar = step % 8;
    const chordRootDeg = m.prog[bar];
    const deg = (d) => {
      const oct = Math.floor(d / m.scale.length);
      return m.root + m.scale[((d % m.scale.length) + m.scale.length) % m.scale.length] + oct * 12;
    };
    const delay = Math.max(0, time - this.ctx.currentTime);
    const dest = this.musicGain;
    // bajo en tiempos 0 y 4
    if (inBar === 0 || inBar === 4) {
      this.tone({ freq: NOTE(deg(chordRootDeg) - 24), dur: stepDur * 3, type: m.bass, vol: 0.35, delay, dest, attack: 0.01 });
    }
    // acorde suave (pad) al inicio del compás
    if (inBar === 0) {
      [0, 2, 4].forEach((o) =>
        this.tone({ freq: NOTE(deg(chordRootDeg + o) - 12), dur: stepDur * 7, type: 'sine', vol: 0.06, delay, dest, attack: 0.15 }),
      );
    }
    // percusión ligera
    if (inBar % 2 === 0) this.noise({ dur: 0.04, vol: inBar % 4 === 0 ? 0.08 : 0.04, filter: 'highpass', freq: 7000, delay, dest });
    if (inBar === 4) this.noise({ dur: 0.12, vol: 0.1, filter: 'bandpass', freq: 1800, q: 1, delay, dest });
    // melodía: paseo aleatorio por la escala, con silencios
    const seedRand = Math.sin(step * 12.9898 + bar * 78.233) * 43758.5453;
    const r = seedRand - Math.floor(seedRand);
    if (r < 0.62) {
      const phraseStep = step % 32;
      const walk = Math.round(Math.sin(phraseStep * 0.7) * 3 + r * 3);
      this.tone({ freq: NOTE(deg(chordRootDeg + walk + m.scale.length)), dur: stepDur * (r < 0.2 ? 2 : 1), type: m.lead, vol: m.lead === 'sawtooth' || m.lead === 'square' ? 0.05 : 0.11, delay, dest, attack: 0.01 });
    }
  }
}

function clamp01(v) {
  v = Number(v);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5;
}

const AudioManager = new AudioManagerClass();
export default AudioManager;
export { AudioManager };
