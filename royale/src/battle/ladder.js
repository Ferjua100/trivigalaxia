// Subida de trofeos (modo «ladder»): emparejamiento por trofeos, habilidad de la IA, mazo del rival, niveles justos
// y cambio de trofeos con suelos de arena. Todo es lógica pura y determinista (misma semilla → mismo rival).
//
//   buildLadderMatch(content, { trophies, player, seed }) → opponent
//   ladderTrophyDelta({ result, trophies, opponentTrophies, arena, floor, rnd }) → { delta, after, floorHit }
import { createRng } from '../core/rng.js';
import { isExclusiveCard } from '../core/util.js';
import { SKILL_OF } from './ai.js';
import { pickAiTowerTroop, ladderTowerLevel } from './towerTroops.js';
import { DEFAULT_CARD_LEVELS, cardMaxLevel } from '../cards/cardSystem.js';
import { levelConfig } from '../progression/playerLevel.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clamp01 = (v) => clamp(Number(v) || 0, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ Arenas y suelos

/** Arena que corresponde a unos trofeos (la más alta cuyo umbral se alcanza). arenas ordenadas. */
export function arenaForTrophies(arenas = [], trophies = 0) {
  let cur = arenas[0] || null;
  for (const a of arenas) if ((a.trophiesRequired || 0) <= trophies) cur = a;
  return cur;
}

/**
 * Suelo de trofeos (como en Clash Royale): nunca bajas del umbral de la arena más alta que has alcanzado.
 * reached = ids de arenas desbloqueadas (o el récord de trofeos, si es un número).
 */
export function arenaFloor(arenas = [], reached = []) {
  if (typeof reached === 'number') return arenaForTrophies(arenas, reached)?.trophiesRequired || 0;
  let floor = 0;
  for (const a of arenas) if (reached.includes(a.id)) floor = Math.max(floor, a.trophiesRequired || 0);
  return floor;
}

/**
 * Suelo que se aplica de verdad con unos trofeos dados. Normalmente es el suelo guardado (arena más alta alcanzada). Pero una
 * partida 1.x migrada puede tener los trofeos POR DEBAJO de ese suelo (récord alto, trofeos que habían bajado): entonces el suelo
 * es el umbral de la arena en la que están sus trofeos (nunca por encima de los trofeos), para que perder reste como siempre y
 * nunca salga «no bajarás de 5.000» mientras tienes 3.400.
 */
export function effectiveFloor(arenas = [], fullFloor = 0, trophies = 0) {
  const full = Math.max(0, Number(fullFloor) || 0);
  const t = Math.max(0, Number(trophies) || 0);
  if (t >= full) return full;
  return Math.min(full, arenaForTrophies(arenas, t)?.trophiesRequired || 0);
}

// ------------------------------------------------------------------ Habilidad de la IA

/** Trofeos → habilidad 0..1 (continua). cfg = content.aiDecks.skill { zeroAt, fullAt, curve }. */
export function skillForTrophies(trophies = 0, cfg = {}) {
  // 2.0: «points» [[copas, habilidad], …] (ordenados) → interpolación lineal por tramos; sin points, la fórmula de siempre.
  const pts = Array.isArray(cfg.points) ? cfg.points.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])).sort((a, b) => a[0] - b[0]) : null;
  if (pts && pts.length >= 2) {
    const t = Number(trophies) || 0;
    if (t <= pts[0][0]) return Math.round(clamp01(pts[0][1]) * 1000) / 1000;
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i][0]) {
        const [x0, y0] = pts[i - 1]; const [x1, y1] = pts[i];
        return Math.round(clamp01(y0 + (y1 - y0) * ((t - x0) / Math.max(1e-9, x1 - x0))) * 1000) / 1000;
      }
    }
    return Math.round(clamp01(pts[pts.length - 1][1]) * 1000) / 1000;
  }
  const zero = cfg.zeroAt ?? 0; const full = cfg.fullAt ?? 4800;
  const t = clamp01((trophies - zero) / Math.max(1, full - zero));
  return Math.round(Math.pow(t, cfg.curve ?? 1) * 1000) / 1000;
}

