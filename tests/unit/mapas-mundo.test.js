// Los mapas del mundo y de los continentes de la segunda tanda (docs/MAPAS.md §4): sitios conocidos, [lon, lat], y la zona en la que tienen que caer.
// Lo común a todos (zonas que faltan, sobran o se pisan, y tocar a 360 px) está en mapas-dibujos.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAP_LIMITS, distanceTo, readyMap, touchAt } from '../../shared/maps.js';

const root = new URL('../../', import.meta.url), catalog = JSON.parse(readFileSync(new URL('content/maps.json', root), 'utf8'));
const PLACES = {
  caribe: { mexico: [-92, 17.5], guatemala: [-90.4, 15.5], belice: [-88.7, 17.2], 'el-salvador': [-88.9, 13.75], honduras: [-86.6, 14.8], nicaragua: [-85, 13], 'costa-rica': [-84, 10], panama: [-80.3, 8.6], colombia: [-74, 7], venezuela: [-66, 8], cuba: [-78.5, 21.7], jamaica: [-77.4, 18.15], haiti: [-72.3, 19], 'republica-dominicana': [-70.3, 18.9], 'puerto-rico': [-66.4, 18.2], bahamas: [-78, 24.5], barbados: [-59.55, 13.18], 'trinidad-y-tobago': [-61.3, 10.45] },
  oceania: { australia: [134, -24], 'nueva-zelanda': [171, -43.5], 'papua-nueva-guinea': [144, -6.5], 'islas-salomon': [160.2, -9.6], vanuatu: [166.9, -15.4], fiyi: [178, -17.8], samoa: [-172, -13.8], tonga: [-175.2, -21.1], tuvalu: [179.2, -8.5], kiribati: [173, 1.4], nauru: [166.9, -0.5], 'islas-marshall': [171.3, 7.1], micronesia: [158.2, 6.9], palaos: [134.6, 7.5] },
  'sudeste-asiatico': { myanmar: [96, 21], tailandia: [101, 15.5], laos: [102.5, 19.8], camboya: [105, 12.7], vietnam: [108.2, 14], malasia: [102.3, 4], singapur: [103.82, 1.2], indonesia: [113.5, -1], brunei: [114.6, 4.6], filipinas: [121, 16.5], 'timor-oriental': [125.8, -8.8] },
  'mundo-rios': { amazonas: [-60, -3.2], parana: [-58.9, -27.5], orinoco: [-67.4, 6], misisipi: [-90.2, 35.1], 'san-lorenzo': [-71.2, 46.8], nilo: [32.6, 24.1], congo: [18.3, 1.9], niger: [2.1, 13.5], zambeze: [25.9, -17.9], danubio: [19, 47.5], volga: [44.5, 48.7], obi: [82.9, 55], yenisei: [92.9, 56], lena: [129.7, 62], ganges: [83, 25.3], indo: [68.4, 25.4], yangtse: [114.3, 30.6], 'rio-amarillo': [109.8, 40.6], mekong: [105.8, 15.1], murray: [142.2, -34.2] },
  'mundo-montanas': { andes: [-71, -14], 'montanas-rocosas': [-115, 48.5], apalaches: [-81, 37], alpes: [9.8, 46.6], 'alpes-escandinavos': [8.3, 61.6], urales: [59.2, 60], caucaso: [43.5, 42.9], atlas: [-7.9, 31.1], 'macizo-etiope': [38.5, 11], drakensberg: [29.4, -29], himalaya: [85.5, 28.5], altai: [88, 49], 'gran-cordillera-divisoria': [148.3, -36] },
  'mundo-desiertos': { sahara: [10, 24], kalahari: [22, -24], namib: [15, -23.5], 'desierto-de-arabia': [50, 20], 'desierto-de-karakum': [60, 39.5], taklamakan: [83, 39], 'desierto-de-gobi': [106, 43], 'desierto-de-thar': [71.5, 27], 'gran-desierto-de-victoria': [128, -28.5], 'desierto-de-sonora': [-112.5, 31.5], 'desierto-de-atacama': [-69.3, -24], 'desierto-de-la-patagonia': [-69, -46], antartida: [40, -80] },
  'mundo-mares': { 'mar-caribe': [-75, 15], 'golfo-de-mexico': [-90, 25], 'bahia-de-hudson': [-85, 59], 'golfo-de-alaska': [-146, 58], 'golfo-de-guinea': [4, 3], 'mar-mediterraneo': [18, 35], 'mar-negro': [34, 43], 'mar-caspio': [50.5, 42], 'mar-rojo': [38, 20.5], 'mar-arabigo': [65, 15], 'golfo-de-bengala': [89, 14], 'mar-de-china-meridional': [114, 14], 'mar-de-filipinas': [133, 18], 'mar-de-bering': [178, 57], 'mar-de-ojotsk': [149, 54], 'mar-del-coral': [155, -17], 'mar-de-tasmania': [160, -38], 'mar-del-norte': [3, 56], 'mar-baltico': [19.5, 57] },
  'mundo-peninsulas': { 'peninsula-iberica': [-4, 40], 'peninsula-italica': [13.5, 42.3], 'peninsula-escandinava': [15, 62], 'peninsula-balcanica': [22, 41.5], 'peninsula-de-anatolia': [33, 39], 'peninsula-arabiga': [46, 23], 'peninsula-del-indostan': [77, 18], 'peninsula-de-indochina': [102, 16], 'peninsula-de-malaca': [102, 4], 'peninsula-de-corea': [127.5, 37], 'peninsula-de-kamchatka': [159, 55], 'peninsula-de-alaska': [-158, 56.8], 'peninsula-de-baja-california': [-113.5, 28], 'peninsula-de-florida': [-81.5, 28], 'peninsula-de-yucatan': [-89, 20] },
  'mundo-husos': { 'menos-8': [-118.2, 34], 'menos-6': [-87.6, 41.9], 'menos-5': [-74, 40.7], 'menos-3': [-43.2, -22.9], cero: [-0.1, 51.5], 'mas-1': [12.5, 41.9], 'mas-2': [31.2, 30], 'mas-8': [116.4, 39.9], 'mas-9': [139.7, 35.7], 'mas-10': [151.2, -33.9] },
  'polo-norte': { 'polo-norte': [0, 90], 'oceano-artico': [170, 78], groenlandia: [-40, 72], islandia: [-18.6, 65], canada: [-100, 62], alaska: [-150, 65], rusia: [90, 65], noruega: [9.5, 61], suecia: [15.5, 62], finlandia: [26, 63], 'islas-svalbard': [18, 78.3], 'estrecho-de-bering': [-168.9, 65.9] },
  'polo-sur': { 'polo-sur': [0, -90], 'peninsula-antartica': [-64, -69], 'mar-de-weddell': [-40, -72], 'mar-de-ross': [180, -76], 'monte-erebus': [167.2, -77.5], 'macizo-vinson': [-85.6, -78.5], 'base-vostok': [106.8, -78.5], 'bases-espanolas': [-60.4, -62.7], 'america-del-sur': [-70, -51.5], 'oceano-antartico': [90, -63] },
};
/** Sitios que se ven y no son de nadie: en disputa, fuera de la lista o agua sin nombre. */
const NOWHERE = { caribe: [[-81.5, 28], [-75, 14.5]], 'sudeste-asiatico': [[121, 23.7], [104, 25]], oceania: [[138.5, -4], [165.5, -21.4]], 'mundo-mares': [[-35, 20], [80, -30]], 'mundo-desiertos': [[25, 5], [-60, -5], [20, -5]], 'mundo-peninsulas': [[75, 34.5], [20, 5]], 'polo-norte': [[10, 52], [-5, 62]], 'polo-sur': [[-59.5, -51.8], [60, -75], [0, -55]] };
function finger(map, [x, y]) {
  let zoom = 1, taps = 0, hit;
  do { hit = touchAt(map, x, y, (360 / map.w) * zoom, { canZoom: zoom < MAP_LIMITS.zoom }); taps += 1; if (hit.zone === null) zoom = Math.min(MAP_LIMITS.zoom, zoom * hit.zoom); } while (hit.zone === null && hit.doubt.length && taps < 6);
  return { zone: hit.zone, taps };
}
const skip = existsSync(new URL('tools/images/node_modules/d3-geo', root)) ? false : 'faltan los paquetes de tools/images';
for (const [id, places] of Object.entries(PLACES)) test(`${id}: cada sitio conocido cae en su zona, y a 360 px se elige en dos toques`, { skip }, async () => {
  const { project } = (await import(`../../tools/images/maps/${id}.mjs`)).default(), map = readyMap(JSON.parse(readFileSync(new URL(`public/maps/${catalog[id].f}`, root), 'utf8')));
  if (id !== 'mundo-husos') assert.deepEqual(Object.keys(places).sort(), Object.keys(catalog[id].zones).sort(), 'un sitio por zona');
  const nameOf = (n) => Object.keys(catalog[id].zones).find((key) => catalog[id].zones[key].n === n) ?? null;
  for (const [key, place] of Object.entries(places)) {
    const at = project(place), zone = map.byNumber.get(catalog[id].zones[key].n), got = finger(map, at);
    assert.ok(distanceTo(zone, ...at) <= (zone.line ? 4 : 1), `${key}: el sitio queda a ${distanceTo(zone, ...at).toFixed(1)}`);
    assert.equal(nameOf(got.zone), key); assert.ok(got.taps <= 2, `${key} pide ${got.taps} toques`);
  }
  for (const place of NOWHERE[id] ?? []) assert.ok(map.zones.every((zone) => distanceTo(zone, ...project(place)) > 0), `${place} no tendría que ser de ninguna zona`);
});
