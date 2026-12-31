// Los países de alrededor del Mediterráneo. Israel, Palestina, Siria, Serbia y el Sáhara Occidental se ven, sin zona.
import { geoConicConformal } from 'd3-geo';
import { countryMap, fit } from './_geo.mjs';
import { AROUND } from './_europa2.mjs';

const W = 640, project = geoConicConformal().parallels([32, 46]).rotate([-13, 0]);
const H = fit(project, [[-10.4, 36], [-12.2, 28.4], [-4, 48.8], [13, 49.6], [13, 25.4], [37.4, 28], [42, 42]], W, 2);
export default () => countryMap('mediterraneo', {
  w: W, h: H, project, scale: '10m', sees: AROUND, tol: 0.8, specks: 3, tiny: { monaco: [7.42, 43.74], malta: [14.4, 35.9] },
  alt: 'Mapa de los países que hay alrededor de un mar, sin nombres. Los muy pequeños llevan un aro.', deco: [['velero', 252, 232, 30], ['delfin', 385, 262, 30], ['ballena-echando-agua', 32, 120, 34]],
});
