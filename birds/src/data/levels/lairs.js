// GUARIDAS de los seis JEFES ADICIONALES (4.0). Dueño: agente `bosses`.
// Cada guarida es un nivel completo (mismo esquema que los de campaña) que se juega con el modo 'lair':
//   scene.start('Game', { mode: 'lair', run: { bossId: 'kraken', variant: 'legendary' | null } })   (progression/Endgame.js)
//
// API (sin Phaser: la usan Endgame.js, el generador de la Torre, la Supervivencia y tools/check-levels.mjs):
//   LAIR_LEVELS[bossId]                      nivel de la guarida de cada jefe adicional (clave = bossId, id 'L-<bossId>')
//   getLairLevel(bossId, opts)               COPIA lista para jugar. opts: {variant: 'legendary'|'ascended', ...opciones de bossArena}
//   bossArena(bossId, opts)                  lanza CUALQUIER jefe 4.0 (los seis adicionales y los cuatro finales) en un
//                                            escenario dado. opts: {variant, bg, ground, world, id, name, birds: [ids],
//                                            bare: true (sin estructuras ni guardia), objective, tables, hidden}.
//                                            Para un jefe adicional parte de su guarida; para un final (kronos, ignar,
//                                            zerath, astrion) monta una arena limpia (sus mecánicas de mundo son opcionales).
//   LAIR_BG / LAIR_WORLD                     fondo y mundo (suelo, paleta) de cada guarida
// Variante legendaria (Torre cada 20 pisos, desafíos legendarios): el jefe recibe `variant` (más vida, una fase y
// ataques extra, factor oculto al final) y la guarida da dos pájaros más.
import { GROUND_Y } from '../../config/constants.js';
import { BOSS_RADII, box, beam, post } from './helpers.js';
import { LAIR_BOSS_IDS, ENDGAME_BOSS_IDS, getEndgameBoss, LAIR_BOSS_INFO } from '../endgameBosses.js';
import { eliteMinion } from '../enemies/v4elites.js';

const G = GROUND_Y;
const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const BOSS_X = 1850;

export const LAIR_BG = { spiderQueen: 'bg_w9_crystals', colossus: 'bg_w12_fortress', darkPhoenix: 'bg_w10_nest', kraken: 'bg_w12_crystal', skeletonKing: 'bg_w9_temple', meteorEater: 'bg_w12_core' };
export const LAIR_WORLD = { spiderQueen: 9, colossus: 12, darkPhoenix: 10, kraken: 12, skeletonKing: 9, meteorEater: 12 };
const FINAL_BG = { kronos: 'bg_w9_city', ignar: 'bg_w10_palace', zerath: 'bg_w11_core', astrion: 'bg_w12_throne' };
const FINAL_WORLD = { kronos: 9, ignar: 10, zerath: 11, astrion: 12 };

const bossEntry = (bossId) => ({ type: 'boss', bossType: bossId, x: BOSS_X, y: G - (BOSS_RADII[bossId] || 90) - 1 });
/** Plataforma de piedra fija con una caja de TNT encima (a la altura a la que se pone el jefe) */
const tntShelf = (x, h, w = 84) => [
  { m: 'stone', x, y: G - h, w, h: 22, static: true, invulnerable: true },
  { m: 'tnt', x, y: G - h - 11 - 22, w: 44, h: 44 },
];
/** Torre pequeña: dos postes, viga y (opcional) caja encima */
const smallTower = (m, x, h = 110, top = null) => {
  const out = [post(m, x - 44, G, h), post(m, x + 44, G, h), beam(m, x, G - h, 132)];
  if (top) out.push(box(top, x, G - h - 22));
  return out;
};

