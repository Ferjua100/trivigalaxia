// Países de Asia. Israel, Palestina, Siria y Taiwán se ven, sin zona (docs/MAPAS.md §4).
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';

const W = 640;
const project = geoAzimuthalEqualArea().rotate([-88, -28]);
const H = fit(project, [[27, 38], [40, 10], [148, 46], [141, -4], [100, -11], [92, 66]], W, 6);
export default () => countryMap('asia', {
  w: W, h: H, project, tol: 0.8, specks: 3, noRing: ['filipinas', 'corea-del-norte', 'banglades'], sees: (g) => !['124', '840', '304', '010', '076', '032', '152', '604', '254'].includes(g.id),
  alt: 'Mapa de Asia partido en países, sin nombres.', deco: [['ballena', 200, 520, 46], ['velero', 580, 330, 38]],
});
