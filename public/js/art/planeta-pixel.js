// TriviGalaxia · Arte — Planeta Píxel y su guardián.
// Un mundo hecho de losetas, con el borde en escalones, mares y tierras a cuadritos, y cuatro losetas que flotan junto al hueco del que salieron. Arriba pasea la
// gota con botas de los dibujos del planeta. Su guardián es el Mosaico: una cabezota de losetas por colores, cejas de dos fichas y una coleta que es un cable enchufado.
// Si le das, se le sueltan; si le ganas, se desmonta y se vuelve a montar en pequeño, ya de buenas.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego. Ni es verde ni tiene la boca hacia abajo, y nada recuerda a una consola ni a un personaje.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withTiles = (pack) => pack.id === 'videojuegos';
const SUN = '#FFC845', LILAC = '#B18CFF', ORANGE = '#FF9152', DK = '#1E1A4D', GROUT = '#3C349C';

/** Cuadrado de esquinas redondas, como trozo de camino. */
const sq = (x, y, s, r) => `M${f(x + r)} ${f(y)}h${f(s - 2 * r)}q${r} 0 ${r} ${r}v${f(s - 2 * r)}q0 ${r}-${r} ${r}h${f(2 * r - s)}q-${r} 0-${r}-${r}v${f(2 * r - s)}q0-${r} ${r}-${r}Z`;
/** Loseta suelta centrada en (0, 0), con su brillo en la esquina. */
const tile = (s, color, w = 2.4) => [P(sq(-s / 2, -s / 2, s, f(s * 0.2)), color, stroke(ink(color, 0.45), w)), P(`M${f(-s * 0.24)} ${f(s * 0.02)}V${f(-s * 0.24)}H${f(s * 0.04)}`, null, stroke('#FFFFFF', f(s * 0.13), { opacity: 0.85 }))];
const at = (x, y, rot, kids, k = 1) => g({ transform: `translate(${f(x)} ${f(y)}) rotate(${rot})${k === 1 ? '' : ` scale(${k})`}` }, kids);

