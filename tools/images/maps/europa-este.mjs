// El este de Europa y los Balcanes, de cerca. Serbia y Kosovo se ven, sin zona; Crimea, con Ucrania.
import { geoConicConformal } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';

const W = 640, project = geoConicConformal().parallels([40, 54]).rotate([-25, 0]);
const H = fit(project, [[8.6, 46], [11, 37], [25, 34.7], [24, 56.3], [41.4, 48], [39, 38]], W);
export default () => {
  const map = countryMap('europa-este', {
    w: W, h: H, project, tol: 0.7, specks: 3, alt: 'Mapa del este de Europa partido en países, sin nombres.', deco: [['velero', 98, H - 62, 34], ['delfin', 452, 366, 30]],
  });
  map.zones.montenegro.fill = '#DDD0FF'; // que no se confunda con Albania
  return map;
};
