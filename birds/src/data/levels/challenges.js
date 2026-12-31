// Niveles de DESAFÍO (dueño: agente missions-ui). GameScene los carga con {mode:'challenge', challengeId}.
// NO escriben progreso de campaña; ChallengeSystem guarda el mejor resultado en save.challenges.
// Mismo esquema que los niveles (kind:'challenge') + `challenge: {...}` con la configuración del tipo
// (metadatos, medallas y premios en data/challenges.js):
//   time      {type:'time', timeLimit: s}
//   precision {type:'precision'}   + enemigos {target:true, x, y} = dianas flotantes (ChallengeSystem las crea)
//   oneshot   {type:'oneshot'}     birds: ['…'] (uno solo)
//   tables    {type:'tables', table: n, waves:[{blocks, enemies}, …], birdsPerWave}
//             (la oleada 1 son blocks/enemies del propio nivel; las demás aparecen al limpiar la anterior)
//   survival  {type:'survival', lives: 3, birdsPerWave, refillBirds, tables}  oleadas generadas sin fin
// Todas las estructuras se colocan con las ayudas de helpers.js (apoyadas, sin solapes: estables).
import { G, T, post, beam, box, foe, frame, stack, pyramid, seat } from './helpers.js';

// ---------------------------------------------------------------------------
// Piezas reutilizables
// ---------------------------------------------------------------------------
/** Torre de dos pisos con un gremlin arriba y otro dentro */
function tower(m, cx, inner = 'basic', topFoe = 'basic') {
  const f1 = frame(m, cx, G, 150, 110);
  const f2 = frame(m, cx, f1.top, 110, 80);
  const blocks = [...f1.blocks, ...f2.blocks];
  const enemies = [foe(inner, cx, G), foe(topFoe, cx, f2.top)];
  return { blocks, enemies };
}

/** Caseta: marco con caja de cristal encima y un gremlin dentro */
function hut(m, cx, type = 'basic') {
  const f = frame(m, cx, G, 140, 100);
  return { blocks: [...f.blocks, box('glass', cx, f.top, 44)], enemies: [foe(type, cx, G)] };
}

/** Pirámide con un gremlin en la cima */
function hill(m, cx, rows = 3, type = 'basic') {
  const p = pyramid(m, cx, G, rows, 44);
  return { blocks: p.blocks, enemies: [foe(type, cx, p.top)] };
}

/** Une varias piezas en {blocks, enemies} */
function join(...parts) {
  return { blocks: parts.flatMap((p) => p.blocks || []), enemies: parts.flatMap((p) => p.enemies || []) };
}

/** Diana flotante (ChallengeSystem la convierte en un enemigo estático con textura fx_target) */
const target = (x, y) => ({ type: 'basic', target: true, x, y });

// ---------------------------------------------------------------------------
// CONTRARRELOJ
// ---------------------------------------------------------------------------
const TIME1 = join(hut('wood', 1300), hill('glass', 1650, 3), tower('wood', 1980));
const TIME2 = join(tower('ice', 1320, 'basic', 'bucket'), hill('glass', 1640, 3, 'bucket'), hut('stone', 1900, 'basic'), hut('ice', 2120, 'basic'));
const TIME3 = (() => {
  const a = tower('stone', 1320, 'bucket', 'helmet');
  const b = hut('wood', 1640, 'bucket');
  const c = hill('stone', 1930, 3, 'basic');
  const t = [box('tnt', 1500, G, 44), box('tnt', 2120, G, 44)];
  return { blocks: [...a.blocks, ...b.blocks, ...c.blocks, ...t], enemies: [...a.enemies, ...b.enemies, ...c.enemies, foe('basic', 2200, G)] };
})();

