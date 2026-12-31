// Mundo 5 — Volcán de los Números (mezcla de tablas 6-10, dificultad difícil).
//
// REDISEÑO 3.0 (agente levels-56). Se conservan ids, nombres, tablas, tipo de objetivo y jefes; cambia el
// diseño para que cada nivel sea distinto del anterior. Elementos PROPIOS de este mundo: suelo que se hunde
// en la lava, cuevas y búnkeres de mina bajo tierra, vagonetas que van y vienen, géiseres (guantes con
// muelle), TNT disfrazado, rocas que caen, puentes colgados sobre ríos de TNT y la torre del magma.
// Enemigos 3.0 que se PRESENTAN aquí: robot perforador (5-2) y dragón pequeño (5-3). Vuelven, combinados,
// el caballero de hierro (5-7), el topo (5-8) y el gólem de cristal (5-9).
// Escenarios: lavafields · mines · volcano · lavafields_ash (nunca más de 2 seguidos iguales).
// Secretos que se descubren desde aquí: 5-S2 (galería escondida tras los tablones de 5-8), 5-S3 (la
// vagoneta vieja de 5-2, o superar 5-3 y 5-4 sin fallos) y 5-S1 (3 fragmentos del Sello del Fénix).
// El objeto secreto 2.0 de 5-3 (tarro de luciérnagas) sigue en el cielo, a la izquierda.
//
// Todo se coloca con las ayudas de helpers.js / prefabs.js (y exacta desde la superficie de apoyo).

import { G, T, post, beam, box, foe, frame, stack } from './helpers.js';
import { build, finish } from './world4.js';
import { getScenario } from '../scenery.js';
import { tower, fortress, bunker, tallTower, hangingPlatform, wreckingBall, pitBunker, platforms, movingObstacle, gloveTrap, boulderTrap, hiddenTnt, gate, collapsing, protectorLink, secretDoor, merge } from './prefabs.js';

const tagged = (list, tag) => build(list).map((b) => ({ ...b, tag }));
// escenario sin el decorado de primer plano (en los niveles con fosos taparía lo que hay bajo el suelo)
const noFront = (id) => ({ preset: id, layers: ((getScenario(id) || {}).layers || []).filter((l) => l.depth !== 'front') });

