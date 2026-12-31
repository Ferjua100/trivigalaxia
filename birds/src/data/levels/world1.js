// Mundo 1 — Bosque de las Tablas.
// 3.0 (levels-12): cada nivel presenta UNA novedad sencilla y propia del bosque: puente colgado de cuerdas (1-4),
// topos (1-6), casa del árbol de tres pisos con madriguera secreta (1-7), madriguera bajo el suelo (1-8),
// plataformas en los árboles con ascensor por aciertos (1-9). 1-1…1-3 siguen siendo el tutorial suave.
// Coordenadas: x,y = centro del bloque en px de mundo. El suelo está en GROUND_Y (800).
// Para que las estructuras sean ESTABLES al aparecer, todo se coloca con estas ayudas que
// calculan la y exacta a partir de la superficie sobre la que se apoya (sin solapes).

import { G, T, post, beam, box, foe, frame, stack, pyramid } from './helpers.js';
import { hangingPlatform, pitBunker, platforms, merge } from './prefabs.js';

// Compatibilidad: las ayudas vivían aquí; ahora están en helpers.js
export { post, beam, box, foe };

// ---------------------------------------------------------------------------
// 1-1: tutorial. Una torre de madera sencilla con 2 gremlins.
// ---------------------------------------------------------------------------
const L1_PT = G - 120; // parte superior de los postes de la planta baja (680)
const L1_B1 = L1_PT - T; // cara superior de la primera viga (658)
const L1_PT2 = L1_B1 - 70; // postes cortos del piso alto (588)
const L1_B2 = L1_PT2 - T; // tejado (566)

const level1 = {
  id: '1-1',
  name: '¡Primer vuelo!',
  birds: ['red', 'red', 'red'],
  tables: [1, 2],
  objective: { type: 'enemies', text: 'Derriba a los 2 gremlins' },
  starThresholds: [10000, 18000, 22000], // 3.0: en el tutorial bastan 2 lanzamientos para las 3 estrellas
  boss: false,
  tutorial: true,
  archetype: 'tutorial-torre',
  scenery: 'forest',
  launchScale: 0.75, // goma más suave: un tiro "a tope" a 30-50° cae sobre la torre
  blocks: [
    // planta baja
    post('wood', 1260, G, 120),
    post('wood', 1380, G, 120),
    beam('wood', 1320, L1_PT, 176),
    // piso alto
    post('wood', 1272, L1_B1, 70),
    post('wood', 1368, L1_B1, 70),
    beam('wood', 1320, L1_PT2, 150),
    // adornos laterales
    box('wood', 1180, G, 44),
    box('wood', 1460, G, 44),
    box('wood', 1460, G - 44, 36),
  ],
  enemies: [foe('basic', 1320, G), foe('basic', 1320, L1_B1)],
};

// ---------------------------------------------------------------------------
// 1-2: dos torres, cristal y un gremlin con cubo.
// ---------------------------------------------------------------------------
const A_PT = G - 100; // 700
const A_B = A_PT - T; // 678
const B_PT = G - 140; // 660
const B_B1 = B_PT - T; // 638
const B_PT2 = B_B1 - 80; // 558
const B_B2 = B_PT2 - T; // 536

const level2 = {
  id: '1-2',
  name: 'Torres gemelas',
  birds: ['red', 'red', 'red'],
  tables: [2, 3],
  objective: { type: 'enemies', text: 'Derriba a los 3 gremlins' },
  starThresholds: [15000, 27000, 37000],
  boss: false,
  archetype: 'torres-gemelas',
  scenery: 'forest',
  blocks: [
    // torre A (madera + cristal)
    post('wood', 1200, G, 100),
    post('wood', 1300, G, 100),
    beam('glass', 1250, A_PT, 140),
    // torre B
    post('wood', 1540, G, 140),
    post('wood', 1660, G, 140),
    beam('wood', 1600, B_PT, 170),
    post('glass', 1550, B_B1, 80),
    post('glass', 1650, B_B1, 80),
    beam('wood', 1600, B_PT2, 140),
    box('glass', 1600, B_B2, 40),
    // muro bajo de protección
    box('wood', 1420, G, 44),
    box('wood', 1420, G - 44, 44),
  ],
  enemies: [foe('basic', 1250, A_B), foe('bucket', 1600, B_B1), foe('basic', 1600, G)],
};

