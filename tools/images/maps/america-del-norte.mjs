// América del Norte, con América Central y el Caribe de cerca en un recuadro no: el mapa se acerca con los dedos.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';

const W = 640;
const project = geoAzimuthalEqualArea().rotate([92, -38]);
const H = fit(project, [[-128, 52], [-60, 47], [-59, 14], [-81, 6.6], [-95, 62], [-112, 20]], W, 6);
export default () => countryMap('america-del-norte', {
  w: W, h: H, project, tol: 0.8, specks: 3, sees: (g) => ['124', '840', '484', '320', '084', '222', '340', '558', '188', '591', '192', '388', '332', '214', '170', '862', '304', '630', '044', '780', '218', '604', '076', '328'].includes(g.id),
  alt: 'Mapa de América del Norte, América Central y el Caribe partido en países, sin nombres.', deco: [['ballena', 50, 560, 48], ['velero', 560, 330, 42]],
});
