// Once cordilleras de Europa, como manchas con sus picos. Natural Earth; las más finas, los Apeninos y las Tierras Altas de Escocia, a mano.
import { readFileSync } from 'node:fs';
import { geoConicConformal } from 'd3-geo';
import { SITIOS } from '../datos/sitios.mjs';
import { fit } from './_geo.mjs';
import { mask } from './_raster.mjs';
import { smooth } from './espana-rios.mjs';
import { awayFrom, joined, peaks, plainLand, together } from './_europa2.mjs';

const { montanas: SHAPES } = JSON.parse(readFileSync(new URL('../datos/natural-earth.json', import.meta.url), 'utf8'));
const W = 640, project = geoConicConformal().parallels([42, 62]).rotate([-22, 0]);
const H = fit(project, [[-10.4, 36.4], [-10.5, 58], [14, 71.4], [16, 35.2], [49, 39.4], [64, 52], [64, 68.4]], W), O = { w: W, h: H, project, tol: 0.9, specks: 4 };
const HIGHLANDS = [[-6.3, 57.6], [-5, 58.7], [-3.6, 58.4], [-4.2, 57.6], [-3.2, 57.45], [-2.4, 57.1], [-3.5, 56.5], [-4.7, 56], [-5.7, 56], [-6.3, 56.7]];
const APENNINES = [[8.5, 44.4], [9.6, 44.5], [10.6, 44.2], [11.6, 43.9], [12.7, 43.1], [13.5, 42.3], [14.3, 41.6], [15.3, 40.7], [16, 40], [16.4, 39.2], [16, 38.2]];
/** La línea de los picos de cada una y su tamaño. */
const RIDGES = {
  pirineos: [[[-1.2, 42.95], [0.6, 42.65], [2.4, 42.45]], 13], 'cordillera-cantabrica': [[[-6.6, 43], [-4.8, 43.1], [-2.7, 43.05]], 12], alpes: [[[6.4, 44.4], [6.9, 45.7], [8.6, 46.6], [11, 47], [13.4, 47.2], [15.2, 47.3]], 15], apeninos: [APENNINES, 11], 'alpes-dinaricos': [[[14.6, 45.2], [16.4, 44.1], [18.4, 43.2], [19.6, 42.4]], 12],
  balcanes: [[[23, 43.2], [24.8, 42.95], [26.6, 42.95]], 11], carpatos: [[[18.2, 49.2], [20.4, 49.2], [23.4, 48.5], [25.3, 47.2], [26, 45.8], [24.2, 45.45], [22.8, 45.3]], 13], 'alpes-escandinavos': [[[7.6, 60.6], [9, 62], [12.6, 63.6], [14.8, 65.8], [17.6, 67.8], [20.6, 69]], 15], 'tierras-altas-de-escocia': [[[-5.1, 58.5], [-4.9, 57.4], [-3.4, 56.6]], 9.5],
  urales: [[[58.4, 53.4], [59.2, 56.4], [59.2, 60], [60, 63.4], [64.6, 66.6]], 14], caucaso: [[[39.6, 44], [42.4, 43.2], [45, 42.6], [47.8, 41.4]], 14],
};
/** Las que en el atlas son una tira muy fina, o no están: una franja alrededor de su línea, para que se puedan tocar. */
const BANDS = { pirineos: 8.5, 'cordillera-cantabrica': 8, balcanes: 8, apeninos: 8 };
const SAY = {
  pirineos: 'montañas entre dos países, de un mar a otro', 'cordillera-cantabrica': 'montañas junto a la costa', alpes: 'montañas en forma de arco', apeninos: 'montañas largas, a lo largo de una bota', 'alpes-dinaricos': 'montañas junto a la costa', balcanes: 'montañas cortas', carpatos: 'montañas en forma de arco, tierra adentro',
  'alpes-escandinavos': 'montañas muy largas, junto a la costa', 'tierras-altas-de-escocia': 'montañas en una isla', urales: 'montañas muy largas, de arriba abajo', caucaso: 'montañas entre dos mares',
};
export default () => {
  const base = plainLand('montanas', O, { lines: false, deco: [['velero', 40, 300, 34], ['ballena-echando-agua', 92, 128, 40]] }), dry = mask(base.land, W, H, 0.5), wide = Math.round(W / 0.5);
  const wet = (x, y) => !dry[Math.floor(y / 0.5) * wide + Math.floor(x / 0.5)], shapes = Object.entries(SHAPES).filter(([key]) => SAY[key] && !BANDS[key]).map(([key, list]) => [key, list.flatMap((polygon) => polygon.map((ring) => ring.map((p) => project(p))))]);
  const areas = together({ ...O, specks: 30 }, [['', wet], ...shapes, ['tierras-altas-de-escocia', [HIGHLANDS.map((p) => project(p))]], ...Object.entries(BANDS).map(([key, half]) => { const line = smooth(RIDGES[key][0].map((p) => project(p)), 4); return [key, (x, y) => awayFrom(line, x, y) < half]; })], []);
  return {
    w: W, h: H, project, alt: 'Mapa de Europa con once cordilleras dibujadas con sus picos, sin nombres.', under: base.layer, over: Object.values(RIDGES).map(([line, size]) => peaks([smooth(line.map((p) => project(p)), 5)], size)),
    points: Object.fromEntries(Object.entries(SITIOS['europa-montanas']).map(([key, place]) => [key, project(place)])),
    zones: Object.fromEntries(Object.entries(SAY).map(([key, say]) => [key, { d: joined(areas[key]), fill: '#E7C7A0', say }])),
  };
};
