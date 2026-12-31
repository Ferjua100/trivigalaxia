// Planeta Hechizo: ilusiones ópticas. Lo que hay que comparar mide exactamente lo que dice COMPARAR (_magia.mjs) y lleva `data-m`, que se
// quita al optimizar, para que la prueba lo mida en el propio SVG.
import { C, L, chapa, circ, elip, letra, linea, mover, p, polar, poli, rect, P } from './_laboratorio.mjs';
import { lamina } from './_fino.mjs';
import { RAD, camino, fallo, n } from './_trazo.mjs';
import { texto } from './_comun.mjs';
import { ABC, COMPARAR, mayor } from './_magia.mjs';

const NARANJA = '#FB8C3A', AZULADO = '#B9C6EE', ROJO = '#E0263C', AZUL = '#1F63E8';
const m = (i) => ({ 'data-m': ABC[i] });
const FLECHA = 27;

// ---------- Müller-Lyer ----------
/** Una raya de x a x + largo con sus puntas: `dentro` (parece corta), `fuera` (parece larga), `aros`, `igual` (las dos hacia la derecha). */
function raya(i, x, y, largo, puntas, { color = C.tinta, w = 8, ala = FLECHA } = {}) {
  const alas = (px, s) => `M${n(px + s * ala * 0.8)} ${n(y - ala)}L${n(px)} ${n(y)}L${n(px + s * ala * 0.8)} ${n(y + ala)}`, f = x + largo;
  const ex = puntas === 'aros' ? [circ(x - ala * 0.8, y, ala * 0.8, p('#fff', w)), circ(f + ala * 0.8, y, ala * 0.8, p('#fff', w))]
    : L({ dentro: alas(x, 1) + alas(f, -1), fuera: alas(x, -1) + alas(f, 1), igual: alas(x, -1) + alas(f, -1) }[puntas], C.azul, w);
  return [ex, L(`M${n(x)} ${n(y)}H${n(f)}`, color, w, { ...m(i), strokeLinecap: 'butt' })];
}
function muller(q, ms) {
  if (q === 'medio') return [480, 170, [raya(0, 60, 74, 360, 'igual', { w: 9, ala: 38 }), circ(240, 74, 13, p(ROJO, 4))]];
  if (q.startsWith('regla:')) {
    const v = /^regla:(\d+)-(\d+)\+(\d+)-(\d+)$/.exec(q)?.slice(1).map(Number); if (!v || v.some((x) => x > 10) || v[1] <= v[0] || v[3] <= v[2]) fallo('ilusion', `muller-lyer:${q}`, 'cada raya va de un número a otro mayor, del 0 al 10: `regla:2-9+1-8`');
    const x = (c) => 60 + c * 38, guia = (c, y) => L(`M${x(c)} ${y}V214`, C.senal, 3, { strokeDasharray: '2 9' });
    return [500, 290, [guia(v[0], 60), guia(v[1], 60), guia(v[2], 146), guia(v[3], 146), raya(0, x(v[0]), 52, (v[1] - v[0]) * 38, 'dentro'), raya(1, x(v[2]), 140, (v[3] - v[2]) * 38, 'fuera', { ala: 24 }), chapa('A', 26, 52, 19), chapa('B', 26, 140, 19),
      rect(40, 214, 420, 66, p('#FFE08A'), 6), L(Array.from({ length: 11 }, (_, i) => `M${x(i)} 214v20`).join('') + Array.from({ length: 10 }, (_, i) => `M${x(i) + 19} 214v11`).join(''), C.tinta, 4), Array.from({ length: 11 }, (_, i) => letra(i, x(i), 257, 27))]];
  }
  if (q === 'tres:a=c') return [440, 300, [[56, 'dentro', 116], [150, 'fuera', 128], [244, 'aros', 124]].map(([y, t, x], i) => [raya(i, x, y, ms[i], t, { ala: 24 }), chapa(ABC[i], 34, y, 20)])];
  if (q === 'par-1') return [240, 240, [raya(0, 60, 74, 120, 'dentro', { w: 11, ala: 25 }), raya(1, 60, 166, 120, 'fuera', { w: 11, ala: 25 })]];
  if (q === 'par-2') return [240, 240, mover([raya(0, -60, -46, 120, 'dentro', { w: 11, ala: 25 }), raya(1, -60, 46, 120, 'fuera', { w: 11, ala: 25 })], 120, 120, 1, 90)];
  if (q === 'par-3') return [240, 240, [raya(0, 60, 74, 120, 'dentro', { w: 11, ala: 25 }), raya(1, 60, 166, 120, 'aros', { w: 11, ala: 25 })]];
  if (q === 'par-distinto') return [240, 240, [raya(0, 68, 74, ms[0], 'fuera', { w: 11, ala: 25 }), raya(1, 42, 166, ms[1], 'dentro', { w: 11, ala: 25 })]];
  return [440, 220, [raya(0, 112, 62, ms[0], 'dentro'), raya(1, 112, 158, ms[1], 'fuera'), chapa('A', 40, 62, 21), chapa('B', 40, 158, 21)]];
}

