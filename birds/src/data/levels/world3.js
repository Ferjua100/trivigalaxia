// Mundo 3 — Montañas de Cristal (tablas del 6 y del 7). Se estrena Bum (pájaro negro) y el hielo.
// Coordenadas: x,y = centro del bloque en px de mundo; suelo en G (800).
// Todo se coloca con las ayudas de helpers.js y los prefabs de prefabs.js (calculan la y exacta de apoyo).
//
// REDISEÑO 3.0 (agente levels-34). Se conservan ids, nombres, tablas, tipo de objetivo y jefes; cambia el
// diseño para que cada nivel sea distinto del anterior. Elementos PROPIOS de este mundo: carámbanos y
// rocas colgadas de cuerdas, cuevas bajo el suelo (fosos con tapa), lagos helados que se hunden,
// escaleras de plataformas de roca, el rastrillo que se abre con aciertos y la ventisca.
// Enemigos 3.0 que se presentan aquí, uno por nivel: camaleón (3-3), tortuga blindada (3-4), gólem de
// cristal (3-6), chamán de hielo (3-7) y fantasma duplicador (3-9).
// Escenarios: peaks · crystalcave · snowcastle · peaks_blizzard (nunca más de 2 seguidos iguales).
// Secretos que se descubren desde aquí: 3-S1 (puntuación en 3-1), 3-S2 (grieta escondida de 3-3) y
// 3-S3 (muñeco de nieve de 3-6). Los objetos secretos 2.0 (bola de cristal en 3-2, mapa en 3-6) siguen
// en el cielo, a la izquierda de las estructuras.

import { G, T, post, beam, box, foe, frame, stack, seat } from './helpers.js';
import { tower, fortress, tallTower, wreckingBall, pitBunker, platforms, movingObstacle, gate, collapsing, secretDoor, merge } from './prefabs.js';

// ---------------------------------------------------------------------------
// 3-1: hielo frágil. Primer nivel con Bum y primer CARÁMBANO colgado: si un pájaro corta la cuerda,
// cae sobre la caseta. (Con 30.000 puntos aquí se descubre el nivel secreto 3-S1.)
// ---------------------------------------------------------------------------
const A1 = tower('ice', 1480, 2, { span: 130, h: [90, 80], enemies: ['basic', 'basic'] }); // top 586
const H1 = { blocks: [post('ice', 1795, G, 90, 26), post('ice', 1905, G, 90, 26)] }; // caseta sin techo: el carámbano cae dentro
const C1 = wreckingBall(1850, 440, { s: 76, m: 'stone', tag: 'carambano' }); // hielo macizo: pesa como una roca
C1.blocks[0].texture = 'block_ice_sq';

const level1 = {
  id: '3-1',
  name: 'Hielo frágil',
  archetype: 'carámbano-colgado',
  scenery: 'peaks',
  birds: ['black', 'red', 'blue', 'red'],
  tables: [6],
  objective: { type: 'enemies', text: '¡Llega Bum! Tócalo en el aire y... ¡BUM! Corta la cuerda del carámbano y derriba a los 4 gremlins' },
  starThresholds: [14000, 26000, 38000],
  boss: false,
  randomEvents: false, // primer nivel con Bum: sin sorpresas
  randomEncounters: false,
  ...merge(A1, C1, [...H1.blocks, box('ice', 1480, A1.top, 40)]),
  enemies: [...A1.enemies, { type: 'flyer', x: 1660, y: 420, behavior: { id: 'flying', range: 90, amp: 40 } }, foe('bucket', 1850, G)],
  pickups: [{ id: '3-1:gema', type: 'gem', variant: 'blue', pos: { x: 1665, y: 610 }, name: 'Zafiro de escarcha', hint: 'Brilla en el aire, entre la torre de hielo y la caseta del nivel 3-1.' }],
};

// ---------------------------------------------------------------------------
// 3-2: la cueva helada. FORTALEZA SUBTERRÁNEA: los gremlins con casco se esconden en una cueva bajo el
// suelo, tapada con una losa de hielo. Hay que romper la tapa y colar a Bum dentro.
// ---------------------------------------------------------------------------
const P2 = pitBunker(1720, { width: 240, depth: 90, lidM: 'ice', enemies: ['helmet', 'helmet'], tag: 'tapa-de-hielo' });
const W2 = stack('ice', 1450, G, 3, 40); // estalagmita (680)
const D2 = stack('ice', 2030, G, 2, 44);

