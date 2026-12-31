// Saca de Natural Earth (dominio público) lo que no trae world-atlas y necesitan los mapas de «tocar»: ríos, montañas, desiertos, penínsulas, mares, lagos
// y las partes del Reino Unido. El resultado, tools/images/datos/natural-earth.json, está en el repositorio: esto solo hace falta para cambiarlo.
//   node tools/images/natural-earth.mjs <carpeta con los .geojson>
// Los archivos, de github.com/nvkelso/natural-earth-vector (carpeta geojson): ne_10m_rivers_lake_centerlines, ne_50m_geography_regions_polys,
// ne_10m_geography_marine_polys, ne_50m_lakes y ne_10m_admin_0_map_subunits.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'datos', 'natural-earth.json');
// Clave de la zona → nombres de Natural Earth. Las claves son las de maps/claves.mjs.
const WANTED = {
  rios: { file: 'ne_10m_rivers_lake_centerlines', tol: 0.12, names: {
    amazonas: ['Amazonas', 'Ucayali'], parana: ['Paraná', 'Paranaíba'], orinoco: ['Orinoco'], misisipi: ['Mississippi'], misuri: ['Missouri'], 'san-lorenzo': [], nilo: ['Nile', 'Victoria Nile', 'Albert Nile', 'Bahr el Jebel', 'El Bahr el Abyad'],
    'nilo-azul': ['Abay', 'El Bahr el Azraq'], congo: ['Congo', 'Lualaba'], niger: ['Niger'], zambeze: ['Zambezi'], danubio: ['Donau', 'Danube'], volga: ['Volga'], obi: ['Ob'], yenisei: ['Yenisey', 'Verkhniy Yenisey'], lena: ['Lena'],
    ganges: ['Ganges'], indo: ['Indus'], yangtse: ['Tongtian', 'Jinsha', 'Chang Jiang', 'Yangtze'], 'rio-amarillo': ['Huang'], mekong: ['Lancang', 'Mekong'], murray: ['Murray'], darling: ['Darling'],
  } },
  montanas: { file: 'ne_50m_geography_regions_polys', tol: 0.08, names: {
    andes: ['Cordillera de Los Andes'], 'montanas-rocosas': ['Montañas Rocosas'], apalaches: ['Apalaches'], alpes: ['Alpes'], 'alpes-escandinavos': ['Alpes escandinavos'], urales: ['Montes Urales'], caucaso: ['Cáucaso'], atlas: ['Atlas', 'Alto Atlas', 'Atlas sahariano', 'Anti-Atlas'],
    himalaya: ['Himalaya'], altai: ['macizo de Altái'], 'gran-cordillera-divisoria': ['Gran Cordillera Divisoria'], drakensberg: ['Drakensberg'], 'macizo-etiope': ['Macizo etíope'], pirineos: ['Pirineos'], carpatos: ['montes Cárpatos'], balcanes: ['Montes Balcanes'],
    'alpes-dinaricos': ['Alpes Dináricos'], 'cordillera-cantabrica': ['Cordillera Cantábrica'],
  } },
  desiertos: { file: 'ne_50m_geography_regions_polys', tol: 0.1, names: {
    sahara: ['Sahara'], kalahari: ['Kalahari'], namib: ['Namib'], 'desierto-de-arabia': ['Desierto de Rub al-Jali'], 'desierto-de-gobi': ['Desierto de Gobi'], taklamakan: ['Taklamakán'], 'desierto-de-thar': ['Desierto de Thar'], 'gran-desierto-de-victoria': ['Gran Desierto de Victoria'],
    'desierto-de-atacama': ['Desierto de Atacama'], 'desierto-de-sonora': ['Desierto de Sonora'], 'desierto-de-la-patagonia': ['Patagonia'], 'desierto-de-karakum': ['Desierto de Karakum'],
  } },
  peninsulas: { file: 'ne_50m_geography_regions_polys', tol: 0.1, names: {
    'peninsula-iberica': ['península ibérica'], 'peninsula-escandinava': ['Escandinavia'], 'peninsula-balcanica': ['península balcánica'], 'peninsula-de-anatolia': ['Anatolia'], 'peninsula-arabiga': ['Arabia'], 'peninsula-del-indostan': ['subcontinente indio'], 'peninsula-de-indochina': ['Indochina'],
    'peninsula-de-malaca': ['península de Malaca'], 'peninsula-de-corea': ['Península de Corea'], 'peninsula-de-kamchatka': ['península de Kamchatka'], 'peninsula-de-alaska': ['Península de Alaska'], 'peninsula-de-baja-california': ['Península de California'], 'peninsula-de-florida': ['Florida'],
    'peninsula-de-yucatan': ['península de Yucatán'],
  } },
  mares: { file: 'ne_10m_geography_marine_polys', tol: 0.12, names: {
    'mar-caribe': ['mar Caribe'], 'golfo-de-mexico': ['Golfo de México', 'Golfo de Campeche'], 'bahia-de-hudson': ['Bahía de Hudson', 'Bahía James'], 'golfo-de-alaska': ['Golfo de Alaska'], 'golfo-de-guinea': ['Golfo de Guinea', 'Golfo de Benín', 'Golfo de Biafra'],
    'mar-mediterraneo': ['Mediterráneo', 'mar de Alborán', 'mar Balear', 'mar de Liguria', 'mar Tirreno', 'mar Adriático', 'mar Jónico', 'mar Egeo', 'mar de Creta', 'Golfo de León', 'Golfo de Gabés', 'golfo de Sirte'], 'mar-negro': ['mar Negro', 'mar de Azov'], 'mar-caspio': ['mar Caspio'],
    'mar-rojo': ['mar Rojo', 'Golfo de Suez', 'Golfo de Aqaba'], 'mar-arabigo': ['mar Arábigo'], 'golfo-de-bengala': ['Bahía de Bengala'], 'mar-de-china-meridional': ['mar de China Meridional', 'Golfo de Tonkín'], 'mar-de-filipinas': ['mar de Filipinas'], 'mar-de-bering': ['mar de Bering'],
    'mar-de-ojotsk': ['mar de Ojotsk', 'Golfo de Shélijov'], 'mar-del-coral': ['mar del Coral'], 'mar-de-tasmania': ['mar de Tasmania'], 'mar-del-norte': ['mar del Norte'], 'mar-baltico': ['Mar Báltico', 'Golfo de Botnia', 'Golfo de Finlandia', 'Golfo de Riga'],
    'mar-de-noruega': ['mar de Noruega'], 'mar-de-irlanda': ['mar de Irlanda'], 'canal-de-la-mancha': ['canal de la Mancha'], 'mar-de-weddell': ['mar de Weddell'], 'mar-de-ross': ['mar de Ross'], 'golfo-de-botnia': ['Golfo de Botnia'],
  } },
  lagos: { file: 'ne_50m_lakes', tol: 0.05, names: {
    superior: ['Superior'], michigan: ['Míchigan'], huron: ['Hurón'], erie: ['Erie'], ontario: ['Ontario'], winnipeg: ['Winnipeg'], 'gran-lago-del-oso': ['Gran Oso'], 'gran-lago-del-esclavo': ['Gran Esclavo'], victoria: ['Victoria'], tanganica: ['Tanganica'], malaui: ['Malaui'], chad: ['Chad'], baikal: ['Baikal'],
    ladoga: ['Ládoga'], onega: ['Onega'], vanern: ['Vänern'], vattern: ['Vättern'], titicaca: ['Titicaca'], nicaragua: ['Cocibolca'], nasser: ['Nasser'],
  } },
  'reino-unido': { file: 'ne_10m_admin_0_map_subunits', tol: 0.02, names: { inglaterra: ['England'], escocia: ['Scotland'], gales: ['Wales'], 'irlanda-del-norte': ['Northern Ireland'] } },
};

