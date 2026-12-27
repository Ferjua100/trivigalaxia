// Los mapas de «tocar» ya dibujados (docs/MAPAS.md §3 y §4): content/maps.json, para el servidor, y public/maps, que baja el navegador.
// Lo último, la geografía, solo si están los paquetes de tools/images: con ellos se sabe dónde cae cada ciudad en el dibujo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MAP_LIMITS, mapFileErrors, mapPairErrors, readyMap, touchAt } from '../../shared/maps.js';
import { MAPS } from '../../tools/images/maps/claves.mjs';
import { SITIOS } from '../../tools/images/datos/sitios.mjs';

const root = new URL('../../', import.meta.url), catalog = JSON.parse(readFileSync(new URL('content/maps.json', root), 'utf8'));
const raw = (id) => readFileSync(new URL(`public/maps/${catalog[id].f}`, root), 'utf8');
const files = new Map(Object.keys(catalog).map((id) => [id, JSON.parse(raw(id))])), ready = new Map([...files].map(([id, file]) => [id, readyMap(file)]));
const keyOf = (id, n) => Object.keys(catalog[id].zones).find((key) => catalog[id].zones[key].n === n) ?? null;
const inside = (rings, x, y) => rings.reduce((odd, ring) => { for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) if ((ring[i][1] > y) !== (ring[j][1] > y) && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) odd = !odd; return odd; }, false);
/** Un dedo en (x, y) con el mapa a 360 px de ancho: si hay que acercar, se acerca y se vuelve a tocar. */
function finger(map, x, y) {
  let zoom = 1, taps = 0, hit;
  do { hit = touchAt(map, x, y, (360 / map.w) * zoom, { canZoom: zoom < MAP_LIMITS.zoom }); taps += 1; if (hit.zone === null) zoom = Math.min(MAP_LIMITS.zoom, zoom * hit.zoom); } while (hit.zone === null && hit.doubt.length && taps < 6);
  return { zone: hit.zone, taps };
}

test('están todos los mapas de la lista cerrada, con sus zonas y sus puntos, ni una más ni una menos', () => {
  assert.deepEqual(Object.keys(catalog), Object.keys(MAPS));
  for (const [id, list] of Object.entries(MAPS)) {
    assert.deepEqual(Object.keys(catalog[id].zones), Object.keys(list.zones), id);
    assert.deepEqual(Object.keys(catalog[id].points ?? {}), list.points ?? [], id);
    assert.deepEqual([...mapFileErrors(files.get(id)), ...mapPairErrors(files.get(id), catalog[id])], [], id);
  }
  assert.deepEqual(readdirSync(new URL('public/maps/', root)).sort(), Object.values(catalog).map(({ f }) => f).sort(), 'ni falta ni sobra ningún archivo');
});

test('ningún mapa pasa de 60 KB comprimido', () => {
  for (const id of files.keys()) assert.ok(gzipSync(raw(id)).length < 60 * 1024, id);
});

test('lo que baja el navegador no lleva ni un nombre ni una clave, salvo los rótulos que se ven', () => {
  for (const [id, file] of files) {
    if (catalog[id].told) continue;
    const text = JSON.stringify(file).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const [key, { name }] of Object.entries(catalog[id].zones)) {
      const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^(el|la|los|las) /, '');
      if (key.length > 3) assert.ok(!text.includes(key) && !text.includes(plain), `${id}: ${key}`);
    }
  }
});

test('las zonas no se pisan (solo un país diminuto dentro de otro, y por menos de una uña)', () => {
  const tiny = /monaco|san-marino|ciudad-del-vaticano|liechtenstein/;
  for (const [id, map] of ready) {
    for (let x = 1; x < map.w; x += 2) for (let y = 1; y < map.h; y += 2) {
      const over = map.zones.filter((zone) => !zone.line && x > zone.box[0] && x < zone.box[2] && y > zone.box[1] && y < zone.box[3] && inside(zone.rings, x, y)).map((zone) => keyOf(id, zone.n));
      assert.ok(over.length < 2 || (over.length === 2 && over.some((key) => tiny.test(key))), `${id}: ${over.join(' y ')} en ${x},${y}`);
    }
  }
});

