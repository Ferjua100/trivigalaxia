// Sonidos y música del MUNDO 8 — Galaxia Multiplicadora (dueño: agente world8).
// audio/index.js registra { sfx, music } al arrancar. Todo sintetizado con WebAudio (this.tone / this.noise).
//
// Música 'galaxy' (world.music del mundo 8): tema propio con step() — bajo pulsante de sintetizador,
// arpegios brillantes tipo "chiptune espacial", pad suave y percusión ligera. Alegre y aventurero
// (escala lidia: suena a "descubrir planetas"), sin estridencias para niños.
//
// Efectos: w8_scan, w8_robot_move, w8_robot_break, w8_alien_hop, w8_armor_break, w8_drone_down,
// w8_float, w8_bonk, w8_meteor_warn, w8_meteor_fall, w8_magnet, w8_zap, w8_field_down.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// progresión (grados de la escala lidia de Mi) y arpegios por compás
const ROOT = 64; // Mi4
const SCALE = [0, 2, 4, 6, 7, 9, 11];
const PROG = [0, 4, 5, 3, 0, 4, 1, 4];
const deg = (d) => {
  const n = SCALE.length;
  const oct = Math.floor(d / n);
  return ROOT + SCALE[((d % n) + n) % n] + oct * 12;
};
// melodía de 32 corcheas (null = silencio), en grados relativos al acorde
const MELODY = [7, null, 9, 7, 11, null, 9, null, 7, 6, 4, null, 2, null, 4, null, 7, null, 9, 11, 12, null, 11, 9, 7, null, 9, null, 7, null, null, null];

const galaxy = {
  root: ROOT,
  scale: SCALE,
  bpm: 118,
  lead: 'triangle',
  bass: 'sawtooth',
  prog: PROG,
  step(step, delay, stepDur, dest) {
    const bar = Math.floor(step / 8) % PROG.length;
    const inBar = step % 8;
    const chord = PROG[bar];
    // bajo pulsante (corcheas) una octava y media abajo
    if (inBar % 2 === 0) {
      this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 1.6, type: 'sawtooth', vol: 0.07, delay, dest, attack: 0.008 });
      this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 1.6, type: 'sine', vol: 0.22, delay, dest, attack: 0.008 });
    }
    // pad suave al empezar el compás
    if (inBar === 0) {
      [0, 2, 4, 6].forEach((o) => this.tone({ freq: NOTE(deg(chord + o) - 12), dur: stepDur * 7.5, type: 'sine', vol: 0.045, delay, dest, attack: 0.25 }));
    }
    // arpegio brillante (semicorcheas simuladas con dos notas por corchea)
    const arp = [0, 2, 4, 7];
    const a1 = arp[inBar % 4];
    this.tone({ freq: NOTE(deg(chord + a1) + 12), dur: stepDur * 0.45, type: 'square', vol: 0.022, delay, dest, attack: 0.004 });
    this.tone({ freq: NOTE(deg(chord + arp[(inBar + 2) % 4]) + 12), dur: stepDur * 0.4, type: 'square', vol: 0.016, delay: delay + stepDur / 2, dest, attack: 0.004 });
    // melodía (cada 2 vueltas de la progresión entra una variación una octava arriba)
    const m = MELODY[step % 32];
    const thin = Math.floor(step / 64) % 2 === 1 && step % 3 === 1; // segunda vuelta: más aire
    if (m != null && !thin) {
      const up = Math.floor(step / 128) % 2 ? 12 : 0;
      this.tone({ freq: NOTE(deg(chord + m - 7) + up), dur: stepDur * 1.2, type: 'triangle', vol: 0.1, delay, dest, attack: 0.01 });
      // eco espacial
      this.tone({ freq: NOTE(deg(chord + m - 7) + up + 12), dur: stepDur * 0.8, type: 'sine', vol: 0.025, delay: delay + stepDur * 1.5, dest, attack: 0.01 });
    }
    // percusión: bombo, charles y "zap" de caja
    if (inBar === 0 || inBar === 4) this.tone({ freq: 120, to: 45, dur: 0.18, type: 'sine', vol: 0.28, delay, dest });
    if (inBar % 2 === 1) this.noise({ dur: 0.035, vol: 0.05, filter: 'highpass', freq: 8000, delay, dest });
    if (inBar === 2 || inBar === 6) {
      this.noise({ dur: 0.1, vol: 0.08, filter: 'bandpass', freq: 2200, q: 1.2, delay, dest });
      this.tone({ freq: 900, to: 300, dur: 0.08, type: 'triangle', vol: 0.03, delay, dest });
    }
  },
};

