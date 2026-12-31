// Sonidos y música del MUNDO 10 «El Reino de los Dragones» (4.0). Dueño: agente `world10`. Formato de audio/world8.js:
//   sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }   music: { tema: {root, scale, bpm, lead, bass, prog} }
// Música 'w10' (data/worlds.js → music): marcha de aventura medieval en Re dórico — timbales, bajo de «laúd», trompas
// que cantan la melodía y un arpa por encima. Heroica y alegre, sin estridencias. Los temas del jefe ('w10boss' y
// 'w10boss2', el del escenario en llamas) se registran en entities/bosses/v4/ignar.js con bossTheme().
//
// Efectos (prefijo w10_): mecánicas → vent, hiss, scorch, updraft, wing_hit, wing_fall, rumble, rock_fall, rock_hit, melt,
// egg_crack, egg_save, hatch, treasure · enemigos → cough, dragon_hit, dragon_down, clang, armor_break, armor_down, sword,
// knight_hit, knight_down, flap, daze, fuse, boom, lava_hot, lava_cool, lava_plop, rock_crack, lava_down · Ignar → roar,
// breath, wings, fireball, geyser, orb, extinguish, crash, rebirth.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const ROOT = 62; // Re4
const SCALE = [0, 2, 3, 5, 7, 9, 10]; // dórico
const PROG = [0, 0, 3, 4, 0, 5, 3, 4];
const deg = (d) => {
  const n = SCALE.length;
  const oct = Math.floor(d / n);
  return ROOT + SCALE[((d % n) + n) % n] + oct * 12;
};
// melodía de trompas: 32 corcheas por vuelta (grados sobre el acorde; null = silencio)
const HORN = [0, null, 2, 4, null, 4, 5, 4, 2, null, 0, null, 2, null, null, null, 4, null, 5, 7, null, 7, 9, 7, 5, null, 4, 2, 4, null, null, null];
const HARP = [0, 2, 4, 7, 4, 2];

const w10 = {
  root: ROOT,
  scale: SCALE,
  bpm: 112,
  lead: 'triangle',
  bass: 'triangle',
  prog: PROG,
  step(step, delay, stepDur, dest) {
    const bar = Math.floor(step / 8) % PROG.length;
    const i = step % 8;
    const chord = PROG[bar];
    // timbales: «pom … pom-pom» de marcha
    if (i === 0 || i === 3 || i === 4) {
      this.tone({ freq: i === 0 ? 96 : 110, to: 52, dur: 0.22, type: 'sine', vol: i === 0 ? 0.32 : 0.2, delay, dest });
      this.noise({ dur: 0.05, vol: 0.05, filter: 'lowpass', freq: 500, delay, dest });
    }
    // pandereta suave en los contratiempos
    if (i % 2 === 1) this.noise({ dur: 0.03, vol: 0.022, filter: 'highpass', freq: 7000, delay, dest });
    if (i === 6) this.noise({ dur: 0.09, vol: 0.05, filter: 'bandpass', freq: 2600, q: 1.2, delay, dest });
    // bajo de laúd: tónica y quinta
    if (i === 0 || i === 4) this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 2.6, type: 'triangle', vol: 0.2, delay, dest, attack: 0.008 });
    if (i === 2 || i === 6) this.tone({ freq: NOTE(deg(chord + 4) - 24), dur: stepDur * 1.6, type: 'triangle', vol: 0.12, delay, dest, attack: 0.008 });
    // acorde de fondo (órgano de castillo, muy bajito)
    if (i === 0) [0, 2, 4].forEach((o) => this.tone({ freq: NOTE(deg(chord + o) - 12), dur: stepDur * 7.6, type: 'sine', vol: 0.04, delay, dest, attack: 0.3 }));
    // arpa
    const h = HARP[step % HARP.length];
    this.tone({ freq: NOTE(deg(chord + h) + 12), dur: stepDur * 0.9, type: 'triangle', vol: 0.03, delay, dest, attack: 0.004 });
    // trompas: la melodía entra tras 2 compases de marcha y descansa uno de cada cuatro pases
    const pass = Math.floor(step / 64);
    const m = HORN[step % 32];
    if (m != null && step >= 16 && pass % 4 !== 3) {
      const f = NOTE(deg(chord + m));
      this.tone({ freq: f, dur: stepDur * 1.5, type: 'sawtooth', vol: 0.028, delay, dest, attack: 0.03 });
      this.tone({ freq: f, dur: stepDur * 1.5, type: 'triangle', vol: 0.085, delay, dest, attack: 0.03 });
      if (pass % 2 === 1) this.tone({ freq: f * 1.5, dur: stepDur * 1.2, type: 'sine', vol: 0.022, delay, dest, attack: 0.03 }); // segunda voz en quintas
    }
  },
};

