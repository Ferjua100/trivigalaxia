// DESAFÍOS LEGENDARIOS (4.0, petición §12). Dueño: agente `profile-ranks`. Catálogo + niveles (solo datos, sin Phaser:
// lo cargan también tools/* y progression/index.js). El motor de cada reto (reglas dentro de la partida, progreso,
// recompensas) está en progression/Legendary.js; la pantalla, en scenes/LegendaryChallengesScene.js.
//
// Guardado: save.endgame.legendary[id] = { done, ts, progress (mejor marca), attempts, wins, bestTime? }
//
// Cada reto: { id, name, icon, description, rules: [frases para niños], target, unit,
//              pick?: 'bird' | 'boss' | 'legendBoss'   (lo que se elige antes de empezar),
//              stages?: n   (retos de varias partidas SEGUIDAS: perder una reinicia la cuenta),
//              reward: { title (data/profile.js), coins, gems, chest: 'epic' },
//              progress?(save) → marca que ya se puede leer del guardado (se suma a la propia) }
// El cofre épico de cada reto lo entrega progression/index.js (fuente 'legendary') al ver el reto superado; el
// título se concede con su condición `auto: {type: 'legendary', id}`; monedas, gemas y XP los da Legendary.complete().
//
// REGLAS (las aplica el motor, no la buena fe del jugador):
//  one_bird_five    Cinco niveles seguidos. Todos los pájaros de la cola son del tipo elegido.
//  boss_no_damage   «Recibir daño» = (a) fallar una multiplicación mientras el jefe sigue en pie (su contraataque),
//                   (b) que un ataque congele o frene a un pájaro en vuelo, o (c) quedarse sin pájaros y tener que
//                   pedir refuerzos. Un ESCUDO para el primer golpe; con el segundo, el reto termina (derrota).
//  streak_20        Arena sin fin: los gremlins vuelven y nunca faltan pájaros. Se gana al encadenar 20 aciertos;
//                   cada fallo pone la racha a 0 y gasta uno de los 3 intentos. También vale una racha de 20 en
//                   cualquier otro modo (álbum matemático).
//  two_shots        Fortaleza con barriles. Solo hay DOS pájaros y no llegan refuerzos.
//  no_abilities     Tres niveles seguidos con las habilidades especiales desactivadas (tocar la pantalla no hace nada).
//  elite_gauntlet   Cuatro combates seguidos, cada uno contra un enemigo de élite distinto (de sencillo a difícil).
//  legend_boss_time Un jefe adicional en su variante LEGENDARIA, con reloj: hay que vencerlo antes de que se acabe.
import { GROUND_Y } from '../config/constants.js';
import { makeRng } from '../systems/util.js';
import { foe, post, beam, box } from './levels/helpers.js';
import { fin, compose } from './levels/world7.js';
import { tower, fortress } from './levels/prefabs.js';
import { bossArena } from './levels/lairs.js';
import { eliteSetup, ELITE_IDS, ELITE_TIERS } from './enemies/v4elites.js';
import { ENEMIES } from './enemies.js';
import { getLevel, getFinalLevelIndex } from './levels/index.js';

const G = GROUND_Y;
const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Tiempo límite del «Contrarreloj legendario» (reloj de juego: se para en pausa) */
export const LEGEND_TIME_LIMIT_MS = 6 * 60 * 1000;
/** Intentos (fallos permitidos) de la arena de «Racha imparable» */
export const STREAK_TRIES = 3;
export const STREAK_TARGET = 20;

const eliteKills = (save) => Object.entries((save.album || {}).kills || {}).reduce((n, [k, v]) => n + (k.endsWith(':elite') ? v : 0), 0);

