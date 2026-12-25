// Tocar el mapa (docs/MAPAS.md): lo que comparten el servidor, el cliente y las herramientas. Módulo puro: sin dependencias, se
// sirve en /shared/maps.js. Los tipos, los tiempos y «la respuesta en palabras» están en shared/formats.js.
//
// Un «mapa» es cualquier dibujo con zonas que se tocan. Va partido en dos (docs/MAPAS.md §3):
//   · el ARCHIVO que baja el navegador: el dibujo y las zonas con un número opaco. No dice cómo se llama ninguna
//   · la FICHA del catálogo (content/maps.json, solo en el servidor): qué número y qué nombre tiene cada zona
// Todas las medidas van en unidades del dibujo; `scale` = píxeles de pantalla por unidad.

export const MAP_FILE_VERSION = 1;
export const MAP_LIMITS = Object.freeze({
  width: Object.freeze({ min: 320, max: 1000 }),
  height: Object.freeze({ min: 240, max: 1000 }),
  zones: Object.freeze({ min: 2, max: 60 }),
  say: 90,              // qué se dice de una zona a quien no la ve
  alt: 160,
  bytes: 160 * 1024,    // archivo sin comprimir
  touch: 44,            // blanco de toque mínimo, en píxeles
  zoom: 10,             // hasta cuánto se puede acercar
});

// ───────────────────────── geometría ─────────────────────────

/** Trazado «M1,2L3,4…Z» (solo M, L y Z, en coordenadas absolutas) → lista de trozos [[x, y], …]. Lanza si trae otra cosa. */
export function parseOutline(d) {
  if (typeof d !== 'string' || !/^(?:M-?[\d.]+,-?[\d.]+(?:L-?[\d.]+,-?[\d.]+)+Z?)+$/.test(d)) throw new Error('el trazado solo puede llevar M, L y Z con coordenadas absolutas');
  return d.split(/(?=M)/).map((part) => part.replace(/[MZ]/g, '').split('L').map((pair) => pair.split(',').map(Number)));
}

const boxOf = (rings) => {
  const xs = rings.flat().map(([x]) => x), ys = rings.flat().map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** Distancia de un punto al segmento ab. */
function toSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, length = dx * dx + dy * dy;
  const at = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
  return Math.hypot(x - ax - at * dx, y - ay - at * dy);
}

/** ¿Está dentro? Los agujeros (Portugal en un mapa de la Península, un lago) quedan fuera: regla par-impar. */
function isInside(rings, x, y) {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const [ax, ay] = ring[i], [bx, by] = ring[j];
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
  }
  return inside;
}

/**
 * El archivo de un mapa listo para preguntarle dónde se ha tocado. No cambia lo que recibe.
 * @param {object} file lo que se ha bajado de `map.src`
 */
export function readyMap(file) {
  const zones = file.zones.map((zone, index) => {
    const rings = parseOutline(zone.d), half = zone.line ? zone.w / 2 : 0;
    return { ...zone, index, rings, box: boxOf(rings).map((side, i) => side + (i < 2 ? -half : half)) };
  });
  return { ...file, zones, byNumber: new Map(zones.map((zone) => [zone.n, zone])) };
}

/** Distancia de un punto a una zona de readyMap(), 0 si está dentro (o dentro de su aro). */
export function distanceTo(zone, x, y) {
  const toRing = zone.ring ? Math.max(0, Math.hypot(x - zone.x, y - zone.y) - zone.ring) : Infinity;
  if (!zone.line && isInside(zone.rings, x, y)) return 0;
  let best = toRing;
  for (const ring of zone.rings) {
    const last = zone.line ? ring.length - 1 : ring.length;
    for (let i = 0; i < last; i += 1) best = Math.min(best, toSegment(x, y, ring[i], ring[(i + 1) % ring.length]) - (zone.line ? zone.w / 2 : 0));
  }
  return Math.max(0, best);
}

/** Lo ancho que es una zona para un dedo, en unidades del dibujo: el mayor círculo que cabe dentro, su aro o el grueso de su línea. */
export const fingerSize = (zone) => 2 * Math.max(zone.r, zone.ring ?? 0);

/** ¿Cae dentro del aro que se dibuja alrededor de una zona diminuta (San Marino)? */
export const inRing = (zone, x, y) => !!zone.ring && Math.hypot(x - zone.x, y - zone.y) <= zone.ring;

