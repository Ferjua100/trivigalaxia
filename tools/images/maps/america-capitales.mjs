// Diecinueve capitales de América, de Ottawa a Buenos Aires.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { fit } from './_geo.mjs';
import { capitals, painted } from './_mundo2.mjs';

const W = 640, project = geoAzimuthalEqualArea().rotate([80, -5]);
const H = fit(project, [[-112, 30], [-33, -8], [-80, 48.5], [-65, -39.5]], W, 6), map = { w: W, h: H, project };
const AMERICA = '124 840 484 320 084 222 340 558 188 591 192 388 332 214 630 044 780 170 862 328 740 254 218 604 076 068 600 858 152 032 238 136 796 052 662 670 308 212 659 028 312 474 531 533 850 092 660 500'.split(' ');
export default () => capitals('america-capitales', {
  ...map, base: painted('america-capitales', { ...map, sees: (g) => AMERICA.includes(g.id), plain: ['238'], deco: [['ballena', 110, 470, 50], ['velero', 505, 190, 42], ['tortuga', 70, 380, 32], ['delfin', 590, 640, 34]] }),
  alt: 'Mapa de América con un punto en cada capital, sin nombres. Faltan algunas capitales.',
});
