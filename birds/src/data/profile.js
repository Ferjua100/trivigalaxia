// PERFIL 4.0: catálogo de TÍTULOS y MARCOS (fundación; dueño a partir de la fase 2: agente `profile-ranks`,
// que añade más títulos, los rangos de endgame y sus recompensas). Núcleo: progression/Profile.js.
//
// Título: { id, name, description (cómo se consigue, para niños), rarity, auto?: condición que Profile comprueba solo }
//   auto: { type: 'boss', bossType: 'astrion' }          vencer a ese jefe
//         { type: 'bosses', n: 10 }                      n jefes vencidos (contador histórico)
//         { type: 'counter', key: 'correct', n: 500 }    contador de save.achievements.counters
//         { type: 'worlds2', n: 4 }                      mundos de la segunda campaña completados
//         { type: 'tower', floor: 20 }                   mejor piso de la Torre del Caos
//         { type: 'cosmetics', n: 60 }                   cosméticos conseguidos
//         { type: 'mastered', n: 11 }                    tablas dominadas (álbum matemático)
//         { type: 'survival', wave: 10 } · { type: 'lairs', n: 6 } · { type: 'ascendedWorlds', n: 1 }
//         { type: 'legendary', id } (desafío legendario superado) · { type: 'legendaryCount', n: 7 }
//         { type: 'rank', id: 'gold' }                   rango de endgame alcanzado (ese o uno superior)
//   Sin `auto` se concede a mano: Profile.grantTitle(id) (rangos, colecciones, desafíos legendarios…).
// Marco: { id (= clave de textura frame_*), name, description, rarity, auto? }

export const TITLES = [
  // ---- los siete de la petición ----
  { id: 'tables_master', name: 'Maestro de las Tablas', rarity: 'epic', group: 'learning', description: 'Domina todas las tablas del 2 al 12 en el álbum matemático.', auto: { type: 'mastered', n: 11 } },
  { id: 'fortress_breaker', name: 'Destructor de Fortalezas', rarity: 'rare', group: 'skill', description: 'Rompe 2000 bloques.', auto: { type: 'counter', key: 'blocks', n: 2000 } },
  { id: 'boss_hunter', name: 'Cazador de Jefes', rarity: 'epic', group: 'skill', description: 'Vence a 20 jefes.', auto: { type: 'bosses', n: 20 } },
  { id: 'legendary_collector', name: 'Coleccionista Legendario', rarity: 'legendary', group: 'collection', description: 'Consigue 60 cosméticos.', auto: { type: 'cosmetics', n: 60 } },
  { id: 'chaos_king', name: 'Rey del Caos', rarity: 'legendary', group: 'endgame', description: 'Llega al piso 20 de la Torre del Caos.', auto: { type: 'tower', floor: 20 } },
  { id: 'math_legend', name: 'Leyenda Matemática', rarity: 'legendary', group: 'learning', description: 'Acierta 2000 multiplicaciones.', auto: { type: 'counter', key: 'correct', n: 2000 } },
  { id: 'multiverse_legend', name: 'Leyenda del Multiverso', rarity: 'legendary', group: 'endgame', description: 'Derrota a Astrion, el Dios de las Estrellas.', auto: { type: 'boss', bossType: 'astrion' } },
  // ---- endgame (agente profile-ranks) ----
  { id: 'titan_slayer', name: 'Vencedor de Titanes', rarity: 'epic', group: 'endgame', description: 'Derrota a Kronos, el Titán de Piedra.', auto: { type: 'boss', bossType: 'kronos' } },
  { id: 'dragon_tamer', name: 'Domador de Dragones', rarity: 'epic', group: 'endgame', description: 'Derrota a Ignar, el Dragón Eterno.', auto: { type: 'boss', bossType: 'ignar' } },
  { id: 'chaos_walker', name: 'Caminante del Caos', rarity: 'epic', group: 'endgame', description: 'Derrota a Zerath, el Devorador de Mundos.', auto: { type: 'boss', bossType: 'zerath' } },
  { id: 'tower_climber', name: 'Escalador de la Torre', rarity: 'rare', group: 'endgame', description: 'Llega al piso 10 de la Torre del Caos.', auto: { type: 'tower', floor: 10 } },
  { id: 'survivor', name: 'Superviviente', rarity: 'rare', group: 'endgame', description: 'Aguanta 10 oleadas en Supervivencia.', auto: { type: 'survival', wave: 10 } },
  { id: 'lair_master', name: 'Señor de las Guaridas', rarity: 'legendary', group: 'endgame', description: 'Vence a los seis jefes adicionales en sus guaridas.', auto: { type: 'lairs', n: 6 } },
  { id: 'ascended_hero', name: 'Héroe Ascendido', rarity: 'legendary', group: 'endgame', description: 'Completa un mundo en su versión ascendida.', auto: { type: 'ascendedWorlds', n: 1 } },
  // ---- uno por desafío legendario (recompensa exclusiva del reto) ----
  { id: 'ch_specialist', name: 'Especialista', rarity: 'epic', group: 'challenge', description: 'Supera el desafío «Especialista».', auto: { type: 'legendary', id: 'one_bird_five' } },
  { id: 'ch_untouchable', name: 'Intocable', rarity: 'legendary', group: 'challenge', description: 'Supera el desafío «Intocable».', auto: { type: 'legendary', id: 'boss_no_damage' } },
  { id: 'ch_streak', name: 'Mente Imparable', rarity: 'epic', group: 'challenge', description: 'Supera el desafío «Racha imparable».', auto: { type: 'legendary', id: 'streak_20' } },
  { id: 'ch_demolisher', name: 'Demoledor Exprés', rarity: 'epic', group: 'challenge', description: 'Supera el desafío «Demolición exprés».', auto: { type: 'legendary', id: 'two_shots' } },
  { id: 'ch_pure', name: 'Puro Talento', rarity: 'epic', group: 'challenge', description: 'Supera el desafío «A pico y pala».', auto: { type: 'legendary', id: 'no_abilities' } },
  { id: 'ch_elites', name: 'Azote de Élites', rarity: 'epic', group: 'challenge', description: 'Supera el desafío «Cazador de élites».', auto: { type: 'legendary', id: 'elite_gauntlet' } },
  { id: 'ch_lightning', name: 'Más Rápido que la Luz', rarity: 'legendary', group: 'challenge', description: 'Supera el desafío «Contrarreloj legendario».', auto: { type: 'legendary', id: 'legend_boss_time' } },
  { id: 'challenge_legend', name: 'Leyenda de los Desafíos', rarity: 'legendary', group: 'challenge', description: 'Supera los siete desafíos legendarios.', auto: { type: 'legendaryCount', n: 7 } },
  // ---- rangos de endgame ----
  { id: 'rank_gold_star', name: 'Estrella Dorada', rarity: 'rare', group: 'rank', description: 'Alcanza el rango Oro.', auto: { type: 'rank', id: 'gold' } },
  { id: 'rank_diamond_heart', name: 'Corazón de Diamante', rarity: 'epic', group: 'rank', description: 'Alcanza el rango Diamante.', auto: { type: 'rank', id: 'diamond' } },
  { id: 'rank_grand_master', name: 'Gran Maestro', rarity: 'epic', group: 'rank', description: 'Alcanza el rango Maestro.', auto: { type: 'rank', id: 'master' } },
  { id: 'rank_living_legend', name: 'Leyenda Viviente', rarity: 'legendary', group: 'rank', description: 'Alcanza el rango Leyenda.', auto: { type: 'rank', id: 'legend' } },
  { id: 'rank_supreme', name: 'Leyenda Suprema', rarity: 'legendary', group: 'rank', description: 'Alcanza el rango Leyenda Suprema.', auto: { type: 'rank', id: 'supreme' } },
];

