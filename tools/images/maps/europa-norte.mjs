// El norte de Europa: nueve países y tres mares, trazados a la vez. Lo demás se ve, sin zona. Kaliningrado va con Rusia.
import { geoConicConformal } from 'd3-geo';
import { COAST, OUTSIDE, SEA, el, fit, sprite, trazo } from './_geo.mjs';
import { atlas, foam, joined, numOf, together } from './_europa2.mjs';

const W = 640, project = geoConicConformal().parallels([56, 68]).rotate([-12, 0]);
const H = fit(project, [[-24.8, 63.4], [-24.6, 65.6], [-17, 66.8], [25.8, 71.5], [12, 53.4], [37, 57]], W), O = { w: W, h: H, project, tol: 0.5, specks: 2 };
const SEAS = [
  ['mar-baltico', [[12, 53.4], [9.9, 54.2], [9.9, 55.6], [11, 56.3], [12.7, 56.2], [14, 57], [17, 60], [17, 63], [21, 67], [26, 66.5], [23, 61.5], [31, 60.6], [31, 58.5], [22, 53]]],
  ['mar-del-norte', [[1.4, 50.95], [-2, 53], [-4, 57.5], [-3.1, 58.6], [-1.3, 60.3], [0, 61], [5, 61], [9, 60], [12.7, 58], [12.7, 56.2], [11, 56.3], [9.9, 55.6], [9.5, 53], [5, 51]]],
  ['mar-de-noruega', [[0, 61], [-1.3, 60.3], [-7, 62], [-14.5, 64.5], [-16, 65.6], [-15, 66.3], [-9, 71], [8, 72.5], [25.8, 72.5], [25.8, 70.5], [15, 66], [9, 62], [6, 60.8]]],
];
const DRESS = {
  islandia: ['#DDD0FF', 'tierra, una isla'], noruega: ['#FFCBDB', 'tierra alargada, con la costa llena de entrantes'], suecia: ['#FFF3AE', 'tierra alargada'], finlandia: ['#FFCDA8', 'tierra'], dinamarca: ['#D7EEAE', 'tierra pequeña con islas'],
  estonia: ['#DDD0FF', 'tierra pequeña, la de arriba de tres seguidas'], letonia: ['#FFCBDB', 'tierra pequeña, la del medio de tres seguidas'], lituania: ['#FFF3AE', 'tierra pequeña, la de abajo de tres seguidas'], rusia: ['#FFDB94', 'tierra muy grande, con un trozo suelto'],
  'mar-baltico': ['#9BDDE0', 'agua casi cerrada'], 'mar-del-norte': ['#A9CDF2', 'agua'], 'mar-de-noruega': ['#CFDFFB', 'agua, la zona de mar más grande'],
};
export default () => {
  const flat = atlas(O), lands = Object.keys(DRESS).slice(0, 9), nums = lands.map(numOf), others = flat.rings((g) => !nums.includes(g.id));
  const areas = together(O, [...lands.map((key, i) => [key, flat.rings((g) => g.id === nums[i])]), ['', others]], SEAS), deco = [['ballena-echando-agua', 62, 178, 42], ['velero', 92, H - 96, 38]];
  return {
    w: W, h: H, project, alt: 'Mapa del norte de Europa: varios países y tres mares, cada uno de un color, sin nombres.',
    under: [el('rect', { width: W, height: H, fill: SEA }), trazo(joined(others), { fill: OUTSIDE, stroke: COAST, 'stroke-width': 1 }), trazo(flat.borders((g) => !nums.includes(g.id)), { fill: 'none', stroke: '#BFC4BC', 'stroke-width': 0.9 })],
    over: [foam('norte', O, flat.rings(), deco), deco.map(([name, x, y, size]) => sprite(name, x, y, size))],
    zones: Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: joined(areas[key]), fill, say }])),
  };
};