/**
 * Qué se ha tocado. El toque cerca de una zona vale por ella y, lejos de todas (el mar), no hace nada. Si hay duda entre una zona
 * pequeña y sus vecinas, no se adivina: se acerca el mapa y se vuelve a tocar (`doubt`, `zoom`). Dentro de un aro, el país grande que
 * hay debajo no se lo queda: gana la zona con el centro más cerca.
 * @param {ReturnType<typeof readyMap>} map  @param {number} x  @param {number} y en unidades del dibujo
 * @param {number} scale píxeles de pantalla por unidad, con el zoom de ahora
 * @param {{ canZoom?: boolean }} [o] false si ya no se puede acercar más: se queda con la que mejor le va
 * @returns {{ zone: number|null, doubt: number[], zoom: number }} `zoom` = por cuánto multiplicar el de ahora
 */
export function touchAt(map, x, y, scale, { canZoom = true } = {}) {
  const reach = MAP_LIMITS.touch / 2 / scale;
  const ringed = map.zones.some((zone) => inRing(zone, x, y)), toCentre = ({ zone, far }) => (ringed && far === 0 ? Math.hypot(x - zone.x, y - zone.y) : 0);
  const near = map.zones.filter(({ box, ring = 0, x: cx, y: cy }) => x > Math.min(box[0], cx - ring) - reach && x < Math.max(box[2], cx + ring) + reach && y > Math.min(box[1], cy - ring) - reach && y < Math.max(box[3], cy + ring) + reach)
    .map((zone) => ({ zone, far: distanceTo(zone, x, y), inside: !zone.line && isInside(zone.rings, x, y) }))
    .filter(({ far }) => far <= reach)
    .sort((a, b) => a.far - b.far || toCentre(a) - toCentre(b) || Number(b.inside) - Number(a.inside) || fingerSize(a.zone) - fingerSize(b.zone));
  if (!near.length) return { zone: null, doubt: [], zoom: 1 };
  const small = near.filter(({ zone }) => fingerSize(zone) * scale < MAP_LIMITS.touch - 0.5); // el zoom que se pide deja la más pequeña en 44 justos
  if (near.length === 1 || !small.length || !canZoom) return { zone: near[0].zone.n, doubt: [], zoom: 1 };
  const least = Math.min(...small.map(({ zone }) => fingerSize(zone)));
  return { zone: null, doubt: near.map(({ zone }) => zone.n), zoom: Math.min(MAP_LIMITS.zoom, Math.max(1.5, MAP_LIMITS.touch / (least * scale))) };
}

// ───────────────────────── teclado y lector de pantalla ─────────────────────────