// ---------- Bolas ----------
const bola = (i, x, y, r) => circ(x, y, r, { ...p(NARANJA, 0), ...m(i) });
const corona = (x, y, k, d, r, o = { fill: AZULADO }) => Array.from({ length: k }, (_, i) => circ(...polar(x, y, d, (i * 360) / k), r, o));
function ebbinghaus(q, [a, b]) {
  if (q === 'cuadricula:a') {
    const u = 20, W = 25 * u, H = 13 * u, rej = Array.from({ length: 26 }, (_, i) => `M${i * u + 4} 4V${H + 4}`).join('') + Array.from({ length: 14 }, (_, i) => `M4 ${i * u + 4}H${W + 4}`).join('');
    const [xa, xb, y] = [6.5 * u + 4, 19 * u + 4, 6.5 * u + 4];
    return [W + 8, H + 52, [corona(xa, y, 6, 96, 34), corona(xb, y - u / 2, 10, 54, 9), bola(0, xa, y, a), bola(1, xb, y - u / 2, b), L(rej, '#3B4390', 2), chapa('A', xa, H + 30, 18), chapa('B', xb, H + 30, 18)]];
  }
  if (q.startsWith('par')) {
    const cua = (x, y, k, d, s) => Array.from({ length: k }, (_, i) => { const [cx, cy] = polar(x, y, d, (i * 360) / k); return rect(cx - s, cy - s, s * 2, s * 2, { fill: AZULADO }); });
    const [x, y, X, Y] = [80, 80, 178, 178], de = {
      'par-1': [corona(x, y, 5, 54, 22), corona(X, Y, 8, 43, 8)],
      'par-2': [circ(x, y, 66, p('none', 9, AZUL)), circ(X, Y, 40, p('none', 9, AZUL))],
      'par-3': [cua(x, y, 4, 56, 19), cua(X, Y, 8, 46, 7.5)], 'par-distinto': [corona(x, y, 5, 57, 20), corona(X, Y, 8, 37, 8)],
    }[q];
    return [240, 240, [de, bola(0, x, y, a), bola(1, X, Y, b)]];
  }
  return [500, 280, [corona(150, 134, 6, 88, 41), corona(376, 134, 9, 53, 11), bola(0, 150, 134, a), bola(1, 376, 134, b), chapa('A', 26, 30, 20), chapa('B', 468, 30, 20)]];
}

