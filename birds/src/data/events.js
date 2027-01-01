// EVENTOS ALEATORIOS CONTROLADOS (3.0). Dueño: agente "events". Contrato: docs/V3_SPEC.md §4.
// Sin dependencias de Phaser (se importa también desde tools/check-levels.mjs).
//
// Un nivel puede PROGRAMAR eventos (siempre ocurren):
//   level.events: [{ type:'storm', when:{turn:2} | {afterShots:1} | {time:8000}, chance?:0.5, ...cfg }]
// y además, en algunos niveles, el sistema sortea UN evento aleatorio de la tabla de su mundo.
//
// REGLAS (EVENT_RULES):
//  - nunca en los niveles de excludeLevels (1-1…1-3), tutoriales ni niveles de jefe (salvo
//    level.randomEvents === true); level.randomEvents === false los prohíbe en ese nivel;
//  - como máximo maxRandomPerLevel (1) por partida, y nunca si el nivel ya programa eventos;
//  - solo en los modos de `modes`; cada evento exige su mundo mínimo (minWorld de la tabla o de la
//    definición en systems/events/*.js);
//  - Ajustes → «Sorpresas en los niveles» (settings.randomEvents === false) apaga el sorteo; los eventos
//    programados por el nivel (level.events) siguen ocurriendo;
//  - no se repite el mismo evento aleatorio dos partidas seguidas (ctx.avoid);
//  - NADA castiga: todo evento se avisa antes (rótulo con icon_event + anillos/flechas), dura poco y, si
//    añade dificultad (refuerzos, gigante), regala un pájaro extra;
//  - el sorteo usa un RNG con semilla (scene.eventSeed): en QA, __MB.setEventSeed(n) lo fija y
//    __MB.forceEvent(type) lanza uno sin sorteo.

export const EVENT_RULES = {
  excludeLevels: ['1-1', '1-2', '1-3'],
  bossLevels: false,
  tutorials: false,
  maxRandomPerLevel: 1,
  modes: ['campaign'],
  /** turno en el que puede empezar un evento aleatorio (se sortea entre min y max) */
  turn: { min: 2, max: 3 },
};

/**
 * Tabla por mundo: chance = probabilidad de que un nivel (que cumpla las reglas) tenga un evento;
 * pool = candidatos con peso. Solo aparecen tipos registrados en systems/events/index.js.
 * La variedad CRECE con los mundos: cada mundo estrena al menos un evento (ver EVENT_MIN_WORLD).
 *   supplyDrop      caja en paracaídas: pájaro extra, potenciador o monedas          (mundo 1+)
 *   surpriseChest   cofre sorpresa: tócalo con un pájaro y suelta monedas            (mundo 1+)
 *   storm           tormenta: viento lateral (la línea de puntos lo enseña)          (mundo 2+)
 *   movingStructure una fortaleza echa a rodar de un lado a otro                     (mundo 3+)
 *   trap            trampa oculta: guante con muelle que lanza al pájaro que lo toca (mundo 3+)
 *   meteors         lluvia de meteoritos que rompe partes del escenario              (mundo 4+)
 *   reinforcements  refuerzos enemigos (+ pájaro extra de compensación)              (mundo 4+)
 *   portal          portal azul → portal naranja, encima de los gremlins             (mundo 5+)
 *   quake           temblor: agrieta todos los bloques                               (mundo 5+)
 *   giant           irrumpe un gigante (ogro dormilón) + pájaro extra                (mundo 6+)
 *   lowGravity      gravedad lunar: los pájaros vuelan más lejos                     (mundo 8)
 */
