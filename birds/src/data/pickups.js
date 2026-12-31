// OBJETOS OCULTOS en los escenarios (3.0). Dueño: agente "pickups". Contrato: docs/V3_SPEC.md §8.
// Sin dependencias de Phaser (se importa también desde tools/check-levels.mjs).
//
// Tipos de objeto: type → {name, texture, counter (campo de save.exploration que suma), reward por
// defecto, size}. Un nivel los coloca con
//   level.pickups: [{ id:'2-4:llave', type:'key', pos:{x,y}, hiddenBehind?:'tag', mathLock?:{sequence:3},
//                     variant?:'red'|'blue'|'green' (gemas), gold?:true (cofre dorado), reward?:{coins,gems} }]
//  - id ÚNICO en todo el juego (recomendado '<levelId>:<nombre>'): es la clave de save.exploration.objects.
//  - hiddenBehind: no se ve ni se puede coger hasta destruir TODOS los bloques con ese tag.
//  - mathLock: candado matemático; se abre con `sequence` aciertos SEGUIDOS (un fallo solo resta 1;
//    con strict:true vuelve a 0). collect:'auto'|'touch' (por defecto: cofres 'auto', resto 'touch').
//  - Se recoge cuando un pájaro lo toca. Lo recogido se guarda AL MOMENTO (no se pierde si se pierde el nivel).
// Campos 3.0 del agente "pickups" (todos opcionales):
//  - name / hint: nombre propio y pista escrita del objeto (Álbum → Descubrimientos y pistas desbloqueables).
//  - Cofres: gold:true (dorado) · legendary:true (cofre legendario: premio grande + cosmético al azar) ·
//    key:true (cerradura: gasta una llave de save.exploration.keys; sin llave se queda cerrado y avisa) ·
//    contains:[{type, variant?}] (objetos que salen del cofre además de las monedas/gemas de reward).
//  - mathLock: {sequence:n, strict?, collect?, ui?:true}. El candado se abre de DOS maneras:
//      a) con el panel "Candado matemático" (ui/pickups/LockChallenge.js): se abre al TOCAR el candado mientras
//         se apunta, o solo cuando un pájaro golpea el objeto cerrado. Hay que acertar n multiplicaciones
//         SEGUIDAS; un fallo enseña la explicación visual y la secuencia vuelve a empezar (sin más castigo:
//         no cuenta como error del nivel y se puede reintentar todas las veces que se quiera);
//      b) con las preguntas normales de cada disparo (un fallo resta 1; strict:true → vuelve a 0).
//    ui:false desactiva el panel (solo la vía b).

// ARTE: las gemas usan su clave propia (INTEGRACIÓN 3.0: se corrigió el recorte de la hoja de objetos, que
// las había dejado desplazadas). La hoja no trae mapa del tesoro: se dibuja por código ('obj_map_scroll',
// core/procedural/v3pickups.js). Esta tabla es el único sitio donde se resuelven esas texturas.
export const PICKUP_ART = {
  gem_red: 'obj_gem_red',
  gem_blue: 'obj_gem_blue',
  gem_green: 'obj_gem_green',
  map: 'obj_map_scroll',
};

