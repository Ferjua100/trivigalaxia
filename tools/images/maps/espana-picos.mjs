// Catorce cumbres: el tamaño y el color del triángulo dicen si pasa de 3000 m, de 2000 m o de ninguno. La leyenda, arriba a la derecha.
import { INK, outline, texto, trazo } from './_base.mjs';
import { H, W, backdrop, plainSpain, project } from './_espana.mjs';
import { SITIOS } from '../datos/sitios.mjs';
import { C, el } from './_geo.mjs';
import { summit } from './_europa2.mjs';

const HIGH = ['teide', 'mulhacen', 'aneto', 'monte-perdido'], LOW = ['puig-major', 'pico-de-las-nieves'];
const KIND = { high: [15, '#9C5B34', 'un triángulo grande'], middle: [12, '#E39A55', 'un triángulo mediano'], low: [9, '#FFD54F', 'un triángulo pequeño'] };
const kindOf = (key) => (HIGH.includes(key) ? 'high' : LOW.includes(key) ? 'low' : 'middle'), LEGEND = [['high', '+3000'], ['middle', '2000-3000'], ['low', '−2000']];
export default () => {
  const made = Object.entries(SITIOS['espana-picos']).map(([key, place]) => { const [size, fill, say] = KIND[kindOf(key)]; return [key, summit(project(place), size), fill, `${say}${place[0] < -12 ? ', en el recuadro' : ''}`]; });
  const box = [480, 8, 154, 74], paint = ({ polygon }, fill) => trazo(outline(polygon), { fill, stroke: '#5E3B20', 'stroke-width': 1.4, 'stroke-linejoin': 'round' });
  const legend = LEGEND.map(([kind, label], i) => { const [size, fill] = KIND[kind], y = box[1] + 15 + i * 22, one = summit([box[0] + 22, y], size); return [paint(one, fill), kind === 'low' ? '' : trazo(one.snow, { fill: '#fff' }), texto(`${label} m`, box[0] + 42, y, 16, { color: INK, ancla: 'start', peso: 700 })]; });
  return {
    w: W, h: H, project, alt: 'Mapa de España con un triángulo en cada cumbre y una leyenda: grande, más de 3000 metros; mediano, de 2000 a 3000; pequeño, menos de 2000. Sin nombres.',
    under: [backdrop('picos'), plainSpain(), el('rect', { x: box[0], y: box[1], width: box[2], height: box[3], rx: 10, fill: '#fff', stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': 2 }), legend],
    // El triángulo va otra vez encima: el aro es un velo blanco, y con él no se distinguirían los colores de la leyenda.
    over: [made.map(([, one, fill]) => paint(one, fill)), trazo(made.filter(([key]) => !LOW.includes(key)).map(([, { snow }]) => snow).join(''), { fill: '#fff' })],
    zones: Object.fromEntries(made.map(([key, { polygon }, fill, say]) => [key, { polygon, fill, say, ring: 14.5 }])),
  };
};
