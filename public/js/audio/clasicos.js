// TriviGalaxia — sonidos de los clásicos (docs/CLASICOS.md §10.7): naipes que rozan, un golpe suave al caer y uno por carta especial.
// Sintetizados como los de sfx.js y en su misma tonalidad. Fallar no suena mal, y el reloj no suena nunca.
//
//   import { cardSfx } from '/js/audio/clasicos.js';
//   cardSfx.play('reparte', { n: 28, step: 0.088 })   una carta tras otra (step: segundos entre ellas)
//   cardSfx.play('roba' | 'cae' | 'baraja' | 'turno' | 'salta' | 'sentido' | 'mas' | 'color' | 'cambio' | 'ultima' | 'campana' | 'bien' | 'casi' | 'pillada' | 'duda' | 'farol' | 'vuelve' | 'ronda')
//
// Sin gesto previo o con los efectos apagados no hace nada, igual que sfx.play().
import { audio } from './engine.js';
import { hz } from './sfx.js';

const tone = (G, t, f, { g = 0.12, d = 0.2, a = 0.004, type = 'sine', to = null, echo = 0 } = {}) => {
  const osc = G.ctx.createOscillator(), vol = G.ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(f, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + a + d * 0.8);
  vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(g, t + a); vol.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  osc.connect(vol); vol.connect(G.sfx);
  if (echo) { const m = G.ctx.createGain(); m.gain.value = echo; vol.connect(m); m.connect(G.sfxReverb); }
  osc.start(t); osc.stop(t + a + d + 0.03);
};
const air = (G, t, { g = 0.05, d = 0.08, a = 0.004, f = 2000, to = null, q = 1 } = {}) => {
  const buffer = audio.noiseBuffer(); if (!buffer) return;
  const src = G.ctx.createBufferSource(), fil = G.ctx.createBiquadFilter(), vol = G.ctx.createGain();
  src.buffer = buffer; src.loop = true; fil.type = 'bandpass'; fil.Q.value = q; fil.frequency.setValueAtTime(f, t);
  if (to) fil.frequency.exponentialRampToValueAtTime(to, t + a + d);
  vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(g, t + a); vol.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  src.connect(fil); fil.connect(vol); vol.connect(G.sfx);
  src.start(t, Math.random() * 1.5); src.stop(t + a + d + 0.03);
};
/** Un naipe que sale rozando los demás · uno que se posa en el tapete. */
const slide = (G, t, g = 0.06) => air(G, t, { g, a: 0.02, d: 0.09, f: 2600, to: 5200, q: 0.7 });
const drop = (G, t, g = 0.2) => { tone(G, t, 190, { g, d: 0.07, a: 0.002, to: 95 }); air(G, t, { g: g * 0.45, d: 0.035, f: 1500, q: 0.6 }); };
const bell = (G, t, f, g = 0.13, d = 0.9) => { tone(G, t, f, { g, d, echo: 0.4 }); tone(G, t, f * 2.76, { g: g * 0.3, d: d * 0.45, a: 0.002 }); tone(G, t, f * 5.4, { g: g * 0.1, d: d * 0.2, a: 0.001 }); };
const notes = (G, t, names, { step = 0.07, g = 0.1, d = 0.25, type = 'triangle', echo = 0.25 } = {}) => names.forEach((n, i) => tone(G, t + i * step, hz(n), { g, d, type, echo }));

const SOUNDS = {
  reparte: (G, t, { n = 7, step = 0.088 }) => { for (let i = 0; i < Math.min(n, 60); i++) slide(G, t + i * step, 0.045); },
  roba: (G, t) => slide(G, t),
  cae: (G, t) => drop(G, t),
  baraja: (G, t) => { for (let i = 0; i < 14; i++) slide(G, t + i * 0.036, 0.05); drop(G, t + 0.56, 0.12); },
  turno: (G, t) => notes(G, t, ['G5', 'C6'], { step: 0.09, g: 0.09 }),
  salta: (G, t) => { tone(G, t, 420, { g: 0.12, d: 0.13, to: 880, type: 'triangle' }); tone(G, t + 0.15, 880, { g: 0.1, d: 0.14, to: 520, type: 'triangle' }); },
  sentido: (G, t) => { air(G, t, { g: 0.09, a: 0.18, d: 0.34, f: 700, to: 3800, q: 1.2 }); notes(G, t + 0.08, ['C5', 'E5', 'G5', 'E5', 'C5'], { step: 0.075, g: 0.06 }); },
  mas: (G, t, { n = 2 }) => { for (let i = 0; i < Math.min(n, 6); i++) { slide(G, t + i * 0.09); tone(G, t + i * 0.09, 330 + i * 70, { g: 0.09, d: 0.12, type: 'triangle' }); } },
  color: (G, t) => notes(G, t, ['C5', 'E5', 'G5', 'C6'], { step: 0.055, g: 0.08, d: 0.4, echo: 0.5 }),
  cambio: (G, t) => { for (let i = 0; i < 8; i++) slide(G, t + i * 0.09, 0.05); notes(G, t + 0.1, ['E5', 'G5', 'A5', 'G5'], { step: 0.16, g: 0.06 }); },
  ultima: (G, t) => { bell(G, t, hz('G5')); bell(G, t + 0.16, hz('C6'), 0.15, 1.2); },
  campana: (G, t) => { for (let i = 0; i < 3; i++) bell(G, t + i * 0.32, hz('C5'), 0.15, 1.1); },
  bien: (G, t) => notes(G, t, ['E5', 'G5', 'C6'], { step: 0.075, g: 0.12, d: 0.32 }),
  casi: (G, t) => { tone(G, t, hz('E5'), { g: 0.08, d: 0.2, type: 'triangle' }); tone(G, t + 0.14, hz('D5'), { g: 0.08, d: 0.3, type: 'triangle' }); },          // dos toques suaves, sin castigo
  pillada: (G, t) => { tone(G, t, 520, { g: 0.12, d: 0.1, to: 1040, type: 'triangle' }); notes(G, t + 0.12, ['C6', 'G5', 'C6'], { step: 0.07, g: 0.08, d: 0.16 }); },
  duda: (G, t) => { tone(G, t, 300, { g: 0.08, d: 0.3, to: 420 }); tone(G, t + 0.28, 340, { g: 0.08, d: 0.4, to: 560, echo: 0.4 }); },
  farol: (G, t) => { air(G, t, { g: 0.07, a: 0.1, d: 0.16, f: 800, to: 4200 }); notes(G, t + 0.2, ['G5', 'B5', 'D6'], { step: 0.06, g: 0.1, d: 0.36, echo: 0.5 }); },
  vuelve: (G, t) => notes(G, t, ['G5', 'E5', 'G5'], { step: 0.09, g: 0.06 }),
  ronda: (G, t) => { notes(G, t, ['C5', 'E5', 'G5', 'C6', 'E6'], { step: 0.09, g: 0.11, d: 0.5, echo: 0.5 }); tone(G, t + 0.36, hz('C4'), { g: 0.14, d: 0.8, type: 'triangle', echo: 0.4 }); },
};
export const cardSfx = {
  names: Object.keys(SOUNDS),
  /** o: lo del sonido más { delay: segundos }. true si se programó. */
  play(name, o = {}) {
    if (!audio.ready || audio.getVolume('sfx') <= 0) return false;
    const G = audio.graph;
    try { SOUNDS[name](G, G.ctx.currentTime + 0.005 + (o.delay ?? 0), o); } catch (e) { console.warn('[clásicos] sonido', name, e); return false; }
    return true;
  },
};
