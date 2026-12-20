// TriviGalaxia — música generativa en bucle con secuenciador propio (WebAudio, sin archivos).
// Cada pista = progresión de acordes + bajo + arpegio + melodía pentatónica + percusión suave,
// con osciladores, envolventes, un poco de reverberación y eco sincronizado con el tempo.
//
//   import { music } from '/js/audio/music.js';
//   music.play('menu');                       // 'menu' | 'juego' | 'jefe' | 'victoria'
//   music.play('juego', { fade: 1.5 });       // funde con la pista anterior
//   music.play('victoria', { then: 'menu' }); // 'victoria' es corta y no hace bucle; luego pasa a `then`
//   music.stop({ fade: 0.8 });
//   music.current                             // nombre de la pista que suena (o null)
//   music.tracks                              // ['menu', 'juego', 'jefe', 'victoria']
//
// Arranca sola tras el primer gesto del usuario si se pidió antes. El volumen lo lleva
// audio.setVolume('music', v) (ajustes). Con la pestaña oculta el motor suspende el audio.

import { audio } from './engine.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], six: [0, 4, 7, 9], add9: [0, 4, 7, 14], sus4: [0, 5, 7], dom7: [0, 4, 7, 10], m6: [0, 3, 7, 9] };
const ROOT = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
/** 'Am7' → { root: clase de nota, tones: [semitonos desde la raíz] } */
function chord(sym) {
  const m = /^([A-G]#?)(.*)$/.exec(sym);
  const type = { '': 'maj', m: 'min', maj7: 'maj7', m7: 'm7', 6: 'six', add9: 'add9', sus4: 'sus4', 7: 'dom7', m6: 'm6' }[m[2]] ?? 'maj';
  return { root: ROOT[m[1]], tones: CH[type], sym };
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ------------------------------------------------------------------ */
/* Instrumentos                                                         */
/* ------------------------------------------------------------------ */

function out(S, node, { rev = 0, dly = 0 } = {}) {
  node.connect(S.dry);
  if (rev) { const g = S.ctx.createGain(); g.gain.value = rev; node.connect(g); g.connect(S.rev); }
  if (dly) { const g = S.ctx.createGain(); g.gain.value = dly; node.connect(g); g.connect(S.dly); }
}

function adsr(g, t, peak, a, hold, r) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
}

const I = {
  /** Colchón de acorde: triángulos desafinados y filtrados, ataque y caída lentos. */
  pad(S, midis, t, dur, g = 0.035, cutoff = 1100) {
    const ctx = S.ctx;
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = cutoff; flt.Q.value = 0.4;
    const vca = ctx.createGain();
    adsr(vca, t, g, Math.min(0.5, dur * 0.3), dur * 0.5, dur * 0.55);
    for (const m of midis) {
      for (const det of [-6, 7]) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.value = det;
        o.connect(flt); o.start(t); o.stop(t + dur * 1.4 + 0.1);
      }
    }
    flt.connect(vca); out(S, vca, { rev: 0.7 });
  },
  /** Bajo redondo. */
  bass(S, midi, t, dur, g = 0.2) {
    const ctx = S.ctx;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(midi);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = mtof(midi);
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 520; flt.Q.value = 0.6;
    const vca = ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t);
    vca.gain.linearRampToValueAtTime(g, t + 0.012);
    vca.gain.exponentialRampToValueAtTime(g * 0.5, t + Math.max(0.03, dur * 0.6));
    vca.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    o.connect(flt); flt.connect(vca); o2.connect(vca);
    o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
    out(S, vca);
  },
  /** Punteo tipo marimba/kalimba (arpegios). */
  pluck(S, midi, t, dur, g = 0.07, { rev = 0.25, dly = 0.25, bright = 1 } = {}) {
    const ctx = S.ctx; const f = mtof(midi);
    const vca = ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t);
    vca.gain.linearRampToValueAtTime(g, t + 0.005);
    vca.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.35 * bright, t); g2.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.35);
    o.connect(vca); o2.connect(g2); g2.connect(vca);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    out(S, vca, { rev, dly });
  },
  /** Voz principal: flauta sintética suave con un poco de vibrato. */
  lead(S, midi, t, dur, g = 0.085, { rev = 0.35, dly = 0.3, type = 'triangle' } = {}) {
    const ctx = S.ctx; const f = mtof(midi);
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(dur, 0.35));
    lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = Math.min(6000, f * 4); flt.Q.value = 0.3;
    const vca = ctx.createGain();
    adsr(vca, t, g, 0.02, Math.max(0, dur * 0.55 - 0.02), Math.max(0.08, dur * 0.6));
    o.connect(flt); o2.connect(flt); flt.connect(vca);
    const end = t + dur * 1.25 + 0.15;
    o.start(t); o2.start(t); lfo.start(t); o.stop(end); o2.stop(end); lfo.stop(end);
    out(S, vca, { rev, dly });
  },
  /** Acorde corto con algo de filo (pista del jefe). */
  stab(S, midis, t, dur, g = 0.04) {
    const ctx = S.ctx;
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.Q.value = 1.2;
    flt.frequency.setValueAtTime(2600, t); flt.frequency.exponentialRampToValueAtTime(500, t + dur);
    const vca = ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t); vca.gain.linearRampToValueAtTime(g, t + 0.006); vca.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const m of midis) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.connect(flt); o.start(t); o.stop(t + dur + 0.05); }
    flt.connect(vca); out(S, vca, { rev: 0.25, dly: 0.15 });
  },
  kick(S, t, g = 0.34) {
    const ctx = S.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    const vca = ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t); vca.gain.linearRampToValueAtTime(g, t + 0.004); vca.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.connect(vca); o.start(t); o.stop(t + 0.3); out(S, vca);
  },
  noiseHit(S, t, { g = 0.03, d = 0.04, f = 8000, type = 'highpass', q = 0.6, rev = 0 } = {}) {
    const ctx = S.ctx; const buf = audio.noiseBuffer(); if (!buf) return;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
    const vca = ctx.createGain();
    vca.gain.setValueAtTime(0.0001, t); vca.gain.linearRampToValueAtTime(g, t + 0.002); vca.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(flt); flt.connect(vca); src.start(t, Math.random() * 1.5, d + 0.05); out(S, vca, { rev });
  },
  hat(S, t, g = 0.028, open = false) { I.noiseHit(S, t, { g, d: open ? 0.16 : 0.035, f: 8500 }); },
  snap(S, t, g = 0.07) { I.noiseHit(S, t, { g, d: 0.11, f: 1900, type: 'bandpass', q: 0.9, rev: 0.3 }); },
  shaker(S, t, g = 0.02) { I.noiseHit(S, t, { g, d: 0.06, f: 5200, type: 'bandpass', q: 1.2 }); },
  tom(S, t, midi = 45, g = 0.2) {
    const ctx = S.ctx; const f = mtof(midi);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    const vca = ctx.createGain(); vca.gain.setValueAtTime(0.0001, t); vca.gain.linearRampToValueAtTime(g, t + 0.004); vca.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(vca); o.start(t); o.stop(t + 0.28); out(S, vca, { rev: 0.2 });
  },
};

