// ENCUENTROS ESPECIALES (3.0): enemigos raros que aparecen de vez en cuando en niveles normales.
// Dueño: agente "events". Contrato: docs/V3_SPEC.md §5. Sin dependencias de Phaser.
//
// Definición:
//   golden: {
//     id, name, enemy: 'golden',          // tipo de data/enemies/encounters.js (textura enemy_<tipo>)
//     minWorld: 1, weight: 3,             // sorteo
//     optional: true,                     // true = NO hace falta vencerlo para ganar (huye si es el último)
//     fleeAfterTurns: 2,                  // se marcha tras N disparos (null = se queda)
//     onlyBird: 'ice',                    // solo le hace daño ese pájaro (runelock); 'level' = uno del nivel
//     trigger: 'random' | 'structure',    // 'structure' = solo sale al romper una estructura con tag
//     spot: 'ground',                     // dónde aparece
//     intro: 'texto del aviso', reward: {coins, gems, pickup:'gem'},
//   }
// Un nivel puede PROGRAMAR un encuentro (siempre ocurre):
//   level.encounters: [{ id:'golden', when:{turn:2} | {structure:'tag'}, pos?:{x,y}, ...cambios }]
// y además el sistema sortea, con las mismas reglas que los eventos, como mucho UNO por nivel.
// Guardado: save.exploration.encounters[id] = {seen, defeated, t}. EventBus: 'encounter:seen' {id, levelId},
// 'encounter:defeated' {id, levelId} (condición de niveles secretos {type:'encounter', encounterId}).
//
// Arte ya disponible para el agente "events": enemy_golden (hecho), enemy_ogre (gigante dormilón que
// irrumpe), enemy_chestguard (encapuchado que protege un cofre), enemy_runelock (solo lo vence un pájaro
// concreto). El enemigo "que sale al romper una estructura secreta" usa trigger:'structure'.

// ---- 3.0 completado por el agente enemies-b --------------------------------------------------------
// Campos añadidos a una definición: `chest: 'wood'|'gold'` (aparece con un cofre que se abre al vencerlo),
// `entrance: 'sky'` (cae del cielo con un pisotón), `discover: {coins}` (premio la PRIMERA vez que se ve,
// se guarda al momento), `first: {gems, coins}` (premio extra la PRIMERA vez que se le vence),
// `fleeText`. Reglas del sistema: NUNCA hay dos encuentros a la vez (el segundo espera a que termine el
// primero), como mucho UNO aleatorio por nivel, y ninguno hace falta para ganar (`optional`).
// Sorteo por mundo: ENCOUNTER_TABLE[mundo] = {chance, pool:{id: peso}} (además del minWorld de cada uno).
// Los de trigger 'structure' (ambusher) solo entran en el sorteo si el nivel tiene bloques con `tag`
// rompibles: aparecen al destruir esa estructura.

export const ENCOUNTER_RULES = {
  chance: 0.1, //                 probabilidad por nivel si el mundo no tiene fila en ENCOUNTER_TABLE
  excludeLevels: ['1-1', '1-2', '1-3'],
  bossLevels: false,
  tutorials: false,
  maxPerLevel: 1,
  maxAtOnce: 1, //                nunca dos encuentros a la vez
  modes: ['campaign'],
  turn: { min: 2, max: 3 },
};

/** Sorteo por mundo: al principio solo el dorado; los raros llegan poco a poco */
export const ENCOUNTER_TABLE = {
  1: { chance: 0.08, pool: { golden: 3 } },
  2: { chance: 0.1, pool: { golden: 3, chestguard: 2, ambusher: 1 } },
  3: { chance: 0.1, pool: { golden: 3, chestguard: 2, runelock: 1, ambusher: 1 } },
  4: { chance: 0.12, pool: { golden: 2, chestguard: 2, runelock: 2, ogre: 1, ambusher: 1 } },
  5: { chance: 0.12, pool: { golden: 2, chestguard: 2, runelock: 2, ogre: 2, ambusher: 2 } },
  6: { chance: 0.14, pool: { golden: 2, chestguard: 2, runelock: 2, ogre: 2, ambusher: 2 } },
  7: { chance: 0.15, pool: { golden: 2, chestguard: 2, runelock: 2, ogre: 2, ambusher: 2 } },
  8: { chance: 0.15, pool: { golden: 2, chestguard: 2, runelock: 2, ogre: 2, ambusher: 2 } },
};

