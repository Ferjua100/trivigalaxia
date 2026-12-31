// Sonidos y música del MUNDO 12 «El Universo Legendario» (4.0). Dueño: agente `world12`. Formato de audio/world8.js:
//   sfx: { nombre(k, opts) { this.tone({...}); this.noise({...}); } }   music: { tema: {root, scale, bpm, lead, bass, prog} }
// Música 'w12' (data/worlds.js → music): un himno espacial lento en modo LIDIO (la cuarta aumentada suena a «cielo
// abierto»): colchón de cuerdas que respira, arpegio de cristal en tresillos, una melodía de trompa lejana y un latido
// grave, como un púlsar. Majestuosa y tranquila; nunca tétrica. Los temas de Astrion ('w12boss', 'w12boss2' y
// 'w12boss3', el de su forma final) se registran en entities/bosses/v4/astrion.js con bossTheme().
//
// Efectos (prefijo w12_): mecánicas → gravity, hole_pull, hole_spit, hole_eat, meteor_warn, meteor_aim, meteor_fall,
// meteor_hit, shield_hit, shield_down, shield_pause, orbit, magnet, magnet_flip, magnet_pulse · enemigos → soldier_hit,
// soldier_down, bot_bolt, bot_overload, bot_hit, bot_stomp, bot_down, alien_lift, alien_drop, alien_hit, alien_down,
// hunter_dodge, hunter_jam, hunter_ready, hunter_hit, hunter_down, guard_hit, guard_block, guard_swap, guard_down,
// eater_eat, eater_hit, eater_down · Astrion → a_roar, a_star, a_shield, a_summon, a_nova, a_teleport, a_hole, a_good,
// a_transform, a_fall, a_fanfare.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const ROOT = 62; // Re4
const SCALE = [0, 2, 4, 6, 7, 9, 11]; // lidio
const PROG = [0, 4, 1, 3, 0, 5, 1, 4];
const deg = (d) => {
  const n = SCALE.length;
  const oct = Math.floor(d / n);
  return ROOT + SCALE[((d % n) + n) % n] + oct * 12;
};
// arpegio: 12 corcheas por compás (cuatro tresillos); null = silencio
const ARP = [0, 2, 4, 7, 4, 2, 0, 4, 6, 9, 6, 4];
// melodía de trompa: una nota larga cada medio compás
const HORN = [4, null, 6, 7, null, 9, 8, null, 7, null, 4, 5, null, 2, 4, null];

const w12 = {
  root: ROOT,
  scale: SCALE,
  bpm: 96,
  lead: 'sine',
  bass: 'triangle',
  prog: PROG,
  step(step, delay, stepDur, dest) {
    const i = step % 12;
    const bar = Math.floor(step / 12) % PROG.length;
    const chord = PROG[bar];
    const pass = Math.floor(step / (12 * PROG.length));
    // púlsar: latido grave doble al principio de cada compás
    if (i === 0 || i === 2) this.tone({ freq: 70, to: 46, dur: 0.22, type: 'sine', vol: i === 0 ? 0.3 : 0.16, delay, dest });
    if (i === 6) this.noise({ dur: 0.5, vol: 0.025, filter: 'bandpass', freq: 5200, q: 3, delay, dest, attack: 0.2 });
    // bajo: tónica larga y quinta
    if (i === 0) this.tone({ freq: NOTE(deg(chord) - 24), dur: stepDur * 5.6, type: 'triangle', vol: 0.2, delay, dest, attack: 0.02 });
    if (i === 6) this.tone({ freq: NOTE(deg(chord + 4) - 24), dur: stepDur * 5.2, type: 'triangle', vol: 0.13, delay, dest, attack: 0.02 });
    // colchón de cuerdas: acorde abierto que entra despacio
    if (i === 0)
      [0, 4, 9].forEach((o, k) => {
        const f = NOTE(deg(chord + o) - 12);
        this.tone({ freq: f, dur: stepDur * 11.6, type: 'sine', vol: 0.05 - k * 0.008, delay, dest, attack: 0.6 });
        this.tone({ freq: f * 1.004, dur: stepDur * 11.6, type: 'triangle', vol: 0.02, delay, dest, attack: 0.8 });
      });
    // arpegio de cristal (desde el segundo compás; cada tercera vuelta, una octava más arriba)
    if (step >= 12) {
      const a = ARP[i];
      const f = NOTE(deg(chord + a) + (pass % 3 === 2 ? 24 : 12));
      this.tone({ freq: f, dur: stepDur * 1.6, type: 'sine', vol: i % 3 === 0 ? 0.06 : 0.035, delay, dest, attack: 0.004 });
      if (i % 3 === 0) this.tone({ freq: f * 2, dur: stepDur * 0.8, type: 'sine', vol: 0.014, delay, dest, attack: 0.004 });
    }
    // trompa lejana (vueltas impares): notas largas que se deslizan al llegar
    if (pass % 2 === 1 && i % 6 === 0) {
      const h = HORN[(bar * 2 + i / 6) % HORN.length];
      if (h != null) {
        const f = NOTE(deg(chord + h));
        this.tone({ freq: f * 0.97, to: f, dur: stepDur * 5.4, type: 'triangle', vol: 0.06, delay, dest, attack: 0.18 });
      }
    }
    // una estrella fugaz de vez en cuando
    if (step % 96 === 70) this.tone({ freq: 2600, to: 900, dur: 0.5, type: 'sine', vol: 0.025, delay, dest });
  },
};

