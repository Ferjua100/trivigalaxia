// TriviGalaxia · «El Gran Viaje» · REGLAS Y DATOS COMUNES a todos los mapas.
//
// Funciones PURAS: ni DOM, ni dibujo, ni un solo import. Las usan el servidor, que manda, y las pantallas (que las siguen
// pidiendo en public/js/art/tablero/, donde solo queda una reexportación). Junto a ellas, los DATOS de cada mapa
// (mapas/<id>-datos.js) y las sorpresas y los objetos (mecanicas.js). Reparto de archivos: docs/TABLERO-ONLINE.md.
// Qué es un mapa y qué tiene que cumplir: docs/TABLERO-MAPAS.md («Interfaz de un mapa»).
//
//   tripPacks(packs)                    los planetas de UNA partida: colores asegurados y una silueta de sello distinta cada uno
//   reachable(spec, from, steps, opts)  a dónde se llega con el dado → [{ id, path }] (vale para cualquier mapa que cumpla el contrato);
//                                       con { emblems }, dice en cuáles se juega un emblema; con { stops } además, también las estaciones que faltan y quedan de paso
//   luckyNumbers(spec, from, emblems)   qué números clavan una estación que falta: se dice y se enseña antes de tirar
//   turnStart(spec, id, player)         cómo empieza un turno: tirar, jugar el emblema de la estación en la que está o la pregunta final
//   landing(spec, id, player)           qué pasa al caer en una casilla (preguntar, emblema, tirar otra vez, saltar, elegir planeta, ganar)
//   heading(spec, from, path)           hacia qué estación lleva un camino
//   twinHints(spec, from, options)      cómo distinguir dos destinos que se llaman igual («Hacia Cronos», «Por el puente», «A la izquierda»)
//   cellName(cell) · shortName(pack) · tagName(player)      nombres para botones, lectores de pantalla y etiquetas
//   sampleSpots(spec)                   casillas de muestra para demos, capturas y pruebas
//   checkSpec(spec)                     comprueba que un mapa cumple el contrato de datos → lista de fallos ([] = correcto)
//   cloneCells · dealPlanets · sampleCurve · labelSpot      lo que hacen igual todos los mapas al repartir y colocar
//   boxAt · boxHit · circleHit · outside · ribbonSize · bodyR · textW      encajes: cajas y círculos en unidades del mapa
//   WORM_COLORS · WORM_NAMES · SEAL_NAMES · PLAYER_STYLES · CELL_KINDS

/** Tipos de casilla que entiende el juego (el mismo vocabulario en todos los mapas). */
export const CELL_KINDS = ['planet', 'station', 'worm', 'comet', 'lumi', 'star'];
/** «Planeta Númerix» → «Númerix». */
export const shortName = (pack) => String(pack?.name ?? '').replace(/^Planet[a]?\s+/i, '');

// ═════════════════════════ Remolinos (agujeros de gusano) ═════════════════════════
// Cada pareja de remolinos tiene su color, su marca (un rayo, un corazón, una luna: la dibuja wormMark() en piezas.js) y su
// nombre, los mismos en todos los mapas. Un mapa usa las parejas que necesite, por orden: 'a', 'b' y, si hace falta, 'c'.
export const WORM_COLORS = { a: ['#35E6D2', '#0E8FA6'], b: ['#FF7AD9', '#B4309A'], c: ['#C9A6FF', '#6E48D9'] };
export const WORM_NAMES = { a: 'Remolino del rayo', b: 'Remolino del corazón', c: 'Remolino de la luna' };

// ═════════════════════════ Los planetas de una partida ═════════════════════════
/** Colores por defecto de un planeta sin pintar (los mismos que usa planetEl). */
export const PACK_COLORS = ['#7C5CFF', '#4B3BC4', '#FFD166'];
/**
 * Los planetas de UNA partida, listos para dibujar: copia de cada uno con sus tres colores asegurados y su SILUETA de
 * sello (`seal`), distinta para cada planeta de la partida: la de su estilo si está libre y, si no, la siguiente libre.
 * Así dos planetas del mismo estilo nunca comparten silueta. Úsalos para todo: tablero, pasaportes y ceremonias.
 */