/** Dificultad «de etiqueta» más cercana a una habilidad (para misiones, desafíos y textos antiguos). */
export function difficultyForSkill(skill) {
  const s = clamp01(skill);
  return s < (SKILL_OF.easy + SKILL_OF.normal) / 2 ? 'easy' : s < (SKILL_OF.normal + SKILL_OF.hard) / 2 ? 'normal' : 'hard';
}

// ------------------------------------------------------------------ Roles de las cartas

export const ROLES = ['winCondition', 'tank', 'splash', 'airDefense', 'spell', 'cheap', 'support'];
/** Cuántas cartas de un rol hacen falta para darlo por cubierto (un mazo sólido lleva 2 antiaéreos y 2 baratas). */
export const ROLE_MIN = { airDefense: 2, cheap: 2 };
export const ROLE_LABEL = { winCondition: 'Rompetorres', tank: 'Tanque', splash: 'Daño en área', airDefense: 'Defensa aérea', spell: 'Hechizo', cheap: 'Carta barata', support: 'Apoyo a distancia' };

/** Roles de una carta (o enemigo) según sus estadísticas. */
export function cardRoles(d) {
  if (!d) return [];
  const r = [];
  const targets = d.targets || [];
  const hpTotal = (d.stats?.hp || 0) * Math.max(1, d.count || 1);
  if (d.type === 'spell') r.push('spell');
  if (d.type === 'troop' && targets.includes('buildings')) r.push('winCondition');
  if (d.type === 'troop' && hpTotal >= 1500) r.push('tank');
  if ((d.type !== 'spell' && (d.stats?.splashRadius || 0) > 0) || (d.type === 'spell' && (d.stats?.spell?.damage || 0) > 0 && (d.stats?.spell?.radius || 0) >= 2 && d.stats.spell.effect !== 'heal')) r.push('splash');   // 3.8: curar no es daño en área
  if (d.type !== 'spell' && targets.includes('air')) r.push('airDefense');
  if ((d.cost ?? 3) <= 2) r.push('cheap');
  if (d.type === 'troop' && (d.stats?.range || 0) > 2 && !targets.includes('buildings')) r.push('support');
  return r;
}

/** Cuántos de los 7 roles cubre un mazo (0..7), con los mínimos de ROLE_MIN. */
export function roleCoverage(deck = [], defOf) {
  const n = {};
  for (const id of deck) for (const r of cardRoles(defOf(id))) n[r] = (n[r] || 0) + 1;
  return ROLES.filter((r) => (n[r] || 0) >= (ROLE_MIN[r] || 1)).length;
}

/** Coste medio de energía de un mazo. */
export function averageCost(deck = [], defOf) {
  const cs = deck.map((id) => defOf(id)?.cost ?? 3);
  return cs.length ? cs.reduce((a, b) => a + b, 0) / cs.length : 0;
}

// Puntuación de «fuerza» de una carta para elegir la mejor de cada rol (más moderna/rara = mejor, sin pasarse de coste).
function cardPower(d, arenaOrder) {
  const rar = { common: 0, special: 0.15, epic: 0.3, legendary: 0.4, mythic: 0.45 }[d.rarity] ?? 0.1;
  const recency = arenaOrder ? (arenaOrder(d.unlockArena) || 1) / 8 : 0.5;
  return rar + recency * 0.7 + cardRoles(d).length * 0.08 - Math.max(0, (d.cost ?? 3) - 5) * 0.2;
}

// ------------------------------------------------------------------ Mazo del rival

/**
 * Mazo de 8 para un rival de la Subida de trofeos.
 * - Pocos trofeos (habilidad < deckTiers.randomBelow): cartas casi al azar de las primeras arenas (puede faltar sinergia).
 * - Medio: mazo por roles (rompetorres, tanque, área, antiaéreo, hechizo, barata) con cartas desbloqueadas hasta su arena;
 *   cuantos más trofeos, más roles cubre y mejores cartas elige.
 * - Arriba: arquetipos completos de content/ai_decks.json (solo los permitidos por sus trofeos).
 * → { deck: [8 ids], tier: 'random'|'roles'|'archetype', archetype: id|null, coverage }
 */