// Lo que falta hasta el mar: Natural Earth lleva los estuarios en la capa de mares, y del San Lorenzo solo trae el principio.
const MOUTHS = {
  amazonas: [[-52.7, -1.6], [-51.5, -0.9], [-50.2, 0.1]], yangtse: [[119.6, 32.2], [121, 31.9], [121.9, 31.4]],
  'san-lorenzo': [[-76.3, 44.2], [-75.3, 44.8], [-74.7, 45], [-73.55, 45.5], [-72.5, 46.3], [-71.2, 46.8], [-69.8, 47.8], [-68.5, 48.6], [-66.5, 49.2], [-64.8, 49.6]],
};
/** Quita los puntos que se apartan menos de `tol` grados (Douglas-Peucker). */
function thin(points, tol) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, at = 0;
  for (let i = 1; i < points.length - 1; i += 1) { const [x, y] = points[i], d = long ? Math.abs(dy * (x - a[0]) - dx * (y - a[1])) / long : Math.hypot(x - a[0], y - a[1]); if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, b] : [...thin(points.slice(0, at + 1), tol).slice(0, -1), ...thin(points.slice(at), tol)];
}
const round = (points) => points.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
/** Une los trozos de río que acaban donde empieza otro. */
function join(lines) {
  const left = lines.map((line) => [...line]), near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.03;
  for (let i = 0; i < left.length; i += 1) for (let j = 0; j < left.length; j += 1) {
    if (i === j || !left[i] || !left[j]) continue;
    const a = left[i], b = left[j];
    const got = near(a.at(-1), b[0]) ? [...a, ...b.slice(1)] : near(a.at(-1), b.at(-1)) ? [...a, ...b.reverse().slice(1)] : near(a[0], b[0]) ? [...b.reverse(), ...a.slice(1)] : null;
    if (got) { left[i] = got; left[j] = null; j = -1; }
  }
  return left.filter(Boolean).sort((a, b) => b.length - a.length);
}
const dir = process.argv[2];
if (!dir) throw new Error('di en qué carpeta están los .geojson de Natural Earth');
const out = { fuente: 'Natural Earth 5 (naturalearthdata.com), dominio público; aligerado con tools/images/natural-earth.mjs. [longitud, latitud] en grados.' };
for (const [group, { file, tol, names }] of Object.entries(WANTED)) {
  const features = JSON.parse(readFileSync(path.join(dir, `${file}.json`), 'utf8')).features.map(({ properties, geometry }) => ({ geometry, p: Object.fromEntries(Object.entries(properties).map(([key, value]) => [key.toLowerCase(), value])) }));
  out[group] = {};
  for (const [key, wanted] of Object.entries(names)) {
    const lines = [], polygons = [];
    for (const name of wanted) {
      const found = features.filter(({ p }) => (group === 'rios' ? p.name === name : group === 'reino-unido' ? p.geounit === name : (p.name_es || p.name) === name));
      if (!found.length) throw new Error(`${group}: no está «${name}»`);
      for (const { geometry: g } of found) (g.type === 'LineString' ? lines.push(g.coordinates) : g.type === 'MultiLineString' ? lines.push(...g.coordinates) : g.type === 'Polygon' ? polygons.push(g.coordinates) : polygons.push(...g.coordinates));
    }
    if (group === 'rios') out[group][key] = join(lines).map((line) => round(thin(line, tol))).filter((line) => line.length > 1).concat(MOUTHS[key] ? [MOUTHS[key]] : []);
    else out[group][key] = polygons.map((rings) => rings.map((ring) => { const half = Math.floor(ring.length / 2); return round([...thin(ring.slice(0, half + 1), tol), ...thin(ring.slice(half), tol).slice(1)]); }).filter((ring) => ring.length > 3)).filter((rings) => rings.length);
  }
}
writeFileSync(OUT, `{\n${Object.entries(out).map(([group, value]) => (typeof value === 'string' ? `"${group}": ${JSON.stringify(value)}` : `"${group}": {\n${Object.entries(value).map(([key, shape]) => ` "${key}": ${JSON.stringify(shape)}`).join(',\n')}\n}`)).join(',\n')}\n}\n`);
for (const [group, value] of Object.entries(out)) if (typeof value !== 'string') console.log(group, Object.entries(value).map(([key, shape]) => `${key} ${shape.length}/${JSON.stringify(shape).length}`).join(' · '));