export function tripPacks(packs) {
  if (packs.every((p) => p && p.seal && p.colors?.length >= 3)) return packs;
  const used = new Set();
  return packs.map((p, i) => {
    const cols = Array.isArray(p?.colors) ? p.colors.filter((c) => typeof c === 'string') : [];
    let seal = STYLE_SEAL[p?.style] ?? SEAL_ORDER[0];
    if (used.has(seal)) seal = SEAL_ORDER.find((s) => !used.has(s)) ?? seal;
    used.add(seal);
    return { ...p, id: String(p?.id ?? `planeta-${i + 1}`), name: String(p?.name ?? `Planeta ${i + 1}`), style: p?.style ?? 'rings', colors: [cols[0] ?? PACK_COLORS[0], cols[1] ?? cols[0] ?? PACK_COLORS[1], cols[2] ?? PACK_COLORS[2]], seal };
  });
}
/** Silueta de sello preferida de cada estilo de planeta y el orden en que se reparten las que quedan libres. */
export const STYLE_SEAL = { rings: 'flor', stripes: 'sol', continents: 'escudo', spots: 'nube', gas: 'trebol', crystals: 'gema', craters: 'engranaje', lava: 'llama', ice: 'copo' };
export const SEAL_ORDER = ['sello', 'escudo', 'gema', 'engranaje', 'copo', 'sol', 'trebol', 'flor', 'llama', 'nube'];
export const SEAL_NAMES = { flor: 'flor', sol: 'sol', escudo: 'escudo', nube: 'nube', trebol: 'trébol', gema: 'gema', engranaje: 'engranaje', llama: 'llama', copo: 'copo de nieve', sello: 'sello cuadrado' };

// ───── encajes: cajas y círculos en unidades del mapa (para que cintas, parajes, etiquetas y flechas no pisen nada) ─────
export const boxAt = (x, y, w, hh) => ({ x0: x - w / 2, y0: y - hh / 2, x1: x + w / 2, y1: y + hh / 2 });
export const boxHit = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
/** Cuánto se mete un círculo en una caja (0 = no se tocan). */
export const circleHit = (b, cx, cy, r) => { const dx = cx - Math.min(b.x1, Math.max(b.x0, cx)), dy = cy - Math.min(b.y1, Math.max(b.y0, cy)); return Math.max(0, r - Math.hypot(dx, dy)); };
export const outside = (b, L, m = 8) => Math.max(0, m - b.x0) + Math.max(0, m - b.y0) + Math.max(0, b.x1 - (L.W - m)) + Math.max(0, b.y1 - (L.H - m));
export const ribbonSize = (str, size, mark) => ({ w: str.length * size * 0.57 + size * (mark ? 2.5 : 1.5), h: size * 1.52, tail: size * 0.62 });
/** Radio del cuerpo de un planeta pintado en una caja de lado `size`. */
export const bodyR = (pack, size) => size * (pack.style === 'rings' ? 0.27 : 0.33);

// ═════════════════════════ Moverse por el mapa ═════════════════════════
/** Los destinos que puede dar, como mucho, una tirada, contando las paradas: seis letras (A-F) y seis botones caben en todas las pantallas (lo comprueba checkSpec). */
export const MAX_OPTIONS = 6;
/** De ellos, los de llegada EXACTA, sin contar paradas: como mucho cuatro. Es lo que limita cuántos caminos se cruzan en un mapa. */
export const MAX_EXACT = 4;
/**
 * Por dónde se puede seguir desde una casilla viniendo de `prev` (−1: el turno empieza en ella). Lo normal es «por
 * cualquiera de sus enlaces menos el de vuelta». Si la casilla lleva `through` y dice algo de `prev`, quien PASA por
 * ella sigue por ahí y no elige (un cruce que se atraviesa recto, un puente que desemboca en una órbita): solo elige
 * quien EMPIEZA su turno en ella.
 * @returns {number[]}
 */
export function exits(cells, id, prev = -1) {
  const c = cells[id], on = prev >= 0 ? c.through?.[prev] : undefined;
  return on != null ? [on] : c.next.filter((n) => n !== prev);
}
/**
 * Casillas a las que se llega con `steps` pasos exactos sin volver sobre tus pasos. A las pasarelas solo se entra con
 * todos los emblemas, y a la Gran Estrella se llega aunque sobren pasos. Es la MISMA regla en todos los mapas: lo que un
 * mapa tenga de particular lo dicen sus casillas (`next`, `through`), no otra función.
 *
 * A LA ESTACIÓN SE LLEGA CON EL NÚMERO JUSTO (decisión del dueño): lo normal son solo los destinos exactos.
 * PARTIDA RÁPIDA (opción, apagada de serie). Con `stops: true` y `emblems` (los de quien juega), además de los
 * destinos exactos salen las estaciones que le FALTAN y por las que pasaría: puede parar en ellas aunque sobren pasos.
 * Es opcional: los destinos exactos siguen todos ahí, con el mismo camino, y las paradas van detrás. Los casos raros:
 *   · dos caminos a la misma estación → un solo destino, por el camino más corto
 *   · se llega justo por un camino y de paso por otro → un solo destino: el de la llegada justa
 *   · pasa por dos estaciones que le faltan → se ofrecen las dos (parar en la primera acaba el movimiento)
 *   · la estación en la que empieza el turno → no es una parada: de ahí se sale (volver a intentarlo es turnStart())
 *   · una estación cuyo emblema ya tiene → solo con los pasos justos, como cualquier casilla
 *   · con todos los emblemas → no hay paradas; se abren las pasarelas
 * @param {{canEnterArms?:boolean, emblems?:string[]|null, stops?:boolean}} o
 *   emblems: los emblemas de quien juega; sin ellos no se marca ningún emblema · stops: ¿se puede parar de paso? · canEnterArms: ¿puede entrar en el tramo
 *   final? Si no se dice, lo dicen los emblemas (sin ninguno de los dos, no)
 * @returns {Array<{id:number, path:number[], emblem?:string, stop?:true}>}
 *   Solo con `emblems` → emblem: el emblema que se juega ahí (una estación que le falta) · stop: se para antes de gastar el dado
 */
