// SONIDOS 4.0 comunes (fundación). Formato de audio/world8.js.
//   v4_revive       segunda vida de un enemigo ascendido
//   v4_chest_open   cofre que se abre (genérico; el agente chests-shop añade uno por categoría)
//   v4_reward       premio que aparece
//   v4_endgame      fanfarria «¡Endgame desbloqueado!»
//   v4_title        título o marco nuevo
export default {
  sfx: {
    v4_revive(k) {
      this.tone({ freq: 220, to: 880, dur: 0.35, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 1320, dur: 0.25, type: 'sine', vol: 0.08 * k, delay: 0.25 });
    },
    v4_chest_open(k) {
      this.noise({ dur: 0.09, vol: 0.12 * k, filter: 'bandpass', freq: 700, q: 2 });
      this.tone({ freq: 196, to: 392, dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: 0.05 });
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: 0.22 + i * 0.07 }));
    },
    v4_reward(k) {
      [659, 880, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.09 * k, delay: i * 0.06 }));
    },
    v4_endgame(k) {
      [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.11 * k, delay: i * 0.11 }));
      this.tone({ freq: 2093, dur: 0.7, type: 'sine', vol: 0.07 * k, delay: 0.8 });
    },
    v4_title(k) {
      [523, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.25, type: 'square', vol: 0.05 * k, delay: i * 0.1 }));
      this.tone({ freq: 1568, dur: 0.4, type: 'sine', vol: 0.08 * k, delay: 0.3 });
    },
  },
  music: {},
};
