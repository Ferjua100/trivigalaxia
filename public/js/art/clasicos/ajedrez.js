// Clásicos · EL AJEDREZ: las piezas, el tablero y el rótulo, dibujados en SVG, sin un solo archivo de imagen.
//
//   piezaEl('wK', { title })            una pieza: color 'w' | 'b' y letra K Q R B N P; vale también la letra del tablero ('K' blanca, 'k' negra). title: true («Rey blanco»), un texto, o false (la nombra quien la pone)
//   fondoEl(tema, { flip, coords, letra })  el tablero vacío. coords: true (marco con letras y números), 'dentro' (en la esquina de la casilla: pantallas
//                                       estrechas) o false. letra: su tamaño, sobre 100 de casilla. flip: visto desde las negras
//   TEMAS                               los tres tableros: madera, papel y noche → { id, name }
//   casillaEn(casilla, { flip, coords })  dónde cae una casilla ('e4') dentro del dibujo, en tanto por uno: { x, y, size }
//   rotuloAjedrezEl({ size, title })    «Ajedrez», con las letras de trazo del logotipo y una corona en la jota
//   relojDobleEl({ size }) · coronaEl() dibujos sueltos: el reloj de ajedrez y la corona de coronar
//   PIEZAS · pieceName('bN')            nombres, género y letra española · «Caballo negro»
//
// Lienzo de cada pieza: 100 × 100, apoyada en y = 93. Lo común (los brillos) se dibuja una vez, en una hoja escondida; las piezas se copian.
// Nada depende del color: las blancas son claras con el dibujo oscuro, y las negras, oscuras con el dibujo claro y un filo claro alrededor.
import { el, g, P, C, E, R, add, root, defs, stroke, spark, rng } from '/js/art/core.js';

export const PIEZAS = Object.freeze({
  K: { name: 'rey', letter: 'R', fem: false }, Q: { name: 'dama', letter: 'D', fem: true }, R: { name: 'torre', letter: 'T', fem: true },
  B: { name: 'alfil', letter: 'A', fem: false }, N: { name: 'caballo', letter: 'C', fem: false }, P: { name: 'peón', letter: '', fem: false },
});
/** 'bN' → «Caballo negro» */
const norma = (code) => (code.length === 2 ? code : (code < 'a' ? 'w' : 'b') + code.toUpperCase());
export function pieceName(any) {
  const code = norma(any), p = PIEZAS[code[1]], n = `${p.name} ${code[0] === 'w' ? 'blanc' : 'negr'}${p.fem ? 'a' : 'o'}`;
  return n[0].toUpperCase() + n.slice(1);
}

/** hi, base, lo: el degradado de lado a lado, como una pieza torneada · edge: el contorno · line: el dibujo de dentro · rim: el filo de fuera */
const TONOS = {
  w: { hi: '#FFFFFF', base: '#FFF3DA', lo: '#DDB57C', edge: '#4A2A12', line: '#7A4B22', rim: '#2B1508', rimO: 0.28, shine: '#FFFFFF', shineO: 0.95 },
  b: { hi: '#6A6390', base: '#2E2A4A', lo: '#0F0D1F', edge: '#07060F', line: '#DAD4F6', rim: '#F4F0FF', rimO: 0.85, shine: '#D6D0F2', shineO: 0.6 },
};

/* ───────── la hoja de brillos ───────── */
let hoja = null;
function comun() {
  if (hoja?.isConnected) return hoja;
  const lin = (id, t) => el('linearGradient', { id, x1: 20, y1: 30, x2: 82, y2: 44, gradientUnits: 'userSpaceOnUse' }, [[0.02, t.base], [0.26, t.hi], [0.5, t.base], [1, t.lo]].map(([offset, c]) => el('stop', { offset, 'stop-color': c })));
  hoja = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false', class: 'aj-hoja' }, [el('defs', null, [lin('aj-w', TONOS.w), lin('aj-b', TONOS.b)])]);
  document.body.prepend(hoja);
  return hoja;
}

/* ───────── las formas ─────────
   Cada pieza: `sil`, los trozos de la silueta, de atrás adelante; `ink`, el dibujo de dentro; `shine`, los brillos. */