export function buildLadderDeck(content, { rating = 0, skill = 0, rng, arena = null } = {}) {
  const arenas = content.arenas || [];
  const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id];
  const oppArena = arena || arenaForTrophies(arenas, rating);
  const maxOrder = oppArena?.order ?? 1;
  const orderOf = (arenaId) => content.arenasById?.[arenaId]?.order ?? 99;
  const tiers = content.aiDecks?.deckTiers || {};
  const randomBelow = tiers.randomBelow ?? 0.15;
  const archFrom = tiers.archetypeFrom ?? 0.55;
  const archFull = tiers.archetypeFull ?? 0.9;
  const finish = (deck, tier, archetype = null) => ({ deck, tier, archetype, coverage: roleCoverage(deck, defOf) });

  // 1) Arquetipo (rivales con muchos trofeos)
  // maxTrophies (opcional): un arquetipo de su arena que ya no sale más arriba (los mazos 1.x muy fuertes no aparecen en las
  // arenas 2.0, para que la dificultad no dé saltos).
  const archetypes = (content.aiDecks?.archetypes || []).filter((a) => (a.minTrophies || 0) <= rating && (a.maxTrophies == null || rating < a.maxTrophies)
    && (a.cards || []).length === 8 && a.cards.every((id) => content.cardsById?.[id] && !isExclusiveCard(content.cardsById[id]) && orderOf(content.cardsById[id].unlockArena) <= maxOrder));
  const pArch = clamp01((skill - archFrom) / Math.max(0.01, archFull - archFrom));
  if (archetypes.length && skill >= archFrom && rng.chance(pArch)) {
    // Preferencia por los arquetipos de su franja de trofeos (los más modernos), con algo de variedad.
    const sorted = archetypes.slice().sort((a, b) => (b.minTrophies || 0) - (a.minTrophies || 0));
    const top = sorted.filter((a) => (a.minTrophies || 0) >= (sorted[0].minTrophies || 0) - 800);
    const a = top[rng.int(0, top.length - 1)];
    return finish(a.cards.slice(), 'archetype', a.id);
  }

  // Cartas disponibles: las desbloqueadas hasta su arena (+ los monstruos de los mazos de esas arenas, solo abajo del todo).
  // Las legendarias/míticas de la 1.1.0 solo aparecen en rivales con mucha habilidad (≥ 0,8).
  // 3.3: nunca las exclusivas del Camino Online (no tienen arena; orderOf(null) = 99 ya las dejaba fuera, ahora es explícito).
  const cards = (content.cards || []).filter((c) => orderOf(c.unlockArena) <= maxOrder && c.enabled !== false && !isExclusiveCard(c)
    && (skill >= 0.8 || !(c.since === '1.1.0' && (c.rarity === 'legendary' || c.rarity === 'mythic')))).map((c) => c.id);

  // 2) Casi al azar (principiantes): pool de la arena del rival (cartas y monstruos), sin garantizar sinergia.
  if (skill < randomBelow) {
    const pool = [...new Set([...(oppArena?.aiDeckPool || []), ...cards.filter((id) => orderOf(content.cardsById[id].unlockArena) <= Math.max(1, maxOrder - 1))])]
      .filter((id) => defOf(id) && !(defOf(id).since === '1.1.0' && ['legendary', 'mythic'].includes(defOf(id).rarity)));
    const shuffled = rng.shuffle(pool);
    const deck = [];
    // Solo una garantía mínima (algo que ataque al aire), para que no sea injugable.
    const aa = shuffled.find((id) => cardRoles(defOf(id)).includes('airDefense'));
    if (aa) deck.push(aa);
    for (const id of shuffled) { if (deck.length >= 8) break; if (!deck.includes(id)) deck.push(id); }
    let i = 0; while (deck.length < 8 && pool.length) deck.push(pool[i++ % pool.length]);
    return finish(deck.slice(0, 8), 'random');
  }

  // 3) Por roles: rompetorres, antiaéreos, hechizo, área, baratas, apoyo y tanque, con un coste medio razonable.
  //    Cuantos más trofeos, más seguro cubre cada rol, mejores cartas elige y más ajustada la energía.
  const t = clamp01((skill - randomBelow) / Math.max(0.01, 1 - randomBelow));
  const roleProb = 0.6 + 0.4 * t;
  const maxAvg = lerp(4.5, 3.8, t);
  const deck = [];
  const costOf = (id) => defOf(id)?.cost ?? 3;
  const minCost = Math.min(...cards.map(costOf));
  const fits = (id) => {
    const total = deck.reduce((a, x) => a + costOf(x), 0) + costOf(id);
    return total + (8 - deck.length - 1) * minCost <= maxAvg * 8 + 1e-9;
  };
  const count = (role) => deck.filter((id) => cardRoles(defOf(id)).includes(role)).length;
  const pickFrom = (ids) => {
    if (!ids.length) return null;
    // Más habilidad → elige entre las mejores; menos → entre más opciones.
    const sorted = ids.slice().sort((a, b) => cardPower(defOf(b), orderOf) - cardPower(defOf(a), orderOf));
    const window = Math.max(1, Math.round(lerp(Math.min(6, sorted.length), 2, t)));
    return sorted[rng.int(0, Math.min(window, sorted.length) - 1)];
  };
  const usable = (id) => !deck.includes(id) && fits(id)
    && !(defOf(id).type === 'spell' && count('spell') >= 2)
    && !(cardRoles(defOf(id)).includes('winCondition') && count('winCondition') >= 1)
    && !(costOf(id) >= 6 && deck.some((x) => costOf(x) >= 6));
  for (const role of ['winCondition', 'airDefense', 'spell', 'splash', 'cheap', 'support', 'tank']) {
    while (deck.length < 8 && count(role) < (ROLE_MIN[role] || 1)) {
      if (!rng.chance(roleProb)) break;
      const id = pickFrom(cards.filter((x) => usable(x) && cardRoles(defOf(x)).includes(role)));
      if (!id) break;
      deck.push(id);
    }
  }
  // Relleno: prefiere cartas que aportan roles que aún faltan; si no, las mejores que quepan en la energía.
  while (deck.length < 8) {
    const cands = cards.filter(usable);
    if (!cands.length) break;
    const missing = (id) => cardRoles(defOf(id)).filter((r) => count(r) < (ROLE_MIN[r] || 1)).length;
    const best = Math.max(...cands.map(missing));
    deck.push(pickFrom(t > 0.3 ? cands.filter((id) => missing(id) === best) : cands));
  }
  const rest = rng.shuffle(cards.filter((x) => !deck.includes(x)));
  for (const id of rest) { if (deck.length >= 8) break; deck.push(id); }
  let i = 0; while (deck.length < 8 && cards.length) deck.push(cards[i++ % cards.length]);
  return finish(deck.slice(0, 8), 'roles');
}

