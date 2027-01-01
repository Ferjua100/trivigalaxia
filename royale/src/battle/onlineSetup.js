// Online (design/online/ARCHITECTURE.md §4.3): configuración del combate a partir SOLO de los datos de la sala, así los dos
// clientes crean exactamente el mismo motor. Pura (sin DOM ni red).
//
// setup = { mode: 'classic'|'touchdown', seed, level, arenaId?, stadiumId?,
//           players: [host, guest] }   (host = bando 0, guest = bando 1)
// player = { nick, deck: [8 ids], towerTroopId?, startElixir? (Touchdown: energía del calentamiento) }
// Guerra de clanes: setup.war = true (solo clásica) y cada player lleva lv (niveles de sus 8 cartas) y tl (nivel de torre).
// ELECCIÓN (design/draft/ARCHITECTURE.md §4.3): setup.draft = { picks: [del anfitrión, del invitado] } (bits de la sala). Los
// mazos salen de generateDraft(seed) + resolveDraft(picks) y se IGNORAN los mazos publicados: nadie juega con una carta que
// no le tocaba, y lo que falte o no sea 0/1 se sanea igual en los dos clientes. Todo a nivel 9 (cartas y torres).
// COMPETITIVO ONLINE (design/competitive_online/ARCHITECTURE.md §5.1): setup.league = 1 (por liga) | 2 (amistosa de
// Competitivo). NO es un manejador nuevo: es la clásica online (manejador 'online', nivel 9 para los dos) con las REGLAS DE
// BATALLA del modo competitive (3 minutos + prórroga) en la Arena de Campeones. El modo lleva el id sintético 'onlineLeague'
// (nunca 'competitive'), así nada del Competitivo contra la IA se entera. Sin setup.league la configuración es la de siempre.
import { createBattle } from './battleSetup.js';
import { troopDef, defaultTroopId } from './towerTroops.js';
import { COMPETITIVE_LEVEL } from './modes/competitive.js';
import { troopMaxLevel } from './towerTroops.js';
import { cardMaxLevel } from '../cards/cardSystem.js';
import { generateDraft, resolveDraft, draftProblems, draftConfig } from '../draft/draft.js';
import { competitiveArena } from '../progression/competitiveProvider.js';
import { LEAGUE_MODE_ID } from '../progression/onlineLeague.js';

export const ONLINE_MODES = ['classic', 'touchdown'];

/**
 * Mazos de una partida de Elección: los calculan igual los dos clientes con la semilla de la sala y las elecciones.
 * → { draft, decks: [[8], [8]], picks: [[b×4], [b×4]], origin } o null si el contenido no da para generar (no debería pasar).
 */
export function onlineDraftDecks(content, setup) {
  if (!setup?.draft || !ONLINE_MODES.includes(setup.mode) || !Number.isInteger(setup.seed)) return null;
  try {
    const draft = generateDraft(content, { mode: setup.mode, seed: setup.seed });
    if (draftProblems(content, draft).length) return null;
    const picks = Array.isArray(setup.draft.picks) ? setup.draft.picks : [];
    return { draft, ...resolveDraft(draft, picks[0] ?? null, picks[1] ?? null) };
  } catch { return null; }
}

