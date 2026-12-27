// Oceanía, con el Pacífico entero en el centro. Los países de islas diminutas llevan un punto y un aro; Kiribati, un punto por cada uno de
// sus tres grupos de islas. La raya de puntos es el ecuador: ayuda a contar qué queda arriba y qué abajo.
import { geoAzimuthalEqualArea } from 'd3-geo';
import { fit, outline, trazo } from './_geo.mjs';
import { islands } from './_mundo2.mjs';

const W = 720, project = geoAzimuthalEqualArea().rotate([-171, 13]);
const H = fit(project, [[113, -25], [131, 5], [211, 2], [171, 15], [168, -48.5], [147, -45]], W, 6);
const equator = outline(Array.from({ length: 29 }, (_, i) => project([120 + i * 4, 0])), false);
export default () => islands('oceania', {
  w: W, h: H, project, tol: 0.6, specks: 2.5, gap: 70, sees: (g) => ['036', '554', '598', '090', '548', '242', '360', '626', '540', '608'].includes(g.id),
  dots: { samoa: [[-172.2, -13.7]], tonga: [[-175.2, -21.2]], tuvalu: [[179.2, -8.5]], kiribati: [[173, 1.4], [-171.7, -2.8], [-157.4, 1.9]], nauru: [[166.93, -0.53]], 'islas-marshall': [[171.2, 7.1]], micronesia: [[158.2, 6.9], [151.8, 7.4], [138.1, 9.5]], palaos: [[134.55, 7.5]] },
  over: trazo(equator, { fill: 'none', stroke: '#8E7CF0', 'stroke-width': 2, 'stroke-dasharray': '7 6', 'stroke-opacity': 0.8 }),
  alt: 'Mapa de Oceanía: una tierra muy grande y muchas islas en el océano, sin nombres. Una raya de puntos lo cruza de lado a lado.', deco: [['ballena', 610, 330, 54], ['velero', 640, 200, 40], ['tortuga', 470, 390, 34], ['delfin', 60, 390, 32]],
});
