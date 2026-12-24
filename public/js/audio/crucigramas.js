// TriviGalaxia — sonidos de los crucigramas (docs/CRUCIGRAMAS.md §6.9): fichas de madera, papel, matasellos y la palabra secreta.
// Sintetizados como los de sfx.js, en la misma tonalidad (Do mayor pentatónica) para que casen con ellos y con la música.
//
//   import { cruSfx } from '/js/audio/crucigramas.js';
//   cruSfx.play('ficha', { i: 3 });          // letra puesta: sube un grado por casilla
//   cruSfx.play('fila', { n: 6 });           // fila acertada: una nota por ficha, al paso con que saltan
//   cruSfx.play('secreta', { n: 7 });        // las letras vuelan (una por nota) y el acorde final
//   cruSfx.play('dato' | 'borrar' | 'casi' | 'linterna' | 'llave' | 'escoba' | 'susurro' | 'sello' | 'pagina' | 'ganada')
//
// Sin gesto previo o con los efectos apagados no hace nada, igual que sfx.play().

import { audio } from './engine.js';
import { hz } from './sfx.js';

const GRADOS = [0, 2, 4, 7, 9];
/** Nota n de la pentatónica de Do, desde Do5. */
const nota = (n) => hz('C5') * 2 ** ((Math.floor(n / 5) * 12 + GRADOS[((n % 5) + 5) % 5]) / 12);

function tono(G, t, f, { g = 0.15, d = 0.2, a = 0.004, type = 'sine', hasta = null, eco = 0 } = {}) {
  const osc = G.ctx.createOscillator(), vol = G.ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(f, t);
  if (hasta) osc.frequency.exponentialRampToValueAtTime(hasta, t + a + d * 0.8);
  vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(g, t + a); vol.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  osc.connect(vol); vol.connect(G.sfx);
  if (eco) { const m = G.ctx.createGain(); m.gain.value = eco; vol.connect(m); m.connect(G.sfxReverb); }
  osc.start(t); osc.stop(t + a + d + 0.03);
}
function aire(G, t, { g = 0.05, d = 0.08, a = 0.003, f = 2000, hasta = null, q = 1, filtro = 'bandpass', eco = 0 } = {}) {
  const buffer = audio.noiseBuffer(); if (!buffer) return;
  const src = G.ctx.createBufferSource(), fil = G.ctx.createBiquadFilter(), vol = G.ctx.createGain();
  src.buffer = buffer; src.loop = true; fil.type = filtro; fil.Q.value = q; fil.frequency.setValueAtTime(f, t);
  if (hasta) fil.frequency.exponentialRampToValueAtTime(hasta, t + a + d);
  vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(g, t + a); vol.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  src.connect(fil); fil.connect(vol); vol.connect(G.sfx);
  if (eco) { const m = G.ctx.createGain(); m.gain.value = eco; vol.connect(m); m.connect(G.sfxReverb); }
  src.start(t, Math.random() * 1.5); src.stop(t + a + d + 0.03);
}
/** Ficha de madera que se posa: golpe seco y un cuerpo afinado muy corto. */
function madera(G, t, f, g = 0.16) {
  aire(G, t, { g: g * 0.5, d: 0.018, f: 2600, q: 0.9 });
  tono(G, t, f, { g, d: 0.07, a: 0.002, type: 'triangle' });
  tono(G, t, f * 2.76, { g: g * 0.22, d: 0.03, a: 0.001 });
}
/** Lámina de marimba con brillo. */
function lamina(G, t, f, g = 0.18, d = 0.3, eco = 0.2) {
  tono(G, t, f, { g, d, eco }); tono(G, t, f * 4, { g: g * 0.14, d: d * 0.25, a: 0.002 });
}