/* ------------------------------------------------------------------ */
/* Pistas                                                               */
/* ------------------------------------------------------------------ */
// 16 pasos (semicorcheas) por compás. Los patrones usan índices de paso 0..15.
// melody.motifs: ritmos de 1 compás como [paso, duración en pasos, salto en grados de escala].

/** Nota de bajo en el registro Fa2..Mi3 (audible también en altavoces pequeños). */
const lowOf = (rootPc) => (rootPc > 4 ? 36 : 48) + rootPc;

const PENTA_MAJ = [0, 2, 4, 7, 9];        // Do mayor pentatónica
const PENTA_MIN = [9, 0, 2, 4, 7];        // La menor pentatónica (mismas notas, otro centro)

const TRACKS = {
  /* Tranquila y espacial: colchones largos, arpegio con eco, melodía escasa. */
  menu: {
    bpm: 78, bars: 8, loop: true, seed: 11, swing: 0,
    chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6', 'Cmaj7', 'Em7', 'Fmaj7', 'Gsus4'].map(chord),
    scale: PENTA_MAJ, melodyBase: 72, melodyRange: [69, 86],
    step(S, T, bar, st, t, sd) {
      const c = T.chords[bar]; const root = 48 + c.root;
      if (st === 0) {
        I.pad(S, c.tones.map((x) => root + x + (x < 5 ? 12 : 0)), t, sd * 16, 0.03, 1000);
        I.bass(S, lowOf(c.root), t, sd * 7, 0.15);
        I.kick(S, t, 0.16);
      }
      if (st === 10) I.bass(S, lowOf(c.root) + 7, t, sd * 4, 0.09);
      const arp = [0, 3, 6, 8, 11, 14]; const ai = arp.indexOf(st);
      if (ai >= 0) {
        const tones = [...c.tones, c.tones[0] + 12, c.tones[1] + 12];
        const idx = [0, 2, 1, 3, 2, 4][ai] % tones.length;
        I.pluck(S, root + 12 + tones[idx], t, 0.9, 0.05, { rev: 0.4, dly: 0.45 });
      }
      if (st === 4 || st === 12) I.shaker(S, t, 0.012);
      if (st === 8) I.hat(S, t, 0.012);
    },
    motifs: [
      [[0, 6, 0], [8, 3, 2], [12, 4, 1]],
      [[2, 4, 1], [8, 8, -1]],
      [[0, 3, 2], [4, 3, 1], [8, 6, 0]],
      [],                                         // silencio: que respire
      [[4, 4, 0], [8, 2, 1], [10, 6, 2]],
    ],
    melodyGain: 0.06, melodyDensity: 0.7,
    lead: (S, m, t, d, g) => I.lead(S, m, t, d, g, { rev: 0.5, dly: 0.45, type: 'sine' }),
  },

  /* Animada: bajo saltarín, arpegio de semicorcheas, palmas suaves. */
  juego: {
    bpm: 112, bars: 8, loop: true, seed: 23, swing: 0.08,
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'].map(chord),
    scale: PENTA_MAJ, melodyBase: 72, melodyRange: [67, 88],
    step(S, T, bar, st, t, sd) {
      const c = T.chords[bar]; const root = 48 + c.root; const low = lowOf(c.root);
      if (st === 0) I.pad(S, c.tones.map((x) => root + x), t, sd * 16, 0.02, 1400);
      // bajo en corcheas con salto de octava
      if (st % 2 === 0) {
        const pat = [0, 0, 12, 0, 7, 0, 12, 7][st / 2];
        I.bass(S, low + pat, t, sd * 1.6, st % 4 === 0 ? 0.17 : 0.12);
      }
      // arpegio
      const tones = [...c.tones, 12];
      const order = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1];
      if (st % 2 === 0 || bar % 2 === 1) I.pluck(S, root + 12 + tones[order[st] % tones.length], t, 0.22, st % 4 === 0 ? 0.045 : 0.03, { rev: 0.2, dly: 0.2 });
      // percusión
      if (st === 0 || st === 8 || (st === 10 && bar % 2 === 1)) I.kick(S, t, st === 10 ? 0.18 : 0.26);
      if (st === 4 || st === 12) I.snap(S, t, 0.055);
      if (st % 4 === 2) I.hat(S, t, 0.026);
      else if (st % 2 === 1) I.hat(S, t, 0.009);
      if (bar === 7 && st >= 12) I.tom(S, t, 50 - (st - 12) * 2, 0.1);
    },
    motifs: [
      [[0, 2, 0], [2, 2, 1], [4, 3, 2], [8, 2, 1], [10, 4, 0]],
      [[0, 3, 2], [3, 3, 1], [6, 2, 0], [8, 6, 2]],
      [[2, 2, 0], [4, 2, 1], [6, 2, 2], [8, 3, 3], [12, 4, 2]],
      [[0, 4, 2], [6, 2, 1], [8, 2, 2], [10, 2, 1], [12, 4, 0]],
      [[0, 6, 1], [8, 2, 0], [10, 2, 1], [12, 4, 2]],
    ],
    melodyGain: 0.07, melodyDensity: 0.9,
    lead: (S, m, t, d, g) => I.lead(S, m, t, d, g, { rev: 0.3, dly: 0.25 }),
  },

  /* Tensa pero divertida: La menor, bajo en staccato, golpes sincopados y redobles de timbal. */
  jefe: {
    bpm: 132, bars: 8, loop: true, seed: 47, swing: 0,
    chords: ['Am', 'Am', 'F', 'E', 'Am', 'Am', 'Dm', 'E7'].map(chord),
    scale: PENTA_MIN, melodyBase: 69, melodyRange: [64, 84],
    step(S, T, bar, st, t, sd) {
      const c = T.chords[bar]; const root = 45 + ((c.root + 3) % 12); // alrededor de La2..Sol#3
      const low = lowOf(c.root);
      // bajo: «pom pom pom-pom» con octavas
      const bp = { 0: 0, 2: 0, 4: 0, 6: 12, 7: 0, 8: 0, 10: 0, 12: 0, 14: 12, 15: 7 }[st];
      if (bp !== undefined) I.bass(S, low + bp, t, sd * 1.1, st % 4 === 0 ? 0.19 : 0.13);
      // golpes de acorde sincopados
      if (st === 0 || st === 3 || st === 6 || (st === 11 && bar % 2 === 1)) I.stab(S, c.tones.map((x) => root + 12 + x), t, st === 6 ? 0.3 : 0.16, 0.03);
      // tic-tac agudo que mete prisa
      if (st % 4 === 2) I.pluck(S, root + 36 + (bar % 2 ? c.tones[1] : 0), t, 0.09, 0.022, { rev: 0.2, dly: 0.3 });
      // percusión
      if (st === 0 || st === 3 || st === 8 || st === 11) I.kick(S, t, st === 3 || st === 11 ? 0.2 : 0.3);
      if (st === 4 || st === 12) I.snap(S, t, 0.075);
      if (st % 2 === 0) I.hat(S, t, st % 4 === 2 ? 0.024 : 0.014);
      if ((bar === 3 || bar === 7) && st >= 12) I.tom(S, t, 52 - (st - 12) * 3, 0.16);
    },
    motifs: [
      [[0, 2, 0], [2, 2, 0], [4, 2, 2], [6, 2, 1], [8, 4, 0]],
      [[0, 3, 2], [3, 3, 3], [6, 2, 2], [8, 2, 1], [10, 2, 0]],
      [[0, 2, 4], [3, 2, 3], [6, 2, 2], [8, 2, 1], [10, 2, 2], [12, 4, 0]],
      [[4, 2, 0], [6, 2, 1], [8, 2, 2], [12, 2, 1], [14, 2, 0]],
    ],
    melodyGain: 0.065, melodyDensity: 0.85,
    // sobre Mi mayor añadimos el Sol# (sensible): suena a «villano de dibujos»
    leadTone(c, midi) { return (c.sym.startsWith('E') && midi % 12 === 7) ? midi + 1 : midi; },
    lead: (S, m, t, d, g) => I.lead(S, m, t, Math.min(d, 0.22), g, { rev: 0.25, dly: 0.3, type: 'square' }),
    leadGainScale: 0.55,
  },

  /* Fanfarria corta (4 compases), sin bucle. */
  victoria: {
    bpm: 124, bars: 4, loop: false, seed: 5, swing: 0,
    chords: ['C', 'F', 'G', 'C'].map(chord),
    scale: PENTA_MAJ, melodyBase: 72, melodyRange: [67, 91],
    fixedMelody: [ // [compás, paso, duración, nota MIDI]
      [0, 0, 2, 72], [0, 2, 2, 76], [0, 4, 2, 79], [0, 6, 4, 84], [0, 12, 2, 79], [0, 14, 2, 84],
      [1, 0, 6, 81], [1, 8, 2, 77], [1, 10, 2, 81], [1, 12, 4, 84],
      [2, 0, 3, 83], [2, 3, 3, 79], [2, 6, 2, 83], [2, 8, 6, 86], [2, 14, 2, 86],
      [3, 0, 14, 88],
    ],
    step(S, T, bar, st, t, sd) {
      const c = T.chords[bar]; const root = 48 + c.root; const low = lowOf(c.root);
      if (st === 0) I.pad(S, [root, root + c.tones[1], root + 7, root + 12], t, sd * 16, bar === 3 ? 0.035 : 0.025, 1800);
      if (bar < 3) {
        if (st % 2 === 0) I.bass(S, low + [0, 0, 12, 0, 7, 0, 12, 7][st / 2], t, sd * 1.5, 0.16);
        const tones = [...c.tones, 12, 16];
        I.pluck(S, root + 12 + tones[st % tones.length], t, 0.2, 0.03, { rev: 0.3, dly: 0.2 });
        if (st % 4 === 0) I.kick(S, t, 0.26);
        if (st === 4 || st === 12) I.snap(S, t, 0.06);
        if (st % 4 === 2) I.hat(S, t, 0.025);
        if (bar === 2 && st >= 8 && st % 2 === 0) I.tom(S, t, 48 + (st - 8), 0.12);
      } else if (st === 0) {
        I.bass(S, low, t, sd * 14, 0.2); I.kick(S, t, 0.32);
        I.noiseHit(S, t, { g: 0.05, d: 0.9, f: 6000, rev: 0.6 });
        [0, 4, 7, 12, 16, 19, 24].forEach((x, i) => I.pluck(S, root + 12 + x, t + i * sd * 0.5, 0.8, 0.04, { rev: 0.6, dly: 0.4 }));
      }
    },
    melodyGain: 0.09,
    lead: (S, m, t, d, g) => I.lead(S, m, t, d, g, { rev: 0.4, dly: 0.25 }),
  },
};

