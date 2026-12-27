// Tocar el mapa en los paquetes de profe (docs/MAPAS.md §9): la lista de mapas para elegir uno y las reglas de una pregunta de tocar, con los
// fallos dichos para quien la escribe. Un mapa, una zona o un punto se pueden dar por su clave («espana-comunidades», «aragon») o por su nombre
// («Comunidades y ciudades autónomas», «Aragón»): así se escriben también en una hoja de cálculo. Lo que se guarda son siempre las claves.
import { LOOKS } from '../../../shared/formats.js';
import { fail } from './text.js';

/** En qué grupo se enseña cada mapa, en este orden. Uno que no esté aquí sale al final, en «Otros». */
const FAMILIES = [
  ['espana', 'España', ['espana-comunidades', 'espana-provincias', 'espana-ciudades', 'espana-rios', 'espana-relieve', 'espana-vecinos', 'islas-canarias', 'islas-baleares', 'mapa-tiempo',
    'espana-parques', 'espana-picos', 'espana-cabos', 'espana-climas', 'camino-de-santiago']],
  ['europa', 'Europa', ['europa', 'europa-de-cerca', 'europa-norte', 'europa-este', 'mediterraneo', 'islas-britanicas', 'europa-capitales', 'europa-rios', 'europa-montanas', 'europa-mares']],
  ['mundo', 'El mundo', ['mundo-continentes', 'mundo-paises', 'globo-terraqueo', 'america-del-norte', 'caribe', 'america-del-sur', 'america-capitales', 'africa', 'africa-capitales', 'asia', 'sudeste-asiatico', 'asia-capitales', 'oceania', 'polo-norte', 'polo-sur',
    'mundo-rios', 'mundo-montanas', 'mundo-volcanes', 'mundo-desiertos', 'mundo-mares', 'mundo-estrechos', 'mundo-islas', 'mundo-peninsulas', 'animales-del-mundo', 'vuelta-al-mundo', 'mundo-lineas', 'mundo-coordenadas', 'mundo-husos']],
  ['planos', 'Planos', ['casa', 'habitacion', 'clase', 'cole', 'parque', 'zoo', 'prado', 'barrio', 'barrio-calles', 'metro',
    'granja', 'supermercado', 'museo', 'castillo', 'estacion', 'aeropuerto', 'puerto', 'parque-atracciones']],
  ['orientarse', 'Orientarse', ['rosa-vientos', 'rosa-16', 'callejero', 'isla-tesoro', 'puntos-ejes', 'senderos', 'laberinto', 'ruta-coche', 'curvas-nivel', 'formas-del-paisaje', 'fondo-del-mar']],
];
const OTHERS = ['otros', 'Otros'];
/** Cómo se llaman los sitios de la chincheta «Estás aquí» que no son una zona del mapa. */
const POINT_NAMES = {
  cole: { entrada: 'la entrada', 'pasillo-oeste': 'el pasillo, al oeste', 'pasillo-centro': 'el pasillo, en el centro', 'pasillo-este': 'el pasillo, al este', 'patio-centro': 'el centro del patio' },
  casa: { 'puerta-de-la-calle': 'la puerta de la calle', 'pasillo-centro': 'el centro del pasillo' },
  zoo: { entrada: 'la entrada', 'cruce-norte': 'el cruce del norte', 'cruce-sur': 'el cruce del sur' },
  parque: { 'puerta-norte': 'la puerta norte', 'puerta-sur': 'la puerta sur', 'puerta-este': 'la puerta este', 'puerta-oeste': 'la puerta oeste' },
  barrio: {
    'x1-y1': 'la calle de la Luna con la calle Mayor', 'x2-y1': 'la calle del Sol con la calle Mayor', 'x3-y1': 'la calle de la Estrella con la calle Mayor',
    'x1-y2': 'la calle de la Luna con la calle del Río', 'x2-y2': 'la calle del Sol con la calle del Río', 'x3-y2': 'la calle de la Estrella con la calle del Río',
    'puerta-del-cole': 'la puerta del cole', 'puerta-de-la-estacion': 'la puerta de la estación', 'puerta-del-mercado': 'la puerta del mercado',
  },
  'mundo-montanas': { everest: 'el Everest', aconcagua: 'el Aconcagua', kilimanjaro: 'el Kilimanjaro', 'mont-blanc': 'el Mont Blanc', denali: 'el Denali', elbrus: 'el Elbrús', 'monte-cook': 'el monte Cook' },
  'europa-montanas': { 'mont-blanc': 'el Mont Blanc', elbrus: 'el Elbrús', olimpo: 'el monte Olimpo', 'ben-nevis': 'el Ben Nevis', aneto: 'el Aneto', galdhopiggen: 'el Galdhøpiggen' },
  'mundo-husos': { 'los-angeles': 'Los Ángeles', chicago: 'Chicago', 'nueva-york': 'Nueva York', 'rio-de-janeiro': 'Río de Janeiro', londres: 'Londres', roma: 'Roma', 'el-cairo': 'El Cairo', pekin: 'Pekín', tokio: 'Tokio', sidney: 'Sídney' },
  'islas-britanicas': { londres: 'Londres', edimburgo: 'Edimburgo', cardiff: 'Cardiff', belfast: 'Belfast', dublin: 'Dublín', 'lago-ness': 'el lago Ness', stonehenge: 'Stonehenge' },
  'espana-climas': { 'a-coruna': 'A Coruña', bilbao: 'Bilbao', valladolid: 'Valladolid', madrid: 'Madrid', valencia: 'Valencia', sevilla: 'Sevilla', almeria: 'Almería', 'las-palmas-de-gran-canaria': 'Las Palmas de Gran Canaria' },
  aeropuerto: { entrada: 'la entrada', salida: 'la salida', centro: 'el centro de la terminal' },
  estacion: { entrada: 'la entrada', 'pasarela-sur': 'el pie de la pasarela' },
  museo: { entrada: 'la entrada' },
  granja: { entrada: 'la entrada', cruce: 'el cruce de los caminos' },
  castillo: { puerta: 'la puerta del castillo', pozo: 'el pozo del patio' },
  supermercado: { entrada: 'la entrada', 'pasillo-1': 'el pasillo de la izquierda', 'pasillo-2': 'el pasillo de la derecha' },
  puerto: { entrada: 'la entrada', bocana: 'la entrada de los barcos' },
  'parque-atracciones': { entrada: 'la entrada', plaza: 'la plaza del centro' },
  laberinto: { entrada: 'la entrada', 'cruce-sur': 'el primer cruce', 'cruce-oeste': 'el cruce del oeste', 'cruce-este': 'el cruce del este', 'cruce-noroeste': 'el cruce del noroeste', 'cruce-noreste': 'el cruce del noreste' },
  'fondo-del-mar': { velero: 'el velero', buceador: 'quien bucea', submarino: 'el submarino' },
};
const pointName = (map, key) => POINT_NAMES[map]?.[key] ?? key.replaceAll('-', ' ');

