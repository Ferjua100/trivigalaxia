// Clásicos · DIBUJA Y ADIVINA · los sonidos: papel, lápiz y campanitas, hechos con WebAudio (docs/DIBUJA.md §14.5). Suaves y cortos; miran el volumen de efectos de la app.
//
//   dibSfx.play(name)       toca · acierto · tiempo · dado · ficha · marco · letras · profe · util
//   dibSfx.on · .set(sí)    De salida, apagado: en clase hay diecinueve a la vez. Se enciende en la mesa, y se recuerda en ese ordenador
// Todo lo que suena, se ve. El lápiz al pintar no suena, ni las letras que escribe otra persona.
import { audio } from '/js/audio/engine.js';
import { hz } from '/js/audio/sfx.js';

const KEY = 'tg:clasicos:dibuja:sonido';
let on = null;                                               // en modo privado, vale para esta partida
const saved = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** Una nota redonda. */
function note(G, name, { t = 0, g = 0.14, d = 0.35 } = {}) {
  const { ctx, out } = G, at = G.t + t, f = hz(name);
  for (const [k, vol, len] of [[1, 1, d], [3, 0.14, d * 0.35]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * k;
    og.gain.setValueAtTime(0.0001, at); og.gain.linearRampToValueAtTime(g * vol, at + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(og).connect(out); o.start(at); o.stop(at + len + 0.02);
  }
}
/** Un golpecito: papel, cartón o la mesa. */
function tap(G, { t = 0, f = 1400, g = 0.2, d = 0.045 } = {}) {
  const { ctx, out } = G, at = G.t + t, n = ctx.createBufferSource(), band = ctx.createBiquadFilter(), ng = ctx.createGain();
  n.buffer = audio.noiseBuffer(); band.type = 'bandpass'; band.frequency.value = f; band.Q.value = 1.2;
  ng.gain.setValueAtTime(g, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + d);
  n.connect(band).connect(ng).connect(out); n.start(at, Math.random() * 0.4); n.stop(at + d + 0.02);
}
const tune = (list, step = 0.1, o = {}) => (G) => list.forEach((n, i) => note(G, n, { t: i * step, ...o }));
const SOUNDS = {
  toca: tune(['G5', 'C6'], 0.11),
  acierto: tune(['C5', 'E5', 'G5', 'C6'], 0.08),
  tiempo: tune(['E5', 'C5'], 0.16, { d: 0.5, g: 0.11 }),
  dado: (G) => [0, 0.07, 0.15, 0.25, 0.38].forEach((t, i) => tap(G, { t, f: 1100 + (i % 2) * 500, g: 0.26 - i * 0.03 })),
  ficha: (G) => tap(G, { f: 700, g: 0.22, d: 0.06 }),
  marco: tune(['C5', 'G5', 'C6', 'E6', 'G6'], 0.09, { d: 0.6 }),
  letras: tune(['A4', 'A4'], 0.14, { d: 0.18 }),
  profe: tune(['G5', 'E5', 'G5'], 0.18, { d: 0.5 }),
  util: (G) => tap(G, { f: 2600, g: 0.05, d: 0.025 }),
};
export const dibSfx = {
  get on() { on ??= saved(); return on; },
  set(yes) { on = Boolean(yes); try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* modo privado */ } },
  play(name) {
    const make = SOUNDS[name];
    if (!make || !dibSfx.on || !audio.ready || audio.getVolume('sfx') <= 0) return;
    try { const { ctx, sfx } = audio.graph; make({ ctx, out: sfx, t: ctx.currentTime + 0.005 }); } catch { /* sin sonido se juega igual */ }
  },
};