// ---------------------------------------------------------------------------
// 1-3: fortaleza de piedra con TNT. Se estrena Rayo (pájaro amarillo).
// ---------------------------------------------------------------------------
const F_PT = G - 120; // 680
const F_B = F_PT - T; // 658
const F_PT2 = F_B - 90; // 568
const F_B2 = F_PT2 - T; // 546

const level3 = {
  id: '1-3',
  name: 'El fuerte de piedra',
  birds: ['red', 'yellow', 'red', 'red'], // QA 3.0: un pájaro más (3 para 3 gremlins no dejaba margen)
  tables: [1, 2, 3],
  objective: { type: 'enemies', text: 'Derriba a los 3 gremlins. ¡Prueba a Rayo y el TNT!' },
  starThresholds: [12000, 22000, 32000],
  boss: false,
  archetype: 'fuerte-con-tnt',
  scenery: 'garden',
  blocks: [
    // postes de piedra
    post('stone', 1480, G, 120, 24),
    post('stone', 1600, G, 120, 24),
    post('stone', 1720, G, 120, 24),
    post('stone', 1840, G, 120, 24),
    // vigas de madera
    beam('wood', 1540, F_PT, 118),
    beam('wood', 1660, F_PT, 118),
    beam('wood', 1780, F_PT, 118),
    // TNT en la planta baja
    box('tnt', 1660, G, 48),
    // segundo piso
    post('wood', 1625, F_B, 90),
    post('wood', 1695, F_B, 90),
    beam('glass', 1660, F_PT2, 130),
    box('glass', 1540, F_B, 44),
    box('glass', 1780, F_B, 44),
    // parapeto
    box('stone', 1380, G, 50),
  ],
  enemies: [foe('helmet', 1540, G), foe('basic', 1780, G), foe('basic', 1660, F_B2)],
};


// ---------------------------------------------------------------------------
// 1-4: el puente colgante (3.0: ESTRUCTURA SUSPENDIDA). El puente cuelga de dos cuerdas de verdad:
// un pájaro que cruza una cuerda la corta y los gremlins se caen. Otro vigila debajo.
// ---------------------------------------------------------------------------
const BR4 = hangingPlatform(1650, 640, 300, { tag: 'puente-colgante' }); // tablón 1500..1800, cara superior 629
const PL4 = stack('stone', 1430, G, 3); // pilares de piedra a los lados (top 668)
const PR4 = stack('stone', 1870, G, 3);

const level4 = {
  id: '1-4',
  name: 'El puente colgante',
  birds: ['red', 'red', 'red', 'red'],
  tables: [2],
  objective: { type: 'noMiss', text: 'El puente cuelga de dos cuerdas: ¡córtalas con un pájaro! Derriba a los 3 gremlins sin fallar' },
  starThresholds: [14000, 26000, 36000],
  boss: false,
  archetype: 'puente-suspendido',
  scenery: 'forestfalls',
  ...merge(BR4, [...PL4.blocks, ...PR4.blocks, box('wood', 2000, G, 44), box('wood', 2000, G - 44, 44)]),
  enemies: [foe('basic', 1575, BR4.top), foe('basic', 1725, BR4.top), foe('bucket', 1650, G)],
  // gema de colección flotando sobre el puente, entre las dos cuerdas
  pickups: [{ id: '1-4:gema', type: 'gem', variant: 'green', pos: { x: 1650, y: 500 } }],
};

