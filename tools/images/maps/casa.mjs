// El plano de una casa. A la terraza se sale por el salón.
import { doors, line, meadow, rect, road, rooms, tag, GRASS } from './_planos.mjs';

const W = 640, H = 500;
const ROOMS = {
  cocina: [20, 20, 180, 170, '#FFF0B8', 'Cocina', 'cooking'], salon: [200, 20, 230, 170, '#FFE0D0', 'Salón', 'couch-and-lamp'], terraza: [430, 20, 190, 170, '#D9F0C4', 'Terraza', 'potted-plant'], pasillo: [20, 190, 600, 60, '#F7F2E4', 'Pasillo'],
  'dormitorio-pequeno': [20, 250, 172, 180, '#DDE7FF', 'Dormitorio pequeño', 'teddy-bear'], recibidor: [192, 250, 124, 180, '#FFE0EA', 'Recibidor', 'coat'], bano: [316, 250, 112, 180, '#D8F3FA', 'Baño', 'bathtub'], 'dormitorio-grande': [428, 250, 192, 180, '#E8E0FF', 'Dormitorio grande', 'bed'],
};
export default () => {
  const { zones, over, labels } = rooms(Object.fromEntries(Object.entries(ROOMS).map(([key, room]) => [key, [...room, ...(room[6] ? [76] : [])]])), { font: 18 });
  return {
    w: W, h: H, alt: 'Plano de una casa visto desde arriba, con el nombre de cada habitación.',
    under: [rect(0, 0, W, H, { fill: GRASS }), road('M254,430V496', 30), meadow('casa', W, H, [[320, 200, 310], [60, 200, 280], [580, 200, 280], [254, 470, 30], [370, 472, 74]], 14)],
    over: [over, doors([[110, 190, 1], [290, 190, 1], [430, 104, 0, 56], [106, 250, 1], [254, 250, 1, 50], [372, 250, 1], [524, 250, 1], [254, 430, 1, 40]]), line('M440,30h170M440,30v30M610,30v148M440,178h170', '#8DB56B', 3), tag('Puerta de la calle', 366, 460, 17)],
    labels, points: { 'puerta-de-la-calle': [254, 456], 'pasillo-centro': [390, 220] }, zones,
  };
};
