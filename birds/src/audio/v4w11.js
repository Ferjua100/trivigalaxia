// Sonidos y música del MUNDO 11 «La Dimensión del Caos» (4.0). Dueño: agente `world11`. Formato de audio/world8.js:
//   sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }   music: { tema: {root, scale, bpm, lead, bass, prog} }
// Música 'w11' (data/worlds.js → music): un vals torcido en 7/8 sobre la escala de TONOS ENTEROS (ni mayor ni menor: suena a
// «otra dimensión»), con campanas de cristal que suben y bajan, un bajo que salta donde no se le espera y un coro lejano
// que se desliza. Juguetona y misteriosa, nunca tétrica. El tema del jefe ('w11boss') y el de su última fase ('w11boss2')
// se registran en entities/bosses/v4/zerath.js con bossTheme().
//
// Efectos (prefijo w11_): mecánicas → grav_on, grav_off, grav_in, portal, phase, mirror_break, mirror_copy, shift_warn,
// shift · enemigos → dup, dup_hit, dup_down, specter_fire, specter_ice, specter_down, portal_ready, guard_hit, guard_down,
// grav_flip, grav_away, grav_hit, grav_down, clone_reveal, clone_hit, clone_swap, clone_pop, clone_down, destroyer_clear,
// destroyer_hit, implode · Zerath → z_roar, z_devour, z_copy, z_pop, z_shuffle, z_law, z_good, z_void, z_reveal, z_collapse.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const ROOT = 61; // Do#4
const SCALE = [0, 2, 4, 6, 8, 10]; // tonos enteros
const PROG = [0, 2, 1, 4, 0, 3, 5, 2];
const deg = (d) => {
  const n = SCALE.length;
  const oct = Math.floor(d / n);
  return ROOT + SCALE[((d % n) + n) % n] + oct * 12;
};
// campanas: 14 corcheas (dos compases de 7/8); null = silencio
const BELL = [0, 2, 4, null, 5, 3, null, 4, 2, 0, null, 1, 3, null];
const VOICE = [4, null, null, 3, null, null, null, 2, null, null, 5, null, null, null];

const w11 = {
  root: ROOT,
  scale: SCALE,
  bpm: 132,
  lead: 'sine',
  bass: 'triangle',
  prog: PROG,
  step(step, delay, stepDur, dest) {
    const i = step % 7;
    const bar = Math.floor(step / 7) % PROG.length;
    const chord = PROG[bar];
    const pass = Math.floor(step / 56);
    // percusión de juguete: «tic» grave en 1, palmadas en 3 y 6 (compás de 7 = 2 + 2 + 3)
    if (i === 0) {
      this.tone({ freq: 120, to: 60, dur: 0.18, type: 'sine', vol: 0.26, delay, dest });
      this.noise({ dur: 0.04, vol: 0.04, filter: 'lowpass', freq: 600, delay, dest });
    }
    if (i === 2 || i === 4) this.noise({ dur: 0.05, vol: 0.05, filter: 'bandpass', freq: 3200, q: 2, delay, dest });
    if (i === 6) this.tone({ freq: 900, to: 1500, dur: 0.07, type: 'triangle', vol: 0.03, delay, dest });
    // bajo saltarín: tónica, salto de tritono y vuelta
    if (i === 0) this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 1.8, type: 'triangle', vol: 0.2, delay, dest, attack: 0.008 });
    if (i === 3) this.tone({ freq: NOTE(deg(chord + 3) - 24), dur: stepDur * 1.2, type: 'triangle', vol: 0.13, delay, dest, attack: 0.008 });
    if (i === 5) this.tone({ freq: NOTE(deg(chord + 1) - 12), dur: stepDur * 0.9, type: 'triangle', vol: 0.1, delay, dest, attack: 0.008 });
    // colchón que se desliza (medio tono arriba y vuelve): la «dimensión» respirando
    if (i === 0) {
      const f = NOTE(deg(chord) - 12);
      this.tone({ freq: f, to: f * 1.03, dur: stepDur * 6.8, type: 'sine', vol: 0.05, delay, dest, attack: 0.4 });
      this.tone({ freq: NOTE(deg(chord + 2) - 12), dur: stepDur * 6.8, type: 'sine', vol: 0.035, delay, dest, attack: 0.5 });
    }
    // campanas de cristal (entran al segundo compás; cada cuarta vuelta suenan una octava arriba)
    const b = BELL[step % 14];
    if (b != null && step >= 7) {
      const f = NOTE(deg(chord + b) + (pass % 4 === 3 ? 24 : 12));
      this.tone({ freq: f, dur: stepDur * 1.4, type: 'sine', vol: 0.07, delay, dest, attack: 0.004 });
      this.tone({ freq: f * 2.01, dur: stepDur * 0.7, type: 'sine', vol: 0.02, delay, dest, attack: 0.004 });
    }
    // coro lejano que resbala entre notas (en las vueltas impares)
    const v = VOICE[step % 14];
    if (v != null && pass % 2 === 1) {
      const f = NOTE(deg(chord + v));
      this.tone({ freq: f * 0.94, to: f, dur: stepDur * 2.6, type: 'triangle', vol: 0.05, delay, dest, attack: 0.12 });
    }
    // un «blip» de portal de vez en cuando
    if (step % 28 === 20) this.tone({ freq: 500, to: 1400, dur: 0.16, type: 'sine', vol: 0.03, delay, dest });
  },
};

