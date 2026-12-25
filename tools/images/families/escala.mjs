// Dos pueblos a tantos cuadros, con su escala: para calcular cuántos kilómetros hay de verdad.
import { el, grupo, lienzo, rect, texto, trazo, circulo } from './_comun.mjs';
import { INK, art, tag } from '../maps/_dibujos.mjs';

export const id = 'escala';
export const help = '`escala:<cm>x<km>`: dos pueblos, A y B, separados por esos centímetros (de 1 a 10; cada cuadro es 1 cm) y una escala de 1 cm = tantos km (de 1 a 500). `escala:4x10` son 40 km de verdad: ese resultado no sale en el dibujo.';
export const list = () => ['3x1', '4x1', '2x5', '6x5', '4x10', '5x10', '7x20', '3x50', '3x100', '10x2'];
export const names = (p) => { const [cm, km] = p.split('x'); return `${cm} cm a escala 1 cm = ${km} km`; };
export function render(params) {
  const m = /^(\d{1,2})x(\d{1,3})$/.exec(params), cm = Number(m?.[1]), km = Number(m?.[2]);
  if (!m || cm < 1 || cm > 10 || km < 1 || km > 500) throw new Error(`escala «${params}»: es <cm>x<km>, de 1 a 10 cm y de 1 a 500 km`);
  const cols = Math.max(6, cm + 2), S = 660 / cols > 84 ? 84 : 660 / cols, W = Math.round(cols * S), rows = 3, top = 0, H = Math.round(rows * S + 92), y = 2 * S, x0 = Math.floor((cols - cm) / 2) * S, x1 = x0 + cm * S;
  const grid = [...Array.from({ length: cols - 1 }, (_, i) => `M${((i + 1) * S).toFixed(1)},${top}V${rows * S}`), ...Array.from({ length: rows }, (_, i) => `M0,${((i + 1) * S).toFixed(1)}H${W}`)].join('');
  const town = (icon, name, x) => [art(icon, x, y - S * 0.62, Math.min(64, S * 0.95)), circulo(x, y, 9, { fill: '#D8344A', stroke: '#fff', 'stroke-width': 3 }), tag(name, x, y + S * 0.42, 24)];
  const by = rows * S + 34, bx = 26;
  return lienzo(W, H, [
    el('rect', { width: W, height: H, fill: '#fff' }), rect(0, 0, W, rows * S, { fill: '#E4F2CC' }), trazo(grid, { stroke: '#A9C58C', 'stroke-width': 2, fill: 'none' }), art('evergreen-tree', S * 0.45, S * 0.5, S * 0.5), art('mountain', W - S * 0.6, S * 0.55, S * 0.7),
    trazo(`M${x0},${y}H${x1}`, { stroke: '#fff', 'stroke-width': 11 }), trazo(`M${x0},${y}H${x1}`, { stroke: '#5C6B84', 'stroke-width': 6, 'stroke-dasharray': '14 9' }), town('casas2', 'A', x0), town('casas3', 'B', x1),
    grupo([trazo(`M${bx},${by}h${S.toFixed(1)}M${bx},${by - 9}v18M${(bx + S).toFixed(1)},${by - 9}v18`, { stroke: INK, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }), texto('0', bx, by + 30, 21), texto(`${km} km`, bx + S, by + 30, 21)]), texto(`1 cm = ${km} km`, W - 24, by + 8, 32, { ancla: 'end', peso: 700 }),
  ]);
}
