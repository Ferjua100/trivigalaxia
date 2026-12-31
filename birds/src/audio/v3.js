// SONIDOS 3.0 comunes (fundación). Formato de audio/world8.js. Los usan los sistemas de exploración.
//   v3_discover   fanfarria corta de "¡secreto descubierto!"
//   v3_unlock     candado que se abre
//   v3_mechanism  engranaje/palanca

export default {
  sfx: {
    v3_discover(k) {
      [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.11 * k, delay: i * 0.09 }));
      this.tone({ freq: 1568, to: 2093, dur: 0.5, type: 'sine', vol: 0.07 * k, delay: 0.45 });
    },
    v3_unlock(k) {
      this.noise({ dur: 0.05, vol: 0.12 * k, filter: 'highpass', freq: 3000 });
      this.tone({ freq: 660, to: 990, dur: 0.14, type: 'square', vol: 0.06 * k, delay: 0.05 });
      this.tone({ freq: 1320, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: 0.16 });
    },
    v3_mechanism(k) {
      for (let i = 0; i < 4; i++) this.noise({ dur: 0.04, vol: 0.09 * k, filter: 'bandpass', freq: 900 + i * 150, q: 5, delay: i * 0.07 });
      this.tone({ freq: 196, to: 147, dur: 0.3, type: 'sawtooth', vol: 0.05 * k, delay: 0.05 });
    },
  },
  music: {},
};
