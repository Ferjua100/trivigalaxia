// El globo terráqueo por la cara del Atlántico, con su eje un poco inclinado y su pie. Natural Earth por world-atlas (dominio público).
import { geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { merge } from 'topojson-client';
import { outline, thin } from './_base.mjs';
import { circulo, el, line, rect, trazo } from './_planos2.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { mundo } from '../families/_mapas.mjs';
import { CONTINENTES, paises } from '../families/_paises.mjs';

const W = 620, H = 556, CX = 310, CY = 232, R = 196, TILT = 16;
const project = geoOrthographic().rotate([32, 0, -TILT]).translate([CX, CY]).scale(R).clipAngle(90).precision(0.4), path = geoPath(project).digits(2);
const OTHERS = { 'america-del-norte': ['Greenland', 'Puerto Rico', 'Bermuda'], 'america-del-sur': ['Falkland Is.', 'Fr. Guiana'], africa: ['W. Sahara'], europa: ['Kosovo', 'Faeroe Is.'] };
const SOUTH = new Set(['Colombia', 'Venezuela', 'Guyana', 'Suriname', 'Ecuador', 'Peru', 'Brazil', 'Bolivia', 'Paraguay', 'Uruguay', 'Chile', 'Argentina']);
const TINT = { europa: '#DDD0FF', africa: '#FFDB94', 'america-del-norte': '#D7EEAE', 'america-del-sur': '#FFCBDB', 'oceano-atlantico': '#B4E0F5' };
const SAY = { europa: 'tierra, por encima de la raya de en medio', africa: 'tierra grande, a los dos lados de la raya de en medio', 'america-del-norte': 'tierra grande, por encima de la raya de en medio', 'america-del-sur': 'tierra grande que cruza la raya de en medio', 'oceano-atlantico': 'agua, en el centro de la bola' };
const ringsOf = (d) => (d ?? '').split(/(?=M)/).filter(Boolean).map((ring) => ring.replace(/[MZ]/g, '').split('L').map((p) => p.split(',').map(Number))).filter((ring) => ring.length > 2);
export default () => {
  const { topo, geoms } = mundo('110m'), continent = new Map([...paises.values()].map((country) => [country.num, country.continente])), parts = { europa: [], africa: [], 'america-del-norte': [], 'america-del-sur': [], otra: [] };
  for (const g of geoms) {
    const name = g.properties.name, extra = Object.keys(OTHERS).find((key) => OTHERS[key].includes(name)), where = CONTINENTES[continent.get(g.id)] ?? continent.get(g.id) ?? '';
    parts[extra ?? (SOUTH.has(name) ? 'america-del-sur' : /am.rica/i.test(where) ? 'america-del-norte' : /africa|áfrica/i.test(where) ? 'africa' : /europa/i.test(where) ? 'europa' : 'otra')].push(g);
  }
  const masks = Object.fromEntries(Object.entries(parts).map(([key, list]) => [key, mask(ringsOf(path(merge(topo, list))), W, H, 0.5)]));
  const poles = { 'polo-norte': project([0, 89.9]) ?? [CX, CY - R], 'polo-sur': null };
  const axis = [Math.sin((TILT * Math.PI) / 180), Math.cos((TILT * Math.PI) / 180)], north = [CX + Math.sign(poles['polo-norte'][0] - CX) * axis[0] * R, CY - axis[1] * R], south = [2 * CX - north[0], 2 * CY - north[1]], along = [(north[0] - CX) / R, (north[1] - CY) / R];
  const equator = [-1, 1].map((s) => [CX - s * along[1] * (R - 9), CY + s * along[0] * (R - 9)]), offLine = (x, y) => Math.abs((x - CX) * along[0] + (y - CY) * along[1]);
  const invert = (x, y) => project.invert([x, y]);
  // Sin el golfo de San Lorenzo: tan estrecho, los dos contornos se cruzarían.
  const atlantic = (lon, lat) => lat > -58 && lat < 66 && !(lat > 46 && lat < 53 && lon > -67 && lon < -55.5) && (lat > 50 ? lon > -65 && lon < 5 && !(lon > -2 && lat < 60) : lat > 30 ? lon > -100 && lon < -5.6 : lat > 8.5 ? lon > -98 && lon < -5 && !(lon < -84 && lat < 14) : lon > -78 && lon < 20 && !(lon < -68 && lat < 7));
  const areas = traceAreas(W, H, (x, y, c, r) => {
    if (Math.hypot(x - CX, y - CY) > R - 1.5 || Math.hypot(x - north[0], y - north[1]) < 25 || Math.hypot(x - south[0], y - south[1]) < 25 || offLine(x, y) < 10.5) return '';
    const i = r * Math.round(W / 0.5) + c;
    for (const key of ['europa', 'africa', 'america-del-norte', 'america-del-sur']) if (masks[key][i]) return key === 'europa' && invert(x, y)[0] > 58 ? '' : key;
    return !masks.otra[i] && atlantic(...invert(x, y)) ? 'oceano-atlantico' : '';
  }, { step: 0.5, tol: 0.55, specks: 9 });
  const zones = Object.fromEntries(Object.entries(areas).map(([key, rings]) => [key, { d: rings.map((ring) => outline(ring)).join(''), fill: TINT[key], say: SAY[key], ring: false }]));
  zones.ecuador = { line: equator, w: 20, fill: '#E0559A', say: 'raya que parte la bola en dos mitades', at: [CX + (equator[0][0] - CX) * -0.1, CY + (equator[0][1] - CY) * -0.1] };
  zones['polo-norte'] = { circle: [...north, 23], ring: false, fill: '#FFFFFF', say: 'donde el eje sale de la bola, por la parte de más arriba' };
  zones['polo-sur'] = { circle: [...south, 23], ring: false, fill: '#FFFFFF', say: 'donde el eje sale de la bola, por la parte de más abajo' };
  const base = [[208, 548], [212, 524], [238, 508], [276, 496], [286, 457], [334, 457], [344, 496], [382, 508], [408, 524], [412, 548]];
  zones.pie = { polygon: base, fill: '#C98B4F', say: 'lo que sujeta la bola' };
  // El arco que une los dos extremos del eje, por la derecha, como en los de verdad.
  const far = R + 22, from = Math.atan2(north[1] - CY, north[0] - CX), arc = Array.from({ length: 41 }, (_, i) => { const a = from + (i / 40) * Math.PI; return [CX + far * Math.cos(a), CY + far * Math.sin(a)]; }), stick = (p, k) => [CX + (p[0] - CX) * k, CY + (p[1] - CY) * k];
  const earth = trazo(thinned(path(merge(topo, geoms))), { fill: '#EEF0E6', stroke: '#8DA57A', 'stroke-width': 1 });
  return {
    w: W, h: H, alt: 'Una bola del mundo con su soporte, vista por un lado, con tierras de colores, una raya en medio y el eje un poco inclinado.',
    under: [
      rect(0, 0, W, H, { fill: '#F3EEFB' }), [[70, 90, 5], [560, 70, 6], [40, 330, 4], [590, 360, 5], [120, 470, 5], [500, 480, 4], [110, 30, 3], [470, 24, 3]].map(([x, y, r]) => trazo(`M${x},${y - 2 * r}l${r * 0.6},${r * 1.4}l${r * 1.4},${r * 0.6}l${-r * 1.4},${r * 0.6}l${-r * 0.6},${r * 1.4}l${-r * 0.6},${-r * 1.4}l${-r * 1.4},${-r * 0.6}l${r * 1.4},${-r * 0.6}Z`, { fill: '#D3C3F4' })),
      el('ellipse', { cx: 310, cy: 547, rx: 150, ry: 9, fill: '#D9CFEC' }), line(outline(arc, false), '#7A4B22', 17), line(outline(arc, false), '#C98B4F', 11), line(outline([stick(north, 1.17), stick(south, 1.17)], false), '#5C6B84', 6),
      circulo(CX, CY, R, { fill: '#CFEAF7', stroke: '#4B7FA6', 'stroke-width': 4 }), earth, el('path', { d: outline(equator, false), fill: 'none', stroke: '#FFF3D6', 'stroke-width': 20 }),
    ],
    over: [
      trazo(thinned(path(geoGraticule10())), { fill: 'none', stroke: '#5E8FB0', 'stroke-width': 0.8, 'stroke-opacity': 0.35 }), line(outline([north, south], false), '#5C6B84', 2.4).replace('/>', ' stroke-dasharray="7 8" stroke-opacity="0.75"/>'), circulo(CX, CY, R, { fill: 'none', stroke: '#4B7FA6', 'stroke-width': 4 }),
      trazo(`M${CX - 150},${CY - 70}A${R - 30},${R - 30} 0 0 1 ${CX - 60},${CY - 156}`, { fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-opacity': 0.45 }),
      [north, south].map((p) => circulo(...p, 6, { fill: '#5C6B84', stroke: '#fff', 'stroke-width': 2 })), line('M230,527H390M291,474H329', '#8A5A2B', 3),
    ],
    zones,
  };
};
/** Menos puntos: lo de debajo casi no se ve. */
function thinned(d) { return (d ?? '').split(/(?=M)/).filter(Boolean).map((part) => { const closed = part.endsWith('Z'), points = part.replace(/[MZ]/g, '').split('L').map((p) => p.split(',').map(Number)); return outline(points.length > 4 && closed ? [...thin(points.slice(0, points.length >> 1), 0.6), ...thin(points.slice(points.length >> 1), 0.6)] : thin(points, 0.4), closed); }).join(''); }
