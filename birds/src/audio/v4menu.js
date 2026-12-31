// Sonidos 4.0: menú principal (agente menu). Formato de audio/world8.js.
//   menu_hover    el cursor pasa por un botón del menú (muy suave)
//   menu_select   se elige un botón grande del menú
//   menu_open     se abre el panel «¿A qué jugamos?»
//   menu_locked   botón de misterio todavía cerrado
//   menu_chirp    pío de un pájaro (opts.pitch 0-1; opts.soft = ambiente lejano)
//   menu_hop      saltito de los pájaros del menú
//   menu_leaf     brisa suave entre las hojas (ambiente)
export default {
  sfx: {
    menu_hover(k) {
      this.tone({ freq: 1320, to: 1560, dur: 0.05, type: 'sine', vol: 0.05 * k });
    },
    menu_select(k) {
      this.tone({ freq: 523, to: 784, dur: 0.1, type: 'triangle', vol: 0.14 * k });
      this.tone({ freq: 1047, dur: 0.16, type: 'sine', vol: 0.09 * k, delay: 0.07 });
      this.tone({ freq: 1568, dur: 0.12, type: 'sine', vol: 0.04 * k, delay: 0.13 });
    },
    menu_open(k) {
      this.noise({ dur: 0.18, vol: 0.05 * k, filter: 'bandpass', freq: 900, to: 2600, q: 2 });
      this.tone({ freq: 392, to: 659, dur: 0.14, type: 'triangle', vol: 0.1 * k, delay: 0.03 });
    },
    menu_locked(k) {
      this.tone({ freq: 233, to: 175, dur: 0.14, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 466, to: 349, dur: 0.1, type: 'sine', vol: 0.05 * k, delay: 0.05 });
    },
    menu_chirp(k, o = {}) {
      const p = o.pitch ?? 0.5;
      const v = (o.soft ? 0.025 : 0.07) * k;
      const f = 2100 + p * 1400;
      this.tone({ freq: f, to: f * 1.35, dur: 0.07, type: 'sine', vol: v });
      this.tone({ freq: f * 1.2, to: f * 0.95, dur: 0.06, type: 'sine', vol: v * 0.8, delay: 0.09 });
      if (p > 0.4) this.tone({ freq: f * 1.1, to: f * 1.5, dur: 0.08, type: 'sine', vol: v * 0.7, delay: 0.17 });
    },
    menu_hop(k) {
      this.tone({ freq: 330, to: 620, dur: 0.09, type: 'sine', vol: 0.06 * k });
    },
    menu_leaf(k) {
      this.noise({ dur: 1.4, vol: 0.012 * k, filter: 'bandpass', freq: 1800, to: 900, q: 0.8, attack: 0.5 });
    },
  },
  music: {},
};
