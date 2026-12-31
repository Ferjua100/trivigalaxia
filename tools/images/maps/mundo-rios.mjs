// Veinte ríos del mundo. Cada zona es la línea del río, de donde nace a donde acaba; de fondo, la tierra sin fronteras y los lagos.
import { smooth } from './espana-rios.mjs';
import { NE, coast, lakes, physical, wide } from './_mundo2.mjs';

const map = wide(760, 79, -52), { project, w, h } = map, back = (line) => [...line].reverse();
/** Los trozos del atlas, puestos en orden y unidos en una sola línea. */
const COURSE = {
  amazonas: ([a, , c]) => [...back(a), ...c.slice(1)], parana: ([a, b, c, , e]) => [...b, ...c, ...a.filter(([, lat]) => lat < -27.5), ...e], orinoco: ([a, , c]) => [...a, ...back(c)], misisipi: ([a]) => back(a), 'san-lorenzo': ([a]) => a,
  nilo: ([a, b]) => [...back(a), ...back(b), [31.1, 31.4]], congo: ([a]) => [...a, [12.4, -6.05]], niger: ([a]) => a, zambeze: ([a]) => back(a), danubio: ([a]) => [...back(a), [29.65, 45.2]], volga: ([a]) => back(a), obi: ([a]) => back(a), yenisei: ([a]) => back(a), lena: ([a]) => back(a),
  ganges: ([a]) => [...a, [90.5, 23.2], [90.8, 22.4]], indo: ([a]) => a, yangtse: ([a, , c]) => [...a, ...c.slice(1)], 'rio-amarillo': ([a]) => back(a), mekong: ([a]) => [...a, [106.7, 10]], murray: ([a]) => back(a),
};
const SAY = {
  amazonas: 'muy larga, va hacia el este', parana: 'baja hacia el sur', orinoco: 'corta, da una vuelta y sale al este', misisipi: 'baja hacia el sur', 'san-lorenzo': 'sale de unos lagos hacia el noreste', nilo: 'muy larga, sube hacia el norte', congo: 'da una vuelta muy grande', niger: 'sube y vuelve a bajar',
  zambeze: 'va hacia el este', danubio: 'corta, va hacia el este', volga: 'baja hacia el sur y acaba en agua cerrada', obi: 'sube hacia el norte', yenisei: 'sube hacia el norte', lena: 'sube hacia el norte', ganges: 'corta, va hacia el sureste', indo: 'baja hacia el suroeste',
  yangtse: 'larga, va hacia el este', 'rio-amarillo': 'larga, con una vuelta hacia el norte', mekong: 'baja hacia el sur', murray: 'corta, va hacia el oeste',
};
/** Nacen casi en el mismo sitio, y a esta escala serían un borrón: la segunda empieza un poco más abajo. */
const APART = [['yangtse', 'mekong'], ['rio-amarillo', 'yangtse'], ['indo', 'ganges'], ['zambeze', 'congo']];
function courses() {
  const lines = Object.fromEntries(Object.entries(COURSE).map(([key, order]) => [key, order(NE.rios[key]).map((p) => project(p))])), near = (p, other) => other.some((q, i) => i && Math.min(Math.hypot(p[0] - q[0], p[1] - q[1]), Math.hypot(p[0] - (q[0] + other[i - 1][0]) / 2, p[1] - (q[1] + other[i - 1][1]) / 2)) < 7);
  for (const [stays, trimmed] of APART) { const line = lines[trimmed], from = line.findIndex((p, i) => line.slice(i, i + 4).every((q) => !near(q, lines[stays]))); lines[trimmed] = line.slice(from); }
  return Object.entries(lines);
}
export default () => {
  const rings = coast(map);
  return {
    w, h, project, alt: 'Mapa del mundo con veinte ríos dibujados como líneas azules, sin nombres ni fronteras.',
    under: physical('mundo-rios', map, rings, { water: lakes(map), deco: [['ballena', 70, 315, 38], ['velero', 320, 290, 32], ['tortuga', 545, 325, 28], ['delfin', 275, 175, 26]] }),
    zones: Object.fromEntries(courses().map(([key, line]) => [key, { line: smooth(line, 2).filter(([x, y], i, all) => !i || Math.hypot(x - all[i - 1][0], y - all[i - 1][1]) > 0.8 || i === all.length - 1), w: 14, fill: '#1F7FD6', say: `línea ${SAY[key]}` }])),
  };
};
