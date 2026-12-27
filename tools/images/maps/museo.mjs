// El plano del museo: se da la vuelta entera pasando de una sala a otra; al patio solo se entra desde el vestíbulo.
import { compassRose } from './_base.mjs';
import { doors, tag } from './_planos.mjs';
import { INK, art, line, rect, sites, waterLines } from './_planos2.mjs';

const W = 640, H = 500, X = [14, 167, 320, 473], Y = [14, 164, 314], WIDE = 153, TALL = 150;
const box = (column, row, wide = 1) => [X[column], Y[row], WIDE * wide, TALL];
const PLACES = {
  'sala-de-los-dinosaurios': { box: box(0, 0), fill: '#DDF0BE', label: 'Dinosaurios', icon: 't-rex' }, 'sala-de-los-animales': { box: box(1, 0), fill: '#FFE7C2', label: 'Animales', icon: 'elephant' },
  'sala-del-espacio': { box: box(2, 0), fill: '#D6D9F7', label: 'El espacio', icon: 'rocket' }, 'sala-de-los-inventos': { box: box(3, 0), fill: '#E3E6EE', label: 'Inventos', icon: 'inventos' },
  'sala-de-egipto': { box: box(0, 1), fill: '#FFE9A8', label: 'Egipto', icon: 'piramide' }, patio: { box: box(1, 1, 2), fill: '#CFE9A6', label: 'Patio', icon: 'fountain', size: 74 }, 'sala-de-pintura': { box: box(3, 1), fill: '#FFDCEB', label: 'Pintura', icon: 'artist-palette' },
  'sala-de-los-romanos': { box: box(0, 2), fill: '#FAD0C4', label: 'Romanos', icon: 'classical-building' }, vestibulo: { box: box(1, 2, 2), fill: '#F7F2E4', label: 'Vestíbulo', icon: null, up: -8 }, tienda: { box: box(3, 2), fill: '#D8F3FA', label: 'Tienda', icon: 'shopping-bags' },
};
export default () => {
  const { zones, over, labels, walls } = sites(Object.fromEntries(Object.entries(PLACES).map(([key, place]) => [key, { size: 78, ...place }])), { font: 18.5, edge: { stroke: INK, 'stroke-width': 4 } });
  const ropes = [250, 390].map((x) => [line(`M${x - 22},434V410M${x + 22},434V410`, '#C98B1E', 4), line(`M${x - 22},412q22,16 44,0`, '#C22F33', 3)]);
  return {
    w: W, h: H, alt: 'Plano de un museo visto desde arriba, con el nombre de cada sala, sus puertas y la entrada abajo.',
    under: [rect(0, 0, W, H, { fill: '#D9D5E0' }), rect(6, 6, 628, 466, { fill: '#B9B4C2' })],
    over: [[[196, 192], [196, 286], [444, 192], [444, 286]].map(([x, y]) => art('deciduous-tree', x, y, 40)), waterLines([[238, 206], [382, 206]], '#A5CC83'), over, ropes, art('entrada', 320, 348, 44), walls,
      doors([[167, 89, 0], [320, 89, 0], [473, 89, 0], [90, 164, 1], [550, 164, 1], [90, 314, 1], [550, 314, 1], [167, 389, 0], [473, 389, 0], [320, 314, 1, 44], [320, 464, 1, 60]]), compassRose(200, 346, 24)],
    labels: [labels, tag('Entrada', 320, 482, 17)], points: { entrada: [320, 446] }, zones,
  };
};
