// Mundos de la campaña. tables = tablas que se practican; requiredStars = estrellas para desbloquear.
// Desbloqueo (ui/MapProgress.isWorldUnlocked): requiredStars O jefe final del mundo anterior vencido.
// EXPANSIÓN 2.0: mundos 7 y 8. Los mundos 1-6 suman como máximo 180 estrellas (60 niveles × 3).
//   - focusTables: tablas protagonistas (los niveles las usan como foco); mixTables: tablas que pueden
//     aparecer mezcladas en sus niveles (level.tables). maxTable de Ajustes solo limita el 2.º factor y
//     el repaso; las tablas del nivel se preguntan siempre (igual que el mundo 6 de la v1, con 11 y 12).
//   - ground/bg/music: claves de textura y tema (core/groundPalettes 7-8, procedural/world7-8, audio/).

export const WORLDS = [
  {
    id: 1,
    name: 'Bosque de las Tablas',
    bg: 'bg_world1',
    ground: 'ground_world1',
    tables: [1, 2, 3],
    difficulty: 'facil',
    color: 0x5dbb3f,
    music: 'forest',
    requiredStars: 0,
    description: 'Un bosque mágico donde empiezan las aventuras. ¡Tablas del 1, 2 y 3!',
  },
  {
    id: 2,
    name: 'Desierto Matemático',
    bg: 'bg_world2',
    ground: 'ground_world2',
    tables: [4, 5],
    difficulty: 'facil',
    color: 0xf2c46d,
    music: 'desert',
    requiredStars: 15,
    description: 'Dunas, cactus y pirámides de números. ¡Tablas del 4 y del 5!',
  },
  {
    id: 3,
    name: 'Montañas de Cristal',
    bg: 'bg_world3',
    ground: 'ground_world3',
    tables: [6, 7],
    difficulty: 'medio',
    color: 0x9fd8ff,
    music: 'crystal',
    requiredStars: 35,
    description: 'Cumbres heladas y castillos de cristal. ¡Tablas del 6 y del 7!',
  },
  {
    id: 4,
    name: 'Reino de las Multiplicaciones',
    bg: 'bg_world4',
    ground: 'ground_world4',
    tables: [8, 9],
    difficulty: 'medio',
    color: 0xb39ddb,
    music: 'kingdom',
    requiredStars: 60,
    description: 'Castillos, torres y caballeros gremlin. ¡Tablas del 8 y del 9!',
  },
  {
    id: 5,
    name: 'Volcán de los Números',
    bg: 'bg_world5',
    ground: 'ground_world5',
    tables: [6, 7, 8, 9, 10],
    difficulty: 'dificil',
    color: 0xff6a00,
    music: 'volcano',
    requiredStars: 90,
    description: 'Lava, rocas y mucho calor. ¡Mezcla de tablas difíciles!',
  },
  {
    id: 6,
    name: 'Isla de los Grandes Desafíos',
    bg: 'bg_world6',
    ground: 'ground_world6',
    tables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    difficulty: 'dificil',
    color: 0x4fc3f7,
    music: 'island',
    requiredStars: 120,
    description: 'El reto final: todas las tablas. ¡Solo para campeones!',
  },
  // ---- EXPANSIÓN 2.0 ----
  {
    id: 7,
    name: 'El Reino de las Sombras',
    bg: 'bg_world7',
    ground: 'ground_world7',
    tables: [6, 7, 8, 9],
    focusTables: [6, 7, 8, 9],
    mixTables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    difficulty: 'dificil',
    color: 0x6a4c9c,
    music: 'shadows',
    bossMusic: 'boss',
    requiredStars: 150,
    description: 'Castillos oscuros, magia y gremlins que se esconden en las sombras. ¡Tablas del 6 al 9!',
  },
  {
    id: 8,
    name: 'Galaxia Multiplicadora',
    bg: 'bg_world8',
    ground: 'ground_world8',
    tables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    focusTables: [7, 8, 9, 11, 12],
    mixTables: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    difficulty: 'dificil',
    color: 0x3f51b5,
    music: 'galaxy',
    bossMusic: 'bossFinal',
    requiredStars: 185,
    description: 'Planetas, poca gravedad y lluvias de meteoritos. ¡Todas las tablas, también la del 11 y la del 12!',
  },
];