// ---------------------------------------------------------------------------
// PRECISIÓN (dianas flotantes y obstáculos)
// ---------------------------------------------------------------------------
const PREC1 = {
  blocks: [post('wood', 1720, G, 150), post('wood', 1745, G, 150), box('wood', 1450, G, 44), box('wood', 1450, G - 44, 44)],
  enemies: [target(1300, 610), target(1560, 520), target(1880, 640)],
};
const PREC2 = (() => {
  const f = frame('wood', 2000, G, 180, 140, { beamM: 'glass' });
  return {
    blocks: [post('stone', 1620, G, 190), stack('wood', 1380, G, 3).blocks, ...f.blocks].flat(),
    enemies: [target(1380, 560), target(1520, 420), target(1780, 600), target(2000, 720)],
  };
})();
const PREC3 = (() => {
  const f1 = frame('stone', 1550, G, 200, 150, { beamM: 'glass' });
  const f2 = frame('wood', 1950, G, 200, 120, { beamM: 'glass' });
  return {
    blocks: [...f1.blocks, ...f2.blocks, post('glass', 1800, G, 220), box('stone', 2200, G, 44)],
    enemies: [target(1550, 720), target(1550, 560), target(1950, 735), target(2200, 520)],
  };
})();

// ---------------------------------------------------------------------------
// UN SOLO LANZAMIENTO (todo está pensado para reaccionar en cadena)
// ---------------------------------------------------------------------------
const ONE1 = (() => {
  // torre sobre un sótano de TNT: cualquier golpe fuerte en la base la hace saltar
  const base = [box('tnt', 1440, G, 44), box('tnt', 1500, G, 44), box('tnt', 1560, G, 44)];
  const f1 = frame('wood', 1500, G, 320, 90);
  const f2 = frame('wood', 1500, f1.top, 160, 90);
  return {
    blocks: [...base, ...f1.blocks, ...f2.blocks, box('tnt', 1500, f1.top, 44)],
    enemies: [foe('basic', 1375, f1.top), foe('basic', 1625, f1.top), foe('basic', 1500, f2.top)],
  };
})();
const ONE2 = (() => {
  // fila de fichas de dominó altas que caen sobre la TNT del final
  const posts = [1300, 1380, 1460, 1540, 1620].map((x) => post('wood', x, G, 170, 24));
  const tnt = [box('tnt', 1700, G, 44), box('tnt', 1700, G - 44, 44), box('tnt', 1840, G, 44)];
  const h = frame('wood', 1980, G, 160, 100);
  return {
    blocks: [...posts, ...tnt, ...h.blocks, box('tnt', 1980, h.top, 44)],
    enemies: [foe('basic', 1770, G), foe('basic', 1980, G), foe('basic', 2120, G)],
  };
})();
const ONE3 = (() => {
  // cadena de TNT cada 170 px (radio de explosión 200) bajo tres casetas de piedra: una chispa y ¡bum!
  const huts = [
    [1335, 'bucket'],
    [1675, 'helmet'],
    [2015, 'bucket'],
  ];
  const blocks = [];
  const enemies = [];
  for (const [x, type] of huts) {
    const f = frame('stone', x, G, 150, 110);
    blocks.push(...f.blocks, box('tnt', x, G, 44));
    enemies.push(foe(type, x, f.top));
  }
  for (const x of [1505, 1845, 2185]) blocks.push(box('tnt', x, G, 44));
  enemies.push(foe('basic', 1560, G), foe('basic', 1900, G));
  return { blocks, enemies };
})();

// ---------------------------------------------------------------------------
// TABLAS CONCRETAS (3 oleadas)
// ---------------------------------------------------------------------------
const TAB_WAVES = [
  join(hut('wood', 1400), hill('glass', 1800, 2)),
  join(tower('wood', 1500, 'basic', 'basic'), hut('ice', 1950, 'bucket')),
  join(hill('stone', 1350, 3, 'bucket'), tower('wood', 1750, 'bucket', 'basic'), hut('glass', 2100, 'basic')),
];
const TAB_WAVES_HARD = [
  join(hut('stone', 1400, 'bucket'), hill('ice', 1800, 3)),
  join(tower('stone', 1500, 'bucket', 'basic'), hut('wood', 1950, 'helmet')),
  join(hill('stone', 1350, 3, 'helmet'), tower('wood', 1750, 'bucket', 'bucket'), hut('glass', 2100, 'basic')),
];

