// Una habitación vista desde arriba.
import { INK, art, circulo, line, rect, tag, texto, trazo, WALL } from './_planos.mjs';
import { circlePoints, outline, rectPoints } from './_base.mjs';

const W = 640, H = 540, WOOD = '#EFC58A';
const BOX = { cama: [22, 22, 150, 196, 14], mesilla: [186, 22, 88, 88, 8], ventana: [292, 14, 124, 74, 4], mesa: [434, 22, 150, 88, 8], silla: [462, 120, 94, 84, 20], armario: [526, 226, 96, 176, 8], estanteria: [22, 240, 90, 156, 6], 'caja-de-juguetes': [22, 418, 128, 104, 10], puerta: [500, 424, 118, 100, 6] };
const TONE = { cama: '#CFE0FF', mesilla: WOOD, ventana: '#CDEBFA', mesa: WOOD, silla: '#FFD0DD', armario: '#E8D2B4', estanteria: '#F3D9A6', 'caja-de-juguetes': '#FFE08A', puerta: '#EAD3B5' };
const NAME = { cama: 'Cama', mesilla: 'Mesilla', ventana: 'Ventana', mesa: 'Mesa', silla: 'Silla', armario: 'Armario', estanteria: 'Estantería', 'caja-de-juguetes': 'Juguetes', puerta: 'Puerta', alfombra: 'Alfombra' };
export default () => {
  const rug = circlePoints(316, 320, 1, 40).map(([x, y]) => [316 + (x - 316) * 124, 320 + (y - 320) * 92]);
  const zones = { ...Object.fromEntries(Object.entries(BOX).map(([key, box]) => [key, { rect: box, fill: TONE[key], say: `pone «${NAME[key]}»` }])), alfombra: { polygon: rug, fill: '#FFC2D1', say: 'pone «Alfombra»' } };
  zones['caja-de-juguetes'].say = 'pone «Juguetes» y es una caja';
  const books = [0, 1, 2].map((row) => ['#E5788A', '#7FB2E5', '#F2B84B', '#8CC48A', '#B79AE8'].map((fill, i) => rect(32 + i * 14, 250 + row * 38, 11, 28, { rx: 2, fill, stroke: INK, 'stroke-width': 1.2 })));
  return {
    w: W, h: H, alt: 'Una habitación vista desde arriba, con el nombre de cada cosa.',
    under: [rect(0, 0, W, H, { fill: '#E9E3F5' }), rect(12, 12, W - 24, H - 24, { fill: '#FBEBCB' }), line(Array.from({ length: 12 }, (_, i) => `M${62 + i * 50},14V526`).join(''), '#F1D9AC', 2)],
    over: [
      trazo(outline(rectPoints(12, 12, W - 24, H - 24)), WALL),
      rect(38, 32, 118, 46, { rx: 14, fill: '#fff', stroke: INK, 'stroke-width': 2 }), line('M22,96H172', '#7E9BD8', 5), art('teddy-bear', 97, 134, 50),
      circulo(230, 54, 20, { fill: '#FFE79A', stroke: INK, 'stroke-width': 2 }), circulo(230, 54, 7, { fill: '#fff' }),
      rect(300, 18, 108, 24, { fill: '#8FD0EE', stroke: INK, 'stroke-width': 2 }), line('M354,18v24', INK, 2), art('open-book', 480, 54, 44), art('pencil', 536, 52, 30), circulo(509, 148, 18, { fill: '#FFB3C7', stroke: INK, 'stroke-width': 1.8 }),
      line('M574,232V396', INK, 2.4), circulo(566, 312, 4, { fill: INK }), circulo(582, 312, 4, { fill: INK }), art('t-shirt', 574, 268, 46), books, art('soccer-ball', 60, 452, 38), art('racing-car', 108, 456, 40),
      line('M514,520H604', '#fff', 7), line('M604,520V444', '#8A5A2B', 7), line('M604,444Q516,446 514,518', '#8A6A48', 2),
      trazo(outline(rug.map(([x, y]) => [316 + (x - 316) * 0.84, 320 + (y - 320) * 0.82])), { fill: 'none', stroke: '#fff', 'stroke-width': 5, 'stroke-dasharray': '2 12', 'stroke-linecap': 'round' }), art('star', 316, 296, 46),
    ],
    labels: [texto('Cama', 97, 188, 20, { color: INK }), texto('Mesilla', 230, 92, 18, { color: INK }), texto('Ventana', 354, 66, 19, { color: INK }), texto('Mesa', 509, 94, 19, { color: INK }), texto('Silla', 509, 184, 19, { color: INK }), tag('Armario', 574, 368, 19), tag('Estantería', 67, 380, 17), texto('Juguetes', 86, 502, 19, { color: INK }), texto('Puerta', 556, 484, 19, { color: INK }), texto('Alfombra', 316, 346, 21, { color: INK })],
    zones,
  };
};
