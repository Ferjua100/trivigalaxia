// La clase vista desde arriba, con la pizarra en la pared de arriba.
import { INK, art, circulo, line, rect, tag, texto, trazo, WALL } from './_planos.mjs';
import { outline, rectPoints } from './_base.mjs';

const W = 640, H = 560, WOOD = '#F0C98C';
/** clave → [x, y, ancho, alto, esquina, color, rótulo] */
const THINGS = {
  pizarra: [208, 16, 224, 72, 6, '#C9E4D2', 'Pizarra'], ordenador: [84, 24, 104, 84, 10, '#E4E9F6', 'Ordenador'], escritorio: [452, 24, 124, 90, 10, WOOD, 'Escritorio'], ventana: [16, 140, 66, 140, 6, '#CDEBFA', 'Ventana'], perchero: [558, 136, 66, 116, 8, '#FFE3EC', 'Perchero'],
  puerta: [540, 330, 84, 98, 6, '#EAD3B5', 'Puerta'], papelera: [540, 448, 84, 84, 10, '#E8E6F2', 'Papelera'], 'rincon-de-lectura': [20, 420, 196, 120, 24, '#E7DBFF', 'Rincón de lectura'], pecera: [266, 440, 116, 98, 10, '#CDEBFA', 'Pecera'],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [`mesa-${i}`, [116 + ((i - 1) % 3) * 142, i < 4 ? 150 : 296, 120, 82, 12, WOOD, `Mesa ${i}`]])),
};
export default () => {
  const at = (key) => { const [x, y, w, h] = THINGS[key]; return [x + w / 2, y + h / 2]; };
  const zones = Object.fromEntries(Object.entries(THINGS).map(([key, [x, y, w, h, r, fill, label]]) => [key, { rect: [x, y, w, h, r], fill, say: `pone «${label}»` }]));
  const chairs = [1, 2, 3, 4, 5, 6].flatMap((i) => { const [x, y] = at(`mesa-${i}`); return [-29, 29].map((dx) => rect(x + dx - 15, y + 34, 30, 24, { rx: 8, fill: '#8FB8DE', stroke: INK, 'stroke-width': 1.6 })); });
  const [px, py] = at('pizarra'), [vx, vy] = at('ventana'), [cx, cy] = at('perchero'), [dx, dy] = at('puerta'), [rx, ry] = at('rincon-de-lectura'), put = (key, icon, size, up = 11) => art(icon, at(key)[0], at(key)[1] - up, size);
  return {
    w: W, h: H, alt: 'Una clase vista desde arriba, con seis mesas y el nombre de cada cosa.',
    under: [rect(0, 0, W, H, { fill: '#E9E3F5' }), rect(12, 12, W - 24, H - 24, { fill: '#FFF7E6' }), line(Array.from({ length: 10 }, (_, i) => `M12,${66 + i * 52}H628`).join(''), '#F3E6C8', 2), chairs],
    over: [
      trazo(outline(rectPoints(12, 12, W - 24, H - 24)), WALL),
      rect(px - 100, py - 28, 200, 36, { rx: 3, fill: '#2F6B4F', stroke: '#B9773B', 'stroke-width': 5 }), line(`M${px - 80},${py - 12}q12,-10 24,0t24,0M${px + 20},${py - 16}h50M${px + 20},${py - 6}h34`, '#DDF3E6', 2.4),
      put('ordenador', 'laptop', 52), put('escritorio', 'open-book', 46), put('papelera', 'wastebasket', 46), put('pecera', 'tropical-fish', 46, 13),
      rect(vx - 27, vy - 60, 20, 104, { fill: '#8FD0EE', stroke: INK, 'stroke-width': 2 }), line(`M${vx - 27},${vy - 8}h20`, INK, 2), art('sun', vx + 11, vy - 36, 30),
      line(`M${cx - 24},${cy - 44}h48`, '#8A5A2B', 6), art('coat', cx - 13, cy - 18, 32), art('backpack', cx + 14, cy - 18, 32),
      line(`M${dx + 40},${dy - 40}V${dy + 14}`, '#fff', 7), line(`M${dx + 40},${dy - 40}H${dx - 10}`, '#8A5A2B', 7), line(`M${dx - 10},${dy - 40}Q${dx - 10},${dy + 8} ${dx + 38},${dy + 14}`, '#8A6A48', 2),
      art('books', rx - 58, ry - 14, 48), circulo(rx + 2, ry - 12, 21, { fill: '#FFB3C7', stroke: INK, 'stroke-width': 1.6 }), circulo(rx + 54, ry - 12, 21, { fill: '#A5D8F3', stroke: INK, 'stroke-width': 1.6 }), circulo(rx + 2, ry - 12, 8, { fill: '#FFD5E1' }), circulo(rx + 54, ry - 12, 8, { fill: '#D6EFFB' }),
      [1, 2, 3, 4, 5, 6].map((i) => { const [x, y] = at(`mesa-${i}`); return [art('pencil', x - 34, y - 18, 24), rect(x + 14, y - 30, 32, 22, { rx: 2, fill: '#fff', stroke: '#8FA0BC', 'stroke-width': 1.4 }), line(`M${x + 19},${y - 23}h22M${x + 19},${y - 16}h14`, '#A9B6CE', 1.8)]; }),
    ],
    labels: [
      Object.entries(THINGS).filter(([key]) => !['ventana', 'perchero', 'pizarra', 'rincon-de-lectura', 'puerta'].includes(key)).map(([key, [x, y, w, h, , , label]]) => texto(label, x + w / 2, y + h - 17, 18, { color: INK })),
      texto('Pizarra', px, py + 23, 18, { color: INK }), tag('Ventana', vx + 3, vy + 52, 15.5), tag('Perchero', cx - 5, cy + 38, 15.5), texto('Puerta', dx, dy + 34, 18, { color: INK }), texto('Rincón de lectura', rx, ry + 38, 18, { color: INK }),
    ],
    zones,
  };
};