/* ------------------------------------------------------------------ */
/* Melodía generativa                                                   */
/* ------------------------------------------------------------------ */
// Para cada vuelta del bucle se compone una melodía de 8 compases con forma A A' B A'':
// se reutiliza un motivo (ritmo + contorno) transportado al acorde de cada compás.

function scaleNotes(scale, lo, hi) {
  const notes = [];
  for (let m = lo; m <= hi; m++) if (scale.includes(m % 12)) notes.push(m);
  return notes;
}

function composeMelody(T, loopIndex) {
  if (T.fixedMelody) return T.fixedMelody.map(([bar, st, len, midi]) => ({ bar, st, len, midi }));
  const rnd = mulberry(T.seed * 1000 + (loopIndex % 4) * 7);
  const notes = scaleNotes(T.scale, T.melodyRange[0], T.melodyRange[1]);
  const pickMotif = () => T.motifs[Math.floor(rnd() * T.motifs.length)];
  const A = pickMotif(); let B = pickMotif(); if (B === A) B = T.motifs[(T.motifs.indexOf(A) + 1) % T.motifs.length];
  const form = [A, B, A, null, A, B, pickMotif(), null];       // null = descanso o cola
  const outNotes = [];
  let prevIdx = notes.findIndex((n) => n >= T.melodyBase);
  for (let bar = 0; bar < T.bars; bar++) {
    const motif = form[bar % form.length];
    const c = T.chords[bar];
    if (!motif || !motif.length) {
      // compás de respiro: a veces una nota larga del acorde
      if (rnd() < T.melodyDensity * 0.6) {
        const target = notes.filter((n) => c.tones.includes((n - c.root + 120) % 12));
        const near = target.sort((x, y) => Math.abs(x - notes[prevIdx]) - Math.abs(y - notes[prevIdx]))[0];
        if (near !== undefined) { outNotes.push({ bar, st: 0, len: 10, midi: near }); prevIdx = notes.indexOf(near); }
      }
      continue;
    }
    // ancla: la nota del acorde (que esté en la escala) más cercana a la última nota
    const chordIdx = notes.map((n, i) => [n, i]).filter(([n]) => c.tones.includes((n - c.root + 120) % 12));
    let anchor = prevIdx;
    if (chordIdx.length) anchor = chordIdx.sort((x, y) => Math.abs(x[1] - prevIdx) - Math.abs(y[1] - prevIdx))[0][1];
    if (anchor > notes.length - 5) anchor -= 3;
    if (anchor < 1) anchor += 2;
    for (const [st, len, deg] of motif) {
      if (rnd() > T.melodyDensity + 0.15) continue;
      let idx = anchor + deg + (rnd() < 0.18 ? (rnd() < 0.5 ? 1 : -1) : 0);
      idx = Math.max(0, Math.min(notes.length - 1, idx));
      outNotes.push({ bar, st, len, midi: notes[idx] });
      prevIdx = idx;
    }
  }
  return outNotes;
}