// ---------- Vías que se juntan, vías curvas ----------
function ponzo(q, [a, b]) {
  const izq = (y) => 218 - (y - 14) * 0.52, der = (y) => 262 + (y - 14) * 0.52;
  return [480, 330, [rect(4, 4, 472, 322, { fill: '#DDF3D0' }, 14), poli([[izq(14) - 8, 14], [der(14) + 8, 14], [der(326) + 26, 326], [izq(326) - 26, 326]], { fill: '#EADFCB' }),
    [28, 44, 64, 88, 118, 154, 198, 250, 310].map((y, i) => L(`M${n(izq(y) - 6 - i * 2)} ${y}H${n(der(y) + 6 + i * 2)}`, C.marron, 5 + i * 1.6)),
    L(`M${izq(14)} 14L${n(izq(326))} 326M${der(14)} 14L${n(der(326))} 326`, C.tinta, 13), L(`M${izq(14)} 14L${n(izq(326))} 326M${der(14)} 14L${n(der(326))} 326`, '#AEB6D2', 6),
    [[a, 74, 0], [b, 232, 1]].map(([w, y, i]) => [rect(240 - w / 2 - 2.5, y - 14.500, w + 5, 29, { fill: C.tinta }, 3), rect(240 - w / 2, y - 12, w, 24, { fill: C.amarillo, ...m(i) }), chapa(ABC[i], 44, y, 21)])]];
}
function jastrow(q, [a, b]) {
  const R = 300, G = 78, pieza = (i, cy, g) => {
    const h = g / 2, pt = (r, t) => polar(230, cy, r, t).map(n).join(' '), arco = (r, t0, t1, s) => `${pt(r, t0)}A${r} ${r} 0 0 ${s} ${pt(r, t1)}`;
    return [P(`M${arco(R, -h, h, 1)}L${arco(R - G, h, -h, 0)}Z`, { ...p('#FFDFA6'), ...m(i), 'data-g': g }),
      L(Array.from({ length: 9 }, (_, k) => { const t = -h + (g * (k + 0.5)) / 9; return `M${pt(R - 13, t)}L${pt(R - G + 13, t)}`; }).join(''), C.marron, 11), L(`M${arco(R - 24, -h, h, 1)}M${arco(R - G + 24, -h, h, 1)}`, C.tinta, 9), L(`M${arco(R - 24, -h, h, 1)}M${arco(R - G + 24, -h, h, 1)}`, '#C9CEE2', 4)];
  };
  return [480, 270, [pieza(0, 312, a), pieza(1, 424, b), chapa('A', 440, 66, 21), chapa('B', 440, 200, 21)]];
}
/** Dos paralelogramos pegados; las dos diagonales salen del mismo punto y son iguales porque base grande = base pequeña + 2 × lo que se inclina el lado. */
function sander() {
  const h = 176, s = 78, b = 74, a = b + 2 * s, X = 40 + a, Y = 206;
  const izq = [[X - a, Y], [X - a + s, Y - h], [X + s, Y - h], [X, Y]], der = [[X, Y], [X + s, Y - h], [X + s + b, Y - h], [X + b, Y]];
  return [X + s + b + 30, 232, [poli(izq, p('#FFF0C2')), poli(der, p('#D9F3E1')), linea(X, Y, X - a + s, Y - h, 9, AZUL, { ...m(0), strokeLinecap: 'butt' }), linea(X, Y, X + s + b, Y - h, 9, AZUL, { ...m(1), strokeLinecap: 'butt' }), linea(X, Y, X + s, Y - h, 5)]];
}
function sombrero(q, [v]) {
  const x = 60, y = 18, X = x + v, Y = y + v, c = x + v / 2, fl = (d, a, b, h) => [L(d, h ? AZUL : ROJO, 6), a, b].flat();
  const pv = (px, py, s) => P(`M${px - 11} ${py + s * 20}L${px} ${py}L${px + 11} ${py + s * 20}Z`, p(ROJO, 3, ROJO)), ph = (px, py, s) => P(`M${px + s * 20} ${py - 11}L${px} ${py}L${px + s * 20} ${py + 11}Z`, p(AZUL, 3, AZUL));
  return [386, 320, [P(`M${c - 62} ${Y - 18}C${c - 60} ${y + 90} ${c - 70} ${y + 50} ${c - 74} ${y + 12}Q${c} ${y - 12} ${c + 74} ${y + 12}C${c + 70} ${y + 50} ${c + 60} ${y + 90} ${c + 62} ${Y - 18}Z`, p('#4B3F8F')), P(`M${c - 61} ${Y - 66}Q${c} ${Y - 48} ${c + 61} ${Y - 66}L${c + 62} ${Y - 22}Q${c} ${Y - 4} ${c - 62} ${Y - 22}Z`, p(C.rosa)),
    P(`M${x + 2.5} ${Y - 34}Q${x + 20} ${Y - 14} ${c} ${Y - 14}T${X - 2.5} ${Y - 34}Q${X} ${Y - 2.5} ${c} ${Y - 2.500}T${x + 2.5} ${Y - 34}Z`, p('#4B3F8F')), L(`M${c - 50} ${y + 26}Q${c - 44} ${y + 90} ${c - 40} ${y + 130}`, '#8F82D6', 8),
    fl(`M${X + 38} ${y + 16}V${Y - 16}`, pv(X + 38, y, 1), pv(X + 38, Y, -1)), fl(`M${x + 16} ${Y + 32}H${X - 16}`, ph(x, Y + 32, 1), ph(X, Y + 32, -1), true), P(`M${X + 38} ${y}V${Y}`, { ...p('none', 0), ...m(0) }), P(`M${x} ${Y + 32}H${X}`, { ...p('none', 0), ...m(1) }),
    L(`M${X + 22} ${y}h32M${X + 22} ${Y}h32M${x} ${Y + 16}v32M${X} ${Y + 16}v32`, C.grisOsc, 3)]];
}