const W = (type, weight) => ({ type, weight });
export const EVENT_TABLE = {
  1: { chance: 0.12, pool: [W('supplyDrop', 3), W('surpriseChest', 3)] },
  2: { chance: 0.15, pool: [W('supplyDrop', 2), W('surpriseChest', 2), W('storm', 3)] },
  3: { chance: 0.17, pool: [W('supplyDrop', 2), W('surpriseChest', 2), W('storm', 2), W('movingStructure', 3), W('trap', 3)] },
  4: { chance: 0.19, pool: [W('supplyDrop', 2), W('surpriseChest', 2), W('storm', 2), W('movingStructure', 2), W('trap', 2), W('meteors', 3), W('reinforcements', 2)] },
  5: { chance: 0.21, pool: [W('supplyDrop', 2), W('surpriseChest', 1), W('storm', 2), W('movingStructure', 2), W('trap', 2), W('meteors', 2), W('reinforcements', 2), W('portal', 3), W('quake', 3)] },
  6: { chance: 0.23, pool: [W('supplyDrop', 2), W('surpriseChest', 1), W('storm', 3), W('movingStructure', 2), W('trap', 2), W('meteors', 2), W('reinforcements', 2), W('portal', 2), W('quake', 2), W('giant', 3)] },
  7: { chance: 0.24, pool: [W('supplyDrop', 2), W('surpriseChest', 1), W('storm', 2), W('movingStructure', 2), W('trap', 2), W('meteors', 2), W('reinforcements', 2), W('portal', 3), W('quake', 2), W('giant', 2)] },
  8: { chance: 0.25, pool: [W('supplyDrop', 2), W('surpriseChest', 1), W('storm', 1), W('movingStructure', 2), W('trap', 2), W('meteors', 3), W('reinforcements', 2), W('portal', 2), W('quake', 1), W('giant', 2), W('lowGravity', 4)] },
};

/** Mundo mínimo por tipo (además del minWorld de cada definición): eventos EXCLUSIVOS de mundos avanzados */
export const EVENT_MIN_WORLD = { supplyDrop: 1, surpriseChest: 1, storm: 2, movingStructure: 3, trap: 3, meteors: 4, reinforcements: 4, portal: 5, quake: 5, giant: 6, lowGravity: 8 };

/** Nombre para listas/colección (el rótulo de partida lo pone cada definición) */
export const EVENT_LABELS = {
  supplyDrop: 'Caja de suministros',
  surpriseChest: 'Cofre sorpresa',
  storm: 'Tormenta',
  movingStructure: 'Fortaleza rodante',
  trap: 'Trampa oculta',
  meteors: 'Lluvia de meteoritos',
  reinforcements: 'Refuerzos',
  portal: 'Portal mágico',
  quake: 'Temblor',
  giant: 'Gigante sorpresa',
  lowGravity: 'Gravedad lunar',
};

/** ¿Puede este nivel tener un evento ALEATORIO? (reglas puras, sin sorteo) */
export function randomEventsAllowed(level, { mode = 'campaign', isBoss = false, enabled = true } = {}) {
  if (!level || level.randomEvents === false) return false;
  if (enabled === false) return false; // Ajustes → «Sorpresas en los niveles» apagado
  if (!EVENT_RULES.modes.includes(mode)) return false;
  if (level.randomEvents === true) return true;
  if (EVENT_RULES.excludeLevels.includes(level.id)) return false;
  if (level.tutorial && !EVENT_RULES.tutorials) return false;
  if (isBoss && !EVENT_RULES.bossLevels) return false;
  if (Array.isArray(level.events) && level.events.length) return false;
  return true;
}

/**
 * Sortea el evento aleatorio de un nivel. rng() → [0,1). known = tipos registrados y su minWorld
 * ({storm: {minWorld: 2}}). Devuelve {type, when:{turn}, random:true} o null.
 */
export function pickRandomEvent(level, worldId, rng, known = {}, ctx = {}) {
  if (!randomEventsAllowed(level, ctx)) return null;
  const row = EVENT_TABLE[Number(worldId)];
  if (!row || !(rng() < row.chance)) return null;
  let pool = (row.pool || []).filter((e) => known[e.type] && Number(worldId) >= Math.max(EVENT_MIN_WORLD[e.type] || 1, known[e.type].minWorld || 1));
  if (!pool.length) return null;
  // variedad: no repetir el evento aleatorio de la partida anterior (ctx.avoid) si hay alternativa
  if (ctx.avoid && pool.length > 1) pool = pool.filter((e) => e.type !== ctx.avoid);
  const total = pool.reduce((s, e) => s + (e.weight ?? 1), 0);
  let r = rng() * total;
  let pick = pool[pool.length - 1];
  for (const e of pool) {
    r -= e.weight ?? 1;
    if (r <= 0) {
      pick = e;
      break;
    }
  }
  const t = EVENT_RULES.turn;
  const turn = t.min + Math.floor(rng() * (t.max - t.min + 1));
  const { weight, ...cfg } = pick;
  void weight;
  return { ...cfg, when: { turn }, random: true };
}

export default { EVENT_RULES, EVENT_TABLE, EVENT_MIN_WORLD, EVENT_LABELS, randomEventsAllowed, pickRandomEvent };