const sfx = {
  w8_scan(k) {
    this.tone({ freq: 1400, to: 1800, dur: 0.08, type: 'sine', vol: 0.08 * k });
    this.tone({ freq: 1800, to: 1400, dur: 0.08, type: 'sine', vol: 0.08 * k, delay: 0.1 });
  },
  w8_robot_move(k) {
    this.tone({ freq: 880, dur: 0.06, type: 'square', vol: 0.05 * k });
    this.tone({ freq: 1320, dur: 0.06, type: 'square', vol: 0.05 * k, delay: 0.09 });
    this.noise({ dur: 0.5, vol: 0.05 * k, filter: 'bandpass', freq: 300, to: 500, q: 3, delay: 0.15 });
  },
  w8_robot_break(k) {
    this.noise({ dur: 0.25, vol: 0.2 * k, filter: 'highpass', freq: 2500 });
    this.tone({ freq: 600, to: 120, dur: 0.35, type: 'square', vol: 0.06 * k });
  },
  w8_alien_hop(k) {
    this.tone({ freq: 260, to: 900, dur: 0.22, type: 'sine', vol: 0.16 * k });
    this.tone({ freq: 520, to: 1800, dur: 0.18, type: 'triangle', vol: 0.06 * k, delay: 0.03 });
  },
  w8_armor_break(k) {
    this.tone({ freq: 1500, dur: 0.3, type: 'square', vol: 0.05 * k });
    this.tone({ freq: 2200, dur: 0.22, type: 'sine', vol: 0.09 * k, delay: 0.01 });
    this.noise({ dur: 0.3, vol: 0.22 * k, filter: 'bandpass', freq: 3500, q: 2 });
    this.tone({ freq: 400, to: 90, dur: 0.4, type: 'sawtooth', vol: 0.05 * k, delay: 0.05 });
  },
  w8_drone_down(k) {
    this.tone({ freq: 700, to: 150, dur: 0.7, type: 'sawtooth', vol: 0.05 * k });
    this.noise({ dur: 0.6, vol: 0.08 * k, filter: 'bandpass', freq: 1500, to: 300, q: 4 });
  },
  w8_float(k) {
    [660, 880, 990, 1320].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'sine', vol: 0.06 * k, delay: i * 0.06 }));
  },
  w8_bonk(k) {
    this.tone({ freq: 320, to: 180, dur: 0.15, type: 'square', vol: 0.06 * k });
    this.tone({ freq: 1600, dur: 0.12, type: 'sine', vol: 0.06 * k });
  },
  w8_meteor_warn(k) {
    for (let i = 0; i < 3; i++) this.tone({ freq: 980, dur: 0.09, type: 'square', vol: 0.04 * k, delay: i * 0.22 });
  },
  w8_meteor_fall(k) {
    this.noise({ dur: 0.55, vol: 0.2 * k, filter: 'bandpass', freq: 3000, to: 400, q: 1.5 });
    this.tone({ freq: 1200, to: 200, dur: 0.5, type: 'sine', vol: 0.06 * k });
  },
  w8_magnet(k) {
    this.tone({ freq: 110, dur: 0.5, type: 'sawtooth', vol: 0.06 * k });
    this.tone({ freq: 165, dur: 0.5, type: 'sine', vol: 0.1 * k });
    this.tone({ freq: 220, to: 440, dur: 0.4, type: 'triangle', vol: 0.05 * k, delay: 0.05 });
  },
  w8_zap(k) {
    this.noise({ dur: 0.18, vol: 0.18 * k, filter: 'highpass', freq: 3000 });
    this.tone({ freq: 2400, to: 600, dur: 0.15, type: 'sawtooth', vol: 0.04 * k });
  },
  w8_field_down(k) {
    this.tone({ freq: 1200, to: 80, dur: 0.9, type: 'sawtooth', vol: 0.06 * k });
    this.tone({ freq: 600, to: 60, dur: 0.9, type: 'sine', vol: 0.14 * k });
    this.noise({ dur: 0.5, vol: 0.12 * k, filter: 'lowpass', freq: 2000, to: 200, delay: 0.2 });
  },
};

export default { sfx, music: { galaxy } };