// ---------- Rayas que parecen torcidas ----------
function hering() {
  const [cx, cy] = [240, 160], ray = Array.from({ length: 36 }, (_, i) => { const a = i * 5 + 2.5, [x, y] = polar(0, 0, 1, a), k = Math.min(232 / Math.abs(x), 152 / Math.abs(y)); return [-1, 1].map((e) => `M${n(cx + e * x * 24)} ${n(cy + e * y * 24)}L${n(cx + e * x * k)} ${n(cy + e * y * k)}`).join(''); }).join('');
  return [480, 320, [rect(4, 4, 472, 312, p('#fff', 4), 10), L(ray, '#5B63A8', 2.6), linea(10, 104, 470, 104, 9, ROJO, m(0)), linea(10, 216, 470, 216, 9, ROJO, m(1))]];
}
function zollner() {
  const u = [Math.sin(38 * RAD), -Math.cos(38 * RAD)], largo = 158;
  return [500, 300, Array.from({ length: 4 }, (_, i) => {
    const cx = 250 + (i - 1.5) * 96, cy = 150, a = i % 2 ? 0 : 90, [hx, hy] = polar(0, 0, 21, a);
    const rayitas = Array.from({ length: 13 }, (_, k) => { const t = (k - 6) * 24, x = cx + u[0] * t, y = cy + u[1] * t; return `M${n(x - hx)} ${n(y - hy)}L${n(x + hx)} ${n(y + hy)}`; }).join('');
    return [L(rayitas, C.azul, 5.5), linea(cx - u[0] * largo, cy - u[1] * largo, cx + u[0] * largo, cy + u[1] * largo, 8, C.tinta, m(i))];
  })];
}
function poggendorff(q) {
  if (!/^[ab]$/.test(q)) fallo('ilusion', `poggendorff:${q}`, 'la raya buena es la a o la b');
  const buena = 'abc'.indexOf(q), k = 0.7, x0 = 180, x1 = 290, sep = 50, y0 = 240, y1 = y0 - (x1 - x0) * k;
  return [480, 344, [linea(50, y0 + (x0 - 50) * k, x0, y0, 8, C.tinta, { 'data-m': 'entra' }), [0, 1, 2].map((i) => { const y = y1 + (i - buena) * sep, X = 408; return [linea(x1, y, X, y - (X - x1) * k, 8, C.tinta, m(i)), chapa(ABC[i], X + 24, y - (X - x1) * k - 4, 19)]; }), rect(x0, 8, x1 - x0, 328, p('#C9CEE2'))]];
}
function hermann() {
  const s = 58, h = 13, K = 6, F = 5, W = K * (s + h) + h, H = F * (s + h) + h;
  return [W, H, [rect(0, 0, W, H, { fill: '#fff' }), P(Array.from({ length: K * F }, (_, i) => `M${h + (i % K) * (s + h)} ${h + Math.floor(i / K) * (s + h)}h${s}v${s}h-${s}z`).join(''), { fill: '#0B0A1C' })]];
}
function pared() {
  const s = 46, h = 38, g = 4, F = 8, W = 482, x0 = 4, giro = [0, 0.42, 0.84, 0.42], filas = [];
  for (let f = 0; f < F; f++) for (let k = -2; k < 7; k++) { const x = Math.max(x0, x0 + (k * 2 + giro[f % 4]) * s), X = Math.min(W - 4, x0 + (k * 2 + 1 + giro[f % 4]) * s); if (X > x) filas.push(`M${n(x)} ${f * (h + g) + 6}H${n(X)}v${h}H${n(x)}z`); }
  const H = F * (h + g) + 8;
  return [W, H, [rect(4, 4, W - 8, H - 8, { fill: '#fff' }), P(filas.join(''), { fill: '#15132E' }), Array.from({ length: F + 1 }, (_, f) => linea(4, f * (h + g) + 4, W - 4, f * (h + g) + 4, g, '#8C92AE', { ...m(0), strokeLinecap: 'butt' }))]];
}

