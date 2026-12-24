// TriviGalaxia · Arte — «El Gran Viaje»: EL ESCENARIO de los minijuegos, uno por mapa, y las caras que comparten sus personajes.
//   sceneEl(mapa, { w, h })     el fondo entero, quieto: se pinta una vez para la forma de la pantalla y no se anima nunca
//   toneOf(mapa)                los colores del mapa para lo que va encima
//   faceNodes(k, { mood })      ojos, boca y mofletes de la casa, centrados en (0, 0)
// Cada escenario usa lo de su tablero: el cielo de cera del mapa estelar, las órbitas del solar y la mesa de juguetes.
import { g, P, C, E, R, f, stroke, root, defs, tint, shade, ink, rng, starD, spark, eye, cheeks, polar } from '../core.js';

const TONES = Object.freeze({
  estelar: { sky: ['#0A0C34', '#1A1A66', '#3C2A92'], floor: ['#8A6BFF', '#4A2FB8', '#2A1A78'], accent: '#FFD23F', glow: '#9B6BFF', line: '#B7C4FF', trim: ['#7D93FF', '#3B4BC8'], ink: '#1A1452' },
  solar: { sky: ['#080B2C', '#14205E', '#3A1F72'], floor: ['#7BE7F7', '#1F8FBE', '#0E4A86'], accent: '#FFD23F', glow: '#FF9F43', line: '#9FE8FF', trim: ['#5CCBF7', '#1C6FC4'], ink: '#0B2350' },
  juguete: { sky: ['#5A50EA', '#4038C4', '#2B2496'], floor: ['#F0C98E', '#C98B4E', '#8A5424'], accent: '#FFD23F', glow: '#FF8A5B', line: '#C9C4FF', trim: ['#E8B878', '#9A6230'], ink: '#4A2A10' },
});
export const toneOf = (mapa) => TONES[mapa] ?? TONES.estelar;

/**
 * La cara de la casa. `k`: media distancia entre los ojos. mood: 'feliz' | 'sueno' | 'susto' | 'guasa' (lengua fuera) | 'esfuerzo' | 'guino' | 'pillo'
 */
export function faceNodes(k, { mood = 'feliz', color = '#2A2350', blush = '#FF8FB1' } = {}) {
  const r = k * 0.36, L = (m, o) => eye(-k, 0, r, { color, mood: m, side: -1, ...o }), D = (m, o) => eye(k, 0, r, { color, mood: m, side: 1, ...o });
  const line = (d, w = k * 0.17) => P(d, null, stroke(color, f(w)));
  const smile = line(`M${f(-k * 0.42)} ${f(k * 0.62)}Q0 ${f(k * 1.12)} ${f(k * 0.42)} ${f(k * 0.62)}`);
  const open = (w, h2) => [P(`M${f(-w)} ${f(k * 0.55)}Q0 ${f(k * 0.42)} ${f(w)} ${f(k * 0.55)}Q${f(w * 0.95)} ${f(k * 0.55 + h2)} 0 ${f(k * 0.55 + h2)}Q${f(-w * 0.95)} ${f(k * 0.55 + h2)} ${f(-w)} ${f(k * 0.55)}Z`, color), E(0, k * 0.5 + h2 * 0.78, w * 0.5, h2 * 0.26, '#FF7B93')];
  const M = {
    feliz: () => [L('open'), D('open'), smile],
    guino: () => [L('open'), D('happy'), open(k * 0.44, k * 0.6)],
    fiesta: () => [L('happy'), D('happy'), open(k * 0.5, k * 0.72)],
    sueno: () => [L('closed'), D('closed'), E(0, k * 0.8, k * 0.17, k * 0.21, color)],
    susto: () => [L('open', { ry: r * 1.45 }), D('open', { ry: r * 1.45 }), E(0, k * 0.95, k * 0.26, k * 0.34, color)],
    guasa: () => [L('wince'), D('wince'), open(k * 0.5, k * 0.5), P(`M${f(-k * 0.2)} ${f(k * 0.85)}V${f(k * 1.3)}Q0 ${f(k * 1.62)} ${f(k * 0.26)} ${f(k * 1.3)}V${f(k * 0.85)}Z`, '#FF6B8A', stroke(color, k * 0.09))],
    esfuerzo: () => [L('wince'), D('wince'), line(`M${f(-k * 0.38)} ${f(k * 0.84)}Q${f(-k * 0.2)} ${f(k * 0.66)} 0 ${f(k * 0.84)}T${f(k * 0.38)} ${f(k * 0.84)}`)],
    pillo: () => [L('open', { look: [r * 0.3, 0] }), D('open', { look: [r * 0.3, 0] }), line(`M${f(-k * 0.3)} ${f(k * 0.78)}Q${f(k * 0.1)} ${f(k * 1.02)} ${f(k * 0.46)} ${f(k * 0.56)}`)],
  };
  return g(null, [cheeks(0, k * 0.62, k * 1.42, k * 0.24, blush), ...(M[mood] ?? M.feliz)()]);
}

