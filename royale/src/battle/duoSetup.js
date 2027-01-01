// 2 VS 2 online (design/two_v_two/ARCHITECTURE.md §3.3): configuración del combate a partir SOLO de los datos de la sala, así
// los CUATRO clientes crean exactamente el mismo motor. Pura (sin DOM ni red). onlineSetup.js (partidas de dos) no se toca.
//
// setup = { seed, level?, arenaId?, seats: [a0, a1, b0, b1] }   (asientos 0 y 1 = equipo A = bando 0; 2 y 3 = equipo B = bando 1)
// seat  = { nick, deck: [8 ids], towerTroopId? }
// Las torres del equipo llevan la tropa de torre del PRIMER jugador de cada equipo (asientos 0 y 2).
// Reglas: las del modo content.duo.battle.rulesFrom (ladder) con content.duo.battle.rules encima (energía más lenta) y
// content.duo.battle.team (vida de las torres y energía del que se queda solo). Todo a nivel 9. Sin IA.
import { createBattleEngine } from './battleEngine.js';
import { troopDef, defaultTroopId } from './towerTroops.js';
import { COMPETITIVE_LEVEL } from './modes/competitive.js';

export const DUO_MODE_ID = 'duo';
export const DUO_HANDLER = 'online2v2';
/** Valores por defecto si el contenido no trae el bloque (los de content/two_v_two.json son los que mandan). */
export const DUO_BATTLE_DEFAULTS = { rules: { elixirRegen: 3.4 }, team: { towerHpMult: 1.35, soloElixirMult: 1 } };

const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== '' && typeof v !== 'boolean' ? Math.max(lo, Math.min(hi, n)) : d; };
const nick = (p, d) => (typeof p?.nick === 'string' && p.nick.trim() ? p.nick.trim().slice(0, 12) : d);

/** Reglas de batalla del 2 vs 2 normalizadas: { level, rules (completas), team: { towerHpMult, soloElixirMult } }. Nunca lanza. */
export function duoBattleRules(content) {
  const b = content?.duo?.battle || {};
  const base = content?.modesById?.[b.rulesFrom || 'ladder'] || content?.modesById?.ladder || content?.modesById?.classic || { rules: {} };
  const rules = { ...(base.rules || {}), ...DUO_BATTLE_DEFAULTS.rules, ...(b.rules || {}) };
  delete rules.trophies;   // los «trofeos» de la Subida no son de este modo (las copas 2 vs 2 van aparte)
  rules.elixirRegen = num(rules.elixirRegen, DUO_BATTLE_DEFAULTS.rules.elixirRegen, 2, 6);
  const team = {
    towerHpMult: num(b.team?.towerHpMult, DUO_BATTLE_DEFAULTS.team.towerHpMult, 1, 3),
    soloElixirMult: num(b.team?.soloElixirMult, DUO_BATTLE_DEFAULTS.team.soloElixirMult, 1, 2),
  };
  const level = Math.round(num(b.level, COMPETITIVE_LEVEL, 1, 15));
  return { level, rules, team };
}

/** Problema del setup (texto) o null: semilla, 4 asientos con apodo y mazos de 8 cartas distintas que existan (sin tokens). */
export function duoSetupProblem(content, setup) {
  if (!setup || typeof setup !== 'object') return 'partida no válida';
  if (!Number.isInteger(setup.seed)) return 'semilla no válida';
  const ss = setup.seats;
  if (!Array.isArray(ss) || ss.length !== 4) return 'faltan jugadores';
  for (const p of ss) {
    if (typeof p?.nick !== 'string' || !p.nick.trim()) return 'falta un jugador';
    const deck = p.deck;
    if (!Array.isArray(deck) || deck.length !== 8 || new Set(deck).size !== 8) return 'mazo no válido';
    for (const id of deck) { const c = content?.cardsById?.[id]; if (!c || c.token) return `carta desconocida ${id}`; }
  }
  return null;
}

/** Nombre de un equipo: «Lucía y Marco». */
export const duoTeamName = (a, b) => `${a} y ${b}`;

/** Configuración del motor (createBattleEngine). Lanza un error si el setup no es válido. */
export function buildDuoBattleConfig(content, setup) {
  const why = duoSetupProblem(content, setup);
  if (why) throw new Error(`No se pudo preparar la partida (${why})`);
  const br = duoBattleRules(content);
  const level = br.level;
  const arenas = content.arenas || [];
  const arena = content.arenasById?.[setup.arenaId] || arenas[0] || { id: 'arena', theme: {} };
  const nicks = setup.seats.map((p, i) => nick(p, `Jugador ${i + 1}`));
  const seats = setup.seats.map((p, i) => ({ side: i < 2 ? 0 : 1, deck: [...p.deck], name: nicks[i] }));
  const tt = [setup.seats[0], setup.seats[2]].map((p) => troopDef(content, p.towerTroopId) || troopDef(content, defaultTroopId(content)));
  const mode = { id: DUO_MODE_ID, name: content?.duo?.name || '2 vs 2', handler: DUO_HANDLER, rules: br.rules };
  return {
    content, mode, arena, seed: setup.seed >>> 0, handlerId: DUO_HANDLER, modifiers: {}, boss: null,
    seats, team: br.team, seatNames: nicks,
    decks: [[], []], levels: [level, level], towerLevels: [level, level], onlineLevel: level,
    towerTroops: tt, towerTroopIds: tt.map((t) => t?.id || null),
    names: [duoTeamName(nicks[0], nicks[1]), duoTeamName(nicks[2], nicks[3])],
    usesAI: false, aiLevel: level, opponent: null, enemyPool: null, bossPool: null, mathTables: null,
    online: { mode: DUO_MODE_ID, level },
  };
}

/** Motor listo para jugar 2 vs 2 (sin IA y sin ningún controlador: los cuatro asientos son personas). */
export function createDuoBattle(content, setup) {
  return createBattleEngine(buildDuoBattleConfig(content, setup));
}