// ---------- Espirales ----------
const cuerda = (r, k, c1, c2, w, giro = 0) => { // un aro hecho de trozos inclinados, como un cordón retorcido
  const paso = 360 / k, t = (i, desf) => { const a = giro + i * paso, q = [polar(0, 0, r - w, a), polar(0, 0, r - w, a + paso * 0.72), polar(0, 0, r + w, a + paso * (1.28 + desf)), polar(0, 0, r + w, a + paso * (0.56 + desf))]; return camino(q); };
  return [P(Array.from({ length: k }, (_, i) => t(i, 0)).join(''), { fill: c1 }), c2 && P(Array.from({ length: k }, (_, i) => t(i + 0.5, 0)).join(''), { fill: c2 })];
};
function espiral(q) {
  if (q === 'fraser') {
    const c = 170, K = 32, aros = [152, 128, 106.5, 88, 72, 58.5, 47, 37], [px, py] = polar(c, c, 128, 62), aro = (color, w) => P(Array.from({ length: K }, (_, i) => { const a = ((i + (color === '#fff' ? 0.5 : 0)) * 360) / K; return camino([polar(0, 0, 96, a), polar(0, 0, 104, a + 14.5)], false); }).join(''), p('none', w, color));
    return [340, 340, [circ(c, c, 166, { fill: '#99A3D2' }), P(Array.from({ length: 16 }, (_, i) => { const g = i * 22.5, q = (r, a) => polar(c, c, r, a).map(n).join(' '); return `M${q(30, g)}Q${q(96, g + 26)} ${q(166, g + 60)}A166 166 0 0 1 ${q(166, g + 71)}Q${q(96, g + 37)} ${q(30, g + 11)}Z`; }).join(''), { fill: '#C3CAEA' }), mover(aros.map((r, i) => mover([aro('#14122E', 6), aro('#fff', 4.5)], 0, 0, r / 100, i * 5)), c, c), circ(c, c, 22, { fill: '#14122E' }), circ(px, py, 11, p(ROJO, 4, '#FFF27A'))]];
  }
  const aros = [26, 50, 74, 98], c = 120;
  if (q === 'circulos-1') return [240, 240, aros.map((r) => circ(c, c, r, p('none', 11, C.morado)))];
  if (q === 'circulos-2') return [240, 240, aros.map((r, i) => P(Array.from({ length: 6 + i * 6 }, (_, k) => { const a = (k * 360) / (6 + i * 6), [x0, y0] = polar(c, c, r - 8, a), [x1, y1] = polar(c, c, r + 8, a + 900 / r * 1.1); return `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`; }).join(''), p('none', 8, C.azul)))];
  if (q === 'circulos-3') return [240, 240, mover(aros.map((r, i) => [circ(0, 0, r, p('none', 14, '#F6D7A8')), cuerda(r, 8 + i * 7, '#A3572A', null, 7, i * 9)]), c, c)];
  if (q === 'de-verdad') return [240, 240, L(Array.from({ length: 181 }, (_, i) => { const a = i * 7.6, r = 8 + (a / 360) * 25.5; return `${i ? 'L' : 'M'}${polar(c, c, r, a).map(n).join(' ')}`; }).join(''), C.verdeOsc, 11)];
  return fallo('ilusion', `espiral:${q}`, 'hay fraser, circulos-1, circulos-2, circulos-3 y de-verdad');
}

// ---------- Palabras de colores ----------
const TINTA = { rojo: '#E0263C', azul: AZUL, verde: '#159447', negro: '#1B1A2B', naranja: '#F07A13', rosa: '#F0569B', morado: '#7B3FE4', marron: '#8A5226' };
const palabra = (w, t, x, y, k) => texto(w.toUpperCase(), x, y, k, { color: TINTA[t], peso: 700, stroke: TINTA[t] });
function stroop(q) {
  if (q === 'filas') {
    const ks = ['rojo', 'verde', 'azul'], otra = ['azul', 'rojo', 'verde'], xs = [144, 290, 432];
    return [500, 214, [[ks, 56, 'A', '#F4F6FF'], [otra, 158, 'B', '#F4F6FF']].map(([t, y, l, f]) => [rect(4, y - 45, 492, 90, p(f, 3, '#C5CADF'), 16), chapa(l, 42, y, 22), ks.map((w, i) => palabra(w, t[i], xs[i], y, 42))])];
  }
  const ps = q.split(',').map((x) => x.split('=')); if (ps.length !== 4 || ps.flat().some((x) => !TINTA[x]) || ps.some((x) => x.length !== 2)) fallo('ilusion', `stroop:${q}`, `cuatro parejas palabra=tinta con ${Object.keys(TINTA).join(', ')}; o \`filas\``);
  return [500, 230, ps.map(([w, t], i) => { const x = 127 + (i % 2) * 246, y = 60 + Math.floor(i / 2) * 110; return [rect(x - 117, y - 48, 234, 96, p('#F4F6FF', 3, '#C5CADF'), 16), palabra(w, t, x, y, 60)]; })];
}

