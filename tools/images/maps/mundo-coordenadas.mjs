// La red de paralelos y meridianos, cada 30°, con los grados escritos en los bordes. Se tocan los cruces.
import { INK, circulo, el, grupo, texto, trazo } from './_base.mjs';
import { zonesOf } from './_geo.mjs';
import { mask } from './_raster.mjs';
import { world, antarctica } from './_mundo.mjs';
import { plainWorld } from './mundo-lineas.mjs';
import { flatAtlas } from './_base.mjs';
import { mundo } from '../families/_mapas.mjs';

const LEFT = 48, TOP = 30, map = world(680, 78, -72, { left: LEFT, top: TOP }), { project, w: W, h: H } = map;
const value = (text) => (text === '0' ? 0 : Number(text.slice(0, -1)) * (/[so]$/.test(text) ? -1 : 1));
const LATS = [60, 30, 0, -30, -60], LONS = Array.from({ length: 11 }, (_, i) => -150 + i * 30);
export default () => {
  const { topo, geoms } = mundo('110m'), land = mask([...flatAtlas(topo, project, { tol: 0.6, specks: 0, jump: map.jump }).rings(geoms.filter((g) => g.id !== '010')), antarctica(map)], W, H, 1);
  const at = (key) => { const [lat, lon] = key.split('-'); return [value(lat), value(lon)]; }, dots = [];
  const zones = Object.fromEntries(zonesOf('mundo-coordenadas').map((key) => {
    const [lat, lon] = at(key), [x, y] = project([lon, lat]), dry = land[Math.floor(y) * W + Math.floor(x)];
    dots.push(circulo(x, y, 5, { fill: '#fff', stroke: INK, 'stroke-width': 2 }));
    return [key, { circle: [x, y, 19], say: `en ${dry ? 'tierra' : 'el mar'}, raya de pie número ${LONS.indexOf(lon) + 1}, raya tumbada número ${LATS.indexOf(lat) + 1}` }];
  }));
  const line = (points, main) => trazo(`M${points.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}`, { fill: 'none', stroke: main ? '#E0559A' : '#5C7FA8', 'stroke-width': main ? 3 : 1.6, 'stroke-opacity': main ? 1 : 0.8 });
  const label = (text, x, y) => texto(text, x, y, 15.5, { color: INK, peso: 700 });
  return {
    w: W, h: H, project, alt: 'Mapa del mundo con una red de rayas y los grados de latitud y longitud escritos en los bordes.',
    under: [plainWorld('mundo-coordenadas', map), LATS.map((lat) => line([project([-168.9, lat]), project([190.9, lat])], !lat)), LONS.map((lon) => line([project([lon, 78]), project([lon, -72])], !lon))],
    over: [dots, grupo([el('rect', { width: W, height: TOP, fill: '#fff' }), el('rect', { width: LEFT, height: H, fill: '#fff' }), trazo(`M${LEFT},${H}V${TOP}H${W}`, { fill: 'none', stroke: INK, 'stroke-width': 2 })])],
    labels: [LONS.map((lon) => label(lon ? `${Math.abs(lon)}° ${lon < 0 ? 'O' : 'E'}` : '0°', project([lon, 0])[0], 15)), LATS.map((lat) => label(lat ? `${Math.abs(lat)}° ${lat < 0 ? 'S' : 'N'}` : '0°', 23, project([0, lat])[1]))],
    zones,
  };
};
