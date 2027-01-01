// Sonidos y música 4.0: Torre del Caos y Supervivencia (agente tower-survival). Formato de audio/world8.js.
//   tw_floor     empieza un piso            tw_clear   piso superado          tw_end   fin de la carrera
//   sv_wave      llega una oleada           sv_clear   oleada superada        sv_boss  llega el jefe final
//   sv_choice    aparece la elección        sv_upgrade mejora elegida
// Música: 'tower' (misteriosa, menor, con pulso) y 'survival' (marcha de coliseo, animada).
export default {
  sfx: {
    tw_floor(k) {
      [196, 262, 330].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: i * 0.09 }));
      this.noise({ dur: 0.25, vol: 0.05 * k, filter: 'bandpass', freq: 500, to: 1800, q: 1.5 });
    },
    tw_clear(k) {
      [392, 523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.1 * k, delay: i * 0.08 }));
    },
    tw_end(k) {
      [523, 440, 349, 262].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'sine', vol: 0.1 * k, delay: i * 0.16 }));
    },
    sv_wave(k) {
      this.tone({ freq: 147, dur: 0.18, type: 'sawtooth', vol: 0.06 * k });
      this.tone({ freq: 220, dur: 0.18, type: 'sawtooth', vol: 0.06 * k, delay: 0.14 });
      this.tone({ freq: 294, dur: 0.4, type: 'triangle', vol: 0.1 * k, delay: 0.28 });
      this.noise({ dur: 0.12, vol: 0.06 * k, filter: 'lowpass', freq: 300 });
    },
    sv_clear(k) {
      [523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'square', vol: 0.045 * k, delay: i * 0.07 }));
      this.tone({ freq: 1047, dur: 0.35, type: 'triangle', vol: 0.1 * k, delay: 0.22 });
    },
    sv_boss(k) {
      [110, 104, 98].forEach((f, i) => this.tone({ freq: f, dur: 0.35, type: 'sawtooth', vol: 0.08 * k, delay: i * 0.3 }));
      this.noise({ dur: 0.9, vol: 0.05 * k, filter: 'lowpass', freq: 200, to: 900 });
    },
    sv_choice(k) {
      [659, 784, 988].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.08 * k, delay: i * 0.06 }));
    },
    sv_upgrade(k) {
      this.tone({ freq: 440, to: 1320, dur: 0.3, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 1760, dur: 0.25, type: 'sine', vol: 0.07 * k, delay: 0.25 });
    },
  },
  music: {
    tower: { root: 57, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 104, lead: 'triangle', bass: 'sine', prog: [0, 5, 3, 4, 0, 5, 6, 4] },
    survival: { root: 62, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 126, lead: 'square', bass: 'sawtooth', prog: [0, 3, 4, 0, 5, 3, 4, 4] },
  },
};
