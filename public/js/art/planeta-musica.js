// TriviGalaxia · Arte — Planeta Compás y su guardián.
// El planeta es un tambor redondo que flota: el parche de arriba mira a la luz, unas cuerdas en zigzag dan la vuelta y, en vez de un anillo, lleva cinco
// líneas finas con bolitas a distinta altura. Su guardián es el mismo tambor con auriculares, batuta, platillos en los pies y una aguja de metrónomo en la cabeza.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego. Ni notas con cara ni nada que recuerde a una aplicación de música.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withDrum = (pack) => pack.id === 'musica';
const SKIN = '#FFF3D6', WOOD = '#F0C98A', BALLS = ['#FF7A93', '#FFD34D', '#7EDC7A', '#8FA8FF', '#FF9F4A'];

/** Zigzag entre dos bordes curvos: `n` picos de `x0` a `x1`; la cuerda baja de `top(x)` a `low(x)`. */
const zigzag = (x0, x1, n, top, low) => `M${Array.from({ length: n * 2 + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / (n * 2); return `${f(x)} ${f((i % 2 ? low : top)(x))}`; }).join('L')}`;
/** Baqueta con la punta arriba, desde (0, 0). */
const stick = (long, edge, color = WOOD) => [P(`M0 0V${-long}`, null, stroke(edge, 7)), P(`M0 0V${-long}`, null, stroke(color, 3.4)), E(0, -long - 3, 4.6, 6, color, stroke(edge, 2.2))];

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function drumPlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim }) {
  const edge = ink(c1, 0.6), skin = locked ? tint(c0, 0.45) : SKIN, cord = locked ? tint(c0, 0.3) : '#FFE3A1';
  const topY = cy - r * 0.42, curve = (base, k) => (x) => base + k * Math.sqrt(Math.max(0, 1 - ((x - cx) / (r * 1.02)) ** 2));
  const hoopLow = curve(cy + r * 0.3, r * 0.34), hoopTop = curve(topY + 5, r * 0.36);
  const clipped = [
    R(cx - r, topY, r * 2, r * 2, 0, c1), P(`M${cx + r * 0.3} ${topY}H${cx + r}V${cy + r}H${cx - r * 0.1}Q${cx + r * 0.5} ${cy + r * 0.5} ${cx + r * 0.3} ${topY}Z`, shade(c1, 0.22)),
    P(zigzag(cx - r * 0.98, cx + r * 0.98, 6, hoopTop, hoopLow), null, stroke(edge, 6.4)), P(zigzag(cx - r * 0.98, cx + r * 0.98, 6, hoopTop, hoopLow), null, stroke(cord, 3.2)),
    [7.5, 4].map((d, i) => P(`M${cx - r * 1.02} ${f(cy + r * 0.3)}A${f(r * 1.02)} ${f(r * 0.34)} 0 0 0 ${cx + r * 1.02} ${f(cy + r * 0.3)}`, null, stroke(i ? c0 : edge, i ? 8 : 12.5))), 
  ];
  // el pentagrama que hace de anillo
  const rx = r * 1.74, ry = r * 0.5, arc = (k, front) => `M${f(cx - rx - k * 0.5)} ${f(cy + 6)}A${f(rx + k * 0.5)} ${f(ry + k)} 0 0 ${front ? 0 : 1} ${f(cx + rx + k * 0.5)} ${f(cy + 6)}`, LINES = [-10, -5, 0, 5, 10];
  const tr = { transform: `rotate(-15 ${cx} ${cy})` }, line = locked ? tint(c0, 0.2) : c2;
  const stave = (front) => [LINES.map((k) => P(arc(k, front), null, stroke(edge, 4.2))), LINES.map((k) => P(arc(k, front), null, stroke(line, 2)))];
  const ball = (deg, k, i) => { const a = deg * Math.PI / 180; return g({ class: anim && i % 2 ? 'tga-bob' : null, style: anim ? `animation-delay:${f(i * 0.5)}s` : null }, [C(cx + Math.cos(a) * (rx + k * 0.5), cy + 6 + Math.sin(a) * (ry + k), 6.2, locked ? tint(c0, 0.1 * i) : BALLS[i], stroke(edge, 2.4))]); };
  const hoop = [E(cx, topY, r * 0.99, r * 0.42, locked ? c0 : tint(c0, 0.12), stroke(edge, 3)), E(cx, topY - 1, r * 0.84, r * 0.325, skin, stroke(edge, 2.2)),
    g({ class: anim ? 'tga-beat' : null }, [E(cx, topY - 1, r * 0.4, r * 0.15, locked ? tint(c0, 0.6) : '#FFFFFF')]), P(`M${f(cx - r * 0.7)} ${f(topY - 5)}Q${f(cx - r * 0.5)} ${f(topY - r * 0.25)} ${f(cx - r * 0.12)} ${f(topY - r * 0.27)}`, null, stroke('#FFFFFF', 3, { opacity: locked ? 0.3 : 0.95 }))];
  const sticks = g({ transform: `translate(${cx + 40} ${cy - 58})` }, [g({ class: anim ? 'tga-wob' : null }, [[-38, 0], [38, 0]].map(([a]) => g({ transform: `translate(${a > 0 ? -9 : 9} 12) rotate(${a})` }, stick(27, edge, locked ? tint(c0, 0.3) : WOOD))))]);
  return { behind: g(tr, stave(false)), clipped, front: [hoop, g(tr, [stave(true), ball(152, 10, 0), ball(122, -5, 1), ball(88, 5, 2), ball(56, -10, 3), ball(28, 0, 4)]), sticks] };
}

