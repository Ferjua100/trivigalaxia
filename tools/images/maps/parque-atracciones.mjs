// El parque de atracciones: una plaza en el centro y, en cada atracción, su cartel con la altura mínima y la cola que hay.
import { GRASS, meadow, road, tag } from './_planos.mjs';
import { INK, art, caption, circulo, line, rect, soft, texto, trazo, waterLines } from './_planos2.mjs';
import { compassRose } from './_base.mjs';

const W = 640, H = 510, ROWS = [10, 182, 354], TALL = 146, A = 148;
/** clave → [caja, color, rótulo, dibujo, lado, altura mínima, minutos de cola] */
const PLACES = {
  'montana-rusa': [[10, ROWS[0], A, TALL], '#FFD9C9', 'Montaña|rusa', 'roller-coaster', 72, '1,40 m', 45], noria: [[167, ROWS[0], A, TALL], '#FFF0B8', 'Noria', 'ferris-wheel', 78, null, 15],
  'castillo-encantado': [[325, ROWS[0], A, TALL], '#DDD0FF', 'Castillo|encantado', 'encantado', 70, '1,20 m', 20], 'troncos-de-agua': [[482, ROWS[0], A, TALL], '#C4E9F8', 'Troncos|de agua', 'tronco', 70, '1,10 m', 30],
  'barco-pirata': [[10, ROWS[1], 130, TALL], '#D6EFF4', 'Barco|pirata', 'barco-pirata', 62, '1,30 m', 25], tiovivo: [[148, ROWS[1], 130, TALL], '#FFDCEB', 'Tiovivo', 'carousel-horse', 72, null, 5],
  'tazas-giratorias': [[362, ROWS[1], 130, TALL], '#FFE3EE', 'Tazas|giratorias', 'taza', 62, '1 m', 8], 'coches-de-choque': [[500, ROWS[1], 130, TALL], '#E3E6EE', 'Coches|de choque', 'choque', 62, '1,25 m', 10],
  lago: [[10, ROWS[2], A, TALL], '#A9DDF5', 'Lago', 'canoe', 72], banos: [[167, ROWS[2], 120, TALL], '#E8E0FF', 'Baños', 'restroom', 70], palomitas: [[353, ROWS[2], 120, TALL], '#FFF0B8', 'Palomitas', 'popcorn', 76], escenario: [[482, ROWS[2], A, TALL], '#FFDDB8', 'Escenario', 'escenario', 80],
};
/** Cartelito: una regla con la altura, o un reloj con los minutos. */
const BOARD = 63;
const board = (x, y) => rect(x, y, BOARD, 28, { rx: 7, fill: '#fff', stroke: INK, 'stroke-width': 1.6 });
const height = (x, y, text) => [board(x, y), line(`M${x + 7},${y + 6}v16M${x + 4},${y + 6}h6M${x + 4},${y + 22}h6`, '#C22F33', 2), texto(text, x + 36.5, y + 14.5, 16.5, { color: INK })];
const queue = (x, y, minutes) => [board(x, y), circulo(x + 10, y + 14, 6.5, { fill: '#FFF3AE', stroke: INK, 'stroke-width': 1.6 }), line(`M${x + 10},${y + 10.5}v3.5l2.5,1.8`, INK, 1.6), texto(`${minutes} min`, x + 39.8, y + 14.5, 14.4, { color: INK })];
export default () => {
  const zones = {}, over = [], labels = [], signs = [];
  for (const [key, [[x, y, w, h], fill, label, icon, size, tall, minutes]] of Object.entries(PLACES)) {
    const told = minutes ? `${tall ? `, altura mínima ${tall.replace(' m', ' metros')}` : ', sin altura mínima'}, cola de ${minutes} minutos` : '', ring = key === 'lago' ? soft(x, y, w, h, 3) : null, rows = label.split('|').length;
    zones[key] = { ...(ring ? { polygon: ring } : { rect: [x, y, w, h, 12] }), fill, say: `pone «${label.replace('|', ' ')}»${told.replace('1 metros', '1 metro')}` };
    const free = minutes ? 38 : 0, iy = y + (h - free - rows * 18 - size - 4) / 2 + size / 2;
    over.push(art(icon, x + w / 2, iy, size)); labels.push(caption(label, x + w / 2, iy + size / 2 + 5 + rows * 9, 16.5));
    if (minutes) signs.push(tall ? [height(x + w / 2 - BOARD - 0.8, y + h - 33, tall), queue(x + w / 2 + 0.8, y + h - 33, minutes)] : queue(x + w / 2 - BOARD / 2, y + h - 33, minutes));
    if (key !== 'lago') over.push(rect(x, y, w, h, { rx: 12, fill: 'none', stroke: '#8E6FC9', 'stroke-width': 3 }));
  }
  const bunting = [[10, 630]].map(([a, b]) => { const flags = Array.from({ length: 26 }, (_, i) => a + (i + 0.5) * ((b - a) / 26)); return [line(`M${a},169H${b}`, '#8E889B', 1.6), flags.map((x, i) => trazo(`M${(x - 5).toFixed(1)},169h10l-5,9Z`, { fill: ['#E5383B', '#FFC93C', '#6C4DF6', '#EE7A0E'][i % 4] }))]; });
  return {
    w: W, h: H, alt: 'Plano de un parque de atracciones visto desde arriba, con el nombre de cada sitio y carteles con la altura mínima y la cola.',
    under: [rect(0, 0, W, H, { fill: GRASS }), road('M8,341H632M8,169H632M320,169V506', 22), circulo(320, 255, 40, { fill: '#D8BF86' }), circulo(320, 255, 38, { fill: '#F5E6BE' }), meadow('feria', W, H, [[320, 250, 290], [320, 430, 34]], 0)],
    over: [bunting, over, waterLines([[34, 390], [104, 396], [30, 462], [106, 470]]), art('fountain', 320, 251, 50), compassRose(320, 392, 26), line('M292,500V470H348V500', '#8E6FC9', 5), signs],
    labels: [labels, tag('Entrada', 320, 490, 16)], points: { entrada: [320, 446], plaza: [320, 255] }, zones,
  };
};