// El mundo, a cuadros: . mar  a, r, s tierras  o hueco (falta la loseta)
const WORLD = [
  '.....aaa......', '....aaaaa..r..', '..o.aaasa.rrr.', '.rr..aaa...rr.', '.rrr..a......o', 'rrrr....aa....', '.rr....aaaaa..',
  '......aaasaaa.', '.......aaaaa..', '.ss.....aaa...', '.sss.....a..r.', 'o.ss.......rr.', '...s...rr.....', '.......rrr.o..',
];
const HALF = [4, 5, 6, 7, 7, 7, 7];      // losetas a cada lado del centro, por fila: el círculo en escalones

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function tilePlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim }) {
  const s = r / 7, sea = locked ? tint(c0, 0.12) : mix(c0, '#8B84FF', 0.86), edge = locked ? ink(c0, 0.4) : mix(c0, '#4A42B8', 0.45), sun = locked ? tint(c2, 0.2) : SUN;
  const half = (j) => HALF[j < 7 ? j : 13 - j], paths = { '.': '', a: '', r: '', s: '', o: '' }, shine = [];
  WORLD.forEach((row, j) => [...row].forEach((ch, i) => {
    if (Math.abs(i - 6.5) > half(j)) return;
    const x = cx + (i - 7) * s, y = cy + (j - 7) * s;
    paths[ch] += sq(x + 0.45, y + 0.45, s - 0.9, 1.5);
    if (ch !== '.' && ch !== 'o') shine.push(`M${f(x + 2)} ${f(y + 4)}v-2h2`);
  }));
  // el contorno: se recorre la escalera por la derecha y se vuelve por la izquierda
  const right = Array.from({ length: 14 }, (_, j) => `L${f(cx + half(j) * s)} ${f(cy + (j - 7) * s)}V${f(cy + (j - 6) * s)}`).join('');
  const left = Array.from({ length: 14 }, (_, k) => 13 - k).map((j) => `L${f(cx - half(j) * s)} ${f(cy + (j - 6) * s)}V${f(cy + (j - 7) * s)}`).join('');
  const outline = `M${f(cx - 4 * s)} ${f(cy - r)}${right}${left}Z`, op = locked ? 0.75 : 1;
  const d = defs(), fade = d.rad([[0, '#FFFFFF', locked ? 0.1 : 0.34], [0.42, '#FFFFFF', 0], [0.66, edge, 0], [1, edge, locked ? 0.5 : 0.5]], 0.32, 0.28, 0.86);
  const ball = [
    d.el, P(outline, edge, { stroke: edge, 'stroke-width': 4.6, 'stroke-linejoin': 'round' }), g({ opacity: op }, [
      P(paths['.'], sea), P(paths.a, c1), P(paths.r, c2), P(paths.s, sun), P(shine.join(''), null, stroke('#FFFFFF', 1.3, { opacity: locked ? 0.25 : 0.7 })),
    ]), P(paths.o, mix(edge, '#000000', 0.25)), P(outline, fade),
  ];
  // cuatro losetas que flotan, cada una cerca de su hueco y de un color
  const loose = [[cx - r - 17, cy - r + 7, 15, c1, -14, [cx - 4.6 * s, cy - 4.6 * s]], [cx + r + 20, cy - 23, 13, sun, 16, [cx + 7 * s, cy - 2.6 * s]], [cx - r - 20, cy + 40, 13, c2, 12, [cx - 6.4 * s, cy + 4.6 * s]], [cx + r + 1, cy + r + 1, 16, locked ? tint(c1, 0.2) : LILAC, -10, [cx + 4.7 * s, cy + 6.5 * s]]]
    .map(([x, y, k, c, a, [hx, hy]], i) => [P(`M${f(x + (hx - x) * 0.42)} ${f(y + (hy - y) * 0.42)}L${f(x + (hx - x) * 0.82)} ${f(y + (hy - y) * 0.82)}`, null, { ...stroke('#FFFFFF', 2, { opacity: locked ? 0.2 : 0.75 }), 'stroke-dasharray': '0.1 5' }), g({ class: anim ? `tga-float tga-d${i + 2}` : null }, [at(x, y, a, tile(k, c))])]);
  // la gota con botas, de paseo por lo alto
  const top = cy - r - 2, skin = locked ? tint(c1, 0.15) : c1, boot = locked ? c0 : SUN;
  const drop = g({ class: anim ? 'tga-wob' : null }, [at(cx + 8, top, 0, [
    P('M-5-8V-2M5-8V-2', null, stroke(edge, 7)), P('M-9-1.500H-4.500M4.500-1.500H9', null, stroke(edge, 7.4)), P('M-5-8V-3M5-8V-3', null, stroke(skin, 3)), P('M-8.500-1.700H-4.500M4.500-1.700H8.500', null, stroke(boot, 3.8)),
    P('M0-36C4-29 12-24 12-16C12-9 7-6 0-6S-12-9-12-16C-12-24-4-29 0-36Z', skin, stroke(edge, 2.6)), P('M-11.500-20Q0-25 11.500-20L12.400-16Q0-20.500-12.400-16Z', c2, stroke(edge, 1.8)),
    locked ? null : [C(-3.6, -13, 1.9, DK), C(4.6, -13, 1.9, DK), P('M-1.400-10.200Q0.500-8.400 2.400-10.200', null, stroke(DK, 1.5))], P('M-5-27Q-3-30-1.500-32', null, stroke('#FFFFFF', 1.8, { opacity: locked ? 0.3 : 0.85 })),
  ])]);
  return { behind: [loose[0][0], null], clipped: null, front: [ball, drop, loose.map((x) => x[1]), loose.slice(1).map((x) => x[0]), locked ? null : spark(cx + r - 1, cy - r + 8, 5.5, '#FFFFFF', { class: anim ? 'tga-twinkle' : null })] };
}