function tablesLevel(id, name, table, waves) {
  return {
    id,
    name,
    kind: 'challenge',
    birds: ['red', 'yellow', 'red', 'blue'],
    tables: [table],
    objective: { type: 'enemies', text: `¡Solo la tabla del ${table}! Derrota las 3 oleadas` },
    starThresholds: [10000, 30000, 50000],
    boss: false,
    blocks: waves[0].blocks,
    enemies: waves[0].enemies,
    challenge: { type: 'tables', table, waves: waves.slice(1), birdsPerWave: ['red', 'black'] },
  };
}

// ---------------------------------------------------------------------------
// SUPERVIVENCIA (oleadas generadas por ChallengeSystem a partir de estas plantillas)
// ---------------------------------------------------------------------------
export const SURVIVAL_TEMPLATES = [
  (t) => join(hut('wood', 1450, t[0]), hill('glass', 1850, 2, t[1])),
  (t) => join(tower('wood', 1550, t[0], t[1]), hut('ice', 2000, t[2])),
  (t) => join(hill('stone', 1350, 3, t[0]), hut('wood', 1750, t[1]), hut('glass', 2100, t[2])),
  (t) => join(tower('stone', 1400, t[0], t[1]), tower('wood', 1900, t[2], t[3])),
  (t) => join(hut('stone', 1300, t[0]), hill('wood', 1650, 3, t[1]), tower('ice', 2050, t[2], t[3])),
];

function survivalLevel(id, name, tables, extra = {}) {
  const first = SURVIVAL_TEMPLATES[0](['basic', 'basic']);
  return {
    id,
    name,
    kind: 'challenge',
    birds: ['red', 'yellow', 'red'],
    tables,
    objective: { type: 'enemies', text: '¡Aguanta todas las oleadas que puedas! Tienes 3 vidas' },
    starThresholds: [10000, 40000, 80000],
    boss: false,
    blocks: first.blocks,
    enemies: first.enemies,
    challenge: { type: 'survival', lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'blue', 'black'], maxWaves: 30, ...extra },
    ...(extra.level || {}),
  };
}