/** Gorro de dormir con borla, que cae hacia la derecha. Se apoya en (0, 0) con `w` de ancho. */
export const nightcap = (w, c = '#FF7AB6') => g({ transform: `scale(${f(w * 10) / 1000})` }, [
  P('M-48 0C-46 -52 -10 -84 34 -78C72 -72 88 -40 84 -8C70 -34 56 -36 48 -30C52 -18 50 -8 48 0Z', c, stroke(ink(c), 5)),
  P('M-30 -34C-16 -60 6 -70 30 -68M20 -40C36 -50 52 -50 64 -44', null, stroke(tint(c, 0.6), 7, { opacity: 0.85 })),
  R(-56, -10, 112, 22, 11, '#FFFFFF', stroke(ink(c), 5)), C(86, 0, 15, '#FFFFFF', stroke(ink(c), 5)),
]);

const dots = (rnd, n, w, h, r0, r1) => { let d = ''; for (let i = 0; i < n; i++) { const r = f(rnd.r(r0, r1)); d += `M${f(rnd() * w - r)} ${f(rnd() * h)}a${r} ${r} 0 1 0 ${f(r * 2)} 0a${r} ${r} 0 1 0 ${f(-r * 2)} 0`; } return d; };
const blob = (d, x, y, rx, ry, c, op) => E(x, y, rx, ry, d.rad([[0, c, op], [0.55, c, op * 0.4], [1, c, 0]], 0.5, 0.5, 0.5));
/** Nube de algodón: una sola silueta con su luz arriba. */
const cloud = (x, y, k, c, op = 1) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${k})`, opacity: op }, [
  P('M-120 30C-160 30 -164 -22 -122 -26C-126 -70 -66 -88 -44 -56C-26 -98 48 -96 56 -46C96 -66 134 -34 116 -4C150 6 142 34 112 32Z', c),
  P('M-108 -20C-104 -48 -74 -56 -56 -42M-34 -58C-16 -80 26 -78 40 -48M66 -40C86 -46 104 -32 104 -14', null, stroke('#FFFFFF', 7, { opacity: 0.22 })),
]);

function estelar(d, w, h, t, rnd) {
  const top = h - 118, moon = w < h ? w * 0.115 : 118;
  return [
    blob(d, w * 0.14, h * 0.2, w * 0.34, h * 0.32, '#3A6BFF', 0.5), blob(d, w * 0.92, h * 0.34, w * 0.3, h * 0.36, '#C04DD8', 0.42), blob(d, w * 0.5, h * 0.92, w * 0.6, h * 0.4, '#7B4DFF', 0.6),
    P(dots(rnd, 70, w, h * 0.86, 1.2, 2.8), '#FFFFFF', { opacity: 0.75 }), P(dots(rnd, 22, w, h * 0.8, 3, 4.6), '#CFE0FF', { opacity: 0.85 }),
    ...[[0.07, 0.42, 13], [0.3, 0.1, 10], [0.68, 0.16, 12], [0.95, 0.62, 11]].map(([x, y, r]) => spark(w * x, h * y, r, '#FFF3C4')),
    cloud(w * 0.05, h * 0.62, 1.1, '#5B45C4', 0.55), cloud(w * 0.97, h * 0.72, 1.3, '#7A3FA8', 0.5),
    // la Luna, en su rincón y con gorro
    g({ transform: `translate(${f(w - moon * 1.15)} ${f(TOP + moon * 1.75)}) rotate(-12)` }, [C(0, 0, moon * 1.5, d.rad([[0, '#FFF3C4', 0.4], [1, '#FFF3C4', 0]], 0.5, 0.5, 0.5)),
      P(`M${f(moon * 0.3)} ${f(-moon * 0.86)}A${f(moon * 0.9)} ${f(moon * 0.9)} 0 1 0 ${f(moon * 0.62)} ${f(moon * 0.66)}A${f(moon * 0.78)} ${f(moon * 0.78)} 0 0 1 ${f(moon * 0.3)} ${f(-moon * 0.86)}Z`, d.lin([[0, '#FFF6CF'], [1, '#F2B84B']]), stroke('#8A5A12', 4)),
      g({ transform: `translate(${f(-moon * 0.42)} ${f(moon * 0.08)})` }, [eye(0, 0, moon * 0.1, { mood: 'closed' }), E(moon * 0.02, moon * 0.3, moon * 0.05, moon * 0.06, '#2A2350'), E(-moon * 0.16, moon * 0.2, moon * 0.1, moon * 0.07, '#FF9E8A', { opacity: 0.6 })]),
      g({ transform: `translate(${f(-moon * 0.26)} ${f(-moon * 0.68)}) rotate(-20)` }, [nightcap(moon * 1.12, '#8F78FF')])]),
    // el suelo: un planetita de cera con cráteres y matas de cristal
    E(w / 2, h + 640, Math.max(w * 0.86, 980), 760, d.lin([[0, t.floor[0]], [0.12, t.floor[1]], [0.5, t.floor[2]]]), stroke('#C9BBFF', 5)),
    ...[[0.18, 62, 58], [0.44, 78, 40], [0.63, 44, 74], [0.86, 70, 46]].map(([x, y, r]) => g(null, [E(w * x, top + y + 26, r, r * 0.3, '#2A1A78', { opacity: 0.55 }), P(`M${f(w * x - r * 0.9)} ${f(top + y + 34)}Q${f(w * x)} ${f(top + y + 34 + r * 0.32)} ${f(w * x + r * 0.9)} ${f(top + y + 34)}`, null, stroke('#B9A6FF', 4, { opacity: 0.5 }))])),
    ...[[0.04, 1], [0.96, 0.9]].map(([x, k]) => g({ transform: `translate(${f(w * x)} ${f(top + 62)}) scale(${k})` }, [P('M-34 30L-44 -26L-26 -46L-12 26Z', '#4FD6C2', stroke('#0E5A55', 4)), P('M-16 30L-14 -58L6 -84L22 -52L18 30Z', '#7CF5C4', stroke('#0E5A55', 4)), P('M14 30L30 -18L46 -30L48 30Z', '#35B8A8', stroke('#0E5A55', 4)), P('M-8 14L-4 -52M34 14L38 -14', null, stroke('#FFFFFF', 4, { opacity: 0.6 }))])),
  ];
}

function solar(d, w, h, t, rnd) {
  const sx = w * 0.06, sy = h * 0.09, ring = (r, a, b, lw) => [E(sx, sy, r * 1.35, r, null, { stroke: b, 'stroke-width': lw + 8, opacity: 0.55 }), E(sx, sy, r * 1.35, r, null, { stroke: a, 'stroke-width': lw, opacity: 0.6 }), E(sx, sy, r * 1.35, r, null, { stroke: '#DCEBFF', 'stroke-width': 3, 'stroke-dasharray': '4 22', 'stroke-linecap': 'round', opacity: 0.55 })];
  const at = (r, deg) => { const [x, y] = polar(0, 0, r, deg); return [sx + x * 1.35, sy + y]; };
  const ball = (r, deg, k, c, more) => { const [x, y] = at(r, deg); return g({ transform: `translate(${f(x)} ${f(y)})` }, [C(5, 8, k, '#03051C', { opacity: 0.4 }), C(0, 0, k, d.rad([[0, tint(c, 0.6)], [0.5, c], [1, shade(c, 0.4)]]), stroke(ink(c), 4)), more?.(k)]); };
  let flames = ''; for (let i = 0; i < 26; i++) { const a = i * 360 / 26, [x1, y1] = polar(0, 0, 150, a - 7), [x2, y2] = polar(0, 0, i % 2 ? 232 : 200, a), [x3, y3] = polar(0, 0, 150, a + 7); flames += `M${x1} ${y1}Q${x2} ${y2} ${x3} ${y3}Z`; }
  const top = h - 104;
  return [
    blob(d, sx, sy, w * 0.7, h * 0.7, '#FF9F43', 0.38), blob(d, w * 0.95, h * 0.55, w * 0.4, h * 0.5, '#8B3FD8', 0.42),
    P(dots(rnd, 60, w, h * 0.9, 1.2, 2.8), '#FFFFFF', { opacity: 0.7 }), ...[[0.55, 0.08, 11], [0.93, 0.2, 13], [0.8, 0.7, 10]].map(([x, y, r]) => spark(w * x, h * y, r, '#FFF3C4')),
    ring(h * 0.52, '#7C4DE0', '#2A1466', 52), ring(h * 0.86, '#2F62D8', '#0A1C5C', 62),
    g({ transform: `translate(${f(sx)} ${f(sy)})` }, [P(flames, '#FF8A1F'), C(0, 0, 158, d.rad([[0, '#FFF6CF'], [0.55, '#FFD23F'], [1, '#FF9A1F']], 0.45, 0.4, 0.7), stroke('#B85E0A', 6))]),
    ball(h * 0.52, 38, 40, '#4FD6C2', (k) => E(0, 2, k * 1.7, k * 0.42, null, { stroke: '#D9FFF6', 'stroke-width': 7, transform: 'rotate(-18)' })), ball(h * 0.86, 24, 52, '#FF7A9A', (k) => P(`M${f(-k * 0.85)} -10Q0 6 ${f(k * 0.9)} -8M${f(-k * 0.7)} 20Q0 34 ${f(k * 0.7)} 20`, null, stroke('#FFC2D0', 7, { opacity: 0.8 }))),
    ball(h * 0.86, 66, 34, '#FFC34D'),
    // el suelo: un puente de luz
    P(`M${-20} ${f(top + 34)}H${f(w + 20)}V${h + 20}H-20Z`, d.lin([[0, t.floor[0]], [0.16, t.floor[1]], [1, t.floor[2]]])),
    P(`M-20 ${f(top + 34)}H${f(w + 20)}`, null, stroke('#EAFDFF', 7)), P(`M-20 ${f(top + 66)}H${f(w + 20)}`, null, stroke('#BFF6FF', 3, { opacity: 0.55, 'stroke-dasharray': '26 16' })),
    P(Array.from({ length: Math.ceil(w / 150) + 2 }, (_, i) => { const x = i * 150 - 40; return `M${x} ${f(top + 40)}L${f(w / 2 + (x - w / 2) * 1.35)} ${h + 10}`; }).join(''), null, stroke('#D6FAFF', 4, { opacity: 0.3 })),
    ...[0.03, 0.97].map((x) => g({ transform: `translate(${f(w * x)} ${f(top + 30)})` }, [R(-15, -58, 30, 64, 9, '#E6F6FF', stroke('#0B2350', 4)), C(0, -72, 20, d.rad([[0, '#FFFFFF'], [0.5, '#FFE28A'], [1, '#FFB020']]), stroke('#7A4B00', 4)), C(0, -72, 46, d.rad([[0, '#FFD23F', 0.5], [1, '#FFD23F', 0]], 0.5, 0.5, 0.5))])),
  ];
}

function juguete(d, w, h, t, rnd) {
  const top = h - 112, flags = []; const n = Math.max(6, Math.round(w / 120)), sag = 34, cols = ['#FF7A9A', '#FFD166', '#4FD6C2', '#7CC4FF', '#FFA94D'];
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = u * w, y = TOP + Math.sin(u * Math.PI) * sag; flags.push(P(`M${f(x - 30)} ${f(y - 4)}H${f(x + 30)}L${f(x)} ${f(y + 50)}Z`, cols[i % 5], stroke(ink(cols[i % 5]), 4)), i % 2 ? C(x, y + 14, 7, '#FFFFFF', { opacity: 0.8 }) : P(`M${f(x - 17)} ${f(y + 10)}H${f(x + 17)}`, null, stroke('#FFFFFF', 5, { opacity: 0.75 }))); }
  const cube = (x, y, k, c, mark) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${k})` }, [R(-44, -88, 88, 88, 14, c, stroke(ink(c), 6)), R(-32, -76, 64, 64, 8, tint(c, 0.72), stroke(shade(c, 0.3), 3)), mark]);
  const wood = (x) => `M${f(x)} ${f(top + 62)}q60 -8 130 2t140 -2`;
  return [
    blob(d, w * 0.5, h * 0.4, w * 0.6, h * 0.5, '#8E84FF', 0.55),
    P(dots(rnd, 34, w, h * 0.8, 3, 6), '#7F77F2', { opacity: 0.6 }), ...Array.from({ length: 9 }, () => P(starD(rnd() * w, 90 + rnd() * h * 0.7, rnd.r(9, 15), undefined, 5, rnd() * 90), '#7F77F2', { opacity: 0.7 })),
    R(22, 22, w - 44, h - 44, 40, null, { stroke: '#E9E6FF', 'stroke-width': 4, 'stroke-dasharray': '20 15', 'stroke-linecap': 'round', opacity: 0.4 }),
    P(`M-10 ${TOP - 2}Q${f(w / 2)} ${TOP - 2 + sag * 2} ${f(w + 10)} ${TOP - 2}`, null, stroke('#FFF1D6', 6)), flags,
    // la balda: madera, con juguetes a los lados
    R(-20, top + 22, w + 40, 26, 8, d.lin([[0, '#FFE3B8'], [1, t.floor[0]]]), stroke('#6B3F16', 5)), P(`M-20 ${f(top + 50)}H${f(w + 20)}V${h + 20}H-20Z`, d.lin([[0, t.floor[1]], [1, t.floor[2]]])),
    P(Array.from({ length: Math.ceil(w / 300) + 1 }, (_, i) => wood(i * 300 - 60)).join('') + Array.from({ length: Math.ceil(w / 300) + 1 }, (_, i) => `M${i * 300 - 180} ${f(top + 88)}q70 9 150 0t120 2`).join(''), null, stroke('#7A4A20', 4, { opacity: 0.5 })),
    cube(w * 0.045 + 14, top + 22, 0.9, '#FF7A9A', P(starD(0, -43, 24, 11), '#FFFFFF')), cube(w * 0.045 + 6, top - 57, 0.72, '#4FD6C2', C(0, -44, 18, '#FFFFFF')),
    g({ transform: `translate(${f(w * 0.96 - 22)} ${f(top + 22)})` }, [P('M0 0L-46 -56Q0 -84 46 -56Z', '#FFA94D', stroke('#6B3208', 5)), P('M-46 -56Q0 -34 46 -56Q0 -90 -46 -56Z', '#FF6B8A', stroke('#6B1230', 5)), R(-8, -112, 16, 42, 7, '#F0C98E', stroke('#6B3F16', 5)), C(0, -114, 12, '#4FD6C2', stroke('#0E5A55', 5)), P('M-26 -34Q-10 -24 10 -26', null, stroke('#FFE3B8', 6, { opacity: 0.8 }))]),
  ];
}
/** Lo que ocupa la cabecera por arriba: ahí debajo no se pone nada que haya que ver. */
let TOP = 96;
const DRAW = { estelar, solar, juguete };
/** El fondo de un minijuego. w y h: la forma del hueco, en lo que sea; se dibuja siempre a 1000 de alto y llena la caja sin deformarse. */
export function sceneEl(mapa, { w = 1366, h = 768 } = {}) {
  const H = 1000, W = Math.max(420, Math.round(H * w / h)), t = toneOf(mapa), d = defs(), svg = root(`0 0 ${W} ${H}`, { cls: 'vm-scene' });
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice'); TOP = W < 760 ? 132 : 96;
  svg.append(d.el, R(0, 0, W, H, 0, d.lin([[0, t.sky[0]], [0.55, t.sky[1]], [1, t.sky[2]]])), g(null, (DRAW[mapa] ?? estelar)(d, W, H, t, rng(`escena-${mapa}`))));
  return svg;
}
