// Sonidos 4.0: perfil, rangos y desafíos legendarios (agente profile-ranks). Formato de audio/world8.js.
//   pf_rankup      subida de rango: fanfarria ascendente con brillo
//   pf_levelup     celebración de nivel en el perfil
//   pf_challenge   desafío legendario superado
//   pf_shield      «Intocable»: el escudo recibe un golpe
//   pf_tick        «Contrarreloj»: aviso del reloj
//   pf_select      elegir título / marco / avatar
const arp = (am, notes, { dur = 0.22, type = 'triangle', vol = 0.09, step = 0.08, delay = 0 } = {}) => notes.forEach((f, i) => am.tone({ freq: f, dur, type, vol, delay: delay + i * step }));

export default {
  sfx: {
    pf_rankup(k) {
      arp(this, [392, 523, 659, 784, 1047], { vol: 0.1 * k, step: 0.09 });
      this.tone({ freq: 1047, dur: 0.7, type: 'sine', vol: 0.08 * k, delay: 0.46 });
      this.tone({ freq: 1319, dur: 0.7, type: 'sine', vol: 0.06 * k, delay: 0.46 });
      this.tone({ freq: 1568, dur: 0.7, type: 'sine', vol: 0.05 * k, delay: 0.46 });
      this.noise({ dur: 0.5, vol: 0.05 * k, filter: 'highpass', freq: 5000, delay: 0.46 });
    },
    pf_levelup(k) {
      arp(this, [523, 659, 784, 1047], { vol: 0.09 * k, step: 0.07 });
      this.tone({ freq: 1568, dur: 0.4, type: 'sine', vol: 0.05 * k, delay: 0.3 });
    },
    pf_challenge(k) {
      arp(this, [330, 440, 554, 659, 880], { type: 'square', vol: 0.05 * k, step: 0.08 });
      arp(this, [659, 880, 1109, 1319], { type: 'sine', vol: 0.07 * k, step: 0.08, delay: 0.42, dur: 0.5 });
    },
    pf_shield(k) {
      this.noise({ dur: 0.18, vol: 0.18 * k, filter: 'bandpass', freq: 1800, q: 2 });
      this.tone({ freq: 620, to: 180, dur: 0.3, type: 'sawtooth', vol: 0.07 * k });
      this.tone({ freq: 2400, to: 900, dur: 0.22, type: 'sine', vol: 0.05 * k, delay: 0.03 });
    },
    pf_tick(k) {
      this.tone({ freq: 1320, dur: 0.06, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 990, dur: 0.06, type: 'square', vol: 0.04 * k, delay: 0.12 });
    },
    pf_select(k) {
      this.tone({ freq: 660, to: 990, dur: 0.1, type: 'triangle', vol: 0.07 * k });
      this.tone({ freq: 1320, dur: 0.14, type: 'sine', vol: 0.05 * k, delay: 0.07 });
    },
  },
  music: {},
};
