// Puntos con coordenadas: primero hacia la derecha y luego hacia arriba.
import { INK, art, circulo, line, rect, shape, texto } from './_planos.mjs';

const W = 640, H = 610, S = 80, X = (x) => 84 + x * S, Y = (y) => H - 74 - y * S;
const THINGS = { '1-1': ['house', 'una casa'], '4-2': ['deciduous-tree', 'un árbol'], '2-5': ['sailboat', 'un barco'], '5-5': ['star', 'una estrella'], '0-3': ['balloon', 'un globo'], '6-0': ['dog-face', 'un perro'], '3-3': ['sunflower', 'una flor'] };
export default () => {
  const zones = {}, over = [], all = [0, 1, 2, 3, 4, 5, 6];
  for (const x of all) for (const y of all) {
    const key = `${x}-${y}`, thing = THINGS[key];
    zones[key] = { circle: [X(x), Y(y), 39.4], say: `encima del ${x} y a la altura del ${y}${thing ? `, hay ${thing[1]}` : ''}`, ring: false };
    if (thing) over.push(art(thing[0], X(x), Y(y), 54)); else over.push(circulo(X(x), Y(y), 5.5, { fill: '#6C4DF6', stroke: '#fff', 'stroke-width': 2 }));
  }
  const grid = all.map((i) => `M${X(i)},${Y(0)}V${Y(6)}M${X(0)},${Y(i)}H${X(6)}`).join('');
  return {
    w: W, h: H, alt: 'Una cuadrícula con dos ejes numerados del 0 al 6, uno hacia la derecha y otro hacia arriba, y siete dibujos puestos en algunos cruces.',
    under: [rect(0, 0, W, H, { fill: '#F3F6FF' }), rect(X(0), Y(6) - 34, 6 * S + 40, 6 * S + 34, { rx: 8, fill: '#fff' }), line(grid, '#C5D0EC', 2), line(`M${X(0)},${Y(0)}V${Y(6) - 34}M${X(0)},${Y(0)}H${X(6) + 40}`, INK, 4.5), shape(`M${X(0) - 9},${Y(6) - 30}h18l-9,-16Z`, INK), shape(`M${X(6) + 38},${Y(0) - 9}v18l16,-9Z`, INK)],
    over, labels: [all.map((i) => texto(i, X(i), Y(0) + 48, 26, { color: '#B3203A', peso: 700 })), all.map((i) => texto(i, X(0) - 52, Y(i), 26, { color: '#2456C7', peso: 700 }))], zones,
  };
};