const SONIDOS = {
  ficha: (G, t, { i = 0 }) => madera(G, t, nota(-5 + (i % 11)), 0.17),
  borrar: (G, t) => { tono(G, t, 300, { g: 0.12, d: 0.05, hasta: 200, type: 'triangle' }); aire(G, t, { g: 0.03, d: 0.04, f: 1400 }); },
  dato: (G, t) => { aire(G, t, { g: 0.035, a: 0.05, d: 0.12, f: 1800, hasta: 4200, q: 0.7 }); lamina(G, t + 0.1, nota(7), 0.07, 0.4, 0.4); },
  // la escalera acaba siempre en la nota alta: se oye que la fila ha quedado entera
  fila: (G, t, { n = 5 }) => {
    for (let i = 0; i < n; i++) { madera(G, t + i * 0.055, nota(i), 0.13); lamina(G, t + i * 0.055, nota(i), 0.12, 0.22); }
    const fin = t + n * 0.055 + 0.05;
    for (const k of [n, n + 2, n + 5]) lamina(G, fin, nota(k), 0.09, 0.6, 0.45);
  },
  // «casi»: dos toques de madera que bajan, sin nada que suene a castigo
  casi: (G, t) => { madera(G, t, 262, 0.2); madera(G, t + 0.12, 220, 0.18); },
  secreta: (G, t, { n = 6 }) => {
    aire(G, t, { g: 0.05, a: 0.5, d: 0.6, f: 500, hasta: 5200, q: 0.7, eco: 0.4 });
    for (let i = 0; i < n; i++) lamina(G, t + 0.62 + i * 0.11, nota((i % 10) + 1), 0.15, 0.4, 0.35);   // un mensaje tiene hasta 24: la escalera vuelve a empezar
    const fin = t + 0.95 + n * 0.11;
    for (const f of ['C4', 'G4', 'C5', 'E5', 'G5']) tono(G, fin, hz(f), { g: 0.075, d: 1.3, a: 0.012, type: 'triangle', eco: 0.5 });
    tono(G, fin, 140, { g: 0.26, d: 0.2, hasta: 55 });
    for (let i = 0; i < 7; i++) lamina(G, fin + 0.12 + i * 0.06, nota(10 + i), 0.045, 0.5, 0.7);
  },
  linterna: (G, t) => { madera(G, t, 900, 0.1); for (let i = 0; i < 4; i++) lamina(G, t + 0.07 + i * 0.045, nota(8 + i), 0.07, 0.3, 0.5); },
  llave: (G, t) => { for (const x of [0, 0.07, 0.14]) { aire(G, t + x, { g: 0.06, d: 0.02, f: 4200, q: 3 }); tono(G, t + x, 1500 + x * 1800, { g: 0.05, d: 0.03, type: 'triangle' }); } lamina(G, t + 0.24, nota(5), 0.15, 0.3); lamina(G, t + 0.32, nota(9), 0.13, 0.6, 0.4); },
  escoba: (G, t) => { for (const x of [0, 0.17, 0.34]) aire(G, t + x, { g: 0.085, a: 0.05, d: 0.1, f: 1500, hasta: 3600, q: 0.6 }); lamina(G, t + 0.5, nota(7), 0.08, 0.3, 0.3); },
  susurro: (G, t) => { aire(G, t, { g: 0.05, a: 0.18, d: 0.3, f: 2400, hasta: 5200, q: 1.6, eco: 0.5 }); for (let i = 0; i < 4; i++) tono(G, t + 0.18 + i * 0.09, nota([4, 7, 6, 9][i]), { g: 0.07, d: 0.22, a: 0.03, eco: 0.5 }); },
  sello: (G, t) => { tono(G, t, 150, { g: 0.34, d: 0.12, hasta: 60 }); aire(G, t, { g: 0.12, d: 0.05, f: 700, q: 0.6 }); lamina(G, t + 0.12, nota(4), 0.08, 0.5, 0.4); },
  pagina: (G, t) => aire(G, t, { g: 0.05, a: 0.07, d: 0.16, f: 900, hasta: 3800, q: 0.5 }),
  ganada: (G, t) => { tono(G, t, 420, { g: 0.09, d: 0.16, hasta: 1250, type: 'triangle' }); lamina(G, t + 0.16, nota(7), 0.12, 0.25, 0.3); lamina(G, t + 0.24, nota(10), 0.12, 0.6, 0.45); },
};

export const cruSfx = {
  names: Object.keys(SONIDOS),
  /** o: lo del sonido más { delay: segundos }. Devuelve true si se programó. */
  play(name, o = {}) {
    if (!audio.ready || audio.getVolume('sfx') <= 0) return false;
    const G = audio.graph;
    try { SONIDOS[name](G, G.ctx.currentTime + 0.005 + (o.delay ?? 0), o); } catch (e) { console.warn('[crucigramas] sonido', name, e); return false; }
    return true;
  },
};
