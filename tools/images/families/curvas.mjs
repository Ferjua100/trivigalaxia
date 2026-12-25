// Montes con curvas de nivel (desde arriba) y los mismos de lado (perfil). Las dos familias salen de la misma función, así que casan.
import { C, lienzo, el, rect, texto, trazo } from './_comun.mjs';
import { outline, thin } from '../maps/_base.mjs';
import { traceAreas } from '../maps/_raster.mjs';

const W = 600, H = 440, INK = C.tinta;
const bell = (x, y, cx, cy, sx, sy = sx) => Math.exp(-(((x - cx) / sx) ** 2) / 2 - (((y - cy) / sy) ** 2) / 2), MID = [300, 220];
/** nombre → [en español, alto en (x, y), sitios desde los que se mira cada curva: [curva, x, y, ángulo]] */
const FORMS = {
  suave: ['Monte de laderas suaves', (x, y) => 90 + 450 * bell(x, y, ...MID, 128, 96), [[500, 300, 220, 0], [400, 300, 220, 60], [300, 300, 220, 120], [200, 300, 220, 200]]],
  empinada: ['Monte de laderas empinadas', (x, y) => 90 + 450 * bell(x, y, ...MID, 62, 54), [[500, 300, 220, 200], [400, 300, 220, -30], [300, 300, 220, 140], [200, 300, 220, 75]]],
  'dos-cimas': ['Monte con dos cimas', (x, y) => 90 + 450 * bell(x, y, 185, 220, 62, 74) + 350 * bell(x, y, 425, 220, 60, 70), [[500, 185, 220, 200], [400, 185, 220, 70], [300, 185, 220, 150], [400, 425, 220, 0], [300, 425, 220, 60], [200, 425, 220, 20]]],
  volcan: ['Volcán con su cráter', (x, y) => 90 + 640 * bell(x, y, ...MID, 105, 88) - 430 * bell(x, y, ...MID, 40, 34), [[400, 300, 220, 180], [500, 360, 220, 0], [400, 360, 220, 50], [300, 300, 290, 110], [200, 300, 220, 200]]],
  valle: ['Valle entre dos montes', (x, y) => { const c = 300 + 34 * Math.sin((y - 220) / 90); return 140 + 440 * (1 - Math.exp(-(((x - c) / 120) ** 2))); }, [[200, 300, 60, 0], [300, 300, 130, 0], [400, 300, 200, 0], [500, 300, 270, 0], [200, 300, 380, 180], [300, 300, 310, 180], [400, 300, 240, 180], [500, 300, 170, 180]]],
};
const BANDS = ['#CFE7B0', '#DDEDB4', '#F3EDB0', '#F6DF9E', '#EAC68A', '#DBAC76'], LEVELS = [200, 300, 400, 500];
const form = (p) => { if (!Object.hasOwn(FORMS, p)) throw new Error(`no hay ninguna forma «${p}» (hay: ${Object.keys(FORMS).join(', ')})`); return FORMS[p]; };
const river = () => Array.from({ length: 45 }, (_, i) => [300 + 34 * Math.sin((i * 10 - 220) / 90), i * 10]);

function fromAbove(p) {
  const [, height, marks] = form(p), step = 1;
  const ground = traceAreas(W, H, (x, y) => `b${Math.max(1, Math.min(5, Math.floor(height(x, y) / 100)))}`, { step, tol: 0.4, specks: 40 });
  const lines = LEVELS.map((level) => traceAreas(W, H, (x, y) => (height(x, y) >= level ? 'up' : ''), { step, tol: 0.4, specks: 40 }).up ?? []).map((rings) => trazo(rings.map((ring) => outline(ring)).join(''), { fill: 'none', stroke: '#9A6236', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  const label = ([level, x0, y0, angle]) => {
    const [dx, dy] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)], above = height(x0, y0) > level;
    let t = 0;
    while (t < 420 && height(x0 + dx * t, y0 + dy * t) > level === above) t += 0.5;
    const [x, y] = [x0 + dx * t, y0 + dy * t];
    if (x < 20 || x > W - 20 || y < 12 || y > H - 12) throw new Error(`la cota ${level} se sale del dibujo`);
    return [rect(x - 22, y - 11, 44, 22, { rx: 6, fill: '#FFF8E2' }), texto(level, x, y, 19, { color: '#6B3F1C', peso: 700 })];
  };
  return lienzo(W, H, [
    Object.entries(ground).map(([key, rings]) => trazo(rings.map((ring) => outline(ring)).join(''), { fill: BANDS[key.slice(1) - 1], 'fill-rule': 'evenodd' })), lines,
    p === 'valle' ? trazo(outline(river(), false), { fill: 'none', stroke: '#4AA9DE', 'stroke-width': 11 }) : '', marks.map(label), rect(2, 2, W - 4, H - 4, { rx: 8, fill: 'none', stroke: INK, 'stroke-width': 4 }),
  ]);
}
function fromSide(p) {
  const [, height] = form(p), top = (h) => 356 - (h - 100) * 0.66, profile = thin(Array.from({ length: 251 }, (_, i) => [70 + i * 2.1, top(Math.max(90, height((i / 250) * W, 220)))]), 0.4), base = 372;
  return lienzo(W, 400, [
    el('rect', { width: W, height: 400, fill: '#DDF1FB' }), LEVELS.map((level) => [trazo(`M64,${top(level)}H${W - 6}`, { stroke: '#8FB6CC', 'stroke-width': 2, 'stroke-dasharray': '8 7' }), texto(level, 34, top(level), 20, { color: '#6B3F1C', peso: 700 })]),
    trazo(outline([...profile, [595, base], [70, base]]), { fill: '#C9A06A' }), trazo(outline([[70, base], [595, base], [595, 400], [70, 400]]), { fill: '#8CC46C' }),
    trazo(outline(profile, false), { fill: 'none', stroke: '#5E8F43', 'stroke-width': 9, 'stroke-linejoin': 'round' }), p === 'valle' ? trazo(`M${70 + 0.5 * 525 - 26},${top(150)}h52l-8,20h-36Z`, { fill: '#4AA9DE' }) : '', rect(0, 0, 64, 400, { fill: '#fff' }), LEVELS.map((level) => texto(level, 33, top(level), 20, { color: '#6B3F1C', peso: 700 })), trazo('M64,0V400', { stroke: INK, 'stroke-width': 3 }),
  ]);
}
const forms = Object.keys(FORMS), what = forms.join(', ');
export const familias = [
  { id: 'curvas', help: `\`curvas:<forma>\`: un monte visto desde arriba, con una curva cada 100 m y su cota. Formas: ${what}. El mismo, de lado: \`perfil:<forma>\`.`, list: () => forms, names: (p) => FORMS[p]?.[0], render: fromAbove },
  { id: 'perfil', help: `\`perfil:<forma>\`: el mismo monte que \`curvas:<forma>\`, visto de lado, con las alturas a la izquierda. Formas: ${what}.`, list: () => forms, names: (p) => (FORMS[p] ? `${FORMS[p][0]}, de lado` : undefined), render: fromSide },
];