export const FRAMES = [
  { id: 'frame_bronze', name: 'Marco de bronce', rarity: 'common', description: 'Recompensa del rango Bronce.', auto: { type: 'rank', id: 'bronze' } },
  { id: 'frame_silver', name: 'Marco de plata', rarity: 'common', description: 'Recompensa del rango Plata.', auto: { type: 'rank', id: 'silver' } },
  { id: 'frame_gold', name: 'Marco de oro', rarity: 'rare', description: 'Recompensa del rango Oro.', auto: { type: 'rank', id: 'gold' } },
  { id: 'frame_platinum', name: 'Marco de platino', rarity: 'rare', description: 'Recompensa del rango Platino.', auto: { type: 'rank', id: 'platinum' } },
  { id: 'frame_diamond', name: 'Marco de diamante', rarity: 'epic', description: 'Recompensa del rango Diamante.', auto: { type: 'rank', id: 'diamond' } },
  { id: 'frame_master', name: 'Marco de maestro', rarity: 'epic', description: 'Recompensa del rango Maestro.', auto: { type: 'rank', id: 'master' } },
  { id: 'frame_legend', name: 'Marco de leyenda', rarity: 'legendary', description: 'Recompensa del rango Leyenda.', auto: { type: 'rank', id: 'legend' } },
  { id: 'frame_supreme', name: 'Marco supremo', rarity: 'legendary', description: 'Recompensa del rango Leyenda Suprema.', auto: { type: 'rank', id: 'supreme' } },
  { id: 'frame_titan', name: 'Marco del titán', rarity: 'epic', description: 'Derrota a Kronos, el Titán de Piedra.', auto: { type: 'boss', bossType: 'kronos' } },
  { id: 'frame_dragon', name: 'Marco del dragón', rarity: 'epic', description: 'Derrota a Ignar, el Dragón Eterno.', auto: { type: 'boss', bossType: 'ignar' } },
  { id: 'frame_chaos', name: 'Marco del caos', rarity: 'legendary', description: 'Derrota a Zerath, el Devorador de Mundos.', auto: { type: 'boss', bossType: 'zerath' } },
  { id: 'frame_cosmic', name: 'Marco cósmico', rarity: 'legendary', description: 'Derrota a Astrion, el Dios de las Estrellas.', auto: { type: 'boss', bossType: 'astrion' } },
];