// ---------------------------------------------------------------------------
// 1-5: MINI-JEFE. El Rey Gremlin se esconde en un fuerte de piedra.
// Cada acierto le lanza un rayo (5 aciertos lo derrotan); los secuaces hay que derribarlos.
// ---------------------------------------------------------------------------
const K5 = frame('stone', 1750, G, 250, 160, { pw: 30, beamM: 'wood' }); // fuerte (top 618)
const K5_TW = frame('wood', 1450, G, 110, 90); // atalaya (top 688)
const K5_SH = frame('wood', 2060, G, 120, 80); // refugio trasero (top 698)

const level5 = {
  id: '1-5',
  name: 'El Rey del Bosque',
  birds: ['red', 'red', 'yellow', 'red', 'red', 'red'],
  tables: [1, 2, 3],
  objective: { type: 'enemies', text: '¡Jefe! Cada acierto lanza un rayo al Rey del Bosque. Derriba también a sus secuaces' },
  starThresholds: [30000, 55000, 72000],
  boss: true,
  archetype: 'jefe-fuerte',
  scenery: 'forest_dusk',
  blocks: [
    ...K5.blocks,
    box('glass', 1750, K5.top, 40),
    ...K5_TW.blocks,
    box('glass', 1350, G, 44),
    ...K5_SH.blocks,
    box('wood', 2060, K5_SH.top, 40),
  ],
  enemies: [{ ...foe('boss', 1750, G), bossName: 'REY DEL BOSQUE' }, foe('basic', 1450, K5_TW.top), foe('basic', 1680, K5.top), foe('bucket', 2060, G)],
};

// ---------------------------------------------------------------------------
// 1-6: la pirámide de cajas (3.0: llega el TOPO). En el claro de delante un topo asoma por dos
// montones de tierra: hay que disparar cuando está fuera.
// ---------------------------------------------------------------------------
const PY6 = pyramid('wood', 1720, G, 4); // top 624
const H6 = frame('wood', 2000, G, 120, 90, { beamM: 'glass' }); // casita (top 688)

const level6 = {
  id: '1-6',
  name: 'La pirámide de cajas',
  birds: ['red', 'yellow', 'red', 'red'],
  tables: [3],
  // la meta coincide con la condición del secreto 1-S3 (score ≥ 38.000) y con la 3.ª estrella
  objective: { type: 'score', value: 38000, text: '¡Cuidado con el topo! Dispara cuando asome. Derriba a todos. Reto: consigue 38.000 puntos' },
  starThresholds: [16000, 28000, 38000],
  boss: false,
  archetype: 'pirámide-con-topo',
  scenery: 'garden',
  blocks: [...PY6.blocks, ...H6.blocks, box('glass', 2000, H6.top, 40)],
  enemies: [
    { ...foe('mole', 1400, G), behavior: { id: 'burrower', holes: [1300, 1480] } },
    foe('basic', 1720, PY6.top),
    foe('bucket', 2000, G),
    foe('basic', 1880, G),
  ],
  // estrella dorada sobre la cima de la pirámide
  pickups: [{ id: '1-6:estrella', type: 'goldStar', pos: { x: 1720, y: 470 } }],
};

// ---------------------------------------------------------------------------
// 1-7: ventanas de cristal (3.0: FORTALEZA VERTICAL de tres pisos + CAMINO ALTERNATIVO). La casa del
// árbol tiene la pared delantera de cristal. Detrás, una caja vieja tapa la madriguera secreta (1-S2).
// ---------------------------------------------------------------------------
const W7_1 = G - 90 - T; // techo del primer piso (688)
const W7_2 = W7_1 - 90 - T; // techo del segundo piso (576)
const W7_3 = W7_2 - 90 - T; // tejado (464)
const S7 = frame('wood', 1960, G, 110, 70); // caseta (top 708)

