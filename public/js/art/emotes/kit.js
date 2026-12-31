// TriviGalaxia · Arte — caja de dibujo de los EMOTES (docs/EMOTES.md §10, §11 y §13).
// Lienzo: 260 × 260; dentro, un <g> corrido 10 a la derecha para usar las medidas de los guías tal cual.
// Reglas que hacen que se vea igual en Safari (las vigila tests/unit/emotes-dibujos.test.js):
//   · solo se animan transform y opacity, y stroke-dashoffset en los chorros; nada de filter, mask, mix-blend, d, offset-path ni <use> animado
//   · todo lo que gira o crece está dibujado en (0,0) dentro de un <g transform="translate(…)">, o lleva su transform-origin en px
//   · un mismo nodo no lleva a la vez atributo transform y transform de CSS; las letras son trazos, no tipografía
//   · sin animación, el CSS ya deja la postura clave: es la versión quieta y el dibujo de la rueda
import { el, g, P, C, E, R, f, add, stroke, root, defs, starD, spark, sparkD, mix, lum, tint, shade } from '../core.js';
import { guideEl, loadGuide } from '../guias/index.js';
export { el, g, P, C, E, R, f, add, stroke, defs, starD, spark, sparkD, mix, lum, tint, shade };
export const NOCHE = '#232B63', ORO = '#FFE66D', ORO_B = '#C98A00', AGUA = '#58C7FF', AGUA_B = '#1B6FC2', AGUA_L = '#D6F3FF';
export const PAPELES = ['#FFD166', '#EF476F', '#4CC9F0', '#B79CFF', '#80ED99', '#FF9ECD', '#FF9F43'];

/** Variables de CSS en un nodo. */
export const vars = (n, o) => { for (const k in o) n.style.setProperty(k, o[k]); return n; };
/** Pieza dibujada en (0,0) y puesta en su sitio: el de fuera coloca, el de dentro (con la clase) se mueve. */
export const en = (x, y, cls, kids, { s = 1, r = 0, ...v } = {}) => g({ transform: `translate(${f(x)} ${f(y)})${r ? ` rotate(${r})` : ''}${s !== 1 ? ` scale(${s})` : ''}` }, [vars(g({ class: cls }, kids), v)]);
export const sombra = (x = 120, rx = 48, y = 243, cls = 'e-sombra') => en(x, y, cls, [E(0, 0, rx, 7, '#0B1030', { opacity: 0.22 })]);
/** Trazo de color con contorno: letras, rayas de golpe, notas. */
export const rotulo = (d, color = '#FFFFFF', w = 6, borde = NOCHE) => [P(d, null, stroke(borde, w + 6)), P(d, null, stroke(color, w))];
export const estrella = (r = 12, color = ORO, borde = ORO_B) => P(starD(0, 0, r, r * 0.5), color, stroke(borde, Math.max(1.8, r * 0.2)));
export const gota = (s = 1, color = AGUA) => g({ transform: `scale(${s})` }, [P('M0-11C5-3 8 1 8 5.500A8 8 0 0 1-8 5.500C-8 1-5-3 0-11Z', color, stroke(AGUA_B, 2.4)), P('M-3.500 5Q-3.500 8.500-.5 9.500', null, stroke('#FFFFFF', 2))]);
export const nube = (r = 16, color = '#F3F2FB', borde = '#8D88B8') => g({ transform: `scale(${f(r / 10)})` }, [P('M-13 7C-20 6-20-4-12-4C-12-13 0-15 4-8C11-12 19-5 14 1C18 7 11 11 6 8C1 13-8 13-13 7Z', color, stroke(borde, 2.4)), P('M-8-3Q-5-7.500 0-6', null, stroke('#FFFFFF', 2.4))]);
export const corazon = (s = 1, color = '#FF5D8F', borde = '#A81E55') => g({ transform: `scale(${s})` }, [P('M0 15C-9 7-17 1-17-8C-17-16-11-20-6-19C-3-18.500-1-16 0-13C1-16 3-18.500 6-19C11-20 17-16 17-8C17 1 9 7 0 15Z', color, stroke(borde, 3.2)), P('M-11-8Q-11-13-7-14', null, stroke('#FFFFFF', 3, { opacity: 0.85 }))]);
export const nota = (color = ORO, doble = false) => (doble
  ? [P('M-9 12V-12L11-16V8', null, stroke(NOCHE, 9)), E(-13, 13, 6.5, 5, color, stroke(NOCHE, 3)), E(7, 9, 6.5, 5, color, stroke(NOCHE, 3)), P('M-9 12V-12L11-16V8', null, stroke(color, 3.6)), P('M-9-9L11-13', null, stroke(color, 6))]
  : [P('M0 12V-14Q8-12 10-4', null, stroke(NOCHE, 9)), E(-5, 13, 7, 5.4, color, stroke(NOCHE, 3)), P('M0 12V-14Q8-12 10-4', null, stroke(color, 3.8))]);