/* ------------------------------------------------------------------ */
/* Secuenciador                                                         */
/* ------------------------------------------------------------------ */

const LOOKAHEAD_MS = 25;
const AHEAD = 0.16;

function makeState(name) {
  const G = audio.graph; const ctx = G.ctx; const T = TRACKS[name];
  const dry = ctx.createGain(); const rev = ctx.createGain(); const dly = ctx.createGain();
  dry.connect(G.music); rev.connect(G.musicReverb); dly.connect(G.musicDelay);
  const S = { name, T, ctx, dry, rev, dly, stepIndex: 0, nextTime: 0, loop: 0, melody: null, byStep: null, ended: false, timer: 0 };
  setLevel(S, 0, 0);
  return S;
}
function setLevel(S, v, fade, at = S.ctx.currentTime) {
  for (const g of [S.dry.gain, S.rev.gain, S.dly.gain]) {
    g.cancelScheduledValues(at);
    if (fade > 0) { g.setValueAtTime(g.value, at); g.linearRampToValueAtTime(v, at + fade); }
    else g.setValueAtTime(v, at);
  }
}
function indexMelody(S) {
  S.melody = composeMelody(S.T, S.loop);
  S.byStep = new Map();
  for (const n of S.melody) { const k = n.bar * 16 + n.st; if (!S.byStep.has(k)) S.byStep.set(k, []); S.byStep.get(k).push(n); }
}