const level7 = {
  id: '1-7',
  name: 'Ventanas de cristal',
  birds: ['red', 'yellow', 'red', 'red'],
  tables: [2, 3],
  objective: { type: 'enemies', text: 'Tres pisos con ventanas de cristal: rómpelas y derriba a los 4 gremlins' },
  starThresholds: [16000, 30000, 42000],
  boss: false,
  archetype: 'casa-vertical-de-tres-pisos',
  scenery: 'forestfalls',
  blocks: [
    // primer piso: pared de cristal delante, madera detrás
    post('glass', 1631, G, 90),
    post('wood', 1769, G, 90),
    beam('wood', 1700, G - 90, 160),
    // segundo piso
    post('glass', 1631, W7_1, 90),
    post('wood', 1769, W7_1, 90),
    beam('wood', 1700, W7_1 - 90, 160),
    // tercer piso
    post('glass', 1631, W7_2, 90),
    post('wood', 1769, W7_2, 90),
    beam('wood', 1700, W7_2 - 90, 160),
    // caseta trasera
    ...S7.blocks,
    { ...box('wood', 1880, G, 40), tag: 'caja-vieja' }, // estructura secundaria que tapa la madriguera
  ],
  enemies: [foe('basic', 1700, G), foe('bucket', 1700, W7_1), foe('basic', 1700, W7_2), foe('basic', 1960, S7.top)],
  // ENTRADA SECRETA al nivel oculto 1-S2 (unlock {type:'path', levelId:'1-7', entranceId:'madriguera'})
  structures: [{ tag: 'caja-vieja', name: 'La caja vieja' }],
  entrances: [{ id: 'madriguera', pos: { x: 1880, y: G - 52 }, hiddenBehind: 'caja-vieja', name: 'La madriguera secreta', size: 104 }],
  // llave en el tejado de la casa del árbol
  pickups: [{ id: '1-7:llave', type: 'key', pos: { x: 1700, y: W7_3 - 50 } }],
};

// ---------------------------------------------------------------------------
// 1-8: barricada de TNT (3.0: FORTALEZA SUBTERRÁNEA). Dos gremlins se esconden en una madriguera
// bajo el suelo, con tapa de madera y un barril de TNT encima. Al fondo, un cofre con candado matemático.
// ---------------------------------------------------------------------------
const BUR8 = pitBunker(1560, { width: 240, depth: 90, lidM: 'wood', enemies: ['basic', 'basic'], tag: 'tapa' }); // tapa 1410..1710
const WALL8 = stack('stone', 1320, G, 2); // parapeto (top 712)
const TW8 = frame('wood', 1980, G, 130, 120); // torre (top 658)

const level8 = {
  id: '1-8',
  name: 'Barricada de TNT',
  birds: ['red', 'yellow', 'red', 'red'],
  tables: [1, 2, 3],
  objective: { type: 'fewBirds', value: 2, text: 'Hay gremlins escondidos bajo el suelo. ¡Busca el TNT! Reto: gana con solo 2 pájaros' },
  starThresholds: [16000, 30000, 42000],
  boss: false,
  archetype: 'madriguera-subterránea',
  scenery: 'forest',
  ...merge(BUR8, [...WALL8.blocks, box('glass', 1320, WALL8.top, 40), box('tnt', 1560, BUR8.top, 44), ...TW8.blocks, box('tnt', 2090, G, 44)]),
  enemies: [...BUR8.enemies, foe('bucket', 1980, G), foe('basic', 1980, TW8.top)],
  // cofre con candado: 2 aciertos seguidos lo abren (dentro hay un mapa del tesoro)
  pickups: [{ id: '1-8:cofre', type: 'chest', pos: { x: 1820, y: G - 34 }, mathLock: { sequence: 2 }, reward: { coins: 25 }, contains: [{ type: 'map' }] }],
};

// ---------------------------------------------------------------------------
// 1-9: las casas de los árboles (3.0: VARIAS PLATAFORMAS + MECANISMO POR ACIERTO). Cada gremlin vigila
// desde una plataforma distinta. Con 2 aciertos, la palanca baja el ascensor del gremlin con casco.
// ---------------------------------------------------------------------------
const PF9 = platforms(
  [
    [1290, 660, 170],
    [1530, 520, 180],
    [1810, 640, 230],
    [2090, 470, 170, { tag: 'ascensor' }],
  ],
  { m: 'wood' },
);
const [P9A, P9B, P9C, P9D] = PF9.slots.map((s) => s.base);
const HUT9 = frame('wood', 1530, P9B, 110, 70); // cabaña sobre la segunda plataforma