// ---------- Dos dibujos en uno ----------
function necker() {
  const s = 178, [x, y, d] = [44, 104, 88], q = (a, b) => `M${a} ${b}h${s}v${s}h-${s}z`;
  return [370, 300, [L(`${q(x, y)}${q(x + d, y - d)}M${x} ${y}l${d}-${d}M${x + s} ${y}l${d}-${d}M${x} ${y + s}l${d}-${d}M${x + s} ${y + s}l${d}-${d}`, C.tinta, 7), chapa('A', x + 42, y + s - 40, 22), chapa('B', x + d + s - 42, y - d + 42, 22)]];
}
const patoConejo = () => [440, 330, [
  P('M206 118C176 96 118 76 62 74C34 74 22 92 34 108C60 128 120 134 168 144C124 146 66 152 44 168C28 182 38 202 64 202C112 200 160 192 196 194C206 222 214 236 210 262C208 282 200 300 196 316H356C346 290 346 268 362 246C388 224 400 196 396 172C398 166 406 162 404 154C402 146 392 146 390 138C378 98 340 74 296 76C262 78 230 94 206 118Z', p('#F2D3A0', 7)),
  L('M78 96Q118 98 152 112M80 182Q124 176 160 172', '#C98F4E', 6), L('M232 232q10 22 6 44M330 250q-10 16-8 40M270 262q4 16 0 34', '#C98F4E', 6), circ(290, 146, 17, p('#fff', 6)), circ(290, 146, 8, { fill: C.tinta }), L('M396 172Q382 176 374 170', C.tinta, 6)]];
/** Una cara: los ojos y la boca se pueden dar la vuelta sueltos (`mal`). */
function cara(x, mal, ropa, pelo, l) {
  const s = mal ? -1 : 1, ojo = (dx) => `<g transform="translate(${dx} -8) scale(1 ${s})">${[elip(0, 0, 17, 15, p('#fff', 4)), circ(0, 3, 8, { fill: C.tinta }), P('M-19-3Q0-26 19-3Q0-12-19-3Z', p('#8B5BD6', 4)), L('M-21-24Q0-38 20-26', pelo, 7)].join('')}</g>`;
  return [mover([P('M-70 118Q-60 78 0 78T70 118Z', p(ropa)), P('M-84 6C-92-66-50-96 0-96S92-66 84 6L70 40H-70Z', p(pelo)), circ(-68, 4, 15, p(C.piel)), circ(68, 4, 15, p(C.piel)), P('M-66-22Q-66-62 0-62T66-22V16C66 60 34 84 0 84S-66 60-66 16Z', p(C.piel)), P('M-68-14Q-58-44-34-48Q-14-40 0-48Q14-40 34-48Q58-44 68-14Q74-82 0-82T-68-14Z', p(pelo, 4)), L('M-4 12q-8 14 6 16', C.pielOsc, 6),
    ojo(-28), ojo(28), `<g transform="translate(0 50) scale(1 ${s})">${[P('M-30-9Q0-1 30-9Q24 19 0 19T-30-9Z', p('#A3243B', 4)), P('M-24-5Q0 1 24-5Q22 3 0 4T-24-5Z', { fill: '#fff' }), P('M-14 14Q0 4 14 14Q0 22-14 14Z', { fill: '#FF8FA3' })].join('')}</g>`], x, 128, 1.08, 180), chapa(l, x, 262, 20)];
}