// ------------------------------------------------------------------ Niveles justos

/**
 * Nivel de las cartas (y torres) del rival: alrededor de la media del mazo del jugador, un poco más arriba cuantos
 * más trofeos. Nunca más de +1 sobre la media del jugador (+2 solo con habilidad ≥ 0.75), nunca por debajo de media − 1.
 */
export function ladderCardLevel(playerAvg = 1, skill = 0, rng = null, maxLevel = DEFAULT_CARD_LEVELS.max) {
  const avg = Math.max(1, Number(playerAvg) || 1);
  const jitter = rng ? rng.range(-0.35, 0.35) : 0;
  const target = avg + lerp(-0.4, 0.6, clamp01(skill)) + jitter;
  const cap = Math.floor(avg) + (skill >= 0.75 ? 2 : 1);
  const low = Math.max(1, Math.ceil(avg) - 1);
  return clamp(Math.round(target), low, Math.min(maxLevel, cap));
}

/** Media de nivel del mazo del jugador. levels = número o { id: nivel }. */
export function averageDeckLevel(deck = [], levels = 1) {
  if (typeof levels === 'number') return levels;
  const ls = deck.map((id) => Number(levels?.[id]) || 1);
  return ls.length ? ls.reduce((a, b) => a + b, 0) / ls.length : 1;
}

// ------------------------------------------------------------------ Emparejamiento

const OPP_NAMES = ['Caballero Cifras', 'Duquesa Decena', 'Barón Bisiesto', 'Lady Logaritmo', 'Sir Sumando', 'Capitana Centena', 'Mago Múltiplo', 'Pirata Producto', 'Conde Cociente', 'Reina Resta'];