export function reachable(spec, from, steps, { emblems = null, stops: mayStop = false, canEnterArms = !!emblems && hasAllEmblems(spec, emblems) } = {}) {
  const out = new Map(), stops = new Map(), { cells } = spec;
  const missing = (c) => !!emblems && c.kind === 'station' && !emblems.includes(c.pack.id);
  const walk = (id, prev, left, path) => {
    if (left === 0) { if (!out.has(id)) out.set(id, path); return; }
    const c = cells[id];
    if (c.star) return;
    if (mayStop && id !== from && missing(c) && !(stops.get(id)?.length <= path.length)) stops.set(id, path);
    for (const n of exits(cells, id, prev)) {
      const nc = cells[n];
      if ((nc.arm != null || nc.star) && !canEnterArms && c.arm == null) continue;
      if (nc.star && left > 1) { if (!out.has(n)) out.set(n, [...path, n]); continue; }
      walk(n, id, left - 1, [...path, n]);
    }
  };
  walk(from, -1, steps, []);
  const option = ([id, path]) => (missing(cells[id]) ? { id, path, emblem: cells[id].pack.id } : { id, path });
  return [...[...out].map(option), ...[...stops].filter(([id]) => !out.has(id)).map((s) => ({ ...option(s), stop: true }))];
}
/**
 * Los números que clavan una estación que falta, ANTES de tirar: es lo que da emoción a la tirada («Con un 4, ¡Cronos!»).
 * @returns {Array<{n:number, all:number[], id:number, pack:object}>}  uno por estación, de la más cercana a la más lejana. `n`: su número más
 *   bajo · `all`: todos los que la clavan (con dos caminos puede haber más de uno)
 */
export function luckyNumbers(spec, from, emblems) {
  const out = new Map();
  for (let n = 1; n <= 6; n++) for (const o of reachable(spec, from, n, { emblems })) {
    if (!o.emblem || o.id === from) continue;
    if (out.has(o.id)) out.get(o.id).all.push(n); else out.set(o.id, { n, all: [n], id: o.id, pack: spec.cells[o.id].pack });
  }
  return [...out.values()];
}
/** ¿Tiene ya un emblema de cada planeta de la partida? (se abren las puertas doradas). */
export const hasAllEmblems = (spec, emblems) => spec.packs.every((p) => emblems.includes(p.id));
/**
 * Cómo EMPIEZA un turno, sin pantalla (como landing(), que dice cómo acaba): qué puede hacer quien juega desde la casilla
 * en la que está. Quien falló en una estación que le falta no pierde nada: se quedó ahí y ahora elige entre volver a
 * intentarlo (OTRA pregunta del mismo planeta, sin tirar) o tirar el dado e irse. Vale tantas veces como falle, una por turno.
 *
 * Empezar en una estación que le falta puede ser por dos motivos: la falló en un turno anterior, o le ha TRAÍDO la sorpresa del
 * mapa (la ballena, la órbita que gira o el tren). La regla es la misma en los dos casos —juega el emblema sin tirar, o tira y
 * se va—, así que esta función no necesita distinguirlos y sobrevive tal cual a una reconexión o a un reinicio. Para el TEXTO sí
 * hace falta: la partida lo recuerda en `player.brought` («¡A por el emblema!» en vez de «Volver a intentarlo»). Al empezar la
 * partida nadie ha fallado nada ni le ha traído nadie: por eso la salida de un mapa no puede ser una estación (checkSpec).
 * @param {{cells:Array}} spec   @param {number} id  la casilla en la que está   @param {{emblems:string[]}} player
 * @returns {{ roll:boolean, retry:object|null, final:boolean }}
 *   roll: puede tirar el dado · retry: el planeta cuyo emblema puede jugar sin tirar, lo fallara o le trajeran (lo que se juega lo dice landing(spec, id, player)) · final: está en la Gran
 *   Estrella: ni tira ni elige, repite la pregunta final
 */
export function turnStart(spec, id, player) {
  const c = spec.cells[id];
  if (c.star) return { roll: false, retry: null, final: true };
  return { roll: true, retry: c.kind === 'station' && !player.emblems.includes(c.pack.id) ? c.pack : null, final: false };
}
/**
 * Qué pasa al CAER en una casilla: la resolución del turno, sin pantalla (la demo, las simulaciones y el servidor
 * la usan tal cual). No cambia nada: dice qué toca y quien manda lo aplica.
 * @param {{cells:Array}} spec   @param {number} id  la casilla   @param {{emblems:string[]}} player
 * @returns {{ ask:'pack'|'choose'|'final'|null, pack:object|null, emblem:string|null, again:boolean, jump:number|null }}
 *   ask: de qué se pregunta: 'pack' (el planeta `pack`), 'choose' (lo elige quien juega: Lumi), 'final' (la pregunta de
 *   la Gran Estrella: acertarla gana la partida; fallarla deja la ficha ahí y se repite en el próximo turno) o null
 *   emblem: el emblema que se gana si acierta · again: tira otra vez (cometa) · jump: la casilla a la que salta (remolino; acaba el turno)
 */
