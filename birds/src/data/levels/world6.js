// Mundo 6 — Isla de los Grandes Desafíos (todas las tablas hasta el 12, dificultad difícil).
// Aquí se estrena Áureo (pájaro dorado legendario).
//
// REDISEÑO 3.0 (agente levels-56). Se conservan ids, nombres, tablas, tipo de objetivo y jefes; cambia el
// diseño para que cada nivel sea distinto del anterior. Elementos PROPIOS de este mundo: islotes separados,
// el faro altísimo de cristal, el templo del pantano donde CADA ACIERTO mueve un mecanismo, cámaras de
// gravedad (frío que flota / horno que pesa), un archipiélago en el aire con una boya que sube y baja,
// la gran cúpula de escudo de la ciudad mecánica, el puente colgante entre dos torres y la ciudadela de
// los tres núcleos con su engranaje giratorio.
// Enemigos 3.0 (ya presentados en mundos anteriores) combinados: tortuga (6-1), saltador (6-3 y 6-8),
// camaleón (6-4), araña mecánica (6-6). En 6-6 aparece siempre el gólem del candado (encuentro especial).
// Escenarios: island · swamp · mechcity · island_storm (nunca más de 2 seguidos iguales).
// Secretos que se descubren desde aquí: 6-S1 (el mapa escondido en los barriles de 6-2), 6-S2 (vencer al
// gólem del candado de 6-6 o encadenar 7 aciertos) y 6-S3 (3 estrellas en 6-6, 6-7 y 6-8, o 75.000 puntos en 6-9).
// El objeto secreto 2.0 de 6-5 (caracola arcoíris) sigue en su sitio.
//
// Todo se coloca con las ayudas de helpers.js / prefabs.js (y exacta desde la superficie de apoyo).

import { G, T, post, beam, box, foe, frame, stack, seat } from './helpers.js';
import { build, finish } from './world4.js';
import { tower, fortress, tallTower, platform, platforms, hangingPlatform, movingObstacle, shieldDome, coreCell, cores, boulderTrap, gate, rotor, gravityField, merge } from './prefabs.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const tagged = (list, tag) => build(list).map((b) => ({ ...b, tag }));

