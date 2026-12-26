// Clásicos · AJEDREZ · los sonidos: madera sobre madera, hechos con WebAudio. Suaves y cortos; miran el volumen de efectos de la app.
//
//   chessSfx.play(name, { delay })   coge · mueve · come · enroca · corona · jaque · vuelve · poco · propone · gana · acaba
//   soundOf(move, check)             el que toca a una jugada del motor
//   La pestaña a la vista y el primer toque: lo mismo que cualquier otro sonido (audio/engine.js). Nada suena dos veces a la vez.
import { audio } from '/js/audio/engine.js';
import { hz } from '/js/audio/sfx.js';

/** Un golpe de madera: un soplo de ruido muy corto, filtrado, y un cuerpo grave que se apaga enseguida. */
function knock(G, { t = 0, f = 190, bright = 1900, g = 0.5, d = 0.075 }) {
  const { ctx, out } = G, at = G.t + t;
  const n = ctx.createBufferSource(), band = ctx.createBiquadFilter(), ng = ctx.createGain();
  n.buffer = audio.noiseBuffer(); band.type = 'bandpass'; band.frequency.value = bright; band.Q.value = 1.1;
  ng.gain.setValueAtTime(g * 0.9, at); ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
  n.connect(band).connect(ng).connect(out); n.start(at, Math.random() * 0.4); n.stop(at + 0.05);
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.5, at); o.frequency.exponentialRampToValueAtTime(f, at + 0.03);
  og.gain.setValueAtTime(0.0001, at); og.gain.linearRampToValueAtTime(g, at + 0.003); og.gain.exponentialRampToValueAtTime(0.0001, at + d);
  o.connect(og).connect(out); o.start(at); o.stop(at + d + 0.02);
}
/** Una nota redonda, de marimba. */
function note(G, name, { t = 0, g = 0.16, d = 0.4 }) {
  const { ctx, out } = G, at = G.t + t, f = hz(name);
  for (const [k, vol, len] of [[1, 1, d], [4, 0.18, d * 0.3]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * k;
    og.gain.setValueAtTime(0.0001, at); og.gain.linearRampToValueAtTime(g * vol, at + 0.006); og.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(og).connect(out); o.start(at); o.stop(at + len + 0.02);
  }
}
const tune = (list, o = {}) => (G) => list.forEach((n, i) => note(G, n, { t: i * 0.1, ...o }));
const SOUNDS = {
  coge: (G) => knock(G, { f: 320, bright: 2600, g: 0.16, d: 0.04 }),
  mueve: (G) => knock(G, {}),
  come: (G) => { knock(G, { f: 230, bright: 2500, g: 0.42 }); knock(G, { t: 0.055, f: 150, bright: 1300, g: 0.55, d: 0.1 }); },
  enroca: (G) => { knock(G, {}); knock(G, { t: 0.13, f: 160 }); },
  corona: (G) => { knock(G, {}); tune(['C5', 'E5', 'G5', 'C6'], { g: 0.13 })({ ...G, t: G.t + 0.08 }); },
  jaque: (G) => { knock(G, { g: 0.55 }); note(G, 'E5', { t: 0.07, g: 0.15, d: 0.35 }); note(G, 'A5', { t: 0.17, g: 0.13, d: 0.5 }); },
  vuelve: (G) => { knock(G, { f: 140, bright: 900, g: 0.25 }); },
  poco: tune(['G5', 'E5'], { g: 0.12, d: 0.6 }),
  propone: tune(['D5', 'G5'], { g: 0.12 }),
  gana: tune(['C5', 'E5', 'G5', 'C6', 'E6'], { g: 0.15, d: 0.7 }),
  acaba: tune(['E5', 'G5', 'C5'], { g: 0.13, d: 0.7 }),
};
export const soundOf = (move, check = false) => (check ? 'jaque' : move.promo ? 'corona' : move.castle ? 'enroca' : move.take ? 'come' : 'mueve');
export const chessSfx = {
  play(name, { delay = 0 } = {}) {
    const make = SOUNDS[name];
    if (!make || !audio.ready || audio.getVolume('sfx') <= 0) return;
    const ring = () => { try { const { ctx, sfx } = audio.graph; make({ ctx, out: sfx, t: ctx.currentTime + 0.005 + delay }); } catch { /* sin sonido se juega igual */ } };
    if (document.hidden) ring(); else requestAnimationFrame(() => setTimeout(ring, 0));      // primero se ve la pieza moverse; el sonido, justo después
  },
};