export const LEGENDARY_CHALLENGES = [
  {
    id: 'one_bird_five',
    name: 'Especialista',
    icon: 'alb_birds',
    description: 'Supera cinco niveles seguidos usando un único tipo de pájaro.',
    rules: ['Elige a tu pájaro: todos los lanzamientos serán suyos.', 'Son cinco niveles seguidos, cada uno un poco más difícil.', 'Si pierdes uno, la cuenta vuelve a empezar.'],
    target: 5,
    unit: 'niveles',
    stages: 5,
    pick: 'bird',
    reward: { title: 'ch_specialist', coins: 300, gems: 5, chest: 'epic' },
  },
  {
    id: 'boss_no_damage',
    name: 'Intocable',
    icon: 'up_resist',
    description: 'Derrota a un jefe sin recibir daño.',
    rules: ['Recibes un golpe si fallas una multiplicación, si el jefe congela o frena a un pájaro, o si te quedas sin pájaros y pides refuerzos.', 'Tu escudo para el primer golpe.', 'Con el segundo golpe, el reto termina.'],
    target: 1,
    unit: 'jefe',
    pick: 'boss',
    reward: { title: 'ch_untouchable', coins: 400, gems: 8, chest: 'epic' },
  },
  {
    id: 'streak_20',
    name: 'Racha imparable',
    icon: 'alb_math',
    description: 'Encadena veinte respuestas correctas seguidas.',
    rules: ['En esta arena nunca faltan pájaros ni gremlins.', 'Ganas al encadenar 20 aciertos seguidos.', `Un fallo pone la racha a cero. Tienes ${STREAK_TRIES} intentos.`, 'También vale una racha de 20 en cualquier otro modo.'],
    target: STREAK_TARGET,
    unit: 'aciertos',
    reward: { title: 'ch_streak', coins: 300, gems: 5, chest: 'epic' },
    progress: (save) => (save.math || {}).bestStreak || 0,
  },
  {
    id: 'two_shots',
    name: 'Demolición exprés',
    icon: 'obj_boomcrystal',
    description: 'Destruye una fortaleza con solo dos lanzamientos.',
    rules: ['Solo tienes dos pájaros y no llegan refuerzos.', 'Busca los barriles explosivos: una explosión hace saltar a la siguiente.', 'Derriba a todos los gremlins con esos dos tiros.'],
    target: 1,
    unit: 'fortaleza',
    reward: { title: 'ch_demolisher', coins: 300, gems: 5, chest: 'epic' },
  },
  {
    id: 'no_abilities',
    name: 'A pico y pala',
    icon: 'up_precision',
    description: 'Completa tres niveles seguidos sin usar habilidades especiales.',
    rules: ['Las habilidades especiales están desactivadas: solo cuenta tu puntería.', 'Son tres niveles seguidos.', 'Si pierdes uno, la cuenta vuelve a empezar.'],
    target: 3,
    unit: 'niveles',
    stages: 3,
    reward: { title: 'ch_pure', coins: 300, gems: 5, chest: 'epic' },
  },
  {
    id: 'elite_gauntlet',
    name: 'Cazador de élites',
    icon: 'mode_legendary',
    description: 'Supera una secuencia de cuatro enemigos de élite.',
    rules: ['Cuatro combates seguidos, cada uno contra un élite distinto.', 'Cada élite tiene un truco: lee la pista antes de lanzar.', 'Si pierdes uno, la secuencia vuelve a empezar.'],
    target: 4,
    unit: 'élites',
    stages: 4,
    reward: { title: 'ch_elites', coins: 350, gems: 6, chest: 'epic' },
  },
  {
    id: 'legend_boss_time',
    name: 'Contrarreloj legendario',
    icon: 'icon_timer',
    description: 'Derrota a un jefe legendario antes de que se acabe el tiempo.',
    rules: ['Elige a un jefe de guarida: aparecerá en su versión legendaria.', 'Tienes seis minutos de reloj (la pausa no cuenta).', 'Los golpes matemáticos son tu mejor arma: ¡responde con calma, pero sin dormirte!'],
    target: 1,
    unit: 'jefe',
    pick: 'legendBoss',
    reward: { title: 'ch_lightning', coins: 500, gems: 10, chest: 'epic' },
  },
];

export const getLegendary = (id) => LEGENDARY_CHALLENGES.find((c) => c.id === id) || null;

/**
 * Estado de un reto: {current, target, done, tracked, attempts, wins, bestTime}. Lo usan la escena, los rangos y
 * progression/index.js (cofre del reto). `tracked` se conserva por compatibilidad: todos se miden ya.
 */
export function legendaryState(def, save) {
  const st = ((save.endgame || {}).legendary || {})[def.id] || {};
  const own = Number(st.progress) || 0;
  const ext = typeof def.progress === 'function' ? Number(def.progress(save)) || 0 : 0;
  const current = Math.min(def.target, Math.max(own, ext));
  return { current, target: def.target, done: !!st.done || current >= def.target, tracked: true, attempts: st.attempts || 0, wins: st.wins || 0, bestTime: st.bestTime || 0 };
}

