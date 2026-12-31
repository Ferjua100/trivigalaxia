// Plantillas de misiones DIARIAS y SEMANALES.
// Diarias: cada día se eligen 3 (una de cada grupo) con una semilla calculada a partir de la fecha.
// Semanales (EXPANSIÓN 2.0): cada semana (lunes a domingo) 3 misiones más grandes, una de cada grupo,
// con premio mayor (monedas + gemas + cofre dorado).
//  - type: qué se cuenta (lo actualiza progression/DailyMissions.js)
//      answers    → multiplicaciones acertadas
//      table      → aciertos de la tabla `table` (se elige al generar)
//      fast       → aciertos en menos de 3 s
//      streak     → racha máxima de aciertos (valor, no suma)
//      kills      → gremlins derrotados
//      blocks     → bloques rotos
//      stars      → estrellas conseguidas al superar niveles
//      levels     → niveles superados
//      threeStars → niveles superados con 3 estrellas
//      (2.0)
//      perfect    → niveles superados sin ningún fallo
//      birdTypes  → pájaros DIFERENTES lanzados (se guarda la lista en la misión)
//      boss       → jefes derrotados
//      discover   → tipos de enemigo nuevos descubiertos (vistos por primera vez)
//      cosmetic   → lanzamientos con algún cosmético equipado (sombrero, estela…)
//      challenge  → desafíos especiales superados con medalla
//      secret     → objetos secretos encontrados
//      (3.0)
//      pickup      → objetos ocultos 3.0 encontrados (llaves, gemas, reliquias… la primera vez)
//      secretLevel → niveles secretos superados (vale repetirlos)
//      event       → sorpresas vividas en los niveles (tormentas, meteoritos, cofres…)
//      structure   → estructuras misteriosas derribadas por primera vez
//      (4.0, solo con el endgame abierto: info.endgame)
//      hidden      → preguntas de factor oculto acertadas (7 × ? = 56)
//      elite       → enemigos de élite (o con variante) derrotados
//      towerFloor  → pisos de la Torre del Caos superados
//      survivalWave→ oleadas de Supervivencia superadas
//      ascended    → niveles ascendidos superados
//      lair        → jefes vencidos en su guarida
//  - title: texto; '{n}' se sustituye por el número de tabla
//  - req(info): opcional; la plantilla solo puede salir si devuelve true. info = {birds (desbloqueados),
//    cosmetics (nº de cosméticos), undiscovered (enemigos sin descubrir), secretsLeft, levelsDone}
//    3.0: pickupsLeft (objetos ocultos sin encontrar), secretLevels (niveles secretos descubiertos)
//  - reward: por grupo {coins, chest:'wood'|'gold', gems?}

export const MISSION_GROUPS = {
  // Grupo 1: practicar multiplicaciones
  practice: [
    { id: 'answers_20', type: 'answers', target: 20, title: 'Resuelve 20 multiplicaciones' },
    { id: 'answers_35', type: 'answers', target: 35, title: 'Resuelve 35 multiplicaciones' },
    { id: 'table', type: 'table', target: 10, title: 'Practica la tabla del {n}: acierta 10' },
    { id: 'fast_10', type: 'fast', target: 10, title: 'Acierta 10 en menos de 3 segundos' },
    { id: 'streak_8', type: 'streak', target: 8, title: 'Consigue una racha de 8 aciertos' },
    // 2.0
    { id: 'streak_10', type: 'streak', target: 10, title: 'Acierta 10 multiplicaciones seguidas' },
    { id: 'table_15', type: 'table', target: 15, title: 'Tabla del {n}: acierta 15' },
    // 4.0 (endgame)
    { id: 'hidden_5', type: 'hidden', target: 5, title: 'Descubre 5 factores ocultos (7 × ? = 56)', req: (i) => i.endgame },
  ],
  // Grupo 2: destrucción y pájaros
  smash: [
    { id: 'kills_10', type: 'kills', target: 10, title: 'Derrota 10 gremlins' },
    { id: 'kills_15', type: 'kills', target: 15, title: 'Derrota 15 gremlins' },
    { id: 'blocks_30', type: 'blocks', target: 30, title: 'Rompe 30 bloques' },
    { id: 'blocks_50', type: 'blocks', target: 50, title: 'Rompe 50 bloques' },
    // 2.0
    { id: 'kills_20', type: 'kills', target: 20, title: 'Derrota 20 enemigos' },
    { id: 'birds_3', type: 'birdTypes', target: 3, title: 'Lanza 3 pájaros diferentes', req: (i) => i.birds >= 3 },
    { id: 'cosmetic_3', type: 'cosmetic', target: 3, title: 'Lanza 3 pájaros con un cosmético puesto', req: (i) => i.cosmetics >= 1 },
    // 4.0 (endgame)
    { id: 'elite_2', type: 'elite', target: 2, title: 'Vence a 2 enemigos de élite', req: (i) => i.endgame },
  ],
  // Grupo 3: campaña y retos (premio mayor: cofre dorado)
  goal: [
    { id: 'stars_6', type: 'stars', target: 6, title: 'Consigue 6 estrellas' },
    { id: 'levels_3', type: 'levels', target: 3, title: 'Supera 3 niveles' },
    { id: 'three_1', type: 'threeStars', target: 1, title: 'Consigue 3 estrellas en un nivel' },
    { id: 'stars_9', type: 'stars', target: 9, title: 'Consigue 9 estrellas' },
    // 2.0
    { id: 'perfect_3', type: 'perfect', target: 3, title: 'Completa 3 niveles sin fallar' },
    { id: 'boss_1', type: 'boss', target: 1, title: 'Derrota a un jefe', req: (i) => i.levelsDone >= 4 },
    { id: 'challenge_1', type: 'challenge', target: 1, title: 'Gana una medalla en un Desafío' },
    // 3.0
    { id: 'pickup_1', type: 'pickup', target: 1, title: 'Encuentra un objeto oculto en un nivel', req: (i) => i.pickupsLeft > 0 && i.levelsDone >= 4 },
    { id: 'secretlevel_1', type: 'secretLevel', target: 1, title: 'Supera un nivel secreto', req: (i) => i.secretLevels > 0 },
    { id: 'discover_1', type: 'discover', target: 1, title: 'Descubre un enemigo nuevo', req: (i) => i.undiscovered > 0 && i.levelsDone >= 10 }, // INTEGRACIÓN 2.0: los enemigos nuevos aparecen desde 2-1
    // 4.0 (endgame)
    { id: 'tower_3', type: 'towerFloor', target: 3, title: 'Sube 3 pisos de la Torre del Caos', req: (i) => i.endgame },
    { id: 'survival_3', type: 'survivalWave', target: 3, title: 'Supera 3 oleadas de Supervivencia', req: (i) => i.endgame },
    { id: 'ascended_1', type: 'ascended', target: 1, title: 'Supera un nivel ascendido', req: (i) => i.ascended },
  ],
};

