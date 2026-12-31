// MAPA DE AVENTURA 3.0 — datos (dueño: agente "map"). Sin dependencias de Phaser.
//
// El mapa (scenes/WorldMapScene.js) se puebla SOLO a partir de:
//   - data/worlds.js                 los mundos (camino principal)
//   - data/levels/secret/*           los niveles secretos de cada mundo → un PUNTO SECRETO por nivel
//   - este archivo                   qué aspecto tiene cada punto, dónde cae, qué atajos hay y el decorado
//
// PUNTO SECRETO: cada nivel secreto 'W-Sn' ocupa una casilla alrededor de su mundo. Su `kind` decide el
// dibujo y la ANIMACIÓN de descubrimiento:
//   mountain  la montaña (map_mountain) tiembla y se abre (map_mountain_open)
//   island    una nube se despeja y la isla sale del mar
//   portal    el anillo de piedra se enciende
//   cave      las rocas se apartan y salen luciérnagas
//   castle    el banco de nubes se abre y aparece el castillo
//   door      una llave vuela hasta la puerta, salta el candado y se abre
//   stairs    el suelo se agrieta y aparece la escalera
// Por defecto el tipo sale de WORLD_SECRET_KINDS[mundo][n-1] (y, si hay más secretos que tipos, se
// repite la lista). Para un nivel concreto se puede forzar con MAP_SECRET_OVERRIDES['3-S2'] = {kind, slot}
// o con un campo `map: {kind, slot}` en el propio nivel secreto.
//
// ATAJO (MAP_ROUTES): ruta secundaria que une dos mundos. Aparece (con su animación) al cumplir `unlock`
// y sirve para viajar de un toque de un mundo al otro. Condiciones (MapProgress.routeProgress):
//   {type:'secretsFound', n, world?}   niveles secretos descubiertos (en total o en ese mundo)
//   {type:'secretsDone', n, world?}    niveles secretos superados
//   {type:'pathsFound', n}             caminos alternativos encontrados DENTRO de los niveles (exploration.routes)
//   {type:'worldDone', world}          mundo completado
//   {type:'fragments', n}              fragmentos del artefacto
//   {any:[…]} · {all:[…]}

/** Medidas del mapa (px de juego, 1600×900) */
export const MAP_LAYOUT = {
  step: 640, //       separación entre mundos
  startX: 430, //     x del mundo 1
  baseY: 478, //      centro vertical de las tarjetas de mundo
  wave: 22, //        zigzag vertical del camino principal
  cardW: 300,
  cardH: 194,
  bandUp: 262, //     franja de secretos sobre los mundos
  bandDown: 736, //   franja de secretos bajo los mundos
  nodeSize: 124, //   lado mayor del dibujo de un punto secreto
  slotDx: 170, //     casillas a los lados de cada mundo
  laneTop: [132, 148], //    alturas de los atajos que van por arriba
  laneBottom: [872, 888], // …y por abajo
};

export const SECRET_KINDS = {
  mountain: { texture: 'map_mountain', open: 'map_mountain_open', label: 'Montaña secreta', verb: '¡La montaña se ha abierto!' },
  island: { texture: 'map_island', label: 'Isla oculta', verb: '¡Ha aparecido una isla!' },
  portal: { texture: 'map_portal', label: 'Portal', verb: '¡El portal se ha encendido!' },
  cave: { texture: 'map_cave', label: 'Cueva secreta', verb: '¡Has encontrado una cueva!' },
  castle: { texture: 'map_castle', label: 'Castillo escondido', verb: '¡Un castillo entre las nubes!' },
  door: { texture: 'map_door', label: 'Puerta misteriosa', verb: '¡La puerta se ha abierto!' },
  stairs: { texture: 'map_stairs', label: 'Pasadizo', verb: '¡Un pasadizo bajo tierra!' },
};

/** Tipo de punto secreto por mundo y orden (S1, S2, S3…) */
export const WORLD_SECRET_KINDS = {
  1: ['cave', 'door', 'island'],
  2: ['stairs', 'portal', 'mountain'],
  3: ['mountain', 'cave', 'castle'],
  4: ['castle', 'door', 'portal'],
  5: ['mountain', 'stairs', 'cave'],
  6: ['island', 'cave', 'portal'],
  7: ['door', 'castle', 'portal'],
  8: ['portal', 'island', 'mountain'],
};

/** Ajustes por nivel secreto: { '3-S2': { kind: 'castle', slot: 'U-' } }  (slot: ver SLOT_ORDER) */
export const MAP_SECRET_OVERRIDES = {};

/**
 * Casillas alrededor de un mundo, por orden de preferencia. U = franja de arriba, D = de abajo;
 * '-' izquierda, '+' derecha, '<' y '>' = a medio camino del mundo vecino.
 * Los mundos impares empiezan por arriba y los pares por abajo (el mapa queda en zigzag).
 */
export const SLOT_ORDER = {
  odd: ['U-', 'U+', 'D+', 'D-', 'U>', 'D>', 'U<', 'D<'],
  even: ['D-', 'D+', 'U+', 'U-', 'D>', 'U>', 'D<', 'U<'],
};