/** Cuántos retos están superados en este guardado */
export function legendaryDoneCount(save) {
  return LEGENDARY_CHALLENGES.filter((c) => legendaryState(c, save).done).length;
}

// =====================================================================================================================
// NIVELES de los retos (mismo esquema que un nivel de campaña)
// =====================================================================================================================
const SPOTS = [1420, 1760, 2090];
const base = (o) => ({ world: 11, kind: 'challenge', bg: 'bg_tower_a', ground: 'ground_world11', scenery: { clouds: false }, tables: ALL, math: { hidden: 0.15 }, blocks: [], enemies: [], ...o });

/**
 * Nivel corto y estable a partir de una semilla: 1-3 estructuras de prefabs.js sin piedra (se puede ganar con
 * cualquier pájaro). d = 1 (una torre), 2 (dos estructuras), 3 (tres). flock(nEnemigos) → cola de pájaros.
 */
function stageLevel({ seed, d = 1, id, name, objective, flock, hidden = 0.15, bg = 'bg_tower_a', ground = 'ground_world11', world = 11 }) {
  const rng = makeRng(seed);
  const mats = ['wood', 'glass', 'ice'];
  const pool = d >= 3 ? ['basic', 'bucket', 'basic', 'bucket'] : d >= 2 ? ['basic', 'basic', 'bucket'] : ['basic'];
  const pieces = [];
  let enemies = 0;
  SPOTS.slice(0, Math.min(3, d)).forEach((x, i) => {
    const floors = d === 1 ? 2 : i === 0 ? 2 : 1 + (rng() < 0.5 ? 1 : 0);
    const m = Array.from({ length: floors }, () => rng.pick(mats));
    if (d >= 2 && i === 1 && rng() < 0.5) {
      pieces.push(fortress(m[0], x, { cols: 2, floors: 2, cell: 110, mats: [m[0], rng.pick(mats)], enemies: [[rng.pick(pool), null], [rng.pick(pool)]] }));
      enemies += 2;
    } else {
      const list = m.map((_, f) => (f === 0 || rng() < 0.55 ? rng.pick(pool) : null));
      pieces.push(tower(m[0], x, floors, { mats: m, enemies: list }));
      enemies += list.filter(Boolean).length;
    }
  });
  // un gremlin a la vista, en el suelo, para que el primer tiro siempre tenga un blanco fácil
  const extra = [foe('basic', d === 1 ? 1640 : 1590, G)];
  enemies += 1;
  return fin(compose(base({ id, name, bg, ground, world, math: { hidden }, archetype: 'desafio', birds: flock(enemies), objective: { type: 'enemies', text: objective }, enemies: extra }), ...pieces));
}

const repeat = (list, n) => Array.from({ length: n }, (_, i) => list[i % list.length]);

/** «Especialista»: nivel `step` (0-4) de la tanda `seed`, con todos los pájaros del tipo `bird` */
export function oneBirdLevel(step, seed, bird = 'red') {
  const d = [1, 1, 2, 2, 3][step] || 1;
  return stageLevel({ seed: (seed || 1) * 31 + step * 7 + 1, d, id: `LG-ESP-${step + 1}`, name: `Especialista ${step + 1} de 5`, objective: 'Solo cuentas con tu pájaro favorito. ¡Apunta bien!', flock: (n) => repeat([bird], Math.max(4, Math.min(8, n + 3))) });
}

/** «A pico y pala»: nivel `step` (0-2). Las habilidades las desactiva el motor (progression/Legendary.js). */
export function noAbilityLevel(step, seed) {
  const d = [1, 2, 3][step] || 1;
  return stageLevel({ seed: (seed || 1) * 53 + step * 11 + 5, d, id: `LG-PICO-${step + 1}`, name: `A pico y pala ${step + 1} de 3`, bg: 'bg_tower_b', objective: 'Sin habilidades especiales: solo tu puntería.', flock: (n) => repeat(['red', 'yellow', 'red', 'blue', 'red', 'yellow', 'red', 'blue'], Math.max(4, Math.min(8, n + 3))) });
}

/** «Cazador de élites»: los cuatro élites de la tanda `seed`, de sencillo a difícil */
export function gauntletElites(seed) {
  const rng = makeRng((seed || 1) * 97 + 13);
  const tier = (t) => ELITE_IDS.filter((id) => ELITE_TIERS[id] === t);
  const take = (list, used) => {
    const free = list.filter((id) => !used.includes(id));
    return rng.pick(free.length ? free : list);
  };
  const out = [];
  out.push(take(tier(1), out));
  out.push(take(tier(1), out));
  out.push(take(tier(2), out));
  out.push(take([...tier(2), ...tier(3)], out));
  return out;
}

