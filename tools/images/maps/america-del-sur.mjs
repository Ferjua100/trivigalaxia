// Los doce países de América del Sur. La Guayana Francesa y las Malvinas se ven, sin zona.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';

const W = 560;
const project = geoAzimuthalEqualArea().rotate([60, 20]);
const H = fit(project, [[-86, -5], [-31, -8], [-68, 13.5], [-68, -56.5]], W, 8);
export default () => countryMap('america-del-sur', {
  w: W, h: H, project, tol: 0.8, specks: 3, sees: (g) => ['170', '862', '328', '740', '218', '604', '076', '068', '600', '858', '152', '032', '254', '238', '591', '188', '558', '780'].includes(g.id),
  alt: 'Mapa de América del Sur partido en países, sin nombres.', deco: [['ballena', 90, 470, 46], ['velero', 490, 480, 40], ['tortuga', 45, 330, 30]],
});
