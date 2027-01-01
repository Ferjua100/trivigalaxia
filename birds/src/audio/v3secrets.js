// SONIDOS 3.0 — archivo del agente "secrets". Formato de audio/world8.js:
//   export default { sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }, music: { tema: {...} } }
// audio/index.js los registra al arrancar. Todo sintetizado (WebAudio), volúmenes suaves para niños.
//   sec_rumble        temblor grave antes de que se abra la entrada (pantalla de descubrimiento)
//   sec_open          la entrada se abre: barrido brillante + acorde
//   sec_reveal        aparece el nombre del nivel secreto (arpegio con campanilla)
//   sec_stamp         sello de «tipo de nivel» / estrella que se coloca
//   sec_whoosh        paso entre un descubrimiento y el siguiente
//   sec_node          aparece un nodo secreto en la selección de nivel
//   sec_mystery       toque misterioso de la marca «aquí hay algo oculto»
//   sec_chest_found   un cofre queda al descubierto (niveles de tesoro)
//   sec_chest_open    el cofre se abre
//   sec_treasure_all  todos los cofres encontrados

export default {
  sfx: {
    sec_rumble(k) {
      this.noise({ dur: 1.1, vol: 0.16 * k, filter: 'lowpass', freq: 140, to: 60, q: 0.8 });
      this.tone({ freq: 55, to: 42, dur: 1.0, type: 'sawtooth', vol: 0.06 * k });
      for (let i = 0; i < 5; i++) this.noise({ dur: 0.06, vol: 0.07 * k, filter: 'bandpass', freq: 500 + i * 90, q: 4, delay: 0.12 + i * 0.17 });
    },
    sec_open(k) {
      this.noise({ dur: 0.7, vol: 0.12 * k, filter: 'bandpass', freq: 500, to: 5200, q: 1.4 });
      [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.7, type: 'triangle', vol: 0.07 * k, delay: 0.18 + i * 0.03 }));
      this.tone({ freq: 1568, to: 2349, dur: 0.6, type: 'sine', vol: 0.05 * k, delay: 0.3 });
    },
    sec_reveal(k) {
      [659, 784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.26, type: 'triangle', vol: 0.1 * k, delay: i * 0.08 }));
      this.tone({ freq: 2093, dur: 0.7, type: 'sine', vol: 0.06 * k, delay: 0.42 });
      this.tone({ freq: 2637, dur: 0.6, type: 'sine', vol: 0.04 * k, delay: 0.5 });
    },
    sec_stamp(k) {
      this.noise({ dur: 0.08, vol: 0.16 * k, filter: 'lowpass', freq: 900 });
      this.tone({ freq: 220, to: 140, dur: 0.12, type: 'square', vol: 0.07 * k });
      this.tone({ freq: 1320, dur: 0.16, type: 'sine', vol: 0.06 * k, delay: 0.05 });
    },
    sec_whoosh(k) {
      this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'bandpass', freq: 400, to: 2600, q: 1.1 });
    },
    sec_node(k) {
      this.tone({ freq: 523, to: 1047, dur: 0.22, type: 'triangle', vol: 0.09 * k });
      this.tone({ freq: 1568, dur: 0.3, type: 'sine', vol: 0.06 * k, delay: 0.16 });
    },
    sec_mystery(k) {
      [392, 466, 370, 554].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'sine', vol: 0.08 * k, delay: i * 0.13 }));
      this.tone({ freq: 1109, dur: 0.5, type: 'sine', vol: 0.035 * k, delay: 0.5 });
    },
    sec_chest_found(k) {
      this.tone({ freq: 440, to: 880, dur: 0.16, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 1320, dur: 0.22, type: 'sine', vol: 0.07 * k, delay: 0.12 });
    },
    sec_chest_open(k) {
      this.noise({ dur: 0.1, vol: 0.12 * k, filter: 'bandpass', freq: 700, q: 3 });
      this.tone({ freq: 160, to: 240, dur: 0.2, type: 'sawtooth', vol: 0.05 * k, delay: 0.04 });
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.09 * k, delay: 0.3 + i * 0.07 }));
    },
    sec_treasure_all(k) {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.1 * k, delay: i * 0.1 }));
      this.tone({ freq: 2093, dur: 0.8, type: 'sine', vol: 0.06 * k, delay: 0.7 });
    },
  },
  music: {},
};
