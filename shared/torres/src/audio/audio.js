// Sistema de audio: efectos sintetizados con WebAudio (sin archivos) y música procedural por tema.
// La lógica pura (escalas, generación de pistas, recetas de efectos) se exporta para poder probarla sin navegador.
import { createRng, hashString } from '../core/rng.js';
import { THEMES_2_0, SFX_RECIPES_2_0, AMBIENCES_2_0 } from './audioData2_0.js';
import { AMBIENCE_BEDS } from './ambienceBeds.js';

// ------------------------------------------------------------------ Teoría musical (puro)

export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  pentaMajor: [0, 2, 4, 7, 9],
  wholeTone: [0, 2, 4, 6, 8, 10],   // 2.0: Dimensión Cuántica
};

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** Nota MIDI del grado `degree` (0 = tónica, puede ser negativo o > longitud de la escala). */
export function scaleMidi(root, scale, degree) {
  const s = SCALES[scale] || SCALES.major;
  const n = s.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return root + oct * 12 + s[idx];
}

const DRUMS = {
  four: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
  rock: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  light: { kick: 'x.......x.......', snare: '............x...', hat: '..x...x...x...x.' },
  drive: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx' },
  taiko: { kick: 'x..x..x.x.......', tom: '........x.x.x.xx', snare: '....x.......x...', hat: '' },
  march: { kick: 'x.......x.......', snare: '..x.x.x...x.x.x.', hat: '' },
  soft: { kick: 'x...........x...', snare: '', hat: '....x.......x...' },
  none: { kick: '', snare: '', hat: '' },
};

/**
 * Temas musicales. prog = grados de acorde por compás (0 = I). lead/bass/pad/arp = instrumentos.
 * melody.density 0..1 controla cuántas notas hay; melody.octave desplaza la melodía.
 */
export const THEMES = {
  menu: { bpm: 112, root: 60, scale: 'major', prog: [0, 4, 5, 3, 0, 4, 3, 4], lead: 'triangle', bass: 'root8', pad: true, drums: 'light', melody: { density: 0.55, octave: 12 }, mix: { lead: 0.16, bass: 0.18, pad: 0.05, drums: 0.5 } },
  battle: { bpm: 138, root: 62, scale: 'dorian', prog: [0, 0, 6, 6, 5, 5, 3, 4], lead: 'square', bass: 'pulse8', arp: true, drums: 'rock', melody: { density: 0.7, octave: 12 }, mix: { lead: 0.1, bass: 0.17, arp: 0.05, drums: 0.6 } },
  boss: { bpm: 148, root: 52, scale: 'harmonicMinor', prog: [0, 0, 5, 4, 0, 0, 5, 4], lead: 'sawtooth', bass: 'pulse8', drums: 'taiko', melody: { density: 0.6, octave: 12 }, mix: { lead: 0.08, bass: 0.2, drums: 0.75 } },
  overtime: { bpm: 168, root: 62, scale: 'harmonicMinor', prog: [0, 5, 3, 4, 0, 5, 3, 4], lead: 'square', bass: 'pulse8', arp: true, drums: 'drive', melody: { density: 0.75, octave: 12 }, mix: { lead: 0.1, bass: 0.17, arp: 0.06, drums: 0.65 } },
  meadow: { bpm: 120, root: 67, scale: 'major', prog: [0, 3, 4, 0, 5, 3, 4, 4], lead: 'flute', bass: 'rootFifth', drums: 'four', melody: { density: 0.6, octave: 0 }, mix: { lead: 0.16, bass: 0.16, drums: 0.5 } },
  forest: { bpm: 96, root: 62, scale: 'dorian', prog: [0, 6, 3, 0, 0, 6, 4, 4], lead: 'bell', bass: 'root8', pad: true, drums: 'soft', melody: { density: 0.45, octave: 12 }, mix: { lead: 0.13, bass: 0.15, pad: 0.07, drums: 0.4 } },
  volcano: { bpm: 128, root: 52, scale: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 5, 6], lead: 'sawtooth', bass: 'pulse8', drums: 'taiko', melody: { density: 0.5, octave: 12 }, mix: { lead: 0.07, bass: 0.2, drums: 0.8 } },
  ice: { bpm: 100, root: 69, scale: 'lydian', prog: [0, 1, 0, 4, 5, 1, 4, 4], lead: 'bell', bass: 'root8', pad: true, arp: true, drums: 'soft', melody: { density: 0.5, octave: 0 }, mix: { lead: 0.14, bass: 0.13, pad: 0.06, arp: 0.04, drums: 0.35 } },
  robots: { bpm: 124, root: 60, scale: 'minor', prog: [0, 0, 5, 6, 0, 0, 3, 4], lead: 'square', bass: 'pulse16', arp: true, drums: 'four', melody: { density: 0.55, octave: 12 }, mix: { lead: 0.09, bass: 0.15, arp: 0.07, drums: 0.55 } },
  temple: { bpm: 104, root: 62, scale: 'phrygianDominant', prog: [0, 1, 0, 6, 0, 1, 3, 0], lead: 'pluck', bass: 'rootFifth', drums: 'march', melody: { density: 0.6, octave: 12 }, mix: { lead: 0.18, bass: 0.15, drums: 0.45 } },
  shadows: { bpm: 92, root: 59, scale: 'minor', prog: [0, 5, 3, 4, 0, 5, 6, 4], lead: 'triangle', bass: 'root8', pad: true, drums: 'soft', melody: { density: 0.45, octave: 12 }, mix: { lead: 0.15, bass: 0.17, pad: 0.07, drums: 0.45 } },
  sky: { bpm: 108, root: 65, scale: 'lydian', prog: [0, 1, 4, 0, 3, 1, 4, 4], lead: 'flute', bass: 'root8', pad: true, arp: true, drums: 'light', melody: { density: 0.5, octave: 12 }, mix: { lead: 0.14, bass: 0.12, pad: 0.07, arp: 0.04, drums: 0.35 } },
  victory: { bpm: 132, root: 60, scale: 'major', prog: [0, 3, 4, 0], lead: 'square', bass: 'root8', pad: true, drums: 'march', loop: false, melody: { density: 0.7, octave: 12, fanfare: true }, mix: { lead: 0.12, bass: 0.16, pad: 0.06, drums: 0.5 } },
  // 2.0: las 12 arenas nuevas (src/audio/audioData2_0.js).
  ...THEMES_2_0,
  // 3.0 Touchdown: marcha de estadio (tambores de banda, mayor, 140 bpm).
  touchdown: { bpm: 140, root: 62, scale: 'major', prog: [0, 4, 3, 4, 0, 4, 5, 4], lead: 'square', bass: 'rootFifth', pad: true, drums: 'march', melody: { density: 0.65, octave: 12 }, mix: { lead: 0.11, bass: 0.17, pad: 0.05, drums: 0.65 } },
};

