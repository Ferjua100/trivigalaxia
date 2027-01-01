// Sonidos y música del MUNDO 9 «El Abismo de los Titanes» (4.0). Dueño: agente `world9`. Formato de audio/world8.js:
//   sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }   music: { tema: {root, scale, bpm, lead, bass, prog, step()} }
//
// Música 'w9' (data/worlds.js → music): caverna profunda y misteriosa pero aventurera — bajo de «tambor de mina»,
// arpegio de cristales con eco, golpes de pico como percusión y una melodía de flauta en modo dórico.
// Música 'w9boss' (Kronos): marcha de titán — timbales, bajo de piedra en quintas, metales graves y campanas de runa.
//
// Efectos: enemigos (w9_clang, w9_pick, w9_miner_hit/_down, w9_dig, w9_worm_out/_hit/_down, w9_scuttle,
// w9_scorp_hit/_down, w9_crystal, w9_golem_down, w9_flap, w9_bat_hit/_down, w9_rune, w9_shield, w9_shield_break,
// w9_guard_hit/_down), mecánicas (w9_rumble, w9_boulder, w9_crack, w9_collapse, w9_fuse, w9_boom, w9_lift,
// w9_lift_stop, w9_stal_crack, w9_stal_fall) y Kronos (w9_roar, w9_fist, w9_slam, w9_stomp, w9_regrow, w9_part).

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const mkDeg = (root, scale) => (d) => {
  const n = scale.length;
  const oct = Math.floor(d / n);
  return root + scale[((d % n) + n) % n] + oct * 12;
};

// ---------------------------------------------------------------- tema del mundo
const W9_ROOT = 50; // Re3
const W9_SCALE = [0, 2, 3, 5, 7, 9, 10]; // dórico
const W9_PROG = [0, 0, 3, 4, 0, 5, 3, 4];
const w9deg = mkDeg(W9_ROOT, W9_SCALE);
const W9_MELODY = [4, null, null, 5, 7, null, 5, null, 4, null, 2, null, 4, null, null, null, 7, null, null, 8, 9, null, 7, null, 5, null, 4, 2, 4, null, null, null];

const w9 = {
  root: W9_ROOT,
  scale: W9_SCALE,
  bpm: 100,
  lead: 'triangle',
  bass: 'sine',
  prog: W9_PROG,
  step(step, delay, stepDur, dest) {
    const bar = Math.floor(step / 8) % W9_PROG.length;
    const inBar = step % 8;
    const chord = W9_PROG[bar];
    // tambor de mina: bombo grave y hueco
    if (inBar === 0 || inBar === 3 || inBar === 6) {
      this.tone({ freq: 95, to: 38, dur: 0.24, type: 'sine', vol: 0.3, delay, dest });
      this.noise({ dur: 0.05, vol: 0.04, filter: 'lowpass', freq: 500, delay, dest });
    }
    // golpe de pico (metal lejano) en los contratiempos
    if (inBar === 2 || inBar === 5) {
      this.tone({ freq: 1900, dur: 0.05, type: 'square', vol: 0.014, delay, dest });
      this.noise({ dur: 0.04, vol: 0.035, filter: 'bandpass', freq: 3200, q: 4, delay, dest });
    }
    // bajo
    if (inBar === 0 || inBar === 4) this.tone({ freq: NOTE(w9deg(chord) - 12), dur: stepDur * 3.4, type: 'sine', vol: 0.2, delay, dest, attack: 0.01 });
    // pad de caverna
    if (inBar === 0) [0, 2, 4].forEach((o) => this.tone({ freq: NOTE(w9deg(chord + o)), dur: stepDur * 7.6, type: 'sine', vol: 0.04, delay, dest, attack: 0.3 }));
    // cristales: arpegio agudo con eco
    const arp = [0, 4, 2, 7, 4, 2, 0, 4][inBar];
    if (inBar % 2 === 1 || bar % 2 === 1) {
      const f = NOTE(w9deg(chord + arp) + 24);
      this.tone({ freq: f, dur: stepDur * 0.9, type: 'sine', vol: 0.03, delay, dest, attack: 0.004 });
      this.tone({ freq: f, dur: stepDur * 0.8, type: 'sine', vol: 0.012, delay: delay + stepDur * 1.5, dest, attack: 0.004 });
    }
    // melodía de flauta (entra tras la primera vuelta de la progresión)
    const m = W9_MELODY[step % 32];
    if (m != null && Math.floor(step / 64) % 3 !== 0) {
      const f = NOTE(w9deg(chord + m - 4) + 12);
      this.tone({ freq: f, dur: stepDur * 1.5, type: 'triangle', vol: 0.085, delay, dest, attack: 0.03 });
      this.tone({ freq: f * 1.003, dur: stepDur * 1.5, type: 'sine', vol: 0.03, delay, dest, attack: 0.05 });
    }
    // gota de agua de vez en cuando
    if (step % 16 === 13) this.tone({ freq: 1500, to: 2400, dur: 0.06, type: 'sine', vol: 0.03, delay, dest });
  },
};

