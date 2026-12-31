// Sonidos 4.0: álbum (agente `album`). Formato de audio/world8.js.
//   album_page     pasar de sección (hoja de papel)
//   album_card     elegir una tarjeta
//   album_claim    reclamar una recompensa de colección
//   album_shake    la silueta misteriosa tiembla (pantalla de descubrimiento)
//   album_reveal   ¡pájaro nuevo! fanfarria corta
export default {
  sfx: {
    album_page(k = 1) {
      this.noise({ dur: 0.16, vol: 0.1 * k, filter: 'bandpass', freq: 1800, to: 700, q: 1.2 });
      this.tone({ freq: 520, to: 660, dur: 0.08, type: 'triangle', vol: 0.04 * k, delay: 0.05 });
    },
    album_card(k = 1) {
      this.tone({ freq: 660, dur: 0.07, type: 'triangle', vol: 0.08 * k });
      this.tone({ freq: 990, dur: 0.1, type: 'sine', vol: 0.06 * k, delay: 0.05 });
    },
    album_claim(k = 1) {
      [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.09 * k, delay: i * 0.07 }));
      this.noise({ dur: 0.25, vol: 0.05 * k, filter: 'highpass', freq: 5000, delay: 0.28 });
    },
    album_shake(k = 1) {
      this.tone({ freq: 150, to: 110, dur: 0.09, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.06, vol: 0.08 * k, filter: 'bandpass', freq: 600, q: 3 });
    },
    album_reveal(k = 1) {
      this.noise({ dur: 0.3, vol: 0.1 * k, filter: 'highpass', freq: 3000, to: 8000 });
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: i === 5 ? 0.5 : 0.14, type: 'triangle', vol: 0.1 * k, delay: 0.08 + i * 0.09 }));
      [523, 659, 784].forEach((f) => this.tone({ freq: f, dur: 0.7, type: 'sine', vol: 0.05 * k, delay: 0.62 }));
    },
  },
  music: {},
};