/**
 * Rival de la Subida de trofeos (determinista por semilla).
 * player: { trophies, deck, levels, level, towerLevel, expectedTowerLevel? } — towerLevel = nivel REAL de sus torres
 *   (su tropa elegida); expectedTowerLevel = el «normal» para su nivel de jugador (legacyTowerLevel). Ver ladderTowerLevel.
 * → { name, trophies, level, arenaId, skill, difficulty, deck, deckTier, archetype, coverage, cardLevel, towerLevel, towerTroop }
 * towerTroop: tropa de torre (desbloqueada en su arena, la que mejor encaja con su mazo; su nivel = towerLevel).
 */
export function buildLadderMatch(content, { player = {}, seed = 1 } = {}) {
  const rng = createRng(((seed >>> 0) ^ 0x6c8e9cf5) >>> 0);
  const cfg = content.aiDecks?.skill || {};
  const trophies = Math.max(0, Math.round(player.trophies || 0));
  const spread = Math.round(clamp(20 + trophies * 0.02, 20, 80));
  const rating = Math.max(0, trophies + rng.int(-spread, spread));
  const skill = skillForTrophies(rating, cfg);
  const arena = arenaForTrophies(content.arenas || [], rating);
  const maxLevel = cardMaxLevel(content);
  const avg = averageDeckLevel(player.deck || [], player.levels ?? 1);
  const cardLevel = ladderCardLevel(avg, skill, rng, maxLevel);
  // Torres: emparejadas con el nivel REAL de tus torres (tu tropa, ±1); el nivel esperado solo empuja un poco.
  const towerLevel = ladderTowerLevel(player.towerLevel || 1, player.expectedTowerLevel ?? null, skill, rng.range(-0.3, 0.3));
  const built = buildLadderDeck(content, { rating, skill, rng, arena });
  const pLevel = Math.max(1, player.level || 1);
  const level = clamp(Math.round(lerp(pLevel, 1 + rating / 170, 0.5) + rng.int(-1, 1)), Math.max(1, pLevel - 2), Math.min(levelConfig(content).maxLevel, pLevel + 3));
  return {
    name: OPP_NAMES[rng.int(0, OPP_NAMES.length - 1)],
    trophies: rating, level, arenaId: arena?.id || null, skill, difficulty: difficultyForSkill(skill),
    deck: built.deck, deckTier: built.tier, archetype: built.archetype, coverage: built.coverage,
    cardLevel, towerLevel,
    // RNG aparte: elegir la tropa no cambia el resto del emparejamiento (mismas semillas → mismos rivales que antes).
    towerTroop: pickAiTowerTroop(content, { arena, deck: built.deck, skill, roleOf: cardRoles, rng: createRng(((seed >>> 0) ^ 0x1f2e3d4c) >>> 0) }),
  };
}

// ------------------------------------------------------------------ Trofeos

/**
 * Cambio de trofeos de una batalla de la Subida de trofeos.
 * - Ganar: entre arena.winTrophies[0] y [1]; más cuanto más fuerte era el rival (±100 trofeos de diferencia = extremo).
 * - Perder: entre arena.loseTrophies (las primeras arenas quitan poco); perder contra uno más fuerte quita menos.
 * - Empate: 0. Suelo: nunca por debajo de `floor` (umbral de la arena más alta alcanzada).
 * → { delta (aplicado), raw, after, floorHit }
 */
export function ladderTrophyDelta({ result, trophies = 0, opponentTrophies = null, arena = null, floor = 0 } = {}) {
  const opp = opponentTrophies ?? trophies;
  const k = (clamp((opp - trophies) / 100, -1, 1) + 1) / 2;   // 0 = rival mucho más débil · 1 = mucho más fuerte
  const win = arena?.winTrophies || [25, 35];
  const lose = arena?.loseTrophies || [15, 25];
  let raw = 0;
  if (result === 'win') raw = Math.round(lerp(win[0], win[1], k));
  else if (result === 'lose') raw = -Math.round(lerp(lose[1], lose[0], k));
  const before = Math.max(0, trophies);
  const minAfter = Math.min(before, Math.max(0, floor));     // si ya estabas por debajo (partidas antiguas), no se sube
  const after = Math.max(minAfter, before + raw);
  return { delta: after - before, raw, after, floorHit: raw < 0 && after > before + raw };
}
