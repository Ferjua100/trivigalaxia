// El parque: el estanque en medio, un sitio en cada rumbo y una puerta en cada lado.
import { compassRose } from './_base.mjs';
import { GRASS, INK, line, meadow, rect, road, spots } from './_planos.mjs';

const W = 640, H = 640, LAND = '#EEF7DC';
const PLACES = {
  estanque: [338, 320, 66, '#BFE6F8', 'Estanque', 'duck', 62], quiosco: [320, 112, 62, LAND, 'Quiosco', 'quiosco', 72], escenario: [544, 116, 64, LAND, 'Escenario', 'escenario', 76], 'pista-de-patinaje': [540, 320, 66, '#E4F4FB', 'Patinaje', 'patinaje', 92], columpios: [540, 526, 64, LAND, 'Columpios', 'columpios', 76],
  fuente: [320, 528, 62, LAND, 'Fuente', 'fountain', 72], arenero: [100, 526, 64, LAND, 'Arenero', 'arenero', 76], merendero: [96, 320, 62, LAND, 'Merendero', 'merendero', 74], tobogan: [100, 116, 64, LAND, 'Tobogán', 'playground-slide', 74], roble: [216, 320, 46, '#DDF0BE', 'Roble', 'deciduous-tree', 58],
};
export default () => {
  const { zones, over, labels } = spots(PLACES, { font: 18.5 });
  zones['pista-de-patinaje'].say = 'pone «Patinaje» y hay una pista';
  const gate = (x, y, turn) => { const flat = turn ? [x - 5, y - 26, 10, 52] : [x - 26, y - 5, 52, 10]; return [rect(...flat, { fill: '#EBD6A4' }), turn ? line(`M${x - 8},${y - 26}h16M${x - 8},${y + 26}h16`, INK, 5) : line(`M${x - 26},${y - 8}v16M${x + 26},${y - 8}v16`, INK, 5)]; };
  return {
    w: W, h: H, alt: 'Plano de un parque visto desde arriba, con agua en el centro, el nombre de cada sitio y una puerta en cada lado.',
    under: [rect(0, 0, W, H, { fill: '#CFE6B4' }), rect(9, 9, W - 18, H - 18, { rx: 14, fill: GRASS, stroke: '#7FAE62', 'stroke-width': 6 }), road('M320,8V632M8,320H632M320,320', 24), road('M100,116L544,116L540,526L100,526Z', 18), meadow('parque', W, H, [...Object.values(PLACES), [216, 212, 40], [320, 212, 24], [320, 420, 24], [430, 320, 24], [100, 212, 18], [100, 420, 18], [540, 212, 18], [540, 420, 18], [210, 116, 18], [432, 116, 18], [210, 526, 18], [432, 526, 18]], 40)],
    over: [gate(320, 9), gate(320, 631), gate(9, 320, 1), gate(631, 320, 1), over, compassRose(216, 214, 32)], labels,
    points: { 'puerta-norte': [320, 26], 'puerta-sur': [320, 612], 'puerta-este': [616, 320], 'puerta-oeste': [24, 320] }, zones,
  };
};