const ELITE_TIPS = {
  elite_berserker: 'Cada golpe lo enfurece: derríbalo de un tiro fuerte.',
  elite_regen: 'Se cura si pasa un turno sin golpes: no lo dejes descansar.',
  elite_bomb: 'Explota al caer: ¡que se lleve a sus amigos!',
  elite_summoner: 'Invoca esbirros: vencerlo a él los hace desaparecer.',
  elite_sentinel: 'Dispara a los tiros de frente: lanza alto o lleva racha.',
  elite_reinforced: 'Su cúpula protege a los demás: él no tiene escudo.',
  elite_hunter: 'Persigue a tu pájaro: después se queda cansado.',
  elite_parasite: 'Refuerza los bloques: golpea la baba para despegarla.',
  elite_shifter: 'Cambia de forma: alterna golpes y explosiones.',
  elite_mirror: 'Copia a su compañero: vence primero al original.',
};

/** Nivel de un combate de la secuencia de élites (step 0-3) */
export function gauntletLevel(step, seed) {
  const ids = gauntletElites(seed);
  const id = ids[Math.max(0, Math.min(ids.length - 1, step))];
  const data = ENEMIES[id] || {};
  const setup = eliteSetup(id, 1760, G);
  const guards = [foe('basic', 1380, G), ...(step >= 2 ? [foe('basic', 2080, G)] : [])];
  const cover = step >= 1 ? tower('wood', 1500, 1, { mats: ['wood'], enemies: [null] }) : { blocks: [], enemies: [] };
  return fin(
    compose(
      base({
        id: `LG-ELITE-${step + 1}`,
        name: `${data.name || 'Élite'} (${step + 1} de 4)`,
        world: 9,
        bg: 'bg_survival',
        ground: 'ground_world9',
        math: { hidden: 0.2 },
        archetype: 'desafio',
        eliteId: id,
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'black', 'red'],
        objective: { type: 'enemies', text: ELITE_TIPS[id] || 'Vence al enemigo de élite.' },
        blocks: setup.blocks,
        enemies: [...setup.enemies, ...guards],
      }),
      cover,
    ),
  );
}

/** Estante de piedra fijo con un barril de TNT encima */
const tntShelf = (x, h, w = 84) => [
  { m: 'stone', x, y: G - h, w, h: 22, static: true, invulnerable: true },
  { m: 'tnt', x, y: G - h - 11 - 22, w: 44, h: 44 },
];

/** Nave de madera: barril · gremlin · barril bajo techo y un gremlin en el tejado (x0 = primer barril) */
const hall = (x0, m = 'wood') => ({
  blocks: [box('tnt', x0, G), box('tnt', x0 + 140, G), post(m, x0 - 45, G, 120), post(m, x0 + 185, G, 120), beam(m, x0 + 70, G - 120, 252)],
  enemies: [foe('basic', x0 + 70, G), foe('basic', x0 + 70, G - 142)],
});
/** Fortín de dos celdas con un barril en la celda vacía (x = centro) */
const fort = (x, mats) => {
  const f = fortress(mats[0], x, { cols: 2, floors: 2, cell: 110, mats, enemies: [['basic', null], ['basic']] });
  return { blocks: [...f.blocks, box('tnt', x + 55, G)], enemies: f.enemies };
};

/**
 * «Demolición exprés»: fortalezas con barriles. Solo dos pájaros. `variant` rota el diseño en cada intento.
 * Cada diseño tiene DOS grupos separados (sus barriles no se alcanzan entre sí): hace falta un tiro para cada uno,
 * y el segundo grupo pide un tiro más alto.
 */
