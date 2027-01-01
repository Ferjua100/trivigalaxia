// Sonidos 4.0: cofres y tienda (agente chests-shop). Formato de audio/world8.js.
//   chest_shake            el cofre tiembla (más agudo con más intensidad)
//   chest_creak            la tapa se entreabre: crujido + luz que se escapa
//   chest_open_<tier>      apertura propia de cada categoría (wood, silver, gold, epic, legend)
//   chest_reveal_<rareza>  aparece una recompensa (common, rare, epic, legendary)
//   chest_coins            lluvia de monedas / gemas / fragmentos
//   chest_pity             «¡suerte garantizada!»
//   chest_all              abrir todos: redoble
//   shop_buy               compra hecha (caja registradora)
//   shop_deny              no llega el dinero / está bloqueado
//   shop_tab               cambio de categoría
//   shop_market            se abre el Mercado legendario
const arp = (am, notes, { dur = 0.2, type = 'triangle', vol = 0.09, step = 0.07, delay = 0 } = {}) => notes.forEach((f, i) => am.tone({ freq: f, dur, type, vol, delay: delay + i * step }));

export default {
  sfx: {
    chest_shake(k) {
      this.noise({ dur: 0.07, vol: 0.14 * k, filter: 'bandpass', freq: 380 + 500 * k, q: 3 });
      this.tone({ freq: 110 + 90 * k, to: 80, dur: 0.1, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.05, vol: 0.1 * k, filter: 'bandpass', freq: 1400, q: 5, delay: 0.07 });
    },
    chest_creak(k) {
      this.tone({ freq: 140, to: 320, dur: 0.32, type: 'sawtooth', vol: 0.05 * k });
      this.tone({ freq: 146, to: 300, dur: 0.3, type: 'square', vol: 0.025 * k, detune: 18 });
      this.tone({ freq: 880, to: 1760, dur: 0.4, type: 'sine', vol: 0.06 * k, delay: 0.18 });
    },
    // madera: golpe seco de tapa + tres notas alegres
    chest_open_wood(k) {
      this.noise({ dur: 0.12, vol: 0.2 * k, filter: 'lowpass', freq: 900, to: 200 });
      this.tone({ freq: 160, to: 90, dur: 0.14, type: 'triangle', vol: 0.12 * k });
      arp(this, [523, 659, 784], { vol: 0.09 * k, delay: 0.1 });
    },
    // plata: tintineo metálico
    chest_open_silver(k) {
      this.noise({ dur: 0.1, vol: 0.16 * k, filter: 'highpass', freq: 2500 });
      this.tone({ freq: 220, to: 110, dur: 0.14, type: 'triangle', vol: 0.1 * k });
      arp(this, [1047, 1319, 1568, 2093], { dur: 0.3, type: 'sine', vol: 0.08 * k, step: 0.06, delay: 0.08 });
      this.tone({ freq: 3136, dur: 0.5, type: 'sine', vol: 0.035 * k, delay: 0.3 });
    },
    // oro: fanfarria corta con brillo
    chest_open_gold(k) {
      this.noise({ dur: 0.14, vol: 0.18 * k, filter: 'bandpass', freq: 1200, q: 1 });
      arp(this, [523, 659, 784, 1047], { dur: 0.22, type: 'square', vol: 0.05 * k, step: 0.08, delay: 0.06 });
      arp(this, [1047, 1319, 1568, 2093], { dur: 0.3, type: 'sine', vol: 0.07 * k, step: 0.08, delay: 0.1 });
      this.tone({ freq: 1568, dur: 0.6, type: 'triangle', vol: 0.08 * k, delay: 0.42 });
    },
    // épico: zumbido mágico que sube + acorde menor brillante
    chest_open_epic(k) {
      this.tone({ freq: 90, to: 720, dur: 0.45, type: 'sawtooth', vol: 0.06 * k });
      this.noise({ dur: 0.5, vol: 0.1 * k, filter: 'bandpass', freq: 400, to: 5000, q: 4 });
      [440, 523, 659, 880, 1047].forEach((f, i) => this.tone({ freq: f, dur: 0.7, type: 'triangle', vol: 0.06 * k, delay: 0.42 + i * 0.03 }));
      arp(this, [1319, 1760, 2093, 2637], { dur: 0.25, type: 'sine', vol: 0.06 * k, step: 0.07, delay: 0.55 });
    },
    // legendario: redoble, golpe grave, fanfarria larga y campanillas
    chest_open_legend(k) {
      for (let i = 0; i < 8; i++) this.noise({ dur: 0.05, vol: (0.05 + i * 0.012) * k, filter: 'bandpass', freq: 300 + i * 60, q: 2, delay: i * 0.05 });
      this.tone({ freq: 70, to: 40, dur: 0.6, type: 'sine', vol: 0.22 * k, delay: 0.4 });
      this.noise({ dur: 0.6, vol: 0.14 * k, filter: 'highpass', freq: 3000, delay: 0.4 });
      arp(this, [392, 523, 659, 784, 1047, 1319, 1568], { dur: 0.34, type: 'triangle', vol: 0.09 * k, step: 0.09, delay: 0.45 });
      arp(this, [784, 1047, 1319, 1568, 2093, 2637, 3136], { dur: 0.3, type: 'sine', vol: 0.05 * k, step: 0.09, delay: 0.5 });
      [523, 659, 784, 1047].forEach((f) => this.tone({ freq: f, dur: 1.1, type: 'triangle', vol: 0.05 * k, delay: 1.15 }));
    },
    chest_reveal_common(k) {
      this.tone({ freq: 660, to: 880, dur: 0.12, type: 'triangle', vol: 0.09 * k });
    },
    chest_reveal_rare(k) {
      arp(this, [659, 880, 1319], { dur: 0.16, vol: 0.09 * k, step: 0.06 });
    },
    chest_reveal_epic(k) {
      this.tone({ freq: 220, to: 660, dur: 0.2, type: 'sawtooth', vol: 0.04 * k });
      arp(this, [659, 880, 1175, 1760], { dur: 0.22, vol: 0.09 * k, step: 0.07, delay: 0.08 });
    },
    chest_reveal_legendary(k) {
      this.tone({ freq: 110, to: 55, dur: 0.4, type: 'sine', vol: 0.16 * k });
      arp(this, [523, 659, 784, 1047, 1319, 1568, 2093], { dur: 0.3, vol: 0.09 * k, step: 0.07, delay: 0.05 });
      this.tone({ freq: 2093, dur: 0.9, type: 'sine', vol: 0.06 * k, delay: 0.55 });
    },
    chest_coins(k) {
      for (let i = 0; i < 5; i++) this.tone({ freq: 1200 + ((i * 331) % 700), dur: 0.07, type: 'square', vol: 0.035 * k, delay: i * 0.045 });
    },
    chest_pity(k) {
      arp(this, [784, 988, 1175, 1568, 1976], { dur: 0.2, type: 'sine', vol: 0.09 * k, step: 0.05 });
    },
    chest_all(k) {
      for (let i = 0; i < 10; i++) this.noise({ dur: 0.04, vol: (0.05 + i * 0.01) * k, filter: 'bandpass', freq: 500 + i * 90, q: 2, delay: i * 0.04 });
      arp(this, [523, 784, 1047, 1568], { dur: 0.3, vol: 0.1 * k, step: 0.08, delay: 0.4 });
    },
    shop_buy(k) {
      this.noise({ dur: 0.05, vol: 0.12 * k, filter: 'highpass', freq: 4000 });
      this.tone({ freq: 1760, dur: 0.09, type: 'square', vol: 0.05 * k, delay: 0.03 });
      this.tone({ freq: 2349, dur: 0.3, type: 'sine', vol: 0.09 * k, delay: 0.1 });
      this.tone({ freq: 3136, dur: 0.35, type: 'sine', vol: 0.06 * k, delay: 0.18 });
    },
    shop_deny(k) {
      this.tone({ freq: 220, to: 160, dur: 0.16, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 180, to: 120, dur: 0.2, type: 'square', vol: 0.06 * k, delay: 0.14 });
    },
    shop_tab(k) {
      this.noise({ dur: 0.04, vol: 0.06 * k, filter: 'bandpass', freq: 1800, q: 2 });
      this.tone({ freq: 740, to: 990, dur: 0.07, type: 'triangle', vol: 0.06 * k });
    },
    shop_market(k) {
      this.tone({ freq: 196, to: 98, dur: 0.5, type: 'sine', vol: 0.12 * k });
      arp(this, [392, 494, 587, 784, 988], { dur: 0.35, type: 'triangle', vol: 0.07 * k, step: 0.09, delay: 0.1 });
    },
  },
  music: {},
};
