// De lo elegido a la configuración de un combate (sin pantalla). Copia recortada: solo la batalla contra la máquina.
//
// Los ajustes de cada nivel salen de content.rivales[dificultad] (shared/torres/datos/rivales.json):
//   skill              0..1, lo bien que juega la máquina (ver profileForSkill en ai.js); sin él, la de su dificultad
//   aiElixirMult       parte de la energía que recibe la máquina, además de la de su habilidad
// Las cartas de los dos lados van siempre al mismo nivel: aquí no se toca.
import { hashString } from '../core/rng.js';
import { createBattleEngine } from './battleEngine.js';
import { createAIController } from './ai.js';
import { getModeHandler } from './modes/index.js';
import { troopDef, defaultTroopId, troopMaxLevel } from './towerTroops.js';

const MAX_CARD_LEVEL = 12;

// params: { arenaId, difficulty: 'easy'|'normal'|'hard', seed, aiDeck: [8 ids], opponentName?, modifiers?, rules? }
// player: { deck: [8 ids], levels, name }
export function buildBattleConfig(content, params = {}, player = {}) {
  const mode = content.modesById?.classic || { id: 'classic', handler: 'classic', rules: {} };
  const arenas = content.arenas || [];
  const arena = content.arenasById?.[params.arenaId] || arenas[0] || { id: 'arena', theme: {} };
  const seed = params.seed ?? ((hashString(`${Date.now()}_${Math.random()}`) >>> 0));
  const difficulty = params.difficulty || arena.aiDifficulty || 'normal';
  const ajuste = content.rivales?.[difficulty] || {};
  const modifiers = { ...(ajuste.aiElixirMult ? { aiElixirMult: ajuste.aiElixirMult } : {}), ...(params.modifiers || {}) };
  const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id];
  const troopId = defaultTroopId(content);
  const aiLevel = Math.max(1, Math.min(MAX_CARD_LEVEL, (arena.aiLevel || 1) + (modifiers.aiLevelBonus || 0)));
  const towerTroops = [troopDef(content, troopId), troopDef(content, troopId)];
  return {
    content, mode, arena, seed, handlerId: 'classic', difficulty, modifiers, boss: null,
    decks: [(player.deck || []).filter((id) => defOf(id)), (params.aiDeck || []).filter((id) => defOf(id))],
    levels: [player.levels || 1, aiLevel],
    towerLevels: [1, Math.max(1, Math.min(troopMaxLevel(content), aiLevel))],
    towerTroops, towerTroopIds: [towerTroops[0]?.id || null, towerTroops[1]?.id || null],
    names: [player.name || 'Tú', params.opponentName || 'La máquina'],
    aiLevel, usesAI: true, aiSkill: params.aiSkill ?? ajuste.skill ?? null,
    rules: params.rules || undefined,
  };
}

// Crea el motor y pone a jugar a la máquina. aiForPlayer: que juegue también por el lado 0 (para las pruebas).
export function createBattle(config, opts = {}) {
  const { aiForPlayer = false, playerDifficulty = 'normal', playerSkill = null } = opts || {};
  const engine = createBattleEngine(config);
  const handler = getModeHandler('classic');
  if (config.usesAI && handler.usesAI !== false) engine.addController(createAIController({ side: 1, difficulty: config.difficulty, skill: config.aiSkill ?? null, seed: config.seed }));
  if (aiForPlayer) engine.addController(createAIController({ side: 0, difficulty: playerDifficulty, skill: playerSkill, seed: (config.seed * 31 + 7) >>> 0 }));
  return engine;
}
