// El laberinto de setos: los pasillos salen de datos/laberinto.mjs. Sin rótulos: cada sitio es un dibujo.
import { compassRose } from './_base.mjs';
import { CAMINOS, COLUMNAS, FILAS, PUNTOS_LABERINTO, SITIOS_LABERINTO } from '../datos/laberinto.mjs';
import { art, line, rect, trazo } from './_planos2.mjs';

const S = 84, L = 26, T = 34, W = L * 2 + COLUMNAS * S, H = T + FILAS * S + 46;
const X = (c) => L + (c - 0.5) * S, Y = (r) => T + (r - 0.5) * S;
const LOOK = { gato: ['black-cat', 'hay un gato'], llave: ['old-key', 'hay una llave'], estatua: ['estatua', 'hay una estatua'], rosas: ['rosal', 'hay unas rosas'], fuente: ['fountain', 'hay una fuente'], buho: ['buho', 'hay un búho'], cofre: ['cofre', 'hay un cofre'], salida: ['chequered-flag', 'hay una bandera y un hueco en el seto: la salida'], paloma: ['dove', 'hay una paloma'], banco: ['banco', 'hay un banco'] };
export default () => {
  const open = new Set(CAMINOS.flatMap((path) => path.slice(1).flatMap((b, i) => [`${path[i]}-${b}`, `${b}-${path[i]}`]))), hedges = [], pave = CAMINOS.map((path) => `M${path.map(([c, r]) => `${X(c)},${Y(r)}`).join('L')}`).join('');
  for (let r = 1; r <= FILAS; r += 1) for (let c = 1; c <= COLUMNAS; c += 1) {
    const x = L + c * S, y = T + r * S;
    if (c < COLUMNAS && !open.has(`${[c, r]}-${[c + 1, r]}`)) hedges.push(`M${x},${y - S}V${y}`);
    if (r < FILAS && !open.has(`${[c, r]}-${[c, r + 1]}`)) hedges.push(`M${x - S},${y}H${x}`);
  }
  const right = L + COLUMNAS * S, bottom = T + FILAS * S, a = L + 3 * S, b = L + 4 * S, d = `${hedges.join('')}M${a},${T}H${L}V${bottom}H${a}M${b},${T}H${right}V${bottom}H${b}`;
  const arrow = (x, y) => trazo(`M${x},${y - 15}L${x + 13},${y}H${x + 5}V${y + 14}H${x - 5}V${y}H${x - 13}Z`, { fill: '#EE7A0E', stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  const leaves = [...d.matchAll(/M([\d.]+),([\d.]+)([HV])([\d.]+)/g)].flatMap(([, x, y, way, to]) => { const from = Number(way === 'H' ? x : y), long = Number(to) - from, many = Math.max(1, Math.round(Math.abs(long) / 21)); return Array.from({ length: many }, (_, i) => { const at = from + ((i + 0.5) * long) / many, side = i % 2 ? 3 : -3; return way === 'H' ? `M${at - 4},${Number(y) + side}q4,-5 8,0` : `M${Number(x) + side - 4},${at}q4,-5 8,0`; }); });
  return {
    w: W, h: H, alt: 'Laberinto de setos visto desde arriba. Se entra por abajo, en el centro, y se sale por arriba. Hay un dibujo en cada rincón.',
    under: [rect(0, 0, W, H, { fill: '#CFE6B4' }), rect(L, T, COLUMNAS * S, FILAS * S, { fill: '#F7ECCB' }), rect(a + 8, bottom - 4, S - 16, 60, { fill: '#F7ECCB' }), rect(a + 8, 0, S - 16, T + 6, { fill: '#F7ECCB' }), line(pave, '#EBD9A8', 3).replace('/>', ' stroke-dasharray="1 11"/>')],
    over: [line(d, '#2F6B38', 17), line(d, '#5DAA57', 12), line(leaves.join(''), '#A9DB8B', 2.2), Object.entries(SITIOS_LABERINTO).map(([key, [c, r]]) => art(LOOK[key][0], X(c), Y(r), 50)), arrow(X(4), bottom + 24), arrow(X(4), T - 13), compassRose(604, H - 23, 20)],
    points: Object.fromEntries(Object.entries(PUNTOS_LABERINTO).map(([key, [c, r]]) => [key, [X(c), Y(r)]])),
    zones: Object.fromEntries(Object.entries(SITIOS_LABERINTO).map(([key, [c, r]]) => [key, { rect: [X(c) - 33, Y(r) - 33, 66, 66, 14], fill: '#FFFDF4', say: LOOK[key][1] }])),
  };
};