// RANGOS DE ENDGAME, de menor a mayor. Se sube de uno en uno y nunca se baja (progression/Ranks.js).
//   objectives: [{ kind: 'skill' | 'constancy' | 'learning', metric (Ranks.METRICS), target, text }]
//     Cada rango mezcla HABILIDAD (estrellas, jefes, torre, supervivencia, desafíos), CONSTANCIA (días distintos de
//     juego: pocos, nunca «horas») y APRENDIZAJE (tablas dominadas, precisión, rachas).
//   reward: { coins, gems, cosmetics: [ids], titles: [ids], chest: categoría }
//     El marco (frame) y los títulos se conceden con su condición `auto: {type: 'rank'}`; el cofre lo entrega
//     progression/index.js al oír 'profile:rank'; monedas, gemas y cosméticos los da Ranks.promote().
const O = (kind, metric, target, text) => ({ kind, metric, target, text });
export const RANKS = [
  {
    id: 'bronze', name: 'Bronce', texture: 'rank_bronze', frame: 'frame_bronze', color: 0xcd7f32,
    objectives: [O('skill', 'c2Stars', 9, 'Consigue 9 estrellas en los mundos legendarios'), O('learning', 'mastered', 2, 'Domina 2 tablas de multiplicar'), O('learning', 'streak', 8, 'Encadena 8 aciertos seguidos'), O('constancy', 'days', 2, 'Juega 2 días distintos')],
    reward: { coins: 200, gems: 2, chest: 'silver' },
  },
  {
    id: 'silver', name: 'Plata', texture: 'rank_silver', frame: 'frame_silver', color: 0xb0bec5,
    objectives: [O('skill', 'worlds2', 1, 'Completa El Abismo de los Titanes'), O('skill', 'c2Stars', 30, 'Consigue 30 estrellas en los mundos legendarios'), O('skill', 'tower', 5, 'Llega al piso 5 de la Torre del Caos'), O('learning', 'mastered', 4, 'Domina 4 tablas de multiplicar'), O('learning', 'accuracy', 75, 'Acierta el 75 % de tus multiplicaciones'), O('constancy', 'days', 3, 'Juega 3 días distintos')],
    reward: { coins: 300, gems: 4, chest: 'silver' },
  },
  {
    id: 'gold', name: 'Oro', texture: 'rank_gold', frame: 'frame_gold', color: 0xffc93c,
    objectives: [O('skill', 'worlds2', 2, 'Completa 2 mundos legendarios'), O('skill', 'c2Stars', 60, 'Consigue 60 estrellas en los mundos legendarios'), O('skill', 'survival', 5, 'Aguanta 5 oleadas en Supervivencia'), O('skill', 'legendary', 1, 'Supera 1 desafío legendario'), O('learning', 'mastered', 6, 'Domina 6 tablas de multiplicar'), O('learning', 'streak', 12, 'Encadena 12 aciertos seguidos'), O('constancy', 'days', 5, 'Juega 5 días distintos')],
    reward: { coins: 450, gems: 6, chest: 'gold', cosmetics: ['aura4_stars'], titles: ['rank_gold_star'] },
  },
  {
    id: 'platinum', name: 'Platino', texture: 'rank_platinum', frame: 'frame_platinum', color: 0x80deea,
    objectives: [O('skill', 'worlds2', 3, 'Completa 3 mundos legendarios'), O('skill', 'c2Stars', 90, 'Consigue 90 estrellas en los mundos legendarios'), O('skill', 'tower', 10, 'Llega al piso 10 de la Torre del Caos'), O('skill', 'lairs', 2, 'Vence a 2 jefes en sus guaridas'), O('skill', 'legendary', 2, 'Supera 2 desafíos legendarios'), O('learning', 'mastered', 8, 'Domina 8 tablas de multiplicar'), O('learning', 'accuracy', 80, 'Acierta el 80 % de tus multiplicaciones')],
    reward: { coins: 600, gems: 8, chest: 'gold' },
  },
  {
    id: 'diamond', name: 'Diamante', texture: 'rank_diamond', frame: 'frame_diamond', color: 0x4fc3f7,
    objectives: [O('skill', 'worlds2', 4, 'Completa los 4 mundos legendarios'), O('skill', 'c2Stars', 120, 'Consigue 120 estrellas en los mundos legendarios'), O('skill', 'survival', 8, 'Aguanta 8 oleadas en Supervivencia'), O('skill', 'legendary', 3, 'Supera 3 desafíos legendarios'), O('learning', 'mastered', 9, 'Domina 9 tablas de multiplicar'), O('learning', 'streak', 15, 'Encadena 15 aciertos seguidos'), O('constancy', 'days', 7, 'Juega 7 días distintos')],
    reward: { coins: 800, gems: 10, chest: 'epic', titles: ['rank_diamond_heart'] },
  },
  {
    id: 'master', name: 'Maestro', texture: 'rank_master', frame: 'frame_master', color: 0xab47bc,
    objectives: [O('skill', 'ascStars', 20, 'Consigue 20 estrellas ascendidas'), O('skill', 'lairs', 4, 'Vence a 4 jefes en sus guaridas'), O('skill', 'tower', 15, 'Llega al piso 15 de la Torre del Caos'), O('skill', 'legendary', 5, 'Supera 5 desafíos legendarios'), O('learning', 'mastered', 10, 'Domina 10 tablas de multiplicar'), O('learning', 'accuracy', 85, 'Acierta el 85 % de tus multiplicaciones')],
    reward: { coins: 1000, gems: 12, chest: 'epic', titles: ['rank_grand_master'] },
  },
  {
    id: 'legend', name: 'Leyenda', texture: 'rank_legend', frame: 'frame_legend', color: 0xff7043,
    objectives: [O('skill', 'ascStars', 60, 'Consigue 60 estrellas ascendidas'), O('skill', 'lairs', 6, 'Vence a los 6 jefes en sus guaridas'), O('skill', 'tower', 20, 'Llega al piso 20 de la Torre del Caos'), O('skill', 'survival', 12, 'Aguanta 12 oleadas en Supervivencia'), O('skill', 'legendary', 6, 'Supera 6 desafíos legendarios'), O('learning', 'mastered', 11, 'Domina las 11 tablas (del 2 al 12)'), O('learning', 'streak', 20, 'Encadena 20 aciertos seguidos'), O('constancy', 'days', 10, 'Juega 10 días distintos')],
    reward: { coins: 1500, gems: 16, chest: 'legend', cosmetics: ['skin4_astrion'], titles: ['rank_living_legend'] },
  },
  {
    id: 'supreme', name: 'Leyenda Suprema', texture: 'rank_supreme', frame: 'frame_supreme', color: 0xffd54f,
    objectives: [O('skill', 'ascWorlds', 4, 'Completa los 4 mundos ascendidos'), O('skill', 'ascStars', 120, 'Consigue 120 estrellas ascendidas'), O('skill', 'tower', 25, 'Llega al piso 25 de la Torre del Caos'), O('skill', 'survival', 15, 'Aguanta 15 oleadas en Supervivencia'), O('skill', 'legendary', 7, 'Supera los 7 desafíos legendarios'), O('learning', 'accuracy', 90, 'Acierta el 90 % de tus multiplicaciones'), O('constancy', 'days', 14, 'Juega 14 días distintos')],
    reward: { coins: 2500, gems: 25, chest: 'legend', titles: ['rank_supreme'] },
  },
];