test('a 360 px de ancho, cada zona se elige con el dedo en dos toques como mucho', () => {
  for (const [id, map] of ready) for (const zone of map.zones) {
    const { zone: got, taps } = finger(map, zone.x, zone.y);
    assert.equal(keyOf(id, got), keyOf(id, zone.n), `${id}: tocando el centro`);
    assert.ok(taps <= 2, `${id}: ${keyOf(id, zone.n)} pide ${taps} toques`);
  }
});

test('se toque donde se toque dentro de una zona, se elige esa', () => {
  let seed = 7;
  const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const [id, map] of ready) for (const zone of map.zones.filter(({ line }) => !line)) {
    for (let i = 0, found = 0; i < 60 && found < 6; i += 1) {
      const x = zone.box[0] + next() * (zone.box[2] - zone.box[0]), y = zone.box[1] + next() * (zone.box[3] - zone.box[1]);
      if (!inside(zone.rings, x, y) || map.zones.some((other) => other !== zone && !other.line && (inside(other.rings, x, y) || (other.ring && Math.hypot(x - other.x, y - other.y) <= other.ring)))) continue;
      found += 1;
      assert.equal(keyOf(id, finger(map, x, y).zone), keyOf(id, zone.n), `${id}: en ${x.toFixed(1)},${y.toFixed(1)}`);
    }
  }
});

test('con las flechas se llega a todas las zonas', () => {
  for (const [id, file] of files) {
    const seen = new Set([file.zones[0].n]), queue = [...seen], to = new Map(file.zones.map((zone) => [zone.n, zone.to]));
    while (queue.length) for (const n of to.get(queue.shift())) if (n && !seen.has(n)) { seen.add(n); queue.push(n); }
    assert.equal(seen.size, file.zones.length, id);
  }
});

