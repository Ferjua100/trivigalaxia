// El mapa de senderos: cada cuadro es 1 km, tres senderos con su manera de dibujarse y los símbolos explicados en la leyenda.
import { compassRose, outline } from './_base.mjs';
import { INK, art, grupo, line, rect, scaleBar, texto, trazo } from './_planos.mjs';
import { placa } from '../families/simbolo.mjs';
import { smooth } from './espana-rios.mjs';

const W = 640, S = 72, LEFT = 32, TOP = 14, H = 596, X = (x) => LEFT + x * S, Y = (y) => TOP + (6 - y) * S;
/** clave → [km al este, km al norte, símbolo, en la leyenda, lo que se oye] */
const PLACES = {
  aparcamiento: [1, 1, 'parking', 'Aparcamiento'], camping: [3, 1, 'camping', 'Camping'], puente: [5, 1, 'puente', 'Puente'], embarcadero: [7, 1, 'embarcadero', 'Embarcadero'], fuente: [1, 3, 'fuente', 'Fuente'],
  ermita: [4, 3, 'ermita', 'Ermita'], cueva: [6, 3, 'cueva', 'Cueva'], refugio: [4, 5, 'refugio', 'Refugio'], mirador: [6, 5, 'mirador', 'Mirador'], cascada: [7, 5, 'cascada', 'Cascada'],
};
const TRAILS = [['Sendero rojo', '#D8344A', ['aparcamiento', 'fuente', 'ermita', 'refugio'], ''], ['Sendero azul', '#2456C7', ['aparcamiento', 'camping', 'puente', 'embarcadero'], '15 11'], ['Sendero verde', '#1E8449', ['ermita', 'cueva', 'mirador', 'cascada'], '1 12']];
const sign = (name, x, y, size) => grupo(placa(name), { transform: `translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})` });
export default () => {
  const at = (key) => [X(PLACES[key][0]), Y(PLACES[key][1])], curve = (points) => outline(smooth(points.map(([x, y]) => [X(x), Y(y)]), 6), false);
  const river = curve([[7.35, 6.1], [7.25, 5.2], [7.3, 4.2], [6.95, 3.1], [6.2, 2.2], [5.2, 1.55], [4.95, 1], [5.1, 0.4], [4.9, -0.1]]), lake = outline(smooth([[6.3, 0.3], [6.6, 0.85], [7.4, 1.0], [8.1, 1.25], [8.1, -0.1], [6.4, -0.1], [6.3, 0.3]].map(([x, y]) => [X(x), Y(y)]), 6));
  const woods = [[0.45, 5.4], [1.1, 5.1], [1.9, 5.5], [0.5, 4.4], [1.6, 4.4], [2.5, 4.7], [2.1, 2.2], [2.8, 2.4], [3.6, 2.1], [0.4, 2], [4.9, 4.2], [7.6, 2.5]], hills = [[3, 5.4], [5.1, 5.6], [2.9, 3.6], [7.7, 3.9]];
  const road = (color, stops, dash) => { const d = `M${stops.map((key) => at(key).join(',')).join('L')}`; return [line(d, '#fff', 12), line(d, color, 7).replace('/>', dash ? ` stroke-dasharray="${dash}"/>` : '/>')]; };
  const base = TOP + 6 * S, legend = ['aparcamiento', 'camping', 'puente', 'fuente', 'embarcadero', 'ermita', 'cueva', 'refugio', 'mirador', 'cascada'].map((key, i) => [PLACES[key], [36, 170, 284, 392, 502][i % 5], base + 36 + Math.floor(i / 5) * 38]);
  return {
    w: W, h: H, alt: 'Mapa de un monte con cuadrícula, tres senderos y diez sitios marcados con símbolos. Debajo está la leyenda.',
    under: [
      rect(0, 0, W, H, { fill: '#F2EAD6' }), rect(LEFT, TOP, 8 * S, 6 * S, { fill: '#DDEFC4' }), trazo(outline(smooth([[0, 6], [0, 3.9], [1.6, 3.7], [3, 4.2], [3.4, 6], [0, 6]].map(([x, y]) => [X(x), Y(y)]), 4)), { fill: '#CBE5A8' }),
      line(river, '#8FD0EE', 15), trazo(lake, { fill: '#8FD0EE' }), line(`M${X(7.1)},${Y(0.5)}q8,-7 16,0t16,0M${X(6.7)},${Y(0.25)}q8,-7 16,0`, '#fff', 2.6),
      line([...Array.from({ length: 9 }, (_, i) => `M${X(i)},${TOP}v${6 * S}`), ...Array.from({ length: 7 }, (_, i) => `M${LEFT},${Y(i)}h${8 * S}`)].join(''), '#9BB98A', 1.4), trazo(`M0,0H${W}V${H}H0ZM${LEFT},${TOP}V${base}H${LEFT + 8 * S}V${TOP}Z`, { fill: '#F2EAD6' }), rect(LEFT, TOP, 8 * S, 6 * S, { fill: 'none', stroke: INK, 'stroke-width': 3 }),
      hills.map(([x, y]) => art('mountain', X(x), Y(y), 44)), woods.map(([x, y], i) => art(i % 3 ? 'evergreen-tree' : 'deciduous-tree', X(x), Y(y), 32)), TRAILS.map(([, color, stops, dash]) => road(color, stops, dash)),
    ],
    over: [
      Object.entries(PLACES).map(([key, place]) => sign(place[2], ...at(key), 38)), compassRose(X(0.48), Y(5.52), 28),
      rect(LEFT - 16, base + 12, W - 32, H - base - 20, { rx: 12, fill: '#fff', stroke: INK, 'stroke-width': 2 }), legend.map(([place, x, y]) => sign(place[2], x, y, 28)),
      TRAILS.map(([, color, , dash], i) => line(`M${36 + i * 158},${base + 114}h38`, color, 7).replace('/>', dash ? ` stroke-dasharray="${dash === '1 12' ? '1 12' : '11 9'}"/>` : '/>')), scaleBar(W - 120, base + 104, S, '1 km'),
    ],
    labels: [legend.map(([place, x, y]) => texto(place[3], x + 18, y, 14.8, { color: INK, ancla: 'start' })), TRAILS.map(([name], i) => texto(name, 82 + i * 158, base + 115, 15, { color: INK, ancla: 'start' }))],
    zones: Object.fromEntries(Object.entries(PLACES).map(([key, place]) => [key, { circle: [...at(key), 27], fill: '#FFFFFF', say: `el símbolo de ${place[3].toLowerCase()}`, ring: false }])),
  };
};