export function landing(spec, id, player) {
  const c = spec.cells[id], out = { ask: null, pack: null, emblem: null, again: false, jump: null };
  if (c.star) return { ...out, ask: 'final' };
  if (c.kind === 'comet') return { ...out, again: true };
  if (c.kind === 'worm') return { ...out, jump: c.mate };
  if (c.kind === 'lumi') return { ...out, ask: 'choose' };
  return { ...out, ask: 'pack', pack: c.pack, emblem: c.kind === 'station' && !player.emblems.includes(c.pack.id) ? c.pack.id : null };
}

/** Nombre de una casilla para botones y lectores de pantalla. */
export function cellName(c) {
  if (c.star) return 'Gran Estrella';
  if (c.kind === 'station') return `Estación ${shortName(c.pack)}`;
  if (c.kind === 'worm') return WORM_NAMES[c.pair];
  if (c.kind === 'comet') return 'Cometa';
  if (c.kind === 'lumi') return 'Casilla de Lumi';
  return shortName(c.pack);
}

// ═════════════════════════ Jugadores ═════════════════════════
/** Color y forma de cada jugador: nunca se distinguen solo por el color. */
export const PLAYER_STYLES = [
  { color: '#FF5B8A', shape: 'estrella' }, { color: '#3DDC84', shape: 'triangulo' }, { color: '#35C8F5', shape: 'circulo' },
  { color: '#FFC93C', shape: 'rombo' }, { color: '#B58CFF', shape: 'cuadrado' }, { color: '#FF8A3D', shape: 'luna' },
];
/** Nombre de un jugador tal como cabe en la etiqueta de su ficha (el juego admite 16 letras; aquí, 10 y puntos suspensivos). */
export const tagName = (player) => { const n = String(player?.name ?? '').trim() || '?'; return n.length > 11 ? `${n.slice(0, 10).trimEnd()}…` : n; };
/** Ancho aproximado de un texto en Fredoka (por letra: anchas, estrechas y normales), para cuando aún no se puede medir. */
export const textW = (str, size) => [...str].reduce((w, ch) => w + (/[WMmw@]/.test(ch) ? 0.9 : /[iljtfI.,:;'!¡ ]/.test(ch) ? 0.36 : /[A-ZÁÉÍÓÚÑ]/.test(ch) ? 0.68 : 0.58), 0) * size;

// ═════════════════════════ Ayudas para demos, pruebas y autores de mapas ═════════════════════════
/**
 * Hacia dónde lleva un camino: la primera estación que hay «siguiendo recto» desde su última casilla (sirve para
 * distinguir dos destinos que se llaman igual: «Hacia Cronos»). Sigue siempre el primer enlace de `next` que no sea
 * volver atrás ni meterse en el tramo final; por eso el orden de `next` importa (el primero es «seguir adelante»).
 * @returns {object|null}  la casilla de esa estación · la Gran Estrella si el camino va por el tramo final · null
 */
export function heading(spec, from, path) {
  const cells = spec.cells, c = cells[path[path.length - 1]];
  if (!c || c.star) return null;
  if (c.arm != null) return cells[spec.star] ?? null;
  let prev = path[path.length - 2] ?? from, cur = c;
  const seen = new Set([prev, c.id]);
  for (let n = 0; n < cells.length; n++) {
    const id = exits(cells, cur.id, prev).find((x) => !seen.has(x) && cells[x].arm == null && !cells[x].star);
    if (id == null) return null;
    seen.add(id); prev = cur.id; cur = cells[id];
    if (cur.kind === 'station') return cur;
  }
  return null;
}
/** ¿Se leen igual dos destinos? (mismo nombre y mismo tipo de casilla). */
const sameLabel = (a, b) => a.kind === b.kind && (a.arm != null) === (b.arm != null) && (a.star || cellName(a) === cellName(b));
/** Hacia qué lado del mapa queda B visto desde A, en cristiano. `fine`: con ocho lados en vez de cuatro. */
function sideOf(A, B, fine = false) {
  const a = Math.atan2(B.y - A.y, B.x - A.x) / Math.PI * 180, at = (n) => ((Math.round(a / (360 / n)) % n) + n) % n;
  return fine ? ['a la derecha', 'abajo a la derecha', 'abajo', 'abajo a la izquierda', 'a la izquierda', 'arriba a la izquierda', 'arriba', 'arriba a la derecha'][at(8)] : ['a la derecha', 'abajo', 'a la izquierda', 'arriba'][at(4)];
}
/**
 * Lo que distingue a los destinos que se llaman igual, para que no haya dos botones con el mismo texto. Prueba por
 * orden: hacia qué estación se va («hacia Cronos»), en qué parte del mapa cae (el `zone` de la casilla: «órbita
 * grande»), por dónde se pasa (el `zone` de las casillas del camino: «por el puente») y a qué lado queda de la ficha.
 * @returns {Object<number, string>}  id del destino → texto en minúscula; los que no tienen gemelo no salen
 */
export function twinHints(spec, from, options) {
  const { cells } = spec, out = {}, here = cells[from];
  const left = options.filter((o) => options.some((x) => x !== o && sameLabel(cells[o.id], cells[x.id])));
  const via = (o) => { const z = o.path.slice(0, -1).map((id) => cells[id]).find((c) => c.via); return z ? z.via : null; };
  const tries = [
    (o) => { const t = heading(spec, from, o.path); return t?.star ? 'hacia la Gran Estrella' : t ? `hacia ${shortName(t.pack)}` : null; },
    (o) => cells[o.id].zone ?? null, via, (o) => sideOf(here, cells[o.id]), (o) => sideOf(here, cells[o.id], true),
  ];
  while (left.length) {
    const group = left.filter((x) => sameLabel(cells[left[0].id], cells[x.id])), good = tries.find((t) => { const v = group.map(t); return v.every(Boolean) && new Set(v).size === v.length; });
    for (const o of group) { out[o.id] = (good ?? ((x) => `${sideOf(here, cells[x.id], true)}, ${x.path.length === 1 ? 'pegada a ti' : 'un poco más lejos'}`))(o); left.splice(left.indexOf(o), 1); }
  }
  return out;
}

// ═════════════════════════ Ayudas para quien hace un mapa: lo que todos los mapas hacen igual ═════════════════════════
/** Copia de las casillas de un layout: spec() reparte sobre ella, y así el mismo layout sirve para muchas partidas. */
export const cloneCells = (cells) => cells.map((c) => ({ ...c, next: [...c.next] }));
/**
 * Reparte los planetas por las casillas normales (kind 'planet'): todos salen parecido y ninguna repite el de una vecina.
 * @param {number} offset  por qué planeta se empieza (cada mapa, el suyo)
 */
export function dealPlanets(cells, packs, offset = 2) {
  let n = 0;
  for (const c of cells) {
    if (c.kind !== 'planet') continue;
    const near = [...c.next, ...cells.filter((x) => x.next.includes(c.id)).map((x) => x.id)].map((id) => cells[id]?.pack?.id);
    let p = packs[(n * (packs.length === 4 ? 3 : 5) + offset) % packs.length];
    for (let t = 0; t < packs.length && near.includes(p.id); t++) p = packs[(packs.indexOf(p) + 1) % packs.length];
    c.pack = p; n++;
  }
}
/**
 * Una curva medida, para repartir casillas por ella: `fn(u)` da el punto [x, y] en u = 0…1 y se toman `n` muestras.
 * @returns {{ S:Array<[number,number,number]>, len:number, at(s:number):[number,number] }}
 *   S: las muestras, con su distancia recorrida · len: el largo · at(s): el punto a distancia s (da la vuelta: vale para curvas cerradas)
 */
export function sampleCurve(fn, n = 960) {
  const S = []; let len = 0;
  for (let i = 0; i <= n; i++) { const p = fn(i / n); if (i) len += Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]); S.push([p[0], p[1], len]); }
  const at = (s) => {
    s = ((s % len) + len) % len;
    let lo = 0, hi = n;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m][2] <= s) lo = m; else hi = m; }
    const a = S[lo], b = S[hi], q = (s - a[2]) / Math.max(1e-6, b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
  };
  return { S, len, at };
}
/**
 * Dónde va la cinta con el nombre de una estación: pegada a su planeta, en el punto de su borde que menos pise las
 * casillas, las otras cintas, la bandeja del dado, la cara del planeta y el borde del mapa (gana debajo si empatan).
 * @param {object} L  el spec a medio hacer (con cells, stations, tray, k, W y H)   @param {object} st  la estación, ya con `planet`
 * @param {{ more?:Function, radius?:Function, weight?:number, margin?:number, extra?:Function }} o   lo propio de cada mapa
 *   more({ R0, w, h, dy }): sitios de más, [dx, dy] desde el centro del planeta · radius(c): lo que ocupa cada casilla (por defecto, su radio)
 *   weight: lo que cuesta pisar una casilla · margin: aire que se deja con el borde · extra(caja): coste de más (carteles, cúpulas de fichas…)
 */
