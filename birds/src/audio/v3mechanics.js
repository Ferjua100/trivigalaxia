// SONIDOS 3.0 — archivo de: mechanics. Formato de audio/world8.js:
//   export default { sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }, music: { tema: {...} } }
// audio/index.js los registra al arrancar. Todo sintetizado (WebAudio), volúmenes suaves para niños.
//   mech_snap        cuerda que se corta (chasquido + latigazo)
//   mech_shield_hit  pájaro que rebota en una cúpula de escudo
//   mech_shield_off  escudo que se apaga
//   mech_core        núcleo de energía destruido
//   mech_rumble      el suelo avisa (retumbar)
//   mech_collapse    un tramo de suelo se hunde
//   mech_glove       guante con muelle (¡boing-pam!)
//   mech_trap        botón de trampa / pinzas que se sueltan
//   mech_gate        compuerta, puente levadizo, plataforma que arranca
//   mech_phase       empieza una fase nueva

export default {
  sfx: {
    mech_snap(k) {
      this.noise({ dur: 0.05, vol: 0.16 * k, filter: 'highpass', freq: 2500 });
      this.tone({ freq: 900, to: 180, dur: 0.16, type: 'triangle', vol: 0.09 * k, delay: 0.02 });
      this.tone({ freq: 220, to: 330, dur: 0.12, type: 'sine', vol: 0.05 * k, delay: 0.12 });
    },
    mech_shield_hit(k) {
      this.tone({ freq: 1320, to: 880, dur: 0.18, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 1980, to: 1320, dur: 0.22, type: 'sine', vol: 0.04 * k, delay: 0.03 });
    },
    mech_shield_off(k) {
      this.tone({ freq: 880, to: 110, dur: 0.6, type: 'sawtooth', vol: 0.06 * k });
      this.noise({ dur: 0.35, vol: 0.08 * k, filter: 'bandpass', freq: 1800, q: 2, delay: 0.1 });
      [1047, 784, 523].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.07 * k, delay: 0.3 + i * 0.09 }));
    },
    mech_core(k) {
      this.tone({ freq: 1400, to: 300, dur: 0.3, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.2, vol: 0.1 * k, filter: 'highpass', freq: 3500, delay: 0.02 });
      this.tone({ freq: 660, to: 990, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: 0.22 });
    },
    mech_rumble(k) {
      this.noise({ dur: 0.9, vol: 0.12 * k, filter: 'lowpass', freq: 160 });
      this.tone({ freq: 55, to: 42, dur: 0.9, type: 'sine', vol: 0.16 * k });
    },
    mech_collapse(k) {
      this.noise({ dur: 0.7, vol: 0.2 * k, filter: 'lowpass', freq: 420 });
      this.tone({ freq: 90, to: 35, dur: 0.6, type: 'sine', vol: 0.22 * k });
      for (let i = 0; i < 4; i++) this.noise({ dur: 0.05, vol: 0.08 * k, filter: 'bandpass', freq: 700 + i * 180, q: 4, delay: 0.15 + i * 0.09 });
    },
    mech_glove(k) {
      this.tone({ freq: 180, to: 720, dur: 0.12, type: 'triangle', vol: 0.1 * k });
      this.noise({ dur: 0.08, vol: 0.16 * k, filter: 'lowpass', freq: 900, delay: 0.1 });
      this.tone({ freq: 140, to: 70, dur: 0.16, type: 'sine', vol: 0.18 * k, delay: 0.1 });
    },
    mech_trap(k) {
      this.tone({ freq: 520, dur: 0.06, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 390, dur: 0.1, type: 'square', vol: 0.06 * k, delay: 0.07 });
      this.noise({ dur: 0.06, vol: 0.1 * k, filter: 'highpass', freq: 3000, delay: 0.16 });
    },
    mech_gate(k) {
      for (let i = 0; i < 5; i++) this.noise({ dur: 0.05, vol: 0.08 * k, filter: 'bandpass', freq: 500 + i * 90, q: 5, delay: i * 0.1 });
      this.tone({ freq: 98, to: 131, dur: 0.55, type: 'sawtooth', vol: 0.05 * k });
    },
    mech_phase(k) {
      [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.1 * k, delay: i * 0.08 }));
      this.tone({ freq: 1047, dur: 0.35, type: 'sine', vol: 0.08 * k, delay: 0.34 });
    },
  },
  music: {},
};