const level2 = {
  id: '3-2',
  name: 'La cueva helada',
  archetype: 'cueva-subterránea',
  scenery: 'crystalcave',
  birds: ['red', 'black', 'red', 'black'],
  tables: [7],
  objective: { type: 'fewBirds', value: 2, text: 'Los gremlins se esconden bajo el suelo. Rompe la tapa de hielo y mete a Bum en la cueva. ¡Intenta usar solo 2 pájaros!' },
  starThresholds: [12000, 24000, 36000],
  boss: false,
  ...merge(P2, [...W2.blocks, ...D2.blocks, box('ice', 2030, D2.top, 36)]),
  enemies: [...P2.enemies, foe('freezer', 1720, P2.top)],
  // cofre con SECUENCIA: se abre con 3 aciertos seguidos (o tocando el candado mientras apuntas)
  pickups: [{ id: '3-2:cofre', type: 'chest', pos: { x: 2150, y: G - 36 }, mathLock: { sequence: 3 }, reward: { coins: 40 }, name: 'Cofre de la cueva', hint: 'Al fondo de la cueva helada (3-2) hay un cofre con candado: acierta 3 multiplicaciones seguidas.' }],
};

// ---------------------------------------------------------------------------
// 3-3: la escalera de cristal. VARIAS PLATAFORMAS de roca, cada una más alta. Se presenta el CAMALEÓN
// (se disfraza del bloque de hielo que tiene al lado). Delante, un muro de hielo esconde una grieta:
// CAMINO ALTERNATIVO hacia el nivel secreto 3-S2.
// ---------------------------------------------------------------------------
const PF3 = platforms([
  [1320, 700, 170],
  [1510, 620, 170],
  [1700, 540, 170],
  [1890, 460, 170],
]);
const [SA3, SB3, SC3, SD3] = PF3.slots.map((s) => s.base);
const DOOR3 = secretDoor('ice', 1180, { id: 'grieta', rows: 3, tag: 'muro-de-hielo', name: 'La grieta azul', structureName: 'El muro de hielo' });

const level3 = {
  id: '3-3',
  name: 'La escalera de cristal',
  archetype: 'plataformas-en-escalera',
  scenery: 'crystalcave',
  birds: ['red', 'blue', 'black', 'red', 'blue'],
  tables: [6, 7],
  objective: { type: 'enemies', text: 'Sube la escalera: un gremlin en cada plataforma. ¡Ojo con el camaleón, que se disfraza de hielo!' },
  starThresholds: [18000, 32000, 46000],
  boss: false,
  ...merge(PF3, DOOR3, [box('tnt', 1455, SB3, 40), box('ice', 1660, SC3, 44), box('ice', 1834, SD3, 40), box('ice', 1946, SD3, 40)]),
  enemies: [foe('basic', 1320, SA3), foe('bucket', 1535, SB3), foe('chameleon', 1715, SC3), foe('helmet', 1890, SD3)],
  events: [{ type: 'supplyDrop', when: { turn: 3 }, prize: 'bird' }], // un pájaro de regalo para quien explora
  pickups: [{ id: '3-3:llave', type: 'key', pos: { x: 1415, y: 520 }, name: 'Llave de escarcha', hint: 'Flota entre las dos primeras plataformas de la escalera de cristal (3-3).' }],
};

// ---------------------------------------------------------------------------
// 3-4: la torre de hielo. TORRE MUY ALTA (5 pisos): precisión. Abajo espera la TORTUGA BLINDADA, que se
// mete en el caparazón cuando la ve venir y luego se queda cansada.
// ---------------------------------------------------------------------------
const TT4 = tallTower('ice', 1600, 5, { mats: ['stone', 'stone', 'wood', 'ice', 'ice'], enemies: ['bucket', null, 'basic', null, null], roof: 'helmet' });
const HUT4 = frame('ice', 2090, G, 120, 80); // top 698