export const GROUP_REWARDS = {
  practice: { coins: 40, chest: 'wood' },
  smash: { coins: 40, chest: 'wood' },
  goal: { coins: 60, chest: 'gold' },
};

/** Misiones SEMANALES (más grandes; premio con cofre dorado) */
export const WEEKLY_GROUPS = {
  practice: [
    { id: 'w_answers_150', type: 'answers', target: 150, title: 'Resuelve 150 multiplicaciones' },
    { id: 'w_streak_15', type: 'streak', target: 15, title: 'Consigue una racha de 15 aciertos' },
    { id: 'w_table_40', type: 'table', target: 40, title: 'Practica la tabla del {n}: acierta 40' },
    { id: 'w_fast_50', type: 'fast', target: 50, title: 'Acierta 50 en menos de 3 segundos' },
    { id: 'w_hidden_20', type: 'hidden', target: 20, title: 'Descubre 20 factores ocultos (7 × ? = 56)', req: (i) => i.endgame },
  ],
  smash: [
    { id: 'w_kills_60', type: 'kills', target: 60, title: 'Derrota 60 enemigos' },
    { id: 'w_blocks_100', type: 'blocks', target: 100, title: 'Destruye 100 bloques' },
    { id: 'w_blocks_200', type: 'blocks', target: 200, title: 'Destruye 200 bloques' },
    { id: 'w_birds_5', type: 'birdTypes', target: 5, title: 'Usa 5 pájaros diferentes', req: (i) => i.birds >= 5 },
    { id: 'w_boss_2', type: 'boss', target: 2, title: 'Derrota a 2 jefes', req: (i) => i.levelsDone >= 4 },
    { id: 'w_elite_8', type: 'elite', target: 8, title: 'Vence a 8 enemigos de élite', req: (i) => i.endgame },
    { id: 'w_lair_1', type: 'lair', target: 1, title: 'Vence a un jefe en su guarida', req: (i) => i.lairs },
  ],
  goal: [
    { id: 'w_stars_30', type: 'stars', target: 30, title: 'Consigue 30 estrellas' },
    { id: 'w_three_5', type: 'threeStars', target: 5, title: 'Consigue 3 estrellas en 5 niveles' },
    { id: 'w_perfect_5', type: 'perfect', target: 5, title: 'Completa 5 niveles sin fallar' },
    { id: 'w_challenge_3', type: 'challenge', target: 3, title: 'Gana 3 medallas en los Desafíos' },
    { id: 'w_discover_3', type: 'discover', target: 3, title: 'Descubre 3 enemigos nuevos', req: (i) => i.undiscovered >= 3 && i.levelsDone >= 10 },
    // 3.0
    { id: 'w_pickup_3', type: 'pickup', target: 3, title: 'Encuentra 3 objetos ocultos en los niveles', req: (i) => i.pickupsLeft >= 3 && i.levelsDone >= 4 },
    { id: 'w_secretlevel_2', type: 'secretLevel', target: 2, title: 'Supera 2 niveles secretos', req: (i) => i.secretLevels >= 1 },
    { id: 'w_event_2', type: 'event', target: 2, title: 'Vive 2 sorpresas en los niveles', req: (i) => i.levelsDone >= 10 },
    { id: 'w_secret_1', type: 'secret', target: 1, title: 'Encuentra un objeto secreto', req: (i) => i.secretsLeft > 0 && i.levelsDone >= 10 },
    // 4.0 (endgame)
    { id: 'w_tower_10', type: 'towerFloor', target: 10, title: 'Sube 10 pisos de la Torre del Caos', req: (i) => i.endgame },
    { id: 'w_survival_8', type: 'survivalWave', target: 8, title: 'Supera 8 oleadas de Supervivencia', req: (i) => i.endgame },
    { id: 'w_ascended_3', type: 'ascended', target: 3, title: 'Supera 3 niveles ascendidos', req: (i) => i.ascended },
  ],
};

export const WEEKLY_REWARDS = {
  practice: { coins: 150, gems: 3, chest: 'gold' },
  smash: { coins: 150, gems: 3, chest: 'gold' },
  goal: { coins: 220, gems: 5, chest: 'gold' },
};

/** Tablas que pueden salir en "Practica la tabla del N" */
export const MISSION_TABLES = [2, 3, 4, 5, 6, 7, 8, 9];

export default MISSION_GROUPS;
