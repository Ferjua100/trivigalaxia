// Catálogo de pájaros. radius en px de mundo; density/restitution para Matter.
// unlock: {type:'start'|'world'|'level'|'shop'|'worldComplete'|'artifact', value, price?, gems?}
// Regla: un pájaro siempre está desbloqueado antes del primer nivel de campaña que lo usa.
//  - 'level': al superar ese nivel (GameScene). 'world': al abrirse ese mundo (Progression).
//  - price: además se puede comprar antes en la Tienda (data/shop.js).
//
// EXPANSIÓN 2.0 — cinco pájaros nuevos (habilidades en entities/abilities/expansion.js,
// dibujos de respaldo en core/procedural/birds2.js, sonidos en audio/birds2.js):
//   Escarcha (ice)      → se consigue al COMPLETAR el mundo 2 (superar 2-10)  o antes con 40 gemas
//   Chispa   (electric) → al completar el mundo 3 (3-10)                       o antes con 50 gemas
//   Sombra   (ninja)    → al completar el mundo 4 (4-10)                       o antes con 60 gemas
//   Órbita   (gravity)  → al completar el mundo 5 (5-10)                       o antes con 70 gemas
//   Cometa   (meteor)   → al completar el mundo 6 (6-10)                       o antes con 80 gemas
//  - unlock: {type:'worldComplete', value:N, gems:X}: "mundo N completado" = su último nivel NO
//    opcional superado (ui/MapProgress.isWorldComplete). Lo concede syncBirdUnlocks() de
//    entities/Bird.js (al terminar un nivel y al arrancar, también para guardados antiguos).
//    `gems` = precio alternativo en la Tienda (el agente de la tienda lo lee de aquí).
//  - Aparecen en los niveles de los mundos 7 y 8, en los desafíos y en el modo libre/entrenamiento
//    (el entrenamiento usa los pájaros desbloqueados).
//  - Campos extra de los pájaros nuevos (opcionales, los v1 no los tienen → comportamiento v1 idéntico):
//      abilityDesc  texto corto de la habilidad para la Colección/Tienda
//      tip          consejo de uso para niños
//      fx           color principal de los efectos (VFX) de la habilidad
//      anim         animaciones propias (parpadeo, gesto en espera, efecto al lanzar): 'ice'|'electric'|…
//      gravityScale escala de gravedad del pájaro (Cometa pesa más: vuela menos; la trayectoria lo respeta)
//      expansion    true (pájaro de la 2.0)
// Equilibrio: ninguno es "el mejor siempre" — cada uno brilla en un tipo de fortaleza:
//   Escarcha prepara estructuras (golpe directo débil), Chispa elimina enemigos sueltos y metal (empuja poco),
//   Sombra corta madera/cristal (pequeño, rebota en piedra/metal), Órbita derrumba torres ligeras (no
//   mueve piedra/metal), Cometa es el más fuerte pero pesado y de poco alcance (cae en vertical).