export function labelSpot(L, st, { more = null, radius = (c) => c.r + 2, weight = 1.6, margin = 10, extra = null } = {}) {
  const { x: px, y: py, size } = st.planet, k = L.k, fs = 27 * k, R0 = bodyR(st.pack, size), { w, h: hh, tail } = ribbonSize(shortName(st.pack), fs, true);
  const dy = size * 0.3 + 4 * k, face = boxAt(px, py + R0 * 0.1, R0 * 1.05, R0 * 0.62), side = R0 * 0.5 + w * 0.34;
  const spots = [[0, dy], [-R0 * 0.6, dy], [R0 * 0.6, dy], [0, -dy], [-R0 * 0.6, -dy], [R0 * 0.6, -dy], [-side, R0 * 0.66], [side, R0 * 0.66], [-R0 * 1.1, dy], [R0 * 1.1, dy], ...(more?.({ R0, w, h: hh, dy, side }) ?? [])];
  let best = null;
  for (const [n, [ox, oy]] of spots.entries()) {
    const x = px + ox, y = py + oy, b = boxAt(x, y, w + tail * 2, hh + 10);
    let cost = n * 0.6 + outside(b, L, margin) * 30 + boxHit(b, face) * 0.02 + (extra?.(b) ?? 0);
    for (const c of L.cells) cost += circleHit(b, c.x, c.y, radius(c)) * (c === st ? 3 : weight);
    cost += circleHit(b, L.tray.x, L.tray.y, L.tray.r + 6 * k) * 2;
    for (const o of L.stations) if (o !== st) { if (o.label) cost += boxHit(b, o.label.box) * 0.05; cost += circleHit(b, o.planet.x, o.planet.y, bodyR(o.pack, o.planet.size)) * 1.2; }
    if (!best || cost < best.cost) best = { x, y, fs, cost, box: boxAt(x, y, w + tail * 2, hh) };
  }
  return best;
}
/** Coloca un punto pensado para el mapa apaisado (1500×1080) en el mapa `L`; solo para mapas que, de pie, son el mismo transpuesto. */
export const placeOn = (L, x, y) => (L.vertical ? [y * L.W / 1080, x] : [x, y]);
/** Lo que ocupa una ficha puesta en una casilla (la cúpula, por encima de su centro): para no poner detrás la cara de un planeta ni un cartel. */
export const tokenBox = (c, k = 1) => ({ x0: c.x - 47 * k, y0: c.y - 108 * k, x1: c.x + 47 * k, y1: c.y });

