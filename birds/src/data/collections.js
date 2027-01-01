// Datos de la COLECCIÓN / ÁLBUM 2.0 y de las RECOMPENSAS de mundo, jefe y colección
// (dueño: agente shop-collection). La lógica vive en progression/Collections.js y progression/WorldRewards.js.
//
//  ALBUM_TABS          pestañas del álbum (scenes/CollectionScene.js)
//  WORLD_REWARDS       premio ÚNICO al completar cada mundo (cosmético + gemas)  → save.worldRewards.claimed[w]
//  BOSS_REWARDS        premio ÚNICO al vencer por primera vez a cada jefe BossBase → save.collection.rewardsClaimed['boss:<id>']
//  COLLECTION_REWARDS  premios que se RECLAMAN en el álbum al completar metas      → save.collection.rewardsClaimed[id]
//  ENEMY_TEXTS         descripciones divertidas de los enemigos v1 (los nuevos usan su `description`)
//
// Un premio {cosmetic, gems, coins}: si el cosmético ya era del jugador se cambia por `fallbackCoins` monedas.

export const ALBUM_TABS = [
  { id: 'birds', label: 'Pájaros', color: 0xff8a00, icon: 'icon_cat_bird' },
  { id: 'enemies', label: 'Enemigos', color: 0x7e57c2, icon: 'enemy_basic' },
  { id: 'bosses', label: 'Jefes', color: 0xc62828, icon: 'icon_trophy_boss' },
  { id: 'cosmetics', label: 'Cosméticos', color: 0x9c6ade, icon: 'icon_cat_hat' },
  { id: 'worlds', label: 'Mundos', color: 0x2e7d32, icon: 'icon_star' },
  { id: 'achievements', label: 'Logros', color: 0xd99a10, icon: 'icon_trophy' },
  { id: 'secrets', label: 'Secretos', color: 0x00897b, icon: 'icon_secret' },
  // 3.0: COLECCIÓN DE DESCUBRIMIENTOS (objetos, niveles secretos, encuentros, rutas) + artefacto, insignias,
  // cofres legendarios, pistas y fondos. La dibuja ui/album/Discoveries.js; datos de progression/Exploration.js.
  { id: 'discoveries', label: 'Exploración', color: 0x00838f, icon: 'icon_route' },
];

/** Premio por completar cada mundo (vencer a su jefe final x-10). Se concede una sola vez. */
export const WORLD_REWARDS = {
  1: { cosmetic: 'hat_explorer', gems: 10, fallbackCoins: 150 },
  2: { cosmetic: 'acc_sunglasses', gems: 15, fallbackCoins: 150 },
  3: { cosmetic: 'trail_ice', gems: 20, fallbackCoins: 250 },
  4: { cosmetic: 'hat_knight', gems: 25, fallbackCoins: 300 },
  5: { cosmetic: 'trail_fire', gems: 30, fallbackCoins: 300 },
  6: { cosmetic: 'hat_pirate', gems: 35, fallbackCoins: 300 },
  7: { cosmetic: 'trail_meteors', gems: 40, fallbackCoins: 400 },
  8: { cosmetic: 'hat_space', gems: 50, fallbackCoins: 500 },
};

/** Premio EXCLUSIVO de cada jefe (bossType de entities/bosses). Algunos cosméticos son exclusivos de
 *  data/cosmetics.js (CosmeticsSystem también los concede): aquí se suman las gemas y la ventana de premio. */
export const BOSS_REWARDS = {
  king: { cosmetic: 'trail_royal', gems: 8, fallbackCoins: 150 },
  golem: { cosmetic: 'skin_stone', gems: 10, fallbackCoins: 200 },
  iceQueen: { cosmetic: 'impact_crystals', gems: 10, fallbackCoins: 200 },
  robot: { cosmetic: 'acc_futureglasses', gems: 12, fallbackCoins: 200 },
  lavaDragon: { cosmetic: 'skin_lava', gems: 12, fallbackCoins: 250 },
  shadowLord: { cosmetic: 'skin_ghost', gems: 15, fallbackCoins: 250 },
  shadowKing: { cosmetic: 'acc_wings', gems: 20, fallbackCoins: 300 },
  emperor: { cosmetic: 'skin_galaxy', gems: 25, fallbackCoins: 400 },
};

/**
 * Metas del álbum. goal: {kind, n?}
 *  kind: 'birds' (pájaros conseguidos) | 'enemies' (tipos descubiertos) | 'bosses' (jefes distintos vencidos)
 *        | 'secrets' | 'cosmetics' (cosméticos poseídos) | 'worlds' (mundos completados)
 *        | 'discoveries' (3.0: entradas de la colección de descubrimientos)
 *  n: cantidad; sin n = TODOS los de esa pestaña.
 */
