// El centro y el oeste de Europa, para los países diminutos: Andorra, Mónaco, San Marino, Liechtenstein, Luxemburgo y el Vaticano.
import { geoConicConformal } from 'd3-geo';
import { among, countryMap, fit } from './_geo.mjs';

const W = 640;
const project = geoConicConformal().parallels([40, 56]).rotate([-6, 0]);
const H = fit(project, [[-10.6, 52], [-9.8, 37], [24.4, 50], [15.6, 36.4], [10, 58.6]], W, 4);
export default () => countryMap('europa-de-cerca', {
  w: W, h: H, project, scale: '10m', tol: 0.9, specks: 4, sees: among(['europa'], ['504', '012', '788', 'Kosovo', '792']),
  tiny: { monaco: [7.42, 43.74], 'san-marino': [12.46, 43.94], 'ciudad-del-vaticano': [12.45, 41.9] },
  alt: 'Mapa del centro y el oeste de Europa partido en países, sin nombres. Los muy pequeños llevan un aro.', deco: [['velero', 62, 320, 40], ['delfin', 330, 590, 28]],
});