/** Una casilla normal y una tirada con las que se pasa de largo por una estación (sin que ninguna quede justa), para enseñar la parada. */
function passing(spec) {
  for (const d of [4, 5, 3, 6, 2]) for (const c of spec.cells) {
    if (c.kind !== 'planet' || c.arm != null) continue;
    const opts = reachable(spec, c.id, d, { emblems: [], stops: true });
    if (opts.filter((o) => o.stop).length === 1 && opts.every((o) => o.stop || !o.emblem)) return [c.id, d];
  }
  return null;
}
/**
 * Casillas de muestra de un mapa, para la página de desarrollo, las capturas y las pruebas automáticas. Lo que el mapa
 * no dé en `spec.samples` se deduce de sus casillas.
 * @returns {{ mid:number[], ask:number, worm:[number,number]|null, comet:[number,number]|null, lumi:[number,number]|null, stop:[number,number]|null }}
 *   mid: dónde está cada uno de los seis jugadores «a media partida» (dos comparten casilla) · ask: una casilla normal
 *   worm, comet, lumi: [desde, hasta], a UN paso: desde `desde`, con un 1, se cae en esa casilla especial
 *   stop: [desde, tirada]: sin emblemas, con esa tirada se pasa por una estación y se puede parar en ella
 */
export function sampleSpots(spec) {
  const cells = spec.cells, road = cells.filter((c) => !c.star && c.arm == null), given = spec.samples ?? {};
  const step = (kind) => { const c = cells.find((x) => x.kind === kind); const from = c?.next.find((id) => !cells[id].star && cells[id].arm == null); return from == null ? null : [from, c.id]; };
  const at = (u) => road[Math.floor(u * road.length) % road.length].id;
  return {
    mid: given.mid ?? [0.02, 0.12, 0.42, 0.12, 0.6, 0.82].map(at),
    ask: given.ask ?? (road.find((c) => c.kind === 'planet' && c.id !== spec.start) ?? road[0]).id,
    worm: given.worm ?? step('worm'), comet: given.comet ?? step('comet'), lumi: given.lumi ?? step('lumi'),
    stop: given.stop ?? passing(spec),
  };
}

/**
 * Comprueba que el `spec` de un mapa cumple el contrato de datos (docs/TABLERO-MAPAS.md). Es pura: vale en el navegador,
 * en Node. La usan /dev/tablero-mapas.html y las pruebas.
 * @returns {string[]}  los fallos encontrados, en cristiano; vacío si todo está bien
 */
