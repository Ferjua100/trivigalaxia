// Mundo 2 — Desierto Matemático (tablas del 4 y del 5). Se estrena Trío (pájaro azul).
// Coordenadas: x,y = centro del bloque en px de mundo; suelo en G (800).
// Todo se coloca con las ayudas de helpers.js, que calculan la y exacta de apoyo.
// 3.0 (levels-12): el desierto tiene sus propias configuraciones: obeliscos muy altos (2-4), templo con
// trampas (2-6), arenas movedizas que se hunden (2-8) y una fortaleza con portón que abren los aciertos y
// tormenta de arena (2-9). Enemigos nuevos de uno en uno: tortuga (2-2), saltarín (2-3), murciélago ladrón (2-7).

import { G, T, post, beam, box, foe, frame, stack, pyramid, seat } from './helpers.js';
import { tallTower, fortress, boulderTrap, hiddenTnt, collapsing, gate, merge } from './prefabs.js';

// ---------------------------------------------------------------------------
// 2-1: casitas de cristal. Primer nivel con Trío (ideal para romper cristal).
// ---------------------------------------------------------------------------
const H1A = frame('glass', 1500, G, 120, 80, { beamM: 'wood' }); // top 698
const H1B = frame('glass', 1720, G, 120, 80, { beamM: 'wood' }); // top 698
const H1C = frame('glass', 1720, H1B.top, 120, 80, { beamM: 'wood' }); // top 596
const P1 = stack('wood', 1950, G, 2); // top 712

const level1 = {
  id: '2-1',
  name: 'Casitas de cristal',
  birds: ['blue', 'red', 'blue', 'red', 'blue'], // QA 3.0: un pájaro más (4 para 4 gremlins no dejaba margen)
  tables: [4],
  objective: { type: 'enemies', text: '¡Llega Trío! Tócalo en el aire para dividirlo en tres' },
  starThresholds: [14000, 26000, 36000],
  boss: false,
  archetype: 'casitas-de-cristal',
  scenery: 'desert',
  blocks: [...H1A.blocks, ...H1B.blocks, ...H1C.blocks, box('glass', 1720, H1C.top, 40), ...P1.blocks],
  enemies: [foe('basic', 1500, G), foe('basic', 1720, G), foe('basic', 1720, H1B.top), foe('scout', 1950, P1.top)],
};

// ---------------------------------------------------------------------------
// 2-2: la pirámide de arena, con una cámara secreta en su interior.
// ---------------------------------------------------------------------------
const CH2 = G - 88; // cara superior de los pilares de la cámara (712)
const RF2 = CH2 - T; // techo de madera de la cámara (690)
const PY2 = pyramid('wood', 1750, RF2, 3); // filas de 3, 2 y 1 cajas
const PY2_2 = RF2 - 88; // cara superior de la fila de 2 cajas (602)
const TOP2 = seat('basic', 1750, PY2_2, 'wood'); // gremlin sentado en la cima

const level2 = {
  id: '2-2',
  name: 'La pirámide de arena',
  birds: ['red', 'blue', 'red', 'blue', 'red'],
  tables: [5],
  objective: { type: 'enemies', text: 'Un gremlin se esconde en la pirámide… ¡y llega la tortuga blindada! Si se mete en el caparazón, vuelve a dispararle' },
  starThresholds: [14000, 28000, 40000],
  boss: false,
  archetype: 'pirámide-con-cámara',
  scenery: 'desert',
  blocks: [
    post('stone', 1624, G, 88, 88),
    post('stone', 1876, G, 88, 88),
    beam('wood', 1750, CH2, 252),
    ...PY2.blocks.slice(0, 5), // sin la caja de la cima: ahí está el gremlin
    ...TOP2.blocks,
    { ...box('glass', 1600, CH2, 40), tag: 'vasijas' }, // 3.0 (secrets): estructura secundaria (abre el secreto 2-S1)
    { ...box('glass', 1900, CH2, 40), tag: 'vasijas' },
  ],
  enemies: [foe('basic', 1750, G), TOP2.enemy, foe('turtle', 2060, G)], // 3.0: se estrena la tortuga blindada, sola y a la vista
  pickups: [{ id: '2-2:gema', type: 'gem', variant: 'red', pos: { x: 1750, y: 460 } }], // gema sobre la cima
  structures: [{ tag: 'vasijas', name: 'Las vasijas de la pirámide' }], // 3.0 (secrets): unlock {type:'structure', levelId:'2-2', tag:'vasijas'}
};

