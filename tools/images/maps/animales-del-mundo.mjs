// Dieciséis animales, cada uno donde vive en libertad (o donde se cría): datos/sitios.mjs. El mapa, Natural Earth por world-atlas (dominio público).
import { plainWorld } from './mundo-lineas.mjs';
import { world } from './_mundo.mjs';
import { SITIOS } from '../datos/sitios.mjs';
import { INK, art, circulo } from './_planos2.mjs';

const R = 27, map = world(640, 83, -84), { project, w: W, h: H } = map;
/** clave → [dibujo, lo que se oye: cómo es, sin su nombre, color del redondel] */
const LOOK = {
  'oso-polar': ['polar-bear', 'grande, de pelo blanco', '#E4F5FD'], alce: ['moose', 'cuernos anchos como palas', '#E6F3CC'], bisonte: ['bison', 'marrón, con mucho pelo en la cabeza y cuernos cortos', '#FFF0C4'], 'tortuga-gigante': ['turtle', 'lleva un caparazón', '#D6F1EE'],
  perezoso: ['sloth', 'brazos muy largos, colgado de una rama', '#DDF0BE'], llama: ['llama', 'cuello largo y mucha lana', '#F6E3CF'], reno: ['reno', 'cuernos largos y finos, con el morro claro', '#E8E0FF'], dromedario: ['camel', 'una joroba', '#FFE9A8'], gorila: ['gorilla', 'negro y muy fuerte, camina con los nudillos', '#DDF0BE'], leon: ['lion', 'melena alrededor de la cara', '#FFE3B8'],
  camello: ['two-hump-camel', 'dos jorobas', '#FFF0C4'], panda: ['panda', 'blanco y negro, con manchas en los ojos', '#DDF0BE'], tigre: ['tiger', 'naranja con rayas negras', '#FFE0C4'], orangutan: ['orangutan', 'pelo naranja y brazos largos', '#E3F0C9'], canguro: ['kangaroo', 'salta con las patas de atrás y tiene una cola gruesa', '#FFE3CF'], pinguino: ['penguin', 'negro y blanco, de pie sobre el hielo', '#E4F5FD'],
};
/** Los redondeles se apartan lo justo para no pisarse; el sitio de verdad queda siempre dentro. */
function spread(sites) {
  const spots = sites.map((site) => [...site]);
  for (let turn = 0; turn < 600; turn += 1) {
    spots.forEach((a, i) => spots.forEach((b, j) => { if (j <= i) return; const dx = b[0] - a[0], dy = b[1] - a[1], far = Math.hypot(dx, dy) || 1, push = (2 * R + 3 - far) / 2; if (push > 0) { a[0] -= (dx / far) * push; a[1] -= (dy / far) * push; b[0] += (dx / far) * push; b[1] += (dy / far) * push; } }));
    spots.forEach((p, i) => { const dx = p[0] - sites[i][0], dy = p[1] - sites[i][1], far = Math.hypot(dx, dy), most = R - 6; if (far > most) { p[0] = sites[i][0] + (dx / far) * most; p[1] = sites[i][1] + (dy / far) * most; } p[1] = Math.min(H - R - 4, Math.max(R + 4, p[1])); });
  }
  return spots;
}
export default () => {
  const keys = Object.keys(LOOK), spots = spread(keys.map((key) => project(SITIOS['animales-del-mundo'][key])));
  return {
    w: W, h: H, project, alt: 'Mapa del mundo con dieciséis dibujos redondos, cada uno en el sitio donde vive. Sin nombres.', under: plainWorld('animales-del-mundo', map),
    over: keys.map((key, i) => [circulo(...spots[i], R, { fill: 'none', stroke: INK, 'stroke-width': 2 }), art(LOOK[key][0], ...spots[i], 43)]),
    zones: Object.fromEntries(keys.map((key, i) => [key, { circle: [...spots[i], R], fill: LOOK[key][2], say: LOOK[key][1], ring: false }])),
  };
};
