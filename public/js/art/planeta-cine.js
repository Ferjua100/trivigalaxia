// TriviGalaxia · Arte — Planeta Palomitas y su guardián.
// Un mundo a rayas como un cucurucho, con el polo norte lleno de palomitas, un anillo de película y una luna que hace de foco. Su guardián es la
// Butaca: un asiento de cine que se pliega y cuya boca es el propio asiento. Si le das, salta un muelle; si le ganas, se pliega y solo asoman los ojos.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego. Ni proyectores con cara ni nada que recuerde a una película.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withSeat = (pack) => pack.id === 'cine';
const IRON = '#3B3557', BEAM = '#FFF3B0';

/** Una palomita de unos 20 de ancho. */
function kernel(x, y, k = 1, rot = 0, { body = '#FFF8E4', core = '#F2B632', edge = '#8A5A1E' } = {}) {
  return g({ transform: `translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${k})` }, [
    P('M-3 8.500C-9 11-12 5-9 1.500C-13-3-8-9-3.500-7C-2-12 6-12 7-6.500C12-7 13 0 9 2C11 7 6 11 2.500 8.500C1 10-1.500 10-3 8.500Z', body, stroke(edge, 2)),
    P('M-3 1.500Q0-3 3.500 0.500Q3 5-0.500 5Q-3.500 4.500-3 1.500Z', core), P('M-6-3q1.500-2 3.500-1.500M5-3.500q-1.500-1.500-3-1', null, stroke(mix(body, edge, 0.3), 1.3)),
  ]);
}

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function seatPlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim }) {
  const edge = ink(c1, 0.5), corn = locked ? { body: tint(c0, 0.3), core: c2, edge } : { edge: ink('#B97A1E', 0.45) };
  // rayas de cucurucho: cada una va entre dos meridianos
  const at = (deg) => r * Math.sin(deg * Math.PI / 180), side = (x, back) => `A${f(Math.abs(x))} ${r} 0 0 ${(x > 0) !== back ? 1 : 0} ${cx} ${back ? f(cy - r) : f(cy + r)}`;
  const clipped = [-75, -40, -5, 30, 65].map((a) => P(`M${cx} ${f(cy - r)}${side(at(a), false)}${side(at(a + 18), true)}Z`, c1));
  // el anillo: una tira de película con sus agujeros y cuadros de colores, sin nada escrito
  const arc = (rx, ry, front) => `M${f(cx - rx)} ${cy}A${f(rx)} ${f(ry)} 0 0 ${front ? 0 : 1} ${f(cx + rx)} ${cy}`, rx = r * 1.68, ry = r * 0.6;
  const film = (front) => g({ transform: `rotate(-13 ${cx} ${cy})` }, [
    P(arc(rx, ry, front), null, { ...stroke(edge, 23), 'stroke-linecap': 'butt' }), P(arc(rx, ry, front), null, { ...stroke(locked ? shade(c1, 0.3) : IRON, 19), 'stroke-linecap': 'butt' }),
    [c2, '#8FE3FF', '#FF9ECD', '#B5F0A0'].map((c, i) => P(arc(rx, ry, front), null, { stroke: locked ? tint(c0, 0.05 * i) : c, 'stroke-width': 9, 'stroke-dasharray': '13 51', 'stroke-dashoffset': f(-16 * i - 4) })),
    [[1, 7], [-1, -7]].map(([s, d]) => P(arc(rx + d * 0.55, ry + d, front), null, { stroke: '#FFFFFF', 'stroke-width': 2.8, 'stroke-dasharray': '3.200 4.800', opacity: locked ? 0.4 : 0.95, 'stroke-dashoffset': s })),
  ]);
  // la luna que hace de foco
  const moon = [P(`M31 29L${f(cx - r * 0.5)} ${f(cy - r * 1.02)}L${f(cx - r * 1.04)} ${f(cy - r * 0.16)}Z`, BEAM, { opacity: locked ? 0.1 : 0.5 }), C(27, 25, 10, tint(c2, 0.4), stroke(edge, 2.4)), C(24, 22, 2.6, shade(tint(c2, 0.4), 0.18)), C(23, 29, 1.6, shade(tint(c2, 0.4), 0.18)), g({ transform: 'translate(32 30.500) rotate(45)' }, [R(-3, -8, 7, 16, 2, locked ? shade(c1, 0.2) : IRON, stroke(edge, 2)), E(4, 0, 2.6, 6.4, locked ? tint(c0, 0.1) : '#FFFFFF')])];
  const top = cy - r, heap = [[-25, 7, 0.95, 20], [25, 7, 0.95, -30], [-13, -1, 1.1, 60], [13, -1, 1.1, 10], [0, 4, 1.15, -20], [-7, -11, 1, 0], [8, -12, 1, 80], [0, -21, 0.95, 30]];
  const flying = g({ class: anim ? 'tga-wob' : null }, [kernel(cx + 29, top - 21, 0.86, 34, corn), P(`M${cx + 20} ${top - 13}l-4 3M${cx + 27} ${top - 8}l-2 4`, null, stroke('#FFFFFF', 2.2, { opacity: locked ? 0.25 : 0.8 }))]);
  return { behind: [moon, film(false)], clipped, front: [heap.map(([x, y, k, a]) => kernel(cx + x, top + y, k, a, corn)), flying, film(true)] };
}

