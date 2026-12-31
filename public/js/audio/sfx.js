// TriviGalaxia — efectos de sonido 100 % sintetizados (WebAudio). Paleta suave y coherente:
// todo está afinado en Do mayor pentatónica (la misma tonalidad que la música), con timbres
// redondos (senos y triángulos tipo marimba/campanita) y envolventes sin clics.
//
//   import { sfx } from '/js/audio/sfx.js';
//   sfx.play('click');
//   sfx.play('correct', { combo: 4 });     // sube de tono con el combo (0..10)
//   sfx.play('star', { index: 2 });        // 0, 1, 2 → notas ascendentes
//   sfx.play('countdown', { n: 3 });       // 3, 2, 1 y n: 0 = «¡ya!»
//   const stop = sfx.wheel(4200);          // tics de ruleta que se frenan; stop() los corta
//   sfx.names                              // lista de todos los efectos
//
// Antes del primer gesto del usuario, o con el volumen a 0, play() no hace nada.

import { audio } from './engine.js';

/* ---------- notas ---------- */
const A4 = 440;
const NOTE = { C: -9, 'C#': -8, D: -7, 'D#': -6, E: -5, F: -4, 'F#': -3, G: -2, 'G#': -1, A: 0, 'A#': 1, B: 2 };
/** 'C5' → Hz */
export function hz(name) {
  const m = /^([A-G]#?)(-?\d)$/.exec(name);
  return A4 * Math.pow(2, (NOTE[m[1]] + (Number(m[2]) - 4) * 12) / 12);
}
const PENTA = [0, 2, 4, 7, 9]; // grados de la pentatónica mayor
/** Nota n de la pentatónica de Do a partir de C5 (n puede ser negativo). */
const penta = (n, base = 523.25) => base * Math.pow(2, (Math.floor(n / 5) * 12 + PENTA[((n % 5) + 5) % 5]) / 12);

/* ---------- primitivas ---------- */
const MAX_VOICES = 28;

function env(g, t, peak, a, d, shape = 'exp') {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (shape === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  else g.gain.linearRampToValueAtTime(0.0001, t + a + d);
}

/** Tono con envolvente. o: { f, f2, type, t, d, g, a, rev, glide, vib } */
function tone(G, o) {
  if (G.voices > MAX_VOICES) return;
  const ctx = G.ctx;
  // por encima de ~Nyquist no se oye nada y el navegador avisa en la consola: esos parciales no se crean
  const top = ctx.sampleRate / 2 - 1000;
  if (!(o.f > 0) || o.f > top) return;
  if (o.f2 && o.f2 > top) o = { ...o, f2: top };
  const t = o.t; const a = o.a ?? 0.006; const d = o.d ?? 0.18;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide ?? a + d));
  if (o.detune) osc.detune.value = o.detune;
  const g = ctx.createGain();
  env(g, t, o.g ?? 0.2, a, d, o.shape);
  osc.connect(g);
  g.connect(o.out ?? G.sfx);
  if (o.rev) { const s = ctx.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(G.sfxReverb); }
  osc.start(t); osc.stop(t + a + d + 0.03);
  G.voices++; osc.onended = () => { G.voices--; };
}

/** Ruido filtrado. o: { t, d, g, a, filter, f, f2, q, rev } */
function noise(G, o) {
  if (G.voices > MAX_VOICES) return;
  const ctx = G.ctx; const buf = audio.noiseBuffer(); if (!buf) return;
  const t = o.t; const a = o.a ?? 0.004; const d = o.d ?? 0.1;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const flt = ctx.createBiquadFilter();
  flt.type = o.filter ?? 'bandpass';
  flt.frequency.setValueAtTime(o.f ?? 2000, t);
  if (o.f2) flt.frequency.exponentialRampToValueAtTime(o.f2, t + a + d);
  flt.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  env(g, t, o.g ?? 0.1, a, d, o.shape);
  src.connect(flt); flt.connect(g); g.connect(G.sfx);
  if (o.rev) { const s = ctx.createGain(); s.gain.value = o.rev; g.connect(s); s.connect(G.sfxReverb); }
  src.start(t, Math.random() * 1.5); src.stop(t + a + d + 0.03);
  G.voices++; src.onended = () => { G.voices--; };
}

