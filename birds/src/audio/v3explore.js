// SONIDOS 3.0 — archivo del agente "pickups" (prefijo pk_). Formato de audio/world8.js.
// Todo sintetizado (WebAudio), volúmenes suaves para niños.
//   pk_pick          objeto recogido (reliquia, estrella dorada, mapa)
//   pk_gem           gema de colección (tintineo de cristal)
//   pk_key           llave (metálico) / llave usada en una cerradura
//   pk_fragment      fragmento del artefacto (acorde misterioso)
//   pk_artifact      el artefacto se completa (fanfarria)
//   pk_reveal        aparece un objeto escondido tras una estructura
//   pk_lock_rattle   un pájaro golpea un candado cerrado
//   pk_lock_open_ui  se abre el panel del candado matemático
//   pk_lock_click    un acierto del candado (sube de tono con opts.index)
//   pk_chest_rattle  el cofre tiembla antes de abrirse
//   pk_chest_open    tapa del cofre + brillo
//   pk_rebirth       el Fénix renace (llamarada + subida)
//   launch_phoenix   lanzamiento del Fénix
//   pk_badge         insignia de explorador
//   pk_hint          pista revelada

export default {
  sfx: {
    pk_pick(k) {
      [784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.09 * k, delay: i * 0.06 }));
    },
    pk_gem(k) {
      [1568, 2093, 2637].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'sine', vol: 0.07 * k, delay: i * 0.05 }));
      this.noise({ dur: 0.05, vol: 0.05 * k, filter: 'highpass', freq: 5000 });
    },
    pk_key(k) {
      this.noise({ dur: 0.04, vol: 0.1 * k, filter: 'highpass', freq: 3500 });
      this.tone({ freq: 1760, dur: 0.12, type: 'square', vol: 0.04 * k, delay: 0.02 });
      this.tone({ freq: 2349, dur: 0.2, type: 'sine', vol: 0.07 * k, delay: 0.09 });
    },
    pk_fragment(k) {
      [392, 494, 587, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.5, type: 'sine', vol: 0.07 * k, delay: i * 0.08 }));
      this.tone({ freq: 1568, to: 2349, dur: 0.6, type: 'triangle', vol: 0.05 * k, delay: 0.3 });
    },
    pk_artifact(k) {
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'triangle', vol: 0.1 * k, delay: i * 0.1 }));
      [1047, 1319, 1568].forEach((f) => this.tone({ freq: f, dur: 0.9, type: 'sine', vol: 0.06 * k, delay: 0.62 }));
      this.noise({ dur: 0.5, vol: 0.05 * k, filter: 'highpass', freq: 4500, delay: 0.6 });
    },
    pk_reveal(k) {
      this.tone({ freq: 523, to: 1047, dur: 0.22, type: 'triangle', vol: 0.09 * k });
      this.tone({ freq: 1568, dur: 0.25, type: 'sine', vol: 0.06 * k, delay: 0.18 });
    },
    pk_lock_rattle(k) {
      for (let i = 0; i < 3; i++) this.noise({ dur: 0.04, vol: 0.1 * k, filter: 'bandpass', freq: 1800 + i * 300, q: 6, delay: i * 0.07 });
      this.tone({ freq: 220, dur: 0.1, type: 'square', vol: 0.04 * k });
    },
    pk_lock_open_ui(k) {
      this.tone({ freq: 440, to: 660, dur: 0.14, type: 'triangle', vol: 0.07 * k });
      this.tone({ freq: 880, dur: 0.16, type: 'sine', vol: 0.05 * k, delay: 0.12 });
    },
    pk_lock_click(k, opts = {}) {
      const n = Math.max(1, Math.min(8, opts.index || 1));
      this.noise({ dur: 0.03, vol: 0.09 * k, filter: 'highpass', freq: 3000 });
      this.tone({ freq: 520 + n * 90, dur: 0.14, type: 'triangle', vol: 0.09 * k, delay: 0.02 });
    },
    pk_chest_rattle(k) {
      for (let i = 0; i < 5; i++) this.noise({ dur: 0.05, vol: (0.07 + i * 0.015) * k, filter: 'bandpass', freq: 500 + i * 120, q: 3, delay: i * 0.07 });
    },
    pk_chest_open(k) {
      this.tone({ freq: 160, to: 320, dur: 0.22, type: 'sawtooth', vol: 0.05 * k });
      this.noise({ dur: 0.12, vol: 0.1 * k, filter: 'lowpass', freq: 900 });
      [659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.24, type: 'triangle', vol: 0.09 * k, delay: 0.14 + i * 0.07 }));
      this.noise({ dur: 0.4, vol: 0.04 * k, filter: 'highpass', freq: 6000, delay: 0.2 });
    },
    pk_rebirth(k) {
      this.noise({ dur: 0.35, vol: 0.14 * k, filter: 'bandpass', freq: 700, q: 1.2 });
      this.tone({ freq: 196, to: 784, dur: 0.4, type: 'sawtooth', vol: 0.06 * k });
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.08 * k, delay: 0.22 + i * 0.06 }));
    },
    launch_phoenix(k) {
      this.noise({ dur: 0.22, vol: 0.1 * k, filter: 'bandpass', freq: 1200, q: 1.5 });
      this.tone({ freq: 523, to: 1047, dur: 0.25, type: 'triangle', vol: 0.07 * k });
    },
    pk_badge(k) {
      [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'square', vol: 0.045 * k, delay: i * 0.09 }));
      this.tone({ freq: 1568, dur: 0.5, type: 'sine', vol: 0.07 * k, delay: 0.38 });
    },
    pk_hint(k) {
      this.tone({ freq: 880, dur: 0.1, type: 'sine', vol: 0.08 * k });
      this.tone({ freq: 1319, dur: 0.24, type: 'sine', vol: 0.08 * k, delay: 0.1 });
    },
  },
  music: {},
};