const level4 = {
  id: '3-4',
  name: 'La torre de hielo',
  archetype: 'torre-alta',
  scenery: 'snowcastle',
  birds: ['red', 'black', 'blue', 'red', 'red'],
  tables: [7],
  objective: { type: 'noMiss', text: 'Sin fallos: derriba la torre más alta. La tortuga se esconde en su caparazón: ¡dale cuando esté cansada!' },
  starThresholds: [18000, 34000, 50000],
  boss: false,
  ...merge(TT4, [...HUT4.blocks, box('ice', 2090, HUT4.top, 40), box('ice', 1420, G, 44)]),
  enemies: [...TT4.enemies, foe('turtle', 1880, G), foe('basic', 2090, G)],
  pickups: [{ id: '3-4:estrella', type: 'goldStar', pos: { x: 1440, y: 330 }, name: 'Estrella de la cumbre', hint: 'Está muy alta, a la izquierda de la torre de hielo del nivel 3-4.' }],
};

// ---------------------------------------------------------------------------
// 3-5: MINI-JEFE. El Rey de las Nieves en su fortaleza de piedra y hielo.
// ---------------------------------------------------------------------------
const B5 = G - 30; // 770
const K5 = frame('stone', 1850, B5, 280, 160, { pw: 30, beamM: 'ice', bh: 26 }); // top 584
const FR5 = frame('ice', 1480, G, 120, 80); // top 698

const level5 = {
  id: '3-5',
  name: 'El Rey de las Nieves',
  birds: ['red', 'black', 'blue', 'red', 'black', 'red'],
  tables: [6, 7],
  objective: { type: 'enemies', text: '¡Jefe! Cada acierto lanza un rayo al Rey de las Nieves. Derriba a sus guardias' },
  starThresholds: [32000, 52000, 70000],
  boss: true,
  archetype: 'jefe-rey-de-las-nieves',
  scenery: 'peaks_blizzard',
  blocks: [
    beam('stone', 1850, G, 360, 30),
    ...K5.blocks,
    box('ice', 1760, K5.top, 44),
    box('ice', 1940, K5.top, 44),
    ...FR5.blocks,
    box('ice', 1480, FR5.top, 40),
  ],
  enemies: [{ ...foe('boss', 1850, B5), bossName: 'REY DE LAS NIEVES', bossHat: 'hat_santa', bossHatW: 1.5 }, foe('helmet', 1850, K5.top), foe('basic', 1480, G)],
};

// ---------------------------------------------------------------------------
// 3-6: el puente helado. TERRENO QUE SE DERRUMBA: el lago helado se hunde un tramo tras cada disparo
// (y el puente con él). Se presenta el GÓLEM DE CRISTAL: hay que darle en turnos seguidos.
// El muñeco de nieve de la izquierda es una estructura secundaria: destruirlo descubre el secreto 3-S3.
// ---------------------------------------------------------------------------
const PT6 = G - 88; // pilares (712)
const DK6 = PT6 - T; // tablero (690)
const LAKE6 = collapsing(1410, 2010, { segments: 4, depth: 70, order: 'ltr' });
const SNOW6 = [box('ice', 1250, G, 48), box('ice', 1250, G - 48, 40), box('ice', 1250, G - 88, 30)].map((b) => ({ ...b, tag: 'muneco-de-nieve' }));

const level6 = {
  id: '3-6',
  name: 'El puente helado',
  archetype: 'lago-que-se-hunde',
  scenery: 'peaks',
  birds: ['blue', 'black', 'red', 'blue', 'red'],
  tables: [6],
  objective: { type: 'enemies', text: 'El lago helado se hunde tras cada disparo. Derriba a los gremlins y dale al gólem de cristal dos turnos seguidos' },
  starThresholds: [20000, 38000, 56000],
  boss: false,
  ...merge(LAKE6, [
    ...SNOW6,
    ...stack('stone', 1450, G, 2).blocks,
    ...stack('stone', 1830, G, 2).blocks,
    post('ice', 1650, G, 88),
    beam('ice', 1539, PT6, 222),
    beam('ice', 1751, PT6, 202),
    box('ice', 1650, DK6, 40),
    box('tnt', 1760, G, 44),
  ]),
  enemies: [foe('basic', 1540, DK6), foe('basic', 1751, DK6), foe('bucket', 1520, G), foe('basic', 1940, G), foe('crystalgolem', 2130, G)],
  structures: [{ tag: 'muneco-de-nieve', name: 'El muñeco de nieve' }],
};