const level9 = {
  id: '1-9',
  name: 'Las casas de los árboles',
  birds: ['red', 'yellow', 'red', 'red', 'yellow', 'red'],
  tables: [2, 3],
  objective: { type: 'enemies', text: 'Un gremlin en cada plataforma. ¡Con 2 aciertos la palanca baja el ascensor!' },
  starThresholds: [20000, 36000, 50000],
  boss: false,
  archetype: 'plataformas-en-los-árboles',
  scenery: 'garden',
  blocks: [
    ...PF9.blocks,
    ...HUT9.blocks,
    { ...box('wood', 1730, P9C, 44), tag: 'barril' },
    { ...box('wood', 1730, P9C - 44, 44), tag: 'barril' },
  ],
  enemies: [
    foe('basic', 1290, P9A),
    foe('bucket', 1530, P9B),
    foe('basic', 1850, P9C),
    foe('helmet', 2090, P9D),
    { ...foe('mole', 1500, G), behavior: { id: 'burrower', holes: [1420, 1640] } },
  ],
  mechanisms: [{ id: 'ascensor', trigger: 'correct:2', action: 'slidePlatform', targetTag: 'ascensor', dy: 170, lever: { x: 2090, y: G - 40 } }],
  structures: [{ tag: 'barril', name: 'Los barriles de la plataforma' }],
  // fragmento del Sello del Fénix escondido detrás de los barriles
  pickups: [{ id: '1-9:fragmento', type: 'fragment', pos: { x: 1730, y: P9C - 40 }, hiddenBehind: 'barril' }],
  events: [{ type: 'supplyDrop', when: { turn: 3 } }],
};

// ---------------------------------------------------------------------------
// 1-10: JEFE FINAL del bosque. Fortaleza de piedra sobre una plataforma, con puesto avanzado.
// (hp / questionsToDefeat: refuerzo opcional del jefe final si Boss lee estos campos)
// 3.0: mismo jefe y recompensas; un secuaz vigila desde un columpio colgado de cuerdas.
// ---------------------------------------------------------------------------
const F10_B = G - 30; // plataforma de piedra (770)
const F10 = frame('stone', 1850, F10_B, 280, 170, { pw: 30, bh: 26, beamM: 'stone' }); // top 574
const OUT10 = frame('wood', 1450, G, 130, 100); // puesto avanzado (top 678)
const SW10 = hangingPlatform(1250, 560, 170, { enemies: ['basic'], tag: 'columpio' });

const level10 = {
  id: '1-10',
  name: 'El gran Rey del Bosque',
  birds: ['red', 'yellow', 'red', 'red', 'yellow', 'red', 'red'],
  tables: [1, 2, 3],
  objective: { type: 'enemies', text: '¡Jefe final! Acierta para lanzar rayos al Rey y derriba su fortaleza' },
  starThresholds: [40000, 65000, 85000],
  boss: true,
  archetype: 'jefe-fortaleza-con-columpio',
  scenery: 'forestfalls',
  ...merge(SW10, [
    beam('stone', 1850, G, 360, 30),
    ...F10.blocks,
    box('glass', 1730, F10.top, 40),
    box('glass', 1970, F10.top, 40),
    ...OUT10.blocks,
    box('glass', 1450, OUT10.top, 40),
    ...stack('stone', 2160, G, 2).blocks,
  ]),
  enemies: [
    { ...foe('boss', 1850, F10_B), hp: 520, questionsToDefeat: 6, bossName: 'GRAN REY DEL BOSQUE' },
    foe('helmet', 1850, F10.top),
    foe('basic', 1450, G),
    ...SW10.enemies,
    foe('bucket', 2160, G - 88),
  ],
  // reliquia sobre la fortaleza del Rey
  pickups: [{ id: '1-10:reliquia', type: 'relic', pos: { x: 1850, y: F10.top - 150 } }],
};

export default [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10];