export const ENCOUNTERS = {
  golden: {
    id: 'golden',
    name: 'Gremlin dorado',
    enemy: 'golden',
    minWorld: 1,
    weight: 3,
    optional: true,
    fleeAfterTurns: 2,
    trigger: 'random',
    spot: 'ground',
    intro: '¡Un gremlin dorado!\nDale antes de que huya',
    fleeText: '¡Adiós, monedas!',
    reward: { coins: 40 },
    discover: { coins: 10 },
    first: { gems: 1 },
  },
  ogre: {
    id: 'ogre',
    name: 'Ogro dormilón',
    enemy: 'ogre',
    minWorld: 4,
    weight: 2,
    optional: true,
    fleeAfterTurns: null, //        se queda; si es el último que queda, se aburre y se va (se gana igual)
    trigger: 'random',
    spot: 'ground',
    entrance: 'sky',
    intro: '¡Cuidado!\n¡Cae un ogro gigante!',
    fleeText: '¡Me vuelvo a la cama!',
    reward: { coins: 60, gems: 1 },
    discover: { coins: 15 },
    first: { gems: 2 },
  },
  chestguard: {
    id: 'chestguard',
    name: 'Guardián misterioso',
    enemy: 'chestguard',
    minWorld: 2,
    weight: 2,
    optional: true,
    fleeAfterTurns: 3,
    trigger: 'random',
    spot: 'ground',
    chest: 'wood',
    intro: '¡Un guardián misterioso!\nVéncelo y el cofre será tuyo',
    fleeText: '¡El cofre se viene conmigo!',
    reward: { coins: 50, gems: 2 },
    discover: { coins: 10 },
    first: { gems: 2 },
  },
  runelock: {
    id: 'runelock',
    name: 'Gólem del candado',
    enemy: 'runelock',
    minWorld: 3,
    weight: 2,
    optional: true,
    fleeAfterTurns: null, //        se va cuando ya no te queda el pájaro que hace falta
    onlyBird: 'level',
    trigger: 'random',
    spot: 'ground',
    intro: '¡Un gólem con candado!\nSolo lo vence un pájaro',
    fleeText: '¡Otra vez será!',
    reward: { coins: 30, gems: 2 },
    discover: { coins: 10 },
    first: { gems: 2 },
  },
  ambusher: {
    id: 'ambusher',
    name: 'Gremlin emboscado',
    enemy: 'ambusher',
    minWorld: 2,
    weight: 1,
    optional: true,
    fleeAfterTurns: 3,
    trigger: 'structure', //        sale al destruir una estructura con tag
    spot: 'ground',
    intro: '¡Una emboscada!\nHabía alguien escondido',
    fleeText: '¡No me pillas!',
    reward: { coins: 35, gems: 1 },
    discover: { coins: 10 },
    first: { gems: 1 },
  },
};

export const ENCOUNTER_IDS = Object.keys(ENCOUNTERS);

export function getEncounter(id) {
  return ENCOUNTERS[id] || null;
}

export function randomEncountersAllowed(level, { mode = 'campaign', isBoss = false } = {}) {
  if (!level || level.randomEncounters === false) return false;
  if (!ENCOUNTER_RULES.modes.includes(mode)) return false;
  if (level.randomEncounters === true) return true;
  if (ENCOUNTER_RULES.excludeLevels.includes(level.id)) return false;
  if (level.tutorial && !ENCOUNTER_RULES.tutorials) return false;
  if (isBoss && !ENCOUNTER_RULES.bossLevels) return false;
  if (Array.isArray(level.encounters) && level.encounters.length) return false;
  return true;
}

/** Tags de estructuras ROMPIBLES del nivel (donde puede esconderse un emboscado) */
export function breakableTags(level) {
  const tags = new Set();
  for (const b of (level && level.blocks) || []) if (b.tag && !b.invulnerable && !b.static && !b.move && !b.sensor) tags.add(b.tag);
  return [...tags];
}

/** Encuentros que pueden salir por sorteo en un mundo → [{def, weight}] */
export function encounterPool(worldId, level = null) {
  const w = Number(worldId);
  const row = ENCOUNTER_TABLE[w];
  const tags = level ? breakableTags(level) : [];
  const out = [];
  for (const e of Object.values(ENCOUNTERS)) {
    if (w < (e.minWorld || 1)) continue;
    const weight = row ? row.pool[e.id] || 0 : (e.weight ?? 1);
    if (!(weight > 0)) continue;
    if ((e.trigger || 'random') === 'structure' && !tags.length) continue;
    out.push({ def: e, weight });
  }
  return out;
}

/** Sorteo del encuentro aleatorio de un nivel → {id, when:{turn} | {structure}, random:true} | null */
export function pickRandomEncounter(level, worldId, rng, ctx = {}) {
  const row = ENCOUNTER_TABLE[Number(worldId)];
  const chance = row ? row.chance : ENCOUNTER_RULES.chance;
  if (!randomEncountersAllowed(level, ctx) || !(rng() < chance)) return null;
  const pool = encounterPool(worldId, level);
  if (!pool.length) return null;
  const total = pool.reduce((s, e) => s + e.weight, 0);
  let r = rng() * total;
  let pick = pool[pool.length - 1].def;
  for (const e of pool) {
    r -= e.weight;
    if (r <= 0) {
      pick = e.def;
      break;
    }
  }
  if ((pick.trigger || 'random') === 'structure') {
    const tags = breakableTags(level);
    return { id: pick.id, when: { structure: tags[Math.floor(rng() * tags.length)] }, random: true };
  }
  const t = ENCOUNTER_RULES.turn;
  return { id: pick.id, when: { turn: t.min + Math.floor(rng() * (t.max - t.min + 1)) }, random: true };
}

export default ENCOUNTERS;
