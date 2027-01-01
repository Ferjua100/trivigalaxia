// SONIDOS 3.0 — enemigos del grupo A (agente enemies-a). Prefijo ea_. Todo sintetizado (WebAudio),
// volúmenes suaves para niños. audio/index.js los registra al arrancar.
//   topo:        ea_mole_dig (escarba), ea_mole_pop (asoma), ea_mole_hide (se esconde)
//   murciélago:  ea_bat_squeak (chillido), ea_bat_steal (roba), ea_bat_flee (huye), ea_bat_return (devuelve el botín)
//   camaleón:    ea_camo (se camufla), ea_reveal (se descubre)
//   araña:       ea_spider_reel (sube/baja por el hilo), ea_thread_snap (hilo cortado), ea_spider_crash (se estrella)
//   caballero:   ea_knight_block (escudo), ea_knight_step (paso), ea_guard_down (baja la guardia), ea_guard_up
//   tortuga:     ea_shell_in (se mete), ea_shell_bonk (rebote en el caparazón), ea_shell_out (sale)
//   gólem:       ea_crystal_break (pierde un trozo), ea_crystal_grow (regenera)
//   guardián:    ea_dome_on, ea_dome_off, ea_dome_hit (la cúpula para un golpe)

export default {
  sfx: {
    // ------------------------------------------------------------------ topo
    ea_mole_dig(k) {
      for (let i = 0; i < 4; i++) this.noise({ dur: 0.09, vol: 0.13 * k, filter: 'bandpass', freq: 500 + i * 90, q: 2, delay: i * 0.11 });
      this.tone({ freq: 120, to: 80, dur: 0.45, type: 'sine', vol: 0.1 * k });
    },
    ea_mole_pop(k) {
      this.noise({ dur: 0.18, vol: 0.16 * k, filter: 'lowpass', freq: 900, to: 300 });
      this.tone({ freq: 260, to: 620, dur: 0.14, type: 'triangle', vol: 0.16 * k, delay: 0.03 });
    },
    ea_mole_hide(k) {
      this.tone({ freq: 520, to: 180, dur: 0.2, type: 'triangle', vol: 0.14 * k });
      this.noise({ dur: 0.22, vol: 0.12 * k, filter: 'lowpass', freq: 700, to: 200, delay: 0.05 });
    },
    // ------------------------------------------------------------------ murciélago ladrón
    ea_bat_squeak(k) {
      this.tone({ freq: 2400, to: 3200, dur: 0.06, type: 'square', vol: 0.03 * k });
      this.tone({ freq: 3100, to: 2500, dur: 0.07, type: 'square', vol: 0.03 * k, delay: 0.09 });
    },
    ea_bat_steal(k) {
      this.tone({ freq: 1400, to: 900, dur: 0.09, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 620, to: 330, dur: 0.22, type: 'triangle', vol: 0.13 * k, delay: 0.08 });
      this.tone({ freq: 1760, dur: 0.05, type: 'sine', vol: 0.08 * k, delay: 0.3 });
    },
    ea_bat_flee(k) {
      this.noise({ dur: 0.5, vol: 0.1 * k, filter: 'bandpass', freq: 700, to: 2600, q: 2 });
      [880, 1100, 1480].forEach((f, i) => this.tone({ freq: f, dur: 0.08, type: 'square', vol: 0.035 * k, delay: i * 0.09 }));
    },
    ea_bat_return(k) {
      [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.14, type: 'sine', vol: 0.12 * k, delay: i * 0.07 }));
    },
    // ------------------------------------------------------------------ camaleón
    ea_camo(k) {
      this.tone({ freq: 880, to: 440, dur: 0.35, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 1320, to: 660, dur: 0.3, type: 'triangle', vol: 0.04 * k, delay: 0.06 });
    },
    ea_reveal(k) {
      this.tone({ freq: 420, to: 1260, dur: 0.14, type: 'triangle', vol: 0.14 * k });
      this.tone({ freq: 1680, dur: 0.1, type: 'sine', vol: 0.09 * k, delay: 0.13 });
    },
    // ------------------------------------------------------------------ araña mecánica
    ea_spider_reel(k) {
      for (let i = 0; i < 7; i++) this.tone({ freq: 700 + (i % 2) * 180, dur: 0.035, type: 'square', vol: 0.035 * k, delay: i * 0.06 });
    },
    ea_thread_snap(k) {
      this.tone({ freq: 1900, to: 240, dur: 0.16, type: 'sawtooth', vol: 0.11 * k });
      this.noise({ dur: 0.07, vol: 0.2 * k, filter: 'highpass', freq: 3200 });
    },
    ea_spider_crash(k) {
      this.noise({ dur: 0.3, vol: 0.22 * k, filter: 'bandpass', freq: 1400, to: 500, q: 1.5 });
      [1250, 940, 1570].forEach((f, i) => this.tone({ freq: f, dur: 0.12, type: 'square', vol: 0.045 * k, delay: 0.02 + i * 0.05 }));
    },
    // ------------------------------------------------------------------ caballero de hierro
    ea_knight_block(k) {
      this.tone({ freq: 980, dur: 0.4, type: 'square', vol: 0.055 * k });
      this.tone({ freq: 1470, dur: 0.34, type: 'sine', vol: 0.1 * k, delay: 0.005 });
      this.tone({ freq: 2210, dur: 0.2, type: 'sine', vol: 0.05 * k, delay: 0.01 });
      this.noise({ dur: 0.07, vol: 0.18 * k, filter: 'highpass', freq: 2800 });
    },
    ea_knight_step(k) {
      this.noise({ dur: 0.05, vol: 0.1 * k, filter: 'bandpass', freq: 1800, q: 4 });
      this.tone({ freq: 150, to: 100, dur: 0.07, type: 'sine', vol: 0.12 * k });
    },
    ea_guard_down(k) {
      [660, 520, 390, 290].forEach((f, i) => this.tone({ freq: f, dur: 0.13, type: 'triangle', vol: 0.11 * k, delay: i * 0.09 }));
    },
    ea_guard_up(k) {
      this.tone({ freq: 330, to: 660, dur: 0.16, type: 'triangle', vol: 0.11 * k });
      this.tone({ freq: 1320, dur: 0.16, type: 'square', vol: 0.035 * k, delay: 0.14 });
    },
    // ------------------------------------------------------------------ tortuga blindada
    ea_shell_in(k) {
      this.tone({ freq: 700, to: 220, dur: 0.12, type: 'triangle', vol: 0.15 * k });
      this.noise({ dur: 0.05, vol: 0.14 * k, filter: 'highpass', freq: 2500, delay: 0.11 });
    },
    ea_shell_bonk(k) {
      this.tone({ freq: 310, to: 250, dur: 0.3, type: 'sine', vol: 0.2 * k });
      this.tone({ freq: 930, dur: 0.22, type: 'triangle', vol: 0.07 * k });
      this.noise({ dur: 0.05, vol: 0.14 * k, filter: 'bandpass', freq: 2000, q: 2 });
    },
    ea_shell_out(k) {
      this.tone({ freq: 240, to: 620, dur: 0.14, type: 'triangle', vol: 0.12 * k });
    },
    // ------------------------------------------------------------------ gólem de cristal
    ea_crystal_break(k) {
      for (let i = 0; i < 5; i++) this.tone({ freq: 1900 + Math.random() * 2200, dur: 0.14, type: 'sine', vol: 0.06 * k, delay: i * 0.025 });
      this.noise({ dur: 0.16, vol: 0.16 * k, filter: 'highpass', freq: 4000 });
    },
    ea_crystal_grow(k) {
      [1047, 1319, 1568, 2093].forEach((f, i) => this.tone({ freq: f, dur: 0.24, type: 'sine', vol: 0.08 * k, delay: i * 0.1 }));
      this.tone({ freq: 260, to: 520, dur: 0.5, type: 'triangle', vol: 0.06 * k });
    },
    // ------------------------------------------------------------------ guardián de escudo
    ea_dome_on(k) {
      this.tone({ freq: 300, to: 900, dur: 0.4, type: 'sine', vol: 0.13 * k });
      this.tone({ freq: 600, to: 1800, dur: 0.36, type: 'triangle', vol: 0.05 * k, delay: 0.04 });
    },
    ea_dome_off(k) {
      this.tone({ freq: 900, to: 200, dur: 0.4, type: 'sine', vol: 0.13 * k });
      this.noise({ dur: 0.2, vol: 0.08 * k, filter: 'bandpass', freq: 1800, to: 500, q: 2, delay: 0.1 });
    },
    ea_dome_hit(k) {
      this.tone({ freq: 1250, to: 1050, dur: 0.22, type: 'sine', vol: 0.13 * k });
      this.tone({ freq: 2500, dur: 0.1, type: 'triangle', vol: 0.045 * k });
    },
  },
  music: {},
};