/** Marimba: seno + armónico corto. Timbre principal de la interfaz. */
function mallet(G, f, t, g = 0.2, d = 0.22, rev = 0.12) {
  tone(G, { f, t, g, d, a: 0.004, rev });
  tone(G, { f: f * 4, t, g: g * 0.16, d: d * 0.22, a: 0.002 });
  tone(G, { f: f * 2, type: 'triangle', t, g: g * 0.1, d: d * 0.5, a: 0.003 });
}
/** Campanita brillante (monedas, gemas, estrellas). */
function bell(G, f, t, g = 0.14, d = 0.5, rev = 0.3) {
  tone(G, { f, t, g, d, a: 0.003, rev });
  tone(G, { f: f * 2.01, t, g: g * 0.42, d: d * 0.7, a: 0.003, rev });
  tone(G, { f: f * 3.02, t, g: g * 0.16, d: d * 0.4, a: 0.002 });
}
/** Golpe grave y blando (bombo de juguete). */
function thump(G, t, g = 0.3, f = 140) {
  tone(G, { f, f2: f * 0.35, t, g, d: 0.16, a: 0.003, glide: 0.12 });
}
/** Soplido (transiciones). */
function whoosh(G, t, { g = 0.08, d = 0.32, from = 500, to = 3200, rev = 0.2 } = {}) {
  noise(G, { t, a: d * 0.45, d: d * 0.55, g, f: from, f2: to, q: 0.9, rev, shape: 'lin' });
}

/* ---------- la paleta ---------- */
const N = { C4: hz('C4'), D4: hz('D4'), E4: hz('E4'), G4: hz('G4'), A4: hz('A4'), C5: hz('C5'), D5: hz('D5'), E5: hz('E5'), G5: hz('G5'), A5: hz('A5'), C6: hz('C6'), D6: hz('D6'), E6: hz('E6'), G6: hz('G6'), A6: hz('A6'), C7: hz('C7') };

/** Lo que suena con cada emote (docs/EMOTES.md §7): de dos a cuatro notas, medio segundo como mucho. */
const EMOTE_TUNES = {
  choca: ['mallet', N.C5, N.G5], chocados: ['bell', N.C6, N.G6], hola: ['mallet', N.E5, N.G5, N.E5], ostras: ['slide', 330, 660, 990], uf: ['slide', 560, 420, 210], pienso: ['mallet', N.E4, N.G4, N.E4],
  aplauso: ['clap', 1900, 2300, 2000], animo: ['mallet', N.C5, N.E5, N.G5], encanta: ['bell', N.E5, N.A5], calma: ['mallet', N.G4, N.E4, N.C4], risa: ['mallet', N.E5, N.G5, N.E5, N.G5], llanto: ['slide', 520, 392, 294, 220],
  baile: ['mallet', N.G4, N.C5, N.G4, N.E5], piedra: ['mallet', N.D4, N.C4], sueno: ['mallet', N.E4, N.C4], fiesta: ['bell', N.E5, N.G5, N.C6], jaque: ['mallet', N.D5, N.A4, N.D4], mascuatro: ['slide', 440, 300, 110],
  lapiz: ['mallet', N.A5, N.G5, N.A5, N.C6], despegue: ['slide', 180, 360, 720], hula: ['mallet', N.C5, N.E5, N.C5, N.E5], escalera: ['mallet', N.C5, N.D5, N.E5, N.G5], globo: ['slide', 392, 587, 880],
};