// ───────── geografía: sitios conocidos, [lon, lat], y la zona en la que tienen que caer ─────────
const EUROPE = {
  albania: [19.82, 41.33], alemania: [13.4, 52.52], austria: [16.2, 48.1], belgica: [4.35, 50.85], bielorrusia: [27.56, 53.9], 'bosnia-y-herzegovina': [18.41, 43.86], bulgaria: [23.32, 42.7], chipre: [33.1, 34.95], croacia: [15.98, 45.81], dinamarca: [9.5, 56.2], eslovaquia: [19.15, 48.74], eslovenia: [14.51, 46.05],
  espana: [-3.7, 40.42], estonia: [26.7, 58.38], finlandia: [25.7, 62.24], francia: [2.35, 48.86], grecia: [22.42, 39.64], hungria: [19.04, 47.5], irlanda: [-7.5, 53.3], islandia: [-18.1, 65.68], italia: [11.34, 44.49], letonia: [24.5, 56.9], lituania: [25.28, 54.69], 'macedonia-del-norte': [21.43, 41.99],
  moldavia: [28.86, 47.01], montenegro: [19.26, 42.6], noruega: [10.4, 61.5], 'paises-bajos': [5.12, 52.09], polonia: [21.01, 52.23], portugal: [-8, 39.8], 'reino-unido': [-1.9, 52.48], 'republica-checa': [14.42, 50.08], rumania: [26.1, 44.43], rusia: [37.62, 55.75], suecia: [15.2, 59.27], suiza: [7.45, 46.95], turquia: [32.86, 39.93], ucrania: [30.6, 50.3],
};
const pick = (from, keys) => Object.fromEntries(keys.map((key) => [key, from[key]]));
const PLACES = {
  'espana-comunidades': { galicia: [-7.86, 42.6], asturias: [-5.85, 43.36], cantabria: [-4.05, 43.25], 'pais-vasco': [-2.67, 42.85], navarra: [-1.64, 42.7], 'la-rioja': [-2.45, 42.35], aragon: [-0.88, 41.65], cataluna: [1.6, 41.7], 'castilla-y-leon': [-4.72, 41.65], madrid: [-3.7, 40.42], 'castilla-la-mancha': [-4.02, 39.7], extremadura: [-6.34, 38.92], 'comunidad-valenciana': [-0.6, 39.47], murcia: [-1.4, 37.99], andalucia: [-4.78, 37.7], 'islas-baleares': [2.9, 39.6], canarias: [-16.55, 28.25] },
  'espana-provincias': { lugo: [-7.56, 43.01], ourense: [-7.7, 42.2], leon: [-5.57, 42.6], burgos: [-3.7, 42.34], soria: [-2.46, 41.76], zamora: [-5.75, 41.5], salamanca: [-5.9, 40.8], avila: [-4.9, 40.66], segovia: [-4.12, 41.05], valladolid: [-4.72, 41.6], palencia: [-4.53, 42.3], huesca: [-0.41, 42.14], zaragoza: [-0.88, 41.65], teruel: [-1.11, 40.5], lleida: [0.9, 41.7], girona: [2.7, 42.05], barcelona: [2, 41.6], tarragona: [1.15, 41.2], cuenca: [-2.13, 40.07], albacete: [-1.86, 38.9], 'ciudad-real': [-3.93, 38.99], toledo: [-4.3, 39.8], guadalajara: [-2.9, 40.8], caceres: [-6.37, 39.6], badajoz: [-6.3, 38.6], huelva: [-6.9, 37.6], sevilla: [-5.7, 37.4], cordoba: [-4.78, 37.89], jaen: [-3.6, 37.9], cadiz: [-5.8, 36.5], malaga: [-4.7, 36.9], granada: [-3.4, 37.3], almeria: [-2.3, 37.2], murcia: [-1.4, 37.99], alicante: [-0.6, 38.45], valencia: [-0.8, 39.4], castellon: [-0.2, 40.2], bizkaia: [-2.85, 43.25], gipuzkoa: [-2.2, 43.15], alava: [-2.67, 42.8] },
  'espana-ciudades': { 'a-coruna': [-8.41, 43.37], bilbao: [-2.93, 43.26], zaragoza: [-0.88, 41.65], barcelona: [2.16, 41.39], madrid: [-3.7, 40.42], valencia: [-0.39, 39.47], sevilla: [-5.99, 37.39], merida: [-6.34, 38.92], palma: [2.65, 39.58], melilla: [-2.95, 35.29] },
  'espana-vecinos': { espana: [-3.7, 40.42], portugal: [-8, 39.8], francia: [1.44, 43.6], marruecos: [-5, 34.03], 'mar-cantabrico': [-4, 44.3], 'mar-mediterraneo': [1.5, 38.5], 'oceano-atlantico': [-10.5, 41] },
  'espana-relieve': { pirineos: [0, 42.68], 'cordillera-cantabrica': [-4.9, 43.13], 'sistema-central': [-4.3, 40.6], 'sierra-morena': [-4.5, 38.28], 'cordilleras-beticas': [-3.31, 37.05], 'meseta-norte': [-4.72, 41.65], 'meseta-sur': [-3, 39.2], 'valle-del-ebro': [-0.5, 41.6], 'valle-del-guadalquivir': [-5.3, 37.6], 'macizo-galaico': [-7.7, 42.7] },
  'espana-rios': { ebro: [-0.88, 41.65], guadalquivir: [-5.99, 37.39], duero: [-5.75, 41.5], tajo: [-4.02, 39.86], guadiana: [-6.34, 38.92], turia: [-1.11, 40.34], segura: [-1.13, 37.99], mino: [-7.86, 42.34], jucar: [-2.13, 40.07] },
  'islas-canarias': { tenerife: [-16.55, 28.25], 'gran-canaria': [-15.6, 27.95], lanzarote: [-13.65, 29.03], fuerteventura: [-14.02, 28.4], 'la-palma': [-17.87, 28.7], 'la-gomera': [-17.24, 28.12], 'el-hierro': [-18.0, 27.74] },
  'islas-baleares': { mallorca: [2.98, 39.6], menorca: [4.1, 39.96], ibiza: [1.42, 38.98] },
  europa: EUROPE,
  'europa-de-cerca': pick(EUROPE, ['alemania', 'austria', 'belgica', 'croacia', 'dinamarca', 'eslovenia', 'espana', 'francia', 'irlanda', 'italia', 'paises-bajos', 'polonia', 'portugal', 'reino-unido', 'republica-checa', 'suiza']),
  'europa-rios': { danubio: [16.37, 48.21], rin: [6.96, 50.94], volga: [44.5, 48.7], loira: [-0.6, 47.35], sena: [2.35, 48.86], rodano: [4.83, 45.1], po: [9.7, 45.05], elba: [11.63, 52.13], vistula: [21.01, 52.23], tamesis: [-0.12, 51.5], tajo: [-4.02, 39.86], dnieper: [30.52, 50.45] },
  'europa-mares': { 'mar-mediterraneo': [5, 39.5], 'mar-negro': [34, 43], 'mar-caspio': [50.5, 42], 'mar-adriatico': [16, 43], 'mar-egeo': [25, 39], 'mar-cantabrico': [-4, 44.2], 'mar-del-norte': [3, 56], 'mar-baltico': [19, 57], 'oceano-atlantico': [-15, 50], 'oceano-artico': [10, 73] },
  'mundo-continentes': { africa: [20, 5], america: [-100, 40], antartida: [40, -80], asia: [100, 40], europa: [10, 50], oceania: [135, -25], 'oceano-atlantico': [-35, 20], 'oceano-pacifico': [-140, 0], 'oceano-indico': [80, -25], 'oceano-artico': [170, 78], 'oceano-antartico': [-20, -64] },
  'mundo-paises': { espana: [-3.7, 40.42], 'estados-unidos': [-98, 39], canada: [-106, 56], mexico: [-99.1, 19.4], brasil: [-47.9, -15.8], argentina: [-65, -34], chile: [-70.6, -33.5], china: [104, 35], india: [77.2, 28.6], japon: [138.5, 36], australia: [133.9, -23.7], egipto: [31.2, 30], sudafrica: [25, -29], rusia: [90, 60], kenia: [36.8, -1.3], marruecos: [-6, 32.5], nigeria: [7.5, 9], 'arabia-saudi': [46.7, 24.7], indonesia: [113.5, -1], madagascar: [47, -19] },
  'america-del-norte': { canada: [-106, 56], 'estados-unidos': [-98, 39], mexico: [-99.1, 19.4], guatemala: [-90.5, 14.8], honduras: [-87, 14.5], nicaragua: [-85.5, 12.8], 'costa-rica': [-84.1, 9.9], panama: [-80.9, 8.5], cuba: [-79, 22], haiti: [-72.3, 18.9], 'republica-dominicana': [-70.5, 18.8] },
  'america-del-sur': { colombia: [-74.1, 4.7], venezuela: [-66, 7.5], guyana: [-58.9, 5], surinam: [-56, 4], ecuador: [-78.5, -1], peru: [-75.5, -10], brasil: [-47.9, -15.8], bolivia: [-65, -17], paraguay: [-58, -23], uruguay: [-56, -33], chile: [-70.6, -33.5], argentina: [-65, -34] },
  africa: { marruecos: [-6, 32.5], argelia: [2.5, 28], tunez: [9.5, 34.5], libia: [17, 27], egipto: [30, 27], sudan: [30, 15], etiopia: [39, 9], kenia: [37.5, 0.5], tanzania: [35, -6], nigeria: [8, 9.5], ghana: [-1.2, 7.8], mali: [-2, 17.5], senegal: [-14.5, 14.5], angola: [18, -12], namibia: [17, -22], botsuana: [24, -22], sudafrica: [22, -31], mozambique: [38, -14], madagascar: [47, -19], chad: [18, 15], somalia: [45.5, 3.5], niger: [9, 17.5] },
  asia: { china: [104, 35], mongolia: [103, 46.8], india: [78, 22], pakistan: [68.5, 28.5], nepal: [84, 28.2], japon: [138.5, 36], 'corea-del-sur': [127.8, 36.4], 'corea-del-norte': [126.5, 39.8], vietnam: [108, 14], tailandia: [101, 15.5], indonesia: [113.5, -1], filipinas: [121, 16.5], iran: [54, 32.5], irak: [43.5, 33], 'arabia-saudi': [46.7, 24.7], yemen: [47.5, 15.7], kazajistan: [67, 48], afganistan: [66, 34], turquia: [32.86, 39.93] },
};
const tools = existsSync(new URL('tools/images/node_modules/d3-geo', root));
test('geografía: las ciudades caen en su zona', { skip: tools ? false : 'faltan los paquetes de tools/images' }, async () => {
  for (const [id, places] of Object.entries(PLACES)) {
    const { project } = (await import(`../../tools/images/maps/${id}.mjs`)).default(), map = ready.get(id);
    for (const [key, place] of Object.entries(places)) {
      const at = catalog[id].zones[key], [x, y] = project(place), zone = map.byNumber.get(at?.n);
      assert.ok(zone, `${id}: no hay «${key}»`);
      if (zone.line) { const near = finger(map, x, y); assert.equal(keyOf(id, near.zone), key, `${id}: ${key}`); } else assert.ok(inside(zone.rings, x, y), `${id}: ${key} no está en ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});
test('geografía: cada sitio de datos/sitios.mjs está donde se toca su zona, y cada punto, en su sitio', { skip: tools ? false : 'faltan los paquetes de tools/images' }, async () => {
  for (const [id, places] of Object.entries(SITIOS)) {
    if (!catalog[id]) continue; // aún sin dibujar: de que estén todos se ocupa la primera prueba
    const { project } = (await import(`../../tools/images/maps/${id}.mjs`)).default(), map = ready.get(id);
    assert.equal(typeof project, 'function', `${id}: el módulo devuelve también \`project\``);
    for (const [key, place] of Object.entries(places)) {
      const [x, y] = project(place), point = catalog[id].points?.[key];
      if (point) assert.ok(Math.hypot(point[0] - x, point[1] - y) < 3, `${id}: el punto «${key}» no está en ${x.toFixed(0)},${y.toFixed(0)}`);
      else assert.equal(keyOf(id, finger(map, x, y).zone), key, `${id}: en ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});
test('el mar Blanco y el golfo de San Jorge no son del Pacífico', { skip: tools ? false : 'faltan los paquetes de tools/images' }, async () => {
  const { project } = (await import('../../tools/images/maps/mundo-continentes.mjs')).default(), map = ready.get('mundo-continentes');
  const { n } = catalog['mundo-continentes'].zones['oceano-pacifico'], { rings } = map.byNumber.get(n);
  for (const [name, place] of Object.entries({ 'mar Blanco': [37.5, 65.8], 'golfo de San Jorge': [-66.5, -46] })) assert.ok(!inside(rings, ...project(place)), name);
});
test('los planos se pueden pedir como dibujo, con zonas en rosa, letras, chincheta y ruta', { skip: tools ? false : 'faltan los paquetes de tools/images' }, async () => {
  const plano = await import('../../tools/images/families/plano.mjs');
  for (const params of ['cole', 'zoo:ruta=entrada+cruce-sur+monos', 'prado:mudo:si=lago', 'cole:pin=pasillo-centro,n:letras=biblioteca+gimnasio+comedor+huerto', 'isla-tesoro:si=b2']) {
    const { svg, w, h } = plano.render(params);
    assert.ok(w >= 320 && h >= 240 && svg.length > 4000, params);
    assert.doesNotMatch(svg, /NaN|undefined|<text|<title|<!--/, params);
    assert.equal(plano.render(params).svg, svg, `${params} sale siempre igual`);
  }
  for (const wrong of ['nada', 'cole:si=cocina', 'cole:pin=entrada,arriba', 'cole:letras=patio', 'cole:ruta=patio', 'cole:raro', 'cole:si=patio+patio', 'cole:mudo:mudo']) assert.throws(() => plano.render(wrong), undefined, wrong);
});
