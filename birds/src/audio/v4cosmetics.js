// Sonidos 4.0: cosméticos 4.0 (dueño: agente cosmetics). Formato de audio/world8.js.
//   cos4_fire     onda de fuego            cos4_ice      explosión de hielo        cos4_coins   lluvia de monedas
//   cos4_portal   portal que absorbe       cos4_galaxy   impacto galáctico
//   cos4_equip    ponerse una prenda       cos4_unequip  quitársela                cos4_locked  prenda bloqueada
//   cos4_save     conjunto guardado        cos4_launch   lanzamiento de prueba del vestidor
export default {
  sfx: {
    cos4_fire(k) {
      this.noise({ dur: 0.45, vol: 0.16 * k, filter: 'lowpass', freq: 500, to: 2600 });
      this.tone({ freq: 160, to: 70, dur: 0.4, type: 'sawtooth', vol: 0.09 * k });
    },
    cos4_ice(k) {
      [2637, 3136, 3951, 2093].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'sine', vol: 0.08 * k, delay: i * 0.035 }));
      this.noise({ dur: 0.18, vol: 0.1 * k, filter: 'highpass', freq: 6000 });
    },
    cos4_coins(k) {
      [1568, 2093, 1760, 2349, 2093, 2637].forEach((f, i) => this.tone({ freq: f, dur: 0.09, type: 'square', vol: 0.05 * k, delay: i * 0.06 }));
      this.tone({ freq: 3136, dur: 0.3, type: 'sine', vol: 0.06 * k, delay: 0.36 });
    },
    cos4_portal(k) {
      this.tone({ freq: 90, to: 520, dur: 0.7, type: 'sine', vol: 0.12 * k });
      this.tone({ freq: 180, to: 1040, dur: 0.7, type: 'triangle', vol: 0.06 * k });
      this.noise({ dur: 0.7, vol: 0.08 * k, filter: 'bandpass', freq: 300, to: 2400, q: 3 });
      this.tone({ freq: 880, to: 110, dur: 0.22, type: 'sawtooth', vol: 0.1 * k, delay: 0.82 });
      this.noise({ dur: 0.2, vol: 0.14 * k, filter: 'lowpass', freq: 900, delay: 0.84 });
    },
    cos4_galaxy(k) {
      [392, 494, 587, 784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.5, type: 'sine', vol: 0.07 * k, delay: i * 0.07 }));
      this.noise({ dur: 0.9, vol: 0.06 * k, filter: 'bandpass', freq: 500, to: 3000, q: 1.5 });
    },
    cos4_equip(k) {
      this.tone({ freq: 660, to: 990, dur: 0.09, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 1320, dur: 0.12, type: 'sine', vol: 0.07 * k, delay: 0.07 });
    },
    cos4_unequip(k) {
      this.tone({ freq: 700, to: 420, dur: 0.12, type: 'triangle', vol: 0.09 * k });
    },
    cos4_locked(k) {
      this.tone({ freq: 220, dur: 0.07, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 196, dur: 0.1, type: 'square', vol: 0.06 * k, delay: 0.09 });
    },
    cos4_save(k) {
      [784, 988, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.09 * k, delay: i * 0.07 }));
    },
    cos4_launch(k) {
      this.noise({ dur: 0.3, vol: 0.1 * k, filter: 'bandpass', freq: 500, to: 2000, q: 1.2 });
      this.tone({ freq: 300, to: 700, dur: 0.2, type: 'sine', vol: 0.06 * k });
    },
  },
  music: {},
};