/**
 * Música grabada (orquesta épica, original, hecha para el juego) para los combates. Si el archivo no se puede cargar
 * (navegador sin Ogg, sin red…) suena el tema sintetizado de `fallback` con el mismo nivel de emoción.
 */
export const SAMPLE_MUSIC = {
  battleEpic: { file: '/torres/musica/v1/batalla_epica.ogg', fallback: 'battle', volume: 0.9 },
  battleClimax: { file: '/torres/musica/v1/batalla_final.ogg', fallback: 'overtime', volume: 0.9 },
};

/** Tema del combate según la emoción: con la energía x2, el tiempo extra y el final suena el tema final, más intenso. */
export function battleThemeFor(base, level) {
  if (!(level >= 1)) return base;
  return base === 'boss' ? 'overtime' : 'battleClimax';
}

export const MUSIC_THEMES = Object.keys(THEMES);

/** Nivel de emoción de la música según el reloj del combate: 0 normal, 1 energía x2 o tiempo extra, 2 últimos 10 segundos. */
export function battleMusicLevel(st) {
  if (!st || st.ended || st.timed === false) return 0;
  if (st.overtime) return (st.overtimeLeft ?? 99) <= 10 ? 2 : 1;
  if (st.timeLeft != null && st.timeLeft <= 10) return 2;
  return st.doubleElixir ? 1 : 0;
}

const RHYTHMS = [
  'x.x.x.x.x...x...', 'x...x.x.x...x.x.', 'x.xxx...x.x.x...', 'x..x..x.x.x.x...',
  'x...x...x.x.x.x.', 'x.x...x.x.xx....', 'x.....x.x...x...', 'x...x...x.......',
];

/**
 * Construye la secuencia de una pista: { stepsPerBar, bars, totalSteps, stepSec, events: [[{voice, midi, len, vel}]] }
 * events[i] = notas que empiezan en el paso i (semicorcheas). Determinista por tema.
 */
export function buildTrack(themeId, { variant = 0 } = {}) {
  const base = THEMES[themeId] || THEMES.menu;
  // Variantes de la misma canción (para que no suene siempre igual): 1 = estrofa B (acordes en otro orden, otra melodía),
  // 2 = puente (melodía más tranquila y arpegio). La variante 0 es la canción de siempre, idéntica.
  let th = base;
  if (variant === 1) {
    const half = Math.floor(base.prog.length / 2);
    th = { ...base, prog: [...base.prog.slice(half), ...base.prog.slice(0, half)], melody: { ...(base.melody || {}), density: Math.min(0.9, (base.melody?.density ?? 0.5) + 0.1) } };
  } else if (variant === 2) {
    th = { ...base, arp: true, melody: { ...(base.melody || {}), density: Math.max(0.3, (base.melody?.density ?? 0.5) - 0.2) }, mix: { ...(base.mix || {}), arp: base.mix?.arp ?? 0.05 } };
  }
  const rng = createRng(hashString('mr-music-' + themeId + (variant ? '#' + variant : '')));
  const stepsPerBar = 16;
  const bars = th.prog.length;
  const totalSteps = bars * stepsPerBar;
  const events = Array.from({ length: totalSteps }, () => []);
  const push = (step, ev) => { if (step >= 0 && step < totalSteps) events[step].push(ev); };
  const dens = th.melody?.density ?? 0.5;
  // Ritmos de la melodía: dos motivos que se repiten (A A' B A'').
  const pickRhythm = () => {
    const pool = RHYTHMS.filter((r) => (r.split('x').length - 1) / 16 <= dens + 0.15);
    return rng.pick(pool.length ? pool : RHYTHMS);
  };
  const rA = th.melody?.fanfare ? 'x..x..x.x...x...' : pickRhythm();
  const rB = pickRhythm();
  const contourSeeds = [rng.int(1, 1e6), rng.int(1, 1e6), rng.int(1, 1e6)];
  let prevDeg = 4;
  for (let b = 0; b < bars; b++) {
    const chord = th.prog[b];
    const tones = [chord, chord + 2, chord + 4, chord + 7];
    const phrasePos = b % 4;
    const rhythm = phrasePos === 2 ? rB : rA;
    const cr = createRng(contourSeeds[phrasePos === 2 ? 1 : (phrasePos === 3 ? 2 : 0)] + (b >= 4 && phrasePos === 3 ? 7 : 0));
    const onsets = [];
    for (let s = 0; s < 16; s++) if (rhythm[s] === 'x') onsets.push(s);
    onsets.forEach((s, k) => {
      const strong = s % 4 === 0;
      let deg;
      if (strong || k === 0) {
        // Nota del acorde más cercana a la anterior.
        let best = tones[0]; let bd = 99;
        for (const t of [...tones, ...tones.map((x) => x - 7)]) { const d = Math.abs(t - prevDeg) + cr.next() * 1.5; if (d < bd) { bd = d; best = t; } }
        deg = best;
      } else {
        deg = prevDeg + cr.pick([-2, -1, -1, 1, 1, 2]);
      }
      deg = Math.max(-2, Math.min(11, deg));
      // Final de frase: resolver a la tónica en el último compás.
      if (b === bars - 1 && k === onsets.length - 1) deg = th.loop === false ? 7 : chord;
      const next = onsets[k + 1] ?? 16;
      const len = Math.min(next - s, phrasePos === 3 && k === onsets.length - 1 ? 8 : 4);
      push(b * 16 + s, { voice: 'lead', midi: scaleMidi(th.root + (th.melody?.octave || 0), th.scale, deg), len, vel: strong ? 1 : 0.8 });
      prevDeg = deg;
    });
    // Bajo.
    const bassRoot = scaleMidi(th.root - 24, th.scale, chord);
    const fifth = scaleMidi(th.root - 24, th.scale, chord + 4);
    if (th.bass === 'root8') for (let s = 0; s < 16; s += 8) push(b * 16 + s, { voice: 'bass', midi: bassRoot, len: 7, vel: 1 });
    else if (th.bass === 'rootFifth') for (let s = 0; s < 16; s += 4) push(b * 16 + s, { voice: 'bass', midi: (s / 4) % 2 ? fifth : bassRoot, len: 3, vel: s === 0 ? 1 : 0.8 });
    else if (th.bass === 'pulse8') for (let s = 0; s < 16; s += 2) push(b * 16 + s, { voice: 'bass', midi: s === 6 || s === 14 ? bassRoot + 12 : bassRoot, len: 2, vel: s % 4 ? 0.75 : 1 });
    else if (th.bass === 'pulse16') for (let s = 0; s < 16; s++) push(b * 16 + s, { voice: 'bass', midi: s % 4 === 3 ? fifth : bassRoot, len: 1, vel: s % 4 ? 0.6 : 1 });
    // Pad (acorde sostenido).
    if (th.pad) for (const t of [chord, chord + 2, chord + 4]) push(b * 16, { voice: 'pad', midi: scaleMidi(th.root, th.scale, t), len: 16, vel: 1 });
    // Arpegio.
    if (th.arp) for (let s = 0; s < 16; s += 2) {
      const t = [chord, chord + 2, chord + 4, chord + 7][(s / 2) % 4];
      push(b * 16 + s, { voice: 'arp', midi: scaleMidi(th.root + 12, th.scale, t), len: 1, vel: 0.9 });
    }
    // Percusión.
    const kit = DRUMS[th.drums] || DRUMS.none;
    for (const [voice, pat] of Object.entries(kit)) {
      for (let s = 0; s < 16 && s < (pat || '').length; s++) if (pat[s] === 'x') push(b * 16 + s, { voice, midi: 0, len: 1, vel: s % 4 === 0 ? 1 : 0.7 });
    }
  }
  return { theme: themeId in THEMES ? themeId : 'menu', stepsPerBar, bars, totalSteps, stepSec: 60 / th.bpm / 4, loop: th.loop !== false, events };
}

