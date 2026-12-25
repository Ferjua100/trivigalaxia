// El plano del zoo: cuatro columnas y tres filas, con el camino de norte a sur por el centro.
import { compassRose } from './_base.mjs';
import { GRASS, art, meadow, rect, road, rooms, tag, trazo } from './_planos.mjs';

const W = 640, H = 580, X = [16, 152, 358, 494], Y = [16, 188, 360];
const box = (column, row, ...rest) => [X[column], Y[row], 130, 138, ...rest];
const PLACES = {
  osos: box(0, 0, '#E9D6B8', 'Osos', 'bear'), jirafas: box(1, 0, '#FFE9A8', 'Jirafas', 'giraffe'), elefantes: box(2, 0, '#E3E6EE', 'Elefantes', 'elephant'), leones: box(3, 0, '#FFE0A8', 'Leones', 'lion'),
  monos: box(0, 1, '#DDF0BE', 'Monos', 'monkey'), loros: box(1, 1, '#DDF0BE', 'Loros', 'parrot'), cafeteria: box(2, 1, '#FFE0EA', 'Cafetería', 'hot-beverage'), cocodrilos: box(3, 1, '#C9EBDD', 'Cocodrilos', 'crocodile'),
  banos: box(0, 2, '#E8E0FF', 'Baños', 'restroom'), tienda: box(1, 2, '#FFE0EA', 'Tienda', 'shopping-bags'), delfines: box(2, 2, '#BFE6F8', 'Delfines', 'dolphin'), pinguinos: box(3, 2, '#DFF2FB', 'Pingüinos', 'penguin'),
};
export default () => {
  const { zones, over, labels } = rooms(Object.fromEntries(Object.entries(PLACES).map(([key, place]) => [key, [...place, 74]])), { wall: false });
  for (const zone of Object.values(zones)) zone.rect = [...zone.rect, 16];
  const fences = Object.values(zones).map(({ rect: [x, y, w, h] }) => rect(x, y, w, h, { rx: 16, fill: 'none', stroke: '#9A6A3A', 'stroke-width': 4 }));
  return {
    w: W, h: H, alt: 'Plano de un zoo visto desde arriba, con el nombre de cada sitio y un camino por el centro.',
    under: [rect(0, 0, W, H, { fill: GRASS }), road('M320,560V171M16,171H624M16,343H624M16,514H624', 32), art('evergreen-tree', 40, 552, 40), art('deciduous-tree', 110, 550, 44), art('deciduous-tree', 530, 550, 44), art('evergreen-tree', 600, 552, 40), meadow('zoo', W, H, [[320, 250, 300], [320, 548, 90], [60, 60, 130], [580, 60, 130], [60, 420, 120], [580, 420, 120], [75, 550, 66], [566, 550, 66]], 8)],
    over: [over, fences, compassRose(320, 58, 32), tag('Entrada', 320, 562, 18), trazo('M272,540h16v-26h64v26h16', { fill: 'none', stroke: '#9A6A3A', 'stroke-width': 6, 'stroke-linejoin': 'round' })], labels,
    points: { entrada: [320, 526], 'cruce-norte': [320, 171], 'cruce-sur': [320, 343] }, zones,
  };
};