// ---------------------------------------------------------------------------
// 6-1: Llegada a la isla. ENEMIGOS EN ZONAS SEPARADAS: la cabaña de la playa, el peñón (una roca en el
// aire) y el fortín del fondo, con una tortuga blindada paseando entre ellos. Se estrena Áureo.
// ---------------------------------------------------------------------------
const l1 = (() => {
  const a = frame('wood', 1340, G, 140, 100);
  const rock = platform(1740, 580, 240);
  const b = frame('wood', 1740, rock.top, 150, 90);
  const c = frame('stone', 2080, G, 130, 110, { pw: 24 });
  return finish({
    id: '6-1',
    name: 'Llegada a la isla',
    archetype: 'tres-zonas-separadas',
    scenery: 'island',
    birds: ['gold', 'red', 'blue', 'yellow', 'gold', 'red'],
    tables: [11],
    objective: { type: 'enemies', text: 'Derriba a los 5 gremlins de la playa, del peñón y del fortín. ¡Prueba la onda dorada de Áureo!' },
    boss: false,
    blocks: build(a, box('glass', 1310, a.top, 40), box('glass', 1370, a.top, 40), rock, b, c, box('tnt', 1960, G, 48)),
    enemies: [foe('basic', 1340, G), foe('turtle', 1540, G), foe('bucket', 1740, rock.top), foe('basic', 1740, b.top), foe('squire', 2080, c.top)],
    pickups: [{ id: '6-1:gema', type: 'gem', variant: 'green', pos: { x: 1540, y: 520 }, name: 'Esmeralda de la playa', hint: 'Flota entre la cabaña de la playa y el peñón, nada más llegar a la isla (6-1).' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-2: El faro de cristal. TORRE MUY ALTA de precisión: seis pisos (base de piedra, cuerpo de cristal) y
// una linterna de TNT arriba del todo. Los barriles del muelle esconden el mapa del pirata.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const tw = tallTower('glass', 1700, 6, { h: 84, stoneFloors: 2, enemies: ['helmet', null, 'basic', null, 'bucket', null] });
  const rock = stack('stone', 1380, G, 2, 50);
  const hut = frame('wood', 2000, G, 130, 90);
  const barrels = tagged([box('wood', 2190, G, 48), box('wood', 2190, G - 48, 40)], 'barriles-del-muelle');
  return finish({
    id: '6-2',
    name: 'El faro de cristal',
    archetype: 'faro-altisimo-de-cristal',
    scenery: 'island',
    birds: ['blue', 'yellow', 'gold', 'black', 'red'],
    tables: [12],
    objective: { type: 'fewBirds', value: 3, text: 'Derriba a los 5 gremlins. ¡El faro es altísimo: apunta bien a su linterna de TNT! Intenta usar solo 3 pájaros' },
    boss: false,
    ...merge(tw, build(box('tnt', 1700, tw.top, 44), rock, hut, barrels)),
    enemies: [...tw.enemies, foe('basic', 1380, rock.top), foe('armored', 2000, G)],
    structures: [{ tag: 'barriles-del-muelle', name: 'Los barriles del muelle' }],
    pickups: [{ id: '6-2:mapa', type: 'map', pos: { x: 2190, y: G - 50 }, hiddenBehind: 'barriles-del-muelle', name: 'Mapa del pirata', hint: 'Al fondo del faro de cristal (6-2) hay dos barriles en el muelle. Rómpelos: guardan un mapa.' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-3: El templo de las tablas. CADA ACIERTO ACTIVA UN MECANISMO: el 1.º abre la puerta del templo, el
// 2.º deja caer la losa del techo y el 3.º suelta la roca sobre el curandero. Y una rana saltarina
// que esquiva el primer tiro. El cofre dorado del fondo necesita una llave.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const fort = fortress('stone', 1760, { cols: 2, floors: 2, cell: 150, h: 110, enemies: [['basic', 'bucket'], ['helmet']] });
  const door = gate('stone', 1570, G, 180, { w: 26, tag: 'puerta-del-templo', trigger: 'correct:1', lever: { x: 1180, y: G - 40 } });
  const rock = boulderTrap(2060, 400, { n: 1, s: 72, trigger: 'manual', id: 'roca-del-templo', tag: 'roca-del-templo' });
  const slab = { m: 'stone', x: 1760, y: 400, w: 180, h: 30, static: true, tag: 'losa-del-templo' };
  return finish({
    id: '6-3',
    starThresholds: [20500, 45000, 64000],
    name: 'El templo de las tablas',
    archetype: 'templo-de-mecanismos',
    scenery: 'swamp',
    birds: ['gold', 'black', 'green', 'blue', 'red', 'yellow'],
    tables: ALL,
    objective: { type: 'noMiss', text: 'Cada acierto mueve una palanca: la puerta, la losa y la roca. Derriba a los 5 gremlins. ¡Reto: todas las tablas sin fallar!' },
    boss: false,
    ...merge(fort, door, rock, build(slab)),
    enemies: [foe('jumper', 1440, G), ...fort.enemies, foe('medic', 2060, G)],
    mechanisms: [
      ...door.mechanisms,
      { id: 'losa', trigger: 'correct:2', action: 'dropBridge', targetTag: 'losa-del-templo', lever: { x: 1250, y: G - 40 } },
      { id: 'roca', trigger: 'correct:3', action: 'fireTrap', trapId: 'roca-del-templo', lever: { x: 1320, y: G - 40 } },
    ],
    pickups: [{ id: '6-3:cofre', type: 'chest', gold: true, key: true, pos: { x: 2195, y: G - 36 }, reward: { coins: 70, gems: 2 }, name: 'Cofre del templo', hint: 'Detrás del templo de las tablas (6-3) hay un cofre dorado con cerradura: necesitas una llave.' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-4: Hielo y fuego. ZONAS DE GRAVEDAD: en la cámara fría (azul) todo flota y cae despacio; en el horno
// (naranja) todo pesa el doble. Un camaleón se disfraza de bloque de hielo.
// ---------------------------------------------------------------------------
const l4 = (() => {
  const ice = tower('ice', 1450, 2, { span: 140, h: [100, 90], enemies: ['basic', 'bucket'] });
  const oven = frame('stone', 1960, G, 200, 100, { pw: 26 });
  const loft = frame('wood', 1960, oven.top, 130, 80);
  return finish({
    id: '6-4',
    name: 'Hielo y fuego',
    archetype: 'camaras-de-gravedad',
    scenery: 'mechcity',
    birds: ['yellow', 'black', 'blue', 'gold', 'green', 'red'],
    tables: [6, 7, 8, 11, 12],
    starThresholds: [23000, 48000, 66000], // QA 3.0: ajustado al arreglar las zonas de gravedad (antes regalaban puntos)
    objective: { type: 'enemies', text: 'Derriba a los 6 gremlins. En la cámara azul todo flota; en el horno naranja todo pesa el doble. ¡Apunta distinto!' },
    boss: false,
    ...merge(ice, gravityField(1450, 470, 300, 620, 0.3), gravityField(1960, 520, 300, 540, 1.8, { color: 0xffab91 }), build(box('ice', 1570, G, 44), oven, loft, box('tnt', 1960, loft.top, 44), box('tnt', 2085, G, 44))),
    enemies: [...ice.enemies, foe('chameleon', 1622, G), foe('helmet', 1925, G), foe('helmet', 1995, G), foe('basic', 1960, oven.top)],
    pickups: [{ id: '6-4:estrella', type: 'goldStar', pos: { x: 1705, y: 330 }, name: 'Estrella de vapor', hint: 'Está en el aire, justo entre la cámara fría y el horno de Hielo y fuego (6-4).' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-5: MINI-JEFE. El Capitán Gremlin en su barco pirata.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const hullB = G - 60; // 740
  const hull = hullB - 22; // 718
  // mástiles altos: la barra de vida del jefe queda por debajo de la cofa
  const mastH = 260;
  const nestB = hull - mastH; // 458
  const nest = nestB - 22; // 436
  const guard = frame('stone', 1400, G, 120, 100);
  return finish({
    id: '6-5',
    name: 'El barco del Capitán Gremlin',
    archetype: 'jefe-barco-pirata',
    scenery: 'island_storm',
    birds: ['gold', 'red', 'yellow', 'blue', 'black', 'green'],
    tables: [7, 8, 9, 11, 12],
    objective: { type: 'enemies', text: '¡Mini-jefe! Cada acierto lanza un golpe matemático al Capitán Gremlin. ¡Hunde su barco!' },
    boss: true,
    blocks: build(
      [1650, 1800, 1950].map((x) => post('wood', x, G, 60, 24)),
      beam('wood', 1800, hullB, 360),
      post('glass', 1680, hull, mastH),
      post('glass', 1920, hull, mastH),
      beam('wood', 1800, nestB, 280),
      box('tnt', 1645, hull, 40),
      box('tnt', 1955, hull, 40),
      guard,
      box('glass', 1400, guard.top, 40)
    ),
    enemies: [
      { ...foe('boss', 1800, hull), hp: 550, questionsToDefeat: 5, bossName: 'CAPITÁN GREMLIN', bossHat: 'hat_pirate', bossHatW: 1.8 },
      foe('basic', 1740, nest),
      foe('basic', 1860, nest),
      foe('helmet', 1400, G),
    ],
    pickups: [{ id: '6-5:reliquia', type: 'relic', pos: { x: 1800, y: 330 }, name: 'Catalejo del capitán', hint: 'Flota sobre la cofa del barco del Capitán Gremlin (6-5).' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-6: El archipiélago de torres. VARIAS PLATAFORMAS: cuatro islotes en el aire, cada uno con una caseta de
// un material (y TNT en dos de ellos), una araña mecánica que cuelga entre ellos y una boya de piedra que sube y baja delante
// (OBSTÁCULO MÓVIL). En el 2.º turno aparece el gólem del candado: solo lo vence un pájaro concreto.
// ---------------------------------------------------------------------------
const l6 = (() => {
  const pf = platforms([
    [1330, 660, 190],
    [1590, 520, 190],
    [1850, 660, 190],
    [2090, 540, 170],
  ]);
  const [i1, i2, i3, i4] = pf.slots.map((s) => s.base);
  const buoy = movingObstacle(1190, G - 80, { h: 150, dy: -240, period: 3800, tag: 'boya' });
  return finish({
    id: '6-6',
    starThresholds: [19000, 42000, 60000],
    name: 'El archipiélago de torres',
    archetype: 'islotes-en-el-aire-con-boya',
    scenery: 'island',
    birds: ['blue', 'gold', 'yellow', 'black', 'red', 'green'],
    tables: [9, 11, 12],
    objective: { type: 'enemies', text: 'Derriba a los 5 gremlins de los islotes: ¡el TNT ayuda! Lanza cuando la boya esté abajo y corta el hilo de la araña' },
    boss: false,
    ...merge(buoy, pf, build(frame('glass', 1330, i1, 120, 80), frame('wood', 1575, i2, 120, 86), box('tnt', 1660, i2, 44), frame('wood', 1835, i3, 120, 86), box('tnt', 1918, i3, 44), frame('ice', 2090, i4, 120, 80))),
    enemies: [foe('basic', 1330, i1), foe('bucket', 1575, i2), foe('helmet', 1835, i3), foe('basic', 2090, i4), { type: 'spiderbot', x: 1720, y: 400 }],
    encounters: [{ id: 'runelock', when: { turn: 2 } }],
    pickups: [{ id: '6-6:llave', type: 'key', pos: { x: 1460, y: 560 }, name: 'Llave del archipiélago', hint: 'Flota entre los dos primeros islotes del archipiélago de torres (6-6).' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-7: La muralla de vapor. ESTRUCTURA PROTEGIDA POR UN ESCUDO: la fortaleza está bajo una cúpula de energía.
// El generador está detrás de la muralla (tiro por arriba o bumerán); si no, el 4.º acierto lo apaga.
// Sobre la cúpula flota un fragmento con candado.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const w1 = stack('stone', 1280, G, 4, 50);
  const w2 = stack('stone', 1330, G, 4, 50);
  const wallTop = w1.top - T;
  const fort = fortress('stone', 1800, { cols: 2, floors: 2, cell: 140, h: 100, mats: ['stone', 'wood'], enemies: [['helmet', 'basic'], ['bucket']] });
  const dome = shieldDome(1800, { radius: 290, gen: { x: 1440, base: G }, id: 'cupula-de-la-muralla' });
  const hut = frame('glass', 2180, G, 110, 80);
  return finish({
    id: '6-7',
    name: 'La muralla de vapor',
    archetype: 'cupula-de-escudo-tras-la-muralla',
    scenery: 'mechcity',
    birds: ['black', 'gold', 'green', 'yellow', 'blue', 'black'],
    tables: ALL,
    objective: { type: 'enemies', text: 'Una cúpula protege la fortaleza: rompe el generador que hay tras la muralla (o acierta 4 veces). Derriba a los 5 gremlins' },
    boss: false,
    ...merge(fort, dome, build(w1, w2, beam('stone', 1305, w1.top, 110), hut)),
    enemies: [foe('helmet', 1305, wallTop), ...fort.enemies, foe('basic', 2180, G)],
    mechanisms: [{ id: 'apagar-cupula', trigger: 'correct:4', action: 'disableShield', shieldId: 'cupula-de-la-muralla', lever: { x: 1180, y: G - 40 } }],
    pickups: [{ id: '6-7:fragmento', type: 'fragment', pos: { x: 1800, y: 440 }, mathLock: { sequence: 3 }, name: 'Fragmento de la cúpula', hint: 'Sobre la cúpula de la muralla de vapor (6-7) flota un fragmento con candado: acierta 3 multiplicaciones seguidas.' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-8: El puente de las dos torres. ESTRUCTURA SUSPENDIDA entre dos torres de piedra: un puente de tablas
// colgado de dos cuerdas, con TNT y una rana saltarina debajo. En el 3.er turno llega una tormenta.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const tl = tower('stone', 1440, 2, { span: 140, h: 110, enemies: ['helmet', null] });
  const tr = tower('stone', 2060, 2, { span: 140, h: 110, enemies: ['bucket', null] });
  const deck = hangingPlatform(1750, tl.top + T / 2, 460, { enemies: ['basic', 'helmet', 'basic'], tag: 'puente-colgante' });
  return finish({
    id: '6-8',
    starThresholds: [23000, 50000, 70000],
    name: 'El puente de las dos torres',
    archetype: 'puente-colgante-entre-torres',
    scenery: 'swamp',
    birds: ['gold', 'blue', 'black', 'yellow', 'green', 'red'],
    tables: ALL,
    objective: { type: 'fewBirds', value: 4, text: 'Derriba a los 6 gremlins. ¡Corta las cuerdas y el puente caerá sobre el TNT! Usa 4 pájaros o menos' },
    boss: false,
    ...merge(tl, tr, deck, build(box('tnt', 1640, G, 48), box('tnt', 1860, G, 48))),
    enemies: [...tl.enemies, ...tr.enemies, ...deck.enemies, foe('jumper', 1750, G)],
    events: [{ type: 'storm', when: { turn: 3 }, turns: 1 }],
    pickups: [{ id: '6-8:gema', type: 'gem', variant: 'blue', pos: { x: 1750, y: 640 }, name: 'Zafiro del pantano', hint: 'Está debajo del puente colgante de las dos torres (6-8).' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-9: La ciudadela de los campeones. FORTALEZA CON VARIOS NÚCLEOS tras un engranaje que gira (PLATAFORMA
// GIRATORIA): los tres núcleos alimentan la barrera de la ciudadela. Y un cofre que pide 4 aciertos seguidos.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const gear = rotor(1330, 500, { w: 230, speed: 0.7 });
  const a = coreCell('stone', 1540);
  const isle = platform(1780, G - 160 + T / 2, 220, { m: 'stone' });
  const b = coreCell('wood', 1780, { base: G - 160 });
  const c = coreCell('stone', 1980);
  const keep = frame('stone', 2170, G, 140, 110, { pw: 24 });
  const champ = seat('helmet', 2170, keep.top, 'stone');
  return finish({
    id: '6-9',
    name: 'La ciudadela de los campeones',
    archetype: 'ciudadela-de-nucleos-con-engranaje',
    scenery: 'mechcity',
    birds: ['gold', 'black', 'blue', 'green', 'yellow', 'black', 'red'],
    tables: ALL,
    objective: { type: 'enemies', text: 'Cuela el pájaro entre las aspas del engranaje y destruye los 3 núcleos: así se apaga la barrera de la ciudadela' },
    boss: false,
    ...merge(gear, a, isle, b, c, cores(a.core, b.core, c.core, { powers: 'barrera-de-la-ciudadela' }), build(keep, champ, box('tnt', 1780, G, 48), { m: 'metal', x: 2075, y: G - 85, w: 30, h: 170, static: true, invulnerable: true, tag: 'barrera-de-la-ciudadela', texture: 'fx_barrier' })),
    enemies: [foe('basic', 1540, a.top), foe('bucket', 1980, c.top), foe('armored', 2170, G), champ.enemy],
    pickups: [{ id: '6-9:cofre', type: 'chest', pos: { x: 1250, y: G - 36 }, mathLock: { sequence: 4 }, reward: { coins: 60 }, contains: [{ type: 'gem', variant: 'green' }], name: 'Cofre de los campeones', hint: 'Bajo el engranaje de la ciudadela (6-9) hay un cofre con candado: acierta 4 multiplicaciones seguidas.' }],
  });
})();

// ---------------------------------------------------------------------------
// 6-10: GRAN FINAL (EXPANSIÓN 2.0, bosses-b). El ROBOT DESTRUCTOR en su plataforma de piedra, bajo un
// pórtico de METAL (su debilidad: si se lo tiras encima, daño doble). Corona de TNT sobre el pórtico,
// torres a los lados, foso de TNT y muralla delantera. Su antena brillante es el punto débil.
// ---------------------------------------------------------------------------
const l10 = (() => {
  const plat = frame('stone', 1850, G, 300, 120, { pw: 30, bh: 26 }); // top 654
  // pórtico alto de metal: el robot cabe entero dentro (su antena queda a la vista bajo la viga)
  const canH = 250;
  const canB = plat.top - canH; // 404
  const can = canB - 22; // 382
  const L1 = frame('stone', 1450, G, 150, 110, { pw: 24 });
  const L2 = frame('wood', 1450, L1.top, 140, 100);
  const R = frame('stone', 2150, G, 120, 120);
  const wall = frame('stone', 1250, G, 110, 90, { pw: 24 });
  return finish({
    id: '6-10',
    name: 'El gran desafío final',
    archetype: 'jefe-robot-destructor',
    scenery: 'mechcity',
    birds: ['gold', 'yellow', 'blue', 'black', 'green', 'black', 'gold'],
    tables: ALL,
    objective: { type: 'enemies', text: '¡GRAN FINAL! El Robot Destructor cambia de arma. ¡Dale en la antena y tírale su pórtico de metal encima!' },
    boss: true,
    blocks: build(
      plat,
      box('tnt', 1790, G, 48),
      box('tnt', 1910, G, 48),
      post('metal', 1717, plat.top, canH, 26),
      post('metal', 1983, plat.top, canH, 26),
      beam('metal', 1850, canB, 300),
      box('tnt', 1850, can, 44),
      L1,
      L2,
      box('tnt', 1450, L2.top, 44),
      R,
      box('tnt', 1590, G, 48),
      box('tnt', 1660, G, 48),
      wall,
      box('glass', 1250, G, 40)
    ),
    enemies: [
      { type: 'boss', bossType: 'robot', x: 1850, y: plat.top - 80, hp: 750, questionsToDefeat: 6, bossName: 'ROBOT DESTRUCTOR' },
      foe('basic', 1850, G),
      foe('helmet', 1250, wall.top),
      foe('bucket', 1450, G),
      foe('helmet', 1450, L1.top),
      foe('basic', 2035, G),
      foe('helmet', 2150, G),
      foe('bucket', 2150, R.top),
    ],
  });
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10];