const FX = {
  /* --- interfaz --- */
  click(G, t) {
    tone(G, { f: 720, f2: 430, t, g: 0.2, d: 0.07, a: 0.002, glide: 0.06 });
    noise(G, { t, g: 0.035, d: 0.025, f: 3200, q: 0.8 });
  },
  clickBig(G, t) { // botón gigante «JUGAR»
    thump(G, t, 0.22, 180);
    mallet(G, N.C5, t, 0.16, 0.2); mallet(G, N.G5, t + 0.055, 0.15, 0.24); mallet(G, N.C6, t + 0.11, 0.14, 0.34, 0.25);
  },
  hover(G, t) { tone(G, { f: 1180, t, g: 0.035, d: 0.045, a: 0.004 }); },
  nav(G, t) { // ir a otra pantalla
    whoosh(G, t, { g: 0.045, d: 0.22, from: 700, to: 2600 });
    mallet(G, N.G5, t + 0.02, 0.1, 0.16); mallet(G, N.C6, t + 0.085, 0.1, 0.22);
  },
  back(G, t) {
    whoosh(G, t, { g: 0.04, d: 0.2, from: 2400, to: 700 });
    mallet(G, N.C6, t + 0.02, 0.09, 0.15); mallet(G, N.G5, t + 0.08, 0.09, 0.2);
  },
  modalOpen(G, t) {
    tone(G, { f: 330, f2: 660, t, g: 0.1, d: 0.16, a: 0.01, glide: 0.14 });
    bell(G, N.E6, t + 0.09, 0.06, 0.3);
  },
  modalClose(G, t) { tone(G, { f: 620, f2: 300, t, g: 0.09, d: 0.14, a: 0.006, glide: 0.13 }); },
  toggleOn(G, t) { mallet(G, N.E5, t, 0.13, 0.1); mallet(G, N.A5, t + 0.06, 0.13, 0.16); },
  toggleOff(G, t) { mallet(G, N.A5, t, 0.12, 0.1); mallet(G, N.E5, t + 0.06, 0.11, 0.16); },
  select(G, t) { mallet(G, N.D6, t, 0.11, 0.12); },
  key(G, t) { tone(G, { f: 900, f2: 700, t, g: 0.1, d: 0.045, a: 0.002 }); },
  pop(G, t) { tone(G, { f: 380, f2: 900, t, g: 0.16, d: 0.07, a: 0.002, glide: 0.05 }); },
  toast(G, t) { bell(G, N.G5, t, 0.07, 0.25); bell(G, N.D6, t + 0.09, 0.06, 0.35); },
  error(G, t) { // «eso no se puede»: dos toquecitos graves, nada estridente
    tone(G, { f: 262, type: 'triangle', t, g: 0.17, d: 0.1, a: 0.004 });
    tone(G, { f: 233, type: 'triangle', t: t + 0.13, g: 0.17, d: 0.16, a: 0.004 });
  },
  whoosh(G, t) { whoosh(G, t, { g: 0.09, d: 0.36 }); },
  silbato(G, t) { // el tren de juguete: chu, chuuu
    for (const [dt, d] of [[0, 0.16], [0.3, 0.55]]) {
      for (const [f, g] of [[N.A5, 0.07], [N.C6, 0.06], [N.E6, 0.045]]) tone(G, { f: f * 0.97, f2: f, t: t + dt, g, d, a: 0.04, glide: 0.09, type: 'triangle', rev: 0.3 });
      noise(G, { t: t + dt, a: 0.03, d, g: 0.035, f: 2600, q: 0.8, rev: 0.2 });
    }
  },
  hyperspace(G, t) {
    noise(G, { t, a: 0.5, d: 0.5, g: 0.11, f: 300, f2: 5200, q: 0.7, rev: 0.4, shape: 'lin' });
    tone(G, { f: 110, f2: 880, t, g: 0.1, d: 0.3, a: 0.45, glide: 0.75, rev: 0.3 });
    bell(G, N.C7, t + 0.62, 0.05, 0.6, 0.6);
  },

  /* --- partida --- */
  correct(G, t, { combo = 0 } = {}) {
    // arpegio alegre que sube un grado de la pentatónica por cada acierto seguido
    const c = Math.max(0, Math.min(10, combo | 0));
    const base = c;                         // desplazamiento en grados
    const g = 0.2;
    mallet(G, penta(base + 2), t, g, 0.16);
    mallet(G, penta(base + 4), t + 0.075, g, 0.2);
    mallet(G, penta(base + 7), t + 0.15, g * 1.05, 0.42, 0.3);
    if (c >= 3) bell(G, penta(base + 9), t + 0.24, 0.07, 0.5, 0.5);
    if (c >= 6) { bell(G, penta(base + 12), t + 0.31, 0.055, 0.6, 0.6); noise(G, { t: t + 0.15, g: 0.03, d: 0.3, f: 7000, q: 0.5, filter: 'highpass' }); }
  },
  wrong(G, t) { // suave y «blandito»: nunca humillante
    tone(G, { f: 233, f2: 185, type: 'triangle', t, g: 0.2, d: 0.24, a: 0.008, glide: 0.22 });
    tone(G, { f: 175, f2: 139, t: t + 0.02, g: 0.16, d: 0.3, a: 0.01, glide: 0.25 });
  },
  reveal(G, t) { mallet(G, N.G5, t, 0.12, 0.2); bell(G, N.C6, t + 0.05, 0.05, 0.3); },
  tick(G, t) { tone(G, { f: 1050, t, g: 0.07, d: 0.035, a: 0.001 }); tone(G, { f: 2100, t, g: 0.02, d: 0.02, a: 0.001 }); },
  tickUrgent(G, t) { // últimos segundos
    tone(G, { f: 1320, t, g: 0.11, d: 0.05, a: 0.001 });
    tone(G, { f: 1320, t: t + 0.11, g: 0.07, d: 0.05, a: 0.001 });
  },
  timeUp(G, t) { tone(G, { f: 392, f2: 262, type: 'triangle', t, g: 0.18, d: 0.36, a: 0.006, glide: 0.3, rev: 0.2 }); },
  countdown(G, t, { n = 3 } = {}) {
    if (n > 0) { mallet(G, N.G4, t, 0.22, 0.2); tone(G, { f: N.G5, t, g: 0.06, d: 0.12 }); return; }
    // «¡ya!»
    for (const [i, f] of [N.C5, N.E5, N.G5, N.C6].entries()) mallet(G, f, t + i * 0.012, 0.15, 0.6, 0.35);
    noise(G, { t, g: 0.05, d: 0.25, f: 6000, filter: 'highpass', q: 0.5 });
  },
  powerup(G, t) {
    tone(G, { f: 330, f2: 1320, type: 'triangle', t, g: 0.13, d: 0.2, a: 0.01, glide: 0.2 });
    bell(G, N.E6, t + 0.16, 0.08, 0.35); bell(G, N.A6, t + 0.23, 0.07, 0.5, 0.5);
  },
  freeze(G, t) { // comodín congelar: cristalitos descendentes
    for (let i = 0; i < 5; i++) bell(G, penta(14 - i * 2), t + i * 0.05, 0.05, 0.4, 0.6);
    noise(G, { t, g: 0.04, d: 0.5, f: 8000, filter: 'highpass', q: 0.4, rev: 0.5 });
  },
  shield(G, t) { tone(G, { f: 196, f2: 392, t, g: 0.16, d: 0.3, a: 0.02, glide: 0.2, rev: 0.3 }); bell(G, N.G5, t + 0.12, 0.08, 0.5); },
  emote(G, t, o) { // el de cada dibujo, con sus notas; sin dibujo, el «plip» de siempre. `volume`: el de los demás, a la mitad
    const v = o.volume ?? 1, [play, ...notes] = EMOTE_TUNES[o.em] ?? ['slide', 620, 930];
    if (play === 'clap') notes.forEach((f, i) => noise(G, { t: t + i * 0.13, g: 0.2 * v, d: 0.05, a: 0.001, f, q: 1.1 }));
    else if (play === 'slide') notes.forEach((f, i) => tone(G, { f, f2: notes[i + 1] ?? f * 1.33, t: t + i * 0.09, g: (0.13 - i * 0.03) * v, d: 0.09, a: 0.004, glide: 0.07 }));
    else notes.forEach((f, i) => (play === 'bell' ? bell : mallet)(G, f, t + i * 0.09, (play === 'bell' ? 0.1 : 0.17) * v, 0.16, 0.08));
  },
  rival(G, t) { tone(G, { f: 520, t, g: 0.07, d: 0.06, a: 0.003 }); tone(G, { f: 390, t: t + 0.03, g: 0.04, d: 0.07, a: 0.003 }); },
  heartLose(G, t) { tone(G, { f: 440, f2: 220, t, g: 0.16, d: 0.22, a: 0.005, glide: 0.2 }); noise(G, { t, g: 0.04, d: 0.08, f: 1200, q: 1 }); },
  combo(G, t, { level = 1 } = {}) { // la llama sube de nivel
    const l = Math.max(1, Math.min(8, level));
    tone(G, { f: 300 + l * 40, f2: 900 + l * 120, type: 'triangle', t, g: 0.11, d: 0.16, a: 0.01, glide: 0.15 });
    bell(G, penta(5 + l), t + 0.1, 0.07, 0.4, 0.4);
  },

  /* --- recompensas --- */
  coin(G, t, { pitch = 0 } = {}) { bell(G, penta(9 + pitch), t, 0.1, 0.12, 0.1); bell(G, penta(12 + pitch), t + 0.055, 0.1, 0.4, 0.25); },
  coinRain(G, t) { for (let i = 0; i < 14; i++) bell(G, penta(9 + Math.floor(Math.random() * 7)), t + i * 0.07 + Math.random() * 0.03, 0.06, 0.3, 0.25); },
  gem(G, t) {
    bell(G, N.E6, t, 0.07, 0.3, 0.5); bell(G, N.A6, t + 0.06, 0.07, 0.35, 0.5); bell(G, N.E6 * 2, t + 0.12, 0.06, 0.7, 0.7);
    noise(G, { t: t + 0.1, g: 0.02, d: 0.35, f: 9000, filter: 'highpass', q: 0.4, rev: 0.5 });
  },
  xp(G, t) { tone(G, { f: 440, f2: 1320, type: 'triangle', t, g: 0.1, d: 0.14, a: 0.008, glide: 0.14 }); },
  xpFill(G, t, { ratio = 0 } = {}) { tone(G, { f: 300 + 900 * ratio, t, g: 0.05, d: 0.05, a: 0.004 }); },
  levelUp(G, t) {
    whoosh(G, t, { g: 0.06, d: 0.4, from: 400, to: 5000, rev: 0.4 });
    const seq = [N.C5, N.E5, N.G5, N.C6];
    seq.forEach((f, i) => mallet(G, f, t + 0.12 + i * 0.09, 0.19, 0.25, 0.3));
    const tt = t + 0.12 + seq.length * 0.09 + 0.03;
    for (const f of [N.C5, N.G5, N.C6, N.E6, N.G6]) { tone(G, { f, type: 'triangle', t: tt, g: 0.075, d: 0.9, a: 0.01, rev: 0.5 }); tone(G, { f, t: tt, g: 0.07, d: 1.1, a: 0.01, rev: 0.4 }); }
    thump(G, tt, 0.3, 150);
    for (let i = 0; i < 6; i++) bell(G, penta(15 + i), tt + 0.12 + i * 0.06, 0.04, 0.5, 0.7);
  },
  star(G, t, { index = 0 } = {}) {
    const f = [N.E5, N.G5, N.C6][Math.max(0, Math.min(2, index))];
    thump(G, t, 0.14, 200);
    bell(G, f, t, 0.16, 0.5, 0.35); bell(G, f * 2, t + 0.03, 0.07, 0.5, 0.5);
    noise(G, { t, g: 0.035, d: 0.2, f: 7000, filter: 'highpass', q: 0.5 });
    if (index >= 2) for (let i = 0; i < 4; i++) bell(G, penta(15 + i * 2), t + 0.16 + i * 0.055, 0.045, 0.5, 0.7);
  },
  chestDrum(G, t) { // redoble que acelera (≈1,1 s) antes de abrir
    let tt = t; let gap = 0.11;
    for (let i = 0; i < 16; i++) {
      noise(G, { t: tt, g: 0.05 + i * 0.006, d: 0.05, f: 320 + i * 25, q: 1.2 });
      tone(G, { f: 160 + i * 6, f2: 110, t: tt, g: 0.07 + i * 0.004, d: 0.05, a: 0.002 });
      tt += gap; gap = Math.max(0.035, gap * 0.9);
    }
    tone(G, { f: 220, f2: 660, t, g: 0.05, d: 0.2, a: tt - t - 0.15, glide: tt - t, rev: 0.3 });
  },
  chestOpen(G, t) { // destello
    thump(G, t, 0.34, 130);
    noise(G, { t, g: 0.09, d: 0.5, f: 5000, filter: 'highpass', q: 0.4, rev: 0.6 });
    for (const f of [N.C5, N.E5, N.G5, N.C6, N.E6]) tone(G, { f, type: 'triangle', t, g: 0.07, d: 1.0, a: 0.008, rev: 0.5 });
    for (let i = 0; i < 9; i++) bell(G, penta(10 + i), t + 0.08 + i * 0.05, 0.05, 0.5, 0.7);
  },
  wheelTick(G, t) { tone(G, { f: 760, f2: 520, type: 'triangle', t, g: 0.12, d: 0.03, a: 0.001 }); noise(G, { t, g: 0.03, d: 0.015, f: 2600, q: 1.5 }); },
  wheelStop(G, t) { bell(G, N.G5, t, 0.1, 0.3); bell(G, N.C6, t + 0.08, 0.1, 0.4); bell(G, N.E6, t + 0.16, 0.1, 0.7, 0.5); },
  achievement(G, t) {
    for (let i = 0; i < 5; i++) bell(G, penta(10 + i), t + i * 0.045, 0.045, 0.3, 0.5);
    bell(G, N.G5, t + 0.26, 0.13, 0.5, 0.4); bell(G, N.D6, t + 0.38, 0.13, 0.5, 0.4); bell(G, N.G6, t + 0.5, 0.13, 1.0, 0.6);
    tone(G, { f: N.G4, type: 'triangle', t: t + 0.5, g: 0.08, d: 0.9, rev: 0.4 });
  },
  buy(G, t) { // «cha-chin»
    thump(G, t, 0.2, 170);
    bell(G, N.A5, t + 0.02, 0.1, 0.12, 0.1); bell(G, N.E6, t + 0.09, 0.11, 0.2, 0.2); bell(G, N.A6, t + 0.17, 0.1, 0.6, 0.45);
  },
  unlock(G, t) { // se abre un planeta / candado
    tone(G, { f: 900, f2: 600, t, g: 0.1, d: 0.04, a: 0.002 });
    mallet(G, N.C5, t + 0.08, 0.16, 0.2); mallet(G, N.G5, t + 0.16, 0.16, 0.2); bell(G, N.E6, t + 0.24, 0.1, 0.8, 0.6);
    whoosh(G, t + 0.05, { g: 0.04, d: 0.4, from: 800, to: 6000, rev: 0.5 });
  },
  win(G, t) { // fanfarria corta de victoria (≈1,8 s)
    const mel = [[N.G5, 0], [N.C6, 0.13], [N.E6, 0.26], [N.G6, 0.39], [N.E6, 0.6], [N.G6, 0.73]];
    for (const [f, dt] of mel) { mallet(G, f, t + dt, 0.2, dt > 0.7 ? 0.9 : 0.24, 0.35); }
    for (const [fs, dt] of [[[N.C5, N.E5, N.G5], 0], [[N.C5, N.F4 ?? hz('F4'), N.A4], 0.39], [[N.C5, N.E5, N.G5, N.C6], 0.73]]) {
      for (const f of fs) tone(G, { f, type: 'triangle', t: t + dt, g: 0.06, d: dt > 0.7 ? 1.1 : 0.4, a: 0.01, rev: 0.4 });
    }
    thump(G, t, 0.26); thump(G, t + 0.39, 0.22); thump(G, t + 0.73, 0.3);
    noise(G, { t: t + 0.73, g: 0.05, d: 0.6, f: 6500, filter: 'highpass', q: 0.4, rev: 0.6 });
    for (let i = 0; i < 7; i++) bell(G, penta(14 + i), t + 0.9 + i * 0.07, 0.035, 0.5, 0.7);
  },
  lose(G, t) { // derrota amable: baja... y termina con un acorde mayor esperanzador
    mallet(G, N.E5, t, 0.16, 0.3, 0.3); mallet(G, N.D5, t + 0.2, 0.16, 0.3, 0.3); mallet(G, N.C5, t + 0.4, 0.16, 0.4, 0.3);
    for (const f of [N.C4, N.G4, N.E5]) tone(G, { f, type: 'triangle', t: t + 0.72, g: 0.07, d: 1.1, a: 0.03, rev: 0.5 });
    bell(G, N.G5, t + 0.95, 0.06, 0.8, 0.6);
  },
  draw(G, t) { mallet(G, N.G5, t, 0.16, 0.25); mallet(G, N.G5, t + 0.16, 0.14, 0.25); mallet(G, N.C6, t + 0.32, 0.16, 0.6, 0.4); },
  join(G, t) { mallet(G, N.E5, t, 0.12, 0.14); mallet(G, N.G5, t + 0.07, 0.12, 0.14); mallet(G, N.C6, t + 0.14, 0.12, 0.3, 0.3); },
  leave(G, t) { mallet(G, N.C6, t, 0.1, 0.14); mallet(G, N.G5, t + 0.07, 0.1, 0.14); mallet(G, N.E5, t + 0.14, 0.1, 0.3, 0.2); },
  notify(G, t) { bell(G, N.D6, t, 0.09, 0.2); bell(G, N.G6, t + 0.1, 0.09, 0.5, 0.4); },

  /* --- poner el reloj y pagar (docs/HACER.md) --- */
  clockTick(G, t, { step = 0, hour = false } = {}) { // tic, tac: una marca y la siguiente suenan distinto; al cambiar de hora, además, una campanita
    const f = Math.abs(step) % 2 ? 1180 : 1480;
    tone(G, { f, f2: f * 0.6, type: 'triangle', t, g: 0.13, d: 0.028, a: 0.001 }); noise(G, { t, g: 0.045, d: 0.014, f: 3400, q: 1.6 });
    if (hour) bell(G, N.G5, t + 0.01, 0.075, 0.34, 0.3);
  },
  clockWind(G, t, { ms = 900 } = {}) { // las agujas corren hasta la hora buena: el engranaje arranca y se frena
    const many = Math.max(6, Math.min(26, Math.round(ms / 55)));
    for (let i = 1; i < many; i++) { const k = i / many, at = k < 0.5 ? Math.sqrt(k / 2) : 1 - Math.sqrt((1 - k) / 2); tone(G, { f: i % 2 ? 980 : 1240, f2: 640, type: 'triangle', t: t + (at * ms) / 1000, g: 0.06, d: 0.024, a: 0.001 }); }
  },
  chime(G, t) { // carillón: cuatro notas y dos campanadas
    [N.E5, N.C5, N.D5, N.G4].forEach((f, i) => bell(G, f, t + i * 0.17, 0.1, 0.7, 0.45));
    for (const dt of [0.78, 1.2]) { bell(G, N.C4, t + dt, 0.15, 1.2, 0.5); tone(G, { f: N.G4, t: t + dt, g: 0.05, d: 0.9, a: 0.004, rev: 0.4 }); }
  },
  coinLift(G, t) { bell(G, N.E6, t, 0.045, 0.12, 0.1); },
  coinDrop(G, t, { value = 100 } = {}) { // tintineo: las grandes suenan más grave, y rebota
    const f = { 1: 3300, 2: 3050, 5: 2750, 10: 2900, 20: 2550, 50: 2350, 100: 2100, 200: 1850 }[value] ?? 2400;
    for (const [dt, k] of [[0, 1], [0.075, 0.55], [0.13, 0.3], [0.168, 0.16]]) { tone(G, { f, t: t + dt, g: 0.09 * k, d: 0.2, a: 0.001, rev: 0.16 }); tone(G, { f: f * 1.52, t: t + dt, g: 0.05 * k, d: 0.13, a: 0.001 }); noise(G, { t: t + dt, g: 0.03 * k, d: 0.012, f: 5200, q: 1 }); }
  },
  coinBack(G, t, { value = 100 } = {}) { if (value >= 500) { FX.noteDrop(G, t); return; } tone(G, { f: 2300, f2: 1500, t, g: 0.055, d: 0.09, a: 0.001, rev: 0.1 }); tone(G, { f: 1700, t: t + 0.05, g: 0.045, d: 0.12, a: 0.001 }); },
  noteDrop(G, t) { noise(G, { t, a: 0.02, d: 0.09, g: 0.09, f: 1900, f2: 3800, q: 0.7 }); noise(G, { t: t + 0.1, a: 0.01, d: 0.07, g: 0.06, f: 2600, f2: 1300, q: 0.8 }); },
  cashbox(G, t) { // la caja registradora: tecla, campanilla y cajón
    noise(G, { t, g: 0.08, d: 0.03, f: 1500, q: 1.2 }); thump(G, t + 0.02, 0.16, 190);
    bell(G, N.E6, t + 0.07, 0.13, 0.9, 0.4); bell(G, N.E6 * 1.5, t + 0.07, 0.05, 0.6, 0.4);
    noise(G, { t: t + 0.12, a: 0.05, d: 0.14, g: 0.05, f: 700, f2: 1600, q: 0.9 }); thump(G, t + 0.3, 0.2, 120);
    for (let i = 0; i < 5; i++) tone(G, { f: 2100 + (i * 370) % 1100, t: t + 0.32 + i * 0.045, g: 0.035, d: 0.14, a: 0.001, rev: 0.2 });
  },
};

