// TriviGalaxia · Arte — Planeta Personajes Célebres y su guardián.
// Un mundo de bronce con la pátina verde de las estatuas viejas: lo cruza un camino de pisadas muy distintas, lleva en el polo los recuerdos de mucha gente
// (pluma, corona, catalejo, pincel) y lo guarda un cordón dorado de museo. Su guardián es el Perchero, que sujeta los sombreros y no sabe de quién son.
// Si le das, se le caen; si le ganas, se queda con los ganchos vacíos. Lo llaman planetEl y bossEl (planets.js). Nada de caras de gente de verdad.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withRack = (pack) => pack.id === 'personajes';
const GOLD = '#FFC857', DARK_GOLD = '#8A5A00', NIGHT = '#2A2350';

// Huellas: las cuatro apuntan hacia arriba y están centradas en (0, 0).
const shoe = (c) => [P('M-4.600-10C-4-15 4-15 4.600-9C5 -5 3.400-3 3.400 0H-3.400C-3.400-3-5-5-4.600-10Z', c), P('M-3.400 3H3.400V6.500Q0 10-3.400 6.500Z', c)];
const barefoot = (c) => [P('M-4-4C-4-9 5-9 5-4C5 0 2.500 2 3 6C3.500 11-3 11-3.200 6C-3.400 2-4 0-4-4Z', c), C(-3.600, -9.500, 2, c), C(0, -11.300, 1.700, c), C(3.300, -11, 1.500, c), C(6, -9.200, 1.300, c)];
const boot = (c) => [-11, -7, -3, 1, 7].map((y, i) => R(i < 3 ? -5 : -4, y, i < 3 ? 10 : 8, 2.700, 1.200, c));
const horseshoe = (c) => P('M-4.500 7C-9-3-5-10 0-10S9-3 4.500 7', null, stroke(c, 3.600));

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function rackPlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim }) {
  const edge = locked ? ink(c0, 0.62) : '#33261F', k = r / 56, on = (c, alt) => (locked ? alt : c), at = (x, y) => `${f(cx + x * k)} ${f(cy + y * k)}`;
  const bronze = on('#B4743A', shade(c0, 0.2)), shine = on('#E9AE62', tint(c0, 0.12)), rope = on(c2, tint(c0, 0.25)), ropeDark = on('#C98A1E', shade(c0, 0.1)), print = on('#1F4A45', shade(c0, 0.34));
  const land = (d) => [P(d, bronze, stroke(shade(bronze, 0.25), 2)), P(d, null, { ...stroke(shine, 1.6, { opacity: 0.8 }), transform: 'translate(1.5 2)' })];
  const clipped = [
    land(`M${at(-62, -30)}Q${at(-40, -50)} ${at(-20, -40)}T${at(-16, -18)}Q${at(-30, -14)} ${at(-34, -2)}T${at(-62, 4)}Z`), land(`M${at(20, -52)}Q${at(44, -44)} ${at(60, -20)}L${at(60, 0)}Q${at(40, 2)} ${at(36, -14)}T${at(18, -34)}Z`), land(`M${at(-30, 58)}Q${at(-24, 38)} ${at(-4, 40)}T${at(34, 44)}L${at(20, 62)}Z`),
    // chorretones de pátina
    P(`M${at(-44, -44)}v${f(20 * k)}M${at(36, -46)}v${f(13 * k)}M${at(48, 10)}v${f(16 * k)}`, null, stroke(tint(c0, 0.4), 3.6, { opacity: 0.55 })),
    [[-46, 20, 66, shoe], [-25, 10, 72, barefoot], [-2, 3, 78, boot], [21, -6, 62, horseshoe], [38, -20, 46, shoe]].map(([x, y, a, draw], i) => g({ transform: `translate(${at(x, y + (i % 2 ? 4 : -4))}) rotate(${a}) scale(${f(1.3 * k * 10) / 10})` }, draw(print))),
  ];
  // recuerdos en el polo: cada uno en pie sobre (0, 0)
  const feather = [P('M0 2C-3-14-2-30 8-46', null, stroke(edge, 4.4)), P('M1-10C-13-20-11-42 11-56C16-38 15-20 1-10Z', on('#FFFFFF', tint(c0, 0.35)), stroke(edge, 2.6)), P('M1-9C0-24 3-38 9-48M-4-22l5 3M-4-31l6 3M9-24l-6 3', null, stroke(on('#8E9BD8', shade(c0, 0.1)), 2))];
  const crown = [P('M-15 2L-18-16L-8-9L0-21L8-9L18-16L15 2Z', rope, stroke(edge, 2.8)), C(0, -4, 2.8, on('#FF5D73', c0)), C(-9, -3, 1.900, on('#7FE7FF', c0)), C(9, -3, 1.900, on('#7FE7FF', c0))];
  const brush = [R(-3, -34, 6, 36, 2.500, on('#F28B30', tint(c0, 0.1)), stroke(edge, 2.6)), R(-4, -42, 8, 10, 1, on('#DDE3F5', tint(c0, 0.3)), stroke(edge, 2.4)), P('M-5-42C-7-51-1-55 2-62C7-54 7-48 5-42Z', on('#FF5D73', shade(c0, 0.1)), stroke(edge, 2.6))];
  const spyglass = [R(-7, -20, 14, 26, 2, on(c1, shade(c0, 0.25)), stroke(edge, 2.8)), R(-8.500, -24, 17, 6, 2, rope, stroke(edge, 2.6)), R(-5.500, -38, 11, 15, 2, on('#9A6238', shade(c0, 0.15)), stroke(edge, 2.6)), R(-8, -44, 16, 7, 2, rope, stroke(edge, 2.6)), E(0, -44, 7.500, 2.600, on('#8FE3FF', tint(c0, 0.45)), stroke(edge, 2))];
  const put = (kids, deg, s, turn = 0) => { const a = deg * Math.PI / 180; return g({ transform: `translate(${f(cx + (r - 2) * Math.sin(a))} ${f(cy - (r - 2) * Math.cos(a))}) rotate(${deg + turn}) scale(${f(s * k * 100) / 100})` }, kids); };
  // cordón de museo: postes dorados y cuerda que cuelga entre ellos, en una elipse inclinada
  const rx = r * 1.56, ry = r * 0.5, pole = (deg) => { const a = deg * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a) + 8 * k]; };
  const cord = (list) => list.slice(1).map((b, i) => { const [x1, y1] = pole(list[i]), [x2, y2] = pole(b), d = `M${f(x1)} ${f(y1 - 12 * k)}Q${f((x1 + x2) / 2)} ${f((y1 + y2) / 2 + 5 * k)} ${f(x2)} ${f(y2 - 12 * k)}`; return [P(d, null, stroke(edge, 9.600 * k)), P(d, null, stroke(rope, 6 * k)), P(d, null, { ...stroke(ropeDark, 6 * k), 'stroke-linecap': 'butt', 'stroke-dasharray': '2.200 5' })]; });
  const posts = (list) => list.map((deg) => { const [x, y] = pole(deg); return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(k * 100) / 100})` }, [E(0, 9, 9, 3.600, rope, stroke(edge, 2.400)), R(-2.800, -14, 5.600, 23, 2, rope, stroke(edge, 2.400)), C(0, -17, 5, rope, stroke(edge, 2.400)), C(-1.500, -18.500, 1.300, '#FFFFFF', { opacity: locked ? 0.35 : 0.9 })]); });
  const tilt = (kids) => g({ transform: `rotate(-9 ${cx} ${cy})` }, kids);
  return {
    behind: [tilt([cord([180, 225, 270, 315, 360]), posts([225, 270, 315])]), put(spyglass, 33, 1, 12), put(feather, -31, 1, -6)],
    clipped,
    front: [g({ class: anim ? 'tga-wob' : null }, put(brush, 16, 0.86, 4)), put(crown, -6, 1.1), tilt([cord([180, 138, 90, 42, 0]), posts([180, 138, 90, 42, 0])])],
  };
}

// Lo que cuelga de los ganchos. Cada sombrero se apoya en (0, 0).
const topHat = (e) => [P('M-13-2L-15-31Q0-36 15-31L13-2Z', '#4B3F8F', stroke(e, 2.800)), P('M-13.500-9Q0-5 13.500-9L13-2Q0 2-13-2Z', '#FF7A59', stroke(e, 2)), E(0, 0, 22, 5, '#5B4DA8', stroke(e, 2.800)), P('M-9-27v13', null, stroke('#FFFFFF', 2.600, { opacity: 0.45 }))];
const helmet = (e) => [R(-15, -5, 30, 9, 4, '#C9D2EE', stroke(e, 2.600)), C(0, -18, 17.500, '#F7F9FF', stroke(e, 2.800)), E(1, -17, 12.500, 10.500, '#3A4A8C', stroke(e, 2.400)), P('M-6-20Q-4-25 2-25', null, stroke('#9FE3FF', 2.800)), C(-17, -17, 3, '#FF5D73', stroke(e, 2))];
const beret = (e) => [P('M-13-1Q0 3 13-1L14-7H-14Z', '#8E2740', stroke(e, 2.600)), P('M-14-6C-32-8-26-22-6-23C16-25 32-14 25-7C20-3 4-9-14-6Z', '#D8475A', stroke(e, 2.800)), P('M-3-23l2-7', null, stroke(e, 3.600)), P('M-20-13Q-14-19-5-19', null, stroke('#FFFFFF', 2.600, { opacity: 0.45 })), g({ transform: 'translate(13 -8) rotate(30)' }, [R(-2.200, -24, 4.400, 26, 1.500, '#F2B04B', stroke(e, 2)), P('M-3.400-24Q-4-32 1-36Q5-30 3.400-24Z', '#3FA9F5', stroke(e, 2))])];
const cap = (e) => [P('M-17-3C-20-26 16-28 19-4Z', '#3FA9F5', stroke(e, 2.800)), P('M-1-20.500C-5-14-5-9-4-5M6-20.500C11-15 12-9 11-5', null, stroke('#FFFFFF', 3.400)), P('M-17-5Q-30-16-35-5Q-24 4 1 1L19-3Q4-8-17-5Z', '#FFD34D', stroke(e, 2.600)), C(3, -21, 2.200, '#FFD34D', stroke(e, 1.800))];
const crownHat = (edge = DARK_GOLD) => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.200, { opacity: 0.8 })), C(0, -1, 3.600, '#FF5D73', stroke('#8A1F3A', 1.400)), C(-12, 1.600, 2.200, '#7FE7FF'), C(12, 1.600, 2.200, '#7FE7FF')];
const medal = (e) => [P('M-9-20L0-4L9-20', null, stroke(e, 8)), P('M-9-20L0-4L9-20', null, stroke('#FF5D73', 4.600)), C(0, 4, 10, GOLD, stroke(DARK_GOLD, 2.600)), P(starD(0, 4, 6, 3), '#FFF3C4')];
const HOOKS = { ul: [43, 60], ur: [160, 60], ll: [29, 112], lr: [170, 112] };

/** El guardián entero: no lleva el cuerpo redondo de los demás. Mismas medidas, mismos ánimos y mismas señales (corona, tirita, bandera blanca). */
export function rackBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const wood = mix(pack.colors[1], '#D9853B', 0.62), I = ink(pack.colors[1], 0.5), ko = mood === 'vencido', hurt = mood === 'danado', o = (w = 3) => stroke(I, w);
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const grain = d.lin([[0, tint(wood, 0.26)], [0.55, wood], [1, shade(wood, 0.24)]]), plate = d.rad([[0, tint(wood, 0.5)], [0.7, tint(wood, 0.2)], [1, wood]]), line = shade(wood, 0.34);
  // un gancho: brazo curvo de bronce que sale del palo y acaba en bola. En `ko` cuelga hacia abajo.
  const arm = ([x, y], from) => { const k = x < 100 ? -1 : 1, path = `M${100 + k * 12} ${from}C${100 + k * 34} ${from + 16} ${x - k * 2} ${y + 30} ${x} ${y + 3}`; return [P(path, null, stroke(I, 13)), P(path, null, stroke(shade(GOLD, 0.06), 7)), P(path, null, stroke('#FFF3C4', 2, { opacity: 0.7 })), C(x, y + 2, 6, GOLD, o(2.600))]; };
  const drop = ([x, y], from) => { const k = x < 100 ? -1 : 1, path = `M${100 + k * 12} ${from}C${100 + k * 40} ${from - 10} ${x + k * 4} ${y + 6} ${x} ${y + 34}`; return [P(path, null, stroke(I, 13)), P(path, null, stroke(shade(GOLD, 0.06), 7)), P(path, null, stroke('#FFF3C4', 2, { opacity: 0.7 })), C(x, y + 36, 6, GOLD, o(2.600))]; };
  const leg = (path) => [P(path, null, stroke(I, 17)), P(path, null, stroke(wood, 11)), P(path, null, stroke(tint(wood, 0.32), 3, { opacity: 0.7 }))];
  const legs = [leg('M100 148C84 152 74 160 66 176Q62 182 54 179'), leg('M100 148C116 152 126 160 134 176Q138 182 146 179'), leg('M100 146V180')];
  const pole = [C(100, 27, 10, GOLD, o(3)), C(97, 24, 2.600, '#FFFFFF', { opacity: 0.8 }), R(88, 36, 24, 124, 7, grain, o(3.400)), P('M95 122v28M104 128v14', null, stroke(line, 2.400, { opacity: 0.7 })), R(83, 117, 34, 10, 5, GOLD, o(2.800)), P('M90 120h12', null, stroke('#FFFFFF', 2, { opacity: 0.6 }))];
  // la cara: una tabla de madera con sus vetas y dos tornillos
  const board = [P('M66 50Q100 43 134 50Q146 52 146 66V102Q146 116 133 118Q100 124 67 118Q54 116 54 102V66Q54 52 66 50Z', plate, o(3.600)), P('M62 74V66Q62 58 72 57L88 55', null, stroke('#FFFFFF', 4, { opacity: 0.5 })), P('M58 90q5 1 8 0M58 108q10 4 20 3M142 88q-6 2-10 0M141 108q-9 4-18 3M104 52q12 0 20 2', null, stroke(line, 2.200, { opacity: 0.45 })), [[62, 112], [138, 60]].map(([x, y]) => [C(x, y, 3, GOLD, stroke(I, 1.600)), P(`M${x - 1.5} ${y + 1.5}l3-3`, null, stroke(DARK_GOLD, 1.200))])];
  const cheeks = g({ fill: '#FF8F6B', opacity: 0.5 }, [E(70, 96, 7.500, 4.600), E(130, 96, 7.500, 4.600)]);
  const hang = ([x, y], kids, turn = 0, k = 1) => g({ transform: `translate(${x} ${y}) rotate(${turn}) scale(${k})` }, kids);
  const ground = E(100, 184, 58, 7, '#0B1030', { opacity: 0.25 });
  const fallen = (x, y, kids, turn, k = 1) => g({ transform: `translate(${x} ${y}) rotate(${turn}) scale(${k})` }, kids);

  if (ko) {       // los ganchos, vacíos y caídos; los sombreros, por el suelo; y una medalla para quien gana
    const eyes = [-1, 1].map((k) => P(`M${100 + k * 17 - 9} 82q9-10 18 0`, null, stroke(I, 4.600)));
    const stars = g({ transform: 'translate(100 22)' }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6)), P(starD(8, 8, 7, 3.5), '#FF9ECD', stroke('#A03A6E', 1.6))])]);
    s.appendChild(g(null, [ground, g({ transform: 'rotate(-5 100 180)' }, [drop([158, 96], 104), drop([44, 96], 104), legs, pole, board, cheeks, eyes, P('M90 100Q100 109 110 100', null, stroke(I, 4)), P('M62 67l14-5M138 67l-14-5', null, stroke(I, 4.400)), hang([100, 138], medal(I)),
      g({ transform: 'translate(44 128) rotate(-10)' }, [P('M0 6V-74', null, stroke('#6B4423', 6.5)), P('M0 6V-74', null, stroke('#C08A4E', 3)), P('M1-73Q10-80 18-73T34-71V-51Q26-55 18-51T1-51Z', '#FFFFFF', stroke('#8E9BD8', 2.6))])]),
      fallen(30, 180, topHat(I), -14, 0.85), fallen(172, 181, helmet(I), 20, 0.85), fallen(146, 190, cap(I), 6, 0.72), fallen(66, 192, beret(I), -4, 0.78), fallen(104, 193, crownHat(), 8, 0.62), stars]));
    return s;
  }

  const eyes = [-1, 1].map((k) => (hurt && k < 0 ? eye(100 + k * 18, 80, 10, { mood: 'wince', side: 1, color: NIGHT }) : g(null, [C(100 + k * 18, 80, 13, '#FFFFFF', stroke(I, 2.4)), eye(100 + k * 18 + (hurt ? 0 : 1.5), 80 + (hurt ? -1 : 1.5), 7.6, { color: NIGHT })])));
  const brow = hurt ? P('M70 66Q78 58 90 62M110 60Q122 56 132 64', null, stroke(I, 5)) : P('M68 59L92 69M132 59L108 69', null, stroke(I, 6.2));
  const mouth = hurt ? [E(102, 105, 9, 7, '#4A1230', stroke(I, 3)), E(102, 108, 5, 3, '#FF7A9A')] : [P('M78 98Q100 104 122 98Q117 116 100 116T78 98Z', '#4A1230', o(3)), P('M81 99.500Q100 105 119 99.500L117 104Q100 109 83 104Z', '#FFFFFF'), E(100, 112, 8, 3.400, '#FF7A9A')];
  const swing = (kids, i) => g({ class: animated ? 'tga-wob' : null }, kids);
  const dust = (x, y) => P(`M${x} ${y}l-5-5M${x + 7} ${y - 3}l-1-7`, null, stroke('#FFFFFF', 2.6, { opacity: 0.85 }));
  const body = g({ class: animated ? 'tga-float' : null }, [
    legs, g({ transform: hurt ? 'rotate(5 100 176)' : null }, [
      arm(HOOKS.ul, 64), arm(HOOKS.ur, 64), arm(HOOKS.ll, 104), arm(HOOKS.lr, 104), pole, board, cheeks, g({ class: animated ? 'tga-blink' : null }, eyes), brow, mouth,
      hurt ? [hang(HOOKS.ur, helmet(I), 24), hang(HOOKS.ll, beret(I), -18, 0.9)] : [hang(HOOKS.ul, swing(topHat(I)), -9), hang(HOOKS.ur, swing(helmet(I)), 8), hang(HOOKS.ll, swing(beret(I)), -6, 0.9), hang(HOOKS.lr, g({ transform: 'scale(-1 1)' }, swing(cap(I))), 4, 0.82)],
      g({ transform: `translate(${hurt ? 113 : 100} ${hurt ? 33 : 31}) rotate(${hurt ? 19 : -5})` }, crownHat()),
      hurt ? [g({ transform: 'translate(122 58) rotate(28)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]), P('M58 62c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2))] : null,
    ]),
    hurt ? [fallen(28, 42, topHat(I), -48, 0.95), fallen(176, 168, cap(I), 32, 0.82), dust(20, 62), dust(180, 138), P('M44 52q10 2 13 9', null, stroke('#FFFFFF', 2.400, { opacity: 0.7, 'stroke-dasharray': '3 5' })), P('M172 120q6 8 6 18', null, stroke('#FFFFFF', 2.400, { opacity: 0.7, 'stroke-dasharray': '3 5' }))]
      : [spark(16, 52, 6, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(186, 76, 4.5, '#FFFFFF', { class: animated ? 'tga-twinkle tga-d2' : null })],
  ]);
  s.appendChild(g(null, [ground, body]));
  return s;
}