export const PICKUP_TYPES = {
  key: { name: 'Llave', article: 'una llave', plural: 'llaves', texture: 'obj_key', counter: 'keys', size: 70, reward: {}, about: 'Abre los cofres con cerradura. Con 3 llaves se forja un cofre legendario en el Álbum.' },
  chest: {
    name: 'Cofre',
    article: 'un cofre',
    plural: 'cofres',
    texture: 'obj_chest_wood',
    openTexture: 'obj_chest_open',
    goldTexture: 'obj_chest_gold',
    counter: 'chests',
    size: 92,
    reward: { coins: 30 },
    goldReward: { coins: 60, gems: 2 },
    legendaryReward: { coins: 150, gems: 6 },
    about: 'Guarda monedas, gemas y a veces otros objetos. Algunos tienen candado matemático o cerradura.',
  },
  gem: {
    name: 'Gema de colección',
    article: 'una gema de colección',
    plural: 'gemas de colección',
    texture: PICKUP_ART.gem_red,
    variants: { red: PICKUP_ART.gem_red, blue: PICKUP_ART.gem_blue, green: PICKUP_ART.gem_green },
    variantNames: { red: 'Gema roja', blue: 'Gema azul', green: 'Gema verde' },
    counter: 'gemstones',
    size: 62,
    reward: {},
    about: 'Hay rojas, azules y verdes. Cada trío completo (una de cada color) es un juego de gemas.',
  },
  map: { name: 'Mapa del tesoro', article: 'un mapa del tesoro', plural: 'mapas del tesoro', texture: PICKUP_ART.map, counter: 'maps', size: 76, reward: {}, about: 'Cada mapa revela gratis una pista sobre un secreto que aún no has encontrado.' },
  relic: { name: 'Reliquia', article: 'una reliquia', plural: 'reliquias', texture: 'obj_relic', counter: 'relics', size: 76, reward: { gems: 2 }, about: 'Estatuillas antiguas de los primeros pájaros. Valen gemas y desbloquean recompensas.' },
  goldStar: { name: 'Estrella dorada', article: 'una estrella dorada', plural: 'estrellas doradas', texture: 'obj_goldstar', counter: 'goldStars', size: 72, reward: { coins: 15 }, about: 'Estrellas extra escondidas. Desbloquean fondos alternativos.' },
  fragment: { name: 'Fragmento del artefacto', article: 'un fragmento del artefacto', plural: 'fragmentos del artefacto', texture: 'obj_fragment', counter: 'fragments', size: 70, reward: {}, about: 'Un trozo del Sello del Fénix. Reúne los 8 para despertar al pájaro secreto.' },
};

export const PICKUP_TYPE_IDS = Object.keys(PICKUP_TYPES);

/** Fragmentos necesarios para completar el artefacto legendario (obj_artifact) */
export const ARTIFACT_FRAGMENTS = 8;

export function getPickupType(type) {
  return PICKUP_TYPES[type] || null;
}

/** Textura de una entrada de nivel (variante de gema, cofre dorado…) */
export function pickupTexture(entry) {
  const t = PICKUP_TYPES[entry.type];
  if (!t) return 'icon_secret';
  if (entry.texture) return entry.texture;
  if (entry.type === 'gem' && t.variants[entry.variant]) return t.variants[entry.variant];
  if (entry.type === 'chest' && (entry.gold || entry.legendary)) return t.goldTexture;
  return t.texture;
}

/** id efectivo de una entrada (el suyo o '<levelId>#<índice>') */
export function pickupId(entry, levelId, index) {
  return entry.id || `${levelId}#${index}`;
}

/** Nombre visible de una entrada ('Gema azul', 'Cofre dorado', el suyo propio…) */
export function pickupName(entry) {
  const t = PICKUP_TYPES[entry.type];
  if (!t) return 'Objeto';
  if (entry.name) return entry.name;
  if (entry.type === 'gem') return t.variantNames[entry.variant] || t.variantNames.red;
  if (entry.type === 'chest') return entry.legendary ? 'Cofre legendario' : entry.gold ? 'Cofre dorado' : 'Cofre de madera';
  return t.name;
}

/** Premio efectivo de una entrada (el del tipo + el suyo). Los cofres dorados y legendarios dan más. */
export function pickupReward(entry) {
  const t = PICKUP_TYPES[entry.type];
  if (!t) return {};
  const base = entry.type === 'chest' ? (entry.legendary ? t.legendaryReward : entry.gold ? t.goldReward : t.reward) : t.reward;
  return { ...(base || {}), ...(entry.reward || {}) };
}

export default PICKUP_TYPES;