/** Programa UN paso de la pista en el instante t. */
function scheduleStep(S, t) {
  const T = S.T; const sd = 60 / T.bpm / 4;
  const total = T.bars * 16;
  const pos = S.stepIndex % total;
  const bar = Math.floor(pos / 16); const st = pos % 16;
  if (pos === 0 || !S.byStep) { if (pos === 0 && S.stepIndex > 0) S.loop++; indexMelody(S); }
  const tt = t + (st % 2 === 1 ? sd * T.swing : 0);
  T.step(S, T, bar, st, tt, sd);
  const ns = S.byStep.get(pos);
  if (ns) for (const n of ns) {
    const c = T.chords[n.bar];
    const midi = T.leadTone ? T.leadTone(c, n.midi) : n.midi;
    T.lead(S, midi, tt, n.len * sd * 0.92, T.melodyGain * (T.leadGainScale ?? 1));
  }
  S.stepIndex++;
  S.nextTime = t + sd;
  if (!T.loop && S.stepIndex >= total) S.ended = true;
}

let cur = null;           // estado de la pista que suena
let wanted = null;        // { name, opts } pedido antes de poder sonar
let thenTimer = 0;

function tick() {
  const S = cur;
  if (!S || S.ended) return;
  const ctx = S.ctx;
  if (ctx.state !== 'running') return;
  if (audio.getVolume('music') <= 0) { S.nextTime = 0; return; }       // en silencio no gastamos CPU
  const now = ctx.currentTime;
  if (S.nextTime < now - 0.05) S.nextTime = now + 0.06;                 // primera vez o pestaña dormida: resincroniza
  let guard = 0;
  while (S.nextTime < now + AHEAD && !S.ended && guard++ < 16) scheduleStep(S, S.nextTime);
}