// Cada arena deja libre lo que su jefe necesita (huecos para esbirros, cañones, tentáculos, barreras, rocas…) y pone
// un par de cajas de TNT a mano: una explosión cerca le quita vida al jefe y dos golpes a sus piezas.
const ARENAS = {
  // EL TELAR DE SEDA — telarañas en el aire (x 620-1590), arañitas en x 1290-1680
  spiderQueen: () => ({
    birds: ['red', 'yellow', 'black', 'blue', 'red', 'yellow', 'black', 'red'],
    objective: 'Cambia de puntería para esquivar las telarañas. ¡Acertar a la primera quema una!',
    blocks: [...smallTower('wood', 1200, 110, 'glass'), ...tntShelf(1640, 150)],
    enemies: [{ type: 'spiderling', x: 1200, y: G - 110 - 22 - 44 - 21 }],
  }),
  // LA FORTALEZA DE ENGRANAJES — brazo en x 1635, cañones en 1520 y 1370, chatarra en 1700 y 1645
  colossus: () => ({
    birds: ['red', 'black', 'yellow', 'black', 'red', 'blue', 'black', 'red'],
    objective: 'Desmonta su brazo y sus cañones: cada parte rota le da un cortocircuito.',
    blocks: [...smallTower('wood', 1210, 110, 'tnt'), box('wood', 1130, G), ...tntShelf(1445, 210)],
    enemies: [],
  }),
  // EL NIDO DE CENIZA — vuela a 290 y 430 de altura: TNT a esas alturas
  darkPhoenix: () => ({
    birds: ['red', 'yellow', 'black', 'yellow', 'red', 'blue', 'black', 'yellow', 'red'],
    objective: 'Cambia de altura a menudo: apunta donde esté. ¡Y prepárate, que renace!',
    blocks: [...tntShelf(1640, 250), ...tntShelf(1610, 410), ...smallTower('wood', 1300, 90)],
    enemies: [],
  }),
  // LA LAGUNA DE CRISTAL — tentáculos por el suelo (x 780-1600) y por el techo
  kraken: () => ({
    birds: ['red', 'black', 'yellow', 'red', 'black', 'blue', 'red', 'yellow', 'black', 'red'],
    objective: 'Rompe sus tentáculos para que salga a la superficie. ¡Cada acierto rompe uno!',
    blocks: [...tntShelf(1680, 230)],
    enemies: [],
  }),
  // LA CRIPTA DEL REY — esqueletos en x 1230-1520, barreras en 1680 y 1580
  skeletonKing: () => ({
    birds: ['red', 'yellow', 'black', 'blue', 'red', 'black', 'yellow', 'red'],
    objective: 'Tumba a sus esqueletos y revienta los orbes antes de que los lance.',
    blocks: [...smallTower('stone', 1160, 88, 'tnt'), ...tntShelf(1700, 300)],
    enemies: [eliteMinion('skeleton', 1420, G)],
  }),
  // EL CINTURÓN DE ASTEROIDES — meteoritos por el cielo (x 820-1230 → su boca), rocas en 1670 y 1600
  meteorEater: () => ({
    birds: ['red', 'yellow', 'black', 'yellow', 'red', 'blue', 'black', 'yellow', 'red'],
    objective: 'Intercepta los meteoritos con tus pájaros antes de que se los coma. ¡Acertar a la primera frena uno!',
    blocks: [...smallTower('wood', 1250, 110, 'glass'), ...smallTower('glass', 1440, 88), ...tntShelf(1690, 260)],
    enemies: [],
  }),
};

function lair(bossId) {
  const b = getEndgameBoss(bossId);
  const info = LAIR_BOSS_INFO[bossId] || {};
  const a = ARENAS[bossId]();
  return {
    id: `L-${bossId}`,
    world: LAIR_WORLD[bossId] || 9,
    name: `${info.lair || 'Guarida'}: ${b ? b.short : bossId}`,
    kind: 'boss',
    bg: LAIR_BG[bossId] || 'bg_tower_a',
    birds: a.birds,
    tables: ALL,
    math: { hidden: 0.25 },
    objective: { type: 'enemies', text: a.objective },
    starThresholds: [30000, 60000, 80000],
    blocks: a.blocks,
    enemies: [...a.enemies, bossEntry(bossId)],
  };
}

/** bossId → nivel de su guarida */
export const LAIR_LEVELS = Object.fromEntries(LAIR_BOSS_IDS.map((id) => [id, lair(id)]));

/**
 * Nivel para combatir a CUALQUIER jefe 4.0 en el escenario que se pida (Torre del Caos, Supervivencia, desafíos…).
 * Devuelve una copia nueva cada vez, o null si el jefe no existe.
 */
export function bossArena(bossId, opts = {}) {
  if (!ENDGAME_BOSS_IDS.includes(bossId)) return null;
  const base = LAIR_LEVELS[bossId];
  const b = getEndgameBoss(bossId);
  const lv = base
    ? JSON.parse(JSON.stringify(base))
    : {
        id: `B-${bossId}`,
        world: FINAL_WORLD[bossId] || 9,
        name: b ? b.name : bossId,
        kind: 'boss',
        bg: FINAL_BG[bossId] || 'bg_tower_a',
        birds: ['red', 'black', 'yellow', 'red', 'blue', 'red', 'black', 'red'],
        tables: ALL,
        math: { hidden: 0.25 },
        objective: { type: 'enemies', text: 'Acierta para lanzar golpes matemáticos y derriba al jefe.' },
        starThresholds: [30000, 60000, 80000],
        blocks: [],
        enemies: [bossEntry(bossId)],
      };
  if (opts.bare) {
    lv.blocks = [];
    lv.enemies = lv.enemies.filter((e) => e.type === 'boss');
  }
  const legend = opts.variant === 'legendary' || opts.variant === 'ascended';
  if (opts.variant) for (const e of lv.enemies) if (e.type === 'boss') e.variant = opts.variant;
  if (legend) {
    lv.birds = [...lv.birds, 'black', 'red'];
    lv.math = { hidden: 0.35 };
    lv.name = `${lv.name} (legendario)`;
    lv.starThresholds = lv.starThresholds.map((n) => Math.round(n * 1.6));
  }
  for (const k of ['bg', 'ground', 'world', 'id', 'name', 'tables', 'music']) if (opts[k] != null) lv[k] = opts[k];
  if (Array.isArray(opts.birds) && opts.birds.length) lv.birds = opts.birds.slice();
  if (opts.objective) lv.objective = { type: 'enemies', text: String(opts.objective) };
  if (opts.hidden != null) lv.math = { hidden: opts.hidden };
  return lv;
}

/** COPIA del nivel de una guarida (opts.variant: 'legendary' | 'ascended' para la Torre y los desafíos; resto = bossArena) */
export function getLairLevel(bossId, opts = {}) {
  if (!LAIR_LEVELS[bossId]) return null;
  return bossArena(bossId, opts);
}

export default LAIR_LEVELS;
