// Catálogo de logros. Cada logro se comprueba con una "estadística" calculada por
// progression/Achievements.js (getStat) y un objetivo numérico.
//  - stat: nombre de la estadística ('correct', 'bestStreak', 'table:7', 'world:2', ...)
//  - target: valor a alcanzar
//  - tier: 'bronze' | 'silver' | 'gold' (color de la insignia)
//  - icon: textura que se muestra en la tarjeta
//  - reward: {coins, gems}
//  - v2: true → logro de la EXPANSIÓN 2.0 (la pantalla de Logros le pone la etiqueta "¡Nuevo!")
// Estadísticas 2.0 (progression/Achievements.js): 'boss:<bossType>' (jefe vencido), 'bossTypes' (jefes
// distintos), 'world:7/8', 'newBirds' (pájaros nuevos conseguidos), 'cosmetics' (cosméticos 2.0 poseídos),
// 'secrets', 'secretsAll', 'challengeMedals', 'challengeGold', 'challengesAllMedals', 'survivalWaves',
// 'weeklyDone' (contador), 'enemiesSeen' (tipos de enemigo descubiertos).

export const TIERS = {
  bronze: { name: 'Bronce', color: 0xcd7f32, hex: '#CD7F32' },
  silver: { name: 'Plata', color: 0xb8c4d6, hex: '#8E9BB0' },
  gold: { name: 'Oro', color: 0xffc93c, hex: '#D99A10' },
};

const tableTier = (n) => (n <= 4 ? 'bronze' : n <= 7 ? 'silver' : 'gold');

// Logros de "dominar una tabla" (del 2 al 10): cada hecho N×1 … N×10 acertado al menos una vez
const TABLE_ACHIEVEMENTS = [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({
  id: `table_${n}`,
  title: `Tabla del ${n}`,
  description: `Acierta todas las de la tabla del ${n}: de ${n}×1 a ${n}×10.`,
  icon: 'icon_star',
  tier: tableTier(n),
  stat: `table:${n}`,
  target: 10,
  reward: { coins: 40 + n * 10, gems: n >= 8 ? 3 : n >= 5 ? 2 : 1 },
  category: 'tablas',
}));

const WORLD_NAMES = ['Bosque de las Tablas', 'Desierto Matemático', 'Montañas de Cristal', 'Reino de las Multiplicaciones', 'Volcán de los Números', 'Isla de los Grandes Desafíos'];

// EXPANSIÓN 2.0 — jefes nuevos (bossType de entities/bosses) y su logro
const BOSS_ACHIEVEMENTS = [
  ['golem', 'Rompepiedras', 'Derrota al Gólem de Piedra.', 'bronze'],
  ['iceQueen', 'Deshielo', 'Derrota a la Reina de Hielo.', 'silver'],
  ['lavaDragon', 'Domador de dragones', 'Derrota al Dragón de Lava.', 'silver'],
  ['robot', 'Desenchufado', 'Derrota al Robot Destructor.', 'silver'],
  ['shadowLord', 'Luz en la oscuridad', 'Derrota al Señor de las Sombras.', 'gold'],
  ['shadowKing', 'Adiós, sombras', 'Derrota al Rey de las Sombras.', 'gold'],
  ['emperor', 'Héroe galáctico', 'Derrota al Emperador Galáctico.', 'gold'],
].map(([type, title, description, tier]) => ({
  id: `boss_${type.toLowerCase()}`,
  title,
  description,
  icon: 'icon_trophy_boss',
  tier,
  stat: `boss:${type}`,
  target: 1,
  reward: { coins: tier === 'gold' ? 200 : tier === 'silver' ? 140 : 100, gems: tier === 'gold' ? 6 : 4 },
  category: 'jefes',
  v2: true,
}));
const WORLD_ACHIEVEMENTS = WORLD_NAMES.map((name, i) => ({
  id: `world_${i + 1}`,
  title: `Héroe del mundo ${i + 1}`,
  description: `Completa el mundo "${name}" derrotando a su jefe final.`,
  icon: 'icon_trophy',
  tier: i < 2 ? 'bronze' : i < 4 ? 'silver' : 'gold',
  stat: `world:${i + 1}`,
  target: 1,
  reward: { coins: 100 + i * 50, gems: 5 + i * 2 },
  category: 'mundos',
}));

