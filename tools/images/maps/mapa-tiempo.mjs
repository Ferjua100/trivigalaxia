// El mapa del tiempo: diez zonas con su símbolo y su temperatura. Los datos están en docs/MAPAS.md §4 y no cambian.
import { INK, circulo, el, grupo, outline, rectPoints, texto, trazo } from './_base.mjs';
import { BOX, H as MAP_H, PROVINCES, PROVINCE_IDS, W, backdrop, flat, mainland } from './_espana.mjs';
import { sprite } from './_geo.mjs';

const H = 600;
const SIZE = 50;      // en un móvil de 360 px se quedan en la mitad
const WEATHER = { lluvia: ['nube-con-lluvia', 'Lluvia', 'nubes con lluvia'], nieve: [null, 'Nieve', 'nubes con nieve'], niebla: [null, 'Niebla', 'niebla'], nubes: ['nube', 'Nubes', 'nubes'], viento: ['viento', 'Viento', 'mucho viento'], sol: ['sol', 'Sol', 'sol'], tormenta: ['tormenta', 'Tormenta', 'tormenta con rayos'] };
/** clave → [provincias, tiempo, grados, color, sitio del símbolo] */
const ZONES = {
  galicia: [['a-coruna', 'lugo', 'ourense', 'pontevedra'], 'lluvia', 11, '#C9DAF0', mainland([-7.95, 42.85])],
  cantabrico: [['asturias', 'cantabria', 'bizkaia', 'gipuzkoa', 'alava'], 'lluvia', 12, '#D8E6F5', mainland([-5.35, 43.44])],
  pirineos: [['navarra', 'huesca'], 'nieve', -3, '#EEF3FA', mainland([-0.65, 42.5])],
  'castilla-y-leon': [['leon', 'zamora', 'salamanca', 'valladolid', 'palencia', 'burgos', 'soria', 'segovia', 'avila'], 'niebla', 4, '#E3E1DA', mainland([-4.8, 41.7])],
  'madrid-y-la-mancha': [['madrid', 'toledo', 'guadalajara', 'cuenca', 'ciudad-real', 'albacete'], 'nubes', 9, '#EDE6D2', mainland([-3.15, 39.6])],
  cataluna: [['lleida', 'barcelona', 'girona', 'tarragona'], 'viento', 14, '#FBE3B4', mainland([1.75, 41.8])],
  levante: [['castellon', 'valencia', 'alicante', 'murcia'], 'sol', 18, '#FFE08A', mainland([-0.28, 39.5])],
  andalucia: [['huelva', 'sevilla', 'cordoba', 'jaen', 'cadiz', 'malaga', 'granada', 'almeria'], 'sol', 20, '#FFD27A', mainland([-4.6, 37.45])],
  baleares: [['islas-baleares'], 'tormenta', 16, '#D9CBFF', mainland([2.85, 38.75])],
  canarias: [['las-palmas', 'santa-cruz-de-tenerife'], 'sol', 23, '#FFC98F', [BOX[0] + 92, BOX[1] + 30]],
};
const fog = (x, y, size) => grupo([sprite('nube', x, y - size * 0.16, size * 0.86), trazo([0.2, 0.36, 0.52].map((k, i) => `M${(x - size * (0.42 - i * 0.05)).toFixed(1)},${(y + size * k).toFixed(1)}h${(size * (0.84 - i * 0.1)).toFixed(1)}`).join(''), { fill: 'none', stroke: '#7F8CA6', 'stroke-width': size * 0.08, 'stroke-linecap': 'round' })]);
/** Tres copos grandes: los del emoji son dos puntos y en un móvil no se distinguen. */
const flake = (x, y, r) => trazo([0, 60, 120].map((turn) => { const a = (turn * Math.PI) / 180, dx = r * Math.sin(a), dy = r * Math.cos(a); return `M${(x - dx).toFixed(1)},${(y - dy).toFixed(1)}L${(x + dx).toFixed(1)},${(y + dy).toFixed(1)}`; }).join(''), { fill: 'none', stroke: '#1668C7', 'stroke-width': r * 0.42, 'stroke-linecap': 'round' });
const snow = (x, y, size) => grupo([sprite('nube', x, y - size * 0.16, size * 0.86), [[-0.28, 0.3], [0, 0.42], [0.28, 0.3]].map(([dx, dy]) => flake(x + size * dx, y + size * dy, size * 0.13))]);
const symbol = (name, x, y, size) => (name === 'niebla' ? fog(x, y, size) : name === 'nieve' ? snow(x, y, size) : sprite(WEATHER[name][0], x, y, size));
export const degrees = (value) => `${String(value).replace('-', '−')}°`;

export default () => {
  const zones = {}, over = [], labels = [];
  for (const [key, [provinces, weather, heat, fill, [x, y]]] of Object.entries(ZONES)) {
    zones[key] = { d: flat.d(PROVINCES.filter((g) => provinces.some((name) => PROVINCE_IDS[name] === g.id))), fill, say: `${WEATHER[weather][2]}, ${heat < 0 ? `${-heat} grados bajo cero` : `${heat} grados`}`, at: [x, y + 6] };
    over.push(symbol(weather, x - 23, y, SIZE), el('rect', { x: x + 2, y: y - 13, width: heat < 0 || heat > 9 ? 40 : 32, height: 26, rx: 13, fill: '#fff', stroke: INK, 'stroke-width': 1.6 }));
    labels.push(texto(degrees(heat), x + (heat < 0 || heat > 9 ? 23 : 19), y, 17, { color: INK, peso: 700 }));
  }
  const legend = [trazo(outline(rectPoints(8, MAP_H + 6, W - 16, H - MAP_H - 14, 12)), { fill: '#fff', stroke: INK, 'stroke-opacity': 0.5, 'stroke-width': 2 }), Object.keys(WEATHER).map((name, i) => { const x = 54 + i * 88.5; return [symbol(name, x, MAP_H + 28, 38), texto(WEATHER[name][1], x, MAP_H + 58, 14.5, { color: INK })]; })];
  return {
    w: W, h: H, alt: 'Mapa del tiempo de España, con un símbolo y una temperatura en cada zona, y una leyenda debajo.',
    under: [el('rect', { width: W, height: H, fill: '#BFE6F8' }), backdrop('tiempo', [['velero', 34, 200, 38]]), trazo(flat.d(PROVINCES), { fill: '#F6F3E6', stroke: '#8FA9BD', 'stroke-width': 1.2, 'stroke-linejoin': 'round' })],
    over: [over, legend], labels, zones,
  };
};
void circulo;