/** Nombre y color de cada tipo de objetivo de rango */
export const OBJECTIVE_KINDS = {
  skill: { name: 'Habilidad', color: 0xff8a00, hex: '#C25E00' },
  constancy: { name: 'Constancia', color: 0x3a8ee6, hex: '#2364B0' },
  learning: { name: 'Aprendizaje', color: 0x2ecc71, hex: '#1E9E54' },
};

/** Colores de rareza para títulos y marcos */
export const RARITY_HEX = { common: '#6B7075', rare: '#2364B0', epic: '#7E57C2', legendary: '#D98A00' };

export const getTitle = (id) => TITLES.find((t) => t.id === id) || null;
export const getFrame = (id) => FRAMES.find((f) => f.id === id) || null;
export const getRank = (id) => RANKS.find((r) => r.id === id) || null;
export const rankIndex = (id) => RANKS.findIndex((r) => r.id === id);

/** Registro en caliente (otros agentes pueden añadir títulos/marcos desde su archivo de datos) */
export function registerTitle(def) {
  if (def && def.id && !getTitle(def.id)) TITLES.push(def);
  return getTitle(def && def.id);
}
export function registerFrame(def) {
  if (def && def.id && !getFrame(def.id)) FRAMES.push(def);
  return getFrame(def && def.id);
}

export default { TITLES, FRAMES, RANKS, OBJECTIVE_KINDS, RARITY_HEX };