// ---------------------------------------------------------------------------
// 2-3: el oasis (3.0: llega el SALTARÍN). Una rana con patas de muelle esquiva el primer pájaro que se
// le acerca… y se queda cansada: el segundo la pilla.
// ---------------------------------------------------------------------------
const SA3 = frame('wood', 1400, G, 140, 80, { beamM: 'stone' }); // top 698
const SB3 = frame('stone', 2090, G, 150, 90, { pw: 26, beamM: 'wood' }); // top 688
const PALM = G - 150; // tronco de la palmera (650)

const level3 = {
  id: '2-3',
  name: 'El oasis',
  birds: ['red', 'blue', 'red', 'red', 'blue'],
  tables: [4, 5],
  objective: { type: 'noMiss', text: '¡Un saltarín! Esquiva el primer tiro y luego se cansa. Derriba a los 4 sin fallar' },
  starThresholds: [16000, 32000, 46000],
  boss: false,
  archetype: 'oasis-con-saltarín',
  scenery: 'temple',
  blocks: [
    ...SA3.blocks,
    box('glass', 1400, SA3.top, 40),
    post('wood', 1620, G, 150, 26),
    beam('wood', 1620, PALM, 110),
    box('tnt', 1975, G, 44),
    ...SB3.blocks,
  ],
  enemies: [foe('basic', 1400, G), foe('basic', 1620, PALM - T), foe('jumper', 1810, G), foe('bucket', 2090, G)],
  // mapa del tesoro entre la cabaña y la palmera
  pickups: [{ id: '2-3:mapa', type: 'map', pos: { x: 1510, y: 560 } }],
};

// ---------------------------------------------------------------------------
// 2-4: torres del desierto (3.0: TORRES MUY ALTAS de precisión). Tres obeliscos de distinta altura
// con un gremlin en un piso concreto de cada uno: hay que apuntar bien.
// ---------------------------------------------------------------------------
const TA4 = tallTower('wood', 1400, 3, { enemies: [null, 'basic', null], roof: 'thief' });
const TB4 = tallTower('wood', 1700, 5, { h: 84, enemies: [null, null, 'bucket', null, null], roof: 'basic' });
const TC4 = tallTower('wood', 2000, 4, { enemies: [null, 'basic', null, null] });

const level4 = {
  id: '2-4',
  name: 'Torres del desierto',
  birds: ['red', 'blue', 'yellow', 'red', 'red'],
  tables: [4],
  objective: { type: 'fewBirds', value: 3, text: 'Tres obeliscos altísimos: ¡apunta al piso de cada gremlin! Reto: gana con 3 pájaros' },
  starThresholds: [20000, 40000, 56000],
  boss: false,
  archetype: 'obeliscos-muy-altos',
  scenery: 'ruins',
  ...merge(TA4, TB4, TC4),
  // llave y estrella dorada flotando entre los obeliscos
  pickups: [
    { id: '2-4:llave', type: 'key', pos: { x: 1550, y: 420 } },
    { id: '2-4:estrella', type: 'goldStar', pos: { x: 1850, y: 330 } },
  ],
};

// ---------------------------------------------------------------------------
// 2-5: MINI-JEFE. El Faraón Gremlin en su templo de piedra.
// ---------------------------------------------------------------------------
const B5 = G - 24; // base de piedra (776)
const K5 = frame('stone', 1800, B5, 300, 160, { pw: 30, beamM: 'wood' }); // top 594
const TOP5 = seat('basic', 1800, K5.top, 'wood', 36); // gremlin sentado en el tejado
const GW5 = stack('glass', 1560, G, 3, 40); // muro de cristal (680)

const level5 = {
  id: '2-5',
  name: 'El Faraón Gremlin',
  birds: ['red', 'blue', 'red', 'blue', 'red', 'red'],
  tables: [4, 5],
  objective: { type: 'enemies', text: '¡Jefe! Cada acierto lanza un rayo al Faraón. Derriba también a sus guardias' },
  starThresholds: [30000, 50000, 65000],
  boss: true,
  archetype: 'jefe-templo',
  scenery: 'desert_night',
  blocks: [
    beam('stone', 1800, G, 320, 24),
    ...K5.blocks,
    box('glass', 1700, K5.top, 40),
    box('glass', 1900, K5.top, 40),
    ...TOP5.blocks,
    ...GW5.blocks,
  ],
  enemies: [{ ...foe('boss', 1800, B5), bossName: 'FARAÓN GREMLIN', bossHat: 'boss_hat_pharaoh', bossHatW: 1.75, bossHatDy: 0.72 }, TOP5.enemy, foe('bucket', 1480, G)],
};

