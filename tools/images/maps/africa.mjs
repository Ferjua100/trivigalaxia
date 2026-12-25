// Los países de África. El Sáhara Occidental y las islas pequeñas se ven, sin zona.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';

const W = 640;
const project = geoAzimuthalEqualArea().rotate([-17, -2]);
const H = fit(project, [[-22, 15], [53, -12], [10, 38.2], [20, -35.6]], W, 6);
export default () => countryMap('africa', {
  w: W, h: H, project, tol: 0.8, specks: 3, noRing: ['togo'], sees: (g) => !['124', '840', '304', '010', '036', '554', '643', '156', '254'].includes(g.id),
  alt: 'Mapa de África partido en países, sin nombres.', deco: [['ballena', 110, 470, 50], ['velero', 590, 380, 42], ['delfin', 60, 330, 30]],
});