export const BIRDS = [
  {
    id: 'red',
    name: 'Rojo',
    texture: 'bird_red',
    radius: 27,
    density: 0.0055,
    restitution: 0.32,
    ability: 'none',
    abilityName: 'Equilibrado',
    description: 'El valiente del grupo. Fuerte y fiable: ¡nunca falla en un buen tiro!',
    stats: { power: 3, speed: 3, special: 1 },
    unlock: { type: 'start', value: null },
    color: 0xe53935,
    trailColor: 0xffffff,
  },
  {
    id: 'yellow',
    name: 'Rayo',
    texture: 'bird_yellow',
    radius: 25,
    density: 0.005,
    restitution: 0.25,
    ability: 'speed',
    abilityName: 'Turbo',
    description: 'Toca la pantalla en el aire y saldrá disparado como un rayo, ¡atravesando madera y cristal!',
    stats: { power: 2, speed: 5, special: 4 },
    unlock: { type: 'level', value: '1-2' }, // aparece por primera vez en el nivel 1-3
    color: 0xfdd835,
    trailColor: 0xfff59d,
  },
  {
    id: 'blue',
    name: 'Trío',
    texture: 'bird_blue',
    radius: 20,
    density: 0.0055,
    restitution: 0.3,
    ability: 'split',
    abilityName: 'Triple',
    description: 'Toca en el aire y se convierte en tres pájaros. ¡Ideal para romper cristal!',
    stats: { power: 2, speed: 3, special: 4 },
    unlock: { type: 'world', value: 2 },
    color: 0x42a5f5,
    trailColor: 0xbbdefb,
  },
  {
    id: 'black',
    name: 'Bum',
    texture: 'bird_black',
    radius: 30,
    density: 0.007,
    restitution: 0.2,
    ability: 'explode',
    abilityName: 'Explosión',
    description: 'Toca en el aire o espera tras chocar: ¡BUM! Una gran explosión que lo derriba todo.',
    stats: { power: 5, speed: 2, special: 5 },
    unlock: { type: 'world', value: 3 },
    color: 0x37474f,
    trailColor: 0xffab40,
  },
  {
    id: 'green',
    name: 'Giro',
    texture: 'bird_green',
    radius: 26,
    density: 0.0055,
    restitution: 0.3,
    ability: 'boomerang',
    abilityName: 'Bumerán',
    description: 'Toca en el aire y dará media vuelta como un bumerán. ¡Ataca por detrás!',
    stats: { power: 3, speed: 3, special: 4 },
    unlock: { type: 'world', value: 4 },
    color: 0x66bb6a,
    trailColor: 0xc8e6c9,
  },
  {
    id: 'gold',
    name: 'Áureo',
    texture: 'bird_gold',
    radius: 28,
    density: 0.0065,
    restitution: 0.3,
    ability: 'legendary',
    abilityName: 'Onda legendaria',
    description: 'El pájaro legendario. Hace el doble de daño y al tocar lanza una onda de choque dorada.',
    stats: { power: 5, speed: 4, special: 5 },
    // gratis al llegar al mundo 6 (sus niveles lo usan) o antes en la Tienda por 500 monedas
    unlock: { type: 'world', value: 6, price: 500 },
    color: 0xffb300,
    trailColor: 0xffe082,
  },

  // ------------------------------------------------------------------ EXPANSIÓN 2.0
  {
    id: 'ice',
    name: 'Escarcha',
    texture: 'bird_ice',
    radius: 25,
    density: 0.0048,
    restitution: 0.25,
    ability: 'freeze',
    abilityName: 'Congelar',
    abilityDesc: 'Congela los bloques cercanos: se vuelven frágiles y se rompen mucho más fácil.',
    description: 'Una pajarita helada y muy tranquila. Toca en el aire y todo lo que hay cerca se congela: los bloques se vuelven de cristal frágil y los enemigos se quedan quietos. Su golpe es flojito, ¡pero prepara el camino a los demás!',
    tip: 'Úsala primero y lanza después a un pájaro fuerte.',
    stats: { power: 1, speed: 3, special: 5 },
    unlock: { type: 'worldComplete', value: 2, gems: 40 },
    color: 0x4fc3f7,
    trailColor: 0xe1f5fe,
    fx: 0x9fe3ff,
    anim: 'ice',
    expansion: true,
  },
  {
    id: 'electric',
    name: 'Chispa',
    texture: 'bird_electric',
    radius: 23,
    density: 0.0045,
    restitution: 0.35,
    ability: 'electric',
    abilityName: 'Rayo en cadena',
    abilityDesc: 'Lanza un rayo que salta de enemigo en enemigo (hasta 4). ¡El metal recibe el triple!',
    description: 'Siempre está cargada de energía. Toca en el aire y suelta un rayo que salta entre los enemigos y los bloques de metal cercanos. Empuja poquito, pero ¡zas, zas, zas!',
    tip: 'Pasa cerca de varios enemigos o de bloques de metal.',
    stats: { power: 2, speed: 4, special: 4 },
    unlock: { type: 'worldComplete', value: 3, gems: 50 },
    color: 0xffd600,
    trailColor: 0xfff59d,
    fx: 0xfff176,
    anim: 'electric',
    expansion: true,
  },
  {
    id: 'ninja',
    name: 'Sombra',
    texture: 'bird_ninja',
    radius: 20,
    density: 0.006,
    restitution: 0.15,
    ability: 'ninja',
    abilityName: 'Corte veloz',
    abilityDesc: 'Hace un acelerón en línea recta que corta la madera y el cristal. La piedra y el metal lo paran.',
    description: 'Pequeño, rápido y silencioso. Toca en el aire y sale disparado en línea recta, cortando la madera, el cristal y el hielo como si nada. Contra la piedra y el metal… ¡rebota!',
    tip: 'Apunta recto a las torres de madera o de cristal.',
    stats: { power: 3, speed: 5, special: 4 },
    unlock: { type: 'worldComplete', value: 4, gems: 60 },
    color: 0x37474f,
    trailColor: 0xb39ddb,
    fx: 0xb388ff,
    anim: 'ninja',
    expansion: true,
  },
  {
    id: 'gravity',
    name: 'Órbita',
    texture: 'bird_gravity',
    radius: 26,
    density: 0.005,
    restitution: 0.28,
    ability: 'gravity',
    abilityName: 'Agujero de gravedad',
    abilityDesc: 'Se queda flotando y atrae bloques y enemigos durante 2 segundos. Luego… ¡todo se derrumba!',
    description: 'Viene del espacio y tiene su propio planeta. Toca en el aire: flota y crea un remolino que atrae lo que hay cerca. Lo ligero (madera, cristal, hielo) vuela hacia ella; lo pesado apenas se mueve.',
    tip: 'Tócala justo encima de una torre de madera.',
    stats: { power: 2, speed: 3, special: 5 },
    unlock: { type: 'worldComplete', value: 5, gems: 70 },
    color: 0x7e57c2,
    trailColor: 0xd1c4e9,
    fx: 0xb388ff,
    anim: 'gravity',
    expansion: true,
  },
  {
    id: 'meteor',
    name: 'Cometa',
    texture: 'bird_meteor',
    radius: 31,
    density: 0.009,
    restitution: 0.12,
    ability: 'meteor',
    abilityName: 'Lluvia de fuego',
    abilityDesc: 'Cae en picado a toda velocidad y al chocar provoca una gran explosión con onda expansiva.',
    description: 'El más fuerte… y el más pesado: no llega muy lejos. Toca en el aire y caerá en picado como un meteorito. ¡BUM! Una explosión enorme y una onda que lo sacude todo.',
    tip: 'Tócalo justo cuando esté encima del objetivo.',
    stats: { power: 5, speed: 2, special: 5 },
    unlock: { type: 'worldComplete', value: 6, gems: 80 },
    color: 0xff7043,
    trailColor: 0xffab40,
    fx: 0xff9100,
    anim: 'meteor',
    gravityScale: { x: 1, y: 1.3 },
    expansion: true,
  },

  // ------------------------------------------------------------------ ACTUALIZACIÓN 3.0
  // Pájaro SECRETO. No se vende en la Tienda ni se gana por avanzar: solo al completar el Sello del Fénix
  // (8 fragmentos del artefacto; progression/Exploration.js). Habilidad en entities/abilities/v3.js.
  // `secret: true` → en el Álbum sale como silueta misteriosa y no cuenta para "Bandada completa".
  {
    id: 'phoenix',
    name: 'Fénix',
    texture: 'bird_phoenix',
    radius: 27,
    density: 0.0055,
    restitution: 0.3,
    ability: 'phoenix',
    abilityName: 'Renacer',
    abilityDesc: 'Cuando se para tras chocar, arde y renace: sale disparado otra vez, él solo, hacia el enemigo más cercano.',
    description: 'El pájaro legendario del Sello del Fénix, con plumas de todos los colores. Cuando parece que ha terminado… ¡arde y renace de sus cenizas! Vuela una segunda vez hacia el enemigo más cercano y pega aún más fuerte. Si tocas la pantalla en el aire, renace en ese mismo instante.',
    tip: 'Lánzalo cerca de un grupo: el segundo vuelo lo elige él.',
    stats: { power: 4, speed: 4, special: 5 },
    unlock: { type: 'artifact', value: 8 },
    color: 0xff7043,
    trailColor: 0xffd54f,
    fx: 0xff9100,
    anim: 'phoenix',
    cropBottom: 0.07, // la imagen trae una sombra de suelo debajo: se recorta en partida (entities/Bird.js)
    secret: true,
    v3: true,
  },
];

/** Ids de los pájaros de la EXPANSIÓN 2.0 */
export const EXPANSION_BIRD_IDS = ['ice', 'electric', 'ninja', 'gravity', 'meteor'];

export function getBird(id) {
  return BIRDS.find((b) => b.id === id) || BIRDS[0];
}

export default BIRDS;