export default {
  sfx: {
    // ------------------------------------------------------------------ mecánicas
    w10_vent(k) {
      this.noise({ dur: 0.7, vol: 0.2 * k, filter: 'bandpass', freq: 500, to: 1800, q: 0.8 });
      this.tone({ freq: 90, to: 160, dur: 0.5, type: 'sawtooth', vol: 0.05 * k });
    },
    w10_hiss(k) {
      this.noise({ dur: 0.6, vol: 0.18 * k, filter: 'highpass', freq: 5000, to: 2500 });
    },
    w10_scorch(k) {
      this.noise({ dur: 0.25, vol: 0.2 * k, filter: 'bandpass', freq: 2200, to: 700, q: 1.2 });
      this.tone({ freq: 500, to: 180, dur: 0.22, type: 'triangle', vol: 0.1 * k });
    },
    w10_updraft(k) {
      this.noise({ dur: 0.6, vol: 0.16 * k, filter: 'bandpass', freq: 400, to: 2400, q: 1.4 });
      this.tone({ freq: 300, to: 900, dur: 0.45, type: 'sine', vol: 0.05 * k });
    },
    w10_wing_hit(k) {
      this.noise({ dur: 0.18, vol: 0.16 * k, filter: 'lowpass', freq: 900, to: 300 });
      this.tone({ freq: 700, to: 400, dur: 0.12, type: 'triangle', vol: 0.08 * k });
    },
    w10_wing_fall(k) {
      this.tone({ freq: 900, to: 180, dur: 0.6, type: 'sine', vol: 0.12 * k });
      this.noise({ dur: 0.5, vol: 0.1 * k, filter: 'lowpass', freq: 700, to: 200 });
    },
    w10_rumble(k) {
      this.noise({ dur: 0.9, vol: 0.22 * k, filter: 'lowpass', freq: 160, to: 70 });
      this.tone({ freq: 55, to: 40, dur: 0.8, type: 'sine', vol: 0.2 * k });
    },
    w10_rock_fall(k) {
      this.noise({ dur: 0.7, vol: 0.12 * k, filter: 'bandpass', freq: 1800, to: 500, q: 1 });
      this.tone({ freq: 700, to: 200, dur: 0.7, type: 'sine', vol: 0.05 * k });
    },
    w10_rock_hit(k) {
      this.noise({ dur: 0.4, vol: 0.3 * k, filter: 'lowpass', freq: 900, to: 150 });
      this.tone({ freq: 110, to: 45, dur: 0.3, type: 'sine', vol: 0.3 * k });
    },
    w10_melt(k) {
      this.tone({ freq: 520, to: 240, dur: 0.35, type: 'sine', vol: 0.09 * k });
      this.noise({ dur: 0.25, vol: 0.05 * k, filter: 'lowpass', freq: 1200, to: 400 });
    },
    w10_egg_crack(k) {
      [0, 0.07, 0.16].forEach((d) => this.noise({ dur: 0.04, vol: 0.14 * k, filter: 'highpass', freq: 3200, delay: d }));
    },
    w10_egg_save(k) {
      [0, 0.09, 0.18, 0.27].forEach((d, i) => this.tone({ freq: 660 * Math.pow(1.19, i), dur: 0.16, type: 'sine', vol: 0.12 * k, delay: d }));
    },
    w10_hatch(k) {
      this.noise({ dur: 0.18, vol: 0.2 * k, filter: 'highpass', freq: 2600 });
      this.tone({ freq: 500, to: 900, dur: 0.16, type: 'square', vol: 0.06 * k, delay: 0.16 });
      this.tone({ freq: 700, to: 1100, dur: 0.14, type: 'square', vol: 0.05 * k, delay: 0.34 });
    },
    w10_treasure(k) {
      [0, 0.05, 0.1, 0.16].forEach((d, i) => this.tone({ freq: 1200 + i * 260, dur: 0.1, type: 'triangle', vol: 0.1 * k, delay: d }));
    },
    // ------------------------------------------------------------------ enemigos
    w10_cough(k) {
      [0, 0.16].forEach((d) => {
        this.noise({ dur: 0.1, vol: 0.2 * k, filter: 'bandpass', freq: 900, q: 1.5, delay: d });
        this.tone({ freq: 420, to: 260, dur: 0.1, type: 'square', vol: 0.05 * k, delay: d });
      });
    },
    w10_dragon_hit(k) {
      this.tone({ freq: 620, to: 380, dur: 0.14, type: 'square', vol: 0.07 * k });
    },
    w10_dragon_down(k) {
      this.tone({ freq: 700, to: 200, dur: 0.4, type: 'triangle', vol: 0.14 * k });
      this.noise({ dur: 0.2, vol: 0.08 * k, filter: 'lowpass', freq: 1500 });
    },
    w10_clang(k) {
      this.tone({ freq: 1500, dur: 0.18, type: 'triangle', vol: 0.12 * k });
      this.tone({ freq: 2260, dur: 0.14, type: 'sine', vol: 0.07 * k });
      this.noise({ dur: 0.04, vol: 0.12 * k, filter: 'highpass', freq: 4000 });
    },
    w10_armor_break(k) {
      this.noise({ dur: 0.22, vol: 0.22 * k, filter: 'bandpass', freq: 2600, to: 900, q: 1 });
      this.tone({ freq: 1100, to: 500, dur: 0.2, type: 'triangle', vol: 0.1 * k });
    },
    w10_armor_down(k) {
      this.noise({ dur: 0.4, vol: 0.2 * k, filter: 'bandpass', freq: 1800, to: 400, q: 0.8 });
      this.tone({ freq: 300, to: 110, dur: 0.4, type: 'sawtooth', vol: 0.06 * k });
    },
    w10_sword(k) {
      this.noise({ dur: 0.12, vol: 0.2 * k, filter: 'highpass', freq: 3500 });
      this.tone({ freq: 1900, to: 2600, dur: 0.22, type: 'triangle', vol: 0.11 * k });
      this.tone({ freq: 2850, dur: 0.3, type: 'sine', vol: 0.05 * k, delay: 0.02 });
    },
    w10_knight_hit(k) {
      this.tone({ freq: 400, to: 250, dur: 0.14, type: 'sawtooth', vol: 0.06 * k });
      this.noise({ dur: 0.06, vol: 0.1 * k, filter: 'highpass', freq: 3000 });
    },
    w10_knight_down(k) {
      this.noise({ dur: 0.5, vol: 0.18 * k, filter: 'bandpass', freq: 2200, to: 500, q: 0.9 });
      this.tone({ freq: 500, to: 120, dur: 0.5, type: 'triangle', vol: 0.12 * k });
    },
    w10_flap(k) {
      this.noise({ dur: 0.2, vol: 0.12 * k, filter: 'lowpass', freq: 600, to: 200 });
    },
    w10_daze(k) {
      [0, 0.12, 0.24].forEach((d, i) => this.tone({ freq: 900 - i * 140, to: 700 - i * 140, dur: 0.14, type: 'sine', vol: 0.1 * k, delay: d }));
    },
    w10_fuse(k) {
      this.noise({ dur: 0.9, vol: 0.12 * k, filter: 'highpass', freq: 5000 });
      this.tone({ freq: 500, to: 1300, dur: 0.9, type: 'square', vol: 0.03 * k });
    },
    w10_boom(k) {
      this.noise({ dur: 0.5, vol: 0.36 * k, filter: 'lowpass', freq: 1300, to: 150 });
      this.tone({ freq: 140, to: 40, dur: 0.4, type: 'sine', vol: 0.35 * k });
    },
    w10_lava_hot(k) {
      this.noise({ dur: 0.5, vol: 0.12 * k, filter: 'bandpass', freq: 400, to: 1400, q: 0.9 });
      this.tone({ freq: 130, to: 220, dur: 0.45, type: 'sawtooth', vol: 0.05 * k });
    },
    w10_lava_cool(k) {
      this.noise({ dur: 0.6, vol: 0.14 * k, filter: 'highpass', freq: 4500, to: 2000 });
      this.tone({ freq: 240, to: 120, dur: 0.4, type: 'sine', vol: 0.08 * k });
    },
    w10_lava_plop(k) {
      this.tone({ freq: 240, to: 110, dur: 0.16, type: 'sine', vol: 0.18 * k });
      this.tone({ freq: 380, to: 520, dur: 0.07, type: 'sine', vol: 0.08 * k, delay: 0.12 });
    },
    w10_rock_crack(k) {
      this.noise({ dur: 0.14, vol: 0.22 * k, filter: 'bandpass', freq: 1400, q: 1.4 });
      this.tone({ freq: 190, to: 110, dur: 0.12, type: 'square', vol: 0.06 * k });
    },
    w10_lava_down(k) {
      this.noise({ dur: 0.6, vol: 0.28 * k, filter: 'lowpass', freq: 1000, to: 160 });
      this.tone({ freq: 160, to: 50, dur: 0.5, type: 'sine', vol: 0.26 * k });
    },
    // ------------------------------------------------------------------ Ignar
    w10_roar(k) {
      this.tone({ freq: 150, to: 70, dur: 1.0, type: 'sawtooth', vol: 0.16 * k });
      this.tone({ freq: 226, to: 96, dur: 0.9, type: 'square', vol: 0.06 * k, detune: 18 });
      this.noise({ dur: 1.0, vol: 0.2 * k, filter: 'bandpass', freq: 600, to: 220, q: 0.7 });
    },
    w10_breath(k) {
      this.noise({ dur: 1.1, vol: 0.28 * k, filter: 'bandpass', freq: 700, to: 2200, q: 0.6 });
      this.tone({ freq: 110, to: 180, dur: 1.0, type: 'sawtooth', vol: 0.06 * k });
    },
    w10_wings(k) {
      [0, 0.28].forEach((d) => this.noise({ dur: 0.26, vol: 0.18 * k, filter: 'lowpass', freq: 520, to: 140, delay: d }));
    },
    w10_fireball(k) {
      this.noise({ dur: 0.6, vol: 0.24 * k, filter: 'lowpass', freq: 2400, to: 300 });
      this.tone({ freq: 320, to: 90, dur: 0.5, type: 'sawtooth', vol: 0.06 * k });
    },
    w10_geyser(k) {
      this.noise({ dur: 0.8, vol: 0.3 * k, filter: 'bandpass', freq: 300, to: 1600, q: 0.8 });
      this.tone({ freq: 70, to: 140, dur: 0.6, type: 'sine', vol: 0.26 * k });
    },
    w10_orb(k) {
      this.tone({ freq: 500, to: 1200, dur: 0.25, type: 'sine', vol: 0.12 * k });
      this.noise({ dur: 0.3, vol: 0.12 * k, filter: 'highpass', freq: 3000 });
    },
    w10_extinguish(k) {
      this.noise({ dur: 0.7, vol: 0.2 * k, filter: 'highpass', freq: 4200, to: 1800 });
      this.tone({ freq: 700, to: 1000, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: 0.1 });
    },
    w10_crash(k) {
      this.noise({ dur: 0.6, vol: 0.36 * k, filter: 'lowpass', freq: 700, to: 100 });
      this.tone({ freq: 90, to: 36, dur: 0.5, type: 'sine', vol: 0.36 * k });
    },
    w10_rebirth(k) {
      [0, 0.14, 0.28, 0.42, 0.56].forEach((d, i) => this.tone({ freq: 220 * Math.pow(1.26, i), dur: 0.5, type: 'triangle', vol: 0.1 * k, delay: d }));
      this.noise({ dur: 1.2, vol: 0.16 * k, filter: 'bandpass', freq: 500, to: 3000, q: 0.8 });
    },
  },
  music: { w10 },
};