// Un signo delante de un número se lee como palabra: sin eso «el huso +1» y «el huso −1» serían el mismo. («rosa-16» lleva un guion, no un menos.)
const plain = (text) => String(text).replace(/(^|\s)([+\-−–])\s*(?=\d)/g, (_, before, sign) => `${before}${sign === '+' ? 'mas' : 'menos'} `).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(?:el|la|los|las) (?=.)/, '');
const isBlank = (value) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/**
 * Los mapas y planos que hay, para el editor. Con los nombres de todo: solo para cuentas de profe. Los dibujos no van aquí: `src` es el de cada uno.
 * @param {Map<string, object>} catalog ficha de cada mapa (services/maps.js)
 */
export function mapList(catalog) {
  const place = new Map(FAMILIES.flatMap(([id,, ids]) => ids.map((map) => [map, id])));
  const order = new Map(FAMILIES.flatMap(([,, ids]) => ids).map((map, i) => [map, i]));
  const maps = [...catalog].map(([id, entry]) => ({
    id, name: entry.name, what: entry.what, family: place.get(id) ?? OTHERS[0], src: entry.src, w: entry.w, h: entry.h, compass: entry.compass, told: entry.told,
    zones: Object.entries(entry.zones).map(([key, { n, name, x, y }]) => ({ key, n, name, x, y })),
    points: Object.entries(entry.points).map(([key, [x, y]]) => ({ key, name: pointName(id, key), x, y })),
  })).sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.name.localeCompare(b.name, 'es'));
  const used = new Set(maps.map((map) => map.family));
  return { families: [...FAMILIES, OTHERS].filter(([id]) => used.has(id)).map(([id, name]) => ({ id, name })), maps };
}