// ------------------------------------------------------------------ Recetas de efectos (puro: usan una API de síntesis)
// s.tone({ f, f1?, type, t?, dur, vol, a?, vib? })  s.noise({ t?, dur, vol, filter, freq, freq1?, q? })

const arp = (s, notes, { type = 'triangle', step = 0.06, dur = 0.18, vol = 0.3, t = 0 } = {}) =>
  notes.forEach((m, i) => s.tone({ f: midiToFreq(m), type, t: t + i * step, dur, vol }));

export const SFX = {
  click: (s) => { s.tone({ f: 740, f1: 1180, type: 'square', dur: 0.06, vol: 0.12 }); s.tone({ f: 1480, type: 'sine', dur: 0.05, vol: 0.12, t: 0.01 }); },
  tap: (s) => { s.tone({ f: 620, f1: 940, type: 'sine', dur: 0.07, vol: 0.22 }); },
  deploy: (s) => { s.noise({ dur: 0.22, vol: 0.22, filter: 'bandpass', freq: 400, freq1: 2400, q: 1.2 }); s.tone({ f: 220, f1: 440, type: 'triangle', dur: 0.18, vol: 0.3 }); s.tone({ f: 1320, type: 'sine', t: 0.09, dur: 0.15, vol: 0.12 }); },
  hit: (s) => { s.noise({ dur: 0.08, vol: 0.3, filter: 'lowpass', freq: 1400 }); s.tone({ f: 170, f1: 60, type: 'sine', dur: 0.12, vol: 0.4 }); },
  arrow: (s) => { s.noise({ dur: 0.13, vol: 0.14, filter: 'highpass', freq: 2500, freq1: 6000 }); s.tone({ f: 1300, f1: 650, type: 'triangle', dur: 0.09, vol: 0.1 }); },
  magic: (s) => { arp(s, [81, 85, 88, 93], { type: 'sine', step: 0.045, dur: 0.25, vol: 0.18 }); s.noise({ dur: 0.35, vol: 0.06, filter: 'highpass', freq: 6000 }); },
  explosion: (s) => { s.noise({ dur: 0.7, vol: 0.55, filter: 'lowpass', freq: 2200, freq1: 150 }); s.tone({ f: 120, f1: 30, type: 'sine', dur: 0.55, vol: 0.55 }); },
  towerDestroyed: (s) => { s.noise({ dur: 1.1, vol: 0.6, filter: 'lowpass', freq: 1800, freq1: 90 }); s.tone({ f: 110, f1: 28, type: 'sine', dur: 0.9, vol: 0.6 }); s.tone({ f: 440, f1: 110, type: 'square', dur: 0.6, vol: 0.08, t: 0.05 }); arp(s, [72, 76, 79], { type: 'triangle', t: 0.35, step: 0.08, vol: 0.14 }); },
  victory: (s) => { arp(s, [60, 64, 67], { type: 'square', step: 0.12, dur: 0.14, vol: 0.13 }); [72, 76, 79, 84].forEach((m) => s.tone({ f: midiToFreq(m), type: 'triangle', t: 0.38, dur: 1.1, vol: 0.14, vib: 5 })); s.tone({ f: midiToFreq(48), type: 'sawtooth', t: 0.38, dur: 1.0, vol: 0.07 }); s.noise({ t: 0.38, dur: 0.6, vol: 0.06, filter: 'highpass', freq: 7000 }); },
  defeat: (s) => { [67, 66, 65].forEach((m, i) => s.tone({ f: midiToFreq(m), type: 'triangle', t: i * 0.28, dur: 0.26, vol: 0.22 })); s.tone({ f: midiToFreq(64), f1: midiToFreq(62), type: 'triangle', t: 0.84, dur: 0.9, vol: 0.22, vib: 6 }); },
  correct: (s) => { s.tone({ f: 880, type: 'sine', dur: 0.14, vol: 0.28 }); s.tone({ f: 1318.5, type: 'sine', t: 0.09, dur: 0.32, vol: 0.28 }); s.tone({ f: 2637, type: 'sine', t: 0.09, dur: 0.2, vol: 0.05 }); },
  wrong: (s) => { s.tone({ f: 330, f1: 240, type: 'triangle', dur: 0.16, vol: 0.28 }); s.tone({ f: 262, f1: 200, type: 'triangle', t: 0.14, dur: 0.24, vol: 0.24 }); },
  chestOpen: (s) => { s.noise({ dur: 0.25, vol: 0.18, filter: 'bandpass', freq: 300, freq1: 600, q: 4 }); s.tone({ f: 90, f1: 55, type: 'sine', dur: 0.2, vol: 0.4 }); arp(s, [72, 76, 79, 84, 88], { type: 'triangle', t: 0.2, step: 0.06, dur: 0.3, vol: 0.16 }); s.noise({ t: 0.25, dur: 0.5, vol: 0.07, filter: 'highpass', freq: 6500 }); },
  reveal: (s) => { s.tone({ f: 400, f1: 1200, type: 'sine', dur: 0.28, vol: 0.18 }); s.tone({ f: 1568, type: 'sine', t: 0.24, dur: 0.35, vol: 0.2 }); },
  rareReveal: (s) => { s.noise({ dur: 0.6, vol: 0.12, filter: 'bandpass', freq: 500, freq1: 5000, q: 0.8 }); arp(s, [72, 76, 79, 83, 86, 88, 91], { type: 'sine', step: 0.055, dur: 0.4, vol: 0.16 }); [60, 67, 76].forEach((m) => s.tone({ f: midiToFreq(m), type: 'sawtooth', t: 0.4, dur: 1.2, vol: 0.05, vib: 4 })); s.noise({ t: 0.4, dur: 0.9, vol: 0.07, filter: 'highpass', freq: 7000 }); },
  upgrade: (s) => { arp(s, [60, 64, 67, 72, 76, 79], { type: 'square', step: 0.055, dur: 0.12, vol: 0.1 }); s.noise({ dur: 0.35, vol: 0.12, filter: 'bandpass', freq: 600, freq1: 4000 }); s.tone({ f: midiToFreq(84), type: 'sine', t: 0.33, dur: 0.5, vol: 0.18 }); },
  coin: (s) => { s.tone({ f: 988, type: 'square', dur: 0.07, vol: 0.12 }); s.tone({ f: 1319, type: 'square', t: 0.06, dur: 0.22, vol: 0.12 }); },
  levelUp: (s) => { arp(s, [60, 64, 67, 72], { type: 'square', step: 0.09, dur: 0.12, vol: 0.12 }); [72, 76, 79].forEach((m) => s.tone({ f: midiToFreq(m), type: 'triangle', t: 0.38, dur: 0.9, vol: 0.15, vib: 5 })); arp(s, [91, 95, 98, 103], { type: 'sine', t: 0.4, step: 0.05, dur: 0.2, vol: 0.06 }); },
  unlock: (s) => { s.tone({ f: 100, f1: 60, type: 'sine', dur: 0.2, vol: 0.4 }); arp(s, [76, 81, 85, 88], { type: 'triangle', t: 0.08, step: 0.07, dur: 0.35, vol: 0.15 }); s.noise({ t: 0.1, dur: 0.45, vol: 0.06, filter: 'highpass', freq: 6000 }); },
  countdown: (s) => { s.tone({ f: 660, type: 'square', dur: 0.14, vol: 0.13 }); s.tone({ f: 1320, type: 'sine', dur: 0.1, vol: 0.08 }); },
  tick: (s) => { s.tone({ f: 1900, f1: 1500, type: 'sine', dur: 0.035, vol: 0.18 }); },
  error: (s) => { s.tone({ f: 220, f1: 190, type: 'square', dur: 0.1, vol: 0.09 }); s.tone({ f: 175, f1: 150, type: 'square', t: 0.11, dur: 0.14, vol: 0.09 }); },
  whoosh: (s) => { s.noise({ dur: 0.32, vol: 0.2, filter: 'bandpass', freq: 300, freq1: 3200, q: 1.5 }); },
  heal: (s) => { s.tone({ f: 523, f1: 784, type: 'sine', dur: 0.45, vol: 0.18, vib: 7 }); arp(s, [84, 88, 91], { type: 'sine', t: 0.15, step: 0.08, dur: 0.3, vol: 0.09 }); },
  freeze: (s) => { [96, 100, 103].forEach((m, i) => s.tone({ f: midiToFreq(m), type: 'sine', t: i * 0.03, dur: 0.6, vol: 0.09 })); s.noise({ dur: 0.4, vol: 0.12, filter: 'highpass', freq: 4500, freq1: 9000 }); s.tone({ f: 1200, f1: 400, type: 'triangle', dur: 0.3, vol: 0.06 }); },
  // 3.0 Touchdown: silbato del árbitro (saque y anotación), ovación de la grada y lamento al encajar.
  whistle: (s) => {
    // Dos pitidos de silbato de bola: tono agudo con trino rápido + soplo de aire filtrado.
    for (const [t, dur] of [[0, 0.16], [0.22, 0.42]]) {
      s.tone({ f: 2900, f1: 3050, type: 'sine', t, dur, vol: 0.16, a: 0.01, vib: 28 });
      s.tone({ f: 5800, type: 'sine', t, dur, vol: 0.03, a: 0.01, vib: 28 });
      s.noise({ t, dur, vol: 0.07, filter: 'bandpass', freq: 3000, q: 6 });
    }
  },
  crowdCheer: (s) => {
    // Rugido de grada (ruido que crece y se apaga) + acorde mayor triunfal y aplausos agudos.
    s.noise({ dur: 1.6, vol: 0.22, filter: 'bandpass', freq: 500, freq1: 1500, q: 0.7 });
    s.noise({ t: 0.08, dur: 1.4, vol: 0.1, filter: 'highpass', freq: 3500, freq1: 6000 });
    [62, 66, 69, 74].forEach((m) => s.tone({ f: midiToFreq(m), type: 'triangle', t: 0.12, dur: 1.1, vol: 0.1, vib: 5 }));
    s.tone({ f: midiToFreq(50), type: 'sawtooth', t: 0.12, dur: 0.9, vol: 0.06 });
    arp(s, [74, 78, 81, 86], { type: 'square', t: 0.1, step: 0.07, dur: 0.12, vol: 0.07 });
  },
  crowdAww: (s) => {
    // Lamento de la grada: murmullo grave que cae + glissando descendente.
    s.noise({ dur: 1.2, vol: 0.18, filter: 'bandpass', freq: 900, freq1: 350, q: 1.1 });
    s.tone({ f: 330, f1: 196, type: 'triangle', t: 0.05, dur: 1.0, vol: 0.14, vib: 4 });
    s.tone({ f: 262, f1: 165, type: 'triangle', t: 0.05, dur: 1.0, vol: 0.1, vib: 4 });
    s.tone({ f: 130, f1: 98, type: 'sine', t: 0.1, dur: 0.9, vol: 0.12 });
  },
  // 2.0: efectos de cartas y mecánicas nuevas (recetas declarativas de audioData2_0.js).
  ...Object.fromEntries(Object.entries(SFX_RECIPES_2_0).map(([id, parts]) => [id, recipeFromParts(parts)])),
};

