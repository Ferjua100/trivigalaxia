// Clásicos · LOS RÓTULOS: «Clásicos» y «La Última Carta», con las letras de trazo del logotipo (contrato: docs/CLASICOS.md §10.7).
//
//   rotuloEl('clasicos' | 'cartas' | 'cartas1', { size, title })     'cartas' va en dos líneas y 'cartas1' en una
//
// Los anchos de letra están medidos y escritos aquí: el rótulo sale igual aunque la fuente aún no haya cargado.
import { el, g, P, C, R, root, defs, stroke, spark } from '/js/art/core.js';
import { COLOR_ART } from './cartas.js';

/** Fredoka 700 a 100 px. */
const WIDTH = { C: 63.1, l: 31.1, á: 55.7, s: 45.7, i: 25.1, c: 50.3, o: 55.8, L: 56.9, a: 55.7, Ú: 67.5, t: 42.9, m: 79.1, r: 43.2, ' ': 26 };
const TONES = { cream: ['#FFFFFF', '#FFF0C2', '#FFC766'], red: ['#FFB3A8', '#FF5A50', '#D31F2F'], yellow: ['#FFF7B8', '#FFD338', '#F59B00'], green: ['#C6FFD2', '#4BD678', '#12924A'], blue: ['#C9E1FF', '#5EA0FF', '#1F5FE0'] };
const TILT = [-4, 3, -3, 4, -2, 3, -3], DY = [0, 2, -1, 2, 0, 1, -1], GAP = 7;
const wide = (text) => [...text].reduce((n, ch) => n + WIDTH[ch] + GAP, -GAP);

const wheel = (edge) => g({ transform: 'scale(.33)' }, [C(0, 0, 64, edge), C(0, 0, 50, '#fff'), ...[['red', -1, -1], ['yellow', 1, -1], ['blue', -1, 1], ['green', 1, 1]].map(([c, x, y]) => P(`M${x * 3} ${y * 3}V${y * 44}A44 44 0 0 ${x * y > 0 ? 0 : 1} ${x * 44} ${y * 3}Z`, COLOR_ART[c].base))]);
const die = (edge) => g({ transform: 'rotate(14)' }, [R(-18, -18, 36, 36, 10, edge), R(-12.5, -12.5, 25, 25, 6, '#FFFFFF'), ...[-5.5, 0, 5.5].map((p) => C(p, p, 3, '#E22B33'))]);

const FOUR = ['red', 'yellow', 'green', 'blue'], VIOLET = { edge: '#2B1B7A', halo: '#7B5CFA', shade: '#120B3E', dot: wheel };
/** El punto de la «i» es un dado en «Clásicos»; el nombre del juego de cartas no tiene ninguna. */
const NAMES = {
  clasicos: { title: 'Clásicos', lines: [{ t: 'Clásicos' }], edge: '#5E1230', halo: '#FF7A6B', shade: '#2A0618', dot: die },
  cartas: { title: 'La Última Carta', lines: [{ t: 'La Última', s: 0.74 }, { t: 'Carta', tones: FOUR }], ...VIOLET },
  cartas1: { title: 'La Última Carta', lines: [{ t: 'La Última Carta' }], ...VIOLET },
};

export function rotuloEl(name, { size = null, title } = {}) {
  const { lines, edge, halo, shade, dot, title: own } = NAMES[name];
  const d = defs(), widths = lines.map((l) => wide(l.t) * (l.s ?? 1)), W = Math.round(Math.max(...widths) + 56), H = Math.round(lines.reduce((n, l) => n + 112 * (l.s ?? 1), 0) + 34);
  const svg = root(`0 0 ${W} ${H}`, { size, title: title ?? own, cls: 'cla-rotulo' }), letters = [];
  let y = 10;
  lines.forEach((l, row) => {
    const k = l.s ?? 1;
    let x = (W - widths[row]) / 2, n = 0;
    [...l.t].forEach((ch, i) => {
      if (ch !== ' ') letters.push({ ch, w: WIDTH[ch], tone: TONES[l.tones ? l.tones[n++ % l.tones.length] : 'cream'], at: `translate(${x.toFixed(1)} ${(y + DY[i % 7] * 2 * k).toFixed(1)}) scale(${k}) rotate(${TILT[i % 7]} ${WIDTH[ch] / 2} 60)` });
      x += (WIDTH[ch] + GAP) * k;
    });
    y += 112 * k;
  });
  const letter = (L, attrs) => el('text', { x: 0, y: 88, 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 100, 'stroke-linejoin': 'round', ...attrs }, L.ch === 'i' ? 'ı' : L.ch);
  const layer = (color, w, attrs, extra = '') => g(attrs, letters.map((L) => g({ transform: L.at + extra }, [letter(L, { fill: color, stroke: color, 'stroke-width': w }), L.ch === 'i' ? C(L.w / 2, 24, w / 2 + 6, color) : null])));
  svg.append(d.el, layer(shade, 16, { opacity: 0.55 }, ' translate(0 13)'), layer(halo, 25), layer(edge, 17, null, ' translate(0 7)'), layer(edge, 17));
  for (const L of letters) {
    const top = d.clip(R(-20, -20, 200, 68, 0)), paint = d.lin([[0, L.tone[0]], [0.42, L.tone[1]], [1, L.tone[2]]], 0, 14, 0, 98, true);
    svg.append(g({ transform: L.at }, [letter(L, { fill: paint, stroke: paint, 'stroke-width': 3 }), g({ 'clip-path': top }, [letter(L, { fill: '#FFFFFF', opacity: 0.2 })])]));
  }
  for (const L of letters) if (L.ch === 'i') svg.append(g({ transform: `${L.at} translate(${L.w / 2} 24)` }, [dot(edge)]));
  svg.append(spark(16, 34, 9, '#FFFFFF', stroke(edge, 1.6)), spark(W - 14, H - 34, 8, '#FFE66D', stroke(edge, 1.6)));
  return svg;
}