// ---------- Figuras imposibles ----------
/** Cuatro tramos que siempre suben, de 5, 5, 2 y 2 escalones. Al dar la vuelta, el dibujo se cierra porque los 14 escalones suben en la hoja justo lo que bajan los pasos de más. */
export const ESCALERA = [[1, 0, 5], [0, 1, 5], [-1, 0, 2], [0, -1, 2]];
function escalera() {
  const c = 40, s = 24, total = ESCALERA.reduce((a, t) => a + t[2], 0), h = (6 * s) / total, base = 46, tr = []; let [x, y, z] = [0, 0, 0];
  for (const [dx, dy, k] of ESCALERA) for (let i = 0; i < k; i++) { tr.push([x, y, z, dx, dy, i === (k > 2 ? 2 : 1)]); x += dx; y += dy; z++; }
  const ox = 124, oy = 26, q = (a, b, e) => [ox + (a - b) * c, oy + (a + b) * s - e * h];
  const col = tr.map(([a, b, e, dx, dy, fl]) => { const [t0, t1, t2, t3] = [q(a, b, e), q(a + 1, b, e), q(a + 1, b + 1, e), q(a, b + 1, e)], bj = ([u, v]) => [u, v + base];
    return { f: a + b, d: [poli([t3, t2, bj(t2), bj(t3)], p('#B79BE8', 4)), poli([t2, t1, bj(t1), bj(t2)], p('#7F63C4', 4)), poli([t0, t1, t2, t3], p('#FFF3CF', 4)), fl ? P(camino([[-0.26, -0.24], [0.3, 0], [-0.26, 0.24], [-0.12, 0]].map(([u, v]) => q(a + 0.5 + u * dx - v * dy, b + 0.5 + u * dy + v * dx, e))), p(ROJO, 2, ROJO)) : ''] }; });
  return { total, h, s, node: [368, 262, col.sort((a, b) => a.f - b.f).map((v) => v.d)] };
}
function tridente() {
  const R = 440, d = 58, w = 46, e = [62, 142, 222].map((y) => elip(52, y, 15, 24, p('#FFD98A')));
  const X = R - d, I = X - w;
  return [470, 300, [P(`M${I} 166H${X}V246H${I}Z`, { fill: '#fff' }), P(`M${X} 86L${R} 38V198L${X} 246Z`, { fill: '#CDB8FF' }),
    L(`M52 38H${R}V198L${X} 246H52M52 86H${X}V246M${X} 86L${R} 38M52 118H${I}V198H52M52 166H${I}`), e]];
}
function marco(imposible) {
  const S = 208, t = 27, c = 120, o = c - S / 2;
  if (!imposible) { // un marco de madera corriente, con sus esquinas a inglete y su grosor
    const g = 46, k = 13, y0 = o - 4, x0 = o - 4, W = S - 4, [X, Y] = [x0 + W, y0 + W], [i0, j0, i1, j1] = [x0 + g, y0 + g, X - g, Y - g];
    return [240, 240, [poli([[X, y0], [X + k, y0 + k], [X + k, Y + k], [x0 + k, Y + k], [x0, Y], [X, Y]], p('#8A5226')), linea(X, Y, X + k, Y + k), P(`${camino([[x0, y0], [X, y0], [X, Y], [x0, Y]])}${camino([[i0, j0], [i0, j1], [i1, j1], [i1, j0]])}`, { ...p('#E8B878'), fillRule: 'evenodd' }), poli([[i0, j0], [i1, j0], [i1, j0 + k], [i0 + k, j0 + k], [i0 + k, j1], [i0, j1]], p('#B9773B', 4)), linea(x0, y0, i0, j0, 4), linea(X, y0, i1, j0, 4), linea(x0, Y, i0, j1, 4), linea(X, Y, i1, j1, 4)]];
  }
  // cuatro listones iguales: cada uno pasa por delante del siguiente y por detrás del anterior
  const a = S / 2, L1 = [[-a + t, a], [a - 12, a], [a, a - 12], [a, a - t], [a - t, a - t], [a - t, -a + 2 * t], [a - 2 * t, -a + 2 * t], [a - 2 * t, a - 2 * t], [-a + 2 * t, a - 2 * t], [-a + 2 * t, a - t]];
  return { a, t, L1, c };
}
/** El marco imposible: cuatro escuadras iguales, cada una girada un cuarto de vuelta, que se muerden la cola. */
function marcoImposible() {
  const a = 104, t = 28, c = 120, pieza = [[-a + t, a], [a - 11, a], [a, a - 11], [a, a - t + 0], [a - t, a - t], [a - t, a - t], [a - t, -a + 2 * t], [a - 2 * t, -a + 2 * t], [a - 2 * t, a - t], [-a + t, a - t]];
  return [240, 240, [0, 90, 180, 270].map((g, i) => mover(poli(pieza, p(['#E8B878', '#B9773B', '#F6DDB2', '#8F5528'][i])), c, c, 1, g))];
}

