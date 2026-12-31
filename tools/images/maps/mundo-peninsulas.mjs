// Quince penínsulas, recortadas por la costa. La itálica se corta por una línea de Génova a Rímini, sin Sicilia ni Cerdeña.
import { BRIGHT, NE, clipped, coast, pathOf, physical, wide } from './_mundo2.mjs';
import { zonesOf } from './_geo.mjs';

const map = wide(780, 76, -50), { project, w, h } = map;
const BOOT = [[[[8.9, 44.45], [12.6, 44.1], [16.2, 42.6], [19, 40.3], [17.5, 38.6], [16, 37.7], [15.62, 38], [15.5, 39.5], [12, 40.9], [10, 42.4], [9.6, 43.8]]]];
const SMALL = ['peninsula-de-baja-california', 'peninsula-de-florida', 'peninsula-de-yucatan', 'peninsula-de-malaca', 'peninsula-de-corea', 'peninsula-de-alaska'];
/** La India y el sudeste de Asia, solo la parte rodeada de mar. */
const INLAND = [[[[60, 25.4], [68, 25.2], [72, 24.4], [77, 23.7], [82, 24.1], [87, 24.8], [92.2, 23.4], [92.2, 40], [60, 40]]], [[[92.2, 21.6], [96, 23.6], [100, 22.6], [104, 23.2], [108.5, 21.8], [112, 22], [112, 40], [92.2, 40]]]];
const TINT = { 'peninsula-iberica': 0, 'peninsula-italica': 3, 'peninsula-escandinava': 2, 'peninsula-balcanica': 4, 'peninsula-de-anatolia': 0, 'peninsula-arabiga': 5, 'peninsula-del-indostan': 3, 'peninsula-de-indochina': 0, 'peninsula-de-malaca': 2, 'peninsula-de-corea': 5, 'peninsula-de-kamchatka': 0, 'peninsula-de-alaska': 5, 'peninsula-de-baja-california': 3, 'peninsula-de-florida': 2, 'peninsula-de-yucatan': 0 };
const SAY = {
  'peninsula-iberica': 'casi cuadrada, al borde del continente', 'peninsula-italica': 'larga y estrecha, entre dos mares', 'peninsula-escandinava': 'grande, baja hacia el sur', 'peninsula-balcanica': 'acaba en puntas e islas', 'peninsula-de-anatolia': 'alargada, de oeste a este', 'peninsula-arabiga': 'muy grande, con agua por tres lados', 'peninsula-del-indostan': 'un triángulo que apunta al sur',
  'peninsula-de-indochina': 'grande, con agua al este y al oeste', 'peninsula-de-malaca': 'tira estrecha que baja hacia el sur', 'peninsula-de-corea': 'pequeña, baja hacia el sur', 'peninsula-de-kamchatka': 'alargada, baja hacia el sur', 'peninsula-de-alaska': 'fina, apunta al suroeste', 'peninsula-de-baja-california': 'tira larga y muy fina', 'peninsula-de-florida': 'pequeña, baja hacia el sur', 'peninsula-de-yucatan': 'pequeña, apunta al norte',
};
export default () => {
  const rings = coast(map, { tol: 0.45 }), order = ['peninsula-de-malaca', 'peninsula-italica', ...zonesOf('mundo-peninsulas').filter((key) => !/malaca|italica/.test(key))];
  const areas = clipped(map, rings, [['', INLAND], ...order.map((key) => [key, key === 'peninsula-italica' ? BOOT : NE.peninsulas[key]])], { tol: 0.5, specks: 12 });
  return {
    w, h, project, alt: 'Mapa del mundo con quince penínsulas en colores, sin nombres ni fronteras.',
    under: physical('mundo-peninsulas', map, rings, { fill: '#ECEDE2', edge: '#B3BBA9', deco: [['ballena', 75, 320, 38], ['velero', 320, 300, 32], ['tortuga', 545, 345, 28], ['delfin', 280, 180, 26]] }),
    zones: Object.fromEntries(order.map((key) => [key, { d: pathOf(areas[key]), fill: BRIGHT[TINT[key]], say: SAY[key], ...(!SMALL.includes(key) && { ring: false }) }])),
  };
};
