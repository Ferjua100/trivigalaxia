// Curvas de nivel, una cada 100 m. El monte es una función (alto en cada punto) y las curvas salen de ella: son de verdad.
import { compassRose, outline } from './_base.mjs';
import { INK, art, line, rect, scaleBar, texto, trazo } from './_planos.mjs';
import { traceAreas } from './_raster.mjs';

const W = 640, H = 520;
const river = (x) => 432 + 12 * Math.sin(x / 70), bed = (x) => 572 - (172 * Math.min(x, 545)) / 545;
const bell = (x, y, cx, cy, west, east, up, down) => Math.exp(-(((x - cx) / (x < cx ? west : east)) ** 2) / 2 - (((y - cy) / (y < cy ? up : down)) ** 2) / 2);
const ground = (x, y) => bed(x) + 95 * (1 - Math.exp(-(((y - river(x)) / 90) ** 2)));
const TOPS = [[176, 186], [416, 196]], peak = (x, y) => [bell(x, y, ...TOPS[0], 30, 65.5, 78, 84), bell(x, y, ...TOPS[1], 56.5, 104, 72, 72)];
// Las dos cimas dan justo 1200 y 900: se ajusta cuánto sube cada una.
const lift = (() => { let a = 600, b = 300; for (let i = 0; i < 30; i += 1) { a = 1200 - ground(...TOPS[0]) - b * peak(...TOPS[0])[1]; b = 900 - ground(...TOPS[1]) - a * peak(...TOPS[1])[0]; } return [a, b]; })();
export const height = (x, y) => { const [a, b] = peak(x, y); return ground(x, y) + lift[0] * a + lift[1] * b; };
const BANDS = ['#CFE7B0', '#DDEDB4', '#EDF0B6', '#F6E9AE', '#F3DA9C', '#EAC68A', '#DDB07A', '#CF9B6C'];
const LAKE = [562, 424, 58, 40];

export default () => {
  const lakeRing = Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * 2 * Math.PI, wobble = 1 + 0.08 * Math.sin(3 * a); return [LAKE[0] + LAKE[2] * wobble * Math.cos(a), LAKE[1] + LAKE[3] * wobble * Math.sin(a)]; });
  const areas = traceAreas(W, H, (x, y) => `c${Math.min(11, Math.floor(height(x, y) / 100))}`, { step: 0.5, tol: 0.3, specks: 60 });
  const bands = Object.entries(areas).sort(([a], [b]) => a.slice(1) - b.slice(1)).map(([key, rings]) => trazo(rings.map((ring) => outline(ring)).join(''), { fill: BANDS[Math.max(0, key.slice(1) - 4)], 'fill-rule': 'evenodd' }));
  // Las curvas van encima de las zonas, para que se sigan viendo cuando una se ilumina. Cada una se dibuja una vez: el contorno de lo que está más alto.
  const curves = [5, 6, 7, 8, 9, 10, 11].map((level) => trazo(traceAreas(W, H, (x, y) => (height(x, y) >= level * 100 ? 'up' : ''), { step: 0.5, tol: 0.3, specks: 60 }).up.map((ring) => outline(ring)).join(''), { fill: 'none', stroke: '#9A6236', 'stroke-width': level === 10 ? 2.4 : 1.5, 'stroke-linejoin': 'round' }));
  // La cota de cada curva, por donde cruza un camino recto que baja de cada cima.
  const marks = [[TOPS[0], [0.18, 1], [700, 800, 900, 1000, 1100]], [TOPS[1], [1, 0.3], [600, 700, 800]]].flatMap(([[x0, y0], [dx, dy], levels]) => levels.map((level) => { const k = Math.hypot(dx, dy); let t = 0; while (t < 400 && height(x0 + (dx * t) / k, y0 + (dy * t) / k) > level) t += 0.5; return [level, x0 + (dx * t) / k, y0 + (dy * t) / k]; }));
  const cota = ([level, x, y]) => [rect(x - 18, y - 8, 36, 16, { rx: 4, fill: BANDS[Math.max(0, level / 100 - 4)], 'fill-opacity': 0.95 }), texto(level, x, y, 14, { color: '#6B3F1C', peso: 700 })];
  const flow = line(`M${Array.from({ length: 54 }, (_, i) => `${i * 10},${river(i * 10).toFixed(1)}`).join('L')}`, '#4AA9DE', 9), top = ([x, y], label) => [trazo(`M${x - 9},${y + 7}L${x},${y - 9}L${x + 9},${y + 7}Z`, { fill: INK }), rect(x - 23, y + 9, 46, 19, { rx: 6, fill: '#fff', stroke: INK, 'stroke-width': 1.4 }), texto(label, x, y + 18.5, 15, { color: INK, peso: 700 })];
  const town = [246, river(246) - 25], banks = (gap) => Array.from({ length: 24 }, (_, i) => [8 + i * 20.5, river(8 + i * 20.5) + gap]);
  return {
    w: W, h: H, alt: 'Mapa de un monte con curvas de nivel, cada una con su altura en metros, y agua por la parte de abajo.',
    under: [bands, flow, trazo(outline(lakeRing), { fill: '#7CCBEF', stroke: '#3B8FBF', 'stroke-width': 2.5 })],
    over: [curves, marks.map(cota), top(TOPS[0], '1200'), top(TOPS[1], '900'), art('casas', town[0] - 13, town[1] - 6, 38), art('church', town[0] + 18, town[1] - 9, 30), line(`M${LAKE[0] - 26},${LAKE[1] - 14}q8,-7 16,0t16,0M${LAKE[0] - 4},${LAKE[1] + 18}q8,-7 16,0t16,0`, '#fff', 2.6), compassRose(604, 40, 28), scaleBar(26, 486, 100, '1 km')],
    labels: [texto('500 m', town[0], town[1] - 32, 14.5, { color: '#6B3F1C', peso: 700 }), texto('400 m', LAKE[0], LAKE[1] + 2, 15, { color: '#134B74', peso: 700 })],
    zones: {
      'cima-mas-alta': { circle: [...TOPS[0], 32], say: 'pone 1200', ring: false }, 'cima-mas-baja': { circle: [...TOPS[1], 32], say: 'pone 900', ring: false }, collado: { circle: [315, 200, 34], say: 'entre dos montes, cerca de la curva de 700', ring: false },
      'ladera-empinada': { polygon: [[72, 120], [100, 92], [136, 92], [140, 150], [140, 226], [134, 288], [96, 288], [72, 250]], say: 'curvas muy juntas' }, 'ladera-suave': { polygon: [[466, 130], [540, 96], [598, 130], [610, 210], [590, 290], [530, 310], [466, 268], [462, 200]], say: 'curvas muy separadas' },
      'valle-del-rio': { polygon: [...banks(-19), ...banks(26).reverse()], say: 'agua que corre, curvas de 500 y de 400' }, lago: { polygon: lakeRing, say: 'agua, a 400 metros' }, pueblo: { circle: [town[0], town[1] - 22, 27], say: 'casas junto al agua, a 500 metros', ring: false },
    },
  };
};