/** Problema del setup (texto) o null. Mazos de 8 cartas distintas que existan (sin tokens). */
export function onlineSetupProblem(content, setup) {
  if (!setup || !ONLINE_MODES.includes(setup.mode)) return 'modo no válido';
  if (!Number.isInteger(setup.seed)) return 'semilla no válida';
  const ps = setup.players;
  if (!Array.isArray(ps) || ps.length !== 2) return 'faltan jugadores';
  // Competitivo Online: siempre clásica, con el mazo de cada uno; nunca guerra ni Elección.
  if (setup.league != null && setup.league !== false && setup.league !== 0) {
    if (setup.league !== 1 && setup.league !== 2) return 'tipo de partida';
    if (setup.mode !== 'classic' || setup.war === true || setup.draft) return 'tipo de partida';
  }
  // Elección: el mazo publicado no cuenta (se ignora); basta con que la elección se pueda generar.
  if (setup.draft) {
    if (setup.war === true) return 'tipo de partida';
    // Los dos tienen que haber llegado a la sala (su ficha publicada, con apodo): si no, no hay rival contra quien jugar.
    for (const p of ps) if (typeof p?.nick !== 'string' || !p.nick.trim()) return 'falta un jugador';
    // Las elecciones tienen que haberse leído de la sala (un nodo ausente por un fallo de lectura no es «no eligió nada»).
    if (setup.draft.read === false) return 'elección no válida';
    return onlineDraftDecks(content, setup) ? null : 'elección no válida';
  }
  for (const p of ps) {
    const deck = p?.deck;
    if (!Array.isArray(deck) || deck.length !== 8 || new Set(deck).size !== 8) return 'mazo no válido';
    for (const id of deck) { const c = content?.cardsById?.[id]; if (!c || c.token) return `carta desconocida ${id}`; }
  }
  return null;
}

function levelOf(content, setup) {
  const l = Math.round(Number(setup.level ?? content?.online?.level ?? COMPETITIVE_LEVEL));
  return Math.max(1, Math.min(15, Number.isFinite(l) ? l : COMPETITIVE_LEVEL));
}
const nick = (p, d) => (typeof p?.nick === 'string' && p.nick.trim() ? p.nick.trim().slice(0, 12) : d);

/**
 * GUERRA DE CLANES (design/clan_wars/ARCHITECTURE.md §6): niveles de un jugador tal como llegan de la sala →
 * { levels: { [cardId]: 1..máx }, towerLevel: 1..máx }. Los DOS clientes llaman a esta misma función con los mismos datos de
 * la sala, así que construyen la misma simulación aunque un cliente modificado mande 99 (queda en el máximo) o nada (1).
 * lv puede llegar como lista o como { '0': n, ... } (así lo devuelve a veces la base de datos).
 */
export function sanitizeWarLevels(content, deck, lv, tl) {
  const maxC = cardMaxLevel(content); const maxT = troopMaxLevel(content);
  const clamp = (x, max) => { const n = Math.round(Number(x)); return Number.isFinite(n) && x !== null && x !== '' && typeof x !== 'boolean' ? Math.max(1, Math.min(max, n)) : 1; };
  const src = lv && typeof lv === 'object' ? lv : {};
  const levels = {};
  (deck || []).forEach((id, i) => { levels[id] = clamp(src[i], maxC); });
  return { levels, towerLevel: clamp(tl, maxT) };
}