// ---------------------------------------------------------------------------
// 4.0 — SEGUNDA CAMPAÑA (endgame): mundos 9-12. docs/V4_SPEC.md §3.
// Viven FUERA de `WORLDS` (el mapa de la campaña 1, las colecciones y los premios de mundo recorren WORLDS y no
// deben cambiar). Todo lo demás (getWorld, niveles, selección de nivel, partida) los trata como un mundo más.
//   campaign: 2 · requiresWorld: mundo que hay que completar para abrirlo (el 9: el jefe final del 8 = endgame)
//   requiredStars: 0 → las estrellas NO abren ni cierran nada de la segunda campaña (ni esta de la primera)
//   backgrounds: fondos de Higgsfield del mundo (carga perezosa) · math: mezcla de preguntas por defecto de sus
//   niveles (hidden = probabilidad de factor oculto «7 × ? = 56»; un nivel puede fijar la suya con level.math)
//   finalBoss: bossType del jefe final · ascendedName: nombre de su versión ascendida
// ---------------------------------------------------------------------------
const ALL_TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const ENDGAME_WORLDS = [
  {
    id: 9,
    campaign: 2,
    name: 'El Abismo de los Titanes',
    bg: 'bg_w9_mines',
    ground: 'ground_world9',
    backgrounds: ['bg_w9_mines', 'bg_w9_temple', 'bg_w9_bridges', 'bg_w9_crystals', 'bg_w9_city'],
    tables: ALL_TABLES,
    focusTables: [6, 7, 8, 9],
    mixTables: ALL_TABLES,
    math: { hidden: 0.15, factorMin: 2 }, // auditoría 4.0: en el endgame ya no sale el ×1
    difficulty: 'dificil',
    color: 0x8d6e4c,
    music: 'w9',
    musicFallback: 'volcano',
    bossMusic: 'bossFinal',
    requiredStars: 0,
    requiresWorld: 8,
    finalBoss: 'kronos',
    icon: 'bg_w9_city',
    description: 'Minas abandonadas, templos bajo tierra y titanes de piedra. ¡Todas las tablas mezcladas!',
  },
  {
    id: 10,
    campaign: 2,
    name: 'El Reino de los Dragones',
    bg: 'bg_w10_castle',
    ground: 'ground_world10',
    backgrounds: ['bg_w10_castle', 'bg_w10_valley', 'bg_w10_nest', 'bg_w10_mountains', 'bg_w10_palace'],
    tables: ALL_TABLES,
    focusTables: [7, 8, 9, 12],
    mixTables: ALL_TABLES,
    math: { hidden: 0.2, factorMin: 2 },
    difficulty: 'dificil',
    color: 0xe5532d,
    music: 'w10',
    musicFallback: 'volcano',
    bossMusic: 'bossFinal',
    requiredStars: 0,
    requiresWorld: 9,
    finalBoss: 'ignar',
    icon: 'bg_w10_palace',
    description: 'Castillos, volcanes y dragones de todos los tamaños. ¡Cuidado con las ráfagas de fuego!',
  },
  {
    id: 11,
    campaign: 2,
    name: 'La Dimensión del Caos',
    bg: 'bg_w11_city',
    ground: 'ground_world11',
    backgrounds: ['bg_w11_city', 'bg_w11_mirrors', 'bg_w11_fortress', 'bg_w11_maze', 'bg_w11_core'],
    tables: ALL_TABLES,
    focusTables: [6, 7, 8, 9, 11, 12],
    mixTables: ALL_TABLES,
    math: { hidden: 0.25, factorMin: 2, factorMax: 12 }, // auditoría 4.0: mundos 11-12 llegan hasta 12 × 12 (no en dificultad fácil)
    difficulty: 'dificil',
    color: 0xb04dff,
    music: 'w11',
    musicFallback: 'shadows',
    bossMusic: 'bossFinal',
    requiredStars: 0,
    requiresWorld: 10,
    finalBoss: 'zerath',
    icon: 'bg_w11_core',
    description: 'Islas del revés, portales y bloques que aparecen y desaparecen. ¡Aquí nada es lo que parece!',
  },
  {
    id: 12,
    campaign: 2,
    name: 'El Universo Legendario',
    bg: 'bg_w12_city',
    ground: 'ground_world12',
    backgrounds: ['bg_w12_city', 'bg_w12_crystal', 'bg_w12_fortress', 'bg_w12_core', 'bg_w12_throne'],
    tables: ALL_TABLES,
    focusTables: [7, 8, 9, 11, 12],
    mixTables: ALL_TABLES,
    math: { hidden: 0.3, factorMin: 2, factorMax: 12 },
    difficulty: 'dificil',
    color: 0x3f6fd8,
    music: 'w12',
    musicFallback: 'galaxy',
    bossMusic: 'bossFinal',
    requiredStars: 0,
    requiresWorld: 11,
    finalBoss: 'astrion',
    icon: 'bg_w12_throne',
    description: 'Estrellas, planetas y agujeros negros. El mundo más espectacular… ¡y el reto definitivo!',
  },
];

/** Campaña 1 + campaña 2 (para quien quiera recorrerlos TODOS: álbum de mundos, perfil…) */
export const ALL_WORLDS = [...WORLDS, ...ENDGAME_WORLDS];
export const ENDGAME_WORLD_IDS = ENDGAME_WORLDS.map((w) => w.id);
/** ¿Es un mundo de la segunda campaña? */
export const isEndgameWorld = (id) => Number(id) >= 9 && ENDGAME_WORLD_IDS.includes(Number(id));

export function getWorld(id) {
  return ALL_WORLDS.find((w) => w.id === Number(id)) || WORLDS[0];
}

export default WORLDS;