// tiempo mínimo entre dos disparos del mismo efecto (evita metralletas al pasar el ratón, etc.)
const THROTTLE = { hover: 70, click: 35, tick: 60, key: 30, coin: 45, wheelTick: 22, xpFill: 40, rival: 80, toast: 150, clockTick: 24 };
const last = {};

export const sfx = {
  /** Nombres de todos los efectos disponibles. */
  names: Object.keys(FX),
  /**
   * Reproduce un efecto. opts depende del efecto ({ combo }, { index }, { n }, { pitch }, { level }, { ratio }, { em, volume })
   * más { delay: segundos }. Devuelve true si se programó.
   */
  play(name, opts = {}) {
    const fn = FX[name];
    if (!fn) { console.warn('[sfx] efecto desconocido:', name); return false; }
    if (!audio.ready || audio.getVolume('sfx') <= 0) return false;
    const G = audio.graph;
    const nowMs = performance.now();
    const th = THROTTLE[name];
    if (th && !opts.delay && nowMs - (last[name] ?? -1e9) < th) return false;
    last[name] = nowMs;
    try { fn(G, G.ctx.currentTime + 0.005 + (opts.delay ?? 0), opts); } catch (e) { console.warn('[sfx]', name, e); return false; }
    return true;
  },
  /**
   * Tics de ruleta que se van frenando durante `ms` (curva de frenado cúbica) y campanita final.
   * Devuelve stop() para cortarlos. onTick(i) opcional para sincronizar la aguja.
   */
  wheel(ms = 4000, { ticks = 38, onTick, final = true } = {}) {
    const timers = [];
    for (let i = 1; i <= ticks; i++) {
      const p = i / ticks;
      const at = ms * (1 - Math.pow(1 - p, 1 / 3)) ; // inversa de la curva de frenado: cada tic tarda más
      timers.push(setTimeout(() => { sfx.play('wheelTick'); onTick?.(i); }, at));
    }
    if (final) timers.push(setTimeout(() => sfx.play('wheelStop'), ms + 60));
    return () => timers.forEach(clearTimeout);
  },
  /** Tabla interna (para pruebas offline de mezcla). */
  _fx: FX,
};
