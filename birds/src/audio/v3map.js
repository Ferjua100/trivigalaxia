// SONIDOS 3.0 — archivo del agente "map". Formato de audio/world8.js:
//   export default { sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }, music: { tema: {...} } }
// audio/index.js los registra al arrancar. Todo sintetizado (WebAudio), volúmenes suaves para niños.
//
//   map_rumble   la tierra tiembla (montaña, pasadizo)       map_open     la montaña / la cueva se abre
//   map_cloud    las nubes se despejan                       map_splash   algo sale del mar
//   map_portal   el portal se enciende                       map_key      la llave gira y salta el candado
//   map_step     un punto del camino aparece (opts.pitch)    map_reveal   fanfarria corta de «¡descubierto!»
//   map_route    se abre un atajo entre mundos               map_travel   viaje rápido por un atajo
//   map_hint     toque sobre una nube con pista

const N = (n) => 440 * Math.pow(2, (n - 69) / 12);

export default {
  sfx: {
    map_rumble(k) {
      this.noise({ dur: 1.1, vol: 0.32 * k, filter: 'lowpass', freq: 180, to: 70, q: 0.8, attack: 0.08 });
      this.tone({ freq: 62, to: 44, dur: 1.0, type: 'sine', vol: 0.3 * k, attack: 0.06 });
      for (let i = 0; i < 5; i++) this.noise({ dur: 0.07, vol: 0.14 * k, filter: 'bandpass', freq: 500 + Math.random() * 500, q: 3, delay: 0.12 + i * 0.17 });
    },
    map_open(k) {
      this.noise({ dur: 0.5, vol: 0.34 * k, filter: 'lowpass', freq: 900, to: 160, q: 1 });
      this.tone({ freq: 110, to: 55, dur: 0.4, type: 'sine', vol: 0.32 * k });
      this.tone({ freq: N(72), to: N(84), dur: 0.5, type: 'triangle', vol: 0.12 * k, delay: 0.12 });
    },
    map_cloud(k) {
      this.noise({ dur: 0.9, vol: 0.16 * k, filter: 'bandpass', freq: 500, to: 2600, q: 0.9, attack: 0.15 });
      this.tone({ freq: N(79), to: N(91), dur: 0.7, type: 'sine', vol: 0.07 * k, delay: 0.15, attack: 0.1 });
    },
    map_splash(k) {
      this.noise({ dur: 0.45, vol: 0.26 * k, filter: 'bandpass', freq: 1400, to: 500, q: 1.2 });
      this.tone({ freq: 240, to: 520, dur: 0.22, type: 'sine', vol: 0.16 * k });
      for (let i = 0; i < 3; i++) this.tone({ freq: 700 + Math.random() * 600, to: 1300 + Math.random() * 500, dur: 0.07, type: 'sine', vol: 0.07 * k, delay: 0.14 + i * 0.07 });
    },
    map_portal(k) {
      this.tone({ freq: 140, to: 620, dur: 0.9, type: 'sawtooth', vol: 0.07 * k, attack: 0.1 });
      this.tone({ freq: 210, to: 930, dur: 0.9, type: 'sine', vol: 0.16 * k, attack: 0.1 });
      this.noise({ dur: 0.9, vol: 0.1 * k, filter: 'bandpass', freq: 600, to: 3600, q: 3, attack: 0.2 });
      [84, 88, 91, 96].forEach((n, i) => this.tone({ freq: N(n), dur: 0.22, type: 'triangle', vol: 0.1 * k, delay: 0.8 + i * 0.07 }));
    },
    map_key(k) {
      this.tone({ freq: 1500, dur: 0.05, type: 'square', vol: 0.07 * k });
      this.noise({ dur: 0.05, vol: 0.14 * k, filter: 'highpass', freq: 2600 });
      this.tone({ freq: 880, dur: 0.06, type: 'square', vol: 0.08 * k, delay: 0.16 });
      this.noise({ dur: 0.09, vol: 0.2 * k, filter: 'bandpass', freq: 1600, q: 4, delay: 0.16 });
      this.tone({ freq: 190, to: 110, dur: 0.3, type: 'triangle', vol: 0.16 * k, delay: 0.32 });
      this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'lowpass', freq: 500, to: 180, delay: 0.32 });
    },
    map_step(k, o = {}) {
      const p = o.pitch ?? 0;
      this.tone({ freq: N(76 + p), dur: 0.07, type: 'triangle', vol: 0.11 * k });
      this.tone({ freq: N(88 + p), dur: 0.05, type: 'sine', vol: 0.05 * k, delay: 0.01 });
    },
    map_reveal(k) {
      [72, 76, 79, 84, 88].forEach((n, i) => {
        this.tone({ freq: N(n), dur: i === 4 ? 0.55 : 0.16, type: 'triangle', vol: 0.17 * k, delay: i * 0.1 });
        this.tone({ freq: N(n + 12), dur: i === 4 ? 0.5 : 0.12, type: 'sine', vol: 0.06 * k, delay: i * 0.1 });
      });
      this.noise({ dur: 0.5, vol: 0.05 * k, filter: 'highpass', freq: 5000, delay: 0.4 });
    },
    map_route(k) {
      [67, 72, 74, 79].forEach((n, i) => this.tone({ freq: N(n), dur: 0.2, type: 'triangle', vol: 0.15 * k, delay: i * 0.12 }));
      this.noise({ dur: 0.6, vol: 0.1 * k, filter: 'bandpass', freq: 700, to: 2200, q: 1.4 });
    },
    map_travel(k) {
      this.noise({ dur: 0.7, vol: 0.2 * k, filter: 'bandpass', freq: 500, to: 3200, q: 1.3, attack: 0.1 });
      this.tone({ freq: N(67), to: N(79), dur: 0.5, type: 'sine', vol: 0.12 * k });
    },
    map_hint(k) {
      this.tone({ freq: N(81), dur: 0.12, type: 'sine', vol: 0.14 * k });
      this.tone({ freq: N(86), dur: 0.2, type: 'sine', vol: 0.12 * k, delay: 0.1 });
    },
  },
  music: {},
};
