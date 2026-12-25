// El mundo entero en una proyección de meridianos y paralelos rectos (estereográfica de Gall): sirve para la latitud y la longitud y
// es más alta que las redondas, que en un móvil se quedan en una tira. Se corta por el estrecho de Bering, para no partir Rusia.
import { flatAtlas } from './_base.mjs';
import { mundo } from '../families/_mapas.mjs';

const RAD = Math.PI / 180, CUT = -169; // longitud por la que se corta
const rise = (lat) => (1 + Math.SQRT1_2) * Math.tan((lat * RAD) / 2);
/** @param {number} w ancho  @param {number} north  @param {number} south latitudes de los bordes  @param {number} left  @param {number} top márgenes */
export function world(w, north, south, { left = 0, top = 0 } = {}) {
  const k = (w - left) / (2 * Math.PI * Math.SQRT1_2);
  const project = ([lon, lat]) => [left + (((lon - CUT + 720) % 360) * RAD * Math.SQRT1_2) * k, top + (rise(north) - rise(lat)) * k];
  return { project, w, h: Math.round(top + (rise(north) - rise(south)) * k), jump: (w - left) / 2 };
}
/** La Antártida: el atlas la da abierta por el corte; se cierra por el borde de abajo. */
export function antarctica({ project, h, jump }, { scale = '110m', tol = 0.8 } = {}) {
  const { topo, geoms } = mundo(scale), g = geoms.find((x) => x.id === '010');
  const [ring] = flatAtlas(topo, project, { tol, specks: 0 }).rings([g]), at = ring.findIndex((p, i) => Math.abs(p[0] - ring.at(i - 1)[0]) > jump);
  if (at < 0) throw new Error('la Antártida ya no cruza el corte');
  const open = [...ring.slice(at), ...ring.slice(0, at)].filter(([, y]) => y < h + 60);
  return [...open, [open.at(-1)[0], h + 16], [open[0][0], h + 16]];
}
