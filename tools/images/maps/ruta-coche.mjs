// La ruta en coche: cuadros de 1 cm que valen 10 km, diez pueblos y los kilómetros escritos en cada carretera.
import { compassRose, outline, trazo } from './_base.mjs';
import { INK, art, circulo, line, rect, tag, texto } from './_planos.mjs';
import { smooth } from './espana-rios.mjs';

const W = 640, S = 76, LEFT = 50, TOP = 56, H = 462, X = (km) => LEFT + (km / 10) * S, Y = (km) => TOP + 4 * S - (km / 10) * S;
/** clave → [km al este, km al norte, rótulo, [rótulo: dx, dy]] */
const TOWNS = {
  villarroble: [0, 20, 'Villarroble', [-1, -30]], puentenuevo: [10, 20, 'Puentenuevo', [26, -30]], fuenteclara: [30, 20, 'Fuenteclara', [-4, 32]], montealto: [30, 40, 'Montealto', [14, -28]], rioclaro: [50, 40, 'Rioclaro', [0, -28]],
  castilviejo: [10, 0, 'Castilviejo', [0, 30]], valdeolmos: [30, 0, 'Valdeolmos', [0, 30]], marazul: [70, 20, 'Marazul', [-24, 33]], torreluna: [50, 0, 'Torreluna', [0, 30]], penablanca: [20, 40, 'Peñablanca', [-26, -28]],
};
/** [desde, hasta, km, curva (unidades a un lado), cuánto baja el número para no tapar una carretera corta] */
const ROADS = [['villarroble', 'puentenuevo', 12, 0, 26], ['puentenuevo', 'fuenteclara', 24, -14, 0], ['fuenteclara', 'marazul', 42, -16, 0], ['fuenteclara', 'montealto', 25, 22, 0], ['montealto', 'penablanca', 11, 0, 26], ['montealto', 'rioclaro', 22, -14, 0], ['rioclaro', 'marazul', 32, -20, 0], ['puentenuevo', 'castilviejo', 21, -14, 0], ['castilviejo', 'valdeolmos', 20, 0, 0], ['valdeolmos', 'fuenteclara', 23, 18, 0], ['valdeolmos', 'torreluna', 26, 14, 0], ['torreluna', 'marazul', 30, 16, 0]];
export default () => {
  const at = (key) => [X(TOWNS[key][0]), Y(TOWNS[key][1])];
  const bend = ([from, to, , side]) => { const [a, b] = [at(from), at(to)], [dx, dy] = [b[0] - a[0], b[1] - a[1]], k = Math.hypot(dx, dy); return smooth([a, [a[0] + dx / 2 + (dy / k) * side, a[1] + dy / 2 - (dx / k) * side], b], 8); };
  const lines = ROADS.map((road) => ({ road, points: bend(road), fast: road[2] === 42 }));
  const d = ({ points }) => outline(points, false), centre = ({ points }) => points[Math.floor(points.length / 2)];
  const base = TOP + 4 * S, coast = outline([[W, 0], [612, 0], [604, 70], [618, 130], [598, 176], [590, 208], [600, 246], [616, 300], [600, 360], [614, 430], [606, 462], [W, H]]);
  const shield = (road) => { const [x, y] = [centre(road)[0], centre(road)[1] + road.road[4]], label = `${road.road[2]} km`, wide = road.fast ? 58 : 54; return [rect(x - wide / 2, y - 12, wide, 24, { rx: 7, fill: road.fast ? '#2456C7' : '#fff', stroke: road.fast ? '#fff' : INK, 'stroke-width': 1.8 }), texto(label, x, y, 16, { color: road.fast ? '#fff' : INK, peso: 700 })]; };
  return {
    w: W, h: H, alt: 'Mapa de carreteras con cuadrícula, diez pueblos con su nombre y los kilómetros escritos en cada carretera.',
    under: [
      rect(0, 0, W, H, { fill: '#EAF3D2' }), line([...Array.from({ length: 9 }, (_, i) => `M${LEFT + i * S},0v${base + 40}`), ...Array.from({ length: 5 }, (_, i) => `M0,${TOP + i * S}H${W}`)].join(''), '#CBD9AE', 1.6), trazo(coast, { fill: '#BCE5F7', stroke: '#8FBCD6', 'stroke-width': 1.6 }), line('M618,34q5,-5 10,0t10,0M622,330q5,-5 10,0t10,0M620,400q5,-5 10,0', '#fff', 2.6),
      art('mountain', X(38), Y(33), 42), art('snow-capped-mountain', X(6), Y(36), 50), art('evergreen-tree', X(23), Y(31), 26), art('evergreen-tree', X(20), Y(11), 28), art('deciduous-tree', X(41), Y(9), 28), art('deciduous-tree', X(2), Y(8), 30), art('evergreen-tree', X(61), Y(5), 26),
      lines.map((road) => [line(d(road), road.fast ? '#173E94' : '#5C6B84', road.fast ? 13 : 9), line(d(road), road.fast ? '#5E8DF0' : '#fff', road.fast ? 9 : 5.5), road.fast ? line(d(road), '#fff', 2) : ''])],
    over: [Object.keys(TOWNS).map((key) => circulo(...at(key), 8, { fill: '#D8344A', stroke: '#fff', 'stroke-width': 2.5 })), lines.map(shield), art('automobile', X(56), Y(23.6), 38), compassRose(36, 36, 28),
      rect(12, base + 46, W - 60, 40, { rx: 10, fill: '#fff', stroke: INK, 'stroke-width': 1.8 }), line(`M30,${base + 68}h${S}M30,${base + 61}v14M${30 + S},${base + 61}v14`, INK, 3.4), line(`M302,${base + 66}h46`, '#5C6B84', 9), line(`M302,${base + 66}h46`, '#fff', 5.5), line(`M448,${base + 66}h46`, '#173E94', 13), line(`M448,${base + 66}h46`, '#5E8DF0', 9), line(`M448,${base + 66}h46`, '#fff', 2)],
    labels: [Object.entries(TOWNS).map(([key, [, , label, [dx, dy]]]) => tag(label, at(key)[0] + dx, at(key)[1] + dy, 16.5, { opacity: 0.85 })), texto('1 cm = 10 km', 34 + S + 14, base + 67, 17, { color: INK, ancla: 'start', peso: 700 }), texto('Carretera', 358, base + 67, 16, { color: INK, ancla: 'start' }), texto('Autovía', 506, base + 67, 16, { color: INK, ancla: 'start' })],
    zones: Object.fromEntries(Object.entries(TOWNS).map(([key, [, , label]]) => [key, { circle: [...at(key), 17], fill: '#FFE3B3', say: `pone «${label}»`, ring: false }])),
  };
};