/** Linterna de acomodador apuntando hacia arriba, con la mano en (0, 0). */
const torch = (edge, on) => [on ? P('M-13-30L-27-71Q0-82 27-71L13-30Z', BEAM, { opacity: 0.62 }) : null, R(-6, -12, 12, 30, 4, IRON, stroke(edge, 2.6)), P('M-6-12L-13-30H13L6-12Z', '#6E679C', stroke(edge, 2.6)), E(0, -30, 13, 4, on ? '#FFFFFF' : '#9A95B8', stroke(edge, 2.4)), R(-2.4, -4, 4.8, 8, 2, '#FFD34D')];
/** Cucurucho a rayas, apoyado en (0, 0). `full`: con cuántas palomitas. */
const bucket = (c1, edge, full) => [[[-9, -36], [9, -36], [0, -42], [-5, -33], [6, -32]].slice(0, full).map(([x, y], i) => kernel(x, y, 0.86, i * 50)), P('M-16-31H16L11 0H-11Z', '#FFF8EA', stroke(edge, 2.6)), P('M-10-30H-3L-2.400-1H-7ZM3-30H10L7-1H2.400Z', c1)];
const spring = (x, y, k, rot, edge) => g({ transform: `translate(${x} ${y}) rotate(${rot}) scale(${k})` }, [7, 3.2].map((w, i) => P('M0 0q-13-3 0-7t0-7q-13-3 0-7t0-7q-13-3 0-7', null, stroke(i ? '#DDE3F5' : edge, w))));
const crown = (edge = '#8A5A00') => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })), C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF')];