const crown = (edge = '#8A5A00') => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })), C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF')];
/** El enchufe del final del cable, con las clavijas hacia abajo. */
const plug = () => [P('M-4 9V17M4 9V17', null, stroke('#8E97BE', 3.6)), P('M-8-5H8V4Q8 10 0 10T-8 4Z', '#F4F2FF', stroke(DK, 2.6)), P('M-4.500-1V3', null, stroke('#C9C4EE', 2.4))];
const cable = (dd) => [P(dd, null, stroke(GROUT, 8.4)), P(dd, null, stroke('#FF6B9A', 4)), P(dd, null, { ...stroke('#FFD3E1', 1.4, { opacity: 0.9 }), 'stroke-dasharray': '5 6' })];
/** Una ficha alargada con sus puntos: las cejas. */
const chip = (a, b) => [R(-14.500, -6, 29, 12, 3.4, '#FFFDF4', stroke(DK, 2.6)), P('M0-5V5', null, stroke(DK, 1.8)), (a === 1 ? [[-7, 0]] : [[-10, -2], [-4.5, 2]]).concat(b === 1 ? [[7, 0]] : [[4.5, -2], [10, 2]]).map(([x, y]) => C(x, y, 1.6, DK))];
const glove = (x, y, rot, color, k = 1) => at(x, y, rot, [P(sq(-10, -9, 20, 6), color, stroke(GROUT, 2.8)), P('M-3.500-8V-3M3.500-8V-3', null, stroke(DK, 2)), P('M-6 1V5', null, stroke('#FFFFFF', 2, { opacity: 0.6 }))], k);

