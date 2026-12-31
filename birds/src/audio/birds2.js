// Efectos de sonido de los 5 pájaros nuevos (dueño: agente birds). Todo sintetizado (Web Audio).
// Dentro de cada función: this.tone({freq, to, dur, type, vol, delay}) y this.noise({...});
// k = intensidad 0.15..1 (la pasa AudioManager.play). Se usan desde entities/abilities/expansion.js
// y entities/Bird.js con AudioManager.play('<nombre>').
//   launch_<pájaro>   efecto propio al lanzar (además del 'launch' común del tirachinas)
//   ability_freeze    Escarcha: cristal que se congela (campanitas + siseo frío)
//   ability_electric  Chispa: chasquido eléctrico con zumbido; electric_zap = cada salto del rayo
//   ability_ninja     Sombra: "fiuuu" de corte; ninja_slash = cada bloque cortado
//   ability_gravity   Órbita: zumbido grave que sube; gravity_collapse = implosión al final
//   ability_meteor    Cometa: silbido de caída; meteor_boom = gran explosión con onda
export default {
  sfx: {
    // ------------------------------------------------------------- lanzamientos
    launch_ice(k) {
      this.tone({ freq: 1568, dur: 0.12, type: 'triangle', vol: 0.09 * k });
      this.tone({ freq: 2093, dur: 0.14, type: 'triangle', vol: 0.07 * k, delay: 0.05 });
      this.noise({ dur: 0.2, vol: 0.05 * k, filter: 'highpass', freq: 5000 });
    },
    launch_electric(k) {
      this.tone({ freq: 220, to: 880, dur: 0.12, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.08, vol: 0.08 * k, filter: 'bandpass', freq: 4000, q: 3 });
    },
    launch_ninja(k) {
      this.noise({ dur: 0.18, vol: 0.12 * k, filter: 'bandpass', freq: 2500, to: 6000, q: 2 });
    },
    launch_gravity(k) {
      this.tone({ freq: 330, to: 660, dur: 0.25, type: 'sine', vol: 0.08 * k });
      this.tone({ freq: 495, to: 990, dur: 0.25, type: 'sine', vol: 0.05 * k, delay: 0.03 });
    },
    launch_meteor(k) {
      this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'lowpass', freq: 900, to: 300 });
      this.tone({ freq: 110, to: 70, dur: 0.3, type: 'sawtooth', vol: 0.05 * k });
    },

    // ------------------------------------------------------------- habilidades
    ability_freeze(k) {
      // campanitas heladas descendentes + siseo
      [2637, 2093, 1760, 1319].forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: i * 0.05 }));
      this.noise({ dur: 0.55, vol: 0.14 * k, filter: 'highpass', freq: 6000, to: 2500 });
      this.tone({ freq: 900, to: 300, dur: 0.4, type: 'sine', vol: 0.12 * k });
    },
    ability_electric(k) {
      this.noise({ dur: 0.25, vol: 0.22 * k, filter: 'bandpass', freq: 3500, to: 1200, q: 4 });
      this.tone({ freq: 60, dur: 0.35, type: 'sawtooth', vol: 0.08 * k });
      this.tone({ freq: 1200, to: 300, dur: 0.18, type: 'square', vol: 0.06 * k });
    },
    electric_zap(k) {
      this.noise({ dur: 0.09, vol: 0.18 * k, filter: 'bandpass', freq: 5000, q: 5 });
      this.tone({ freq: 1800, to: 600, dur: 0.08, type: 'square', vol: 0.05 * k });
    },
    ability_ninja(k) {
      this.noise({ dur: 0.28, vol: 0.2 * k, filter: 'bandpass', freq: 1500, to: 7000, q: 3 });
      this.tone({ freq: 700, to: 1400, dur: 0.12, type: 'triangle', vol: 0.06 * k });
    },
    ninja_slash(k) {
      this.noise({ dur: 0.12, vol: 0.16 * k, filter: 'highpass', freq: 3000, to: 8000 });
      this.tone({ freq: 2400, to: 3200, dur: 0.06, type: 'sine', vol: 0.05 * k });
    },
    ability_gravity(k) {
      // zumbido grave que "gira" (dos osciladores desafinados)
      this.tone({ freq: 70, to: 140, dur: 1.9, type: 'sine', vol: 0.2 * k, attack: 0.2 });
      this.tone({ freq: 72, to: 145, dur: 1.9, type: 'triangle', vol: 0.08 * k, attack: 0.2, detune: 15 });
      this.noise({ dur: 1.8, vol: 0.06 * k, filter: 'lowpass', freq: 300, to: 1200, attack: 0.3 });
    },
    gravity_collapse(k) {
      this.tone({ freq: 500, to: 60, dur: 0.45, type: 'sine', vol: 0.22 * k });
      this.noise({ dur: 0.4, vol: 0.18 * k, filter: 'lowpass', freq: 2000, to: 150 });
    },
    ability_meteor(k) {
      // silbido de caída
      this.tone({ freq: 1800, to: 300, dur: 0.6, type: 'sine', vol: 0.12 * k });
      this.noise({ dur: 0.6, vol: 0.12 * k, filter: 'bandpass', freq: 3000, to: 600, q: 2 });
    },
    meteor_boom(k) {
      this.tone({ freq: 90, to: 35, dur: 0.7, type: 'sine', vol: 0.35 * k });
      this.noise({ dur: 0.9, vol: 0.32 * k, filter: 'lowpass', freq: 1400, to: 120 });
      this.noise({ dur: 0.25, vol: 0.18 * k, filter: 'highpass', freq: 2000, delay: 0.02 });
    },
  },
  music: {},
};