// ---------------------------------------------------------------------------
// 5-1: Ríos de lava. TERRENO QUE SE DERRUMBA: después de cada disparo, un tramo del suelo se hunde en la
// lava y lo que tiene encima se cae. Tres pilares de basalto y una caseta de cristal, uno por tramo.
// ---------------------------------------------------------------------------
const l1 = (() => {
  const pillar = (x, h) => ({ blocks: [post('stone', x, G, h, 50), beam('stone', x, G - h, 110)], top: G - h - T });
  const a = pillar(1400, 100);
  const b = pillar(1600, 150);
  const c = pillar(1800, 200);
  const hut = frame('glass', 2000, G, 120, 90);
  return finish({
    id: '5-1',
    name: 'Ríos de lava',
    archetype: 'suelo-que-se-hunde',
    scenery: 'lavafields',
    birds: ['red', 'yellow', 'black', 'green', 'red'],
    tables: [10],
    objective: { type: 'enemies', text: '¡El suelo se hunde en la lava tras cada disparo! Derriba a los 4 gremlins. La tabla del 10 es muy fácil' },
    boss: false,
    ...merge(collapsing(1300, 2100, { segments: 4, everyTurns: 1, depth: 70 }), build(a, b, c, hut, box('tnt', 1470, G, 48), box('tnt', 1670, G, 48), box('tnt', 1870, G, 48))),
    enemies: [foe('camouflaged', 1400, a.top), foe('bucket', 1600, b.top), foe('helmet', 1800, c.top), foe('basic', 2000, G)],
    pickups: [{ id: '5-1:gema', type: 'gem', variant: 'red', pos: { x: 1600, y: 500 }, name: 'Rubí de lava', hint: 'Flota sobre el pilar de en medio de los ríos de lava (5-1).' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-2: La cueva de magma. Una CUEVA entre taludes de tierra con techo de piedra (solo se entra rompiendo
// el techo). Se presenta el ROBOT PERFORADOR: se hunde y rompe desde abajo la caseta que tiene al lado.
// La vagoneta vieja de la entrada parece un trasto… pero esconde una llave (y algo más).
// ---------------------------------------------------------------------------
const l2 = (() => {
  const cave = bunker(1560, { width: 240, depth: 110, enemies: ['explosive', 'basic'], roofM: 'stone', tag: 'techo-de-la-cueva' });
  const hut = frame('glass', 1560, cave.top, 140, 90);
  const shack = frame('wood', 2060, G, 130, 90);
  const cart = tagged([box('wood', 1230, G, 48), box('wood', 1230, G - 48, 40)], 'vagoneta-vieja');
  return finish({
    id: '5-2',
    name: 'La cueva de magma',
    archetype: 'cueva-con-perforador',
    scenery: 'mines',
    birds: ['black', 'yellow', 'blue', 'red', 'red'],
    tables: [6, 10],
    objective: { type: 'enemies', text: 'Rompe el techo de la cueva y derriba a los 5 gremlins. ¡Ojo con el robot perforador: dale cuando asome!' },
    boss: false,
    ...merge(cave, build(hut, box('tnt', 1440, cave.top, 44), box('tnt', 1680, cave.top, 44), shack, cart)),
    enemies: [...cave.enemies, foe('bucket', 1560, cave.top), foe('helmet', 2060, G), foe('drillbot', 1880, G)],
    structures: [{ tag: 'vagoneta-vieja', name: 'La vagoneta vieja' }],
    pickups: [{ id: '5-2:llave', type: 'key', pos: { x: 1230, y: G - 50 }, hiddenBehind: 'vagoneta-vieja', name: 'Llave del minero', hint: 'En la entrada de la cueva de magma (5-2) hay una vagoneta vieja. Rómpela, a ver qué guarda.' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-3: El volcán escalonado. VARIAS PLATAFORMAS de roca que suben hasta el cráter, donde se presenta el
// DRAGÓN PEQUEÑO: su bola de fuego empuja al pájaro (necesita un turno para recargar; no ve los tiros altos).
// Al segundo disparo el volcán entra en erupción (lluvia de meteoritos avisada).
// ---------------------------------------------------------------------------
const l3 = (() => {
  const pf = platforms([
    [1340, 700, 170],
    [1560, 590, 170],
    [1790, 470, 190],
    [2020, 590, 170],
  ]);
  const [p1, p2, p3, p4] = pf.slots.map((s) => s.base);
  const cabin = frame('wood', 1560, p2, 130, 84);
  const den = frame('stone', 1790, G, 130, 90, { pw: 24, beamM: 'wood' });
  return finish({
    id: '5-3',
    starThresholds: [19500, 42000, 62000],
    name: 'El volcán escalonado',
    archetype: 'terrazas-con-dragon',
    scenery: 'volcano',
    birds: ['red', 'black', 'blue', 'yellow', 'green', 'red'],
    tables: [7, 10],
    objective: { type: 'noMiss', text: 'Derriba a los 5 gremlins de las terrazas. El dragón escupe fuego: ¡tira por arriba! Reto: ningún fallo' },
    boss: false,
    blocks: build(pf, cabin, box('glass', 1720, p3, 40), box('glass', 1860, p3, 40), box('tnt', 2070, p4, 44), den, box('tnt', 1890, G, 48)),
    enemies: [foe('basic', 1340, p1), foe('bucket', 1560, p2), foe('babydragon', 1790, p3), foe('basic', 2000, p4), foe('helmet', 1790, G)],
    events: [{ type: 'meteors', when: { afterShots: 2 }, count: 2 }],
    pickups: [{ id: '5-3:estrella', type: 'goldStar', pos: { x: 1790, y: 330 }, name: 'Estrella del cráter', hint: 'Brilla justo encima del dragón, en lo más alto del volcán escalonado (5-3).' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-4: El puente de obsidiana. ESTRUCTURA SUSPENDIDA: el puente cuelga de dos cuerdas sobre un río de
// TNT; si cortas una, los gremlins caen sobre los barriles. Al fondo, una roca colgada sobre la garita.
// ---------------------------------------------------------------------------
const l4 = (() => {
  const pl = stack('stone', 1440, G, 5, 50); // estribos del puente (top 550)
  const pr = stack('stone', 1860, G, 5, 50);
  const deck = hangingPlatform(1650, pl.top + T / 2, 300, { m: 'stone', enemies: ['armored', 'basic', 'helmet'], tag: 'puente-de-obsidiana' });
  const hut = frame('glass', 2080, G, 120, 80);
  const ball = wreckingBall(2080, 400, { s: 74, tag: 'roca-colgante' });
  const gems = tagged([box('glass', 1860, pr.top, 40), box('glass', 1860, pr.top - 40, 40)], 'cristales-de-magma');
  return finish({
    id: '5-4',
    name: 'El puente de obsidiana',
    archetype: 'puente-colgante-sobre-tnt',
    scenery: 'lavafields',
    birds: ['yellow', 'black', 'green', 'red', 'blue'],
    tables: [8, 9, 10],
    objective: { type: 'fewBirds', value: 3, text: 'El puente cuelga de dos cuerdas: ¡córtalas y los gremlins caerán al río de TNT! Usa 3 pájaros o menos' },
    boss: false,
    ...merge(deck, ball, build(pl, pr, gems, box('tnt', 1560, G, 48), box('tnt', 1650, G, 48), box('tnt', 1740, G, 48), hut)),
    enemies: [...deck.enemies, foe('sneaky', 2080, G)],
    structures: [{ tag: 'cristales-de-magma', name: 'Los cristales de magma' }],
    pickups: [{ id: '5-4:fragmento', type: 'fragment', pos: { x: 1860, y: pr.top - 44 }, hiddenBehind: 'cristales-de-magma', name: 'Fragmento de obsidiana', hint: 'En el puente de obsidiana (5-4), rompe los dos cristales del pilar de la derecha.' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-5: MINI-JEFE. El Guardián del Cráter, rodeado de muros de basalto y TNT.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const plat = frame('stone', 1800, G, 200, 80, { pw: 30 }); // top 698
  const wl = stack('stone', 1620, G, 3, 50);
  const wr = stack('stone', 1980, G, 3, 50);
  const hut = frame('wood', 1400, G, 120, 90);
  return finish({
    id: '5-5',
    name: 'El Guardián del Cráter',
    archetype: 'jefe-guardian-del-crater',
    scenery: 'volcano',
    birds: ['red', 'yellow', 'blue', 'black', 'green', 'black'],
    tables: [6, 7, 8, 9, 10],
    objective: { type: 'enemies', text: '¡Mini-jefe! Cada acierto lanza un golpe matemático al Guardián del Cráter' },
    boss: true,
    blocks: build(
      plat,
      box('tnt', 1800, G, 48),
      wl,
      beam('stone', 1620, wl.top, 90),
      wr,
      beam('stone', 1980, wr.top, 90),
      hut,
      box('tnt', 1520, G, 48)
    ),
    enemies: [
      { ...foe('boss', 1800, plat.top), hp: 500, questionsToDefeat: 5, bossName: 'GUARDIÁN DEL CRÁTER', bossHat: 'hat_viking', bossHatW: 1.7 },
      foe('helmet', 1400, G),
      foe('basic', 1620, wl.top - 22),
      foe('basic', 1980, wr.top - 22),
    ],
  });
})();

// ---------------------------------------------------------------------------
// 5-6: Géiseres de TNT. ESTRUCTURAS CON TRAMPAS: un géiser (guante con muelle) que lanza al pájaro por
// los aires, un botón rojo que suelta dos rocas sobre el gigante y una caja de TNT disfrazada de madera.
// Y un cofre con candado: se abre con 3 aciertos seguidos.
// ---------------------------------------------------------------------------
const l6 = (() => {
  const deckB = G - 48;
  const deck = deckB - T;
  const hut = frame('glass', 1520, deck, 140, 90);
  const geyser = build(box('tnt', 1495, G, 48), box('tnt', 1545, G, 48), beam('wood', 1520, deckB, 140), hut, box('glass', 1520, hut.top, 40));
  const rocks = boulderTrap(1720, 400, { n: 2, s: 60, plate: { x: 1632, y: G - 12 }, tag: 'rocas-del-geiser' });
  const fake = hiddenTnt(1880, G, { tag: 'tnt-disfrazado' });
  const crates = [box('wood', 1924, G), box('wood', 1968, G), box('wood', 1902, G - 44), box('wood', 1946, G - 44)];
  const fort = frame('stone', 2130, G, 130, 90, { pw: 24 });
  return finish({
    id: '5-6',
    name: 'Géiseres de TNT',
    archetype: 'trampas-y-geiseres',
    scenery: 'mines',
    birds: ['blue', 'black', 'yellow', 'red', 'green', 'red'],
    tables: [6, 7, 8, 9, 10],
    objective: { type: 'enemies', text: 'Derriba a los 5 gremlins. ¡Usa las trampas: el botón rojo suelta las rocas y una caja de madera suelta chispas!' },
    boss: false,
    ...merge(gloveTrap(1250, G, { dir: -52, power: 18 }), rocks, fake, build(geyser, crates, fort)),
    enemies: [foe('basic', 1520, deck), { ...foe('giant', 1720, G), hp: 110 }, foe('bucket', 1924, G - 88), foe('helmet', 2130, G), foe('basic', 2130, fort.top)],
    pickups: [{ id: '5-6:cofre', type: 'chest', pos: { x: 1375, y: G - 34 }, mathLock: { sequence: 3 }, reward: { coins: 45 }, name: 'Cofre de los géiseres', hint: 'Junto al primer géiser (5-6) hay un cofre con candado: acierta 3 multiplicaciones seguidas.' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-7: La fortaleza de basalto. FORTALEZA VERTICAL de tres pisos tras un portón de basalto que solo se
// abre con el 2.º acierto (mecanismo). Delante vigila el caballero de hierro. Tras el 2.º disparo, un
// temblor agrieta todos los bloques.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const fort = fortress('stone', 1790, { cols: 3, floors: 3, cell: 130, h: 96, mats: ['stone', 'wood', 'wood'], enemies: [['helmet', null, 'bucket'], ['basic', null], [null]] });
  const door = gate('stone', 1540, G, 200, { w: 26, tag: 'porton-de-basalto', trigger: 'correct:2', lever: { x: 1250, y: G - 40 } });
  return finish({
    id: '5-7',
    starThresholds: [22000, 46000, 64000],
    name: 'La fortaleza de basalto',
    archetype: 'fortaleza-vertical-con-porton',
    scenery: 'lavafields_ash',
    birds: ['black', 'black', 'red', 'yellow', 'green', 'blue'],
    tables: [9, 10],
    objective: { type: 'enemies', text: 'Con 2 aciertos se abre el portón de basalto. Derriba a los 5 gremlins: al caballero, por arriba o con Bum' },
    boss: false,
    ...merge(fort, door, build(box('tnt', 1790, G, 48))),
    enemies: [{ ...foe('ironknight', 1420, G), behavior: { id: 'frontShield', front: 'left' } }, ...fort.enemies, foe('multiplier', 2130, G)],
    events: [{ type: 'quake', when: { afterShots: 2 } }],
    pickups: [{ id: '5-7:reliquia', type: 'relic', pos: { x: 1790, y: G - 3 * (96 + T) - 46 }, name: 'Yunque de basalto', hint: 'Flota justo encima de la celda más alta de la fortaleza de basalto (5-7).' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-8: El laberinto de lava. FORTALEZA SUBTERRÁNEA: dos búnkeres de mina bajo el suelo con tapa, un topo
// que asoma entre ellos y una vagoneta que va y viene por el aire (obstáculo móvil). Al fondo, unos
// tablones viejos tapan un CAMINO ALTERNATIVO: la galería del minero.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const pitA = pitBunker(1450, { width: 230, depth: 92, enemies: ['basic', 'bucket'], lidM: 'wood', tag: 'tapa-de-madera' });
  const pitB = pitBunker(1830, { width: 200, depth: 92, enemies: ['helmet'], lidM: 'stone', tag: 'tapa-de-piedra' });
  const post8 = tower('wood', 1830, 1, { base: G - T, span: 130, h: 90, enemies: ['basic'] });
  const cart = movingObstacle(1640, 430, { w: 130, h: 50, dx: 330, dy: 0, period: 4600, tag: 'vagoneta-loca' });
  const door = secretDoor('wood', 2170, { id: 'galeria', rows: 3, tag: 'tablones-viejos', name: 'La galería del minero', structureName: 'Los tablones viejos' });
  return finish({
    id: '5-8',
    starThresholds: [18500, 40000, 60000],
    name: 'El laberinto de lava',
    archetype: 'mina-subterranea-con-vagoneta',
    scenery: noFront('mines'),
    birds: ['blue', 'black', 'blue', 'black', 'green', 'yellow'],
    tables: [6, 7, 8, 9, 10],
    objective: { type: 'enemies', text: 'Los gremlins se esconden bajo tierra: rompe las tapas de los búnkeres. ¡Lanza cuando la vagoneta deje paso!' },
    boss: false,
    ...merge(pitA, pitB, post8, cart, door),
    enemies: [...pitA.enemies, ...pitB.enemies, ...post8.enemies, { ...foe('mole', 1648, G), behavior: { id: 'burrower', holes: [1648, 2060] } }],
    pickups: [{ id: '5-8:mapa', type: 'map', pos: { x: 1450, y: 560 }, name: 'Plano de la mina', hint: 'Flota sobre el primer búnker del laberinto de lava (5-8).' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-9: La torre del magma. TORRE MUY ALTA (5 pisos) con TNT dentro y ENEMIGOS QUE SE PROTEGEN: mientras
// el gólem de cristal siga en pie, los demás reciben la mitad del daño. Un dragón pequeño vigila desde
// la garita. En el 3.er turno se abre un portal que lleva al pájaro encima de los gremlins.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const tw = tallTower('wood', 1760, 5, { h: 88, enemies: ['helmet', null, 'bucket', null, 'basic'] });
  const out = frame('stone', 2060, G, 130, 90, { pw: 24 });
  return finish({
    id: '5-9',
    starThresholds: [23000, 48000, 70000],
    name: 'La torre del magma',
    archetype: 'torre-alta-con-golem-protector',
    scenery: 'volcano',
    birds: ['green', 'black', 'yellow', 'red', 'blue', 'black'],
    tables: [7, 8, 9, 10],
    objective: { type: 'enemies', text: 'El gólem de cristal protege a los demás: ¡dale dos turnos seguidos! Después, derriba la torre del magma' },
    boss: false,
    ...merge(tw, protectorLink({ guardType: 'crystalgolem', radius: 330, reduce: 0.5 }), build(box('tnt', 1760, G - 110, 44), out, box('tnt', 1930, G, 48))),
    enemies: [foe('crystalgolem', 1500, G), ...tw.enemies, foe('babydragon', 2060, out.top)],
    events: [{ type: 'portal', when: { turn: 3 } }],
    pickups: [{ id: '5-9:gema', type: 'gem', variant: 'blue', pos: { x: 1760, y: 205 }, name: 'Zafiro del magma', hint: 'Flota sobre la punta de la torre del magma (5-9). ¡Hace falta un tiro muy alto!' }],
  });
})();

// ---------------------------------------------------------------------------
// 5-10: JEFE DEL MUNDO (EXPANSIÓN 2.0, bosses-a). El DRAGÓN DE LAVA: vuela sobre el volcán y aterriza
// a descansar en su peña de basalto (ventana vulnerable). Nada más alto de ~300 px: el cielo es suyo.
// ---------------------------------------------------------------------------
const l10 = (() => {
  const perch = frame('stone', 1960, G, 230, 70, { pw: 30 }); // peña: top 708
  const front = frame('stone', 1430, G, 140, 100, { pw: 24 });
  const watch = frame('wood', 1640, G, 100, 120); // top 658
  const back = frame('wood', 2190, G, 110, 100);
  return finish({
    id: '5-10',
    name: 'El Dragón del Volcán',
    archetype: 'jefe-dragon-de-lava',
    scenery: 'volcano',
    birds: ['red', 'yellow', 'blue', 'black', 'green', 'black', 'red'],
    tables: [6, 7, 8, 9, 10],
    objective: { type: 'enemies', text: '¡Jefe final! El Dragón de Lava vuela. ¡Atácale cuando aterrice a descansar!' },
    boss: true,
    blocks: build(
      perch,
      front,
      box('glass', 1430, front.top, 40),
      watch,
      box('tnt', 1540, G, 48),
      box('tnt', 1790, G, 48),
      back
    ),
    enemies: [
      { type: 'boss', bossType: 'lavaDragon', x: 1960, y: perch.top - 75, questionsToDefeat: 6, bossName: 'DRAGÓN DE LAVA' },
      foe('helmet', 1430, G),
      foe('bucket', 1430, front.top - 40),
      foe('basic', 1640, watch.top),
      foe('basic', 2190, G),
      foe('helmet', 2190, back.top),
    ],
  });
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10];
