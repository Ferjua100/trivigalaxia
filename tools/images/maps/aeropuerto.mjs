// El plano del aeropuerto: la pista al norte, la terminal en tres filas con un pasillo, y la calle al sur.
import { compassRose } from './_base.mjs';
import { doors, tag } from './_planos.mjs';
import { INK, art, caption, line, parked, rect, sites, texto } from './_planos2.mjs';

const W = 640, H = 540, L = 12, WIDE = 616, G = WIDE / 4, M = WIDE / 3;
const PLACES = {
  hangar: { box: [12, 12, 104, 96, 8], fill: '#D9DEEA', label: 'Hangar', icon: 'hangar', size: 56 }, 'torre-de-control': { box: [524, 12, 104, 96, 8], fill: '#FFDDB8', label: 'Torre de|control', icon: 'torre-control', size: 48, font: 15.5 },
  ...Object.fromEntries([0, 1, 2, 3].map((i) => [`puerta-${i + 1}`, { box: [L + i * G, 132, G, 76], fill: ['#DDE7FF', '#E8E0FF'][i % 2], label: `Puerta ${i + 1}` }])),
  'control-de-seguridad': { box: [L, 208, M, 92], fill: '#FFE0EA', label: 'Control de seguridad', icon: 'escaner', size: 52, font: 16.5 }, tiendas: { box: [L + M, 208, M, 92], fill: '#FFF0B8', label: 'Tiendas', icon: 'shopping-bags', size: 54 }, cafeteria: { box: [L + 2 * M, 208, M, 92], fill: '#F6DFC6', label: 'Cafetería', icon: 'hot-beverage', size: 54 },
  facturacion: { box: [L, 338, M, 92], fill: '#D8F3FA', label: 'Facturación', icon: 'bascula', size: 54 }, banos: { box: [L + M, 338, M, 92], fill: '#E8E0FF', label: 'Baños', icon: 'restroom', size: 50 }, 'recogida-de-maletas': { box: [L + 2 * M, 338, M, 92], fill: '#DDF0BE', label: 'Recogida de maletas', icon: 'cinta', size: 56, font: 16.5 },
  aparcamiento: { box: [12, 456, 290, 74, 8], fill: '#D9DCE6', label: 'Aparcamiento' }, 'parada-de-taxis': { box: [338, 456, 290, 74, 8], fill: '#FFE9A8', label: 'Parada de taxis' },
};
export default () => {
  const flat = ['puerta-1', 'puerta-2', 'puerta-3', 'puerta-4', 'aparcamiento', 'parada-de-taxis'];
  const { zones, over, labels } = sites(Object.fromEntries(Object.entries(PLACES).filter(([key]) => !flat.includes(key)))), names = [];
  for (const key of flat) { const { box, fill, label } = PLACES[key]; zones[key] = { rect: box, fill, say: `pone «${label}»` }; }
  zones.pista = { rect: [124, 22, 392, 76, 6], fill: '#B9BCCB', say: 'pone «Pista»' };
  const gates = [0, 1, 2, 3].map((i) => { const x = L + i * G + G / 2; names.push(caption(`Puerta ${i + 1}`, x + 22, 170, 17.5)); return [rect(x - 62, 152, 36, 36, { rx: 9, fill: '#FFC93C', stroke: INK, 'stroke-width': 2.4 }), texto(i + 1, x - 44, 170.5, 25, { color: INK, peso: 700 }), line(`M${x},132V118`, '#8E889B', 9)]; });
  names.push(caption('Aparcamiento', 96, 493, 17.5), caption('Parada|de taxis', 398, 493, 17.5), tag('Pista', 320, 60, 18));
  const walls = [`M${L},208H${L + WIDE}`, `M${L},300H${L + WIDE}V338H${L}`, ...[1, 2, 3].map((i) => `M${L + i * G},132V208`), ...[1, 2].map((i) => `M${L + i * M},208V300M${L + i * M},338V430`), `M${L},132H${L + WIDE}V430H${L}Z`].map((d) => line(d, INK, 3.5));
  return {
    w: W, h: H, alt: 'Plano de un aeropuerto visto desde arriba, con aviones al norte, el nombre de cada sitio y dos puertas a la calle.',
    under: [rect(0, 0, W, H, { fill: '#DDEFC4' }), rect(0, 108, W, 26, { fill: '#C9C6D2' }), rect(L, 132, WIDE, 298, { fill: '#F7F2E4' }), rect(0, 430, W, 110, { fill: '#C9C6D2' }), line('M4,444H636', '#fff', 2.6).replace('/>', ' stroke-dasharray="14 12"/>'), rect(302, 456, 36, 74, { rx: 8, fill: '#CFE6B4' })],
    over: [line('M140,60H284M356,60H500', '#fff', 5).replace('/>', ' stroke-dasharray="20 14"/>'), line('M136,36v48M144,36v48M496,36v48M504,36v48', '#fff', 3), art('airplane-departure', 442, 56, 54), art('small-airplane', 206, 58, 44), over, gates, walls,
      doors([[L + M / 2, 208, 1], [L + 1.5 * M, 208, 1], [L + 2.5 * M, 208, 1], [L + M / 2, 300, 1], [L + 1.5 * M, 300, 1], [L + 2.5 * M, 300, 1], [L + M / 2, 338, 1], [L + 1.5 * M, 338, 1], [L + 2.5 * M, 338, 1], [L + M, 254, 0], [L + 2 * M, 254, 0], [64, 430, 1, 44], [576, 430, 1, 44]]),
      [[188, '#E5383B'], [214, '#fff'], [240, '#4CBDEB'], [266, '#FFC93C']].map(([x, fill]) => parked(x, 493, fill)), line('M175,470V516M201,470V516M227,470V516M253,470V516M279,470V516', '#fff', 2.4), art('taxi', 484, 493, 56), art('taxi', 556, 493, 56), compassRose(320, 493, 17)],
    labels: [labels, names, texto('Pasillo', 420, 319, 16, { color: '#7C7FA3' }), tag('Entrada', 122, 442, 14.5), tag('Salida', 524, 442, 14.5)], points: { entrada: [64, 430], salida: [576, 430], centro: [320, 319] }, zones,
  };
};