// ---------------------------------------------------------------------------
// 3-7: el castillo de hielo. FORTALEZA VERTICAL de 3 pisos con un rastrillo delante que se abre con
// MECANISMO: al segundo acierto sube. Arriba manda el CHAMÁN DE HIELO, que congela los muros (¡y los
// vuelve frágiles!). Una reliquia con candado matemático espera detrás.
// ---------------------------------------------------------------------------
const F7 = fortress('stone', 1730, { cols: 3, floors: 3, cell: 120, h: 96, mats: ['stone', 'wood', 'ice'], enemies: [['helmet', null, 'basic'], ['basic', 'bucket'], ['iceshaman']] });
const GATE7 = gate('stone', 1480, G, 190, { w: 26, tag: 'rastrillo', trigger: 'correct:2', lever: { x: 1400, y: G - 40 } });

const level7 = {
  id: '3-7',
  name: 'El castillo de hielo',
  archetype: 'fortaleza-vertical-con-rastrillo',
  scenery: 'snowcastle',
  birds: ['red', 'black', 'blue', 'red', 'black'],
  tables: [6, 7],
  objective: { type: 'enemies', text: 'Asalta el castillo: al segundo acierto se abre el rastrillo. ¡El chamán congela los muros y el hielo se rompe fácil!' },
  starThresholds: [22000, 44000, 62000],
  boss: false,
  ...merge(F7, GATE7, [box('tnt', 1730, G, 40)]),
  pickups: [{ id: '3-7:reliquia', type: 'relic', pos: { x: 2060, y: G - 46 }, mathLock: { sequence: 2 }, name: 'Corona de escarcha', hint: 'Detrás del castillo de hielo (3-7) hay una reliquia con candado: acierta 2 multiplicaciones seguidas.' }],
};

// ---------------------------------------------------------------------------
// 3-8: el búnker. SUBTERRÁNEO + SUSPENDIDO: el búnker está bajo el suelo, con tapa de piedra, y encima
// cuelga una roca enorme. Corta la cuerda: la roca rompe la tapa. Dentro se esconde un fragmento del
// Sello del Fénix.
// ---------------------------------------------------------------------------
const BK8 = pitBunker(1720, { width: 230, depth: 92, lidM: 'stone', enemies: ['helmet', 'bucket'], tag: 'tapa-del-bunker' });
const ROCK8 = wreckingBall(1720, 380, { s: 84, m: 'stone', tag: 'roca-colgada' });
const IW8 = stack('ice', 1480, G, 3, 40); // 680
const AR8 = frame('ice', 2060, G, 120, 90);

const level8 = {
  id: '3-8',
  name: 'El búnker',
  archetype: 'búnker-bajo-tierra-con-roca',
  scenery: 'crystalcave',
  birds: ['black', 'red', 'black', 'red'],
  tables: [7],
  objective: { type: 'fewBirds', value: 2, text: 'El búnker está bajo tierra. Corta la cuerda de la roca para romper la tapa... ¡y usa solo 2 pájaros!' },
  starThresholds: [12000, 24000, 36000],
  boss: false,
  ...merge(BK8, ROCK8, [...IW8.blocks, box('ice', 1480, IW8.top, 40), ...AR8.blocks, box('ice', 2060, AR8.top, 40)]),
  enemies: [...BK8.enemies, foe('squire', 1720, BK8.top), foe('basic', 2060, G)],
  pickups: [{ id: '3-8:fragmento', type: 'fragment', pos: { x: 1720, y: G - 70 }, hiddenBehind: 'tapa-del-bunker', name: 'Fragmento de cristal', hint: 'Rompe la tapa del búnker del nivel 3-8: debajo guardan un fragmento del Sello del Fénix.' }],
};

