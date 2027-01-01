// SONIDOS 3.0 — archivo del agente "scenery". Formato de audio/world8.js:
//   export default { sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }, music: { tema: {...} } }
// audio/index.js los registra al arrancar. Todo sintetizado (WebAudio), volúmenes suaves para niños.
//
//   sc_portal     remolino del portal (transición a un secreto, ui/fx/Portal)
//   sc_portal_open  el portal se abre del todo
//   sc_discover   destello de descubrimiento (ui/fx/Discovery.burst)
//   sc_firework   fuego artificial (opts.pitch 0..1)
//   sc_sparkle    lluvia de brillos (3 estrellas)
//   sc_secret_win fanfarria misteriosa de «secreto superado»
//   sc_boss_win   fanfarria grande de «jefe derrotado»
//   sc_perfect    remate de «¡Perfecto!»

const N = (n) => 440 * Math.pow(2, (n - 69) / 12);

export default {
  sfx: {
    sc_portal(k) {
      this.noise({ dur: 0.55, vol: 0.14 * k, filter: 'bandpass', freq: 300, to: 2400, q: 1.2, attack: 0.08 });
      this.tone({ freq: N(57), to: N(81), dur: 0.5, type: 'sine', vol: 0.1 * k, attack: 0.05 });
      this.tone({ freq: N(64), to: N(88), dur: 0.5, type: 'triangle', vol: 0.05 * k, delay: 0.06 });
    },
    sc_portal_open(k) {
      this.tone({ freq: N(52), to: N(76), dur: 0.7, type: 'sine', vol: 0.11 * k, attack: 0.1 });
      [76, 83, 88].forEach((n, i) => this.tone({ freq: N(n), dur: 0.5, type: 'triangle', vol: 0.07 * k, delay: 0.3 + i * 0.09 }));
      this.noise({ dur: 0.8, vol: 0.08 * k, filter: 'bandpass', freq: 800, to: 3200, q: 2, attack: 0.2 });
    },
    sc_discover(k) {
      this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'highpass', freq: 2500, attack: 0.02 });
      [72, 76, 79, 84, 88].forEach((n, i) => this.tone({ freq: N(n), dur: 0.3, type: 'triangle', vol: 0.09 * k, delay: i * 0.07 }));
      this.tone({ freq: N(96), dur: 0.6, type: 'sine', vol: 0.06 * k, delay: 0.38 });
    },
    sc_firework(k, opts = {}) {
      const p = opts.pitch ?? Math.random();
      this.tone({ freq: 500 + p * 300, to: 1400 + p * 600, dur: 0.22, type: 'sine', vol: 0.05 * k });
      this.noise({ dur: 0.4, vol: 0.13 * k, filter: 'bandpass', freq: 1800 + p * 1600, q: 0.8, delay: 0.22 });
      this.noise({ dur: 0.6, vol: 0.05 * k, filter: 'highpass', freq: 5000, delay: 0.3, attack: 0.05 });
    },
    sc_sparkle(k) {
      for (let i = 0; i < 7; i++) this.tone({ freq: N(84 + [0, 4, 7, 12, 7, 16, 12][i]), dur: 0.16, type: 'sine', vol: 0.05 * k, delay: i * 0.06 });
    },
    sc_secret_win(k) {
      [[57, 0], [64, 0.12], [69, 0.24], [72, 0.36], [76, 0.48], [81, 0.66]].forEach(([n, d]) => this.tone({ freq: N(n), dur: 0.36, type: 'triangle', vol: 0.1 * k, delay: d }));
      this.tone({ freq: N(45), dur: 1.1, type: 'sine', vol: 0.1 * k });
      this.noise({ dur: 0.9, vol: 0.06 * k, filter: 'bandpass', freq: 1200, to: 4200, q: 2, delay: 0.5, attack: 0.2 });
    },
    sc_boss_win(k) {
      [[60, 0], [60, 0.14], [60, 0.28], [67, 0.42], [64, 0.7], [67, 0.84], [72, 0.98]].forEach(([n, d]) => {
        this.tone({ freq: N(n), dur: 0.3, type: 'square', vol: 0.055 * k, delay: d });
        this.tone({ freq: N(n - 12), dur: 0.3, type: 'triangle', vol: 0.09 * k, delay: d });
      });
      this.noise({ dur: 0.25, vol: 0.16 * k, filter: 'lowpass', freq: 300, delay: 0.98 });
      this.tone({ freq: N(84), dur: 0.9, type: 'sine', vol: 0.06 * k, delay: 1.0 });
    },
    sc_perfect(k) {
      [79, 84, 88, 91, 96].forEach((n, i) => this.tone({ freq: N(n), dur: 0.26, type: 'triangle', vol: 0.085 * k, delay: i * 0.08 }));
      this.tone({ freq: N(72), dur: 0.7, type: 'sine', vol: 0.07 * k, delay: 0.1 });
    },
  },
  music: {},
};