/** Atajos entre mundos. `lane`: por dónde va la línea ('top' | 'bottom'). */
export const MAP_ROUTES = [
  {
    id: 'boat',
    name: 'La ruta del barquero',
    texture: 'map_boat',
    from: 1,
    to: 3,
    lane: 'bottom',
    unlock: { any: [{ type: 'secretsFound', n: 1 }, { type: 'pathsFound', n: 1 }] },
    text: 'Un barquero amigo te lleva por el río entre el Bosque y las Montañas.',
  },
  {
    id: 'lighthouse',
    name: 'El faro de los exploradores',
    texture: 'map_lighthouse',
    from: 2,
    to: 6,
    lane: 'top',
    unlock: { any: [{ type: 'secretsDone', n: 2 }, { type: 'pathsFound', n: 3 }] },
    text: 'La luz del faro guía a los barcos desde el Desierto hasta la Isla.',
  },
  {
    id: 'bridge',
    name: 'El puente colgante',
    texture: 'map_bridge',
    from: 3,
    to: 5,
    lane: 'top',
    unlock: { any: [{ type: 'secretsFound', n: 4 }, { type: 'pathsFound', n: 5 }] },
    text: 'Un puente de cuerdas cruza de las Montañas al Volcán.',
  },
  {
    id: 'passage',
    name: 'El pasadizo del reino',
    texture: 'map_stairs',
    from: 4,
    to: 7,
    lane: 'bottom',
    unlock: { any: [{ type: 'secretsDone', n: 6 }, { type: 'secretsFound', n: 9 }] },
    text: 'Una escalera bajo el castillo sale justo al Reino de las Sombras.',
  },
  {
    id: 'stargate',
    name: 'El portal de las estrellas',
    texture: 'map_portal',
    from: 5,
    to: 8,
    lane: 'bottom',
    unlock: { any: [{ type: 'secretsDone', n: 10 }, { type: 'fragments', n: 4 }, { type: 'secretsFound', n: 14 }] },
    text: 'Un portal antiguo une el Volcán con la Galaxia.',
  },
];

/** Decorado junto a la isla de cada mundo: [clave, dx, dy, tamaño] respecto al centro de la tarjeta */
export const WORLD_DECOR = {
  1: [['prop_tree', -196, 96, 104], ['prop_mushroom', 190, 112, 60]],
  2: [['prop_cactus', -192, 100, 92], ['prop_column', 194, 96, 88]],
  3: [['prop_snowpine', -194, 98, 100], ['prop_icecrystal', 192, 104, 78]],
  4: [['prop_watchtower', -192, 92, 108], ['prop_signpost', 190, 108, 70]],
  5: [['prop_lavarock', -196, 106, 86], ['prop_minecart', 192, 108, 74]],
  6: [['prop_palm', -194, 96, 106], ['prop_coinpile', 190, 114, 62]],
  7: [['prop_lanterntree', -194, 96, 104], ['prop_gravestone', 190, 110, 66]],
  8: [['prop_antenna', -192, 94, 100], ['prop_alienplant', 190, 106, 78]],
};

/** Decorado grande para las casillas que quedan libres (da vida al mapa y disimula dónde hay secretos) */
export const SLOT_DECOR = {
  1: ['prop_tree', 'map_mountain', 'prop_waterfallrock'],
  2: ['prop_cactus', 'prop_arch', 'map_mountain'],
  3: ['map_mountain', 'prop_snowpine', 'prop_icecrystal'],
  4: ['prop_watchtower', 'map_mountain', 'prop_tree'],
  5: ['map_mountain', 'prop_lavarock', 'prop_campfire'],
  6: ['prop_palm', 'prop_floatrock', 'map_mountain'],
  7: ['prop_swamptree', 'prop_gravestone', 'map_mountain'],
  8: ['prop_floatrock', 'prop_alienplant', 'prop_antenna'],
};

/** Tipo de punto secreto de un nivel (nivel secreto + su orden dentro del mundo, empezando en 0) */
export function secretKind(level, index = 0) {
  const ov = (level && (MAP_SECRET_OVERRIDES[level.id] || level.map)) || null;
  if (ov && SECRET_KINDS[ov.kind]) return ov.kind;
  const list = WORLD_SECRET_KINDS[Number(level && level.world)] || WORLD_SECRET_KINDS[1];
  return list[index % list.length];
}

/** Casilla forzada de un nivel secreto (o null) */
export function secretSlot(level) {
  const ov = (level && (MAP_SECRET_OVERRIDES[level.id] || level.map)) || null;
  return ov && typeof ov.slot === 'string' ? ov.slot : null;
}

/** Posición de una casilla ('U-', 'D>', …) respecto a un mundo cuyo centro está en x */
export function slotPos(worldX, slot, L = MAP_LAYOUT) {
  const y = slot[0] === 'U' ? L.bandUp : L.bandDown;
  const s = slot[1];
  const dx = s === '-' ? -L.slotDx : s === '+' ? L.slotDx : s === '>' ? L.step / 2 : -L.step / 2;
  return { x: worldX + dx, y };
}

/** Clave única de una casilla en el mapa (las casillas '<' y '>' de mundos vecinos coinciden) */
export function slotKey(worldIndex, slot) {
  const s = slot[1];
  if (s === '>') return `${slot[0]}h${worldIndex}`;
  if (s === '<') return `${slot[0]}h${worldIndex - 1}`;
  return `${slot[0]}${worldIndex}${s}`;
}

export function getRoute(id) {
  return MAP_ROUTES.find((r) => r.id === id) || null;
}

export default { MAP_LAYOUT, SECRET_KINDS, WORLD_SECRET_KINDS, MAP_SECRET_OVERRIDES, SLOT_ORDER, MAP_ROUTES, WORLD_DECOR, SLOT_DECOR };