const PIE = ['M27 82Q50 87 73 82L79 87Q82 93 76 93.500H24Q18 93 21 87Z'];
const ARO = (y, w, h = 6) => `M${50 - w} ${y}Q${50 - w} ${y - h / 2} ${50 - w + h / 2} ${y - h / 2}H${50 + w - h / 2}Q${50 + w} ${y - h / 2} ${50 + w} ${y}Q${50 + w} ${y + h / 2} ${50 + w - h / 2} ${y + h / 2}H${50 - w + h / 2}Q${50 - w} ${y + h / 2} ${50 - w} ${y}Z`;
const BOLA = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const FORMAS = {
  P: {
    sil: ['M43 50Q43 68 29 80Q50 88 71 80Q57 68 57 50Z', ...PIE, BOLA(50, 34, 14.5), ARO(52, 17, 7)],
    ink: ['M30 82.500Q50 88 70 82.500'],
    shine: ['M40 33Q41 26.500 47 24.500', 'M45.500 60Q44 69 38 77'],
  },
  R: {
    sil: ['M35 38Q36 62 29 80Q50 87 71 80Q64 62 65 38Z', ...PIE, 'M26 17Q26 14 29 14H36Q38.500 14 38.500 16.500V21H44V16.500Q44 14 46.500 14H53.500Q56 14 56 16.500V21H61.500V16.500Q61.500 14 64 14H71Q74 14 74 17V31Q74 34 71.500 35.500L66 40H34L28.500 35.500Q26 34 26 31Z'],
    ink: ['M30 82.500Q50 88 70 82.500', 'M35 40H65', 'M36.500 72H63.500'],
    shine: ['M32 20V30', 'M41 47Q41.500 58 39 67'],
  },
  N: {
    sil: ['M33 81C30 69 42 64 46 53.500C40 54 36.500 57 33.500 61.500C30.500 65.500 23.500 65.500 20 61.500C15.500 57 16.500 52 20.500 47.500C26 41 28 33 35 26.500C37.500 24 38.500 21.500 38.500 18.500L38.500 9.500Q38.500 6.500 41.500 8.500L51 16C70 19 81 36 80 55C79.500 66 75 73 71 81Q50 87 33 81Z', ...PIE],
    ink: ['M30 82.500Q50 88 70 82.500', 'M46 53.500Q54.500 49.500 55.500 41', 'M52 25.500Q64 31 67 42.500M60.500 39Q68 47 67.500 58.500M63.500 55.500Q66 65 61 74', 'M20.500 58.500Q25 59.500 28 56.500'],
    dot: [[37.500, 35.500, 3.200], [22.800, 51.800, 1.700]],
    shine: ['M25.500 47.500Q29.500 43.500 31.500 38.500', 'M41.500 72Q45 65 50 60'],
  },
  B: {
    sil: ['M41 58Q42 70 29 80Q50 88 71 80Q58 70 59 58Z', ...PIE, 'M50 16C61 23.500 68.500 34 66.500 45Q65 53.500 57.500 56H42.500Q35 53.500 33.500 45C31.500 34 39 23.500 50 16Z', BOLA(50, 12.500, 5.500), ARO(58, 18, 7)],
    ink: ['M30 82.500Q50 88 70 82.500', 'M59.500 26.500L50.500 41'],
    shine: ['M40 43Q39.500 34 45.500 27', 'M46 66Q44 72 38.500 77.500'],
  },
  Q: {
    sil: ['M38 54Q40 70 28 80Q50 88 72 80Q60 70 62 54Z', ...PIE, 'M33.500 53L20 28.500L32.500 38L35.500 20.500L44.500 36L50 16L55.500 36L64.500 20.500L67.500 38L80 28.500L66.500 53Q50 58 33.500 53Z', BOLA(19.500, 24.500, 5), BOLA(35, 16, 5), BOLA(50, 12, 5.500), BOLA(65, 16, 5), BOLA(80.500, 24.500, 5), ARO(56, 20, 7)],
    ink: ['M30 82.500Q50 88 70 82.500', 'M35.500 48Q50 52.500 64.500 48'],
    shine: ['M27.500 36.500L31.500 43', 'M45 63Q44 71 38 77'],
  },
  K: {
    sil: ['M38 54Q40 70 28 80Q50 88 72 80Q60 70 62 54Z', ...PIE, 'M46 3.500H54V9.500H60.500V17H54V26H46V17H39.500V9.500H46Z', 'M50 24Q56 24 57.500 29.500Q68 23.500 74.500 30.500Q81 38.500 67 53Q50 58 33 53Q19 38.500 25.500 30.500Q32 23.500 42.500 29.500Q44 24 50 24Z', ARO(56, 20, 7)],
    ink: ['M30 82.500Q50 88 70 82.500', 'M43 30Q48 33.500 49 41M57 30Q52 33.500 51 41', 'M35 48.500Q50 53 65 48.500'],
    shine: ['M29.500 36Q31 31.500 35.500 31.500', 'M45 63Q44 71 38 77'],
  },
};
function dibuja(color, letter) {
  const t = TONOS[color], f = FORMAS[letter], s = root('0 0 100 100', { cls: 'aj-pieza' }), fill = `url(#aj-${color})`;
  add(s, [
    E(51, 93.500, 31, 4, '#0B0820', { opacity: 0.3 }),
    g({ opacity: t.rimO }, f.sil.map((d) => P(d, t.rim, stroke(t.rim, color === 'b' ? 7 : 6.6)))),
    f.sil.map((d) => P(d, t.edge, stroke(t.edge, 4.6))),
    f.sil.map((d) => P(d, fill, stroke(t.edge, 1.6))),
    f.ink.map((d) => P(d, null, stroke(t.line, color === 'b' ? 2.6 : 2.8, { opacity: color === 'b' ? 0.92 : 0.85 }))),
    (f.dot ?? []).map(([x, y, r]) => C(x, y, r, color === 'b' ? t.line : t.edge)),
    f.shine.map((d) => P(d, null, stroke(t.shine, 3.4, { opacity: t.shineO }))),
  ]);
  return s;
}
const copias = new Map();
export function piezaEl(any, { title = false } = {}) {
  const code = norma(any);
  comun();
  if (!copias.has(code)) copias.set(code, dibuja(code[0], code[1]));
  const s = copias.get(code).cloneNode(true);
  if (title) { s.removeAttribute('aria-hidden'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', title === true ? pieceName(code) : title); }
  return s;
}

/* ───────── el tablero ───────── */
export const TEMAS = Object.freeze({
  madera: { id: 'madera', name: 'Madera', light: '#F3D7A6', dark: '#B87A42', frame: ['#E9B26C', '#B9743A', '#7D4619'], edge: '#5B3010', ink: '#FFF1D6', line: '#8E5526', grain: ['#C99B5E', '#7F4A20'] },
  papel: { id: 'papel', name: 'Papel', light: '#FFFDF4', dark: '#A9C8DE', frame: ['#FFFFFF', '#F4F0E2', '#D9D2BC'], edge: '#7E8FA6', ink: '#2C4A6B', line: '#5E86A6', grain: null },
  noche: { id: 'noche', name: 'Noche', light: '#B9B4F2', dark: '#5A51B4', frame: ['#4B44A8', '#2B2670', '#17143F'], edge: '#0D0A2B', ink: '#FFE39C', line: '#2B2670', grain: null },
});
const LADO = 100, BORDE = 42;
const COLS = 'abcdefgh';
/** Con letras hay marco ancho; sin ellas (en miniatura), un filo. */
const margen = (coords) => (coords === true ? BORDE : 12);
export function casillaEn(square, { flip = false, coords = true } = {}) {
  const m = margen(coords), all = LADO * 8 + m * 2, c = COLS.indexOf(square[0]), r = Number(square[1]) - 1;
  return { x: (m + (flip ? 7 - c : c) * LADO) / all, y: (m + (flip ? r : 7 - r) * LADO) / all, size: LADO / all };
}
export function fondoEl(theme = 'madera', { flip = false, coords: where = true, letra = 25, title } = {}) {
  const coords = where === true;
  const t = TEMAS[theme], d = defs(), q = rng(`tablero-${theme}`), m = margen(where), all = LADO * 8 + m * 2, s = root(`0 0 ${all} ${all}`, { title, cls: `aj-fondo es-${theme}` });
  const frame = d.lin([[0, t.frame[0]], [0.5, t.frame[1]], [1, t.frame[2]]], 0, 0, 0.35, 1), inside = d.clip(R(m, m, 800, 800, 3));
  const cells = (odd) => { let p = ''; for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) if ((r + c) % 2 === odd) p += `M${m + c * LADO} ${m + r * LADO}h${LADO}v${LADO}h-${LADO}Z`; return p; };
  add(s, [d.el, R(0, 0, all, all, coords ? 30 : 12, t.edge), R(4, 3, all - 8, all - 10, coords ? 27 : 10, frame), coords ? R(6.5, 5.5, all - 13, all - 15, 25, null, { stroke: '#FFFFFF', 'stroke-width': 2, opacity: 0.32 }) : null,
    R(m - 6, m - 6, 812, 812, 7, t.edge), R(m, m, 800, 800, 3, t.light), P(cells(1), t.dark)]);
  if (t.grain) {
    // la veta: cada casilla, la suya, con la dirección cambiada entre claras y oscuras
    let a = '', b = '';
    for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) {
      const x = m + c * LADO, y = m + r * LADO, dark = (r + c) % 2 === 1;
      for (let i = 0; i < 4; i += 1) { const at = 12 + i * 25 + q.r(-7, 7), w = q.r(-6, 6); if (dark) b += `M${x} ${y + at}q25 ${w} 50 0t50 0`; else a += `M${x + at} ${y}q${w} 25 0 50t0 50`; }
    }
    add(s, g({ 'clip-path': inside }, [P(a, null, stroke(t.grain[0], 2, { opacity: 0.32 })), P(b, null, stroke(t.grain[1], 2.2, { opacity: 0.3 }))]));
  } else if (theme === 'papel') {
    // a lápiz: las oscuras, rayadas flojito, y la cuadrícula repasada
    let a = '', b = '';
    for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) if ((r + c) % 2) for (let i = 1; i < 8; i += 1) { const x = m + c * LADO, y = m + r * LADO, k = i * 25; a += `M${x + Math.min(k, 97)} ${y + Math.max(3, k - 97)}L${x + Math.max(3, k - 97)} ${y + Math.min(k, 97)}`; }
    for (let i = 0; i <= 8; i += 1) b += `M${m - 2} ${m + i * LADO + q.r(-1, 1)}q400 ${q.r(-3, 3)} 804 0M${m + i * LADO + q.r(-1, 1)} ${m - 2}q${q.r(-3, 3)} 400 0 804`;
    add(s, [g({ 'clip-path': inside }, [P(a, null, stroke('#7FA9C6', 2.4, { opacity: 0.5 }))]), P(b, null, stroke(t.line, 2.4, { opacity: 0.75 }))]);
  } else {
    let a = '';
    for (let i = 0; i < 70; i += 1) { const x = q.r(m, m + 800), y = q.r(m, m + 800), z = q.r(1, 2.6); a += `M${x.toFixed(1)} ${(y - z * 2).toFixed(1)}L${(x + z * 0.5).toFixed(1)} ${(y - z * 0.5).toFixed(1)}L${(x + z * 2).toFixed(1)} ${y.toFixed(1)}L${(x + z * 0.5).toFixed(1)} ${(y + z * 0.5).toFixed(1)}L${x.toFixed(1)} ${(y + z * 2).toFixed(1)}L${(x - z * 0.5).toFixed(1)} ${(y + z * 0.5).toFixed(1)}L${(x - z * 2).toFixed(1)} ${y.toFixed(1)}L${(x - z * 0.5).toFixed(1)} ${(y - z * 0.5).toFixed(1)}Z`; }
    add(s, P(a, '#FFFFFF', { opacity: 0.32 }));
  }
  add(s, R(m, m, 800, 800, 3, d.lin([['0', '#FFFFFF', 0.12], [0.5, '#FFFFFF', 0], [1, '#000000', 0.1]], 0, 0, 1, 1)));
  if (coords) {
    const say = (text, x, y) => el('text', { x, y, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 600, 'font-size': letra, fill: t.ink }, text);
    for (let i = 0; i < 8; i += 1) {
      const col = COLS[flip ? 7 - i : i], row = String(flip ? i + 1 : 8 - i), at = m + i * LADO + LADO / 2;
      add(s, [say(col, at, all - m / 2 + 1), say(row, m / 2 - 1, at + 1)]);
    }
  } else if (where === 'dentro') {
    for (let i = 0; i < 8; i += 1) {
      const say = (text, x, y, anchor, dark) => el('text', { x, y, 'text-anchor': anchor, 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': letra, fill: dark ? t.light : t.edge }, text);
      add(s, [say(COLS[flip ? 7 - i : i], m + i * LADO + 96, m + 795, 'end', i % 2 === 0), say(String(flip ? i + 1 : 8 - i), m + 5, m + i * LADO + letra * 0.92, 'start', i % 2 === 1)]);
    }
  }
  return s;
}

/* ───────── el rótulo ───────── */
/** Fredoka 700 a 100 px: medidos, para que salga igual aunque la fuente aún no haya cargado. */
const ANCHO = { A: 68.5, j: 28, e: 55.4, d: 60.1, r: 43.2, z: 47.5 };
export const coronaD = 'M-24 13L-29-9L-13 1L0-18L13 1L29-9L24 13Q0 19-24 13Z';
export function rotuloAjedrezEl({ size = null, title = 'Ajedrez' } = {}) {
  const word = [...'Ajedrez'], TILT = [-4, 3, -3, 4, -2, 3, -3], DY = [0, 2, -1, 2, 0, 1, -1], GAP = 7, edge = '#0A3A34', halo = '#5CE0B4', shadow = '#04201D';
  const W = Math.round(word.reduce((n, c) => n + ANCHO[c] + GAP, -GAP) + 56), H = 156, d = defs(), s = root(`0 0 ${W} ${H}`, { size, title, cls: 'aj-rotulo' });
  let x = 28;
  const L = word.map((ch, i) => { const o = { ch, w: ANCHO[ch], at: `translate(${x.toFixed(1)} ${18 + DY[i] * 2}) rotate(${TILT[i]} ${ANCHO[ch] / 2} 60)` }; x += ANCHO[ch] + GAP; return o; });
  const letter = (l, attrs) => el('text', { x: 0, y: 88, 'font-family': 'Fredoka, Nunito, sans-serif', 'font-weight': 700, 'font-size': 100, 'stroke-linejoin': 'round', ...attrs }, l.ch === 'j' ? 'ȷ' : l.ch);
  const crown = (l, color, w) => P(coronaD, color, stroke(color, w, { transform: `translate(${l.w / 2 + 2} 19)` }));
  const layer = (color, w, attrs, extra = '') => g(attrs, L.map((l) => g({ transform: l.at + extra }, [letter(l, { fill: color, stroke: color, 'stroke-width': w }), l.ch === 'j' ? crown(l, color, w * 0.8) : null])));
  add(s, [d.el, layer(shadow, 16, { opacity: 0.55 }, ' translate(0 13)'), layer(halo, 25), layer(edge, 17, null, ' translate(0 7)'), layer(edge, 17)]);
  for (const l of L) {
    const paint = d.lin([[0, '#FFFFFF'], [0.42, '#FFF0C2'], [1, '#FFC766']], 0, 14, 0, 98, true), top = d.clip(R(-20, -20, 200, 68, 0));
    add(s, g({ transform: l.at }, [letter(l, { fill: paint, stroke: paint, 'stroke-width': 3 }), g({ 'clip-path': top }, [letter(l, { fill: '#FFFFFF', opacity: 0.2 })]),
      l.ch === 'j' ? g({ transform: `translate(${l.w / 2 + 2} 19)` }, [P(coronaD, d.lin([[0, '#FFE98A'], [1, '#FFB020']]), stroke('#FFB020', 2)), C(0, 7, 4, '#EE3F5F')]) : null]));
  }
  add(s, [spark(14, 40, 9, '#FFFFFF', stroke(edge, 1.6)), spark(W - 12, H - 40, 8, '#FFE66D', stroke(edge, 1.6))]);
  return s;
}

/* ───────── dibujos sueltos ───────── */
export function coronaEl({ size = null, title } = {}) {
  const d = defs(), s = root('-36 -26 72 50', { size, title });
  return add(s, [d.el, P(coronaD, d.lin([[0, '#FFE98A'], [1, '#FFB020']]), stroke('#8A5200', 4)), C(0, 7, 4, '#EE3F5F')]);
}
/** El reloj de ajedrez: dos esferas y dos pulsadores, uno arriba y otro abajo. */
export function relojDobleEl({ size = null, title } = {}) {
  const d = defs(), s = root('0 0 120 90', { size, title }), edge = '#4A2A12', cara = (x, a, b) => [C(x, 52, 20, '#FFFFFF', stroke(edge, 4)), P(`M${x} 52L${x + a} ${52 + b}M${x} 52V38`, null, stroke('#2B1B4E', 4)), C(x, 52, 2.6, '#EE3F5F')];
  return add(s, [d.el, E(60, 84, 50, 5, '#0B0820', { opacity: 0.3 }), R(24, 8, 22, 18, 5, '#FFD23F', stroke(edge, 4)), R(74, 15, 22, 12, 5, '#FFD23F', stroke(edge, 4)), P('M14 28Q14 22 20 22H100Q106 22 106 28L112 76Q112 82 106 82H14Q8 82 8 76Z', d.lin([[0, '#E9B26C'], [1, '#A8652E']]), stroke(edge, 4)), cara(36, 9, 5), cara(84, -9, 5)]);
}