/** Convierte una receta declarativa [{tone:{…}} | {noise:{…}}] en una función de efecto. */
export function recipeFromParts(parts) {
  return (s) => { for (const p of parts || []) { if (p.tone) s.tone({ ...p.tone }); else if (p.noise) s.noise({ ...p.noise }); } };
}

export const SFX_NAMES = Object.keys(SFX);
const THROTTLE_MS = { hit: 45, arrow: 45, tick: 40, coin: 50, magic: 60, deploy: 60, heal: 80, freeze: 80, explosion: 90, click: 70, tap: 50 };
const DEFAULT_THROTTLE = 60;

/** Decide si un efecto debe sonar (evita duplicados como el clic doble de un botón dentro de un modal). */
export function shouldPlay(lastTimes, name, now) {
  const gap = THROTTLE_MS[name] ?? DEFAULT_THROTTLE;
  const last = lastTimes[name] ?? -Infinity;
  if (now - last < gap) return false;
  lastTimes[name] = now;
  return true;
}

export const clampVolume = (v, d = 0.5) => { const n = Number(v); return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : d; };

// ------------------------------------------------------------------ Motor WebAudio

const SFX_MASTER = 0.9;
const MUSIC_MASTER = 0.55;
const LOOKAHEAD = 0.15;

export function createAudio(ctx) {
  const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  let ac = null; let master = null; let sfxBus = null; let musicBus = null; let noiseBuf = null; let echo = null;
  const lastTimes = {};
  let vol = readVolumes();
  let wantedTheme = null;
  let wantedIntensity = 0;
  let track = null; // { theme, seq, gain, step, nextTime, timer, stopped }
  let voices = 0; let destroyed = false;

  function readVolumes() {
    const st = ctx?.store?.get?.()?.settings || {};
    return { sfx: clampVolume(st.sfx, 0.8), music: clampVolume(st.music, 0.5) };
  }

  function ensure() {
    if (ac || !AC || destroyed) return ac;
    try {
      ac = new AC();
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      master = ac.createGain(); master.gain.value = 1;
      master.connect(comp); comp.connect(ac.destination);
      sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx * SFX_MASTER; sfxBus.connect(master);
      musicBus = ac.createGain(); musicBus.gain.value = vol.music * MUSIC_MASTER; musicBus.connect(master);
      // Eco suave para la música (sensación de espacio).
      const d = ac.createDelay(1); d.delayTime.value = 0.27;
      const fb = ac.createGain(); fb.gain.value = 0.22;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
      const wet = ac.createGain(); wet.gain.value = 0.25;
      d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(musicBus);
      echo = d;
      const len = ac.sampleRate * 1.5;
      noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (e) { console.warn('Audio no disponible', e); ac = null; }
    return ac;
  }

  // --- Primitivas de síntesis
  function env(g, t, dur, peak, a = 0.005) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
  }
  function makeSynth(dest, t0) {
    return {
      tone({ f, f1, type = 'sine', t = 0, dur = 0.2, vol: v = 0.2, a = 0.005, vib = 0 }) {
        const st = t0 + t;
        const g = ac.createGain(); env(g, st, dur, v, a); g.connect(dest);
        const o = ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, st);
        if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), st + dur);
        if (vib) { const l = ac.createOscillator(); const lg = ac.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(o.frequency); l.start(st); l.stop(st + dur + 0.05); }
        o.connect(g); o.start(st); o.stop(st + dur + 0.05);
        voices++; o.onended = () => { voices--; };
      },
      noise({ t = 0, dur = 0.2, vol: v = 0.2, filter = 'bandpass', freq = 1000, freq1, q = 1 }) {
        const st = t0 + t;
        const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const fl = ac.createBiquadFilter(); fl.type = filter; fl.Q.value = q; fl.frequency.setValueAtTime(freq, st);
        if (freq1) fl.frequency.exponentialRampToValueAtTime(Math.max(30, freq1), st + dur);
        const g = ac.createGain(); env(g, st, dur, v, 0.004);
        src.connect(fl); fl.connect(g); g.connect(dest);
        src.start(st, Math.random()); src.stop(st + dur + 0.05);
        voices++; src.onended = () => { voices--; };
      },
    };
  }

  function play(name) {
    const recipe = SFX[name];
    if (!recipe) return;
    if (!ac || ac.state !== 'running' || vol.sfx <= 0) return;
    if (voices > 90) return;
    if (!shouldPlay(lastTimes, name, performance.now())) return;
    try { recipe(makeSynth(sfxBus, ac.currentTime + 0.005)); } catch (e) { console.warn('sfx', name, e); }
  }

  // --- Instrumentos musicales
  function playNote(ev, t, stepSec, dest, th) {
    const mix = th.mix || {};
    const len = ev.len * stepSec;
    const f = midiToFreq(ev.midi);
    const v = ev.vel;
    const osc = (type, freq, gain, dur, a = 0.01, detune = 0) => {
      const g = ac.createGain(); env(g, t, dur, gain, a); g.connect(dest);
      const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
      o.connect(g); o.start(t); o.stop(t + dur + 0.05);
      return { o, g };
    };
    switch (ev.voice) {
      case 'lead': {
        const lv = (mix.lead ?? 0.12) * v;
        if (th.lead === 'bell') { osc('sine', f, lv, len + 0.6, 0.003); osc('sine', f * 2.76, lv * 0.25, 0.5, 0.002); }
        else if (th.lead === 'pluck') {
          const g = ac.createGain(); env(g, t, Math.min(1.2, len + 0.4), lv, 0.002);
          const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 8, t); fl.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.4);
          const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(fl); fl.connect(g); g.connect(dest);
          const o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f; const g2 = ac.createGain(); g2.gain.value = 0.25; o2.connect(g2); g2.connect(fl);
          o.start(t); o2.start(t); o.stop(t + 1.3); o2.stop(t + 1.3);
        } else if (th.lead === 'flute') {
          const { o } = osc('sine', f, lv * 1.2, len * 0.95, 0.04);
          const l = ac.createOscillator(); const lg = ac.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.008; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + len + 0.1);
          osc('triangle', f * 2, lv * 0.12, len * 0.9, 0.04);
        } else if (th.lead === 'sawtooth') {
          const g = ac.createGain(); env(g, t, len * 0.95, lv, 0.02);
          const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1800; fl.Q.value = 2;
          [-8, 8].forEach((dt) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(fl); o.start(t); o.stop(t + len + 0.05); });
          fl.connect(g); g.connect(dest);
        } else osc(th.lead || 'triangle', f, lv, len * 0.92, 0.008);
        break;
      }
      case 'bass': {
        const bv = (mix.bass ?? 0.16) * v;
        const g = ac.createGain(); env(g, t, len * 0.9, bv, 0.008);
        const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 700;
        const o = ac.createOscillator(); o.type = th.bass === 'pulse16' ? 'square' : 'triangle'; o.frequency.value = f;
        const o2 = ac.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f; const g2 = ac.createGain(); g2.gain.value = 0.35;
        o.connect(fl); o2.connect(g2); g2.connect(fl); fl.connect(g); g.connect(dest);
        o.start(t); o2.start(t); o.stop(t + len + 0.05); o2.stop(t + len + 0.05);
        break;
      }
      case 'pad': {
        const pv = (mix.pad ?? 0.05);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pv, t + len * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len);
        const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1200;
        [-10, 10].forEach((dt) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(fl); o.start(t); o.stop(t + len + 0.05); });
        fl.connect(g); g.connect(dest);
        break;
      }
      case 'arp': osc(th.lead === 'bell' || th.lead === 'flute' ? 'sine' : 'square', f, (mix.arp ?? 0.05) * v, Math.min(0.2, len), 0.003); break;
      case 'kick': {
        const g = ac.createGain(); env(g, t, 0.25, 0.9 * (mix.drums ?? 0.5) * v, 0.002); g.connect(dest);
        const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); o.connect(g); o.start(t); o.stop(t + 0.3);
        break;
      }
      case 'tom': {
        const g = ac.createGain(); env(g, t, 0.35, 0.8 * (mix.drums ?? 0.5) * v, 0.002); g.connect(dest);
        const o = ac.createOscillator(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.3); o.connect(g); o.start(t); o.stop(t + 0.4);
        noiseHit(t, 0.08, 0.15 * (mix.drums ?? 0.5), 'lowpass', 900, dest);
        break;
      }
      case 'snare': noiseHit(t, 0.14, 0.35 * (mix.drums ?? 0.5) * v, 'bandpass', 1800, dest); { const g = ac.createGain(); env(g, t, 0.08, 0.15 * (mix.drums ?? 0.5), 0.002); g.connect(dest); const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 190; o.connect(g); o.start(t); o.stop(t + 0.1); } break;
      case 'hat': noiseHit(t, 0.04, 0.16 * (mix.drums ?? 0.5) * v, 'highpass', 7500, dest); break;
      default: break;
    }
  }
  function noiseHit(t, dur, v, type, freq, dest) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = freq;
    const g = ac.createGain(); env(g, t, dur, v, 0.002);
    src.connect(fl); fl.connect(g); g.connect(dest); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }

  // --- Secuenciador
  function startTrack(theme) {
    const seq = buildTrack(theme);
    const th = THEMES[seq.theme];
    // Forma de la canción (temas en bucle): A · B · A · puente, y vuelta a empezar. Así la música cambia durante la partida.
    const parts = seq.loop ? [seq, buildTrack(theme, { variant: 1 }), seq, buildTrack(theme, { variant: 2 })] : [seq];
    const partTh = parts.map((p, i) => (i % 2 ? { ...th, arp: th.arp || i === 3 } : th));
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.linearRampToValueAtTime(1, ac.currentTime + 1.0);
    gain.connect(musicBus);
    if (echo) { const send = ac.createGain(); send.gain.value = 0.5; gain.connect(send); send.connect(echo); }
    const tr = { theme, seq, th, gain, step: 0, part: 0, nextTime: ac.currentTime + 0.08, timer: null, stopped: false,
      intensity: wantedIntensity, level: 0, transpose: 0 };
    const tick = () => {
      if (tr.stopped || !ac) return;
      while (tr.nextTime < ac.currentTime + LOOKAHEAD) {
        let cur = parts[tr.part];
        if (tr.step >= cur.totalSteps) {
          if (!seq.loop) { stopTrack(tr, 2.5); if (track === tr) { track = null; wantedTheme = null; } return; }
          tr.step = 0; tr.part = (tr.part + 1) % parts.length; cur = parts[tr.part];
        }
        const s16 = tr.step % 16;
        // La intensidad nueva entra al empezar un compás (sin cortes): x2 → nivel 1, últimos segundos → nivel 2.
        if (s16 === 0 && tr.level !== tr.intensity) { tr.level = tr.intensity; tr.transpose = tr.level >= 1 ? 2 : 0; }
        const lvl = tr.level;
        const stepSec = cur.stepSec / (lvl >= 2 ? 1.16 : lvl >= 1 ? 1.08 : 1);
        const tth = partTh[tr.part];
        for (const ev of cur.events[tr.step]) {
          const e2 = ev.midi && ev.voice !== 'kick' && ev.voice !== 'snare' && ev.voice !== 'hat' && ev.voice !== 'tom' ? { ...ev, midi: ev.midi + tr.transpose } : ev;
          try { playNote(e2, tr.nextTime, stepSec, gain, tth); } catch { /* nota perdida */ }
        }
        // Capas de emoción: más batería (y arpegio) con el x2; redoble al final de cada 2 compases en los últimos segundos.
        if (lvl >= 1) {
          const extra = [];
          if (!cur.events[tr.step].some((e) => e.voice === 'hat')) extra.push({ voice: 'hat', midi: 0, len: 1, vel: s16 % 4 === 0 ? 0.9 : 0.55 });
          if (s16 % 4 === 0 && !cur.events[tr.step].some((e) => e.voice === 'kick')) extra.push({ voice: 'kick', midi: 0, len: 1, vel: 0.8 });
          if (!th.arp && s16 % 2 === 0) {
            const bar = Math.floor(tr.step / 16); const chord = THEMES[seq.theme].prog[bar % THEMES[seq.theme].prog.length] || 0;
            const deg = [chord, chord + 2, chord + 4, chord + 7][(s16 / 2) % 4];
            extra.push({ voice: 'arp', midi: scaleMidi(th.root + 12, th.scale, deg) + tr.transpose, len: 1, vel: 0.8 });
          }
          if (lvl >= 2 && Math.floor(tr.step / 16) % 2 === 1 && s16 >= 12) extra.push({ voice: 'snare', midi: 0, len: 1, vel: 0.5 + (s16 - 12) * 0.15 });
          for (const ev of extra) { try { playNote(ev, tr.nextTime, stepSec, gain, { ...th, mix: { ...(th.mix || {}), arp: th.mix?.arp ?? 0.05 } }); } catch { /* nota perdida */ } }
        }
        tr.nextTime += stepSec; tr.step++;
      }
    };
    tick();
    tr.timer = setInterval(tick, 40);
    return tr;
  }
  function stopTrack(tr, fade = 1.2) {
    if (!tr || tr.stopped) return;
    tr.stopped = true; clearInterval(tr.timer);
    if (tr.src) { const src = tr.src; setTimeout(() => { try { src.stop(); } catch { /* nada */ } }, (fade + 0.3) * 1000); }
    const now = ac.currentTime;
    try { tr.gain.gain.cancelScheduledValues(now); tr.gain.gain.setValueAtTime(tr.gain.gain.value, now); tr.gain.gain.linearRampToValueAtTime(0.0001, now + fade); } catch { /* nada */ }
    setTimeout(() => { try { tr.gain.disconnect(); } catch { /* nada */ } }, (fade + 0.3) * 1000);
  }

  // --- Música grabada: se descarga y descodifica una vez; suena en bucle sin cortes (el archivo ya está preparado para enlazar).
  const sampleBuffers = {}; const sampleFailed = new Set();
  function loadSample(id) {
    if (!sampleBuffers[id]) {
      sampleBuffers[id] = fetch(SAMPLE_MUSIC[id].file)
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then((buf) => new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }))
        .catch((e) => { sampleFailed.add(id); throw e; });
    }
    return sampleBuffers[id];
  }
  function startSample(id) {
    const def = SAMPLE_MUSIC[id];
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.connect(musicBus);
    const tr = { theme: id, sample: true, gain, src: null, stopped: false, intensity: wantedIntensity, timer: null };
    loadSample(id).then((buffer) => {
      if (tr.stopped || !ac) return;
      const src = ac.createBufferSource(); src.buffer = buffer; src.loop = true; src.connect(gain);
      src.start(ac.currentTime + 0.02);
      gain.gain.setValueAtTime(0.0001, ac.currentTime);
      gain.gain.linearRampToValueAtTime(def.volume ?? 0.9, ac.currentTime + 0.8);
      tr.src = src;
    }).catch(() => {
      // Sin archivo: el tema sintetizado de siempre, con la misma emoción.
      if (tr.stopped || track !== tr) return;
      tr.stopped = true; try { gain.disconnect(); } catch { /* nada */ }
      track = startTrack(def.fallback); track.intensity = wantedIntensity; track.fallbackFor = id;
    });
    return tr;
  }

  function playMusic(theme) {
    const id = THEMES[theme] || SAMPLE_MUSIC[theme] ? theme : 'menu';
    wantedTheme = id;
    if (!ac || ac.state !== 'running' || vol.music <= 0) return;
    if (track && !track.stopped && (track.theme === id || track.fallbackFor === id)) return;
    if (track) stopTrack(track, 1.2);
    if (SAMPLE_MUSIC[id] && sampleFailed.has(id)) { track = startTrack(SAMPLE_MUSIC[id].fallback); track.fallbackFor = id; }
    else track = SAMPLE_MUSIC[id] ? startSample(id) : startTrack(id);
  }
  /** Música de combate: tema base + nivel de emoción (0 normal, 1 x2/tiempo extra, 2 últimos segundos). */
  function setBattleMusic(base, level = 0) {
    setMusicIntensity(level);
    playMusic(battleThemeFor(base, level));
    if (track && !track.stopped) track.intensity = wantedIntensity;
  }
  /** Emoción de la música de la partida: 0 normal, 1 energía x2 (más rápida, un tono más alta, más batería), 2 últimos segundos. */
  function setMusicIntensity(level = 0) {
    wantedIntensity = Math.max(0, Math.min(2, Number(level) || 0));
    if (track && !track.stopped) track.intensity = wantedIntensity;
  }
  function stopMusic() {
    wantedTheme = null;
    if (track && ac) stopTrack(track, 0.8);
    track = null;
  }

  // --- 2.0: cama de ambiente de la arena (sonidos de fondo suaves a intervalos aleatorios, bajo el volumen de música).
  let bed = null; let wantedBed = null;
  function startBed(id) {
    const def = AMBIENCE_BEDS[id];
    if (!def || !ac) return null;
    const gain = ac.createGain(); gain.gain.value = 0.0001; gain.connect(musicBus);
    gain.gain.linearRampToValueAtTime(1, ac.currentTime + 1.5);
    const b = { id, gain, timer: null, stopped: false, next: ac.currentTime + 0.8 };
    const r = Math.random;
    b.timer = setInterval(() => {
      if (b.stopped || !ac || ac.state !== 'running') return;
      if (ac.currentTime + 0.1 < b.next) return;
      if (voices < 70) { try { def.layer(makeSynth(gain, ac.currentTime + 0.05), r); } catch { /* sonido perdido */ } }
      const [a, z] = def.every || [2, 4];
      b.next = ac.currentTime + a + (z - a) * r();
    }, 120);
    return b;
  }
  function stopBed(b, fade = 0.8) {
    if (!b || b.stopped) return;
    b.stopped = true; clearInterval(b.timer);
    try { const now = ac.currentTime; b.gain.gain.cancelScheduledValues(now); b.gain.gain.setValueAtTime(b.gain.gain.value, now); b.gain.gain.linearRampToValueAtTime(0.0001, now + fade); } catch { /* nada */ }
    setTimeout(() => { try { b.gain.disconnect(); } catch { /* nada */ } }, (fade + 0.3) * 1000);
  }
  /** Ambiente de arena: acepta el id de ambiente (theme.ambience, p. ej. "swamp") o el de la cama ("frogsAndBubbles"). */
  function playAmbience(id) {
    const bedId = AMBIENCES_2_0[id]?.sfxBed || (AMBIENCE_BEDS[id] ? id : null);
    wantedBed = bedId;
    if (!bedId) { stopAmbience(); return; }
    if (!ac || ac.state !== 'running') return;
    if (bed && bed.id === bedId && !bed.stopped) return;
    if (bed) stopBed(bed);
    bed = startBed(bedId);
  }
  function stopAmbience() {
    wantedBed = null;
    if (bed && ac) stopBed(bed);
    bed = null;
  }
  function setVolumes({ sfx, music } = {}) {
    if (sfx != null) vol.sfx = clampVolume(sfx, vol.sfx);
    if (music != null) vol.music = clampVolume(music, vol.music);
    if (ac) {
      const now = ac.currentTime;
      sfxBus.gain.setTargetAtTime(vol.sfx * SFX_MASTER, now, 0.03);
      musicBus.gain.setTargetAtTime(vol.music * MUSIC_MASTER, now, 0.05);
      if (vol.music > 0 && wantedTheme && !track) playMusic(wantedTheme);
    }
  }
  async function unlock() {
    if (!AC) return false;
    ensure();
    if (!ac) return false;
    if (ac.state === 'suspended' && !document.hidden) { try { await ac.resume(); } catch { /* nada */ } }
    if (ac.state === 'running' && wantedTheme && (!track || track.theme !== wantedTheme)) playMusic(wantedTheme);
    if (ac.state === 'running' && wantedBed && (!bed || bed.id !== wantedBed)) playAmbience(wantedBed);
    return ac.state === 'running';
  }

  // Silencio al ocultar la pestaña.
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisible);
  }
  function onVisible() {
      if (!ac) return;
      if (document.hidden) { try { ac.suspend(); } catch { /* nada */ } }
      else {
        ac.resume().then(() => {
          if (track) { track.nextTime = ac.currentTime + 0.05; }
          else if (wantedTheme) playMusic(wantedTheme);
        }).catch(() => {});
      }
  }
  /** Calla, suelta el oyente de la pestaña y cierra el aparato. Después de esto ya no suena más: se hace otro. */
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
    if (!ac) return;
    stopMusic(); stopAmbience();
    try { const p = ac.close(); if (p && p.catch) p.catch(() => {}); } catch { /* ya cerrado */ }
  }
  // Mantiene volúmenes sincronizados con la partida (p. ej. tras importar).
  ctx?.bus?.on?.('state:changed', () => {
    const v = readVolumes();
    if (v.sfx !== vol.sfx || v.music !== vol.music) setVolumes(v);
  });

  return {
    play, playMusic, stopMusic, setMusicIntensity, setBattleMusic, setVolumes, unlock, playAmbience, stopAmbience, destroy,
    get musicIntensity() { return track && !track.stopped ? track.intensity : wantedIntensity; },
    get currentTheme() { return track && !track.stopped ? track.theme : null; },
    get currentAmbience() { return bed && !bed.stopped ? bed.id : null; },
    get unlocked() { return !!ac && ac.state === 'running'; },
    get volumes() { return { ...vol }; },
    themes: MUSIC_THEMES, sfxNames: SFX_NAMES,
  };
}
