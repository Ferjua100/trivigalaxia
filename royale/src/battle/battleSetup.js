// Prepara la configuración de un combate a partir de los parámetros de la pantalla (lógica pura, testeable).
import { createRng, hashString } from '../core/rng.js';
import { createBattleEngine } from './battleEngine.js';
import { createAIController, buildAIDeck, aiPoolFor } from './ai.js';
import { getModeHandler } from './modes/index.js';
import { buildLadderMatch, cardRoles } from './ladder.js';
import { troopDef, defaultTroopId, legacyTowerLevel, pickAiTowerTroop, troopMaxLevel } from './towerTroops.js';
import { SKILL_OF } from './ai.js';
import { cardMaxLevel } from '../cards/cardSystem.js';
import { draftParamProblem, applyDraftPlayer, applyDraftConfig } from '../draft/draftBattle.js';

// params: { modeId, arenaId, difficulty, bossId?, raceStage?, aiDeck?, modifiers?, seed?,
//           draft?: { mode, seed, decks: [[8],[8]] } (Elección: solo classic/touchdown; mazos de la elección y todo a nivel 9) }
// player: { deck: [8 ids], levels: {id: lvl}, level (nivel de jugador), name, unlockedArenas: [ids], trophies?,
//          towerTroop?: { id, level } (tropa de torre elegida; su nivel = nivel de las 3 torres) }
// Subida de trofeos (handler 'ladder'): el rival, su mazo, su habilidad y sus niveles salen de los trofeos (ladder.js).
export function buildBattleConfig(content, params = {}, player = {}) {
  const modesById = content.modesById || {};
  const mode = modesById[params.modeId] || modesById.classic || { id: params.modeId || 'classic', handler: 'classic', rules: {} };
  const handlerId = mode.handler || 'classic';
  // Elección (design/draft §3.2): solo en Batalla libre (modo «classic») y Touchdown, y solo si los datos son válidos.
  // Sin params.draft no cambia nada (la configuración de siempre, byte a byte).
  const draft = params.draft && ((mode.id === 'classic' && handlerId === 'classic') || handlerId === 'touchdown')
    && !draftParamProblem(content, params.draft) ? params.draft : null;
  if (draft) ({ params, player } = applyDraftPlayer(content, params, player, draft));
  const arenas = content.arenas || [];
  const arena = content.arenasById?.[params.arenaId] || arenas[0] || { id: 'arena', theme: {} };
  const seed = params.seed ?? ((hashString(`${Date.now()}_${Math.random()}`) >>> 0));
  const rng = createRng(seed ^ 0x2545f491);
  // Etapa de carrera
  const stage = params.raceStage != null ? arena.race?.stages?.[params.raceStage] : null;
  const modifiers = { ...(stage?.modifiers || {}), ...(params.modifiers || {}) };
  const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id];
  const playerDeck = (player.deck || []).filter((id) => defOf(id));
  // Torres: nivel = nivel de la tropa de torre elegida (sin tropa en la partida: el nivel automático antiguo).
  // Las batallas de práctica del tutorial usan siempre la tropa por defecto a nivel 1 en los dos bandos.
  const sc = content.progression?.towers?.scaling || {};
  const isTutorial = handlerId === 'tutorial';
  const maxTroopLevel = troopMaxLevel(content);
  const myTroopId = isTutorial ? defaultTroopId(content) : (troopDef(content, player.towerTroop?.id)?.id || defaultTroopId(content));
  const playerTowerLevel = isTutorial ? 1
    : Math.max(1, Math.min(maxTroopLevel, Math.round(player.towerTroop?.level || legacyTowerLevel(player.level || 1, sc))));
  // Subida de trofeos: el nivel de torres del rival se empareja con el de TUS torres (tu tropa, ±1; ladderTowerLevel).
  // El nivel «esperado» para tu nivel de jugador solo lo empuja un poco: probar una tropa nueva no es una trampa y
  // mejorarla por encima de lo normal da algo de ventaja.
  const opponent = handlerId === 'ladder'
    ? buildLadderMatch(content, { seed, player: { trophies: player.trophies || 0, deck: playerDeck, levels: player.levels ?? 1, level: player.level || 1,
      towerLevel: playerTowerLevel, expectedTowerLevel: legacyTowerLevel(player.level || 1, sc) } })
    : null;
  const difficulty = opponent ? opponent.difficulty : (params.difficulty || stage?.aiDifficulty || arena.aiDifficulty || 'normal');
  // Nivel de la IA: el de la arena/etapa (+ bonus), con el tope de nivel de carta del contenido (cardLevels.max, 12).
  const maxCardLevel = cardMaxLevel(content);
  const aiLevel = opponent ? opponent.cardLevel : Math.max(1, Math.min(maxCardLevel, (stage?.aiLevel || arena.aiLevel || 1) + (modifiers.aiLevelBonus || 0)));
  const aiDeck = opponent && !params.aiDeck?.length ? opponent.deck
    : params.aiDeck?.length ? params.aiDeck.filter((id) => defOf(id)) : buildAIDeck(aiPoolFor(arena.aiDeckPool?.length ? arena.aiDeckPool : playerDeck, defOf, difficulty), defOf, rng);
  const boss = handlerId === 'boss' ? (content.bossesById?.[params.bossId || arena.boss] || null) : null;
  // Supervivencia: enemigos y jefes de las arenas desbloqueadas.
  const unlocked = player.unlockedArenas?.length ? player.unlockedArenas : [arena.id];
  const unlockedDefs = arenas.filter((a) => unlocked.includes(a.id));
  const enemyPool = [...new Set(unlockedDefs.flatMap((a) => a.enemies || []))].filter((id) => content.enemiesById?.[id]);
  const bossPool = [...new Set(unlockedDefs.map((a) => a.boss).filter((id) => content.bossesById?.[id]))];
  const handler = getModeHandler(handlerId);
  // Dificultad del jefe: vida según la dificultad elegida.
  const bossHpMult = (BOSS_HP_MULT[difficulty] ?? 1) * (modifiers.bossHpMult || 1);
  // Tropa de torre del rival: Subida de trofeos → la elige ladder.js; resto → una de las desbloqueadas en esa arena.
  const aiTroopId = isTutorial ? defaultTroopId(content)
    : opponent?.towerTroop || pickAiTowerTroop(content, { arena, deck: aiDeck, skill: SKILL_OF[difficulty] ?? 0.5, roleOf: cardRoles, seed: seed ^ 0x51ed27 });
  const aiTowerLevel = isTutorial ? 1 : Math.max(1, Math.min(maxTroopLevel, opponent ? opponent.towerLevel : aiLevel));
  const towerTroops = [troopDef(content, myTroopId), troopDef(content, aiTroopId)];
  const names = [player.name || 'Tú', params.opponentName || opponent?.name || (boss ? boss.name : handlerId === 'survival' ? 'Hordas de monstruos' : aiName(arena, difficulty, rng))];
  const base = {
    content, mode, arena, seed, handlerId, difficulty, modifiers, boss,
    decks: [playerDeck, handler.usesAI === false ? [] : aiDeck],
    levels: [player.levels || 1, aiLevel],
    towerLevels: [playerTowerLevel, aiTowerLevel],
    // Tropas de torre de cada bando (definiciones; null = torre lateral clásica) y sus ids para la interfaz.
    towerTroops, towerTroopIds: [towerTroops[0]?.id || null, towerTroops[1]?.id || null],
    names,
    opponentPortrait: boss ? (boss.portrait || null) : AI_PORTRAITS[names[1]] ? `assets/avatars/${AI_PORTRAITS[names[1]]}.webp` : null,
    aiLevel, usesAI: handler.usesAI !== false,
    // Subida de trofeos: rival emparejado por trofeos ({ name, trophies, level, skill, deck, archetype… }) y habilidad 0..1.
    opponent, aiSkill: opponent ? opponent.skill : null, playerTrophies: opponent ? Math.max(0, Math.round(player.trophies || 0)) : null,
    enemyPool: enemyPool.length ? enemyPool : null,
    bossPool: bossPool.length ? bossPool : null,
    mathTables: arena.mathFocus?.tables || null,
    bossHpMult, bossLevel: aiLevel, waveLevelBase: Math.max(0, aiLevel - 2),
    raceStage: stage ? params.raceStage : null, raceTotal: stage ? (arena.race?.stages?.length || 0) : 0,
    // Reglas extra de este combate (p. ej. batallas de práctica) y datos del tutorial.
    rules: params.rules || undefined, tutorial: params.tutorial || null,
  };
  // 3.0 (§5): el modo puede cambiar la configuración (Touchdown: sin torres, IA, estadio…). Sin hook → la clásica tal cual.
  if (typeof handler.buildConfig !== 'function') return draft ? applyDraftConfig(content, base, draft) : base;
  const extra = handler.buildConfig(content, params, player, base) || {};
  const out = { ...base, ...extra };
  return draft ? applyDraftConfig(content, out, draft) : out;
}