export default {
  sfx: {
    // ---------------- mecánicas
    w11_grav_on(k) {
      this.tone({ freq: 220, to: 660, dur: 0.35, type: 'sine', vol: 0.1 * k });
    },
    w11_grav_off(k) {
      this.tone({ freq: 660, to: 220, dur: 0.3, type: 'sine', vol: 0.08 * k });
    },
    w11_grav_in(k) {
      this.tone({ freq: 300, to: 900, dur: 0.28, type: 'triangle', vol: 0.1 * k });
      this.tone({ freq: 450, to: 1350, dur: 0.28, type: 'sine', vol: 0.05 * k, delay: 0.04 });
    },
    w11_portal(k) {
      this.tone({ freq: 1200, to: 260, dur: 0.16, type: 'sine', vol: 0.12 * k });
      this.tone({ freq: 260, to: 1300, dur: 0.2, type: 'sine', vol: 0.12 * k, delay: 0.14 });
      this.noise({ dur: 0.2, vol: 0.08 * k, filter: 'bandpass', freq: 2400, q: 3 });
    },
    w11_phase(k) {
      this.tone({ freq: 880, to: 440, dur: 0.14, type: 'triangle', vol: 0.07 * k });
      this.tone({ freq: 440, to: 880, dur: 0.14, type: 'triangle', vol: 0.07 * k, delay: 0.1 });
    },
    w11_mirror_break(k) {
      this.noise({ dur: 0.45, vol: 0.26 * k, filter: 'highpass', freq: 4200 });
      for (let i = 0; i < 5; i++) this.tone({ freq: 1800 + Math.random() * 2400, dur: 0.16, type: 'sine', vol: 0.06 * k, delay: i * 0.045 });
    },
    w11_mirror_copy(k) {
      [0, 0.09, 0.18].forEach((d, i) => this.tone({ freq: 700 * Math.pow(1.26, i), dur: 0.22, type: 'sine', vol: 0.09 * k, delay: d }));
    },
    w11_shift_warn(k) {
      [0, 0.18].forEach((d) => this.tone({ freq: 520, to: 420, dur: 0.14, type: 'square', vol: 0.05 * k, delay: d }));
    },
    w11_shift(k) {
      this.noise({ dur: 0.7, vol: 0.2 * k, filter: 'bandpass', freq: 400, to: 3000, q: 1.2 });
      this.tone({ freq: 180, to: 720, dur: 0.6, type: 'sawtooth', vol: 0.06 * k });
      this.tone({ freq: 720, to: 1440, dur: 0.3, type: 'sine', vol: 0.08 * k, delay: 0.5 });
    },
    // ---------------- enemigos
    w11_dup(k) {
      this.tone({ freq: 500, to: 1000, dur: 0.14, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 500, to: 250, dur: 0.14, type: 'square', vol: 0.06 * k });
      this.tone({ freq: 1000, dur: 0.1, type: 'sine', vol: 0.08 * k, delay: 0.16 });
    },
    w11_dup_hit(k) {
      this.tone({ freq: 520, to: 380, dur: 0.12, type: 'triangle', vol: 0.1 * k });
    },
    w11_dup_down(k) {
      this.tone({ freq: 600, to: 150, dur: 0.3, type: 'triangle', vol: 0.11 * k });
    },
    w11_specter_fire(k) {
      this.noise({ dur: 0.3, vol: 0.14 * k, filter: 'lowpass', freq: 1800, to: 500 });
      this.tone({ freq: 300, to: 520, dur: 0.2, type: 'sawtooth', vol: 0.04 * k });
    },
    w11_specter_ice(k) {
      for (let i = 0; i < 4; i++) this.tone({ freq: 2000 + i * 420, dur: 0.14, type: 'sine', vol: 0.06 * k, delay: i * 0.04 });
    },
    w11_specter_down(k) {
      this.tone({ freq: 900, to: 200, dur: 0.5, type: 'sine', vol: 0.1 * k });
      this.noise({ dur: 0.4, vol: 0.08 * k, filter: 'highpass', freq: 3000 });
    },
    w11_portal_ready(k) {
      this.tone({ freq: 600, to: 900, dur: 0.15, type: 'sine', vol: 0.05 * k });
    },
    w11_guard_hit(k) {
      this.tone({ freq: 300, to: 200, dur: 0.14, type: 'triangle', vol: 0.12 * k });
    },
    w11_guard_down(k) {
      this.tone({ freq: 420, to: 110, dur: 0.4, type: 'triangle', vol: 0.12 * k });
      this.noise({ dur: 0.25, vol: 0.1 * k, filter: 'bandpass', freq: 2200, q: 3 });
    },
    w11_grav_flip(k) {
      this.tone({ freq: 300, to: 1200, dur: 0.22, type: 'sine', vol: 0.1 * k });
      this.tone({ freq: 1200, to: 300, dur: 0.22, type: 'sine', vol: 0.1 * k, delay: 0.2 });
    },
    w11_grav_away(k) {
      this.tone({ freq: 400, to: 2400, dur: 0.7, type: 'sine', vol: 0.1 * k });
    },
    w11_grav_hit(k) {
      this.tone({ freq: 640, to: 420, dur: 0.1, type: 'triangle', vol: 0.1 * k });
    },
    w11_grav_down(k) {
      this.tone({ freq: 700, to: 180, dur: 0.3, type: 'triangle', vol: 0.1 * k });
    },
    w11_clone_reveal(k) {
      [0, 0.08, 0.16].forEach((d, i) => this.tone({ freq: 1000 + i * 500, dur: 0.18, type: 'sine', vol: 0.08 * k, delay: d }));
    },
    w11_clone_hit(k) {
      this.tone({ freq: 1400, to: 900, dur: 0.12, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.06, vol: 0.1 * k, filter: 'highpass', freq: 5000 });
    },
    w11_clone_swap(k) {
      this.tone({ freq: 400, to: 1600, dur: 0.12, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 1600, to: 400, dur: 0.12, type: 'sine', vol: 0.09 * k, delay: 0.12 });
    },
    w11_clone_pop(k) {
      this.tone({ freq: 1200, to: 2400, dur: 0.07, type: 'sine', vol: 0.09 * k });
      this.noise({ dur: 0.08, vol: 0.08 * k, filter: 'highpass', freq: 6000 });
    },
    w11_clone_down(k) {
      this.tone({ freq: 1000, to: 160, dur: 0.4, type: 'square', vol: 0.05 * k });
      this.noise({ dur: 0.3, vol: 0.12 * k, filter: 'highpass', freq: 3500 });
    },
    w11_destroyer_clear(k) {
      [0, 0.1].forEach((d, i) => this.tone({ freq: 660 * (1 + i * 0.5), dur: 0.2, type: 'triangle', vol: 0.09 * k, delay: d }));
    },
    w11_destroyer_hit(k) {
      this.tone({ freq: 180, to: 120, dur: 0.16, type: 'sawtooth', vol: 0.08 * k });
      this.noise({ dur: 0.08, vol: 0.1 * k, filter: 'lowpass', freq: 900 });
    },
    w11_implode(k) {
      this.tone({ freq: 900, to: 50, dur: 0.6, type: 'sine', vol: 0.22 * k });
      this.noise({ dur: 0.6, vol: 0.2 * k, filter: 'bandpass', freq: 3000, to: 200, q: 1 });
      this.tone({ freq: 60, to: 40, dur: 0.3, type: 'sine', vol: 0.3 * k, delay: 0.55 });
    },
    // ---------------- Zerath
    w11_z_roar(k) {
      this.tone({ freq: 140, to: 60, dur: 1.0, type: 'sawtooth', vol: 0.14 * k });
      this.tone({ freq: 210, to: 95, dur: 1.0, type: 'sawtooth', vol: 0.08 * k, delay: 0.03 });
      this.noise({ dur: 0.9, vol: 0.2 * k, filter: 'bandpass', freq: 500, to: 1500, q: 0.7 });
    },
    w11_z_devour(k) {
      this.noise({ dur: 0.9, vol: 0.26 * k, filter: 'bandpass', freq: 2600, to: 200, q: 1.4 });
      this.tone({ freq: 500, to: 70, dur: 0.9, type: 'sine', vol: 0.16 * k });
      this.tone({ freq: 90, to: 50, dur: 0.2, type: 'sine', vol: 0.3 * k, delay: 0.9 });
    },
    w11_z_copy(k) {
      [0, 0.1, 0.2].forEach((d, i) => this.tone({ freq: 300 * Math.pow(1.5, i), to: 300 * Math.pow(1.5, i) * 1.2, dur: 0.3, type: 'square', vol: 0.05 * k, delay: d }));
    },
    w11_z_pop(k) {
      this.tone({ freq: 800, to: 1800, dur: 0.1, type: 'sine', vol: 0.12 * k });
      this.noise({ dur: 0.2, vol: 0.14 * k, filter: 'highpass', freq: 4000 });
    },
    w11_z_shuffle(k) {
      [0, 0.12, 0.24].forEach((d, i) => this.tone({ freq: i % 2 ? 1200 : 500, to: i % 2 ? 500 : 1200, dur: 0.12, type: 'sine', vol: 0.09 * k, delay: d }));
    },
    w11_z_law(k) {
      this.tone({ freq: 110, to: 220, dur: 0.5, type: 'sawtooth', vol: 0.08 * k });
      [0.1, 0.25, 0.4].forEach((d, i) => this.tone({ freq: 440 * Math.pow(1.19, i * 2), dur: 0.25, type: 'triangle', vol: 0.08 * k, delay: d }));
    },
    w11_z_good(k) {
      [0, 0.09, 0.18, 0.27].forEach((d, i) => this.tone({ freq: 523 * Math.pow(1.26, i), dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: d }));
    },
    w11_z_void(k) {
      this.tone({ freq: 700, to: 90, dur: 0.5, type: 'sine', vol: 0.14 * k });
      this.noise({ dur: 0.3, vol: 0.16 * k, filter: 'lowpass', freq: 800, to: 150, delay: 0.4 });
    },
    w11_z_reveal(k) {
      [0, 0.07, 0.14].forEach((d, i) => this.tone({ freq: 1200 + i * 400, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: d }));
    },
    w11_z_collapse(k) {
      this.tone({ freq: 1400, to: 40, dur: 1.4, type: 'sine', vol: 0.2 * k });
      this.noise({ dur: 1.4, vol: 0.22 * k, filter: 'bandpass', freq: 4000, to: 150, q: 0.8 });
      [1.4, 1.5, 1.6, 1.7].forEach((d, i) => this.tone({ freq: 523 * Math.pow(1.26, i), dur: 0.5, type: 'triangle', vol: 0.1 * k, delay: d }));
    },
  },
  music: { w11 },
};
