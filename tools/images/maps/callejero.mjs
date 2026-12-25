// Callejero con cuadrícula: letras arriba, números a la izquierda. Con dibujos y sin nombres.
import { compassRose } from './_base.mjs';
import { INK, art, circulo, line, rect, texto } from './_planos.mjs';

const W = 640, S = 78.3, LEFT = 7, TOP = 32, COLS = 'abcdefgh', H = TOP + 6 * S + 58;
const PLACES = { e1: ['classical-building', 'un edificio con columnas'], h1: ['stadium', 'un estadio'], b2: ['school', 'un colegio'], g2: ['hospital', 'un hospital'], c3: ['ayuntamiento', 'un ayuntamiento'], f3: ['biblioteca', 'una biblioteca'], d4: ['fountain', 'un parque con su fuente'], g4: ['clapper-board', 'un cine'], c5: ['mercado', 'un mercado'], a5: ['station', 'una estación de tren'], h5: ['piscina', 'una piscina'], b6: ['basketball', 'un polideportivo'] };
const TONES = ['#F6EFDC', '#EEF0E4', '#F3E9E6', '#EAEEF6'];
export default () => {
  const zones = {}, over = [];
  for (let r = 0; r < 6; r += 1) for (let c = 0; c < 8; c += 1) {
    const key = `${COLS[c]}${r + 1}`, x = LEFT + c * S, y = TOP + r * S, place = PLACES[key], green = key === 'd4';
    zones[key] = { rect: [x, y, S, S], fill: green ? '#CDE8AC' : place ? '#FFF1C4' : TONES[(c * 3 + r * 5) % 4], say: place ? `hay ${place[1]}` : 'solo hay casas' };
    if (green) over.push(art('deciduous-tree', x + 20, y + 26, 28), art('deciduous-tree', x + 60, y + 58, 26), art('fountain', x + 42, y + 40, 36)); else over.push(art(place?.[0] ?? ['casas', 'casas2', 'casas3'][(c * 5 + r * 7) % 3], x + S / 2 + (c ? 0 : 9), y + S / 2, place ? (c ? 50 : 44) : 40));
  }
  const d = [...Array.from({ length: 9 }, (_, i) => `M${(LEFT + i * S).toFixed(1)},${TOP}v${6 * S}`), ...Array.from({ length: 7 }, (_, i) => `M${LEFT},${(TOP + i * S).toFixed(1)}h${8 * S}`)].join('');
  return {
    w: W, h: Math.round(H), alt: 'Plano de una ciudad con cuadrícula: letras de la A a la H arriba y números del 1 al 6 a la izquierda.',
    under: rect(0, 0, W, Math.round(H), { fill: '#DDEFC4' }),
    over: [line(d, '#AEB6C6', 11), line(d, '#FFFFFF', 7.5), over, Array.from({ length: 6 }, (_, r) => circulo(LEFT + 9, TOP + (r + 0.5) * S, 12, { fill: INK, stroke: '#fff', 'stroke-width': 1.5 })), art('evergreen-tree', 40, H - 28, 34), art('deciduous-tree', 90, H - 29, 36), art('evergreen-tree', 540, H - 28, 34), compassRose(W - 34, H - 28, 26)],
    labels: [[...COLS].map((letter, c) => texto(letter.toUpperCase(), LEFT + (c + 0.5) * S, 16, 23, { color: INK, peso: 700 })), Array.from({ length: 6 }, (_, r) => texto(r + 1, LEFT + 9, TOP + (r + 0.5) * S, 18, { color: '#fff', peso: 700 }))], zones,
  };
};