export function checkSpec(spec) {
  const bad = [], say = (msg) => { if (bad.length < 40) bad.push(msg); };
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  if (!spec || !Array.isArray(spec.cells)) return ['No hay lista de casillas (cells).'];
  const { cells, packs = [] } = spec, ok = (id) => Number.isInteger(id) && id >= 0 && id < cells.length;
  if (typeof spec.mapa !== 'string') say('Falta `mapa` (lo pone boardLayout: no lo quites al copiar el layout).');
  for (const key of ['W', 'H', 'cx', 'cy', 'k']) if (!num(spec[key])) say(`Falta ${key} o no es un número.`);
  const [w, hh] = spec.vertical ? [1040, 1500] : [1500, 1080];
  if (spec.W !== w || spec.H !== hh) say(`El lienzo ${spec.vertical ? 'de pie' : 'apaisado'} tiene que medir ${w}×${hh} (mide ${spec.W}×${spec.H}): la pantalla y las piezas comunes cuentan con ese tamaño.`);
  if (!num(spec.r?.cell)) say('Falta r.cell (radio de una casilla normal).');
  if (!(num(spec.tray?.x) && num(spec.tray?.y) && num(spec.tray?.r))) say('Falta tray { x, y, r } (dónde descansa el dado).');
  else if (spec.tray.x - spec.tray.r < 0 || spec.tray.y - spec.tray.r < 0 || spec.tray.x + spec.tray.r > spec.W || spec.tray.y + spec.tray.r > spec.H) say('La bandeja del dado se sale del mapa.');
  if (![3, 4, 6].includes(packs.length)) say(`La partida tiene ${packs.length} planetas (tienen que ser 3, 4 o 6).`);
  const ids = new Set(packs.map((p) => p.id));
  cells.forEach((c, i) => {
    if (c.id !== i) say(`La casilla ${i} tiene id ${c.id}: el id es la posición en la lista.`);
    if (!num(c.x) || !num(c.y) || !num(c.r) || c.r <= 0) say(`La casilla ${i} no tiene x, y o r.`);
    else if (c.x < 0 || c.y < 0 || c.x > spec.W || c.y > spec.H) say(`La casilla ${i} está fuera del mapa.`);
    if (!CELL_KINDS.includes(c.kind)) say(`La casilla ${i} tiene un tipo desconocido: ${c.kind}.`);
    if ((c.kind === 'planet' || c.kind === 'station') && !ids.has(c.pack?.id)) say(`La casilla ${i} (${c.kind}) no lleva un planeta de la partida.`);
    if (!!c.star !== (c.kind === 'star')) say(`La casilla ${i}: star y kind 'star' van juntos.`);
    if (!Array.isArray(c.next) || !c.next.length) { say(`La casilla ${i} no tiene enlaces (next).`); return; }
    for (const n of c.next) { if (!ok(n) || n === i) say(`La casilla ${i} enlaza con ${n}, que no vale.`); else if (!cells[n].next?.includes(i) && !c.oneway && !cells[n].oneway) say(`El enlace ${i} → ${n} no tiene vuelta (si es de un solo sentido, márcalo: oneway).`); }
    for (const [p, n] of Object.entries(c.through ?? {})) if (!ok(+p) || !c.next.includes(n) || !(c.next.includes(+p) || cells[+p].next.includes(i))) say(`La casilla ${i}: through ${p} → ${n} no casa con sus enlaces.`);
    if (new Set(c.next).size !== c.next.length) say(`La casilla ${i} repite un enlace.`);
    if (c.kind === 'worm') { const m = cells[c.mate]; if (!m || m.kind !== 'worm' || m.mate !== i || m.pair !== c.pair || c.mate === i) say(`El remolino ${i} no tiene pareja válida (mate y pair).`); if (!WORM_COLORS[c.pair]) say(`El remolino ${i} usa una pareja desconocida: ${c.pair}.`); }
  });
  if (bad.length) return bad;
  const stars = cells.filter((c) => c.star);
  if (stars.length !== 1 || spec.star !== stars[0]?.id) say('Tiene que haber UNA Gran Estrella y `star` ser su id.');
  if (!ok(spec.start) || cells[spec.start].star || cells[spec.start].arm != null) say('`start` (la salida) tiene que ser una casilla del camino.');
  else if (cells[spec.start].kind === 'station') say('La salida no puede ser una estación: nadie puede empezar la partida con un emblema por jugar (turnStart).');
  if (!Array.isArray(spec.gates) || !spec.gates.length) say('Falta `gates`: las casillas donde nace el tramo final.');
  else for (const gid of spec.gates) if (!ok(gid) || cells[gid].arm != null || !cells[gid].next.some((n) => cells[n].arm != null || cells[n].star)) say(`La puerta ${gid} no es una casilla del camino pegada al tramo final.`);
  for (const c of cells) {
    if (c.arm == null && !c.star) for (const n of c.next) if (cells[n].star || (cells[n].arm != null && !spec.gates?.includes(c.id))) say(`La casilla ${c.id} entra al tramo final sin ser una puerta (gates).`);
  }
  // todo el camino se alcanza desde la salida, y la Gran Estrella, cruzando una puerta
  const seen = new Set([spec.start]), todo = [spec.start];
  while (todo.length) for (const n of cells[todo.pop()].next) if (!seen.has(n)) { seen.add(n); todo.push(n); }
  if (seen.size !== cells.length) say(`Hay ${cells.length - seen.size} casillas a las que no se llega desde la salida.`);
  const sts = spec.stations ?? [];
  if (sts.length !== packs.length || new Set(sts.map((c) => c.pack?.id)).size !== packs.length) say('Tiene que haber una estación por planeta de la partida (stations).');
  for (const st of sts) {
    if (cells[st.id]?.kind !== 'station' || cells[st.id].pack?.id !== st.pack?.id) say(`La estación ${st.id} no es una casilla de tipo 'station'.`);
    if (!(num(st.planet?.x) && num(st.planet?.y) && num(st.planet?.size))) say(`La estación ${st.id} no dice dónde va su planeta (planet { x, y, size }).`);
    if (!(num(st.label?.x) && num(st.label?.y) && st.label?.box)) say(`La estación ${st.id} no dice dónde va su rótulo (label { x, y, fs, box }).`);
  }
  if (cells.filter((c) => c.kind === 'station').length !== sts.length) say('Hay casillas de estación que no están en `stations`.');
  for (const p of packs) if (!cells.some((c) => c.kind === 'planet' && c.arm == null && c.pack?.id === p.id)) say(`Ninguna casilla normal pregunta de ${p.name}.`);
  for (const kind of ['comet', 'worm', 'lumi']) if (!cells.some((c) => c.kind === kind)) say(`Al mapa le falta una casilla especial: ${kind}.`);
  // todas las tiradas desde todas las casillas: siempre hay a dónde ir, nadie pasa dos veces por el mismo sitio y los destinos caben en la tarjeta.
  // Basta con los dos extremos: sin ningún emblema (todas las estaciones son paradas: el peor caso, a medias salen esas mismas o menos) y con todos (se abre el tramo final)
  if (!bad.length) for (const emblems of [[], packs.map((p) => p.id)]) for (const c of cells) {
    const all = !!emblems.length;
    if (c.star || (c.arm != null && !all)) continue;
    for (let d = 1; d <= 6; d++) {
      const opts = reachable(spec, c.id, d, { emblems, stops: true }), exact = opts.filter((o) => !o.stop).length, where = `Desde la casilla ${c.id} con un ${d}${all ? ' y todos los emblemas' : ''}`;
      if (!exact) say(`${where} no se puede mover.`);
      if (exact > MAX_EXACT) say(`${where} hay ${exact} destinos de llegada exacta (como mucho, ${MAX_EXACT}).`);
      if (opts.length > MAX_OPTIONS) say(`${where} hay ${opts.length} destinos contando las paradas (como mucho, ${MAX_OPTIONS}).`);
      if (opts.some((o) => new Set([c.id, ...o.path]).size !== o.path.length + 1)) say(`${where} hay un camino que pasa dos veces por la misma casilla.`);
    }
  }
  if (!bad.length) for (const gid of spec.gates) for (let d = 1; d <= 6; d++) if (!reachable(spec, gid, d, { canEnterArms: true }).some((o) => cells[o.id].arm != null || cells[o.id].star)) say(`Con todos los emblemas y un ${d}, desde la puerta ${gid} no se entra al tramo final.`);
  // el dato viaja: nada de funciones dentro
  for (const [key, v] of Object.entries(spec)) if (typeof v === 'function') say(`\`${key}\` es una función: el layout y el spec son datos (tienen que sobrevivir a JSON).`);
  const sm = sampleSpots(spec);
  for (const key of ['worm', 'comet', 'lumi']) if (sm[key] && !reachable(spec, sm[key][0], 1).some((o) => o.id === sm[key][1])) say(`La muestra «${key}» no está a un paso.`);
  return bad;
}
/**
 * Cuántos destinos da una tirada en este mapa, mirando todas las casillas y las seis caras del dado.
 * @returns {{ exact:number, max:number, all:number, share:number[] }}
 *   exact: lo más que da sin emblemas y sin contar paradas · max: lo mismo contando las paradas (sin ningún emblema, que es
 *   el peor caso) · all: con todos los emblemas · share[n]: qué parte de las tiradas sin emblemas da n destinos (0…1)
 */
export function optionStats(spec) {
  const every = spec.packs.map((p) => p.id);
  const count = (emblems, stops) => spec.cells.filter((c) => !c.star && (emblems.length || c.arm == null)).flatMap((c) => [1, 2, 3, 4, 5, 6].map((d) => reachable(spec, c.id, d, { emblems, stops: true }).filter((o) => stops || !o.stop).length));
  const none = count([], true), share = Array(MAX_OPTIONS + 1).fill(0);
  for (const n of none) share[n] = (share[n] ?? 0) + 1 / none.length;
  return { exact: Math.max(...count([], false)), max: Math.max(...none), all: Math.max(...count(every, true)), share };
}