export default {
  sfx: {
    // ---------------- mecánicas
    w12_gravity(k) {
      this.tone({ freq: 520, to: 180, dur: 0.4, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 780, to: 270, dur: 0.4, type: 'sine', vol: 0.04 * k, delay: 0.03 });
    },
    w12_hole_pull(k) {
      this.tone({ freq: 240, to: 60, dur: 0.6, type: 'sawtooth', vol: 0.05 * k });
      this.noise({ dur: 0.6, vol: 0.08 * k, filter: 'lowpass', freq: 900, to: 150 });
    },
    w12_hole_spit(k) {
      this.tone({ freq: 500, to: 70, dur: 0.18, type: 'sine', vol: 0.16 * k });
      this.tone({ freq: 90, to: 1100, dur: 0.24, type: 'triangle', vol: 0.14 * k, delay: 0.16 });
      this.noise({ dur: 0.2, vol: 0.1 * k, filter: 'bandpass', freq: 1800, q: 2, delay: 0.16 });
    },
    w12_hole_eat(k) {
      this.tone({ freq: 400, to: 50, dur: 0.3, type: 'sine', vol: 0.16 * k });
      this.noise({ dur: 0.18, vol: 0.08 * k, filter: 'lowpass', freq: 500, delay: 0.1 });
    },
    w12_meteor_warn(k) {
      [0, 0.16, 0.32].forEach((d) => this.tone({ freq: 880, to: 700, dur: 0.1, type: 'square', vol: 0.045 * k, delay: d }));
    },
    w12_meteor_aim(k) {
      [0, 0.08, 0.16].forEach((d, i) => this.tone({ freq: 660 * Math.pow(1.26, i), dur: 0.18, type: 'triangle', vol: 0.09 * k, delay: d }));
    },
    w12_meteor_fall(k) {
      this.noise({ dur: 0.62, vol: 0.16 * k, filter: 'bandpass', freq: 2600, to: 500, q: 1.4 });
      this.tone({ freq: 1500, to: 200, dur: 0.6, type: 'sawtooth', vol: 0.04 * k });
    },
    w12_meteor_hit(k) {
      this.noise({ dur: 0.5, vol: 0.34 * k, filter: 'lowpass', freq: 1100, to: 140 });
      this.tone({ freq: 110, to: 38, dur: 0.4, type: 'sine', vol: 0.34 * k });
    },
    w12_shield_hit(k) {
      this.tone({ freq: 300, to: 1200, dur: 0.14, type: 'square', vol: 0.06 * k });
      this.noise({ dur: 0.12, vol: 0.1 * k, filter: 'highpass', freq: 5000 });
    },
    w12_shield_down(k) {
      this.tone({ freq: 1100, to: 110, dur: 0.5, type: 'sawtooth', vol: 0.07 * k });
      this.noise({ dur: 0.3, vol: 0.12 * k, filter: 'bandpass', freq: 3000, to: 400, q: 1 });
    },
    w12_shield_pause(k) {
      this.tone({ freq: 900, to: 450, dur: 0.2, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 450, to: 225, dur: 0.2, type: 'sine', vol: 0.07 * k, delay: 0.14 });
    },
    w12_orbit(k) {
      this.tone({ freq: 160, to: 320, dur: 0.5, type: 'triangle', vol: 0.08 * k, attack: 0.1 });
      this.tone({ freq: 320, to: 160, dur: 0.5, type: 'triangle', vol: 0.07 * k, delay: 0.5, attack: 0.05 });
      this.noise({ dur: 1, vol: 0.03 * k, filter: 'bandpass', freq: 900, q: 4, attack: 0.2 });
    },
    w12_magnet(k) {
      this.tone({ freq: 140, to: 190, dur: 0.3, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 143, to: 196, dur: 0.3, type: 'square', vol: 0.05 * k });
    },
    w12_magnet_flip(k) {
      this.tone({ freq: 300, to: 600, dur: 0.12, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 600, to: 300, dur: 0.12, type: 'square', vol: 0.05 * k, delay: 0.12 });
    },
    w12_magnet_pulse(k) {
      this.tone({ freq: 90, to: 520, dur: 0.22, type: 'sawtooth', vol: 0.1 * k });
      this.tone({ freq: 520, to: 60, dur: 0.4, type: 'square', vol: 0.07 * k, delay: 0.2 });
      this.noise({ dur: 0.3, vol: 0.14 * k, filter: 'bandpass', freq: 1400, q: 2, delay: 0.18 });
    },
    // ---------------- enemigos
    w12_soldier_hit(k) {
      this.tone({ freq: 900, to: 500, dur: 0.1, type: 'triangle', vol: 0.1 * k });
      this.noise({ dur: 0.06, vol: 0.1 * k, filter: 'bandpass', freq: 3200, q: 4 });
    },
    w12_soldier_down(k) {
      [0, 0.09, 0.18].forEach((d, i) => this.tone({ freq: 700 / Math.pow(1.2, i), dur: 0.16, type: 'triangle', vol: 0.1 * k, delay: d }));
    },
    w12_bot_bolt(k) {
      this.tone({ freq: 1600, to: 2400, dur: 0.05, type: 'square', vol: 0.05 * k });
      this.tone({ freq: 1200, dur: 0.05, type: 'square', vol: 0.04 * k, delay: 0.07 });
    },
    w12_bot_overload(k) {
      for (let i = 0; i < 6; i++) this.tone({ freq: 300 + i * 160, dur: 0.07, type: 'sawtooth', vol: 0.06 * k, delay: i * 0.06 });
      this.noise({ dur: 0.5, vol: 0.14 * k, filter: 'highpass', freq: 4000, delay: 0.3 });
    },
    w12_bot_hit(k) {
      this.tone({ freq: 240, to: 180, dur: 0.18, type: 'square', vol: 0.09 * k });
      this.noise({ dur: 0.08, vol: 0.14 * k, filter: 'bandpass', freq: 1700, q: 5 });
    },
    w12_bot_stomp(k) {
      this.tone({ freq: 100, to: 34, dur: 0.4, type: 'sine', vol: 0.4 * k });
      this.noise({ dur: 0.3, vol: 0.22 * k, filter: 'lowpass', freq: 600 });
    },
    w12_bot_down(k) {
      this.tone({ freq: 500, to: 60, dur: 0.6, type: 'sawtooth', vol: 0.08 * k });
      this.noise({ dur: 0.5, vol: 0.2 * k, filter: 'bandpass', freq: 2200, to: 300, q: 1 });
    },
    w12_alien_lift(k) {
      this.tone({ freq: 260, to: 780, dur: 0.6, type: 'sine', vol: 0.1 * k, attack: 0.1 });
      this.tone({ freq: 390, to: 1170, dur: 0.6, type: 'sine', vol: 0.05 * k, attack: 0.1 });
    },
    w12_alien_drop(k) {
      this.tone({ freq: 900, to: 150, dur: 0.35, type: 'sine', vol: 0.12 * k });
    },
    w12_alien_hit(k) {
      this.tone({ freq: 620, to: 380, dur: 0.14, type: 'triangle', vol: 0.1 * k });
    },
    w12_alien_down(k) {
      this.tone({ freq: 700, to: 200, dur: 0.5, type: 'sine', vol: 0.12 * k });
      this.tone({ freq: 1050, to: 300, dur: 0.5, type: 'sine', vol: 0.05 * k, delay: 0.05 });
    },
    w12_hunter_dodge(k) {
      this.noise({ dur: 0.25, vol: 0.18 * k, filter: 'bandpass', freq: 900, to: 4200, q: 1.5 });
      this.tone({ freq: 400, to: 1400, dur: 0.2, type: 'sawtooth', vol: 0.04 * k });
    },
    w12_hunter_jam(k) {
      [0, 0.09, 0.18].forEach((d) => this.noise({ dur: 0.07, vol: 0.14 * k, filter: 'lowpass', freq: 700, delay: d }));
      this.tone({ freq: 300, to: 120, dur: 0.3, type: 'square', vol: 0.05 * k, delay: 0.1 });
    },
    w12_hunter_ready(k) {
      this.tone({ freq: 500, to: 1000, dur: 0.16, type: 'triangle', vol: 0.06 * k });
    },
    w12_hunter_hit(k) {
      this.tone({ freq: 800, to: 420, dur: 0.12, type: 'triangle', vol: 0.1 * k });
    },
    w12_hunter_down(k) {
      this.noise({ dur: 0.5, vol: 0.14 * k, filter: 'bandpass', freq: 3000, to: 300, q: 1.2 });
      this.tone({ freq: 900, to: 120, dur: 0.5, type: 'sawtooth', vol: 0.05 * k });
    },
    w12_guard_hit(k) {
      this.tone({ freq: 520, to: 300, dur: 0.14, type: 'triangle', vol: 0.11 * k });
    },
    w12_guard_block(k) {
      this.tone({ freq: 1400, dur: 0.22, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 2100, dur: 0.3, type: 'sine', vol: 0.05 * k, delay: 0.02 });
      this.noise({ dur: 0.05, vol: 0.1 * k, filter: 'highpass', freq: 5000 });
    },
    w12_guard_swap(k) {
      this.tone({ freq: 700, to: 1050, dur: 0.14, type: 'sine', vol: 0.06 * k });
    },
    w12_guard_down(k) {
      [0, 0.1, 0.2, 0.3].forEach((d, i) => this.tone({ freq: 880 / Math.pow(1.19, i), dur: 0.2, type: 'sine', vol: 0.09 * k, delay: d }));
    },
    w12_eater_eat(k) {
      this.tone({ freq: 1500, to: 300, dur: 0.38, type: 'sine', vol: 0.09 * k });
      this.tone({ freq: 200, to: 120, dur: 0.12, type: 'square', vol: 0.08 * k, delay: 0.42 });
      this.tone({ freq: 240, to: 140, dur: 0.12, type: 'square', vol: 0.08 * k, delay: 0.58 });
    },
    w12_eater_hit(k) {
      this.tone({ freq: 300, to: 160, dur: 0.16, type: 'sine', vol: 0.14 * k });
    },
    w12_eater_down(k) {
      this.tone({ freq: 200, to: 1200, dur: 0.3, type: 'sine', vol: 0.12 * k });
      [0.3, 0.38, 0.46].forEach((d, i) => this.tone({ freq: 1200 + i * 300, dur: 0.2, type: 'sine', vol: 0.08 * k, delay: d }));
    },
    // ---------------- Astrion
    w12_a_roar(k) {
      this.tone({ freq: 196, dur: 0.9, type: 'sawtooth', vol: 0.07 * k, attack: 0.05 });
      this.tone({ freq: 294, dur: 0.9, type: 'sawtooth', vol: 0.05 * k, attack: 0.05 });
      this.tone({ freq: 392, to: 784, dur: 0.9, type: 'triangle', vol: 0.08 * k, attack: 0.1 });
      this.noise({ dur: 0.9, vol: 0.08 * k, filter: 'bandpass', freq: 600, to: 2400, q: 0.8 });
    },
    w12_a_star(k) {
      this.tone({ freq: 2200, to: 500, dur: 0.4, type: 'sine', vol: 0.08 * k });
      this.noise({ dur: 0.25, vol: 0.14 * k, filter: 'lowpass', freq: 900, delay: 0.38 });
    },
    w12_a_shield(k) {
      [0, 0.07, 0.14, 0.21].forEach((d, i) => this.tone({ freq: 600 * Math.pow(1.19, i), dur: 0.3, type: 'sine', vol: 0.07 * k, delay: d }));
    },
    w12_a_summon(k) {
      this.tone({ freq: 150, to: 600, dur: 0.5, type: 'triangle', vol: 0.1 * k });
      this.noise({ dur: 0.5, vol: 0.08 * k, filter: 'bandpass', freq: 500, to: 3000, q: 2 });
    },
    w12_a_nova(k) {
      this.tone({ freq: 80, to: 900, dur: 0.5, type: 'sawtooth', vol: 0.08 * k });
      this.noise({ dur: 0.9, vol: 0.3 * k, filter: 'lowpass', freq: 3000, to: 200, delay: 0.45 });
      this.tone({ freq: 90, to: 40, dur: 0.7, type: 'sine', vol: 0.36 * k, delay: 0.45 });
    },
    w12_a_teleport(k) {
      this.tone({ freq: 1800, to: 300, dur: 0.2, type: 'sine', vol: 0.1 * k });
      this.tone({ freq: 300, to: 1800, dur: 0.24, type: 'sine', vol: 0.1 * k, delay: 0.24 });
    },
    w12_a_hole(k) {
      this.tone({ freq: 500, to: 40, dur: 0.9, type: 'sine', vol: 0.16 * k });
      this.noise({ dur: 0.9, vol: 0.12 * k, filter: 'lowpass', freq: 1200, to: 100 });
    },
    w12_a_good(k) {
      [0, 0.08, 0.16, 0.24].forEach((d, i) => this.tone({ freq: 587 * Math.pow(1.26, i), dur: 0.22, type: 'triangle', vol: 0.09 * k, delay: d }));
    },
    w12_a_transform(k) {
      this.tone({ freq: 110, to: 1760, dur: 1.5, type: 'sawtooth', vol: 0.06 * k, attack: 0.2 });
      this.noise({ dur: 1.5, vol: 0.14 * k, filter: 'bandpass', freq: 300, to: 6000, q: 0.8, attack: 0.3 });
      [1.5, 1.6, 1.7, 1.8, 1.9].forEach((d, i) => this.tone({ freq: 587 * Math.pow(1.335, i), dur: 0.9, type: 'sine', vol: 0.09 * k, delay: d }));
    },
    w12_a_fall(k) {
      this.tone({ freq: 1600, to: 60, dur: 1.6, type: 'sine', vol: 0.16 * k });
      this.noise({ dur: 1.6, vol: 0.16 * k, filter: 'bandpass', freq: 5000, to: 200, q: 0.8 });
    },
    w12_a_fanfare(k) {
      // re – fa# – la – re' – fa#' y acorde final (re mayor: «¡lo has conseguido!»)
      [62, 66, 69, 74, 78].forEach((n, i) => this.tone({ freq: NOTE(n), dur: 0.28, type: 'triangle', vol: 0.12 * k, delay: i * 0.14 }));
      [62, 69, 74, 78, 81].forEach((n) => this.tone({ freq: NOTE(n), dur: 1.6, type: 'sine', vol: 0.07 * k, delay: 0.76, attack: 0.03 }));
      [0.8, 1.0, 1.2, 1.4].forEach((d) => this.tone({ freq: 2400 + Math.random() * 1600, dur: 0.3, type: 'sine', vol: 0.04 * k, delay: d }));
    },
  },
  music: { w12 },
};
