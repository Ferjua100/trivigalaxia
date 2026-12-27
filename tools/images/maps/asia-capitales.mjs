// Veintiuna capitales de Asia. No están todas: faltan las que quedarían pegadas a otra (docs/MAPAS.md §4).
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';
import { capitals } from './_mundo2.mjs';

const W = 700, project = geoAzimuthalEqualArea().rotate([-86, -28]);
const H = fit(project, [[29, 38], [42, 14], [149, 40], [128, 5], [100, -4], [86, 57]], W, 6), map = { w: W, h: H, project };
export default () => capitals('asia-capitales', {
  ...map, base: countryMap('asia', { ...map, tol: 0.8, specks: 3, alt: '', sees: (g) => !['124', '840', '304', '010', '076', '032', '152', '604', '254'].includes(g.id), deco: [['ballena', 225, 450, 46], ['velero', 356, 372, 34], ['delfin', 330, 480, 32]] }),
  alt: 'Mapa de Asia con un punto en cada capital, sin nombres. Faltan algunas capitales.',
});
