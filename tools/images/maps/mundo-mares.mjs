// Diecinueve mares y golfos, con los contornos de Natural Earth hasta la costa. Los océanos se ven, sin zona. El de Bering sale partido, a los dos lados.
import { NE, clipped, coast, pathOf, physical, wide } from './_mundo2.mjs';
import { waves, zonesOf } from './_geo.mjs';

const map = wide(760, 74, -52), { project, w, h } = map;
const DECO = [['ballena', 75, 300, 38], ['velero', 318, 270, 32], ['tortuga', 500, 330, 28]];
const BLUES = ['#7FCBE6', '#93B9F0', '#7FD6CF', '#A7A9EE'];
const SMALL = ['mar-negro', 'mar-caspio', 'mar-rojo'];
const SAY = {
  'mar-caribe': 'agua entre islas y dos tierras', 'golfo-de-mexico': 'agua redonda, casi rodeada de tierra', 'bahia-de-hudson': 'agua metida en la tierra', 'golfo-de-alaska': 'agua en una curva de la costa', 'golfo-de-guinea': 'agua en un rincón de la costa oeste', 'mar-mediterraneo': 'agua alargada entre tres tierras', 'mar-negro': 'agua casi cerrada',
  'mar-caspio': 'agua rodeada de tierra', 'mar-rojo': 'agua muy estrecha y larga', 'mar-arabigo': 'agua abierta por el sur', 'golfo-de-bengala': 'agua abierta por el sur', 'mar-de-china-meridional': 'agua entre el continente y muchas islas', 'mar-de-filipinas': 'agua abierta, al este de unas islas', 'mar-de-bering': 'agua entre dos tierras, partida en dos lados del mapa',
  'mar-de-ojotsk': 'agua detrás de una tierra larga', 'mar-del-coral': 'agua cálida junto a una isla enorme', 'mar-de-tasmania': 'agua entre una isla enorme y otras dos', 'mar-del-norte': 'agua entre una isla y el continente', 'mar-baltico': 'agua alargada, casi cerrada',
};
const TINT = { 'mar-caribe': 0, 'golfo-de-mexico': 1, 'bahia-de-hudson': 0, 'golfo-de-alaska': 2, 'golfo-de-guinea': 1, 'mar-mediterraneo': 0, 'mar-negro': 1, 'mar-caspio': 2, 'mar-rojo': 1, 'mar-arabigo': 2, 'golfo-de-bengala': 0, 'mar-de-china-meridional': 1, 'mar-de-filipinas': 2, 'mar-de-bering': 1, 'mar-de-ojotsk': 0, 'mar-del-coral': 0, 'mar-de-tasmania': 3, 'mar-del-norte': 3, 'mar-baltico': 2 };
export default () => {
  const rings = coast(map), keys = zonesOf('mundo-mares'), areas = clipped(map, rings, keys.map((key) => [key, NE.mares[key]]), { on: 'sea', tol: 0.6, specks: 5 });
  return {
    w, h, project, alt: 'Mapa del mundo con diecinueve mares y golfos en azules distintos, sin nombres ni fronteras.',
    under: physical('mundo-mares', map, rings, { calm: true, deco: DECO }), over: waves('mares-del-mundo', w, h, rings, { gap: 46, opacity: 0.8, boxes: DECO.map(([, x, y, size]) => [x - size / 2, y - size / 2, size, size]) }),
    zones: Object.fromEntries(keys.map((key) => [key, { d: pathOf(areas[key]), fill: BLUES[TINT[key]], say: SAY[key], ...(!SMALL.includes(key) && { ring: false }) }])),
  };
};