/** Configuración del motor (createBattleEngine / createBattle). Lanza un error si el setup no es válido. */
export function buildOnlineBattleConfig(content, setup) {
  const why = onlineSetupProblem(content, setup);
  if (why) throw new Error(`No se pudo preparar la partida (${why})`);
  const [host, guest] = setup.players;
  const dd = setup.draft ? onlineDraftDecks(content, setup) : null;
  const level = dd ? Math.max(1, Math.min(cardMaxLevel(content), draftConfig(content).level)) : levelOf(content, setup);
  const arenas = content.arenas || [];
  const arena = content.arenasById?.[setup.arenaId] || arenas[0] || { id: 'arena', theme: {} };
  const names = [nick(host, 'Jugador 1'), nick(guest, 'Jugador 2')];
  const decks = dd ? [[...dd.decks[0]], [...dd.decks[1]]] : [[...host.deck], [...guest.deck]];
  const draftTag = dd ? { draft: true } : {};
  if (setup.mode === 'classic' && setup.war === true) {
    // Guerra de clanes: la ÚNICA partida online con los niveles reales de cada jugador (cartas y torres). Manejador
    // 'onlineWar' (modes/onlineWar.js): como 'online' pero SIN normalizar a nivel 9. El resto, igual que la clásica online.
    const mode = content.modesById?.ladder || content.modesById?.classic || { id: 'ladder', handler: 'ladder', rules: {} };
    const tt = [host, guest].map((p) => troopDef(content, p.towerTroopId) || troopDef(content, defaultTroopId(content)));
    const lv = [host, guest].map((p) => sanitizeWarLevels(content, p.deck, p.lv, p.tl));
    return {
      content, mode, arena, seed: setup.seed >>> 0, handlerId: 'onlineWar', modifiers: {}, boss: null,
      decks, levels: lv.map((x) => x.levels), towerLevels: lv.map((x) => x.towerLevel), onlineLevel: null,
      towerTroops: tt, towerTroopIds: tt.map((t) => t?.id || null),
      names, usesAI: false, aiLevel: level, opponent: null, enemyPool: null, bossPool: null, mathTables: null,
      online: { mode: 'classic', level: null, war: true },
    };
  }
  if (setup.mode === 'classic' && (setup.league === 1 || setup.league === 2)) {
    // Competitivo Online: reglas de batalla del Competitivo (content.modesById.competitive.rules) sobre la clásica online. La
    // arena sale del CONTENIDO (no de la sala): es la misma en los dos clientes y meta.arenaId se ignora.
    const base = content.modesById?.competitive || content.modesById?.ladder || content.modesById?.classic || { rules: {} };
    const mode = { id: LEAGUE_MODE_ID, name: 'Competitivo Online', handler: 'online', rules: { ...(base.rules || {}) } };
    const tt = [host, guest].map((p) => troopDef(content, p.towerTroopId) || troopDef(content, defaultTroopId(content)));
    return {
      content, mode, arena: competitiveArena(content) || arena, seed: setup.seed >>> 0, handlerId: 'online', modifiers: {}, boss: null,
      decks, levels: [level, level], towerLevels: [level, level], onlineLevel: level,
      towerTroops: tt, towerTroopIds: tt.map((t) => t?.id || null),
      names, usesAI: false, aiLevel: level, opponent: null, enemyPool: null, bossPool: null, mathTables: null,
      online: { mode: 'classic', level, league: setup.league },
    };
  }
  if (setup.mode === 'classic') {
    const mode = content.modesById?.ladder || content.modesById?.classic || { id: 'ladder', handler: 'ladder', rules: {} };
    const tt = [host, guest].map((p) => troopDef(content, p.towerTroopId) || troopDef(content, defaultTroopId(content)));
    return {
      content, mode, arena, seed: setup.seed >>> 0, handlerId: 'online', modifiers: {}, boss: null,
      decks, levels: [level, level], towerLevels: [level, level], onlineLevel: level,
      towerTroops: tt, towerTroopIds: tt.map((t) => t?.id || null),
      names, usesAI: false, aiLevel: level, opponent: null, enemyPool: null, bossPool: null, mathTables: null,
      online: { mode: 'classic', level, ...draftTag },
    };
  }
  const mode = content.modesById?.touchdown || { id: 'touchdown', handler: 'touchdown', rules: {} };
  const se = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  const stadiums = content.touchdown?.stadiums || [];
  const stadiumId = content.touchdown?.stadiumsById?.[setup.stadiumId] ? setup.stadiumId : (stadiums.find((s) => s.id === setup.stadiumId)?.id || stadiums[0]?.id || null);
  return {
    content, mode, arena, seed: setup.seed >>> 0, handlerId: 'touchdown', modifiers: {}, boss: null,
    decks, levels: [level, level], towerLevels: [1, 1], towerTroops: [null, null], towerTroopIds: [null, null],
    names, usesAI: false, aiLevel: level, opponent: null, enemyPool: null, bossPool: null, mathTables: null,
    stadiumId, startElixirBySide: [se(host.startElixir), se(guest.startElixir)],
    online: { mode: 'touchdown', level, ...draftTag },
  };
}

/** Motor listo para jugar online (sin IA; en Touchdown solo los poderes automáticos de los dos bandos). */
export function createOnlineBattle(content, setup) {
  return createBattle(buildOnlineBattleConfig(content, setup));
}