export const ACHIEVEMENTS = [
  // ---- respuestas
  { id: 'first_answer', title: 'Primera multiplicación', description: 'Acierta tu primera multiplicación.', icon: 'icon_star', tier: 'bronze', stat: 'correct', target: 1, reward: { coins: 20, gems: 0 }, category: 'respuestas' },
  { id: 'correct_100', title: 'Cien aciertos', description: 'Acierta 100 multiplicaciones en total.', icon: 'icon_star', tier: 'silver', stat: 'correct', target: 100, reward: { coins: 80, gems: 2 }, category: 'respuestas' },
  { id: 'correct_500', title: 'Calculadora humana', description: 'Acierta 500 multiplicaciones en total.', icon: 'icon_star', tier: 'gold', stat: 'correct', target: 500, reward: { coins: 200, gems: 6 }, category: 'respuestas' },
  { id: 'streak_10', title: '¡Racha de 10!', description: 'Acierta 10 multiplicaciones seguidas sin fallar.', icon: 'icon_bolt', tier: 'bronze', stat: 'bestStreak', target: 10, reward: { coins: 40, gems: 1 }, category: 'respuestas' },
  { id: 'streak_25', title: '¡Racha de 25!', description: 'Acierta 25 multiplicaciones seguidas sin fallar.', icon: 'icon_bolt', tier: 'silver', stat: 'bestStreak', target: 25, reward: { coins: 100, gems: 3 }, category: 'respuestas' },
  { id: 'streak_50', title: 'Imparable', description: 'Acierta 50 multiplicaciones seguidas sin fallar.', icon: 'icon_bolt', tier: 'gold', stat: 'bestStreak', target: 50, reward: { coins: 250, gems: 8 }, category: 'respuestas' },
  { id: 'fast_20', title: 'Rapidísimo', description: 'Acierta 20 multiplicaciones en menos de 3 segundos.', icon: 'icon_bolt', tier: 'silver', stat: 'fast', target: 20, reward: { coins: 60, gems: 2 }, category: 'respuestas' },
  ...TABLE_ACHIEVEMENTS,

  // ---- campaña
  { id: 'boss_first', title: 'Primer jefe', description: 'Derrota a tu primer jefe gremlin.', icon: 'icon_trophy', tier: 'bronze', stat: 'bosses', target: 1, reward: { coins: 60, gems: 2 }, category: 'campaña' },
  { id: 'boss_6', title: 'Cazajefes', description: 'Derrota a 6 jefes gremlin.', icon: 'icon_trophy', tier: 'silver', stat: 'bosses', target: 6, reward: { coins: 150, gems: 5 }, category: 'campaña' },
  { id: 'stars3_5', title: 'Puntería de oro', description: 'Consigue 3 estrellas en 5 niveles.', icon: 'icon_star', tier: 'bronze', stat: 'threeStars', target: 5, reward: { coins: 60, gems: 2 }, category: 'campaña' },
  { id: 'stars3_20', title: 'Coleccionista de estrellas', description: 'Consigue 3 estrellas en 20 niveles.', icon: 'icon_star', tier: 'gold', stat: 'threeStars', target: 20, reward: { coins: 200, gems: 6 }, category: 'campaña' },
  { id: 'perfect_3', title: 'Sin fallos', description: 'Supera 3 niveles sin fallar ninguna multiplicación.', icon: 'icon_medal', tier: 'silver', stat: 'perfectLevels', target: 3, reward: { coins: 80, gems: 2 }, category: 'campaña' },
  ...WORLD_ACHIEVEMENTS,

  // ---- destrucción
  { id: 'kills_10', title: 'Espantagremlins', description: 'Derrota a 10 gremlins.', icon: 'icon_slingshot', tier: 'bronze', stat: 'kills', target: 10, reward: { coins: 30, gems: 0 }, category: 'destrucción' },
  { id: 'kills_100', title: '100 gremlins', description: 'Derrota a 100 gremlins.', icon: 'icon_slingshot', tier: 'silver', stat: 'kills', target: 100, reward: { coins: 120, gems: 3 }, category: 'destrucción' },
  { id: 'blocks_100', title: 'Demoledor', description: 'Rompe 100 bloques.', icon: 'icon_slingshot', tier: 'bronze', stat: 'blocks', target: 100, reward: { coins: 50, gems: 1 }, category: 'destrucción' },
  { id: 'blocks_500', title: '500 bloques', description: 'Rompe 500 bloques de madera, piedra, cristal o hielo.', icon: 'icon_slingshot', tier: 'gold', stat: 'blocks', target: 500, reward: { coins: 150, gems: 4 }, category: 'destrucción' },

  // ---- colección y premios
  { id: 'chest_first', title: '¡Tesoro!', description: 'Abre tu primer cofre.', icon: 'icon_chest', tier: 'bronze', stat: 'chestsOpened', target: 1, reward: { coins: 20, gems: 1 }, category: 'colección' },
  { id: 'chest_10', title: 'Buscatesoros', description: 'Abre 10 cofres.', icon: 'icon_chest', tier: 'silver', stat: 'chestsOpened', target: 10, reward: { coins: 100, gems: 3 }, category: 'colección' },
  { id: 'shop_first', title: 'Primera compra', description: 'Compra algo en la Tienda.', icon: 'icon_coin', tier: 'bronze', stat: 'purchases', target: 1, reward: { coins: 20, gems: 1 }, category: 'colección' },
  { id: 'birds_all', title: 'Bandada completa', description: 'Consigue a los 6 pájaros.', icon: 'icon_heart', tier: 'gold', stat: 'birds', target: 6, reward: { coins: 200, gems: 10 }, category: 'colección' },
  { id: 'missions_5', title: 'Misión cumplida', description: 'Completa 5 misiones diarias.', icon: 'icon_medal', tier: 'bronze', stat: 'missionsDone', target: 5, reward: { coins: 60, gems: 2 }, category: 'colección' },
  { id: 'missions_30', title: 'Agente secreto', description: 'Completa 30 misiones diarias.', icon: 'icon_medal', tier: 'gold', stat: 'missionsDone', target: 30, reward: { coins: 250, gems: 8 }, category: 'colección' },
  { id: 'player_5', title: 'Aprendiz de pájaro', description: 'Llega al nivel 5 de jugador.', icon: 'icon_medal', tier: 'bronze', stat: 'playerLevel', target: 5, reward: { coins: 50, gems: 2 }, category: 'colección' },
  { id: 'player_10', title: 'Maestro pájaro', description: 'Llega al nivel 10 de jugador.', icon: 'icon_medal', tier: 'silver', stat: 'playerLevel', target: 10, reward: { coins: 120, gems: 4 }, category: 'colección' },

  // ---- EXPANSIÓN 2.0
  ...BOSS_ACHIEVEMENTS,
  { id: 'boss_types_5', title: 'Cazador de jefes', description: 'Derrota a 5 jefes distintos.', icon: 'icon_trophy_boss', tier: 'gold', stat: 'bossTypes', target: 5, reward: { coins: 250, gems: 8 }, category: 'jefes', v2: true },
  { id: 'world_7', title: 'Héroe del mundo 7', description: 'Completa "El Reino de las Sombras" derrotando a su jefe final.', icon: 'icon_trophy', tier: 'gold', stat: 'world:7', target: 1, reward: { coins: 400, gems: 15 }, category: 'mundos', v2: true },
  { id: 'world_8', title: 'Héroe del mundo 8', description: 'Completa la "Galaxia Multiplicadora" derrotando a su jefe final.', icon: 'icon_trophy', tier: 'gold', stat: 'world:8', target: 1, reward: { coins: 500, gems: 20 }, category: 'mundos', v2: true },
  { id: 'newbird_1', title: 'Nuevo amigo', description: 'Consigue uno de los pájaros nuevos: Escarcha, Chispa, Sombra, Órbita o Cometa.', icon: 'icon_heart', tier: 'bronze', stat: 'newBirds', target: 1, reward: { coins: 80, gems: 3 }, category: 'pájaros', v2: true },
  { id: 'newbirds_all', title: 'Bandada 2.0', description: 'Consigue los 5 pájaros nuevos.', icon: 'icon_heart', tier: 'gold', stat: 'newBirds', target: 5, reward: { coins: 300, gems: 12 }, category: 'pájaros', v2: true },
  { id: 'cosmetic_1', title: 'Con estilo', description: 'Consigue tu primer sombrero, accesorio, estela o efecto.', icon: 'icon_cat_hat', tier: 'bronze', stat: 'cosmetics', target: 1, reward: { coins: 40, gems: 1 }, category: 'colección', v2: true },
  { id: 'cosmetic_10', title: 'Coleccionista de moda', description: 'Consigue 10 cosméticos distintos.', icon: 'icon_cat_hat', tier: 'silver', stat: 'cosmetics', target: 10, reward: { coins: 150, gems: 4 }, category: 'colección', v2: true },
  { id: 'cosmetic_25', title: 'Pasarela de pájaros', description: 'Consigue 25 cosméticos distintos.', icon: 'icon_cat_hat', tier: 'gold', stat: 'cosmetics', target: 25, reward: { coins: 300, gems: 10 }, category: 'colección', v2: true },
  { id: 'secret_1', title: 'Explorador', description: 'Encuentra tu primer objeto secreto escondido en un nivel.', icon: 'icon_secret', tier: 'bronze', stat: 'secrets', target: 1, reward: { coins: 60, gems: 2 }, category: 'secretos', v2: true },
  { id: 'secret_6', title: 'Buscador de secretos', description: 'Encuentra 6 objetos secretos.', icon: 'icon_secret', tier: 'silver', stat: 'secrets', target: 6, reward: { coins: 150, gems: 5 }, category: 'secretos', v2: true },
  { id: 'secret_all', title: 'Cazatesoros', description: 'Encuentra todos los objetos secretos.', icon: 'icon_secret', tier: 'gold', stat: 'secretsAll', target: 1, reward: { coins: 400, gems: 15 }, category: 'secretos', v2: true },
  { id: 'challenge_first', title: 'Primer desafío', description: 'Gana una medalla en cualquier Desafío especial.', icon: 'icon_challenge', tier: 'bronze', stat: 'challengeMedals', target: 1, reward: { coins: 50, gems: 2 }, category: 'desafíos', v2: true },
  { id: 'challenge_10', title: 'Retador', description: 'Gana medalla en 10 Desafíos distintos.', icon: 'icon_challenge', tier: 'silver', stat: 'challengeMedals', target: 10, reward: { coins: 150, gems: 5 }, category: 'desafíos', v2: true },
  { id: 'challenge_gold_5', title: 'Medallista de oro', description: 'Consigue la medalla de oro en 5 Desafíos.', icon: 'icon_medal_gold', tier: 'gold', stat: 'challengeGold', target: 5, reward: { coins: 250, gems: 8 }, category: 'desafíos', v2: true },
  { id: 'challenge_all', title: 'Rey de los desafíos', description: 'Gana medalla en TODOS los Desafíos especiales.', icon: 'icon_challenge', tier: 'gold', stat: 'challengesAllMedals', target: 1, reward: { coins: 400, gems: 15 }, category: 'desafíos', v2: true },
  { id: 'survival_10', title: 'Superviviente', description: 'Supera 10 oleadas en un desafío de Supervivencia.', icon: 'icon_heart', tier: 'gold', stat: 'survivalWaves', target: 10, reward: { coins: 200, gems: 6 }, category: 'desafíos', v2: true },
  { id: 'weekly_1', title: 'Semana genial', description: 'Completa y reclama una misión semanal.', icon: 'icon_medal', tier: 'bronze', stat: 'weeklyDone', target: 1, reward: { coins: 60, gems: 2 }, category: 'misiones', v2: true },
  { id: 'weekly_10', title: 'Semana de campeón', description: 'Completa y reclama 10 misiones semanales.', icon: 'icon_medal', tier: 'gold', stat: 'weeklyDone', target: 10, reward: { coins: 300, gems: 10 }, category: 'misiones', v2: true },
  { id: 'discover_15', title: 'Naturalista', description: 'Descubre 15 tipos de enemigos distintos.', icon: 'icon_star', tier: 'silver', stat: 'enemiesSeen', target: 15, reward: { coins: 150, gems: 5 }, category: 'colección', v2: true },

  // ---- VERSIÓN 3.0: exploración, niveles secretos, objetos, encuentros y sorpresas (v3: true → cinta "¡Nuevo!")
  // Estadísticas 3.0 (progression/Achievements.js): 'secretLevels' (descubiertos), 'secretLevelsDone', 'secretLevels3'
  // (con 3 estrellas), 'secretLevelsAll', 'pickups' (objetos ocultos 3.0), 'levelChests', 'fragments', 'gemSets',
  // 'encountersDefeated' (tipos distintos vencidos), 'routes' (caminos secretos), 'mapRoutes' (atajos del mapa),
  // 'eventsSeen' (sorpresas distintas vividas), 'discoveries' (total del Álbum de exploración), 'hintsUsed', 'enemiesSeen'.
  { id: 'x_secret_1', title: 'Puerta secreta', description: 'Descubre tu primer nivel secreto.', icon: 'icon_secret_level', tier: 'bronze', stat: 'secretLevels', target: 1, reward: { coins: 60, gems: 2 }, category: 'exploración', v3: true },
  { id: 'x_secret_8', title: 'Cartógrafo de secretos', description: 'Descubre 8 niveles secretos.', icon: 'icon_secret_level', tier: 'silver', stat: 'secretLevels', target: 8, reward: { coins: 150, gems: 5 }, category: 'exploración', v3: true },
  { id: 'x_secret_all', title: 'Nada se te escapa', description: 'Descubre TODOS los niveles secretos.', icon: 'icon_secret_level', tier: 'gold', stat: 'secretLevelsAll', target: 1, reward: { coins: 400, gems: 15 }, category: 'exploración', v3: true },
  { id: 'x_secretdone_5', title: 'Aventurero', description: 'Supera 5 niveles secretos.', icon: 'icon_lv_survival', tier: 'silver', stat: 'secretLevelsDone', target: 5, reward: { coins: 150, gems: 5 }, category: 'exploración', v3: true },
  { id: 'x_secretdone_15', title: 'Gran aventurero', description: 'Supera 15 niveles secretos.', icon: 'icon_lv_survival', tier: 'gold', stat: 'secretLevelsDone', target: 15, reward: { coins: 300, gems: 10 }, category: 'exploración', v3: true },
  { id: 'x_secret3_5', title: 'Leyenda secreta', description: 'Consigue 3 estrellas en 5 niveles secretos.', icon: 'icon_lv_legendary', tier: 'gold', stat: 'secretLevels3', target: 5, reward: { coins: 250, gems: 8 }, category: 'exploración', v3: true },
  { id: 'x_pickup_1', title: '¡Mira lo que hay ahí!', description: 'Encuentra un objeto oculto en un nivel: una llave, una gema, una reliquia…', icon: 'obj_key', tier: 'bronze', stat: 'pickups', target: 1, reward: { coins: 40, gems: 1 }, category: 'exploración', v3: true },
  { id: 'x_pickup_15', title: 'Ojo de lince', description: 'Encuentra 15 objetos ocultos.', icon: 'obj_relic', tier: 'silver', stat: 'pickups', target: 15, reward: { coins: 150, gems: 5 }, category: 'exploración', v3: true },
  { id: 'x_pickup_40', title: 'Museo propio', description: 'Encuentra 40 objetos ocultos.', icon: 'obj_relic', tier: 'gold', stat: 'pickups', target: 40, reward: { coins: 350, gems: 12 }, category: 'exploración', v3: true },
  { id: 'x_chest_5', title: 'Abrecofres', description: 'Abre 5 cofres escondidos en los niveles.', icon: 'obj_chest_gold', tier: 'silver', stat: 'levelChests', target: 5, reward: { coins: 120, gems: 4 }, category: 'exploración', v3: true },
  { id: 'x_gemset', title: 'Joyero', description: 'Reúne una gema de cada color: roja, azul y verde.', icon: 'obj_gem_blue', tier: 'silver', stat: 'gemSets', target: 1, reward: { coins: 120, gems: 4 }, category: 'exploración', v3: true },
  { id: 'x_fragment_4', title: 'Medio sello', description: 'Reúne 4 fragmentos del Sello del Fénix.', icon: 'obj_fragment', tier: 'silver', stat: 'fragments', target: 4, reward: { coins: 150, gems: 5 }, category: 'exploración', v3: true },
  { id: 'x_fragment_8', title: 'El Sello del Fénix', description: 'Reúne los 8 fragmentos del artefacto legendario.', icon: 'obj_artifact', tier: 'gold', stat: 'fragments', target: 8, reward: { coins: 400, gems: 15 }, category: 'exploración', v3: true },
  { id: 'x_encounter_1', title: '¡Menuda sorpresa!', description: 'Vence a un enemigo especial que aparece por sorpresa.', icon: 'enemy_golden', tier: 'bronze', stat: 'encountersDefeated', target: 1, reward: { coins: 60, gems: 2 }, category: 'exploración', v3: true },
  { id: 'x_encounter_all', title: 'Cazador de rarezas', description: 'Vence a los 5 enemigos especiales distintos.', icon: 'enemy_golden', tier: 'gold', stat: 'encountersDefeated', target: 5, reward: { coins: 300, gems: 10 }, category: 'exploración', v3: true },
  { id: 'x_route_2', title: 'Por el otro camino', description: 'Encuentra 2 caminos secretos dentro de los niveles.', icon: 'icon_route', tier: 'silver', stat: 'routes', target: 2, reward: { coins: 120, gems: 4 }, category: 'exploración', v3: true },
  { id: 'x_maproute_3', title: 'Atajos del mapa', description: 'Abre 3 atajos entre mundos en el mapa.', icon: 'icon_route', tier: 'gold', stat: 'mapRoutes', target: 3, reward: { coins: 250, gems: 8 }, category: 'exploración', v3: true },
  { id: 'x_event_5', title: 'Pase lo que pase', description: 'Vive 5 sorpresas distintas en los niveles: tormentas, meteoritos, cofres…', icon: 'icon_event', tier: 'silver', stat: 'eventsSeen', target: 5, reward: { coins: 120, gems: 4 }, category: 'exploración', v3: true },
  { id: 'x_discover_50', title: 'Explorador legendario', description: 'Haz 50 descubrimientos en el Álbum de exploración.', icon: 'icon_badge_legend', tier: 'gold', stat: 'discoveries', target: 50, reward: { coins: 400, gems: 15 }, category: 'exploración', v3: true },
  { id: 'x_enemies_30', title: 'Gran naturalista', description: 'Descubre 30 tipos de enemigos distintos.', icon: 'enemy_chameleon', tier: 'gold', stat: 'enemiesSeen', target: 30, reward: { coins: 300, gems: 10 }, category: 'colección', v3: true },
  // ---- VERSIÓN 4.0: ENDGAME (endgame: true → no se enseñan hasta abrir la segunda campaña; v4: true → cinta «4.0»)
  // Estadísticas 4.0 (progression/Achievements.js): 'world:9…12', 'boss4:<bossId>', 'worlds2', 'ascWorlds', 'lairs',
  // 'legendLairs', 'towerFloor', 'survivalWave', 'legendaryDone', 'rankIndex', 'eliteKills', 'chestsOpened',
  // 'hiddenCorrect' (factor oculto acertado), 'tablesMastered'.
  { id: 'e_world9', title: 'Explorador del Abismo', description: 'Completa El Abismo de los Titanes.', icon: 'rank_bronze', tier: 'silver', stat: 'world:9', target: 1, reward: { coins: 200, gems: 6 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_world10', title: 'Amigo de los dragones', description: 'Completa El Reino de los Dragones.', icon: 'rank_silver', tier: 'silver', stat: 'world:10', target: 1, reward: { coins: 220, gems: 7 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_world11', title: 'Viajero del caos', description: 'Completa La Dimensión del Caos.', icon: 'rank_gold', tier: 'gold', stat: 'world:11', target: 1, reward: { coins: 240, gems: 8 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_world12', title: 'Hasta las estrellas', description: 'Completa El Universo Legendario.', icon: 'rank_platinum', tier: 'gold', stat: 'world:12', target: 1, reward: { coins: 300, gems: 10 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_astrion', title: 'Leyenda del Multiverso', description: 'Derrota a Astrion, el Dios de las Estrellas.', icon: 'icon_trophy4', tier: 'gold', stat: 'boss4:astrion', target: 1, reward: { coins: 400, gems: 15 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_lair_1', title: 'Cazador de guaridas', description: 'Vence a un jefe en su guarida.', icon: 'mode_legendary', tier: 'bronze', stat: 'lairs', target: 1, reward: { coins: 120, gems: 4 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_lair_6', title: 'Señor de las guaridas', description: 'Vence a los seis jefes en sus guaridas.', icon: 'mode_legendary', tier: 'gold', stat: 'lairs', target: 6, reward: { coins: 350, gems: 12 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_lair_legend', title: 'Sin miedo a nada', description: 'Vence a un jefe de guarida en su versión legendaria.', icon: 'icon_laurel', tier: 'gold', stat: 'legendLairs', target: 1, reward: { coins: 300, gems: 10 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_asc_1', title: 'Más allá', description: 'Completa un mundo en dificultad ascendida.', icon: 'mode_ascended', tier: 'gold', stat: 'ascWorlds', target: 1, reward: { coins: 300, gems: 10 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_tower_5', title: 'Primeros escalones', description: 'Llega al piso 5 de la Torre del Caos.', icon: 'mode_tower', tier: 'bronze', stat: 'towerFloor', target: 5, reward: { coins: 100, gems: 3 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_tower_10', title: 'Escalador', description: 'Llega al piso 10 de la Torre del Caos.', icon: 'mode_tower', tier: 'silver', stat: 'towerFloor', target: 10, reward: { coins: 200, gems: 6 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_tower_20', title: 'Por las nubes', description: 'Llega al piso 20 de la Torre del Caos.', icon: 'mode_tower', tier: 'gold', stat: 'towerFloor', target: 20, reward: { coins: 400, gems: 12 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_survival_5', title: 'Aguanta el tipo', description: 'Supera 5 oleadas en Supervivencia.', icon: 'mode_survival', tier: 'bronze', stat: 'survivalWave', target: 5, reward: { coins: 100, gems: 3 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_survival_10', title: 'Campeón del coliseo', description: 'Supera 10 oleadas en Supervivencia, con jefe incluido.', icon: 'mode_survival', tier: 'gold', stat: 'survivalWave', target: 10, reward: { coins: 300, gems: 10 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_legendary_1', title: 'Reto superado', description: 'Supera un desafío legendario.', icon: 'icon_medal', tier: 'silver', stat: 'legendaryDone', target: 1, reward: { coins: 150, gems: 5 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_legendary_7', title: 'Los siete retos', description: 'Supera los siete desafíos legendarios.', icon: 'icon_trophy4', tier: 'gold', stat: 'legendaryDone', target: 7, reward: { coins: 500, gems: 20 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_rank_gold', title: 'Rango de oro', description: 'Alcanza el rango Oro.', icon: 'rank_gold', tier: 'silver', stat: 'rankIndex', target: 3, reward: { coins: 200, gems: 6 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_rank_master', title: 'Rango de maestro', description: 'Alcanza el rango Maestro.', icon: 'rank_master', tier: 'gold', stat: 'rankIndex', target: 6, reward: { coins: 400, gems: 15 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_elite_10', title: 'Cazador de élites', description: 'Vence a 10 enemigos de élite.', icon: 'elite_berserker', tier: 'silver', stat: 'eliteKills', target: 10, reward: { coins: 150, gems: 5 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_elite_50', title: 'Terror de los élites', description: 'Vence a 50 enemigos de élite.', icon: 'elite_sentinel', tier: 'gold', stat: 'eliteKills', target: 50, reward: { coins: 350, gems: 12 }, category: 'endgame', v4: true, endgame: true },
  { id: 'e_hidden_25', title: 'Detective de números', description: 'Acierta 25 preguntas de factor oculto, como 7 × ? = 56.', icon: 'icon_title_scroll', tier: 'silver', stat: 'hiddenCorrect', target: 25, reward: { coins: 150, gems: 5 }, category: 'endgame', v4: true, endgame: true },
  // 4.0 para todos (no son del endgame)
  { id: 'c4_chests_10', title: 'Abrecofres experto', description: 'Abre 10 cofres.', icon: 'chest_wood_open', tier: 'bronze', stat: 'chestsOpened', target: 10, reward: { coins: 80, gems: 2 }, category: 'colección', v4: true },
  { id: 'c4_chests_50', title: 'Tesorero mayor', description: 'Abre 50 cofres.', icon: 'chest_gold_open', tier: 'gold', stat: 'chestsOpened', target: 50, reward: { coins: 300, gems: 10 }, category: 'colección', v4: true },
  { id: 'c4_mastered_6', title: 'Seis tablas dominadas', description: 'Domina 6 tablas en el Álbum matemático.', icon: 'alb_math', tier: 'silver', stat: 'tablesMastered', target: 6, reward: { coins: 200, gems: 6 }, category: 'tablas', v4: true },
];

/** 4.0: logros que se pueden enseñar (los del endgame quedan ocultos hasta abrirlo, salvo que ya estén conseguidos) */
export function visibleAchievements(endgameOpen, unlocked = {}) {
  return ACHIEVEMENTS.filter((a) => !a.endgame || endgameOpen || unlocked[a.id]);
}

export function getAchievement(id) {
  return ACHIEVEMENTS.find((a) => a.id === id) || null;
}

export default ACHIEVEMENTS;
