// Los seis continentes y los cinco océanos. Europa y Asia se separan por los Urales y el Cáucaso; el océano Antártico empieza en 60° S.
import { flatAtlas, outline } from './_base.mjs';
import { SEA, el, sprite, waves } from './_geo.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { antarctica, world } from './_mundo.mjs';
import { mundo } from '../families/_mapas.mjs';
import { CONTINENTES, paises } from '../families/_paises.mjs';

const map = world(640, 84, -86), { project, w: W, h: H } = map;
const OTHERS = { america: ['Greenland', 'Puerto Rico', 'Falkland Is.', 'Fr. Guiana'], africa: ['W. Sahara'], europa: ['Kosovo', 'Faeroe Is.'], asia: ['Palestine', 'Taiwan', 'Hong Kong', 'Macao'], oceania: ['New Caledonia'] };
const URALS = [[19, 72], [19, 50], [32, 44], [37, 44.5], [47, 41.5], [50, 45], [52, 51], [59, 52], [60, 60], [66, 68], [60, 71], [70, 77], [50, 84], [19, 84]];
/** Hasta dónde llega cada océano; la tierra se quita después. El Pacífico es lo que queda. */
const REACH = [
  ['oceano-antartico', [[-169, -60], [190.9, -60], [190.9, -89], [-169, -89]]],
  ['oceano-artico', [[-169, 66.5], [190.9, 66.5], [190.9, 89], [-169, 89]]],
  ['', [[27, 40.3], [42.5, 40.3], [42.5, 48], [27, 48]]], ['', [[45, 35], [57, 35], [57, 49], [45, 49]]], // mar Negro y mar Caspio
  ['oceano-indico', [[20, -60], [20, -30], [36, 0], [36, 14], [32, 30.2], [45, 32], [66, 27], [78, 25], [88, 25], [98.5, 18], [98.5, 8], [103.5, 1.2], [105.5, -6], [120, -9], [130, -11], [141.8, -9.5], [142.5, -11], [145, -37], [147, -43], [147, -60]]],
  ['oceano-artico', [[30, 62], [45, 62], [45, 66.6], [30, 66.6]]], // el mar Blanco
  ['oceano-atlantico', [[-67, -60], [-67, -56], [-69, -52], [-69, -45], [-64, -38], [-60, -35], [-45, -15], [-50, -5], [-65, 0], [-76, 5], [-79.5, 9], [-84, 11.5], [-92, 16], [-100, 20], [-100, 30], [-88, 34], [-80, 42], [-96, 58], [-96, 66.5], [30, 66.5], [30, 54], [42, 44], [42, 40], [37, 38], [37, 31.5], [31, 30.5], [16, 15], [20, -20], [20, -60]]],
];
const DRESS = {
  africa: ['#FFD98A', 'tierra grande, casi toda en el centro'], america: ['#D3EDA6', 'tierra muy larga, de arriba abajo'], antartida: ['#FFFFFF', 'tierra blanca, abajo del todo'], asia: ['#FFC7D3', 'tierra muy grande'], europa: ['#D9CBFF', 'tierra pequeña, pegada a otra más grande'],
  oceania: ['#FFC9A0', 'una isla enorme y otras más pequeñas'], 'oceano-atlantico': ['#B4E0F6', 'agua alargada entre dos tierras'], 'oceano-pacifico': ['#C6E9F8', 'agua, la zona más grande'], 'oceano-indico': ['#A6DCEB', 'agua'], 'oceano-artico': ['#DDF1F8', 'agua, arriba del todo'], 'oceano-antartico': ['#D3E6F6', 'agua alrededor de la tierra blanca'],
};
export default () => {
  const { topo, geoms } = mundo('50m'), flat = flatAtlas(topo, project, { tol: 0.5, specks: 1.6, jump: map.jump }), step = 1 / 3, cols = Math.round(W / step);
  const groups = Object.fromEntries(Object.keys(CONTINENTES).map((key) => { const nums = new Set([...paises.values()].filter((country) => country.continente === key).map((country) => country.num)); return [key, geoms.filter((g) => (nums.has(g.id) || OTHERS[key].includes(g.properties.name)) && g.id !== '643' && g.id !== '010')]; }));
  const at = Object.entries(groups).map(([key, list]) => [key, mask(flat.rings(list), W, H, step)]), russia = mask(flat.rings(geoms.filter((g) => g.id === '643')), W, H, step), west = mask([URALS.map(project)], W, H, step), south = mask([antarctica(map)], W, H, step);
  const reach = REACH.map(([key, points]) => [key, mask([points.map((point) => project(point))], W, H, step)]);
  const areas = traceAreas(W, H, (x, y, c, r) => {
    const i = r * cols + c;
    return south[i] ? 'antartida' : russia[i] ? (west[i] ? 'europa' : 'asia') : at.find(([, in_]) => in_[i])?.[0] ?? (reach.find(([, in_]) => in_[i]) ?? ['oceano-pacifico'])[0];
  }, { step, tol: 0.5, specks: 3 });
  const lands = [...Object.keys(CONTINENTES), 'antartida'].flatMap((key) => areas[key]), deco = [['ballena', 70, 330, 34], ['velero', 262, 205, 28], ['tortuga', 440, 300, 26], ['pinguino', 420, 432, 24]];
  return {
    w: W, h: H, project, alt: 'Mapa del mundo con cada continente de un color y cada océano de un azul, sin nombres.',
    under: el('rect', { width: W, height: H, fill: SEA }),
    over: [waves('continentes', W, H, lands, { gap: 64, boxes: deco.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size]) }), deco.map(([name, x, y, size]) => sprite(name, x, y, size))],
    zones: Object.fromEntries(Object.entries(DRESS).map(([key, [fill, say]]) => [key, { d: areas[key].map((ring) => outline(ring)).join(''), fill, say }])),
  };
};
