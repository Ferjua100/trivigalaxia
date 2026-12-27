// Veintiséis capitales, como puntos sobre los países en claro. Faltan las que quedarían pegadas a otra (docs/MAPAS.md §4).
import { geoConicConformal } from 'd3-geo';
import { fit } from './_geo.mjs';
import { plainLand, sayAll, spots } from './_europa2.mjs';

const W = 640, project = geoConicConformal().parallels([42, 60]).rotate([-10, 0]);
const H = fit(project, [[-9.8, 37], [-23.5, 63.2], [-22, 66.4], [12, 35.6], [34.6, 41], [38, 53], [15, 65.8]], W), O = { w: W, h: H, project, tol: 0.8, specks: 3 };
const SAY = sayAll({
  'un punto en una isla, en la costa': 'reikiavik dublin', 'un punto en una isla, cerca de la costa': 'londres', 'un punto en la costa': 'lisboa copenhague oslo estocolmo helsinki riga', 'un punto cerca de la costa': 'roma atenas amsterdam',
});
export default () => ({
  w: W, h: H, project, alt: 'Mapa de Europa con un punto en cada capital, sin nombres.',
  under: plainLand('capitales', O, { deco: [['velero', 60, 372, 36], ['ballena-echando-agua', 196, 92, 38], ['delfin', 258, 458, 28]] }).layer,
  zones: spots('europa-capitales', project, { r: 6.5, says: SAY, other: 'un punto en el interior' }),
});
