// Mapa de mentira para las pruebas de «tocar el mapa» (docs/MAPAS.md): una cuadrícula de 3 × 3, un islote y un río, y sus preguntas.
// Es pequeño y no cambia: las pruebas no dependen de cómo estén dibujados los de verdad.
//
//   celdas de 100 × 100 desde (100, 50), con los números 1-9 en orden de lectura · 10 = islote de radio 5 pegado a la celda 6 · 11 = río
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { linkZones } from '../../shared/maps.js';

const NAMES = ['Roca', 'Prado', 'Monte', 'Lago', 'el centro', 'Bosque', 'Duna', 'Vega', 'los Picos'];
const KEYS = ['roca', 'prado', 'monte', 'lago', 'centro', 'bosque', 'duna', 'vega', 'picos'];
const square = (x, y) => `M${x},${y}L${x + 100},${y}L${x + 100},${y + 100}L${x},${y + 100}Z`;

const cells = KEYS.map((_, i) => ({ n: i + 1, d: square(100 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100), x: 150 + (i % 3) * 100, y: 100 + Math.floor(i / 3) * 100, r: 50, fill: '#FFF7E2', say: `casilla ${i + 1} de nueve` }));
const extra = [
  { n: 10, d: 'M407,195L412,200L407,205L402,200Z', x: 407, y: 200, r: 3.5, ring: 5, say: 'muy pequeña, junto al borde' },
  { n: 11, d: 'M40,400L260,400L460,400', x: 250, y: 400, r: 10, line: true, w: 20, say: 'una línea, abajo' },
];
const all = [...cells, ...extra], links = linkZones(all);

export const MAP_ID = 'cuadro';
export const MAP_NAME = '0123456789ab.json';
export const mapFile = Object.freeze({ v: 1, w: 500, h: 450, compass: true, alt: 'Cuadrícula de prueba con nueve casillas y una línea.', under: '<path fill="#D3ECF9" d="M0 0h500v450H0z"/>', over: '', zones: all.map((zone) => ({ ...zone, to: links.get(zone.n) })) });
export const mapCatalog = Object.freeze({
  [MAP_ID]: {
    f: MAP_NAME, w: 500, h: 450, compass: true, name: 'Cuadro de prueba', what: 'casilla',
    zones: Object.fromEntries([...KEYS, 'islote', 'rio'].map((key, i) => [key, { n: i + 1, name: [...NAMES, 'el Islote', 'el río Largo'][i], x: all[i].x, y: all[i].y }])),
    points: { esquina: [100, 50] },
  },
});

/** Preguntas de tocar: `count` por dificultad, desde la 401. La correcta va rotando. @param {string} planet @param {Record<number, number>} [count] */
export const makeMapQuestions = (planet, count = { 1: 10, 2: 10, 3: 10, 4: 10 }) => Object.entries(count).flatMap(([d, many]) => Array.from({ length: many }, (_, i) => ({
  id: `${planet}-${d}-${401 + i}`, d: Number(d), t: 'tap', q: `Toca el sitio ${i + 1} de la prueba ${d}.`, map: MAP_ID, a: i % 5 === 4 ? ['roca', 'duna'] : [KEYS[i % KEYS.length]],
  ...(i % 5 === 3 && { pin: 'esquina', look: 'e' }), x: `Explicación del sitio ${i + 1}, para aprender.`,
})));

/** Escribe el mapa de prueba y las preguntas de esos planetas. @param {{ contentDir: string, publicDir?: string, packs?: Record<string, object[]> }} o */
export function writeMaps({ contentDir, publicDir, packs = {} }) {
  writeFileSync(join(contentDir, 'maps.json'), JSON.stringify(mapCatalog));
  mkdirSync(join(contentDir, 'map-questions'), { recursive: true });
  for (const [id, questions] of Object.entries(packs)) writeFileSync(join(contentDir, 'map-questions', `${id}.json`), JSON.stringify({ id, questions }));
  if (!publicDir) return;
  mkdirSync(join(publicDir, 'maps'), { recursive: true });
  writeFileSync(join(publicDir, 'maps', MAP_NAME), JSON.stringify(mapFile));
}