/** El guardián entero: no lleva el cuerpo redondo de los demás. Mismas medidas, mismos nombres de ánimo y mismas señales (corona, tirita, bandera blanca). */
export function tileBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const [, c1, c2] = pack.colors, ko = mood === 'vencido', hurt = mood === 'danado';
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const floor = E(100, 184, 60, 7, '#0B1030', { opacity: 0.25 }), shadow = (dd) => P(dd, GROUT, { stroke: GROUT, 'stroke-width': 6, 'stroke-linejoin': 'round' });
  /** Varias losetas en cuadrícula: [columna, fila, color]. Por colores, para que pese poco. */
  const wall = (x0, y0, k, cells) => {
    const by = new Map(); let hi = '';
    for (const [i, j, c] of cells) { by.set(c, `${by.get(c) ?? ''}${sq(x0 + i * k + 0.7, y0 + j * k + 0.7, k - 1.4, 2.6)}`); hi += `M${f(x0 + i * k + 3.6)} ${f(y0 + j * k + k * 0.46)}V${f(y0 + j * k + 3.8)}h${f(k * 0.22)}`; }
    return [shadow(cells.map(([i, j]) => `M${f(x0 + i * k)} ${f(y0 + j * k)}h${f(k)}v${f(k)}h${f(-k)}Z`).join('')), [...by].map(([c, dd]) => P(dd, c)), P(hi, null, stroke('#FFFFFF', 1.9, { opacity: 0.6 }))];
  };
  const halo = g({ transform: 'translate(100 54)' }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 7, 3.5), '#FFFFFF', stroke('#8E9BD8', 1.8)), P(starD(4, 9, 7, 3.5), '#FF9ECD', stroke('#A3376B', 1.8))])]);

  if (ko) {       // se ha desmontado: queda un montón y, encima, una carita pequeña que sonríe
    const k = 15, face = [], cols = [LILAC, c1, SUN, c2];
    [[1, 5], [0, 6], [0, 6], [1, 5]].forEach(([a, b], j) => { for (let i = a; i < b; i++) face.push([i, j, cols[j]]); });
    const heap = [[38, 172, 20, c2, 12], [60, 176, 17, c1, -8], [140, 176, 18, SUN, 9], [162, 172, 20, LILAC, -14], [83, 178, 15, ORANGE, 5], [117, 178, 15, c2, -6], [51, 156, 17, SUN, 24], [72, 160, 18, LILAC, -4], [95, 163, 18, c1, 7], [120, 161, 18, ORANGE, -9], [146, 157, 17, c1, 16]];
    s.appendChild(g(null, [floor,
      cable('M140 104C160 98 176 108 178 126S168 148 176 156'), at(177, 164, -12, plug(), 0.9),
      heap.map(([x, y, w, c, a]) => at(x, y, a, tile(w, c))),
      g({ class: animated ? 'tga-float' : null }, [
        wall(55, 84, k, face), at(78, 84, -14, chip(1, 2), 0.72), at(122, 84, 14, chip(2, 1), 0.72),
        g({ fill: '#FF8FB1', opacity: 0.75 }, [E(69, 121, 6, 4), E(131, 121, 6, 4)]), [82, 118].map((x) => g(null, [E(x, 107, 11, 11.5, '#FFFFFF', stroke(DK, 2.4)), eye(x, 108, 6.4, { mood: 'happy', color: DK })])),
        P('M85 124Q100 141 115 124Z', '#5A1F4E', stroke(DK, 2.8)), P('M93 131Q100 126 107 131Q100 136 93 131Z', '#FF7A9A'),
      ]),
      at(34, 138, -10, [P('M0 20V-46', null, stroke('#6B4423', 6.5)), P('M0 20V-46', null, stroke('#C08A4E', 3)), P('M1-46Q10-53 18-46T34-44V-24Q26-28 18-24T1-24Z', '#FFFFFF', stroke('#8E9BD8', 2.6))]), glove(36, 136, -6, LILAC, 0.9),
      at(158, 142, 20, crown(), 0.78), halo,
    ]));
    return s;
  }

  // de arriba abajo, una franja por color: todo en orden
  const k = 13.5, x0 = 100 - k * 4.5, y0 = 46, rows = [[2, 7], [1, 8], [0, 9], [0, 9], [0, 9], [0, 9], [0, 9], [1, 8], [2, 7]], band = [LILAC, LILAC, c2, c2, ORANGE, SUN, SUN, c1, c1];
  const gone = hurt ? new Set(['1,1', '2,0', '8,3', '8,4', '7,2', '0,6', '1,7', '7,7']) : new Set(), swap = hurt ? { '3,1': c1, '1,3': SUN, '6,7': c2, '4,0': SUN, '0,4': LILAC, '3,8': ORANGE, '7,5': c2 } : {};
  const cells = [];
  rows.forEach(([a, b], j) => { for (let i = a; i < b; i++) if (!gone.has(`${i},${j}`)) cells.push([i, j, swap[`${i},${j}`] ?? band[j]]); });
  const inside = hurt ? [P(`M${x0 + k} ${y0 + k}h${k * 7}v${k * 7}h${-k * 7}Z`, '#4A3FA8'), P(`M${x0 + k * 7.2} ${y0 + k * 3}l6 5-5 6 7 5M${x0 + k * 1.3} ${y0 + k * 7.2}l4 5 5-4 4 5`, null, stroke(SUN, 2.2, { opacity: 0.9 }))] : null;
  const ey = y0 + k * 3.55;
  const eyes = [-1, 1].map((sd) => {
    if (hurt && sd > 0) return null;      // este ojo se ha ido con su loseta a donde la oreja
    const x = 100 + sd * 22;
    return hurt ? g(null, [E(x, ey, 14, 14, '#FFFFFF', stroke(DK, 2.8)), eye(x, ey + 1, 8, { mood: 'wince', side: 1, color: DK })]) : g(null, [E(x, ey, 14.5, 15, '#FFFFFF', stroke(DK, 2.8)), eye(x - sd * 2, ey + 2, 8.2, { color: DK })]);
  });
  const lost = hurt ? g({ class: animated ? 'tga-wob' : null }, [P(`M${x0 + k * 8} ${y0 + k * 2.6}Q168 72 170 64`, null, { ...stroke('#FFFFFF', 2.4, { opacity: 0.8 }), 'stroke-dasharray': '0.1 5.500' }), at(174, 60, 16, [P(sq(-17, -17, 34, 7), c2, stroke(DK, 3)), E(0, 0, 12.5, 13, '#FFFFFF', stroke(DK, 2.6)), eye(0.5, 1, 7.4, { color: DK })])]) : null;
  const brows = hurt ? [at(76, ey - 23, -12, chip(1, 2)), at(122, ey - 27, 30, chip(2, 1))] : [at(75, ey - 18, 20, chip(1, 2), 1.08), at(125, ey - 18, -20, chip(2, 1), 1.08)];
  const my = y0 + k * 5.55;
  const mouth = hurt ? [P(`M78 ${my + 4}Q88 ${my - 5} 99 ${my + 3}T122 ${my}L119 ${my + 15}Q100 ${my + 23} 82 ${my + 15}Z`, '#5A1F4E', stroke(DK, 3)), P(`M85 ${my + 2}h9v7h-9ZM108 ${my + 3.500}h8v6h-8Z`, '#FFFFFF')]
    : [P(`M66 ${my - 2}H134L130 ${my + 10}Q100 ${my + 30} 70 ${my + 10}Z`, '#5A1F4E', stroke(DK, 3)), P(`M69 ${my}h10v9h-9ZM81 ${my}h11v10h-11ZM94 ${my}h12v10h-12ZM108 ${my}h11v10h-11ZM121 ${my}h10l-1 9h-9Z`, '#FFFFFF'), P(`M88 ${my + 18}Q100 ${my + 12} 112 ${my + 18}Q100 ${my + 24} 88 ${my + 18}Z`, '#FF7A9A')];
  // lo que enseña: tres losetas en escuadra
  const piece = [[0, 0, SUN], [1, 0, c2], [0, -1, c1]].map(([i, j, c]) => at(i * 15, j * 15, 0, tile(15, c)));
  const body = g({ class: animated ? 'tga-float' : null }, [
    cable(hurt ? 'M58 66C30 48 8 66 16 88S24 104 14 120' : 'M60 62C36 40 12 58 20 86S34 118 24 138'), hurt ? at(12, 129, 12, plug()) : at(23, 147, 8, plug()),
    [-1, 1].map((sd) => [P(`M${100 + sd * 22} ${y0 + k * 9}V176`, null, stroke(GROUT, 13)), P(`M${100 + sd * 22} ${y0 + k * 9}V174`, null, stroke(LILAC, 7)), at(100 + sd * 25, 177, 0, [P(sq(-15, -8, 30, 5.5).replace(/v19/g, 'v5').replace(/v-19/g, 'v-5'), c2, stroke(GROUT, 2.8))])]),
    hurt ? P('M162 128Q176 138 172 152', null, stroke(GROUT, 9)) : P('M160 122Q176 120 174 100', null, stroke(GROUT, 9)), hurt ? P('M162 128Q176 138 172 152', null, stroke(LILAC, 4)) : P('M160 122Q176 120 174 100', null, stroke(LILAC, 4)),
    P(hurt ? 'M40 130Q26 136 30 152' : 'M40 124Q28 130 44 148', null, stroke(GROUT, 9)), P(hurt ? 'M40 130Q26 136 30 152' : 'M40 124Q28 130 44 148', null, stroke(LILAC, 4)),
    hurt ? null : g({ class: animated ? 'tga-wave' : null }, [at(172, 79, 6, piece)]),
    g({ transform: hurt ? 'rotate(-4 100 160)' : null }, [inside, wall(x0, y0, k, cells), g({ fill: '#FF5F8F', opacity: 0.55 }, [E(61, ey + 16, 7, 4.5), E(139, ey + 16, 7, 4.5)]), g({ class: animated ? 'tga-blink' : null }, eyes), brows, mouth]),
    hurt ? P(sq(114, ey - 15, 28, 5), '#2B2560', stroke(DK, 2.4)) : null, lost,
    glove(hurt ? 171 : 173, hurt ? 156 : 95, hurt ? 170 : 4, LILAC), glove(hurt ? 30 : 46, hurt ? 156 : 151, hurt ? 186 : 180, LILAC),
    at(hurt ? 112 : 100, hurt ? 37 : 38, hurt ? 17 : 0, crown()),
    hurt ? [[150, 28, 12, LILAC, 24], [184, 98, 13, ORANGE, -18], [30, 34, 12, c1, 14], [52, 24, 10, SUN, -20], [186, 128, 10, c1, 30], [60, 176, 13, c2, 10], [146, 180, 12, SUN, -12]].map(([x, y, w, c, a], i) => g({ class: animated ? `tga-wob tga-d${i % 3 + 1}` : null }, [at(x, y, a, tile(w, c))])) : null,
    hurt ? [at(68, 60, -24, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]), P('M52 78c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#2F7FB8', 2))] : null,
    hurt ? null : [spark(150, 36, 7, '#FFFFFF', { class: animated ? 'tga-twinkle' : null }), spark(46, 34, 4.5, SUN, { class: animated ? 'tga-twinkle tga-d2' : null })],
  ]);
  s.appendChild(g(null, [floor, body]));
  return s;
}