// ---------------------------------------------------------------- tema de Kronos
const KB_ROOT = 45; // La2
const KB_SCALE = [0, 2, 3, 5, 7, 8, 10];
const KB_PROG = [0, 0, 5, 4, 0, 0, 3, 4];
const kbdeg = mkDeg(KB_ROOT, KB_SCALE);
const KB_BRASS = [0, null, null, 0, 2, null, 0, null, 4, null, null, 3, 2, null, 0, null, 4, null, null, 4, 5, null, 4, null, 7, null, 6, null, 4, null, null, null];

const w9boss = {
  root: KB_ROOT,
  scale: KB_SCALE,
  bpm: 126,
  lead: 'sawtooth',
  bass: 'square',
  prog: KB_PROG,
  step(step, delay, stepDur, dest) {
    const i16 = step % 16;
    const bar = Math.floor(step / 16) % KB_PROG.length;
    const tr = KB_PROG[bar];
    // timbales de titán
    if (i16 === 0 || i16 === 3 || i16 === 8 || i16 === 10 || i16 === 11) {
      this.tone({ freq: 110, to: 36, dur: 0.22, type: 'sine', vol: 0.5, delay, dest });
      this.noise({ dur: 0.04, vol: 0.07, filter: 'lowpass', freq: 700, delay, dest });
    }
    if (i16 === 4 || i16 === 12) this.noise({ dur: 0.16, vol: 0.15, filter: 'bandpass', freq: 1500, q: 0.8, delay, dest });
    if (i16 === 14 || i16 === 15) this.noise({ dur: 0.06, vol: 0.08, filter: 'bandpass', freq: 2100, q: 1, delay, dest });
    this.noise({ dur: 0.02, vol: i16 % 2 ? 0.02 : 0.04, filter: 'highpass', freq: 7500, delay, dest });
    // bajo de piedra en quintas
    if (i16 % 2 === 0) {
      const d = i16 % 8 === 6 ? 4 : 0;
      this.tone({ freq: NOTE(kbdeg(tr + d) - 12), dur: stepDur * 1.7, type: 'square', vol: 0.085, delay, dest, attack: 0.006 });
      this.tone({ freq: NOTE(kbdeg(tr + d) - 12), dur: stepDur * 1.7, type: 'sine', vol: 0.2, delay, dest, attack: 0.006 });
    }
    // metales graves
    const b = KB_BRASS[step % 32];
    if (b != null) {
      const f = NOTE(kbdeg(tr + b) + 12);
      this.tone({ freq: f, dur: stepDur * 1.6, type: 'sawtooth', vol: 0.06, delay, dest, attack: 0.02 });
      this.tone({ freq: f / 2, dur: stepDur * 1.6, type: 'sawtooth', vol: 0.045, delay, dest, attack: 0.02, detune: 8 });
    }
    // campana de runa al empezar cada compás
    if (i16 === 0) {
      const f = NOTE(kbdeg(tr + 4) + 24);
      this.tone({ freq: f, dur: stepDur * 6, type: 'sine', vol: 0.05, delay, dest, attack: 0.004 });
      this.tone({ freq: f * 2.01, dur: stepDur * 3, type: 'sine', vol: 0.02, delay, dest, attack: 0.004 });
      [0, 2, 4].forEach((o) => this.tone({ freq: NOTE(kbdeg(tr + o)), dur: stepDur * 15, type: 'triangle', vol: 0.035, delay, dest, attack: 0.2 }));
    }
  },
};