export const BOSS_HP_MULT = { easy: 0.75, normal: 1, hard: 1.3 };
const AI_NAMES = ['Caballero Cifras', 'Duquesa Decena', 'Barón Bisiesto', 'Lady Logaritmo', 'Sir Sumando', 'Capitana Centena', 'Mago Múltiplo', 'Pirata Producto', 'Conde Cociente', 'Reina Resta'];
// Retrato ilustrado de cada rival de la IA (reutiliza los avatares del juego).
export const AI_PORTRAITS = {
  'Caballero Cifras': 'avatar_caballero_dorado', 'Duquesa Decena': 'avatar_hada', 'Barón Bisiesto': 'avatar_pinguino', 'Lady Logaritmo': 'avatar_maga',
  'Sir Sumando': 'avatar_robotin', 'Capitana Centena': 'avatar_exploradora', 'Mago Múltiplo': 'avatar_dragoncito', 'Mago Multiplo': 'avatar_dragoncito', 'Pirata Producto': 'avatar_pirata',
  'Conde Cociente': 'avatar_ninja', 'Reina Resta': 'avatar_unicornio',
};
function aiName(arena, difficulty, rng) { return AI_NAMES[rng.int(0, AI_NAMES.length - 1)]; }

// Crea el motor y añade la IA si el modo la usa. aiForPlayer → la IA también juega por el bando 0 (simulaciones).
// 3.0 (§5): si el modo trae createControllers (Touchdown), él pone los controladores; si no, los clásicos de siempre.
export function createBattle(config, opts = {}) {
  const { aiForPlayer = false, playerDifficulty = 'normal', playerSkill = null } = opts || {};
  const engine = createBattleEngine(config);
  const handler = getModeHandler(config.handlerId || config.mode?.handler || 'classic');
  if (typeof handler.createControllers === 'function') {
    handler.createControllers(engine, config, { aiForPlayer, playerDifficulty, playerSkill });
    return engine;
  }
  if (config.usesAI) engine.addController(createAIController({ side: 1, difficulty: config.difficulty, skill: config.aiSkill ?? null, seed: config.seed }));
  if (aiForPlayer) engine.addController(createAIController({ side: 0, difficulty: playerDifficulty, skill: playerSkill, seed: (config.seed * 31 + 7) >>> 0 }));
  return engine;
}