/** El guardián entero: no lleva el cuerpo redondo de los demás. Mismas medidas, mismos nombres de ánimo y mismas señales (corona, tirita, bandera blanca). */
export function seatBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const [c0, c1, c2] = pack.colors, ko = mood === 'vencido', hurt = mood === 'danado', I = ink(c1, 0.5), DK = '#2A2350', o = (w = 3) => stroke(I, w);
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const velvet = d.lin([[0, tint(c1, 0.22)], [0.6, c1], [1, shade(c1, 0.22)]]), plush = d.rad([[0, tint(c1, 0.42)], [0.6, tint(c1, 0.12)], [1, c1]]), fold = shade(c1, 0.26);
  const legs = [-1, 1].map((k) => [P(`M${100 + k * 38} 150V174`, null, stroke(I, 15)), P(`M${100 + k * 38} 150V173`, null, stroke(IRON, 9)), R(100 + k * 38 - 15, 171, 30, 10, 4, IRON, o()), C(100 + k * 38 - 8, 176, 1.8, '#9A95B8'), C(100 + k * 38 + 8, 176, 1.8, '#9A95B8')]);
  const back = [P('M46 156V74Q46 36 100 36T154 74V156Z', velvet, o(3.4)), P('M52 92V76Q54 42 100 42T148 76V92', null, stroke(c2, 3.4)), P('M73 50V64M100 46V60M127 50V64', null, stroke(fold, 3.6)), P('M60 72Q62 56 78 51', null, stroke('#FFFFFF', 4, { opacity: 0.45 }))];
  // reposabrazos: una columna de hierro con cojín arriba
  const arm = (x) => [R(x - 10, 116, 20, 52, 5, IRON, o()), R(x - 14, 107, 28, 15, 7, c1, o()), P(`M${x - 8} 112H${x + 2}`, null, stroke('#FFFFFF', 2.6, { opacity: 0.5 }))];
  const glove = (x, y) => [C(x, y, 9.4, c0, o(2.8)), P(`M${x - 3} ${y - 4}v6M${x + 2} ${y - 4.6}v6`, null, stroke(I, 1.8))];
  const flat = (x, y, k, a) => kernel(x, y, k, a);

  if (ko) {       // plegada: el asiento sube, tapa casi todo y por la rendija asoman los ojos
    const peek = [-1, 1].map((k) => [E(100 + k * 21, 78, 11.5, 11, '#FFFFFF', stroke(I, 2.2)), eye(100 + k * 21, 80, 6.4, { color: DK })]);
    const whole = g({ transform: 'rotate(-4 100 172)' }, [
      legs, back, P('M54 92Q54 64 100 63T146 92Z', '#3A1226', o(3)), g({ class: animated ? 'tga-blink' : null }, peek), P('M70 65L88 60M130 65L112 60', null, stroke(I, 4.6)),
      P('M50 158V98Q50 86 64 86H136Q150 86 150 98V158Q150 166 140 166H60Q50 166 50 158Z', plush, o(3.4)), P('M76 92V160M100 92V160M124 92V160', null, stroke(fold, 3.4, { opacity: 0.75 })), P('M58 104Q58 94 68 94H80', null, stroke('#FFFFFF', 4, { opacity: 0.5 })),
      R(86, 116, 28, 18, 4, c2, stroke(ink(c2, 0.45), 2.6)), P('M94 128Q100 121 106 128', null, stroke(DK, 3)), arm(40), arm(160),
    ]);
    s.appendChild(g(null, [E(100, 184, 58, 7, '#0B1030', { opacity: 0.25 }), whole,
      g({ transform: 'translate(62 186) rotate(-82)' }, torch(I, false)), [[96, 186, 0.9, 10], [110, 181, 0.8, 70], [122, 187, 0.9, 40]].map((a) => flat(...a)), g({ transform: 'translate(160 176) rotate(24) scale(0.9)' }, crown()),
      g({ transform: 'translate(33 112) rotate(-12)' }, [P('M0 0V-64', null, stroke('#6B4423', 6.5)), P('M0 0V-64', null, stroke('#C08A4E', 3)), P('M1-63Q10-70 18-63T34-61V-41Q26-45 18-41T1-41Z', '#FFFFFF', stroke('#8E9BD8', 2.6))]), glove(33, 105),
      g({ transform: 'translate(106 26)' }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6)), P(starD(8, 8, 7, 3.5), '#FF9ECD', stroke('#A03A6E', 1.6))])]),
    ]));
    return s;
  }

  const eyes = [-1, 1].map((k) => (hurt && k < 0 ? eye(100 + k * 23, 84, 10, { mood: 'wince', side: 1, color: DK }) : g(null, [E(100 + k * 23, 84, 13, 14, '#FFFFFF', stroke(I, 2.2)), eye(100 + k * 23 + (hurt ? 0 : 1.5), 84 + (hurt ? -1 : 1.5), 7.8, { color: DK })])));
  const brow = hurt ? P('M64 70Q74 62 88 66M112 64Q124 60 136 68', null, stroke(I, 5)) : P('M62 62L90 73M138 62L110 73', null, stroke(I, 6.5));
  const gap = hurt ? 126 : 132;       // hasta dónde se abre la boca
  const mouth = [P(`M56 106H144L146 ${gap + 12}H54Z`, '#4A1230', o(3)), E(100, gap + 6, 27, 12, '#FF7A9A'), P(`M100 ${gap - 3}v8`, null, stroke('#D9486E', 2.4)),
    (hurt ? [[66, 110, 1], [134, 110, 1]] : [[64, 111, 1.06], [82, 111, 0.96], [118, 111, 0.96], [136, 111, 1.06]]).map(([x, y, k], i) => kernel(x, y, k, i * 70)), P('M52 104H148', null, stroke(I, 7)), P('M53 104H147', null, stroke(c2, 3))];
  const seat = g({ transform: hurt ? 'rotate(5 100 146)' : null }, [P(`M50 ${gap + 12}Q50 ${gap} 64 ${gap}H136Q150 ${gap} 150 ${gap + 12}V156Q150 168 136 168H64Q50 168 50 156Z`, plush, o(3.4)), P(`M58 ${gap + 14}Q58 ${gap + 7} 68 ${gap + 7}H92`, null, stroke('#FFFFFF', 4, { opacity: 0.5 })), P('M76 162V150M100 162V148M124 162V150', null, stroke(fold, 3.4, { opacity: 0.8 })),
    hurt ? [P('M118 140L134 134L146 141L138 151L124 149Z', '#3A1226', o(2.4)), spring(133, 142, 0.95, 24, I)] : null]);
  const body = g({ class: animated ? 'tga-float' : null }, [
    legs, hurt ? null : g({ transform: 'translate(170 88) rotate(-3)' }, torch(I, true)), g({ transform: hurt ? 'rotate(-3 100 160)' : null }, [back, mouth, g({ fill: '#FFB3A8', opacity: 0.5 }, [E(64, 98, 8, 5), E(136, 98, 8, 5)]), g({ class: animated ? 'tga-blink' : null }, eyes), brow]), seat,
    arm(34), arm(166), g({ transform: hurt ? 'translate(32 107) rotate(-16)' : 'translate(32 107)' }, bucket(c1, I, hurt ? 2 : 5)),
    hurt ? g({ transform: 'translate(176 124) rotate(165)' }, torch(I, false)) : null, glove(hurt ? 174 : 170, hurt ? 119 : 99),
    g({ transform: `translate(${hurt ? 116 : 100} ${hurt ? 32 : 31}) rotate(${hurt ? 17 : -6})` }, crown()),
    hurt ? [[150, 92, 0.9, 20], [170, 72, 0.85, 80], [144, 66, 0.8, 40], [182, 92, 0.7, 10], [14, 72, 0.9, 50], [40, 52, 0.85, 15], [18, 44, 0.7, 70]].map(([x, y, k, a], i) => g({ class: animated ? `tga-twinkle${i % 2 ? ' tga-d2' : ''}` : null }, flat(x, y, k, a))) : null,
    hurt ? [g({ transform: 'translate(128 52) rotate(20)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]), P('M50 76c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2))] : [spark(22, 42, 7, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(12, 56, 4, '#FFFFFF', { class: animated ? 'tga-twinkle tga-d2' : null })],
  ]);
  s.appendChild(g(null, [E(100, 184, 58, 7, '#0B1030', { opacity: 0.25 }), body]));
  return s;
}
