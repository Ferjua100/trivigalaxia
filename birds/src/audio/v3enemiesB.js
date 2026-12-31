// SONIDOS 3.0 — agente enemies-b (enemigos especiales y encuentros). Formato de audio/world8.js.
// Todo sintetizado (WebAudio), volúmenes suaves para niños. Prefijo eb_.
//   eb_portal_open / eb_portal_warp      mago dimensional
//   eb_ghost_split / eb_ghost_poof       fantasma duplicador
//   eb_drill / eb_drill_break / eb_drill_out   robot perforador
//   eb_boing                             saltador
//   eb_fire_charge / eb_fireball / eb_fire_hit dragoncito
//   eb_ice_cast / eb_ice_freeze / eb_ice_thaw  chamán de hielo
//   eb_encounter / eb_encounter_win / eb_flee / eb_gold_step / eb_rune_clank / eb_chest_open   encuentros

export default {
  sfx: {
    eb_portal_open(k) {
      this.tone({ freq: 180, to: 720, dur: 0.45, type: 'sine', vol: 0.12 * k });
      this.tone({ freq: 360, to: 1440, dur: 0.4, type: 'triangle', vol: 0.05 * k, delay: 0.05 });
      this.noise({ dur: 0.4, vol: 0.06 * k, filter: 'bandpass', freq: 600, to: 2400, q: 3 });
    },
    eb_portal_warp(k) {
      this.tone({ freq: 1400, to: 300, dur: 0.18, type: 'sawtooth', vol: 0.06 * k });
      this.tone({ freq: 300, to: 1500, dur: 0.22, type: 'sine', vol: 0.12 * k, delay: 0.12 });
    },
    eb_ghost_split(k) {
      this.tone({ freq: 520, to: 780, dur: 0.3, type: 'sine', vol: 0.1 * k });
      this.tone({ freq: 650, to: 980, dur: 0.3, type: 'sine', vol: 0.08 * k, delay: 0.12 });
      this.tone({ freq: 780, to: 1170, dur: 0.3, type: 'sine', vol: 0.06 * k, delay: 0.24 });
    },
    eb_ghost_poof(k) {
      this.noise({ dur: 0.22, vol: 0.12 * k, filter: 'lowpass', freq: 1800, to: 300 });
      this.tone({ freq: 700, to: 350, dur: 0.2, type: 'sine', vol: 0.07 * k });
    },
    eb_drill(k) {
      for (let i = 0; i < 8; i++) this.tone({ freq: 140 + (i % 2) * 40, dur: 0.07, type: 'sawtooth', vol: 0.07 * k, delay: i * 0.075 });
      this.noise({ dur: 0.6, vol: 0.08 * k, filter: 'bandpass', freq: 1400, q: 4 });
    },
    eb_drill_break(k) {
      this.noise({ dur: 0.3, vol: 0.22 * k, filter: 'lowpass', freq: 900, to: 200 });
      this.tone({ freq: 220, to: 70, dur: 0.25, type: 'square', vol: 0.08 * k });
    },
    eb_drill_out(k) {
      this.noise({ dur: 0.25, vol: 0.14 * k, filter: 'bandpass', freq: 500, to: 1500, q: 2 });
      this.tone({ freq: 260, to: 520, dur: 0.16, type: 'triangle', vol: 0.1 * k, delay: 0.05 });
    },
    eb_boing(k) {
      this.tone({ freq: 220, to: 880, dur: 0.12, type: 'sine', vol: 0.16 * k });
      this.tone({ freq: 880, to: 440, dur: 0.25, type: 'sine', vol: 0.1 * k, delay: 0.12 });
      this.tone({ freq: 440, to: 660, dur: 0.12, type: 'triangle', vol: 0.06 * k, delay: 0.3 });
    },
    eb_fire_charge(k) {
      this.noise({ dur: 0.3, vol: 0.08 * k, filter: 'bandpass', freq: 400, to: 1800, q: 2 });
      this.tone({ freq: 160, to: 420, dur: 0.3, type: 'sawtooth', vol: 0.06 * k });
    },
    eb_fireball(k) {
      this.noise({ dur: 0.35, vol: 0.18 * k, filter: 'lowpass', freq: 2200, to: 500 });
      this.tone({ freq: 520, to: 180, dur: 0.3, type: 'triangle', vol: 0.09 * k });
    },
    eb_fire_hit(k) {
      this.noise({ dur: 0.28, vol: 0.2 * k, filter: 'bandpass', freq: 1200, to: 300, q: 1.5 });
    },
    eb_ice_cast(k) {
      [1568, 1976, 2349].forEach((f, i) => this.tone({ freq: f, dur: 0.25, type: 'sine', vol: 0.07 * k, delay: i * 0.09 }));
      this.noise({ dur: 0.4, vol: 0.05 * k, filter: 'highpass', freq: 4000 });
    },
    eb_ice_freeze(k) {
      for (let i = 0; i < 5; i++) this.tone({ freq: 2400 + i * 260, dur: 0.14, type: 'sine', vol: 0.05 * k, delay: i * 0.04 });
      this.noise({ dur: 0.2, vol: 0.14 * k, filter: 'highpass', freq: 3200 });
    },
    eb_ice_thaw(k) {
      [988, 784, 659, 523].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.07 * k, delay: i * 0.08 }));
    },
    eb_encounter(k) {
      [659, 831, 988, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.1 * k, delay: i * 0.08 }));
      this.tone({ freq: 1661, dur: 0.3, type: 'sine', vol: 0.08 * k, delay: 0.34 });
    },
    eb_encounter_win(k) {
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'triangle', vol: 0.1 * k, delay: i * 0.07 }));
      this.tone({ freq: 2093, dur: 0.35, type: 'sine', vol: 0.07 * k, delay: 0.3 });
    },
    eb_flee(k) {
      this.tone({ freq: 900, to: 300, dur: 0.3, type: 'triangle', vol: 0.1 * k });
      this.noise({ dur: 0.2, vol: 0.06 * k, filter: 'bandpass', freq: 1500, q: 2, delay: 0.05 });
    },
    eb_gold_step(k) {
      this.tone({ freq: 1760, dur: 0.05, type: 'sine', vol: 0.06 * k });
      this.tone({ freq: 2349, dur: 0.07, type: 'sine', vol: 0.05 * k, delay: 0.05 });
    },
    eb_rune_clank(k) {
      this.tone({ freq: 240, dur: 0.22, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 1480, dur: 0.3, type: 'sine', vol: 0.08 * k, delay: 0.01 });
      this.noise({ dur: 0.07, vol: 0.14 * k, filter: 'highpass', freq: 2500 });
    },
    eb_chest_open(k) {
      this.noise({ dur: 0.12, vol: 0.1 * k, filter: 'lowpass', freq: 700 });
      [1047, 1319, 1568, 2093].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: 0.12 + i * 0.06 }));
    },
  },
  music: {},
};
