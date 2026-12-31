// Veintitrés islas, con su costa entera: Borneo, Nueva Guinea, La Española e Irlanda no llevan ninguna raya dentro.
import { circlePoints, outline } from './_base.mjs';
import { BRIGHT, DOT, coast, physical, wide } from './_mundo2.mjs';
import { zonesOf } from './_geo.mjs';
import { areaOf } from './_raster.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const map = wide(780, 83, -54), { project, w, h } = map, PLACES = SITIOS['mundo-islas'];
/** Las que a esta escala son un punto: uno por isla grande, con el aro en el centro. */
const SPECKS = { 'islas-galapagos': [[-90.9, -0.6]], 'isla-de-pascua': [[-109.35, -27.12]], 'islas-hawai': [[-155.5, 19.6], [-158, 21.5]] };
const SMALL = ['irlanda', 'terranova', 'sri-lanka', 'tasmania', 'luzon'];
const holds = (ring, [x, y]) => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd; return odd; };
export default () => {
  const rings = coast(map, { tol: 0.45, specks: 1.5 }), taken = [];
  const zones = Object.fromEntries(zonesOf('mundo-islas').map((key, i) => {
    if (SPECKS[key]) return [key, { d: SPECKS[key].map((p) => outline(circlePoints(...project(p), 3.4, 14))).join(''), at: project(PLACES[key]), fill: DOT, ring: (13 * w) / 640, say: 'muy pequeña, sola en el océano' }];
    const ring = rings.find((r) => holds(r, project(PLACES[key])));
    if (!ring) throw new Error(`mundo-islas: no encuentro la costa de «${key}»`);
    taken.push(ring);
    const size = Math.abs(areaOf(ring));
    return [key, { d: outline(ring), fill: BRIGHT[i % BRIGHT.length], ...(!SMALL.includes(key) && { ring: false }), say: `isla ${size > 3000 ? 'enorme' : size > 220 ? 'grande' : size > 70 ? 'mediana' : 'pequeña'}` }];
  }));
  return {
    w, h, project, alt: 'Mapa del mundo con veintitrés islas en colores, sin nombres ni fronteras.', zones,
    under: physical('mundo-islas', map, rings, { fill: '#ECEDE2', edge: '#B3BBA9', deco: [['ballena', 330, 335, 38], ['velero', 60, 210, 32], ['tortuga', 555, 350, 28]], boxes: Object.values(SPECKS).map(([p]) => { const [x, y] = project(p); return [x - 16, y - 16, 32, 32]; }) }),
  };
};
