// El plano de la granja: dos caminos que se cruzan, y cada sitio con su suelo (barro, surcos, espigas, agua).
import { compassRose, outline } from './_base.mjs';
import { GRASS, meadow, road, tag } from './_planos.mjs';
import { art, circulo, fence, line, rect, sites, trazo, waterLines } from './_planos2.mjs';

const W = 640, H = 500, X = [12, 152, 356, 496], Y = [12, 164, 350], TALL = [144, 146, 138], WIDE = 132;
const at = (column, row) => [X[column], Y[row], WIDE, TALL[row]];
const PLACES = {
  casa: { box: [...at(0, 0), 4], fill: '#FFE7C2', label: 'Casa', icon: 'casita', size: 82 },
  huerto: { box: [...at(1, 0), 6], fill: '#DDBB8A', label: 'Huerto', icon: 'carrot', size: 62, halo: '#EBD3AE' },
  'establo-de-las-vacas': { box: [...at(2, 0), 6], fill: '#F3C9BD', label: 'Establo|de las vacas', icon: 'cow', size: 78 },
  'cuadra-de-los-caballos': { box: [...at(3, 0), 6], fill: '#F6DFAE', label: 'Cuadra de|los caballos', icon: 'horse', size: 78 },
  pozo: { box: at(0, 1), soft: 3.4, fill: '#E4E0EA', label: 'Pozo', icon: 'pozo', size: 74 },
  gallinero: { box: [...at(1, 1), 6], fill: '#FFF0B8', label: 'Gallinero', icon: 'rooster', size: 72 },
  'redil-de-las-ovejas': { box: [...at(2, 1), 6], fill: '#CFE9A6', label: 'Redil de|las ovejas', icon: 'ewe', size: 72 },
  'estanque-de-los-patos': { box: at(3, 1), soft: 3, fill: '#A9DDF5', label: 'Estanque|de los patos', icon: 'duck', size: 58, font: 16.5 },
  pocilga: { box: [...at(0, 2), 6], fill: '#D9B79A', label: 'Pocilga', icon: 'pig', size: 72 },
  manzanos: { box: [...at(1, 2), 12], fill: '#D3EBB0', label: 'Manzanos', icon: null },
  colmenas: { box: [...at(2, 2), 12], fill: '#F4E9C4', label: 'Colmenas', icon: null },
  trigal: { box: [...at(3, 2), 4], fill: '#FBDC7C', label: 'Trigal', icon: null },
};
export default () => {
  const { zones, over, labels } = sites(PLACES, { edge: null });
  const [hx, hy] = at(1, 0), [px, py] = at(0, 2), [ax, ay] = at(1, 2), [cx, cy] = at(2, 2), [tx, ty] = at(3, 2);
  const furrows = [0, 1, 2, 3, 4].map((i) => line(`M${hx + 10},${hy + 18 + i * 27}h112`, '#C49A62', 7)), mud = [[24, 24, 17, 8], [100, 34, 18, 9], [26, 100, 15, 7], [108, 112, 14, 7]].map(([x, y, rx, ry]) => trazo(`M${px + x - rx},${py + y}a${rx},${ry} 0 1 0 ${2 * rx},0a${rx},${ry} 0 1 0 ${-2 * rx},0Z`, { fill: '#B98A66' }));
  const wheat = line([0, 1, 2, 3, 4, 5, 6].flatMap((c) => [0, 1, 2, 3, 4, 5].map((r) => `M${tx + 14 + c * 17.5},${ty + 22 + r * 21}v-11m-4,5l4,5l4,-5`)).join(''), '#D9A530', 2);
  const caps = Object.entries(PLACES).filter(([, place]) => !place.icon).map(([key]) => key), low = { manzanos: 118, colmenas: 118, trigal: 118 };
  const own = sites(Object.fromEntries(caps.map((key) => [key, { ...PLACES[key], up: low[key] - TALL[2] / 2, halo: PLACES[key].fill }]))).labels;
  return {
    w: W, h: H, alt: 'Plano de una granja vista desde arriba, con el nombre de cada sitio y dos caminos que se cruzan.',
    under: [rect(0, 0, W, H, { fill: GRASS }), road('M320,496V96M4,330H636', 36), meadow('granja', W, H, [[320, 260, 40], [78, 84, 74], [218, 84, 74], [422, 84, 74], [562, 84, 74], [78, 236, 74], [218, 236, 74], [422, 236, 74], [562, 236, 74], [160, 330, 160], [480, 330, 160], [78, 420, 74], [218, 420, 74], [422, 420, 74], [562, 420, 74], [320, 60, 40], [320, 440, 60]], 10)],
    over: [furrows, mud, wheat, waterLines([[522, 186], [590, 200], [512, 262], [600, 266]]),
      over,
      [[30, 40], [68, 32], [104, 42], [48, 76], [88, 78]].map(([x, y]) => art('manzano', ax + x, ay + y, 44)), [[34, 50], [98, 50], [66, 78]].map(([x, y]) => art('colmena', cx + x, cy + y, 50)), art('trigo', tx + 40, ty + 60, 60), art('trigo', tx + 92, ty + 60, 60),
      fence(...at(2, 1)), fence(...at(0, 2)), fence(...at(1, 1)), [at(2, 0), at(3, 0)].map(([x, y, w, h]) => [rect(x, y, w, h, { rx: 6, fill: 'none', stroke: '#B5453A', 'stroke-width': 5 }), rect(x + w / 2 - 20, y + h - 3, 40, 6, { fill: '#fff' })]),
      trazo(outline([[X[0], Y[0]], [X[0] + WIDE, Y[0]], [X[0] + WIDE, Y[0] + TALL[0]], [X[0], Y[0] + TALL[0]]]), { fill: 'none', stroke: '#C98B4F', 'stroke-width': 4, 'stroke-linejoin': 'round' }),
      [[332, 92, 5], [310, 200, 4], [326, 262, 4]].map(([x, y, r]) => circulo(x, y, r, { fill: '#D8BF86' })), compassRose(320, 54, 32), tag('Entrada', 320, 478, 17)],
    labels: [labels.filter((_, i) => PLACES[Object.keys(PLACES)[i]].icon), own], points: { entrada: [320, 446], cruce: [320, 330] }, zones,
  };
};