const OTRAS = { hering, zollner, hermann, pared, 'cubo-necker': necker, 'pato-conejo': patoConejo, escalera: () => escalera().node, tridente, 'imposible:marco': marcoImposible, 'posible:marco': () => marco(false),
  'cara-del-reves:a': () => [440, 290, [cara(112, true, C.verde, '#6B3E1F', 'A'), cara(328, false, C.azul, '#D98A2B', 'B')]], 'cara-del-reves:b': () => [440, 290, [cara(112, false, C.verde, '#6B3E1F', 'A'), cara(328, true, C.azul, '#D98A2B', 'B')]] };
const DE_MEDIR = { 'muller-lyer': muller, ebbinghaus, ponzo, jastrow, sander, sombrero, delboeuf: (q, [a, b]) => [480, 236, [circ(140, 118, 106, p('none', 6, AZUL)), circ(368, 118, 58, p('none', 6, AZUL)), circ(140, 118, a, { ...p('#3A2F7A', 0), ...m(0) }), circ(368, 118, b, { ...p('#3A2F7A', 0), ...m(1) }), chapa('A', 26, 30, 20), chapa('B', 452, 30, 20)]] };

/** [ancho, alto, dibujo, lo que miden, nombre] */
function hacer(q) {
  if (OTRAS[q]) return OTRAS[q]();
  const [k, ...r] = q.split(':'), resto = r.join(':');
  if (COMPARAR[q]) return DE_MEDIR[k](resto, COMPARAR[q]);
  if (k === 'muller-lyer' && (resto === 'medio' || resto.startsWith('regla:'))) return muller(resto);
  if (k === 'poggendorff') return poggendorff(resto);
  if (k === 'espiral') return espiral(resto);
  if (k === 'stroop') return stroop(resto);
  return fallo('ilusion', q, `hay ${[...Object.keys(COMPARAR), ...Object.keys(OTRAS)].join(', ')}, poggendorff:a|b, espiral:…, stroop:… y muller-lyer:medio|regla:…`);
}
const NOMBRES = { 'muller-lyer': 'Rayas con puntas', ebbinghaus: 'Bolas naranjas rodeadas de otras', delboeuf: 'Círculos oscuros dentro de un aro', ponzo: 'Dos barras en una vía de tren', jastrow: 'Dos vías curvas de juguete', sander: 'Paralelogramos con una raya azul de esquina a esquina', sombrero: 'Sombrero de copa con dos flechas', hering: 'Rayas rojas sobre un abanico de líneas', zollner: 'Rayas largas con rayitas', poggendorff: 'Una raya que pasa por detrás de un cartón', hermann: 'Cuadrados negros con calles blancas', pared: 'Pared de ladrillos blancos y negros', espiral: 'Aros o espiral', stroop: 'Palabras de colores', 'cubo-necker': 'Cubo de rayas', 'pato-conejo': 'Pato o conejo', 'cara-del-reves': 'Dos caras boca abajo', escalera: 'Escalera que se cierra', tridente: 'Tridente imposible', imposible: 'Marco imposible', posible: 'Marco normal' };

export const familias = [{
  id: 'ilusion',
  help: 'Ilusiones ópticas. De comparar, con las medidas exactas en `_magia.mjs`: `:igual` = miden lo mismo; `:a` o `:b` = esa es mayor (un 18 % o más). También `ilusion:muller-lyer:regla:2-9+1-8` (dos rayas sobre una regla), `ilusion:stroop:rojo=azul,…` (cuatro palabras y su tinta), `ilusion:poggendorff:b` (con cuál sigue la raya) y `ilusion:cara-del-reves:b` (cuál tiene los ojos y la boca al revés).',
  list: () => [...Object.keys(COMPARAR), 'muller-lyer:medio', 'muller-lyer:regla:2-9+1-8', ...Object.keys(OTRAS), 'poggendorff:a', 'poggendorff:b', 'espiral:fraser', 'espiral:de-verdad', 'espiral:circulos-1', 'espiral:circulos-2', 'espiral:circulos-3', 'stroop:filas', 'stroop:rojo=azul,verde=verde,azul=rojo,negro=verde'],
  names: (q) => NOMBRES[q.split(':')[0]],
  respuesta: (q) => (COMPARAR[q] ? mayor(COMPARAR[q]) : undefined),
  render(q) { const [w, h, cuerpo] = hacer(q); return lamina(w, h, cuerpo); },
}];
