// TriviGalaxia · Arte — Planeta Golazo y su guardián.
// Un mundo que es un balón cosido a mano: cuero crema, parches azul noche y puntadas naranjas. En cada parche hay algo del campo (una portería, un banderín,
// un charco) y, en vez de anillo, una grada redonda donde la gente hace la ola. Su guardián es un portero con los guantes más grandes del espacio: si le ganas, acaba enredado en la red y te aplaude.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego. Ningún balón, equipo, escudo ni copa de verdad.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withPitch = (pack) => pack.id === 'futbol';
const WOOD = '#C08A4E', GRASS = '#5FBF6A', CROWD = ['#FFD34D', '#FF8A1F', '#7FE7FF', '#FF9ECD', '#F7F4EA', '#B5F0A0'];

/** Cinco esquinas alrededor de (x, y). `ry` aplasta el parche cuando se ve de lado. */
const corners = (x, y, r, rot = 0, ry = r) => Array.from({ length: 5 }, (_, i) => { const a = ((i * 72 - 90 + rot) * Math.PI) / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * ry]; });
const ring = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}Z`;
/** Costura: un surco y, encima, las puntadas. */
const seam = (d, edge, thread, k = 1) => [P(d, null, stroke(edge, 3.4 * k)), P(d, null, { stroke: thread, 'stroke-width': 2.4 * k, 'stroke-dasharray': `${3.4 * k} ${3.4 * k}`, 'stroke-linecap': 'butt' })];
const goal = (x, y, k, post, net) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${k})` }, [P('M-13-16H13V4H-13ZM-6-16V4M0-16V4M6-16V4M-13-10H13M-13-4H13', null, stroke(net, 1.2)), P('M-14 5V-17H14V5', null, stroke(post, 3.6))]);