// ---------------------------------------------------------------------------
// Lista de niveles
// ---------------------------------------------------------------------------
export const CHALLENGE_LEVELS = [
  {
    id: 'c-time-1',
    name: 'Carrera en el bosque',
    kind: 'challenge',
    birds: ['red', 'yellow', 'red', 'blue', 'red'],
    tables: [2, 3, 4, 5],
    objective: { type: 'enemies', text: '¡Contrarreloj! Derriba a todos antes de que acabe el tiempo' },
    starThresholds: [8000, 20000, 32000],
    boss: false,
    ...TIME1,
    challenge: { type: 'time', timeLimit: 150 },
  },
  {
    id: 'c-time-2',
    name: 'Prisa en las montañas',
    kind: 'challenge',
    birds: ['red', 'blue', 'yellow', 'red', 'black', 'red'],
    tables: [6, 7],
    objective: { type: 'enemies', text: '¡Contrarreloj! Derriba a todos antes de que acabe el tiempo' },
    starThresholds: [10000, 26000, 40000],
    boss: false,
    ...TIME2,
    challenge: { type: 'time', timeLimit: 170 },
  },
  {
    id: 'c-time-3',
    name: 'Huida del volcán',
    kind: 'challenge',
    birds: ['red', 'black', 'yellow', 'red', 'black', 'blue', 'red'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: '¡Contrarreloj! Usa la TNT para ir más rápido' },
    starThresholds: [12000, 30000, 46000],
    boss: false,
    ...TIME3,
    challenge: { type: 'time', timeLimit: 190 },
  },
  {
    id: 'c-prec-1',
    name: 'Dianas del bosque',
    kind: 'challenge',
    birds: ['red', 'red', 'yellow', 'red'],
    tables: [2, 3, 4, 5],
    objective: { type: 'targets', text: '¡Precisión! Rompe las 3 dianas' },
    starThresholds: [6000, 9000, 12000],
    boss: false,
    ...PREC1,
    challenge: { type: 'precision' },
  },
  {
    id: 'c-prec-2',
    name: 'Dianas en el desierto',
    kind: 'challenge',
    birds: ['red', 'yellow', 'red', 'blue', 'red', 'yellow'],
    tables: [4, 5, 6],
    objective: { type: 'targets', text: '¡Precisión! Rompe las 4 dianas' },
    starThresholds: [8000, 12000, 16000],
    boss: false,
    ...PREC2,
    challenge: { type: 'precision' },
  },
  {
    id: 'c-prec-3',
    name: 'Dianas del castillo',
    kind: 'challenge',
    birds: ['red', 'black', 'yellow', 'red', 'black', 'blue'],
    tables: [7, 8, 9],
    objective: { type: 'targets', text: '¡Precisión! Rompe las 4 dianas escondidas' },
    starThresholds: [8000, 12000, 16000],
    boss: false,
    ...PREC3,
    challenge: { type: 'precision' },
  },
  {
    id: 'c-one-1',
    name: 'Un tiro, una torre',
    kind: 'challenge',
    birds: ['black'],
    tables: [2, 3, 4, 5],
    objective: { type: 'enemies', text: '¡Un solo pájaro! Apunta a la TNT de la base' },
    starThresholds: [10000, 19000, 23000],
    boss: false,
    ...ONE1,
    challenge: { type: 'oneshot' },
  },
  {
    id: 'c-one-2',
    name: 'Efecto dominó',
    kind: 'challenge',
    birds: ['yellow'],
    tables: [3, 4, 5, 6],
    objective: { type: 'enemies', text: '¡Un solo pájaro! Empuja la primera ficha de dominó' },
    starThresholds: [10000, 19000, 23000],
    boss: false,
    ...ONE2,
    challenge: { type: 'oneshot' },
  },
  {
    id: 'c-one-3',
    name: 'La gran explosión',
    kind: 'challenge',
    birds: ['red'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: '¡Un solo pájaro! Una chispa en la TNT lo enciende todo' },
    starThresholds: [15000, 36000, 42000],
    boss: false,
    ...ONE3,
    challenge: { type: 'oneshot' },
  },
  tablesLevel('c-tab-6', 'Oleadas del 6', 6, TAB_WAVES),
  tablesLevel('c-tab-7', 'Oleadas del 7', 7, TAB_WAVES),
  tablesLevel('c-tab-8', 'Oleadas del 8', 8, TAB_WAVES_HARD),
  tablesLevel('c-tab-9', 'Oleadas del 9', 9, TAB_WAVES_HARD),
  survivalLevel('c-surv-1', 'Supervivencia en el bosque', [2, 3, 4, 5]),
  survivalLevel('c-surv-2', 'Supervivencia en la isla', [4, 5, 6, 7, 8], { hpScale: 1.15 }),
  survivalLevel('c-surv-3', 'Supervivencia galáctica', [6, 7, 8, 9], { hpScale: 1.3, level: { gravity: { x: 0, y: 0.8 } } }),
];

// Desafío de la fundación (oculto: no está en el catálogo data/challenges.js, no sale en la pantalla).
// Se conserva para pruebas antiguas (QA: __MB.gotoLevel(1, 0, {mode:'challenge', challengeId:'c-demo'})).
const DEMO_F = frame('wood', 1750, G, 150, 110);
CHALLENGE_LEVELS.push({
  id: 'c-demo',
  name: 'Desafío relámpago',
  kind: 'challenge',
  hidden: true,
  birds: ['red', 'yellow', 'red'],
  tables: [2, 3, 4, 5],
  objective: { type: 'enemies', text: '¡Desafío! Derriba a todos con pocos pájaros' },
  starThresholds: [6000, 20000, 32000],
  boss: false,
  blocks: [...DEMO_F.blocks, box('glass', 1750, DEMO_F.top, 44)],
  enemies: [foe('basic', 1750, G), foe('basic', 1750, DEMO_F.top - 44)],
});

export function getChallengeLevel(id) {
  const lv = CHALLENGE_LEVELS.find((l) => l.id === id);
  return lv ? JSON.parse(JSON.stringify(lv)) : null;
}

export default CHALLENGE_LEVELS;
