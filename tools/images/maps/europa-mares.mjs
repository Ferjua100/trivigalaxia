// Diez mares y océanos. Las fronteras entre uno y otro, a la escala de una lámina escolar; el mar de Azov y el de Mármara, sin zona.
import { geoConicConformal } from 'd3-geo';
import { countryMap, fit, waves } from './_geo.mjs';
import { outline, trazo } from './_base.mjs';
import { areaOf, mask, traceAreas } from './_raster.mjs';
import { sees as near } from './europa.mjs';

export const W = 640, project = geoConicConformal().parallels([40, 62]).rotate([-16, 0]);
export const H = fit(project, [[-13, 34], [-26, 60], [16, 73.6], [16, 32.6], [49.5, 37], [55, 60]], W);
export const sees = (g) => near(g) && !['010', '036', '554'].includes(g.id);
/** Hasta dónde llega cada uno, en [lon, lat]: el primero que contiene el punto se lo queda. La tierra se quita después. */
const REACH = [
  ['mar-caspio', [[45, 35], [57, 35], [57, 49], [45, 49]]],
  ['mar-negro', [[27.2, 41.15], [29, 41.22], [31, 40.4], [42.5, 40.4], [42.5, 45], [38, 45.35], [36.55, 45.3], [36.4, 45.1], [35, 46.4], [32, 47.5], [27.2, 47]]],
  ['', [[26, 40.2], [30.2, 40.2], [30.2, 41.2], [26, 41.2]]], ['', [[34.5, 45.2], [40, 45.2], [40, 48], [34.5, 48]]], // Mármara y Azov
  ['mar-egeo', [[22.6, 36.4], [23.2, 35.6], [24, 35.35], [26.3, 35.2], [27.2, 35.5], [28.2, 36.4], [28.6, 37.5], [27.5, 39.5], [26.6, 40.4], [27, 41.4], [22, 41.4], [22, 37.4]]],
  ['mar-adriatico', [[18.45, 40.12], [19.4, 40.3], [20.5, 41.5], [20, 43.5], [14, 46.4], [11.5, 46], [12, 43.6], [16, 41], [17.5, 40.6]]],
  ['mar-cantabrico', [[-7.8, 43], [-7.8, 44.7], [-1, 46.1], [0, 42.8]]],
  ['mar-mediterraneo', [[-5.61, 34], [-5.61, 36.6], [-2, 38.5], [3, 44], [9, 45], [12, 43], [18, 41.4], [22, 39], [27, 37.5], [37, 37.5], [37, 28], [-3, 28]]],
  ['mar-baltico', [[12, 53.4], [9.9, 54.2], [9.9, 55.6], [11, 56.3], [12.7, 56.2], [14, 57], [17, 60], [17, 63], [21, 67], [26, 66.5], [23, 61.5], [31, 60.6], [31, 58.5], [22, 53]]],
  ['mar-del-norte', [[1.4, 50.95], [-2, 53], [-4, 57.5], [-3.1, 58.6], [-1.3, 60.3], [0, 61], [5, 61], [9, 60], [12.7, 58], [12.7, 56.2], [11, 56.3], [9.9, 55.6], [9.5, 53], [5, 51]]],
  ['oceano-artico', [[-40, 66.6], [-24, 66.6], [-10, 68], [0, 69.5], [14, 69.5], [25.8, 71.1], [30, 66], [33, 63], [45, 63], [62, 65], [90, 72], [90, 82], [-40, 82]]],
  ['oceano-atlantico', [[-60, 20], [-5.61, 30], [-5.61, 38], [-7.8, 43], [-1, 46.1], [3, 47], [1.4, 50.95], [-2, 53], [-4, 57.5], [5, 61], [15, 65], [15, 69.5], [0, 69.5], [-10, 68], [-24, 66.6], [-40, 66.6], [-60, 66.6]]],
];
const SAY = {
  'mar-caspio': 'agua rodeada de tierra', 'mar-negro': 'agua casi cerrada', 'mar-egeo': 'agua llena de islas pequeñas', 'mar-adriatico': 'agua alargada entre dos costas', 'mar-cantabrico': 'agua en un golfo', 'mar-mediterraneo': 'agua entre dos continentes',
  'mar-baltico': 'agua alargada, casi cerrada', 'mar-del-norte': 'agua entre una isla y el continente', 'oceano-artico': 'agua muy abierta', 'oceano-atlantico': 'agua muy abierta',
};
const BLUES = { 'mar-caspio': '#9FD8EE', 'mar-negro': '#A9CDF2', 'mar-egeo': '#A6E3E4', 'mar-adriatico': '#A9CDF2', 'mar-cantabrico': '#9BDDE0', 'mar-mediterraneo': '#C3E9F8', 'mar-baltico': '#9BDDE0', 'mar-del-norte': '#A9CDF2', 'oceano-artico': '#D5EDF6', 'oceano-atlantico': '#B8E2F6' };
/** Los lados del contorno siguen la curva de los paralelos. */
const dense = (points) => points.flatMap((a, i) => { const b = points[(i + 1) % points.length], k = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 2); return Array.from({ length: k }, (_, j) => project([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k])); });

export default () => {
  const base = countryMap('europa', { w: W, h: H, project, sees, tol: 0.9, specks: 3, alt: '', noRing: ['andorra'] });
  const step = 0.5, land = mask(base.land, W, H, step), cols = Math.round(W / step), reach = REACH.map(([key, points]) => [key, mask([dense(points)], W, H, step)]);
  const areas = traceAreas(W, H, (x, y, c, r) => { const i = r * cols + c; return land[i] ? '' : reach.find(([, in_]) => in_[i])?.[0] ?? ''; }, { step, tol: 0.7, specks: 12 });
  // Se queda el trozo grande y los que no son una rendija entre islas.
  const zones = Object.fromEntries(REACH.filter(([key]) => key).map(([key]) => [key, { d: areas[key].filter((ring, i) => i === 0 || Math.abs(areaOf(ring)) > 14).map((ring) => outline(ring)).join(''), fill: BLUES[key], say: SAY[key] }]));
  const countries = trazo(Object.values(base.zones).map((zone) => zone.d).join(''), { fill: '#FFF3CF', stroke: '#C2BD9E', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
  return { w: W, h: H, project, alt: 'Mapa de Europa con cada mar de un azul distinto, sin nombres.', under: [base.under, countries], over: waves('mares', W, H, base.land, { gap: 58, opacity: 0.85 }), zones };
};