export const zeta = (s = 1) => g({ transform: `scale(${s})` }, rotulo('M-6-7H6L-6 7H6', '#FFFFFF', 3.2));
/** Mano grande abierta, la palma en (0,0) y los dedos hacia arriba. */
export const manaza = (color, borde, luz, palma) => { const d = 'M-9 0L-19-21M-3-2L-6-29M5-2L8-28M10 2L20-19M9 9L26 2'; return [P(d, null, stroke(borde, 19)), C(0, 3, 19, borde), P(d, null, stroke(color, 12.4)), C(0, 3, 15.8, color), palma && P('M0 10C-6 5-9 2-9-3C-9-7-5-9-2-7L0-5L2-7C5-9 9-7 9-3C9 2 6 5 0 10Z', palma), P('M-18-20L-14-11M-6-28L-5-18', null, stroke(luz, 2.8, { opacity: 0.85 }))]; };
export const brazo = (dd, color, borde, luz, w = 15.5) => [P(dd, null, stroke(borde, w + 6)), P(dd, null, stroke(color, w)), P(dd, null, stroke(luz, w * 0.23, { opacity: 0.6, transform: 'translate(-2 -3)' }))];
/** Ojito de la casa para los personajes que no son guías. */
export const ojito = (x, y, rx = 6, ry = 7.500) => g(null, [E(x, y, rx, ry, NOCHE), C(x - rx * 0.3, y - ry * 0.38, rx * 0.38, '#FFFFFF'), C(x + rx * 0.35, y + ry * 0.4, rx * 0.18, '#FFFFFF')]);
export const mofletes = (x, y, dx, r = 6, color = '#FF8FB1') => g({ fill: color, opacity: 0.65 }, [E(x - dx, y, r * 1.3, r * 0.9), E(x + dx, y, r * 1.3, r * 0.9)]);
export const JA = 'M9-11V4Q9 11 2 11Q-4 11-5 5M15 11L22-11L29 11M18 4H26';

/* ── personajes: el dibujo de verdad de cada guía, con solo las piezas que hacen falta ── */
const CARA = { happy: ['eyes-happy', 'm-open'], cheer: ['eyes-happy', 'm-open'], celebrate: ['eyes-happy', 'm-open'], wave: ['m-open'], think: ['m-think', 'brow-think'], 'sad-soft': ['m-soft', 'brow-soft'], surprised: ['m-o', 'brow-wow'], sleep: ['eyes-sleep', 'm-o'], idle: [], point: [] };
/**
 * Un guía en un estado, sin las piezas apagadas ni los efectos: así pesa la mitad y el CSS de cada emote lo mueve a su aire.
 *   quita / pon: piezas de menos y de más por su clase («eyes-open», «brow-soft»).
 */