const sfx = {
  // ------------------------------------------------------------ enemigos
  w9_clang(k) {
    this.tone({ freq: 620, dur: 0.22, type: 'square', vol: 0.06 * k });
    this.tone({ freq: 1480, dur: 0.3, type: 'sine', vol: 0.1 * k });
    this.noise({ dur: 0.06, vol: 0.18 * k, filter: 'highpass', freq: 3000 });
  },
  w9_pick(k) {
    this.tone({ freq: 2100, dur: 0.08, type: 'triangle', vol: 0.12 * k });
    this.noise({ dur: 0.05, vol: 0.15 * k, filter: 'bandpass', freq: 3600, q: 3 });
  },
  w9_miner_hit(k) {
    this.tone({ freq: 300, to: 180, dur: 0.14, type: 'square', vol: 0.08 * k });
    this.noise({ dur: 0.08, vol: 0.12 * k, filter: 'bandpass', freq: 1800, q: 2 });
  },
  w9_miner_down(k) {
    this.noise({ dur: 0.3, vol: 0.2 * k, filter: 'highpass', freq: 2200 });
    this.tone({ freq: 520, to: 110, dur: 0.4, type: 'square', vol: 0.07 * k });
  },
  w9_dig(k) {
    this.noise({ dur: 0.45, vol: 0.2 * k, filter: 'lowpass', freq: 900, to: 250 });
    this.tone({ freq: 180, to: 70, dur: 0.4, type: 'sine', vol: 0.16 * k });
  },
  w9_worm_out(k) {
    this.noise({ dur: 0.3, vol: 0.18 * k, filter: 'lowpass', freq: 300, to: 1100 });
    this.tone({ freq: 140, to: 420, dur: 0.24, type: 'sine', vol: 0.18 * k, delay: 0.04 });
  },
  w9_worm_hit(k) {
    this.tone({ freq: 260, to: 150, dur: 0.18, type: 'sine', vol: 0.16 * k });
    this.noise({ dur: 0.1, vol: 0.08 * k, filter: 'lowpass', freq: 800 });
  },
  w9_worm_down(k) {
    this.tone({ freq: 420, to: 90, dur: 0.5, type: 'sine', vol: 0.2 * k });
    this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'lowpass', freq: 700 });
  },
  w9_scuttle(k) {
    for (let i = 0; i < 6; i++) this.noise({ dur: 0.03, vol: 0.1 * k, filter: 'bandpass', freq: 2600 + (i % 2) * 700, q: 4, delay: i * 0.07 });
  },
  w9_scorp_hit(k) {
    this.tone({ freq: 880, to: 500, dur: 0.1, type: 'triangle', vol: 0.1 * k });
    this.noise({ dur: 0.08, vol: 0.12 * k, filter: 'bandpass', freq: 1200, q: 2 });
  },
  w9_scorp_down(k) {
    this.noise({ dur: 0.35, vol: 0.22 * k, filter: 'lowpass', freq: 1400, to: 300 });
    this.tone({ freq: 1600, to: 600, dur: 0.3, type: 'sine', vol: 0.08 * k });
  },
  w9_crystal(k) {
    for (let i = 0; i < 4; i++) this.tone({ freq: 1800 + Math.random() * 2200, dur: 0.2, type: 'sine', vol: 0.07 * k, delay: i * 0.035 });
    this.noise({ dur: 0.2, vol: 0.16 * k, filter: 'highpass', freq: 4000 });
  },
  w9_golem_down(k) {
    for (let i = 0; i < 7; i++) this.tone({ freq: 1200 + Math.random() * 2800, dur: 0.3, type: 'sine', vol: 0.06 * k, delay: i * 0.05 });
    this.noise({ dur: 0.5, vol: 0.2 * k, filter: 'highpass', freq: 3000 });
    this.tone({ freq: 160, to: 50, dur: 0.5, type: 'sine', vol: 0.2 * k });
  },
  w9_flap(k) {
    this.noise({ dur: 0.28, vol: 0.26 * k, filter: 'bandpass', freq: 500, to: 1600, q: 0.7 });
    this.noise({ dur: 0.22, vol: 0.16 * k, filter: 'bandpass', freq: 600, to: 1400, q: 0.7, delay: 0.16 });
  },
  w9_bat_hit(k) {
    this.tone({ freq: 2600, to: 3400, dur: 0.1, type: 'sine', vol: 0.08 * k });
  },
  w9_bat_down(k) {
    this.tone({ freq: 3000, to: 900, dur: 0.4, type: 'sine', vol: 0.1 * k });
    this.noise({ dur: 0.2, vol: 0.1 * k, filter: 'bandpass', freq: 900, q: 1 });
  },
  w9_rune(k) {
    this.tone({ freq: 880, to: 440, dur: 0.3, type: 'sine', vol: 0.14 * k });
    this.tone({ freq: 1320, to: 660, dur: 0.3, type: 'triangle', vol: 0.06 * k, delay: 0.03 });
  },
  w9_shield(k) {
    this.tone({ freq: 520, dur: 0.25, type: 'sine', vol: 0.16 * k });
    this.tone({ freq: 780, dur: 0.3, type: 'sine', vol: 0.1 * k, delay: 0.02 });
    this.noise({ dur: 0.05, vol: 0.12 * k, filter: 'highpass', freq: 2500 });
  },
  w9_shield_break(k) {
    this.noise({ dur: 0.4, vol: 0.24 * k, filter: 'highpass', freq: 2000 });
    this.tone({ freq: 900, to: 180, dur: 0.45, type: 'sawtooth', vol: 0.08 * k });
    for (let i = 0; i < 4; i++) this.tone({ freq: 1400 + i * 300, dur: 0.16, type: 'sine', vol: 0.06 * k, delay: 0.05 * i });
  },
  w9_guard_hit(k) {
    this.noise({ dur: 0.1, vol: 0.16 * k, filter: 'lowpass', freq: 900 });
    this.tone({ freq: 150, to: 90, dur: 0.14, type: 'sine', vol: 0.16 * k });
  },
  w9_guard_down(k) {
    this.noise({ dur: 0.55, vol: 0.28 * k, filter: 'lowpass', freq: 1000, to: 200 });
    this.tone({ freq: 120, to: 40, dur: 0.6, type: 'sine', vol: 0.26 * k });
  },
  // ------------------------------------------------------------ mecánicas
  w9_rumble(k) {
    this.noise({ dur: 0.9, vol: 0.22 * k, filter: 'lowpass', freq: 220, to: 90 });
    this.tone({ freq: 60, to: 44, dur: 0.9, type: 'sine', vol: 0.22 * k });
  },
  w9_boulder(k) {
    this.noise({ dur: 0.5, vol: 0.12 * k, filter: 'bandpass', freq: 1400, to: 300, q: 0.8 });
    this.noise({ dur: 0.5, vol: 0.4 * k, filter: 'lowpass', freq: 700, to: 100, delay: 0.5 });
    this.tone({ freq: 85, to: 34, dur: 0.5, type: 'sine', vol: 0.45 * k, delay: 0.5 });
  },
  w9_crack(k) {
    for (let i = 0; i < 4; i++) this.noise({ dur: 0.05, vol: 0.2 * k, filter: 'bandpass', freq: 1500 + Math.random() * 1500, q: 3, delay: i * 0.07 + Math.random() * 0.03 });
    this.tone({ freq: 140, to: 80, dur: 0.3, type: 'sine', vol: 0.14 * k });
  },
  w9_collapse(k) {
    this.noise({ dur: 0.8, vol: 0.34 * k, filter: 'lowpass', freq: 1100, to: 120 });
    this.tone({ freq: 100, to: 30, dur: 0.8, type: 'sine', vol: 0.32 * k });
  },
  w9_fuse(k) {
    for (let i = 0; i < 5; i++) this.tone({ freq: 1200 + i * 260, dur: 0.05, type: 'square', vol: 0.05 * k, delay: i * 0.055 });
  },
  w9_boom(k) {
    this.tone({ freq: 2400, to: 500, dur: 0.25, type: 'sine', vol: 0.12 * k });
    for (let i = 0; i < 3; i++) this.tone({ freq: 1500 + Math.random() * 2500, dur: 0.25, type: 'sine', vol: 0.05 * k, delay: 0.04 * i });
    this.noise({ dur: 0.3, vol: 0.18 * k, filter: 'highpass', freq: 3500 });
  },
  w9_lift(k) {
    for (let i = 0; i < 8; i++) this.noise({ dur: 0.04, vol: 0.09 * k, filter: 'bandpass', freq: 2200 + (i % 3) * 400, q: 5, delay: i * 0.13 });
    this.tone({ freq: 70, to: 90, dur: 1.0, type: 'sawtooth', vol: 0.035 * k });
  },
  w9_lift_stop(k) {
    this.tone({ freq: 420, dur: 0.1, type: 'square', vol: 0.05 * k });
    this.noise({ dur: 0.08, vol: 0.14 * k, filter: 'lowpass', freq: 900 });
  },
  w9_stal_crack(k) {
    this.noise({ dur: 0.06, vol: 0.2 * k, filter: 'bandpass', freq: 2600, q: 3 });
    this.noise({ dur: 0.06, vol: 0.16 * k, filter: 'bandpass', freq: 1900, q: 3, delay: 0.12 });
  },
  w9_stal_fall(k) {
    this.tone({ freq: 1400, to: 300, dur: 0.4, type: 'sine', vol: 0.09 * k });
    this.noise({ dur: 0.35, vol: 0.1 * k, filter: 'bandpass', freq: 1800, to: 600, q: 1 });
  },
  // ------------------------------------------------------------ Kronos
  w9_roar(k) {
    this.tone({ freq: 95, to: 55, dur: 1.0, type: 'sawtooth', vol: 0.2 * k });
    this.tone({ freq: 142, to: 70, dur: 1.0, type: 'sawtooth', vol: 0.1 * k, detune: 14 });
    this.noise({ dur: 1.0, vol: 0.2 * k, filter: 'lowpass', freq: 500, to: 180 });
  },
  w9_fist(k) {
    this.noise({ dur: 0.4, vol: 0.2 * k, filter: 'bandpass', freq: 300, to: 1300, q: 0.8 });
    this.tone({ freq: 90, to: 200, dur: 0.4, type: 'sine', vol: 0.12 * k });
  },
  w9_slam(k) {
    this.noise({ dur: 0.6, vol: 0.45 * k, filter: 'lowpass', freq: 900, to: 90 });
    this.tone({ freq: 75, to: 28, dur: 0.6, type: 'sine', vol: 0.5 * k });
    this.noise({ dur: 0.12, vol: 0.2 * k, filter: 'highpass', freq: 2500 });
  },
  w9_stomp(k) {
    this.tone({ freq: 65, to: 30, dur: 0.7, type: 'sine', vol: 0.45 * k });
    this.noise({ dur: 0.7, vol: 0.3 * k, filter: 'lowpass', freq: 400, to: 80 });
  },
  w9_regrow(k) {
    for (let i = 0; i < 6; i++) this.tone({ freq: 400 + i * 180, dur: 0.14, type: 'triangle', vol: 0.07 * k, delay: i * 0.07 });
    this.noise({ dur: 0.5, vol: 0.14 * k, filter: 'lowpass', freq: 300, to: 900 });
  },
  w9_part(k) {
    this.noise({ dur: 0.5, vol: 0.34 * k, filter: 'lowpass', freq: 1500, to: 200 });
    this.tone({ freq: 220, to: 60, dur: 0.5, type: 'square', vol: 0.08 * k });
    for (let i = 0; i < 3; i++) this.tone({ freq: 1600 + i * 500, dur: 0.2, type: 'sine', vol: 0.05 * k, delay: 0.04 * i });
  },
};

export default { sfx, music: { w9, w9boss } };
