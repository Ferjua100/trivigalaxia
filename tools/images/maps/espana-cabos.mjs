// La costa de España: los cabos y las puntas, en naranja; los golfos, como un trozo de mar; las rías y el delta, con su color.
import { REGIONS, H, W, backdrop, flat, mainland, plainSpain } from './_espana.mjs';
import { smooth } from './espana-rios.mjs';
import { atlas, clearOf, joined, sayAll, spots, together } from './_europa2.mjs';
import { mask } from './_raster.mjs';

/** Hasta dónde llega cada golfo, en [lon, lat]: la tierra se quita sola. */
const GULFS = {
  'golfo-de-valencia': [[0.2, 38.8], [0.7, 39.3], [0.95, 40], [0.75, 40.62], [-0.5, 40.6], [-1, 39.6], [-0.5, 38.8]],
  'golfo-de-cadiz': [[-8.4, 37.4], [-8.4, 36.95], [-7.8, 36.45], [-6.9, 36.15], [-5.95, 36.12], [-5.6, 36.6], [-6.2, 37.6]],
  'golfo-de-vizcaya': [[-5.5, 43.3], [-5.55, 44], [-4.8, 44.7], [-3, 45.4], [-0.4, 45.4], [-0.8, 43], [-3, 42.9]],
};
const CAPE = 'una punta de tierra que entra en el mar', SAY = {
  ...sayAll({ [CAPE]: 'cabo-de-creus cabo-de-la-nao cabo-de-palos cabo-de-gata punta-de-tarifa cabo-de-finisterre punta-de-estaca-de-bares cabo-de-penas cabo-machichaco', 'una punta de tierra, en una isla': 'cabo-de-formentor' }),
  'delta-del-ebro': 'tierra llana que entra en el mar', 'rias-baixas': 'entradas de mar, largas y estrechas',
};
export default () => {
  const O = { w: W, h: H, project: mainland, scale: '10m', tol: 1, specks: 4 }, step = 0.5, dry = [flat.rings(REGIONS), atlas(O).rings()].map((rings) => mask(rings, W, H, step));
  const dots = Object.fromEntries(Object.entries(spots('espana-cabos', mainland, { says: SAY, fill: (key) => ({ 'delta-del-ebro': '#CDB8FF', 'rias-baixas': '#8FD0EE' })[key] ?? '#FF9A4D' })).filter(([key]) => !GULFS[key])), holes = Object.values(dots).map(({ circle: [x, y, r] }) => [x, y, r + 1.5]);
  const areas = together(O, [['', (x, y, i) => dry.some((land) => land[i])], ...Object.entries(GULFS).map(([key, points]) => { const line = smooth([...points, points[0]].map((p) => mainland(p)), 6), on = mask([line.slice(0, -1)], W, H, step); return [key, clearOf(holes, (x, y, i) => on[i])]; })], []);
  return {
    w: W, h: H, project: mainland, alt: 'Mapa de la costa de España: puntos naranjas en las puntas de tierra y, en azul más oscuro, trozos de mar. Sin nombres.', under: [backdrop('cabos', [['velero', 34, 200, 38], ['delfin', 560, 330, 32], ['ballena-echando-agua', 40, 470, 40]]), plainSpain('#FFF3CF', false)],
    zones: { ...dots, ...Object.fromEntries(Object.keys(GULFS).map((key) => [key, { d: joined(areas[key].slice(0, 1)), fill: '#8FD0EE', say: 'agua junto a la costa' }])) },
  };
};