// ---------------------------------------------------------------------------
// 2-6: el templo de las trampas (3.0: ESTRUCTURAS CON TRAMPAS). Un botón rojo suelta dos rocas sobre el
// templo, y una caja "de madera" con una chispa es en realidad TNT. La tinaja agrietada esconde a un
// gremlin emboscado (encuentro especial), y el cofre dorado necesita una llave.
// ---------------------------------------------------------------------------
const TP6 = frame('stone', 1700, G, 180, 110, { pw: 26, beamM: 'glass' }); // templo con techo de cristal (top 668)
const RK6 = boulderTrap(1700, 300, { n: 2, s: 72, plate: { x: 1540, y: G - 12 }, tag: 'rocas' });
const HT6 = hiddenTnt(1960, G, { disguise: 'wood', tag: 'tnt-oculto' });
const JAR6 = stack('glass', 1280, G, 2, 46).blocks.map((b) => ({ ...b, tag: 'tinaja' }));

const level6 = {
  id: '2-6',
  name: 'El templo de las trampas',
  birds: ['blue', 'red', 'blue', 'red', 'yellow'],
  tables: [5],
  objective: { type: 'enemies', text: '¡Usa las trampas! Pulsa el botón rojo para soltar las rocas y busca la caja con chispa' },
  starThresholds: [18000, 32000, 44000],
  boss: false,
  archetype: 'templo-con-trampas',
  scenery: 'temple',
  ...merge(RK6, HT6, [...TP6.blocks, box('wood', 2004, G), box('wood', 2048, G), box('wood', 1982, G - 44), box('wood', 2026, G - 44), ...JAR6]),
  enemies: [foe('basic', 1700, G), foe('bucket', 1840, G), foe('basic', 2004, G - 88), foe('helmet', 2170, G)],
  structures: [{ tag: 'tinaja', name: 'La tinaja agrietada' }],
  encounters: [{ id: 'ambusher', when: { structure: 'tinaja' } }],
  pickups: [{ id: '2-6:cofre', type: 'chest', gold: true, key: true, pos: { x: 1400, y: G - 34 } }],
};

// ---------------------------------------------------------------------------
// 2-7: el puente de piedra (3.0: llega el MURCIÉLAGO LADRÓN). Vuela sobre el puente con su saco, roba
// monedas y, si no lo derribas en 3 turnos, se escapa con ellas.
// ---------------------------------------------------------------------------
const PT7 = G - 132; // pilares (668)
const DK7 = PT7 - 24; // tablero de piedra (644)
const TW7 = frame('wood', 2060, G, 100, 140); // atalaya (top 638)

const level7 = {
  id: '2-7',
  name: 'El puente de piedra',
  birds: ['red', 'blue', 'blue', 'red', 'yellow'],
  tables: [4, 5],
  objective: { type: 'noMiss', text: '¡Un murciélago ladrón! Derríbalo antes de que huya con las monedas. Sin fallos: el TNT es tu amigo' },
  starThresholds: [22000, 38000, 54000],
  boss: false,
  archetype: 'puente-con-ladrón-volador',
  scenery: 'ruins',
  blocks: [
    ...stack('stone', 1500, G, 3).blocks,
    ...stack('stone', 1800, G, 3).blocks,
    beam('stone', 1650, PT7, 344, 24),
    box('glass', 1650, DK7, 40),
    box('tnt', 1650, G, 44),
    ...TW7.blocks,
  ],
  enemies: [
    foe('basic', 1580, DK7),
    foe('basic', 1720, DK7),
    foe('bucket', 1570, G),
    foe('helmet', 2060, TW7.top),
    { type: 'thiefbat', x: 1650, y: 430 },
  ],
};

// ---------------------------------------------------------------------------
// 2-8: la gran muralla (3.0: TERRENO QUE SE DERRUMBA). Detrás de la muralla hay arenas movedizas: después
// de cada disparo se hunde un tramo y lo que tiene encima se cae. En la almena de cristal hay una reliquia.
// ---------------------------------------------------------------------------
const WL8 = stack('stone', 1380, G, 4); // muralla (top 624)
const LT8 = frame('wood', 1610, G, 140, 90); // cobertizo (top 688)
const W2_8 = stack('wood', 1830, G, 2); // top 712
const TA8 = frame('wood', 2050, G, 120, 100); // 678
const TB8 = frame('glass', 2050, TA8.top, 120, 80, { beamM: 'wood' }); // 576

