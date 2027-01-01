// Sonidos 4.0: mapa del endgame (agente endgame-hub). Formato de audio/world8.js.
//   Música 'endgame_hub': tema cósmico y tranquilo del mapa de las cuatro islas (pad, arpegio de estrellas, bajo suave
//   y una melodía de campanillas que entra en la segunda vuelta).
//   eh_island      toque en una isla abierta            eh_locked     isla o modo todavía cerrado
//   eh_open        se abre un panel (mundo, guaridas, colección)
//   eh_portal      el portal legendario empieza a girar (cinemática)
//   eh_burst       el portal se abre del todo
//   eh_reveal      aparece una isla en la cinemática (opts.index 0-3: cada una más aguda)
//   eh_fanfare     «¡Mundo completado!» / colección completada
//   eh_claim       se recoge el premio de la colección
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const ROOT = 57; // La3
const SCALE = [0, 2, 4, 7, 9]; // pentatónica mayor: siempre suena bien
const PROG = [0, 3, 2, 4, 0, 3, 1, 4];
const deg = (d) => {
  const n = SCALE.length;
  return ROOT + SCALE[((d % n) + n) % n] + Math.floor(d / n) * 12;
};
const MELODY = [4, null, null, 5, null, 7, null, null, 6, null, 5, null, 4, null, null, null, 7, null, null, 8, null, 7, null, 5, 4, null, null, 2, 4, null, null, null];

const endgameHub = {
  root: ROOT,
  scale: SCALE,
  bpm: 84,
  lead: 'sine',
  bass: 'sine',
  prog: PROG,
  step(step, delay, stepDur, dest) {
    const bar = Math.floor(step / 8) % PROG.length;
    const inBar = step % 8;
    const chord = PROG[bar];
    // pad
    if (inBar === 0) [0, 2, 4].forEach((o) => this.tone({ freq: NOTE(deg(chord + o)), dur: stepDur * 7.8, type: 'sine', vol: 0.045, delay, dest, attack: 0.4 }));
    // bajo suave
    if (inBar === 0 || inBar === 5) this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 3, type: 'sine', vol: 0.16, delay, dest, attack: 0.02 });
    // arpegio de estrellas
    const arp = [0, 2, 4, 7, 4, 2, 5, 2][inBar];
    const f = NOTE(deg(chord + arp) + 12);
    this.tone({ freq: f, dur: stepDur * 0.9, type: 'triangle', vol: 0.03, delay, dest, attack: 0.005 });
    if (inBar % 2 === 0) this.tone({ freq: f * 2, dur: stepDur * 0.6, type: 'sine', vol: 0.012, delay: delay + stepDur * 1.5, dest });
    // melodía de campanillas (a partir de la segunda vuelta)
    const m = MELODY[step % 32];
    if (m != null && Math.floor(step / 64) % 2 === 1) {
      const mf = NOTE(deg(chord + m - 4) + 24);
      this.tone({ freq: mf, dur: stepDur * 1.8, type: 'sine', vol: 0.06, delay, dest, attack: 0.01 });
      this.tone({ freq: mf * 2, dur: stepDur * 0.9, type: 'sine', vol: 0.015, delay, dest });
    }
    // brillo lejano
    if (step % 16 === 11) this.noise({ dur: 0.5, vol: 0.012, filter: 'highpass', freq: 7000, delay, dest });
  },
};

export default {
  sfx: {
    eh_island(k) {
      this.tone({ freq: 523, to: 784, dur: 0.12, type: 'triangle', vol: 0.09 * k });
      this.tone({ freq: 1047, dur: 0.2, type: 'sine', vol: 0.06 * k, delay: 0.08 });
    },
    eh_locked(k) {
      this.tone({ freq: 220, to: 160, dur: 0.16, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 180, to: 130, dur: 0.18, type: 'square', vol: 0.04 * k, delay: 0.12 });
    },
    eh_open(k) {
      this.noise({ dur: 0.12, vol: 0.05 * k, filter: 'highpass', freq: 3000 });
      [659, 880].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.07 * k, delay: i * 0.06 }));
    },
    eh_portal(k) {
      this.tone({ freq: 70, to: 240, dur: 1.6, type: 'sawtooth', vol: 0.06 * k, attack: 0.3 });
      this.tone({ freq: 140, to: 480, dur: 1.6, type: 'sine', vol: 0.07 * k, attack: 0.3 });
      this.noise({ dur: 1.6, vol: 0.05 * k, filter: 'bandpass', freq: 900, q: 1.5, attack: 0.4 });
    },
    eh_burst(k) {
      this.noise({ dur: 0.7, vol: 0.16 * k, filter: 'lowpass', freq: 1600 });
      this.tone({ freq: 90, to: 40, dur: 0.6, type: 'sine', vol: 0.25 * k });
      [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.5, type: 'triangle', vol: 0.07 * k, delay: 0.1 + i * 0.05 }));
    },
    eh_reveal(k, opts = {}) {
      const i = Math.max(0, Math.min(3, Number(opts.index) || 0));
      const base = [392, 494, 587, 784][i];
      this.tone({ freq: base, dur: 0.3, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: base * 1.5, dur: 0.4, type: 'sine', vol: 0.07 * k, delay: 0.08 });
      this.noise({ dur: 0.25, vol: 0.04 * k, filter: 'highpass', freq: 5000, delay: 0.05 });
    },
    eh_fanfare(k) {
      [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'square', vol: 0.05 * k, delay: i * 0.12 }));
      [784, 988, 1175].forEach((f) => this.tone({ freq: f, dur: 0.9, type: 'triangle', vol: 0.07 * k, delay: 0.5 }));
      this.noise({ dur: 0.6, vol: 0.04 * k, filter: 'highpass', freq: 6000, delay: 0.5 });
    },
    eh_claim(k) {
      [659, 784, 988, 1319, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.09 * k, delay: i * 0.07 }));
      this.tone({ freq: 2093, dur: 0.6, type: 'sine', vol: 0.06 * k, delay: 0.4 });
    },
  },
  music: { endgame_hub: endgameHub },
};