function killState(S, fade) {
  if (!S) return;
  clearInterval(S.timer);
  const ctx = S.ctx;
  setLevel(S, 0, fade);
  S.ended = true;
  setTimeout(() => { try { S.dry.disconnect(); S.rev.disconnect(); S.dly.disconnect(); } catch { /* */ } }, (fade + 3.5) * 1000);
  void ctx;
}

function startNow(name, opts = {}) {
  const T = TRACKS[name];
  if (!T) { console.warn('[music] pista desconocida:', name); return; }
  const fade = opts.fade ?? 1.2;
  clearTimeout(thenTimer);
  if (cur) killState(cur, fade);
  const G = audio.graph;
  const S = makeState(name);
  cur = S;
  const now = S.ctx.currentTime;
  // eco a corchea con puntillo del tempo de la pista
  const dt = Math.min(1.2, (60 / T.bpm) * 0.75);
  G.delayNode.delayTime.cancelScheduledValues(now);
  G.delayNode.delayTime.setTargetAtTime(dt, now, 0.2);
  setLevel(S, 0, 0); setLevel(S, 1, T.loop ? Math.max(0.05, fade * 0.8) : 0.05, now + (T.loop ? fade * 0.25 : 0));
  S.nextTime = now + (T.loop ? fade * 0.25 : 0.03) + 0.05;
  S.timer = setInterval(tick, LOOKAHEAD_MS);
  tick();
  if (!T.loop) {
    const len = T.bars * 16 * (60 / T.bpm / 4);
    thenTimer = setTimeout(() => {
      if (cur !== S) return;
      if (opts.then) startNow(opts.then, { fade: 1.5 });
      else { killState(S, 1.5); cur = null; }
    }, (len + 1.2) * 1000);
  }
}