const level8 = {
  id: '2-8',
  name: 'La gran muralla',
  birds: ['red', 'blue', 'red', 'red', 'yellow'],
  tables: [4, 5],
  objective: { type: 'fewBirds', value: 3, text: '¡Arenas movedizas! El suelo se hunde tras cada disparo. Reto: gana con 3 pájaros o menos' },
  starThresholds: [20000, 38000, 54000],
  boss: false,
  archetype: 'muralla-y-arenas-movedizas',
  scenery: 'desert',
  ...merge(collapsing(1500, 2160, { segments: 3, everyTurns: 1, startTurn: 2, depth: 40 }), [
    ...WL8.blocks,
    { ...box('glass', 1380, WL8.top, 40), tag: 'almena' },
    ...LT8.blocks,
    box('tnt', 1610, LT8.top, 40),
    ...W2_8.blocks,
    ...TA8.blocks,
    ...TB8.blocks,
  ]),
  enemies: [foe('builder', 1610, G), foe('basic', 1830, W2_8.top), foe('basic', 2050, G), foe('basic', 2050, TA8.top)],
  structures: [{ tag: 'almena', name: 'La almena de cristal' }],
  // OBJETO OCULTO que abre el nivel legendario 2-S3: la reliquia del faraón, dentro de la almena de cristal
  pickups: [{ id: '2-8:reliquia', type: 'relic', name: 'Reliquia del faraón', pos: { x: 1380, y: WL8.top - 30 }, hiddenBehind: 'almena' }],
};

// ---------------------------------------------------------------------------
// 2-9: la fortaleza de arena (3.0: MECANISMO POR ACIERTO + TORMENTA). Un portón de piedra tapa la
// fortaleza: se abre con 2 aciertos. En el tercer turno llega una tormenta de arena que empuja a los pájaros.
// ---------------------------------------------------------------------------
const FT9 = fortress('stone', 1790, { cols: 3, floors: 2, cell: 130, h: 100, mats: ['wood', 'wood'], enemies: [['bucket', null, 'multiplier'], ['basic', 'basic']] }); // top 556
const TOP9 = seat('helmet', 1790, FT9.top, 'wood');
const GT9 = gate('stone', 1490, G, 210, { w: 30, tag: 'porton', trigger: 'correct:2', lever: { x: 1390, y: G - 40 }, id: 'porton' });

const level9 = {
  id: '2-9',
  name: 'La fortaleza de arena',
  birds: ['blue', 'red', 'yellow', 'blue', 'red', 'red'],
  tables: [4, 5],
  objective: { type: 'enemies', text: 'Con 2 aciertos se abre el portón. ¡Y cuidado con la tormenta de arena! 5 gremlins y un barril de TNT' },
  starThresholds: [24000, 40000, 55000],
  boss: false,
  archetype: 'fortaleza-con-portón-y-tormenta',
  scenery: 'ruins',
  ...merge(FT9, GT9, [...TOP9.blocks, box('tnt', 1790, G, 44)]),
  enemies: [...FT9.enemies, TOP9.enemy],
  events: [{ type: 'storm', when: { turn: 3 }, turns: 2 }],
  // fragmento del Sello del Fénix con candado matemático: 2 aciertos seguidos
  pickups: [{ id: '2-9:fragmento', type: 'fragment', pos: { x: 1290, y: 560 }, mathLock: { sequence: 2, collect: 'auto' } }],
};

// ---------------------------------------------------------------------------
// 2-10: JEFE FINAL del desierto (EXPANSIÓN 2.0, bosses-a). El GÓLEM DE PIEDRA en su plataforma.
// Armadura por piezas (pecho, casco, brazos): el TNT junto a él rompe todas las piezas a la vez.
// Pájaros ≥ aciertos necesarios (2 para el pecho + 5 al núcleo) gracias a los refuerzos de jefe.
// ---------------------------------------------------------------------------
const B10 = G - 30; // 770: cara superior de la plataforma de piedra
const OUT10 = frame('wood', 1420, G, 120, 90); // 688
const TW10 = frame('stone', 1590, G, 104, 110, { pw: 26 }); // atalaya: top 668

const level10 = {
  id: '2-10',
  name: 'El Gólem del Desierto',
  birds: ['red', 'blue', 'yellow', 'red', 'blue', 'yellow', 'red'],
  tables: [4, 5],
  objective: { type: 'enemies', text: '¡Jefe final! Rompe la armadura del Gólem pieza a pieza. ¡El TNT la destroza!' },
  starThresholds: [40000, 62000, 80000],
  boss: true,
  archetype: 'jefe-gólem',
  scenery: 'temple',
  blocks: [
    beam('stone', 1890, G, 440, 30),
    box('tnt', 1748, B10, 44),
    box('tnt', 2050, B10, 44),
    ...OUT10.blocks,
    box('glass', 1420, OUT10.top, 40),
    ...TW10.blocks,
    ...stack('glass', 1500, G, 2, 40).blocks,
    box('stone', 2180, G, 44),
  ],
  enemies: [
    { type: 'boss', bossType: 'golem', x: 1890, y: B10 - 83, bossName: 'GÓLEM DE PIEDRA' },
    foe('basic', 1590, TW10.top),
    foe('bucket', 1420, G),
    foe('helmet', 2180, G - 44),
  ],
};

export default [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10];
