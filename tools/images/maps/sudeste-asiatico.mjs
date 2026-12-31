// El sudeste de Asia. Se llega hasta la raya que parte Nueva Guinea en dos, para que se vea con quién linda Indonesia.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { fit } from './_geo.mjs';
import { islands } from './_mundo2.mjs';

// Singapur es una isla pegada a la punta: el redondel va un pelo más abajo, para no pisar la península.
const W = 720, project = geoAzimuthalEqualArea().rotate([-117, -8]);
const H = fit(project, [[91.5, 20], [148, -4], [97, 28.6], [118, -12.5]], W, 6);
export default () => islands('sudeste-asiatico', {
  w: W, h: H, project, tol: 0.7, specks: 3, sees: (g) => '104 764 418 116 704 458 702 360 096 608 626 156 356 050 064 524 158 344 446 036 598 585 583'.split(' ').includes(g.id), dots: { singapur: [[103.84, 1.08]] },
  alt: 'Mapa del sudeste de Asia partido en países, con muchas islas, sin nombres.', deco: [['ballena', 110, 515, 50], ['velero', 560, 170, 42], ['tortuga', 640, 280, 32], ['delfin', 300, 190, 30]],
});
