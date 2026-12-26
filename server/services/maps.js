// Mapas de las preguntas de tocar (docs/MAPAS.md): el ÚNICO sitio que pasa de la clave de una zona ('aragon', que es como se
// guarda) a su número (8, que es como viaja) y al revés, y el único que sabe cómo se llama cada una.
//   · Fichas: content/maps.json (mapa → archivo, medidas, zonas con su número y su nombre, puntos). No se publica: con ella se sabría
//     la respuesta de todas. Que falte no impide arrancar: se juega sin preguntas de tocar.
//   · Archivos: public/maps/<12 cifras>.json, lo que baja el navegador. Aquí solo se mira que estén.
// Los números de zona no cambian aunque un mapa se vuelva a dibujar: una partida a medias sigue valiendo.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isMapKey, rightAnswer } from '../../shared/formats.js';
import { namesOf, pinPlace, zoneKey, zoneNumber } from '../../shared/maps.js';
import { checkTap, mapList } from './custom/maps.js';

const FILE_NAME = /^[0-9a-f]{12}\.json$/;
const isSize = (value) => Number.isFinite(value) && value > 0;
const isPlace = (place) => Array.isArray(place) && place.length === 2 && place.every(Number.isFinite);

/** Qué le pasa a una ficha, o null si vale. */
function entryProblem(entry, publicDir) {
  if (!entry || typeof entry !== 'object' || !FILE_NAME.test(entry.f ?? '') || !isSize(entry.w) || !isSize(entry.h)) return 'la ficha no vale';
  const zones = entry.zones && typeof entry.zones === 'object' ? Object.entries(entry.zones) : [];
  if (zones.length < 2 || zones.some(([key, zone]) => !isMapKey(key) || !Number.isInteger(zone?.n) || zone.n < 1 || typeof zone.name !== 'string' || !zone.name || !isPlace([zone.x, zone.y]))) return 'tiene zonas que no valen';
  if (new Set(zones.map(([, zone]) => zone.n)).size !== zones.length) return 'tiene números de zona repetidos';
  if (!Object.values(entry.points ?? {}).every(isPlace)) return 'tiene puntos que no valen';
  return existsSync(join(publicDir, 'maps', entry.f)) ? null : `falta su archivo (public/maps/${entry.f})`;
}

/**
 * content/maps.json → Map clave → ficha { src, w, h, name, what, compass, told, zones, points }. Las que no valen, o cuyo archivo falta, se saltan con aviso.
 * @param {string} contentDir @param {string} publicDir
 */
export function loadMapCatalog(contentDir, publicDir, log = console) {
  const catalog = new Map();
  const file = join(contentDir, 'maps.json');
  if (!existsSync(file)) return catalog;
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    log.warn(`mapas: no se ha podido leer ${file}: ${err.message}`);
    return catalog;
  }
  for (const [id, entry] of Object.entries(data ?? {})) {
    const problem = isMapKey(id) ? entryProblem(entry, publicDir) : 'la clave no vale';
    if (problem) { log.warn(`mapa «${id}» omitido: ${problem}`); continue; }
    const zones = Object.fromEntries(Object.entries(entry.zones).map(([key, { n, name, x, y }]) => [key, Object.freeze({ n, name, x, y })]));
    catalog.set(id, Object.freeze({ src: `/maps/${entry.f}`, w: entry.w, h: entry.h, name: String(entry.name ?? ''), what: String(entry.what ?? 'sitio'), compass: entry.compass === true, told: entry.told === true, zones: Object.freeze(zones), points: Object.freeze({ ...entry.points }) }));
  }
  return catalog;
}

/** ¿Es de tocar el mapa? */
export const isTap = (q) => q?.t === 'tap';