/**
 * Lo propio del planeta. `face`: lleva la cara de los demás. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function pitchPlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim, face = false }) {
  const edge = ink(c1, 0.5), line = mix(c0, c1, 0.5), dark = locked ? shade(c1, 0.1) : c1, white = locked ? tint(c0, 0.2) : '#FFFFFF';
  // el balón: un parche grande de frente, cinco a medias en el borde y las costuras que los unen
  const mid = [cx - r * 0.06, cy + r * 0.02], big = corners(...mid, r * 0.44, -8), far = corners(...mid, r * 0.98, -8);
  const patches = far.map(([x, y], i) => corners(x, y, r * 0.4, -8 + 180 + i * 72));
  const near = far.map(([x, y]) => { const d = Math.hypot(x - mid[0], y - mid[1]), t = (d - r * 0.33) / d; return [mid[0] + (x - mid[0]) * t, mid[1] + (y - mid[1]) * t]; });
  const links = big.map((p, i) => `M${f(p[0])} ${f(p[1])}L${f(near[i][0])} ${f(near[i][1])}`).join('');
  const clipped = [
    seam(links, line, c2), patches.map((p) => [P(ring(p), dark), seam(ring(p), line, c2)]), P(ring(big), dark), seam(ring(big), line, c2, 1.1),
    // en el parche de frente, una portería sobre un trocito de hierba; abajo, un charco con ondas; a un lado, un banderín
    face ? null : [E(mid[0], mid[1] + r * 0.2, r * 0.27, r * 0.075, locked ? mix(c0, c1, 0.55) : GRASS), goal(mid[0], mid[1] + r * 0.1, r / 62, white, locked ? line : '#9FB6DB'),
    C(mid[0] + r * 0.13, mid[1] + r * 0.17, r * 0.062, white, stroke(edge, 1.4))],      // con cara no hay portería: ahí van los ojos
    E(cx + r * 0.5, cy + r * 0.68, r * 0.17, r * 0.06, locked ? tint(c1, 0.25) : '#7FD3FF'), P(`M${f(cx + r * 0.42)} ${f(cy + r * 0.67)}q${f(r * 0.08)} ${f(-r * 0.04)} ${f(r * 0.16)} 0`, null, stroke('#FFFFFF', 1.6, { opacity: 0.8 })),
  ];
  const top = cy - r, flag = g({ class: anim ? 'tga-wob' : null }, [P(`M${f(cx + 3)} ${f(top + 5)}V${f(top - 22)}`, null, stroke(edge, 5)), P(`M${f(cx + 3)} ${f(top + 4)}V${f(top - 22)}`, null, stroke(white, 2.2)), P(`M${f(cx + 4)} ${f(top - 23)}L${f(cx + 24)} ${f(top - 16)}L${f(cx + 4)} ${f(top - 8)}Z`, c2, stroke(edge, 2.6))]);
  // la grada: dos escalones y la gente, sentada en arco; cada tramo sube y baja un poco después que el de al lado
  const rx = r * 1.66, ry = r * 0.56, arc = (ax, ay, front) => `M${f(cx - ax)} ${cy}A${f(ax)} ${f(ay)} 0 0 ${front ? 0 : 1} ${f(cx + ax)} ${cy}`;
  const stand = (front) => {
    const s = front ? 1 : -1, n = 21, people = Array.from({ length: n }, (_, i) => { const a = (Math.PI * (i + 0.5)) / n, up = front ? Math.exp(-(((i - 6) / 2.2) ** 2)) * 6 : 0; return [cx - Math.cos(a) * rx, cy + s * Math.sin(a) * ry - 5 - up, up > 2.5, i]; });
    return g({ transform: `rotate(-11 ${cx} ${cy})` }, [
      P(arc(rx, ry, front), null, { ...stroke(edge, 21), 'stroke-linecap': 'butt' }), P(arc(rx, ry, front), null, { ...stroke(locked ? tint(c1, 0.25) : tint(c1, 0.16), 16.5), 'stroke-linecap': 'butt' }),
      P(arc(rx + 2.4, ry + 4.6, front), null, { ...stroke(locked ? tint(c1, 0.4) : tint(c1, 0.42), 4.6), 'stroke-linecap': 'butt' }),
      Array.from({ length: 7 }, (_, t) => g({ class: anim ? 'tga-bob' : null, style: anim ? `animation-delay:${f(t * 0.22)}s` : null }, people.filter(([, , , i]) => Math.floor(i / 3) === t).map(([x, y, arms, i]) => { const c = locked ? tint(c0, 0.1 * (i % 3)) : CROWD[(i * 5 + (front ? 0 : 2)) % 6]; return [arms ? P(`M${f(x - 2)} ${f(y)}l-2.400-5.500M${f(x + 2)} ${f(y)}l2.400-5.500`, null, stroke(c, 1.8)) : null, C(x, y, 3.5, c, stroke(edge, 1.5))]; }))),
    ]);
  };
  const star = [spark(cx - r * 1.3, cy - r * 1.05, 6, locked ? tint(c0, 0.1) : c2, { class: anim ? 'tga-twinkle' : null }), spark(cx + r * 1.42, cy - r * 0.92, 4, '#FFFFFF', { opacity: locked ? 0.4 : 1, class: anim ? 'tga-twinkle tga-d2' : null })];
  return { behind: [star, stand(false)], clipped, front: [flag, stand(true)] };
}

const crown = (edge = '#8A5A00') => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })), C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF')];
/** Guante enorme de portero, con la palma en (0, 0) y los dedos hacia arriba. */
const glove = (c2, I) => [
  P('M-21 18V-5Q-21-13-15-13T-9-6V-21Q-9-29-3-29T3-21V-24Q3-32 9-32T15-24V-16Q16-22 21-21T26-13V4Q26 12 20 20Z', c2, stroke(I, 3)), P('M-21 8Q-35 4-34-5Q-32-13-25-9L-18-2', c2, stroke(I, 3)), P('M-20 6V0', null, stroke(c2, 5)),
  P('M-9-6V2M3-20V-2M15-16V0', null, stroke(I, 2.2)), P('M-13 15Q-14 5 2 4T19 14Z', '#FFF3D2', stroke(I, 2.2)), R(-19, 17, 39, 12, 4, '#FFF3D2', stroke(I, 3)), P('M-12 23H6', null, stroke(c2, 3)),
];
const ballon = (x, y, r, c1, I) => [C(x, y, r, '#FFFFFF', stroke(I, 2.6)), P(ring(corners(x, y, r * 0.4)), c1), P(corners(x, y, r * 0.4).map(([a, b]) => `M${f(a)} ${f(b)}L${f(x + (a - x) * 2.2)} ${f(y + (b - y) * 2.2)}`).join(''), null, stroke(c1, 2))];

