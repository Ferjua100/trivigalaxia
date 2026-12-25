// El plano del cole, visto desde arriba y con el norte arriba. Los rótulos se ven: leer el plano es parte del juego.
import { compassRose } from './_base.mjs';
import { GRASS, INK, art, circulo, doors, line, meadow, rect, road, rooms, tag, texto } from './_planos.mjs';

const W = 640, H = 520;
const ROOMS = {
  biblioteca: [12, 24, 128, 124, '#FFE7C2', 'Biblioteca', 'books'], 'clase-de-1': [140, 24, 122, 124, '#DDE7FF', 'Clase de 1.º', 'pencil'], 'clase-de-2': [262, 24, 122, 124, '#E8E0FF', 'Clase de 2.º', 'crayon'], 'clase-de-3': [384, 24, 122, 124, '#DDE7FF', 'Clase de 3.º', 'triangular-ruler'],
  gimnasio: [506, 24, 122, 172, '#D3F2E4', 'Gimnasio', 'basketball'], pasillo: [72, 148, 434, 48, '#F7F2E4', ''], secretaria: [72, 196, 112, 118, '#FFE0EA', 'Secretaría', 'telephone'], banos: [184, 196, 98, 118, '#D8F3FA', 'Baños', 'toilet'],
  'sala-de-musica': [282, 196, 102, 118, '#EADFFF', 'Música', 'drum'], comedor: [384, 196, 122, 118, '#FFF0B8', 'Comedor', 'fork-and-knife-with-plate'], huerto: [12, 336, 160, 172, '#E3CFA8', 'Huerto', 'carrot'], patio: [188, 336, 440, 172, '#CFE9BC', 'Patio', 'soccer-ball'],
};
export default () => {
  const { zones, over, labels } = rooms(ROOMS);
  zones.pasillo.say = 'pone «Pasillo»';
  const beds = [0, 1, 2, 3].map((i) => rect(26, 352 + i * 39, 132, 14, { rx: 7, fill: '#B98A55', 'fill-opacity': 0.55 })), field = [rect(206, 354, 404, 136, { rx: 8, fill: 'none', stroke: '#fff', 'stroke-width': 3 }), line('M408,354V490', '#fff', 3), circulo(408, 422, 30, { fill: 'none', stroke: '#fff', 'stroke-width': 3 }), rect(206, 390, 34, 64, { fill: 'none', stroke: '#fff', 'stroke-width': 3 }), rect(576, 390, 34, 64, { fill: 'none', stroke: '#fff', 'stroke-width': 3 })];
  return {
    w: W, h: H, alt: 'Plano de un cole visto desde arriba, con el nombre de cada sitio y el norte arriba.',
    under: [rect(0, 0, W, H, { fill: GRASS }), road('M6,172H72M452,314V340', 26), art('deciduous-tree', 28, 262, 44), art('evergreen-tree', 616, 306, 30), meadow('cole', W, H, [[320, 170, 330], [28, 262, 30], [30, 172, 34], [560, 262, 50], [320, 420, 330]], 10)],
    over: [beds, field, over, doors([[106, 148, 1], [201, 148, 1], [323, 148, 1], [445, 148, 1], [506, 172, 0], [140, 196, 1], [233, 196, 1], [333, 196, 1], [430, 196, 1], [72, 172, 0], [452, 314, 1]]), tag('Entrada', 38, 210, 16), compassRose(566, 252, 34)],
    labels: [labels, texto('Pasillo', 386, 172, 19, { color: INK })], points: { entrada: [40, 172], 'pasillo-oeste': [96, 172], 'pasillo-centro': [282, 172], 'pasillo-este': [488, 172], 'patio-centro': [408, 422] }, zones,
  };
};