/** @param {{ config: object, log: any }} ctx */
export default function createMapsService(ctx) {
  const catalog = loadMapCatalog(ctx.config.CONTENT_DIR, ctx.config.PUBLIC_DIR, { warn() {} }); // los avisos ya los ha dado packs.js al cargar las preguntas
  const entryOf = (q) => (isTap(q) && typeof q.map === 'string' ? catalog.get(q.map) ?? null : null);

  /** Números de las zonas que valen, de menor a mayor: el orden no dice nada. Las que ya no estén en el mapa no cuentan. */
  function correct(q) {
    const entry = entryOf(q);
    return entry ? [rightAnswer(q)].flat().map((key) => zoneNumber(entry, key)).filter((n) => n !== null).sort((a, b) => a - b) : [];
  }

  /**
   * El campo `map` que acompaña SIEMPRE a `image` (null si no es de tocar). Nunca lleva la clave del mapa ni la de una zona.
   * @param {{ t: string, map?: string, pin?: string, look?: string }|null} q pregunta interna o copia guardada (ver copyOf)
   */
  function fields(q) {
    if (!isTap(q)) return { map: null };
    const entry = entryOf(q);
    if (!entry) return { map: { src: null, w: null, h: null, pin: null } };
    const place = typeof q.pin === 'string' ? pinPlace(entry, q.pin) : null;
    return { map: { src: entry.src, w: entry.w, h: entry.h, pin: place && { x: place[0], y: place[1], look: q.look ?? null } } };
  }

  /** ¿Es una zona de ese mapa? Es lo único que puede contestar un jugador. */
  const isZone = (q, n) => Number.isInteger(n) && keyOf(q, n) !== null;

  /** Clave de una zona a partir de su número, o null. */
  function keyOf(q, n) {
    const entry = entryOf(q);
    return entry && zoneKey(entry, n);
  }

  /** Número de una zona a partir de su clave, o null. */
  function numberOf(q, key) {
    const entry = entryOf(q);
    return entry && typeof key === 'string' ? zoneNumber(entry, key) : null;
  }

  /** Nombres de esas zonas, por número: solo viajan ya corregida la pregunta. @param {Array<number|null>} numbers @returns {Record<number, string>} */
  function names(q, numbers) {
    const entry = entryOf(q);
    return entry ? namesOf(entry, numbers) : {};
  }

  /** Los textos que acompañan a una corrección: cómo se llaman las que valían y las que se han tocado. */
  const texts = (q, answers = []) => names(q, [...correct(q), ...answers.filter((n) => n !== null && n !== undefined)]);

  /** La pregunta con los nombres de sus zonas por clave: con ella answerText() entiende lo guardado ('navarra'). */
  function named(q) {
    const entry = entryOf(q);
    return entry ? { ...q, names: Object.fromEntries(Object.entries(entry.zones).map(([key, { name }]) => [key, name])) } : q;
  }

  /** ¿Se ha quedado sin mapa, o sin ninguna zona que valga? Pasa si un mapa se quita del juego. */
  const isGone = (q) => isTap(q) && !correct(q).length;

  /** Lo que hay que guardar de una pregunta junto a la copia de su texto (deberes, informes, última partida). */
  const copyOf = (q) => (isTap(q) ? { map: q.map, ...(q.pin && { pin: q.pin }), ...(q.look && { look: q.look }) } : {});

  /** Vista pública → lo que se guarda de ella: la clave del mapa en vez de una dirección que puede cambiar. */
  const stored = ({ map, ...view }, q) => ({ ...view, ...copyOf(q) });

  /** Copia guardada con copyOf → la misma con `map` como lo ve el cliente. Vale para las de antes, sin mapas. */
  const present = ({ map, pin, look, ...rest }) => ({ ...rest, ...fields({ t: rest.t, map, pin, look }) });

  /** Direcciones para precargar una pregunta. */
  const preload = (q) => [entryOf(q)?.src].filter(Boolean);

  /**
   * Reparto por zona para el profe, de la más tocada a la que menos (y, si empatan, por nombre): cuántos han tocado cada una, nunca quién.
   * @param {object} q pregunta interna o copia guardada
   * @param {Iterable<[string, number]>} counts zona (clave) → cuántas veces  @param {number} none cuántos sin contestar
   */
  function distribution(q, counts, none) {
    const right = new Set([rightAnswer(q)].flat());
    const entry = entryOf(q);
    const zones = [...counts].filter(([, count]) => count > 0).map(([key, count]) => ({
      n: numberOf(q, key), name: (entry && Object.hasOwn(entry.zones, key) && entry.zones[key].name) || 'Un sitio que ya no está', count, right: right.has(key),
    }));
    return { kind: 'zones', zones: zones.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'es')), none };
  }

  /** Los mapas que hay, con sus nombres, para el editor de los paquetes de profe (custom/maps.js). No cambia mientras el servidor está en marcha. */
  const listed = mapList(catalog);
  const list = () => listed;
  /** Las reglas de una pregunta de tocar escrita por un profe. @see checkTap */
  const check = (raw, errors) => checkTap(raw, catalog, errors);

  return { list, check, fields, correct, isZone, keyOf, numberOf, names, texts, named, isGone, copyOf, stored, present, preload, distribution, size: () => catalog.size };
}