export const music = {
  /** Nombres de las pistas disponibles. */
  tracks: Object.keys(TRACKS),
  /** Pista que suena (o la pedida si aún no hubo gesto del usuario), o null. */
  get current() { return cur && !cur.ended ? cur.name : (wanted?.name ?? null); },
  /**
   * Pone una pista. opts: { fade: 1.2 (s), then: 'menu' (solo pistas sin bucle), restart: false }.
   * Si ya suena esa pista no hace nada (salvo restart).
   */
  play(name, opts = {}) {
    if (!TRACKS[name]) { console.warn('[music] pista desconocida:', name); return; }
    if (!audio.unlocked || !audio.graph) {
      wanted = { name, opts };
      return;
    }
    wanted = null;
    if (cur && !cur.ended && cur.name === name && !opts.restart) return;
    startNow(name, opts);
  },
  /** Para la música con un fundido. */
  stop({ fade = 0.8 } = {}) {
    wanted = null;
    clearTimeout(thenTimer);
    if (cur) { killState(cur, fade); cur = null; }
  },
  /** Solo para pruebas: programa `bars` compases de una pista de golpe en el grafo activo (offline). */
  _renderBars(name, t0 = 0, bars) {
    const S = makeState(name);
    setLevel(S, 1, 0, t0);
    const total = (bars ?? S.T.bars) * 16;
    let t = t0 + 0.02;
    for (let i = 0; i < total; i++) { scheduleStep(S, t); t = S.nextTime; }
    return t;
  },
  _tracks: TRACKS,
};

audio.onUnlock(() => { if (wanted) { const w = wanted; wanted = null; music.play(w.name, w.opts); } });