export const COLLECTION_REWARDS = [
  { id: 'col_birds_all', tab: 'birds', name: 'Bandada completa', text: 'Consigue los 11 pájaros', goal: { kind: 'birds' }, reward: { cosmetic: 'trail_rainbow', gems: 30, fallbackCoins: 600 } },
  { id: 'col_enemies_half', tab: 'enemies', name: 'Explorador de gremlins', text: 'Descubre la mitad de los enemigos', goal: { kind: 'enemies', half: true }, reward: { gems: 15, coins: 300 } },
  { id: 'col_enemies_all', tab: 'enemies', name: 'Enciclopedia gremlin', text: 'Descubre TODOS los enemigos', goal: { kind: 'enemies' }, reward: { cosmetic: 'hat_crown', gems: 30, fallbackCoins: 800 } },
  { id: 'col_bosses_3', tab: 'bosses', name: 'Cazajefes', text: 'Vence a 3 jefes distintos', goal: { kind: 'bosses', n: 3 }, reward: { gems: 20, coins: 300 } },
  { id: 'col_bosses_all', tab: 'bosses', name: 'Leyenda de los jefes', text: 'Vence a todos los jefes', goal: { kind: 'bosses' }, reward: { cosmetic: 'acc_jetpack', gems: 40, fallbackCoins: 900 } },
  { id: 'col_cosmetics_20', tab: 'cosmetics', name: 'Armario lleno', text: 'Reúne 20 cosméticos', goal: { kind: 'cosmetics', n: 20 }, reward: { gems: 20, coins: 500 } },
  { id: 'col_worlds_all', tab: 'worlds', name: 'Viajero de los 8 mundos', text: 'Completa los 8 mundos', goal: { kind: 'worlds' }, reward: { cosmetic: 'skin_crystal', gems: 100, fallbackCoins: 1000 } },
  { id: 'col_secrets_6', tab: 'secrets', name: 'Buscatesoros', text: 'Encuentra 6 objetos secretos', goal: { kind: 'secrets', n: 6 }, reward: { cosmetic: 'impact_energy', gems: 20, fallbackCoins: 700 } },
  { id: 'col_discover_10', tab: 'discoveries', name: 'Gran explorador', text: 'Haz 10 descubrimientos del álbum', goal: { kind: 'discoveries', n: 10 }, reward: { gems: 15, coins: 300 } },
  { id: 'col_discover_all', tab: 'discoveries', name: 'Nada se te escapa', text: 'Completa la colección de descubrimientos', goal: { kind: 'discoveries' }, reward: { gems: 60, coins: 1000 } },
  { id: 'col_secrets_all', tab: 'secrets', name: 'Maestro de los secretos', text: 'Encuentra TODOS los objetos secretos', goal: { kind: 'secrets' }, reward: { cosmetic: 'acc_cape', gems: 50, fallbackCoins: 800 } },
];

export function getCollectionReward(id) {
  return COLLECTION_REWARDS.find((r) => r.id === id) || null;
}

/** Textos de los enemigos v1 (los tipos 2.0 traen su propia `description` en data/enemies/*) */
export const ENEMY_TEXTS = {
  basic: 'Travieso y glotón: le encanta esconder los números. ¡Con un buen golpe sale rodando!',
  bucket: 'Se pone un cubo en la cabeza porque cree que así nadie le ve. Aguanta más golpes.',
  helmet: 'Lleva un casco de caballero y es el más duro de los gremlins. ¡Prueba con Bum!',
};

/** Descripción corta de cada jefe para el álbum (si el jefe no trae `title`) */
export const BOSS_TEXTS = {
  v1: 'Se cree el rey de los números. Cada multiplicación que aciertas le lanza un rayo.',
  king: 'El Rey de los Enemigos en persona, con su corona más brillante.',
  golem: 'Un gigante de piedra que reconstruye su fortaleza. ¡Acierta para agrietarlo!',
  iceQueen: 'Congela todo lo que toca y se protege con escudos de hielo.',
  lavaDragon: 'Escupe fuego desde el volcán. Sus escamas aguantan mucho calor.',
  robot: 'Robot lleno de armas: láser, misiles e imán. ¡Dale en su antena brillante!',
  shadowLord: 'Aparece y desaparece entre las sombras. Solo la luz de tus aciertos lo vence.',
  shadowKing: 'El rey del Reino de las Sombras. Su castillo es el más oscuro de todos.',
  emperor: 'Gobierna la Galaxia Multiplicadora desde su mech gigante. ¡El jefe final!',
};

export default ALBUM_TABS;