/** Cuántas letras cambian de un texto a otro (hasta 3; más, da igual). */
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

/** Busca por clave o por nombre. @param {Array<[string, string]>} list [clave, nombre] @returns {{ key?: string, near?: [string, string] }} `near`: el que más se parece */
function find(list, text) {
  if (typeof text !== 'string' || text.length > 80) return {};
  const wanted = plain(text);
  const exact = list.find(([key]) => key === text.trim()) ?? list.find(([key, name]) => plain(key) === wanted || plain(name) === wanted);
  if (exact) return { key: exact[0] };
  if (wanted.length < 3) return {};
  const close = list.map((item) => [item, Math.min(apart(wanted, plain(item[0])), apart(wanted, plain(item[1])))]).sort((a, b) => a[1] - b[1])[0];
  if (close && close[1] <= 2) return { near: close[0] };
  return { near: list.find(([key, name]) => plain(name).includes(wanted) || plain(key).includes(wanted)) };
}
const shown = (value) => `«${String(typeof value === 'object' ? '' : value).slice(0, 60)}»`;

/**
 * Valida lo propio de una pregunta de tocar y lo deja con sus claves. Los fallos se añaden a `errors`: `map`, `a` (o `a[1]`), `pin` y `look`.
 * @param {{ map?: unknown, a?: unknown, pin?: unknown, look?: unknown }} raw `a`: una zona o una lista
 * @param {Map<string, object>} catalog @param {Array<{ field: string, message: string }>} errors
 * @returns {{ map?: string, a?: string[], pin?: string, look?: string }}
 */
export function checkTap(raw, catalog, errors) {
  const E = (field, message) => errors.push(fail(field, message));
  if (isBlank(raw.map)) { E('map', 'Falta el mapa. Elige uno de la lista.'); return {}; }
  const { key: map, near } = find([...catalog].map(([id, entry]) => [id, entry.name]), raw.map);
  if (!map) {
    E('map', `No hay ningún mapa ${shown(raw.map)}.${near ? ` ¿Será «${near[0]}» (${near[1]})?` : ' Copia el nombre de la lista de mapas.'}`);
    return {};
  }
  const entry = catalog.get(map), zones = Object.entries(entry.zones).map(([key, zone]) => [key, zone.name]);
  const out = { map };

  const given = isBlank(raw.a) ? [] : [raw.a].flat(), right = [];
  if (given.length > zones.length * 2) E('a', 'Hay demasiados sitios.');
  else {
    given.forEach((text, i) => {
      if (isBlank(text)) return;
      const found = find(zones, text);
      if (found.key) { if (!right.includes(found.key)) right.push(found.key); return; }
      E(Array.isArray(raw.a) ? `a[${i}]` : 'a', `En el mapa «${entry.name}» no hay ningún sitio ${shown(text)}.${found.near ? ` ¿Será «${capital(found.near[1])}»?` : ' Mira cómo se llaman en la lista de mapas.'}`);
    });
    if (given.every(isBlank)) E('a', 'Falta el sitio que hay que tocar. Elige al menos uno.');
    else if (right.length === zones.length) E('a', 'Valen todos los sitios del mapa, y así no se puede fallar. Quita alguno.');
  }
  if (right.length) out.a = right;

  if (!isBlank(raw.pin)) {
    const { key: pin } = find([...Object.keys(entry.points).map((key) => [key, pointName(map, key)]), ...zones], raw.pin);
    if (pin) out.pin = pin; else E('pin', `En el mapa «${entry.name}» no hay ningún sitio ${shown(raw.pin)} para la chincheta «Estás aquí».`);
  }
  if (!isBlank(raw.look)) {
    const { key: look } = find(Object.entries(LOOKS), raw.look);
    if (!look) E('look', `La chincheta mira hacia uno de estos lados: ${Object.keys(LOOKS).join(', ')} (la «o» es el oeste).`);
    else if (isBlank(raw.pin)) E('look', 'Para mirar hacia un lado hace falta la chincheta «Estás aquí». Pon dónde está o quita hacia dónde mira.');
    else out.look = look;
  }
  return out;
}