const crown = (edge = '#8A5A00') => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })), C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF')];
/** Aguja de metrónomo con su pesa, clavada en (0, 0). */
const needle = (edge, c2) => [P('M0 0V-44', null, stroke(edge, 7)), P('M0 0V-44', null, stroke('#E9EDFB', 3.2)), P('M-7-33H7L5-20H-5Z', c2, stroke(edge, 2.6)), C(0, -46, 4, '#FF7A93', stroke(edge, 2.2))];
const flower = (x, y, k, c, edge) => g({ transform: `translate(${x} ${y}) scale(${k})` }, [Array.from({ length: 5 }, (_, i) => C(Math.cos(i * 1.257) * 5.4, Math.sin(i * 1.257) * 5.4, 4.4, c, stroke(edge, 1.6))), C(0, 0, 3.4, '#FFF3B0')]);

/** El guardián entero: no lleva el cuerpo redondo de los demás. Mismas medidas, mismos nombres de ánimo y mismas señales (corona, tirita, bandera blanca). */
export function drumBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const [c0, c1, c2] = pack.colors, ko = mood === 'vencido', hurt = mood === 'danado', I = ink(c1, 0.55), DK = '#2A2350', o = (w = 3) => stroke(I, w), cls = (c) => (animated ? c : null);
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const brass = d.lin([[0, tint(c0, 0.3)], [0.55, c0], [1, shade(c0, 0.28)]], 0, 0, 1, 0.35), cup = d.rad([[0, tint(c2, 0.5)], [0.7, c2], [1, shade(c2, 0.2)]]);
  const foot = (x, a) => g({ transform: `translate(${x} 177) rotate(${a})` }, [E(0, 0, 25, 7.5, tint(c0, 0.2), o(3)), E(0, -3, 8, 4, c0, o(2.2)), P('M-17-1Q-12-4-8-4', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 }))]);
  const low = (x) => 149 + 13 * Math.sqrt(Math.max(0, 1 - ((x - 100) / 50) ** 2)), up = (x) => 121 + 12 * Math.sqrt(Math.max(0, 1 - ((x - 100) / 57) ** 2));
  // el cuerpo: un tambor barrigudo, con su aro arriba, su faja de cuerdas y su aro abajo
  const shell = [P('M50 64Q32 112 50 152Q56 170 100 170T150 152Q168 112 150 64Z', brass, o(3.6)), P('M41 120Q40 138 50 152Q56 170 100 170T150 152Q160 138 159 120Q150 134 100 134T41 120Z', c1, o(3)), P(zigzag(47, 153, 6, up, low), null, stroke(I, 7)), P(zigzag(47, 153, 6, up, low), null, stroke('#FFE3A1', 3.4)),
    P('M41 120Q50 134 100 134T159 120', null, stroke(I, 9)), P('M41 120Q50 134 100 134T159 120', null, stroke(tint(c0, 0.35), 4.4)), P('M50 152Q56 170 100 170T150 152', null, stroke(I, 10)), P('M50 152Q56 170 100 170T150 152', null, stroke(tint(c0, 0.35), 5))];
  const lid = [E(100, 64, 52, 15, c1, o(3.4)), E(100, 62, 42, 10, SKIN, o(2.4)), P('M68 60Q78 54 92 54', null, stroke('#FFFFFF', 2.6))];
  const hand = (x, y) => [C(x, y, 9.4, tint(c0, 0.45), o(2.8)), P(`M${x - 3} ${y - 4}v6M${x + 2} ${y - 4.600}v6`, null, stroke(I, 1.8))];
  const arm = (path) => [P(path, null, stroke(I, 11)), P(path, null, stroke(c0, 5.4))];
  const baton = [P('M0 6L0-58', null, stroke(I, 6)), P('M0 6L0-58', null, stroke('#FFFFFF', 2.8)), E(0, 10, 6, 9, '#B5562A', o(2.4))];
  const ear = (x, y, a = 0) => g({ transform: `translate(${x} ${y}) rotate(${a})` }, [R(-10, -18, 20, 36, 9, cup, o(3)), R(x < 100 ? 5 : -12, -14, 7, 28, 3.5, c1, o(2.2)), P('M-4-10V2', null, stroke('#FFFFFF', 2.8, { opacity: 0.8 }))]);
  const band = (path) => [P(path, null, stroke(I, 13)), P(path, null, stroke(c2, 7)), P(path, null, stroke('#FFFFFF', 1.8, { opacity: 0.6 }))];

  if (ko) {       // saluda doblado hacia delante; la aguja se ha parado y le llueven flores de papel
    s.appendChild(g(null, [E(100, 186, 60, 7, '#0B1030', { opacity: 0.25 }), foot(74, -4), foot(128, 4),
      g({ transform: 'translate(33 116) rotate(-12)' }, [P('M0 0V-64', null, stroke('#6B4423', 6.5)), P('M0 0V-64', null, stroke('#C08A4E', 3)), P('M1-63Q10-70 18-63T34-61V-41Q26-45 18-41T1-41Z', '#FFFFFF', stroke('#8E9BD8', 2.6))]),
      g({ transform: 'rotate(9 100 172) translate(0 8)' }, [
        arm('M46 112Q30 116 29 108'), shell, arm('M153 106Q160 132 118 142'), g({ transform: 'translate(104 64) rotate(58) scale(0.9)' }, needle(I, c2)), lid,
        [-1, 1].map((k) => eye(100 + k * 22, 96, 9, { mood: 'closed', color: DK })), g({ fill: '#FF8FA8', opacity: 0.6 }, [E(63, 105, 8, 5), E(137, 105, 8, 5)]), P('M88 104Q100 116 112 104', null, stroke(I, 4.4)), P('M70 82Q78 78 86 82M114 82Q122 78 130 82', null, stroke(I, 4)),
        band('M62 116Q66 138 100 139T138 116'), ear(58, 112, 14), ear(142, 112, -14)]),
      hand(33, 110), hand(119, 150), g({ transform: 'translate(152 184) rotate(78) scale(0.72)' }, baton), g({ transform: 'translate(30 176) rotate(-20) scale(0.9)' }, crown()),
      [[24, 30, 1, '#FF9ECD'], [66, 22, 0.8, '#8FE3FF'], [118, 20, 1, '#FFD34D'], [164, 34, 0.9, '#FF9ECD'], [182, 76, 0.8, '#B5F0A0'], [180, 138, 0.9, '#FFD34D'], [64, 190, 0.7, '#B5F0A0']].map(([x, y, k, c], i) => g({ class: cls(`tga-twinkle${i % 2 ? ' tga-d2' : ''}`) }, flower(x, y, k, c, I))),
    ]));
    return s;
  }
  const eyes = hurt ? [P('M66 106q10 7 20 0M114 106q10 7 20 0', null, stroke('#FF8FA8', 3, { opacity: 0.7 }))]
    : [-1, 1].map((k) => g(null, [E(100 + k * 22, 92, 13, 13.5, '#FFFFFF', o(2.4)), eye(100 + k * 22 + 1.5, 93.5, 7.8, { color: DK })]));
  const face = [g({ class: cls('tga-blink') }, eyes), g({ fill: '#FF8FA8', opacity: 0.55 }, [E(62, 108, 7.5, 5), E(138, 108, 7.5, 5)]),
    hurt ? P('M80 115Q86 107 92 115T104 115T116 115', null, stroke(I, 4.6)) : [P('M62 74L88 82M138 74L112 82', null, stroke(I, 6)), P('M82 106Q100 128 120 104Q102 110 82 106Z', '#4A1230', o(3)), P('M92 114Q102 120 111 111', null, stroke('#FF7A9A', 4))]];
  const phones = hurt ? g({ transform: 'rotate(-5 100 92)' }, [band('M42 90Q56 68 100 68T158 90'), R(60, 76, 80, 23, 11, cup, o(3)), P('M70 83H94', null, stroke('#FFFFFF', 3.4, { opacity: 0.7 })), ear(44, 94), ear(156, 94)])
    : [band('M44 88Q42 34 100 34T160 76'), ear(44, 94), ear(169, 84, 24)];
  const needleAt = hurt ? [[-52, 0.28], [38, 0.28], [-8, 1]] : [[-16, 1]];
  const metronome = needleAt.map(([a, op]) => g({ transform: `translate(${hurt ? 100 : 96} ${hurt ? 60 : 56}) rotate(${a})`, opacity: op }, [g({ class: cls('tga-wob') }, needle(I, c2))]));
  const body = g({ class: cls('tga-float') }, [
    foot(74, hurt ? -14 : 0), foot(126, hurt ? 10 : 0), hurt ? arm('M153 118Q172 126 176 138') : null, arm(hurt ? 'M46 118Q30 122 22 110' : 'M46 116Q28 116 26 98'), shell,
    hurt ? metronome : null, lid, face, phones, hurt ? null : metronome,
    hurt ? [P('M78 20Q88 8 102 10M122 14Q134 20 138 32M58 34Q60 26 66 22', null, stroke('#FFFFFF', 3, { opacity: 0.85 })), g({ transform: 'translate(128 130) rotate(20)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]), P('M36 74c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2)), g({ transform: 'translate(174 142) rotate(166) scale(0.72)' }, baton), hand(175, 138), hand(21, 106)]
      : [g({ transform: 'translate(25 92) rotate(14)' }, baton), hand(26, 94), arm('M154 118Q186 124 186 100'), hand(185, 92), P('M196 70q4 7 1 14M189 62q-3-3-6-4', null, stroke('#FFFFFF', 2.8, { opacity: 0.8 })), spark(62, 20, 6, '#FFD166', { class: cls('tga-twinkle') }), spark(182, 44, 5, '#FFFFFF', { class: cls('tga-twinkle tga-d2') })],
    g({ transform: hurt ? 'translate(66 38) rotate(-24) scale(0.72)' : 'translate(128 44) rotate(16) scale(0.72)' }, crown()),
  ]);
  s.appendChild(g(null, [E(100, 186, 60, 7, '#0B1030', { opacity: 0.25 }), body]));
  return s;
}
