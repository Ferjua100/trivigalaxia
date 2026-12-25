// Veinticuatro ciudades, como puntos sobre las comunidades.
import { H, W, backdrop, plainSpain, project } from './_espana.mjs';
import { CIUDADES } from '../datos/espana.mjs';
import { slug } from './claves.mjs';
import { zonesOf } from './_geo.mjs';

const places = Object.fromEntries(Object.entries(CIUDADES).map(([name, point]) => [slug(name).replace('palma-de-mallorca', 'palma'), point]));
const COASTAL = new Set(['a-coruna', 'santander', 'bilbao', 'barcelona', 'valencia', 'alicante', 'malaga', 'almeria', 'palma', 'las-palmas-de-gran-canaria', 'santa-cruz-de-tenerife', 'ceuta', 'melilla']);
export default () => ({
  w: W, h: H, project, alt: 'Mapa de España con un punto en cada ciudad, sin nombres. Hay unas islas en un recuadro, abajo a la derecha.', under: [backdrop('ciudades'), plainSpain()],
  zones: Object.fromEntries(zonesOf('espana-ciudades').map((key) => [key, { circle: [...project(places[key]), 7], fill: '#FF9A4D', say: `${COASTAL.has(key) ? 'un punto en la costa' : 'un punto en el interior'}${places[key][0] < -12 ? ', en el recuadro' : ''}`, ring: 13 }])),
});
