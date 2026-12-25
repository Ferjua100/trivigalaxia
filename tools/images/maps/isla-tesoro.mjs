// La isla del tesoro, con cuadrícula de A-F y 1-6. Qué hay en cada casilla está en docs/MAPAS.md §4.
import { compassRose, outline, trazo } from './_base.mjs';
import { INK, art, line, rect, texto } from './_planos.mjs';
import { mask } from './_raster.mjs';
import { smooth } from './espana-rios.mjs';

const W = 640, S = 98, LEFT = 44, TOP = 40, H = TOP + 6 * S + 12, COLS = 'abcdef';
const THINGS = {
  a1: ['barco-pirata', 'hay un barco pirata'], c1: ['faro', 'hay un faro'], f1: ['spouting-whale', 'hay una ballena'], b2: ['hut', 'hay una cabaña'], d2: ['snow-capped-mountain', 'hay una montaña'], e2: ['cascada', 'hay una cascada'], c3: [null, 'hay un lago'], e3: ['volcano', 'hay un volcán'], b4: ['palm-tree', 'hay una palmera'], c4: ['puente', 'hay un puente'],
  d4: ['cueva', 'hay una cueva'], f4: ['skull', 'hay una calavera'], a5: ['crab', 'hay un cangrejo'], c5: ['fire', 'hay una hoguera'], e5: ['equis', 'hay una X roja'], d6: ['turtle', 'hay una tortuga'], f6: ['anchor', 'hay un ancla'],
};
const X = (c) => LEFT + c * S, Y = (r) => TOP + r * S;
export default () => {
  const coast = (points) => smooth([...points, points[0]].map(([c, r]) => [X(c), Y(r)]), 7).slice(0, -1);
  const island = coast([[1.05, 1.5], [1.7, 0.9], [2.1, 0.12], [2.9, 0.15], [3.3, 0.85], [4.2, 1.05], [5.1, 1.2], [5.35, 2.2], [5.45, 3], [5.95, 3.2], [5.9, 3.9], [5.2, 4.2], [5.15, 5.1], [4.2, 5.3], [3.1, 5.25], [2, 5.35], [1.2, 5.1], [0.7, 5.05], [0.1, 4.85], [0.12, 4.2], [0.9, 3.9], [0.95, 3]]);
  const heart = coast([[1.3, 2.2], [2, 1.35], [3, 1.2], [4.6, 1.35], [5, 2.4], [4.95, 3.6], [4.6, 4], [3.4, 4.05], [2, 4.9], [1.3, 4.6]]), lake = coast([[2.2, 2.4], [2.55, 2.2], [2.88, 2.45], [2.82, 2.8], [2.45, 2.88], [2.15, 2.7]]);
  const land = mask([island], W, H, 1), green = mask([heart], W, H, 1), at = (grid, x, y) => grid[Math.floor(y) * W + Math.floor(x)];
  const zones = {}, over = [];
  for (let r = 0; r < 6; r += 1) for (let c = 0; c < 6; c += 1) {
    const key = `${COLS[c]}${r + 1}`, [x, y] = [X(c) + S / 2, Y(r) + S / 2], thing = THINGS[key];
    zones[key] = { rect: [X(c), Y(r), S, S], say: thing?.[1] ?? (at(green, x, y) ? 'solo hay hierba' : at(land, x, y) ? 'solo hay arena' : 'solo hay mar') };
    if (thing?.[0]) over.push(art(thing[0], x, y, 74));
  }
  const grid = [...Array.from({ length: 7 }, (_, i) => `M${X(i)},${TOP}v${6 * S}`), ...Array.from({ length: 7 }, (_, i) => `M${LEFT},${Y(i)}h${6 * S}`)].join('');
  const wave = [[5.5, 1.5], [0.4, 2.4], [5.6, 4.6], [0.5, 5.5], [1.5, 5.6], [4.5, 5.7], [4.4, 0.4], [1.4, 0.35], [2.6, 5.7]].map(([c, r]) => `M${X(c) - 16},${Y(r)}q8,-8 16,0t16,0`).join('');
  return {
    w: W, h: H, alt: 'Mapa de una isla del tesoro con cuadrícula: letras de la A a la F arriba y números del 1 al 6 a la izquierda.',
    under: [rect(0, 0, W, H, { fill: '#F2DDB0' }), rect(LEFT, TOP, 6 * S, 6 * S, { fill: '#BCE5F7' }), trazo(outline(island), { fill: 'none', stroke: '#E1F5FD', 'stroke-width': 16, 'stroke-linejoin': 'round' }), trazo(outline(island), { fill: '#FFE6A8', stroke: '#D9A95A', 'stroke-width': 2.5 }), trazo(outline(heart), { fill: '#CFE8A4' }), trazo(outline(lake), { fill: '#7CCBEF', stroke: '#4A9CC9', 'stroke-width': 2 }), line(`M${X(2.5)},${Y(2.85)}Q${X(2.62)},${Y(3.2)} ${X(2.5)},${Y(3.55)}T${X(2.4)},${Y(4.3)}`, '#7CCBEF', 12), line(wave, '#fff', 3)],
    over: [line(`M${X(2.32)},${Y(2.5)}q8,-7 16,0t16,0M${X(2.44)},${Y(2.68)}q8,-7 16,0`, '#fff', 3), line(grid, '#7A5A2C', 1.6).replace('/>', ' stroke-opacity=".7"/>'), rect(LEFT, TOP, 6 * S, 6 * S, { fill: 'none', stroke: '#7A5A2C', 'stroke-width': 4 }), over, compassRose(X(5.5), Y(1.5), 30)],
    labels: [[...COLS].map((letter, c) => texto(letter.toUpperCase(), X(c) + S / 2, 21, 27, { color: INK, peso: 700 })), Array.from({ length: 6 }, (_, r) => texto(r + 1, 22, Y(r) + S / 2, 27, { color: INK, peso: 700 }))], zones,
  };
};