/** El guardián entero: no lleva el cuerpo de los demás. Mismas medidas, mismos nombres de ánimo y mismas señales (corona, tirita, bandera blanca). */
export function pitchBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const [c0, c1, c2] = pack.colors, ko = mood === 'vencido', hurt = mood === 'danado', I = ink(c1, 0.5), DK = '#2A2350', o = (w = 3) => stroke(I, w);
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const skin = d.rad([[0, '#FFFFFF'], [0.62, c0], [1, shade(c0, 0.16)]]);
  // la portería de atrás: palos blancos y red
  const netD = Array.from({ length: 10 }, (_, i) => `M${31 + i * 15.4} 47V172`).join('') + Array.from({ length: 8 }, (_, i) => `M17 ${60 + i * 15}H183`).join('');
  const posts = [P(netD, null, stroke('#8FA6D6', 1.5, { opacity: 0.75 })), P('M16 176V44H184V176', null, stroke(I, 11)), P('M16 176V44H184V176', null, stroke('#FFFFFF', 6))];
  const shadow = E(100, 186, 62, 7, '#0B1030', { opacity: 0.25 });
  // el cuerpo: un balón crema con parches en las mejillas y una costura en la tripa
  const body = [C(100, 116, 52, skin, o(3.4)),
    [-1, 1].map((k) => [P(`M${100 + k * 51} 108L${100 + k * 37} 112L${100 + k * 35} 131L${100 + k * 46} 139Q${100 + k * 54} 124 ${100 + k * 51} 108Z`, c1, o(2.4)), P(`M${100 + k * 39} 114L${100 + k * 37.5} 129.500L${100 + k * 45} 135`, null, { stroke: c2, 'stroke-width': 2, 'stroke-dasharray': '3 3' })]),
    P('M100 154L87 163Q100 169 113 163Z', c1, o(2.4)), P('M69 158Q75 153 82 156L87 163M131 158Q125 153 118 156L113 163', null, { stroke: c2, 'stroke-width': 2.2, 'stroke-dasharray': '3 3' }), P('M60 96Q66 80 78 74', null, stroke('#FFFFFF', 5, { opacity: 0.9 }))];
  const visor = [P('M52 92Q54 58 100 58T148 92Q124 82 100 82T52 92Z', c2, o(3.2)), P('M44 97Q52 80 100 80T156 97Q150 104 138 99Q100 88 62 99Q50 104 44 97Z', shade(c2, 0.14), o(3.2)), P('M64 76Q74 66 90 65', null, stroke('#FFFFFF', 3.4, { opacity: 0.6 }))];
  const foot = (x, y, k, a = 0) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${k} 1)` }, [P('M-9-9H5Q20-6 20 7H-9Z', tint(c1, 0.3), o(2.8)), P('M-6 8v4M3 8v4M13 8v4', null, stroke(I, 3.4)), P('M2-5l5-3M7-3l5-3', null, stroke('#FFFFFF', 2))]);
  const arm = (d2) => [P(d2, null, stroke(I, 15)), P(d2, null, stroke(shade(c0, 0.06), 9))];
  const big = (x, y, a, flip = 1, k = 1) => g({ transform: `translate(${x} ${y}) rotate(${a}) scale(${flip * k} ${k})` }, glove(c2, I));
  const white = [P('M0 0V-64', null, stroke('#6B4423', 6.5)), P('M0 0V-64', null, stroke(WOOD, 3)), P('M1-63Q10-70 18-63T34-61V-41Q26-45 18-41T1-41Z', '#FFFFFF', stroke('#8E9BD8', 2.6))];

  if (ko) {       // tumbado en la red, que le hace de hamaca; aplaude con sus guantes
    const hang = [P('M14 66Q40 176 100 180T186 66L176 62Q160 130 100 132T24 62Z', '#DCE7FA', { opacity: 0.55 }), P('M14 66Q40 176 100 180T186 66M18 78Q46 158 100 161T182 78M22 92Q54 142 100 144T178 92M34 110L52 158M56 128L76 174M84 140L92 180M116 140L108 180M144 128L124 174M166 110L148 158', null, stroke('#FFFFFF', 2.6)), P('M14 66Q40 176 100 180T186 66', null, stroke('#8FA6D6', 1.2))];
    const smile = [[-1, 1].map((k) => P(`M${100 + k * 17 - 8} 102q8-9 16 0`, null, stroke(DK, 4.2))), P('M88 112Q100 126 112 112Z', '#7A2346', o(2.6)), g({ fill: '#FF9E8A', opacity: 0.6 }, [E(70, 110, 7, 4.5), E(130, 110, 7, 4.5)])];
    s.appendChild(g(null, [shadow, P('M14 184V60M186 184V60', null, stroke(I, 12)), P('M14 184V60M186 184V60', null, stroke('#FFFFFF', 6.6)), g({ class: animated ? 'tga-float' : null }, [
      g({ transform: 'rotate(-9 100 112) translate(100 106) scale(0.86) translate(-100 -116)' }, [body, g({ transform: 'rotate(-13 100 80)' }, visor), g({ transform: 'translate(0 9)' }, smile)]), foot(150, 84, 0.95, -62), foot(163, 97, 0.95, -48), hang,
      arm('M62 128Q62 142 82 142M136 124Q140 140 120 141'), big(86, 138, 34, -1, 0.72), big(114, 137, -34, 1, 0.72), P('M100 92v-9M84 98l-6-8M116 98l6-8', null, stroke('#FFD34D', 3.4, { class: animated ? 'tga-twinkle' : null })),
    ]), g({ transform: 'translate(158 178) rotate(22) scale(0.9)' }, crown()), ballon(44, 176, 11, c1, I), g({ transform: 'translate(20 92) rotate(-10)' }, white),
    g({ transform: 'translate(92 32)' }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6)), P(starD(8, 8, 7, 3.5), '#FF9ECD', stroke('#A03A6E', 1.6))])])]));
    return s;
  }

  const eyes = [-1, 1].map((k) => (hurt && k < 0 ? eye(100 + k * 19, 110, 9, { mood: 'wince', side: 1, color: DK }) : g(null, [E(100 + k * 19, 110, 11.5, 12.5, '#FFFFFF', stroke(I, 2.2)), eye(100 + k * 19, hurt ? 115 : 111, 6.8, { color: DK })])));
  const brow = hurt ? P('M70 100Q78 92 90 97M111 95Q122 91 131 99', null, stroke(I, 4.6)) : P('M68 95L91 104M132 95L109 104', null, stroke(I, 6));
  const mouth = hurt ? [P('M86 137Q93 130 100 136T114 135', null, stroke(I, 4))] : [P('M80 130Q100 137 120 130Q118 149 100 150T80 130Z', '#7A2346', o(3)), P('M84 132.500Q100 138 116 132.500L115 137Q100 142 85 137Z', '#FFFFFF'), E(100, 146, 9, 3.4, '#FF7A9A')];
  const who = g({ class: animated ? 'tga-float' : null }, [
    hurt ? [foot(80, 172, -1), foot(121, 172, 1)] : [foot(78, 172, -1), foot(122, 172, 1)],
    hurt ? [arm('M56 124Q40 138 42 152M146 126Q162 140 158 154')] : [arm('M55 106Q40 98 36 84M145 106Q160 98 164 84')],
    g({ transform: hurt ? 'rotate(4 100 160)' : null }, [body, mouth, g({ fill: '#FF9E8A', opacity: 0.5 }, [E(72, 127, 6, 4), E(128, 127, 6, 4)]), g({ class: animated ? 'tga-blink' : null }, eyes), brow, visor, g({ transform: `translate(${hurt ? 113 : 100} ${hurt ? 50 : 48}) rotate(${hurt ? 16 : -5})` }, crown()),
      hurt ? [g({ transform: 'translate(134 74) rotate(22)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])])] : null]),
    hurt ? [big(44, 162, 196, 1, 0.9), big(158, 164, 164, -1, 0.9), P('M50 84c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2))] : [big(33, 66, -20, -1, 1.12), big(167, 66, 20, 1, 1.12), spark(66, 30, 6, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(140, 26, 4, '#FFFFFF', { class: animated ? 'tga-twinkle tga-d2' : null })],
  ]);
  s.appendChild(g(null, [posts, shadow, who, hurt ? [ballon(101, 179, 12, c1, I), P('M84 190q-6 2-10-1M118 190q6 2 10-1', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 }))] : null]));
  return s;
}
