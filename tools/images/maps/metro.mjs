// El plano del metro: tres líneas, con número además de color, y tres transbordos.
import { INK, art, circulo, line, rect, tag, texto, trazo } from './_planos.mjs';

const W = 640, H = 590;
/** clave → [x, y, rótulo, [x del rótulo, y del rótulo]] */
const STOPS = {
  puerto: [52, 262, 'Puerto', [52, 294]], faro: [152, 262, 'Faro', [152, 294]], 'plaza-mayor': [262, 262, 'Plaza Mayor', [326, 292]], museo: [392, 262, 'Museo', [430, 292]], estadio: [494, 262, 'Estadio', [512, 294]], aeropuerto: [590, 262, 'Aeropuerto', [582, 230]],
  molino: [92, 392, 'Molino', [92, 424]], mercado: [262, 392, 'Mercado', [312, 366]], teatro: [262, 148, 'Teatro', [212, 134]], universidad: [372, 76, 'Universidad', [372, 44]], hospital: [506, 76, 'Hospital', [506, 44]],
  playa: [62, 500, 'Playa', [62, 532]], zoo: [166, 500, 'Zoo', [166, 532]], rio: [342, 446, 'Río', [380, 456]], 'jardin-botanico': [506, 160, 'Jardín Botánico', [540, 192]],
};
const LINES = [['1', '#D8344A', ['puerto', 'faro', 'plaza-mayor', 'museo', 'estadio', 'aeropuerto'], [20, 226]], ['2', '#2456C7', ['molino', 'mercado', 'plaza-mayor', 'teatro', 'universidad', 'hospital'], [48, 368]], ['3', '#1E8449', ['playa', 'zoo', 'mercado', 'rio', 'museo', 'jardin-botanico'], [24, 468]]];
const badge = (number, color, x, y) => [rect(x - 15, y - 15, 30, 30, { rx: 8, fill: color, stroke: '#fff', 'stroke-width': 2.5 }), texto(number, x, y, 21, { color: '#fff', peso: 700 })];
export default () => {
  const at = (key) => STOPS[key].slice(0, 2), on = (key) => LINES.filter(([, , stops]) => stops.includes(key)), river = 'M-10,350Q140,330 220,340T340,520T660,470';
  const zones = Object.fromEntries(Object.entries(STOPS).map(([key, [x, y, label]]) => { const mine = on(key).map(([number]) => number); return [key, { circle: [x, y, 21], fill: '#FFFFFF', say: `pone «${label}», ${mine.length > 1 ? `líneas ${mine.join(' y ')}` : `línea ${mine[0]}`}`, ring: false }]; }));
  return {
    w: W, h: H, alt: 'Plano de un metro con tres líneas numeradas, 1, 2 y 3, y el nombre de cada estación.',
    under: [rect(0, 0, W, H, { fill: '#F4F6FB' }), trazo(river, { fill: 'none', stroke: '#CDEBFA', 'stroke-width': 46 }), rect(436, 100, 60, 26, { rx: 13, fill: '#DDF0C8' }), rect(140, 180, 84, 50, { rx: 24, fill: '#DDF0C8' }),
      LINES.map(([, color, stops]) => [line(`M${stops.map((key) => at(key).join(',')).join('L')}`, '#fff', 17), line(`M${stops.map((key) => at(key).join(',')).join('L')}`, color, 11)])],
    over: [Object.keys(STOPS).map((key) => { const [x, y] = at(key), mine = on(key); return mine.length > 1 ? [circulo(x, y, 19, { fill: 'none', stroke: INK, 'stroke-width': 4 }), mine.map(([, color], i) => circulo(x + (i ? 7 : -7), y, 5.5, { fill: color }))] : circulo(x, y, 13, { fill: '#fff', stroke: mine[0][1], 'stroke-width': 6 }); }),
      LINES.map(([number, color, , [x, y]]) => badge(number, color, x, y)), art('metro', 590, 500, 74), LINES.map(([number, color], i) => [badge(number, color, 300 + i * 86, 562)]), circulo(40, 562, 13, { fill: '#fff', stroke: INK, 'stroke-width': 4 }), art('sailboat', 30, 326, 30)],
    labels: [Object.values(STOPS).map(([, , label, [x, y]]) => tag(label, x, y, 18, { opacity: 0.8 })), texto('Cambio de línea', 60, 562, 17, { color: INK, ancla: 'start' }), LINES.map(([number], i) => texto(`L${number}`, 338 + i * 86, 562, 17, { color: INK }))], zones,
  };
};