// ---------------------------------------------------------------------------
// 3-9: la ciudadela. ENEMIGOS EN ZONAS SEPARADAS con un OBSTÁCULO MÓVIL (un bloque de hielo que sube y
// baja delante de la puerta) y una VENTISCA en el segundo disparo. Se presenta el FANTASMA DUPLICADOR.
// ---------------------------------------------------------------------------
const LT9 = tower('ice', 1350, 1, { span: 120, h: 100, enemies: ['basic'] }); // 678
const TOP9 = seat('basic', 1350, LT9.top, 'wood');
const ICE9 = movingObstacle(1545, G - 95, { w: 40, h: 190, m: 'ice', dy: -260, period: 3800 });
const GH9 = frame('stone', 1740, G, 150, 120, { pw: 26 }); // 658
const KP9 = tower('stone', 2040, 2, { span: 150, h: [110, 80], mats: ['stone', 'ice'], enemies: ['bucket', null] }); // 566

const level9 = {
  id: '3-9',
  name: 'La ciudadela',
  archetype: 'tres-zonas-con-hielo-móvil',
  scenery: 'peaks_blizzard',
  birds: ['red', 'blue', 'black', 'red', 'black', 'blue', 'red'], // QA 3.0: dos pájaros más (la tormenta ya no derriba nada sola)
  tables: [6, 7],
  objective: { type: 'enemies', text: 'Conquista la ciudadela: torre, puerta y torreón. ¡Lanza cuando el bloque de hielo esté arriba!' },
  starThresholds: [22000, 38000, 50000],
  boss: false,
  ...merge(LT9, ICE9, KP9, [...TOP9.blocks, ...GH9.blocks, box('tnt', 1740, GH9.top, 40), box('ice', 2040, KP9.top, 40)]),
  enemies: [...LT9.enemies, TOP9.enemy, foe('helmet', 1740, G), ...KP9.enemies, { type: 'dupghost', x: 1880, y: 430 }],
  events: [{ type: 'storm', when: { turn: 2 }, turns: 2 }],
  pickups: [{ id: '3-9:mapa', type: 'map', pos: { x: 2040, y: 505 }, name: 'Mapa de la ciudadela', hint: 'Está sobre el torreón del fondo de la ciudadela (3-9).' }],
};

// ---------------------------------------------------------------------------
// 3-10: JEFE FINAL de las montañas (EXPANSIÓN 2.0, bosses-a). La REINA DE HIELO en su palacio de cristal.
// Delante queda sitio para sus muros de hielo (fase 2). El TNT y Bum los derriten.
// ---------------------------------------------------------------------------
const B10 = G - 30; // 770: escalinata de piedra
const TL10 = frame('ice', 1450, G, 120, 90, { beamM: 'stone' }); // 688
const TR10 = frame('ice', 2150, G, 100, 110); // 668
const MID10 = frame('stone', 1620, G, 100, 100, { pw: 24 }); // 678

const level10 = {
  id: '3-10',
  name: 'El Palacio de la Reina de Hielo',
  birds: ['red', 'black', 'blue', 'red', 'black', 'blue', 'black'],
  tables: [6, 7],
  objective: { type: 'enemies', text: '¡Jefe final! Rompe el escudo de la Reina de Hielo. ¡Derrite sus muros con TNT o con Bum!' },
  starThresholds: [40000, 62000, 78000],
  boss: true,
  archetype: 'jefe-reina-de-hielo',
  scenery: 'snowcastle',
  blocks: [
    beam('stone', 1960, G, 300, 30),
    ...TL10.blocks,
    box('ice', 1450, TL10.top, 40),
    ...MID10.blocks,
    box('tnt', 1620, MID10.top, 44),
    ...TR10.blocks,
    box('tnt', 1760, G, 44),
  ],
  enemies: [
    { type: 'boss', bossType: 'iceQueen', x: 1960, y: B10 - 73, questionsToDefeat: 6, bossName: 'REINA DE HIELO' },
    foe('helmet', 1450, G),
    foe('basic', 1620, G),
    foe('basic', 2150, G),
    foe('bucket', 2150, TR10.top),
  ],
};

export default [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10];