export const TWO_SHOT_LAYOUTS = [
  // El polvorín: dos naves de madera, cada una con su fila de barriles
  () => {
    const a = hall(1380);
    const b = hall(1800, 'glass');
    return { name: 'El polvorín', hint: 'Dos naves, dos tiros: enciende un barril de cada una.', blocks: [...a.blocks, ...b.blocks], enemies: [...a.enemies, ...b.enemies] };
  },
  // Los dos fortines: el barril está dentro, junto al gremlin
  () => {
    const a = fort(1400, ['glass', 'wood']);
    const b = fort(1830, ['ice', 'glass']);
    return { name: 'Los dos fortines', hint: 'Cada fortín guarda un barril: un tiro para cada uno.', blocks: [...a.blocks, ...b.blocks], enemies: [...a.enemies, ...b.enemies] };
  },
  // El puente: un barril en un estante y otro debajo del puente
  () => ({
    name: 'El puente de los barriles',
    hint: 'Un barril en el estante y otro bajo el puente.',
    blocks: [...tntShelf(1380, 150), post('stone', 1850, G, 110), post('wood', 2030, G, 110), beam('wood', 1940, G - 110, 224), box('tnt', 1940, G)],
    enemies: [foe('basic', 1310, G), foe('basic', 1450, G), foe('basic', 1900, G - 132), foe('basic', 1980, G - 132), foe('basic', 2100, G)],
  }),
];

export function twoShotsLevel(variant = 0) {
  const n = TWO_SHOT_LAYOUTS.length;
  const i = ((Number(variant) || 0) % n + n) % n;
  const a = TWO_SHOT_LAYOUTS[i]();
  return base({
    id: `LG-DEMO-${i + 1}`,
    name: a.name,
    world: 9,
    bg: 'bg_w9_mines',
    ground: 'ground_world9',
    archetype: 'desafio',
    birds: ['black', 'black'],
    objective: { type: 'enemies', text: a.hint },
    starThresholds: [8000, 16000, 24000],
    blocks: a.blocks,
    enemies: a.enemies,
  });
}

/** «Racha imparable»: arena. Los gremlins y los pájaros los repone el motor del reto. */
export function streakArenaLevel() {
  const t = tower('wood', 1700, 1, { mats: ['wood'], enemies: ['basic'] });
  return base({
    id: 'LG-RACHA',
    name: 'La arena de las rachas',
    world: 12,
    bg: 'bg_survival',
    ground: 'ground_world12',
    archetype: 'desafio',
    math: { hidden: 0.15 },
    birds: ['red', 'yellow', 'red'],
    objective: { type: 'enemies', text: `Encadena ${STREAK_TARGET} aciertos seguidos. ¡Tú puedes!` },
    starThresholds: [20000, 45000, 70000],
    blocks: t.blocks,
    enemies: [...t.enemies, foe('basic', 1450, G), foe('basic', 1950, G)],
  });
}

/** Jefes de la campaña 1 que sirven para «Intocable» (nivel final de cada mundo con jefe propio) */
export const CAMPAIGN_BOSS_WORLDS = [2, 3, 4, 5, 6, 7, 8];

/** «Intocable»: nivel del jefe elegido. boss = 'w2'…'w8' (jefe final de ese mundo) o un id de jefe 4.0 */
export function untouchableLevel(boss) {
  const m = /^w(\d+)$/.exec(String(boss || ''));
  if (m) {
    const w = Number(m[1]);
    const lv = getLevel(w, getFinalLevelIndex(w));
    if (!lv) return null;
    const copy = JSON.parse(JSON.stringify(lv));
    delete copy.ascended;
    return { ...copy, id: `LG-INT-${boss}`, world: w, kind: 'boss' };
  }
  const lv = bossArena(boss, {});
  return lv ? { ...lv, id: `LG-INT-${boss}` } : null;
}

/** «Contrarreloj legendario»: guarida del jefe en su variante legendaria */
export function legendBossLevel(bossId) {
  const lv = bossArena(bossId, { variant: 'legendary' });
  return lv ? { ...lv, id: `LG-RELOJ-${bossId}` } : null;
}

/** Nivel de un reto a partir de su `run` (lo llama el modo 'legendary') */
export function buildLegendaryLevel(run = {}) {
  switch (run.id) {
    case 'one_bird_five':
      return oneBirdLevel(run.step || 0, run.seed, run.bird || 'red');
    case 'no_abilities':
      return noAbilityLevel(run.step || 0, run.seed);
    case 'elite_gauntlet':
      return gauntletLevel(run.step || 0, run.seed);
    case 'two_shots':
      return twoShotsLevel(run.variant || 0);
    case 'streak_20':
      return streakArenaLevel();
    case 'boss_no_damage':
      return untouchableLevel(run.boss);
    case 'legend_boss_time':
      return legendBossLevel(run.boss);
    default:
      return null;
  }
}

export default LEGENDARY_CHALLENGES;
