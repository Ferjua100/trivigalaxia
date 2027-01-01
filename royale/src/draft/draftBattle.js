// ELECCIÓN (draft): arranque de una batalla local con los mazos de la elección (design/draft/ARCHITECTURE.md §3.1).
// Puro. El motor no se toca: solo cambian los mazos y los niveles de la configuración (todo a nivel 9).
import { DRAFT_MODES, draftConfig } from './draft.js';
import { troopMaxLevel } from '../battle/towerTroops.js';
import { cardMaxLevel } from '../cards/cardSystem.js';

const defOf = (content, id) => content?.cardsById?.[id] || null;

/** params.draft válido para una batalla local: { mode, seed, decks: [[8],[8]] }. → null | motivo */
export function draftParamProblem(content, d) {
  if (!d || typeof d !== 'object') return 'sin datos';
  if (!DRAFT_MODES.includes(d.mode)) return 'modo';
  if (!Array.isArray(d.decks) || d.decks.length !== 2) return 'mazos';
  const all = [];
  for (const deck of d.decks) {
    if (!Array.isArray(deck) || deck.length !== 8) return 'mazo incompleto';
    for (const id of deck) { if (typeof id !== 'string' || !defOf(content, id)) return 'carta desconocida'; all.push(id); }
  }
  if (new Set(all).size !== 16) return 'cartas repetidas';
  return null;
}

/** Nivel de las cartas de la Elección (9, sin pasar del máximo del contenido). */
export function draftLevel(content) {
  return Math.max(1, Math.min(cardMaxLevel(content), draftConfig(content).level));
}

/** Jugador y parámetros con el mazo de Elección (antes de construir la configuración). No muta. */
export function applyDraftPlayer(content, params, player, d) {
  const level = draftLevel(content);
  return {
    params: { ...params, aiDeck: d.decks[1].slice() },
    player: { ...player, deck: d.decks[0].slice(), levels: level, towerTroop: { id: player?.towerTroop?.id ?? null, level } },
  };
}

/** Fuerza mazos y niveles en la configuración ya construida (después del gancho del modo). No muta. */
export function applyDraftConfig(content, config, d) {
  const level = draftLevel(content);
  const tower = Math.max(1, Math.min(troopMaxLevel(content), level));
  return {
    ...config,
    decks: [d.decks[0].slice(), d.decks[1].slice()],
    levels: [level, level],
    aiLevel: level, bossLevel: level,
    towerLevels: config.handlerId === 'touchdown' ? [1, 1] : [tower, tower],
    draft: { level, seed: d.seed ?? null, mode: d.mode },
  };
}