export async function guia(id, mood = 'idle', { cls = '', quita = [], pon = [] } = {}) {
  if (!await loadGuide(id)) throw new Error(`no ha llegado el dibujo de ${id}`);      // mejor el emoji de siempre que un emote sin protagonista
  const svg = guideEl({ guide: id, mood }), kids = [...svg.children], caja = g({ class: `p p-${id} ${cls}`.trim() }, kids);
  const fuera = (sel) => caja.querySelectorAll(sel).forEach((n) => n.remove());
  fuera('.lm-shadow, .lm-trail, .lm-aura, .lm-fx, .gu-gorro, .gu-cuello');
  const on = new Set([...CARA[mood], ...pon].map((x) => `lm-${x}`).filter((x) => !quita.includes(x.slice(3))));
  for (const n of [...caja.querySelectorAll('.lm-alt, .gu-fijo')]) {
    const c = [...n.classList], ens = c.filter((x) => x.startsWith('gu-en-')), nos = c.filter((x) => x.startsWith('gu-no-'));
    const ve = nos.length ? !nos.includes(`gu-no-${mood}`) : ens.length ? ens.includes(`gu-en-${mood}`) : c.some((x) => on.has(x));
    if (!ve) { n.remove(); continue; }
    n.removeAttribute('opacity'); n.classList.remove('lm-alt', 'gu-fijo', ...ens, ...nos);
  }
  if (CARA[mood].some((x) => x.startsWith('eyes-')) || on.has('lm-eyes-happy') || on.has('lm-eyes-sleep')) fuera('.lm-eyes-open');
  if (CARA[mood].some((x) => x.startsWith('m-')) || quita.includes('m-smile')) fuera('.lm-m-smile');
  for (const q of quita) fuera(`.lm-${q}, .${q}`);
  return caja;
}
/** Todo un dibujo pasado a piedra: cada color, a su gris. */
export function aPiedra(nodo) {
  const gris = (c) => mix('#3E4560', '#EEF1F8', Math.pow(lum(c), 0.85));
  for (const n of [nodo, ...nodo.querySelectorAll('*')]) for (const a of ['fill', 'stroke', 'stop-color']) { const v = n.getAttribute(a); if (v?.startsWith('#')) n.setAttribute(a, gris(v)); }
  return nodo;
}
/** Quita los degradados y recortes que ya no usa nadie, y las clases que no mueve nadie no molestan. */
function poda(svg) {
  for (let otra = true; otra;) {
    otra = false; const txt = svg.outerHTML;
    for (const n of svg.querySelectorAll('defs > [id]')) if (!txt.includes(`#${n.id})`) && !txt.includes(`"#${n.id}"`)) { n.remove(); otra = true; }
    for (const n of svg.querySelectorAll('g:empty, defs:empty')) { n.remove(); otra = true; }
  }
  return svg;
}
export function lienzo(id, d, kids, title) {
  const s = root('0 0 260 260', { title, cls: `em em--${id}` });
  add(s, [d.el, g({ transform: 'translate(10 0)' }, kids)]);
  return poda(s);
}
/** Lluvia de papelitos: salen de (x,y), suben y caen. */
export function confeti(n, x, y, { alto = 150, ancho = 125, semilla = 7 } = {}) {
  let q = semilla; const azar = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) azar();
  return Array.from({ length: n }, (_, i) => {
    const c = PAPELES[i % 7], t = i % 5, lado = (i / (n - 1) - 0.5) * 2, dx = lado * ancho + (azar() - 0.5) * 30, dy = -alto * (0.35 + azar() * 0.65) * (1 - Math.abs(lado) * 0.25);
    const dib = t === 0 ? C(0, 0, 5, c) : t === 1 ? R(-7, -4, 14, 8, 2, c) : t === 2 ? P('M0-7L6.500 5H-6.500Z', c) : t === 3 ? P(starD(0, 0, 7.5, 3.6), c) : P('M-12 0Q-8-7-4 0T4 0T12 0', null, stroke(c, 3.4));
    return en(x, y, 'e-papel', dib, { '--dx': `${f(dx)}px`, '--dy': `${f(dy)}px`, '--fy': `${f(dy + 90 + azar() * 90)}px`, '--g': `${f(azar() * 700 - 350)}deg`, '--r': `${f(-azar() * 0.35)}s` });
  });
}
