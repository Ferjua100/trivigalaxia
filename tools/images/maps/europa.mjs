// Los países de Europa. Canarias, en un recuadro. Serbia y Kosovo se ven, pero no se tocan (docs/MAPAS.md §4).
import { geoConicConformal, geoMercator } from 'd3-geo';
import { C, countryMap, el, fit } from './_geo.mjs';

export const W = 640;
export const project = geoConicConformal().parallels([40, 62]).rotate([-13, 0]);
export const H = fit(project, [[-11, 35], [-24, 64], [13, 71.5], [13, 34.2], [43, 40], [46, 60]], W);
const BOX = [12, Math.round(H * 0.5), 112, 56];
const canaries = geoMercator().fitExtent([[BOX[0] + 8, BOX[1] + 8], [BOX[0] + BOX[2] - 8, BOX[1] + BOX[3] - 8]], { type: 'MultiPoint', coordinates: [[-18.2, 27.6], [-13.4, 29.3]] });
export const inset = { has: ([lon, lat]) => lon > -19 && lon < -13.3 && lat > 27.4 && lat < 29.5, project: canaries };
export const box = el('rect', { x: BOX[0], y: BOX[1], width: BOX[2], height: BOX[3], rx: 8, fill: 'none', stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 });
/** Lo que se ve en el marco: Europa y sus vecinos. */
export const sees = (g) => !['304', '124', '840', '076', '254'].includes(g.id);

export default () => countryMap('europa', {
  w: W, h: H, project, inset, sees, tol: 0.8, specks: 3, under: box, boxes: [BOX], alt: 'Mapa de Europa partido en países, sin nombres. Las islas Canarias van en un recuadro, a la izquierda.',
  deco: [['velero', 40, 420, 30], ['ballena-echando-agua', 150, 160, 40], ['delfin', 255, 535, 24]],
});
