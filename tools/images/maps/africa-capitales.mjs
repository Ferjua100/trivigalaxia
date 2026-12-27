// Veintidós capitales de África, sobre el mismo mapa que el de países.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';
import { capitals } from './_mundo2.mjs';

const W = 640, project = geoAzimuthalEqualArea().rotate([-17, -2]);
const H = fit(project, [[-22, 15], [53, -12], [10, 38.8], [20, -35.6]], W, 6), map = { w: W, h: H, project };
export default () => capitals('africa-capitales', {
  ...map, base: countryMap('africa', { ...map, tol: 0.8, specks: 3, alt: '', sees: (g) => !['124', '840', '304', '010', '036', '554', '643', '156', '254'].includes(g.id), deco: [['ballena', 110, 470, 50], ['velero', 590, 380, 42], ['delfin', 60, 330, 30]] }),
  alt: 'Mapa de África con un punto en cada capital, sin nombres. Faltan algunas capitales.',
});