/** Orden de las direcciones en `to`, con la tecla que lleva a cada una. */
export const DIRECTIONS = Object.freeze(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']);
const AHEAD = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const CONE = Math.PI / 4 + 0.01;

/** Zonas en orden de lectura: por franjas de arriba abajo y, en cada una, de izquierda a derecha. */
export function readingOrder(zones, height) {
  const row = ({ y }) => Math.floor((y / height) * 6);
  return [...zones].sort((a, b) => row(a) - row(b) || a.x - b.x || a.y - b.y);
}

/**
 * A qué zona lleva cada flecha desde cada zona: la más cercana en esa dirección. Si alguna se queda sin camino, se le abre uno
 * por el hueco más natural. @param {Array<{ n: number, x: number, y: number }>} zones
 * @returns {Map<number, [number, number, number, number]>} número → [arriba, derecha, abajo, izquierda]; 0 = no hay
 */
export function linkZones(zones) {
  const links = new Map(zones.map((from) => [from.n, AHEAD.map(([dx, dy]) => {
    let best = 0, least = Infinity;
    for (const to of zones) {
      const vx = to.x - from.x, vy = to.y - from.y, far = Math.hypot(vx, vy);
      if (to === from || !far) continue;
      const turn = Math.acos(Math.max(-1, Math.min(1, (vx * dx + vy * dy) / far)));
      const cost = far * (1 + turn / CONE);
      if (turn <= CONE && cost < least) [best, least] = [to.n, cost];
    }
    return best;
  })]));
  for (;;) {
    const seen = reachable(links, zones[0]?.n);
    const lost = zones.filter(({ n }) => !seen.has(n));
    if (!lost.length) return links;
    let best = null;
    for (const to of lost) for (const from of zones) {
      if (!seen.has(from.n)) continue;
      links.get(from.n).forEach((taken, i) => {
        const vx = to.x - from.x, vy = to.y - from.y, ahead = (vx * AHEAD[i][0] + vy * AHEAD[i][1]) / (Math.hypot(vx, vy) || 1);
        const cost = Math.hypot(vx, vy) * (2 - ahead) * (taken ? 4 : 1);
        if (ahead > 0 && (!best || cost < best.cost)) best = { cost, from: from.n, to: to.n, i };
      });
    }
    if (!best) return links;
    links.get(best.from)[best.i] = best.to;
    if (reachable(links, zones[0].n).size <= seen.size) return links; // quitarle el sitio a otra no arregla nada: que lo diga mapFileErrors
  }
}

function reachable(links, first) {
  const seen = new Set([first]), queue = [first];
  while (queue.length) for (const to of links.get(queue.shift()) ?? []) if (to && !seen.has(to)) { seen.add(to); queue.push(to); }
  return seen;
}

const ROWS = Object.freeze({ compass: ['al norte', '', 'al sur'], plain: ['arriba', '', 'abajo'] });
const COLUMNS = Object.freeze({ compass: ['al oeste', '', 'al este'], plain: ['a la izquierda', '', 'a la derecha'] });
const CORNERS = Object.freeze([['al noroeste', 'al norte', 'al noreste'], ['al oeste', 'en el centro', 'al este'], ['al suroeste', 'al sur', 'al sureste']]);

/** Dónde queda un punto dentro del dibujo: «al noreste» si el mapa tiene el norte arriba (`compass`), y «arriba a la derecha» si no. */
export function placeOf({ w, h, compass }, x, y) {
  const third = (value, size) => Math.max(0, Math.min(2, Math.floor((value / size) * 3)));
  const row = third(y, h), column = third(x, w);
  if (compass) return CORNERS[row][column];
  return [ROWS.plain[row], COLUMNS.plain[column]].filter(Boolean).join(' ') || 'en el centro';
}

/** Lo que oye quien se mueve con el teclado: «Zona 5 de 19: al norte, junto al mar». No dice cómo se llama. */
export function sayZone(file, n) {
  const index = file.zones.findIndex((zone) => zone.n === n);
  return index < 0 ? '' : `Zona ${index + 1} de ${file.zones.length}: ${file.zones[index].say}`;
}

// ───────────────────────── la ficha del catálogo (solo servidor y herramientas) ─────────────────────────

/** Clave de una zona a partir de su número, o null. @param {{ zones: Record<string, { n: number }> }} entry */
export const zoneKey = (entry, n) => Object.keys(entry.zones).find((key) => entry.zones[key].n === n) ?? null;
/** Número de una zona a partir de su clave, o null (el mapa se ha vuelto a dibujar y ya no está). */
export const zoneNumber = (entry, key) => (Object.hasOwn(entry.zones, key) ? entry.zones[key].n : null);
/** Nombres de esas zonas, por número: lo que viaja al corregir y nunca antes. @returns {Record<number, string>} */
export function namesOf(entry, numbers) {
  return Object.fromEntries([...new Set(numbers)].map((n) => [n, zoneKey(entry, n)]).filter(([, key]) => key !== null).map(([n, key]) => [n, entry.zones[key].name]));
}
/** Sitio de la chincheta: un punto con nombre o el centro de una zona. @returns {[number, number]|null} */
export function pinPlace(entry, key) {
  if (Object.hasOwn(entry.points ?? {}, key)) return entry.points[key];
  return Object.hasOwn(entry.zones, key) ? [entry.zones[key].x, entry.zones[key].y] : null;
}

/**
 * Lo que tiene que cuadrar entre una pregunta de tocar y su mapa (la forma ya la ha mirado formatErrors).
 * @param {object} q  @param {object|null|undefined} entry ficha del catálogo, o { zones: { clave: … }, points } de la lista cerrada
 * @returns {string[]}
 */
export function mapQuestionErrors(q, entry) {
  if (!entry) return [`"map": no existe el mapa «${q.map}»`];
  const errors = [], all = Object.keys(entry.zones);
  for (const key of q.a) if (!Object.hasOwn(entry.zones, key)) errors.push(`"a": en el mapa «${q.map}» no hay ninguna zona «${key}»`);
  if (q.a.length === all.length) errors.push('"a": valen todas las zonas; así no se puede fallar');
  if (q.pin !== undefined && !Object.hasOwn(entry.zones, q.pin) && !Object.hasOwn(entry.points ?? {}, q.pin)) errors.push(`"pin": en el mapa «${q.map}» no hay ningún punto «${q.pin}»`);
  return errors;
}

// ───────────────────────── la corrección en palabras ─────────────────────────

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const isPlural = (name) => /^(?:los|las) /.test(name); // «los Países Bajos están»; «Las Palmas está»

/**
 * La frase que enseña dónde estaba: «Has tocado Navarra. Aragón está aquí.»
 * @param {Record<number, string>} names `texts` de la corrección  @param {number[]} correct las zonas que valían
 * @param {number|null} answer la tocada (null = sin contestar)
 */
export function verdictText(names, correct, answer) {
  const right = answer !== null && answer !== undefined && correct.includes(answer);
  if (right) return `¡Eso es! ${capital(names[answer] ?? 'Ahí')}.`;
  const touched = names[answer] ? `Has tocado ${names[answer]}. ` : '';
  const good = correct.map((n) => names[n]).filter(Boolean);
  if (good.length === 1) return `${touched}${capital(good[0])} ${isPlural(good[0]) ? 'están' : 'está'} aquí.`;
  return `${touched}${good.length > 3 ? `Valían ${good.length} sitios: están en verde.` : `Valían: ${good.join(', ')}.`}`;
}

// ───────────────────────── cuántas de tocar en una partida ─────────────────────────

/** En una partida SOLO de planetas de mapas, la mitad son de tocar. En las demás cuentan como un formato nuevo más. */
export const tapShare = (count) => Math.ceil(count / 2);
/** Preguntas que se sirven de una en una: ¿toca ya una de tocar? @param {string[]} recent tipos de las últimas (hasta 9) */
export const wantsTap = (recent) => recent.filter((t) => t === 'tap').length * 2 < Math.max(1, recent.length);

// ───────────────────────── comprobar un mapa ─────────────────────────

const LAYER_TAGS = new Set(['g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'svg', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'use']);
const LAYER_ATTRS = new Set(['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'fx', 'fy', 'width', 'height', 'points', 'viewBox', 'transform', 'fill', 'fill-opacity', 'fill-rule', 'clip-rule', 'clip-path', 'stroke', 'stroke-width',
  'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-miterlimit', 'stroke-opacity', 'opacity', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'id', 'href', 'preserveAspectRatio']);

/** Lo que no puede llevar una capa de adorno: ni nada que se ejecute o se baje, ni textos o nombres que digan qué es cada cosa. */
export function layerErrors(markup) {
  if (typeof markup !== 'string') return ['falta (sin adornos, es una cadena vacía)'];
  const errors = new Set();
  if (/<!|<\?/.test(markup)) errors.add('lleva comentarios o declaraciones');
  if (markup.replace(/<[^>]*>/g, '').trim()) errors.add('lleva texto suelto: los rótulos se dibujan como trazados');
  for (const [, tag, attrs] of markup.matchAll(/<\/?([A-Za-z:]+)([^>]*)>/g)) {
    if (!LAYER_TAGS.has(tag)) errors.add(`no puede llevar <${tag}>`);
    for (const [, name, value] of attrs.matchAll(/([A-Za-z:-]+)="([^"]*)"/g)) {
      if (!LAYER_ATTRS.has(name)) errors.add(`no puede llevar el atributo «${name}»`);
      if (name === 'id' && !/^[a-z]\d+$/.test(value)) errors.add(`el id «${value}» tiene que ser una letra y un número`);
      if (name === 'href' && !/^#[a-z]\d+$/.test(value)) errors.add('no puede enlazar a nada de fuera');
      if (/url\((?!#[a-z]\d+\))/.test(value)) errors.add('no puede enlazar a nada de fuera');
    }
  }
  return [...errors];
}

const isNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

/** Errores del archivo de un mapa. @param {unknown} file @returns {string[]} */
export function mapFileErrors(file) {
  if (!file || typeof file !== 'object') return ['no es un objeto'];
  const errors = [], E = (message) => errors.push(message);
  const { width, height, zones: size } = MAP_LIMITS;
  if (file.v !== MAP_FILE_VERSION) E(`"v" tiene que ser ${MAP_FILE_VERSION}`);
  if (!isNumber(file.w, width.min, width.max) || !isNumber(file.h, height.min, height.max)) E('"w" y "h" se salen de lo que cabe en una pantalla');
  if (typeof file.alt !== 'string' || file.alt.length < 10 || file.alt.length > MAP_LIMITS.alt) E(`"alt" tiene que decir qué se ve, en 10-${MAP_LIMITS.alt} caracteres`);
  if (typeof file.compass !== 'boolean') E('"compass" tiene que decir si el norte está arriba');
  for (const layer of ['under', 'over']) for (const message of layerErrors(file[layer])) E(`"${layer}": ${message}`);
  if (!Array.isArray(file.zones) || file.zones.length < size.min || file.zones.length > size.max) return [...errors, `hacen falta entre ${size.min} y ${size.max} zonas`];
  const numbers = new Set(file.zones.map((zone) => zone?.n));
  if (numbers.size !== file.zones.length) E('hay números de zona repetidos');
  file.zones.forEach((zone, i) => {
    const at = `zona ${zone?.n ?? `en el puesto ${i + 1}`}`;
    const extra = Object.keys(zone ?? {}).filter((key) => !['n', 'd', 'x', 'y', 'r', 'to', 'say', 'line', 'w', 'ring', 'fill'].includes(key));
    if (extra.length) E(`${at}: lleva ${extra.join(', ')}, que no toca`);
    if (!Number.isInteger(zone?.n) || zone.n < 1) E(`${at}: el número tiene que ser un entero desde 1`);
    try { parseOutline(zone?.d); } catch (err) { E(`${at}: ${err.message}`); }
    if (!isNumber(zone?.x, 0, file.w) || !isNumber(zone?.y, 0, file.h) || !isNumber(zone?.r, 0, file.w)) E(`${at}: el centro ("x", "y", "r") queda fuera del dibujo`);
    if (zone?.line && !isNumber(zone.w, 1, 60)) E(`${at}: una línea necesita su grueso ("w")`);
    if (zone?.ring !== undefined && !isNumber(zone.ring, 4, 60)) E(`${at}: el aro ("ring") no vale`);
    if (typeof zone?.say !== 'string' || !zone.say || zone.say.length > MAP_LIMITS.say) E(`${at}: falta decir dónde está ("say", hasta ${MAP_LIMITS.say} caracteres)`);
    if (!Array.isArray(zone?.to) || zone.to.length !== 4 || zone.to.some((n) => n !== 0 && !numbers.has(n))) E(`${at}: "to" son las cuatro zonas a las que llevan las flechas (0 si no hay)`);
  });
  if (!errors.length) {
    const seen = reachable(new Map(file.zones.map((zone) => [zone.n, zone.to])), file.zones[0].n);
    if (seen.size < file.zones.length) E(`con las flechas no se llega a ${file.zones.length - seen.size} zonas`);
  }
  return errors;
}

const plain = (text) => String(text).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const withoutArticle = (name) => plain(name).replace(/^(?:el|la|los|las) /, '');

/** Errores entre un archivo y su ficha: que tengan las mismas zonas y que el archivo no diga cómo se llama ninguna. @returns {string[]} */
export function mapPairErrors(file, entry) {
  const errors = [];
  const inFile = file.zones.map((zone) => zone.n).sort((a, b) => a - b).join(), inEntry = Object.values(entry.zones).map((zone) => zone.n).sort((a, b) => a - b).join();
  if (inFile !== inEntry) errors.push('el archivo y la ficha no tienen las mismas zonas');
  if (entry.told) return errors; // los rótulos están a la vista de todos: se pueden decir
  const said = [file.alt, ...file.zones.map((zone) => zone.say)].map((text) => ` ${plain(text)} `);
  for (const [key, { name }] of Object.entries(entry.zones)) {
    const words = [withoutArticle(name), ...(key.length > 2 || /\d/.test(key) ? [plain(key)] : [])]; // «n», «e» u «o» sueltas no dicen nada
    if (said.some((text) => words.some((word) => text.includes(` ${word} `)))) errors.push(`el archivo dice cómo se llama «${key}»`);
  }
  return errors;
}
