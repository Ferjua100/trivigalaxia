// Cordilleras, mesetas y valles. Las cordilleras son franjas alrededor de su línea; mesetas y valles, lo que queda entre ellas.
import { outline, trazo } from './_base.mjs';
import { H, REGIONS, W, backdrop, flat, mainland, plainSpain } from './_espana.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { smooth } from './espana-rios.mjs';
import { CORDILLERAS } from '../datos/espana.mjs';
import { slug } from './claves.mjs';

const HALF = { pirineos: 15, 'cordillera-cantabrica': 12, 'sistema-iberico': 15, 'sistema-central': 11, 'montes-de-toledo': 9, 'sierra-morena': 10, 'cordilleras-beticas': 16 };
const AREAS = {
  'macizo-galaico': [[-8.35, 43.25], [-7.3, 43.35], [-6.95, 42.75], [-7.05, 42.1], [-7.9, 42.05], [-8.35, 42.6]],
  'meseta-norte': [[-6.7, 42.8], [-5.5, 43], [-4.3, 43], [-3.5, 42.7], [-2.9, 42.1], [-2.2, 41.6], [-2.4, 41.2], [-3.1, 41], [-4.1, 40.7], [-5.2, 40.3], [-6.7, 40.4], [-6.9, 41.1], [-6.4, 41.6], [-6.7, 42.1]],
  'meseta-sur': [[-7, 39.9], [-5.9, 40.1], [-5, 40.1], [-4, 40.5], [-3.2, 40.9], [-2.2, 40.9], [-1.9, 40.2], [-1.5, 39.6], [-1.6, 38.9], [-2.4, 38.6], [-3.6, 38.5], [-4.6, 38.35], [-5.5, 38.15], [-6.7, 38.05], [-7.2, 38.9], [-7.2, 39.6]],
  'valle-del-ebro': [[-3, 42.75], [-2, 42.72], [-1.2, 42.6], [-0.2, 42.4], [0.75, 42.2], [1.1, 41.7], [0.65, 41.1], [0, 40.9], [-0.8, 41], [-1.4, 41.5], [-1.9, 42], [-2.7, 42.35]],
  'valle-del-guadalquivir': [[-3.1, 38.15], [-3.9, 38.2], [-4.8, 38.05], [-5.6, 37.85], [-6.3, 37.7], [-7.1, 37.6], [-7.1, 37.2], [-6.35, 36.6], [-5.85, 36.85], [-5, 37.15], [-4, 37.45], [-3.2, 37.75]],
};
const DRESS = {
  'macizo-galaico': ['#D9C4A0', 'montes redondeados en una esquina'], 'meseta-norte': ['#FFE9A6', 'llanura alta y grande'], 'meseta-sur': ['#FFDFA0', 'llanura alta y grande'], 'valle-del-ebro': ['#CFE89C', 'llanura baja entre montañas'], 'valle-del-guadalquivir': ['#CFE89C', 'llanura baja que se abre al mar'],
};
const RANGE = { pirineos: 'montañas muy altas, en una frontera', 'cordillera-cantabrica': 'montañas junto a la costa', 'sistema-iberico': 'montañas en diagonal', 'sistema-central': 'montañas entre dos llanuras altas', 'montes-de-toledo': 'montañas bajas y cortas', 'sierra-morena': 'montañas bajas, entre dos llanuras', 'cordilleras-beticas': 'montañas altas, cerca de la costa' };
/** Montañitas repartidas por una línea. */
function peaks(points, size) {
  const long = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1])), total = long.reduce((a, b) => a + b, 0), many = Math.max(3, Math.round(total / (size * 1.25)));
  const at = (t) => { let i = 0; while (i < long.length - 1 && t > long[i]) t -= long[i++]; const f = Math.min(1, t / long[i]); return [0, 1].map((k) => points[i][k] + (points[i + 1][k] - points[i][k]) * f); };
  const list = Array.from({ length: many }, (_, i) => at((total * (i + 0.5)) / many)).sort((a, b) => a[1] - b[1]), one = ([x, y], k) => { const h = size * (k % 2 ? 0.95 : 1.2), a = size * 0.62; return [x, y + size * 0.42, h, a]; };
  const f = (v) => v.toFixed(1);
  return [trazo(list.map((p, k) => { const [x, y, h, a] = one(p, k); return `M${f(x - a)},${f(y)}L${f(x)},${f(y - h)}L${f(x + a)},${f(y)}Z`; }).join(''), { fill: '#A5774F', stroke: '#6B4A2E', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }),
    trazo(list.map((p, k) => { const [x, y, h, a] = one(p, k); return `M${f(x - a * 0.36)},${f(y - h * 0.64)}L${f(x)},${f(y - h)}L${f(x + a * 0.36)},${f(y - h * 0.64)}L${f(x)},${f(y - h * 0.52)}Z`; }).join(''), { fill: '#fff' })];
}
export default () => {
  const ranges = Object.entries(CORDILLERAS).map(([name, points]) => [slug(name), smooth(points.map((p) => mainland(p)), 5)]).map(([key, points]) => [key, points, [Math.min(...points.map((p) => p[0])) - 18, Math.min(...points.map((p) => p[1])) - 18, Math.max(...points.map((p) => p[0])) + 18, Math.max(...points.map((p) => p[1])) + 18]]), step = 0.5, cols = Math.round(W / step);
  const land = mask(flat.rings(REGIONS), W, H, step), areas = Object.entries(AREAS).map(([key, points]) => { const line = smooth([...points, points[0]].map((p) => mainland(p)), 6); return [key, mask([line.slice(0, -1)], W, H, step)]; });
  const gap = ([key, points, [x0, y0, x1, y1]], x, y) => { if (x < x0 || x > x1 || y < y0 || y > y1) return Infinity; let best = Infinity; for (let i = 1; i < points.length; i += 1) { const [ax, ay] = points[i - 1], dx = points[i][0] - ax, dy = points[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return best / HALF[key]; };
  const shapes = traceAreas(W, H, (x, y, c, r) => {
    const i = r * cols + c;
    if (!land[i]) return '';
    let near = null, least = 1;
    for (const range of ranges) { const far = gap(range, x, y); if (far < least) [near, least] = [range[0], far]; }
    return near ?? areas.find(([, in_]) => in_[i])?.[0] ?? '';
  }, { step, tol: 0.7, specks: 40 });
  const galicia = [[-8.1, 42.9], [-7.5, 42.75], [-7.3, 42.4]].map((p) => mainland(p));
  return {
    w: W, h: H, project: mainland, alt: 'Mapa de España en relieve: cordilleras con sus picos y llanuras, sin nombres.', under: [backdrop('relieve'), plainSpain('#F3EED6', false)],
    over: [...ranges.map(([key, points]) => peaks(points, HALF[key] * 1.35)), peaks(galicia, 15)],
    zones: Object.fromEntries(Object.entries(shapes).map(([key, rings]) => [key, { d: rings.map((ring) => outline(ring)).join(''), fill: DRESS[key]?.[0] ?? '#E7C7A0', say: DRESS[key]?.[1] ?? RANGE[key], ring: false }])),
  };
};
