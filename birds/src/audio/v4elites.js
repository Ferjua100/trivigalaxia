// Sonidos 4.0: enemigos de élite y variantes (agente `elites`). Formato de audio/world8.js (this.tone / this.noise).
// Prefijo el_ (élites) y var_ (variantes).
export default {
  sfx: {
    // ---- variantes
    var_armor(k) {
      this.tone({ freq: 1400, dur: 0.22, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 2100, dur: 0.18, type: 'sine', vol: 0.08 * k, delay: 0.01 });
      this.noise({ dur: 0.06, vol: 0.14 * k, filter: 'highpass', freq: 3200 });
    },
    var_shield_tick(k) {
      this.tone({ freq: 880, to: 1320, dur: 0.12, type: 'sine', vol: 0.09 * k });
    },
    // ---- berserker
    el_rage(k) {
      this.tone({ freq: 160, to: 320, dur: 0.28, type: 'sawtooth', vol: 0.09 * k });
      this.noise({ dur: 0.2, vol: 0.12 * k, filter: 'bandpass', freq: 500, q: 1.5 });
    },
    el_charge(k) {
      this.noise({ dur: 0.3, vol: 0.14 * k, filter: 'bandpass', freq: 700, to: 2200, q: 2 });
      this.tone({ freq: 110, to: 70, dur: 0.25, type: 'sine', vol: 0.2 * k, delay: 0.05 });
    },
    // ---- invocador
    el_summon(k) {
      for (let i = 0; i < 5; i++) this.tone({ freq: 420 + i * 140, dur: 0.14, type: 'triangle', vol: 0.07 * k, delay: i * 0.06 });
      this.tone({ freq: 160, to: 320, dur: 0.45, type: 'sine', vol: 0.1 * k });
    },
    el_unsummon(k) {
      this.tone({ freq: 900, to: 300, dur: 0.3, type: 'sine', vol: 0.09 * k });
      this.noise({ dur: 0.15, vol: 0.08 * k, filter: 'highpass', freq: 3000 });
    },
    // ---- centinela
    el_cannon_charge(k) {
      this.tone({ freq: 300, to: 900, dur: 0.4, type: 'sawtooth', vol: 0.05 * k });
      this.tone({ freq: 1200, dur: 0.06, type: 'square', vol: 0.05 * k, delay: 0.3 });
    },
    el_cannon(k) {
      this.tone({ freq: 140, to: 50, dur: 0.3, type: 'sine', vol: 0.4 * k });
      this.noise({ dur: 0.22, vol: 0.3 * k, filter: 'lowpass', freq: 900, to: 200 });
    },
    el_ball_hit(k) {
      this.tone({ freq: 260, to: 120, dur: 0.16, type: 'triangle', vol: 0.2 * k });
      this.noise({ dur: 0.1, vol: 0.15 * k, filter: 'bandpass', freq: 1200, q: 2 });
    },
    el_deflect(k) {
      this.tone({ freq: 1500, dur: 0.25, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 2250, dur: 0.3, type: 'sine', vol: 0.1 * k, delay: 0.01 });
      this.tone({ freq: 700, to: 1400, dur: 0.2, type: 'triangle', vol: 0.08 * k, delay: 0.08 });
    },
    // ---- parasitario
    el_stick(k) {
      this.tone({ freq: 500, to: 180, dur: 0.22, type: 'sine', vol: 0.14 * k });
      this.noise({ dur: 0.16, vol: 0.1 * k, filter: 'lowpass', freq: 700 });
    },
    el_unstick(k) {
      this.tone({ freq: 200, to: 620, dur: 0.16, type: 'sine', vol: 0.14 * k });
      this.noise({ dur: 0.1, vol: 0.14 * k, filter: 'bandpass', freq: 1800, q: 2 });
    },
    el_slime_block(k) {
      this.tone({ freq: 240, to: 150, dur: 0.12, type: 'sine', vol: 0.12 * k });
    },
    // ---- espejo
    el_mirror(k) {
      [1319, 1568, 2093, 2637].forEach((f, i) => this.tone({ freq: f, dur: 0.18, type: 'sine', vol: 0.07 * k, delay: i * 0.05 }));
    },
    el_mirror_lost(k) {
      this.noise({ dur: 0.18, vol: 0.16 * k, filter: 'highpass', freq: 4200 });
      this.tone({ freq: 1800, to: 500, dur: 0.25, type: 'triangle', vol: 0.07 * k });
    },
    // ---- reforzado
    el_dome_on(k) {
      this.tone({ freq: 300, to: 900, dur: 0.4, type: 'sine', vol: 0.12 * k });
      this.tone({ freq: 600, to: 1500, dur: 0.35, type: 'triangle', vol: 0.05 * k, delay: 0.05 });
    },
    el_dome_hit(k) {
      this.tone({ freq: 760, to: 520, dur: 0.18, type: 'sine', vol: 0.14 * k });
      this.tone({ freq: 1520, dur: 0.1, type: 'triangle', vol: 0.05 * k });
    },
    el_dome_break(k) {
      this.noise({ dur: 0.3, vol: 0.2 * k, filter: 'highpass', freq: 2600 });
      this.tone({ freq: 1000, to: 220, dur: 0.35, type: 'sine', vol: 0.14 * k });
    },
    // ---- cazador aéreo
    el_hunt(k) {
      this.tone({ freq: 900, to: 1500, dur: 0.1, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 1500, to: 900, dur: 0.14, type: 'square', vol: 0.05 * k, delay: 0.11 });
    },
    el_swoop(k) {
      this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'bandpass', freq: 500, to: 1800, q: 1.5 });
    },
    el_tired(k) {
      this.tone({ freq: 500, to: 260, dur: 0.3, type: 'sine', vol: 0.09 * k });
    },
    // ---- regenerador
    el_regen(k) {
      [392, 523, 659, 784].forEach((f, i) => this.tone({ freq: f, dur: 0.24, type: 'sine', vol: 0.1 * k, delay: i * 0.08 }));
    },
    el_regen_stop(k) {
      this.tone({ freq: 440, to: 300, dur: 0.18, type: 'triangle', vol: 0.08 * k });
    },
    // ---- explosivo gigante
    el_bigfuse(k) {
      this.noise({ dur: 0.7, vol: 0.12 * k, filter: 'highpass', freq: 3800 });
      for (let i = 0; i < 4; i++) this.tone({ freq: 700 + i * 120, dur: 0.07, type: 'square', vol: 0.05 * k, delay: i * 0.16 });
    },
    el_bigboom(k) {
      this.tone({ freq: 110, to: 30, dur: 0.7, type: 'sine', vol: 0.5 * k });
      this.noise({ dur: 0.6, vol: 0.4 * k, filter: 'lowpass', freq: 1200, to: 100 });
      this.noise({ dur: 0.15, vol: 0.2 * k, filter: 'highpass', freq: 2500 });
    },
    // ---- cambiaformas
    el_shift(k) {
      this.tone({ freq: 300, to: 1200, dur: 0.22, type: 'triangle', vol: 0.09 * k });
      this.tone({ freq: 1200, to: 500, dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: 0.2 });
      this.noise({ dur: 0.3, vol: 0.06 * k, filter: 'bandpass', freq: 2000, q: 3 });
    },
    el_resist(k) {
      this.tone({ freq: 240, dur: 0.12, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 180, dur: 0.14, type: 'square', vol: 0.06 * k, delay: 0.06 });
    },
  },
  music: {},
};
