// SONIDOS 3.0 — archivo de: events. Formato de audio/world8.js:
//   export default { sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }, music: { tema: {...} } }
// audio/index.js los registra al arrancar. Todo sintetizado (WebAudio), volúmenes suaves para niños.
//   v3_event_alert  aviso de evento (dos notas de campanilla + redoble suave)
//   v3_thunder      trueno lejano (tormenta)          v3_rumble       temblor / pasos de gigante
//   v3_meteor_warn  silbido de aviso                  v3_meteor_fall  meteorito cayendo
//   v3_thud         el gigante aterriza               v3_float        gravedad lunar
//   v3_cart         la fortaleza echa a rodar         v3_cart_stop    frena
//   v3_sparkle      aparece el cofre                  v3_chest_open   cofre abierto
//   v3_portal       portal (abrir / cruzar)           v3_boing        guante con muelle

const sfx = {
  v3_event_alert(k) {
    this.tone({ freq: 784, dur: 0.16, type: 'triangle', vol: 0.2 * k });
    this.tone({ freq: 1047, dur: 0.22, type: 'triangle', vol: 0.2 * k, delay: 0.14 });
    this.tone({ freq: 1319, dur: 0.3, type: 'sine', vol: 0.14 * k, delay: 0.3 });
    this.noise({ dur: 0.35, vol: 0.05 * k, filter: 'bandpass', freq: 2400, q: 2, delay: 0.02 });
  },
  v3_thunder(k) {
    this.noise({ dur: 1.1, vol: 0.3 * k, filter: 'lowpass', freq: 420, to: 70, q: 0.7 });
    this.tone({ freq: 70, to: 38, dur: 0.9, type: 'sine', vol: 0.22 * k, delay: 0.04 });
    this.noise({ dur: 0.12, vol: 0.14 * k, filter: 'highpass', freq: 2500 });
  },
  v3_rumble(k) {
    this.noise({ dur: 1.2, vol: 0.26 * k, filter: 'lowpass', freq: 160, to: 60, q: 0.8 });
    this.tone({ freq: 52, to: 40, dur: 1.0, type: 'triangle', vol: 0.2 * k });
  },
  v3_meteor_warn(k) {
    this.tone({ freq: 1400, to: 700, dur: 0.5, type: 'sine', vol: 0.12 * k });
    this.tone({ freq: 1400, to: 700, dur: 0.5, type: 'sine', vol: 0.1 * k, delay: 0.55 });
  },
  v3_meteor_fall(k) {
    this.noise({ dur: 0.6, vol: 0.2 * k, filter: 'bandpass', freq: 2600, to: 300, q: 1.4 });
    this.tone({ freq: 900, to: 140, dur: 0.6, type: 'sawtooth', vol: 0.06 * k });
  },
  v3_thud(k) {
    this.tone({ freq: 95, to: 36, dur: 0.4, type: 'sine', vol: 0.4 * k });
    this.noise({ dur: 0.3, vol: 0.25 * k, filter: 'lowpass', freq: 300, to: 80 });
  },
  v3_float(k) {
    this.tone({ freq: 330, to: 660, dur: 0.7, type: 'sine', vol: 0.14 * k });
    this.tone({ freq: 495, to: 990, dur: 0.7, type: 'sine', vol: 0.08 * k, delay: 0.12 });
  },
  v3_cart(k) {
    this.noise({ dur: 0.9, vol: 0.14 * k, filter: 'bandpass', freq: 240, to: 420, q: 2 });
    for (let i = 0; i < 4; i++) this.tone({ freq: 150 + i * 12, dur: 0.06, type: 'square', vol: 0.06 * k, delay: 0.1 + i * 0.18 });
  },
  v3_cart_stop(k) {
    this.noise({ dur: 0.35, vol: 0.16 * k, filter: 'bandpass', freq: 1800, to: 500, q: 3 });
    this.tone({ freq: 130, to: 80, dur: 0.2, type: 'square', vol: 0.08 * k, delay: 0.25 });
  },
  v3_sparkle(k) {
    [1175, 1568, 1976, 2349].forEach((f, i) => this.tone({ freq: f, dur: 0.18, type: 'sine', vol: 0.11 * k, delay: i * 0.07 }));
  },
  v3_chest_open(k) {
    this.noise({ dur: 0.18, vol: 0.14 * k, filter: 'bandpass', freq: 700, q: 3 });
    [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.16 * k, delay: 0.1 + i * 0.08 }));
  },
  v3_portal(k) {
    this.tone({ freq: 220, to: 880, dur: 0.45, type: 'sine', vol: 0.16 * k });
    this.tone({ freq: 330, to: 1320, dur: 0.45, type: 'triangle', vol: 0.08 * k, delay: 0.05 });
    this.noise({ dur: 0.4, vol: 0.06 * k, filter: 'bandpass', freq: 900, to: 3200, q: 3 });
  },
  v3_boing(k) {
    this.tone({ freq: 160, to: 520, dur: 0.16, type: 'square', vol: 0.12 * k });
    this.tone({ freq: 520, to: 240, dur: 0.3, type: 'triangle', vol: 0.14 * k, delay: 0.14 });
  },
};

export default { sfx, music: {} };
