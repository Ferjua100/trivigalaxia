// Mundo 4 — Reino de las Multiplicaciones (tablas del 8 y del 9, dificultad media).
// Castillos con muros de piedra, torres de cristal, puentes y cadenas de TNT.
// Aquí se estrena Giro (pájaro verde, bumerán).
//
// REDISEÑO 3.0 (agente levels-34). Se conservan ids, nombres, tablas, tipo de objetivo y jefes; cambia el
// diseño para que cada nivel sea distinto del anterior. Elementos PROPIOS de este mundo: puertas que se
// abren con aciertos, torres de vigía altísimas, puentes colgantes, islas flotantes, cúpulas de escudo,
// trampas (TNT disfrazado y rocas con botón), molinos giratorios y burbujas de poca gravedad.
// Enemigos 3.0 que se presentan aquí, uno por nivel: murciélago ladrón (4-2), caballero de hierro (4-3),
// guardián de escudo (4-6), araña mecánica (4-8) y mago dimensional (4-9). En 4-4 aparece siempre el
// guardián del cofre (encuentro especial).
// Escenarios: kingdom · bridges · floatisles · kingdom_sunset (nunca más de 2 seguidos iguales).
// Secretos que se descubren desde aquí: 4-S1 (3 niveles seguidos sin fallos), 4-S2 (3 estrellas en
// 4-7, 4-8 y 4-9, o racha de 10 aciertos) y 4-S3 (la Llave real del cielo de 4-4 o vencer al guardián del cofre).
// Los objetos secretos 2.0 (llave en 4-4, reloj de arena en 4-8) siguen en el cielo, a la izquierda.
//
// Coordenadas: x,y = centro en px de mundo; suelo en G (800). Todo se coloca con las ayudas de
// helpers.js, que calculan la y exacta a partir de la superficie de apoyo (estructuras estables).
//
// Este archivo exporta además `build` y `starsFor`, que reutilizan world5.js y world6.js.

import { G, post, beam, box, foe, frame, stack } from './helpers.js';
import { tower, fortress, tallTower, platform, hangingPlatform, shieldDome, gate, boulderTrap, hiddenTnt, rotor, gravityField, merge } from './prefabs.js';
import { ENEMIES } from '../enemies.js';
import { MATERIALS } from '../../physics/Materials.js';

/**
 * Junta bloques sueltos y resultados de frame()/stack() ({blocks, top}) en una sola lista.
 * Ej.: build(post(...), frame(...), [box(...), box(...)])
 */
export function build(...parts) {
  const out = [];
  for (const p of parts) {
    if (!p) continue;
    if (Array.isArray(p)) out.push(...build(...p));
    else if (p.blocks) out.push(...p.blocks);
    else out.push(p);
  }
  return out;
}

/**
 * Umbrales de estrellas calculados a partir del contenido del nivel, para que sean coherentes:
 *  - 2 estrellas: todos los gremlins + parte de los bloques + 1 pájaro sobrante.
 *  - 3 estrellas: todos los gremlins + bastantes bloques + la mitad de los pájaros sin usar
 *    (en niveles de jefe: los pájaros que sobran tras los golpes matemáticos necesarios).
 */
export function starsFor(level) {
  const pts = (t) => (ENEMIES[t] || ENEMIES.basic).points;
  const E = level.enemies.reduce((s, e) => s + pts(e.type), 0);
  const B = level.blocks.reduce((s, b) => s + (MATERIALS[b.m] ? MATERIALS[b.m].points : 500), 0);
  const nb = level.birds.length;
  const boss = level.enemies.find((e) => e.type === 'boss');
  const spare3 = boss ? Math.max(1, nb - (boss.questionsToDefeat || 5)) : Math.max(1, Math.floor(nb / 2));
  const r = (v) => Math.round(v / 500) * 500;
  const s1 = r(E * 0.6);
  const s2 = r(E + B * 0.25 + 10000);
  const s3 = r(E + B * 0.45 + spare3 * 10000 + 2000);
  return [s1, Math.max(s2, s1 + 5000), Math.max(s3, s2 + 8000)];
}

/** Completa el nivel con los umbrales calculados (si no los trae ya) */
export function finish(level) {
  if (!level.starThresholds) level.starThresholds = starsFor(level);
  return level;
}

// ---------------------------------------------------------------------------
// 4-1: Las puertas del reino. Se estrena Giro (el bumerán alcanza al gremlin escondido detrás) y la
// PUERTA CON MECANISMO: con el primer acierto, la puerta de madera sube y deja el paso libre.
// ---------------------------------------------------------------------------
const l1 = (() => {
  const tl = stack('stone', 1440, G, 3, 50); // torre izquierda (top 650)
  const tr = stack('stone', 1680, G, 3, 50); // torre derecha
  const bridgeTop = tl.top - 22; // 628
  const wall = stack('stone', 1820, G, 2, 50); // muro bajo trasero (top 700)
  const door = gate('wood', 1300, G, 170, { w: 26, tag: 'puerta-del-reino', trigger: 'correct:1', lever: { x: 1210, y: G - 40 } });
  return finish({
    id: '4-1',
    name: 'Las puertas del reino',
    archetype: 'puerta-con-mecanismo',
    scenery: 'kingdom',
    birds: ['green', 'red', 'green', 'yellow'],
    tables: [8],
    objective: { type: 'enemies', text: 'Cada acierto mueve algo: ¡acierta y la puerta se abre! Derriba a los 3 gremlins. Usa el bumerán de Giro para atacar por detrás' },
    starThresholds: [11000, 28000, 39000],
    boss: false,
    randomEvents: false, // primer nivel con Giro: sin sorpresas
    randomEncounters: false,
    ...merge(door, build(tl, tr, beam('wood', 1560, tl.top, 290), box('glass', 1435, bridgeTop, 40), box('glass', 1685, bridgeTop, 40), wall, box('glass', 1820, wall.top, 40))),
    enemies: [foe('basic', 1560, bridgeTop), foe('basic', 1560, G), foe('builder', 1950, G)],
    pickups: [{ id: '4-1:gema', type: 'gem', variant: 'red', pos: { x: 1560, y: 470 }, name: 'Rubí del reino', hint: 'Flota sobre el puente de madera de las puertas del reino (4-1).' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-2: La torre del vigía. TORRE MUY ALTA (5 pisos) con TNT detrás y una garita delante. Se presenta el MURCIÉLAGO
// LADRÓN: ronda la estrella dorada y huye con ella si no lo derribas a tiempo.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const tw = tallTower('wood', 1560, 5, { h: 88, stoneFloors: 3, enemies: ['bucket', null, null, 'basic', null], roof: 'helmet' });
  const hut2 = frame('stone', 1330, G, 120, 84, { pw: 24, beamM: 'wood' }); // garita de la entrada (la torre cae hacia el otro lado)
  return finish({
    id: '4-2',
    name: 'La torre del vigía',
    archetype: 'torre-alta-de-vigía',
    scenery: 'bridges',
    birds: ['red', 'yellow', 'green', 'blue', 'red'],
    tables: [9],
    starThresholds: [19000, 40000, 54000],
    objective: { type: 'fewBirds', value: 3, text: 'Derriba a los gremlins de la torre más alta y al de la garita. ¡Que el murciélago no se lleve la estrella! Intenta usar solo 3 pájaros' },
    boss: false,
    ...merge(tw, build(box('tnt', 1705, G, 48), hut2)),
    enemies: [...tw.enemies, foe('basic', 1330, G), { type: 'thiefbat', x: 1300, y: 380 }],
    pickups: [{ id: '4-2:estrella', type: 'goldStar', pos: { x: 1380, y: 520 }, name: 'Estrella del vigía', hint: 'A la izquierda de la torre del vigía (4-2). ¡Date prisa, que el murciélago la quiere!' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-3: La muralla de piedra. Detrás del muro vigila el CABALLERO DE HIERRO: su escudo para todo lo que
// llega de frente. Hay que darle por arriba, por detrás (¡Giro!) o con una explosión (¡Bum!).
// Los barriles del fondo esconden una llave.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const b1 = frame('wood', 1700, G, 200, 100);
  const b2 = frame('glass', 1700, b1.top, 180, 90);
  const t = frame('stone', 1980, G, 130, 80, { pw: 24 });
  const barrels = [box('wood', 2140, G, 48), box('glass', 2140, G - 48, 40)].map((b) => ({ ...b, tag: 'barriles' }));
  return finish({
    id: '4-3',
    name: 'La muralla de piedra',
    archetype: 'muralla-con-caballero',
    scenery: 'kingdom',
    birds: ['black', 'red', 'green', 'yellow', 'red'],
    tables: [8, 9],
    objective: { type: 'enemies', text: 'Derriba a los 4 gremlins. El caballero para los golpes de frente: ¡dale por arriba, por detrás o con Bum!' },
    starThresholds: [17000, 38000, 50000],
    boss: false,
    blocks: build(stack('stone', 1300, G, 4, 50), stack('stone', 1350, G, 3, 50), b1, b2, t, box('tnt', 1980, G, 44), barrels),
    enemies: [{ ...foe('ironknight', 1490, G), behavior: { id: 'frontShield', front: 'left' } }, foe('basic', 1700, G), foe('helmet', 1700, b1.top), foe('bucket', 1980, t.top)],
    structures: [{ tag: 'barriles', name: 'Los barriles del cuartel' }],
    events: [{ type: 'reinforcements', when: { afterShots: 2 }, count: 2 }], // la guardia pide refuerzos (y llega un pájaro extra)
    pickups: [{ id: '4-3:llave', type: 'key', pos: { x: 2140, y: G - 50 }, hiddenBehind: 'barriles', name: 'Llave del cuartel', hint: 'Rompe los barriles que hay al fondo de la muralla de piedra (4-3).' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-4: El puente levadizo. ESTRUCTURA SUSPENDIDA: el puente cuelga de dos cuerdas entre las torres;
// si un pájaro corta una, el puente bascula y los gremlins caen. En el segundo disparo llega siempre
// el GUARDIÁN DEL COFRE (encuentro especial: vencerlo abre el camino al secreto 4-S3).
// ---------------------------------------------------------------------------
const l4 = (() => {
  const ta = frame('stone', 1330, G, 120, 160, { pw: 24 }); // top 618
  const tb = frame('stone', 1930, G, 120, 160, { pw: 24 });
  const br = hangingPlatform(1630, 610, 380, { enemies: ['basic', 'bucket'], tag: 'puente-colgante' });
  return finish({
    id: '4-4',
    name: 'El puente levadizo',
    archetype: 'puente-colgante',
    scenery: 'bridges',
    birds: ['blue', 'yellow', 'red', 'green', 'blue'],
    tables: [8, 9],
    objective: { type: 'enemies', text: 'Derriba a los 5 gremlins. ¡Corta las cuerdas del puente y usa el TNT de abajo!' },
    boss: false,
    ...merge(br, build(ta, tb, box('glass', 1330, ta.top, 40), box('glass', 1930, tb.top, 40), box('tnt', 1630, G, 48))),
    enemies: [...br.enemies, foe('basic', 1540, G), foe('basic', 1720, G), foe('helmet', 1930, G)],
    encounters: [{ id: 'chestguard', when: { turn: 2 } }],
  });
})();

// ---------------------------------------------------------------------------
// 4-5: MINI-JEFE. El Caballero Gremlin en su plataforma de piedra.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const plat = frame('stone', 1750, G, 200, 100, { pw: 30 }); // top 678
  const roof = frame('glass', 2020, G, 120, 90);
  return finish({
    id: '4-5',
    name: 'El Caballero Gremlin',
    birds: ['red', 'yellow', 'blue', 'black', 'green'],
    tables: [8, 9],
    objective: { type: 'enemies', text: '¡Mini-jefe! Cada respuesta correcta lanza un golpe matemático al Caballero Gremlin' },
    boss: true,
    archetype: 'jefe-caballero-gremlin',
    scenery: 'kingdom_sunset',
    blocks: build(plat, box('tnt', 1750, G, 48), stack('wood', 1380, G, 2, 44), roof, box('glass', 1540, G, 40)),
    enemies: [
      { ...foe('boss', 1750, plat.top), hp: 350, questionsToDefeat: 4, bossName: 'CABALLERO GREMLIN', bossHat: 'hat_knight', bossHatW: 1.45, bossHatDy: 0.8 },
      foe('helmet', 1460, G),
      foe('bucket', 2020, G),
    ],
  });
})();

// ---------------------------------------------------------------------------
// 4-6: Torres gemelas de cristal. VARIAS PLATAFORMAS: cada torre está en su isla flotante. Abajo, el
// GUARDIÁN DE ESCUDO protege con su cúpula a quien tenga cerca: ¡hay que vencerlo primero!
// ---------------------------------------------------------------------------
const l6 = (() => {
  const ia = platform(1400, 610, 210);
  const ib = platform(1880, 560, 210);
  const a = tower('glass', 1400, 2, { base: ia.top, span: 140, h: [90, 80], mats: ['glass', 'ice'], enemies: ['basic', 'bucket'] });
  const b = tower('glass', 1880, 2, { base: ib.top, span: 140, h: [90, 80], mats: ['glass', 'ice'], enemies: ['basic', 'helmet'] });
  return finish({
    id: '4-6',
    name: 'Torres gemelas de cristal',
    archetype: 'islas-flotantes-con-guardián',
    scenery: 'floatisles',
    birds: ['blue', 'yellow', 'black', 'blue', 'red', 'green'],
    tables: [9],
    objective: { type: 'noMiss', text: 'Derriba a los 6 gremlins. La cúpula del guardián protege a su vecino: ¡a por él primero! Reto: no falles ninguna multiplicación' },
    boss: false,
    ...merge(ia, ib, a, b, build(box('glass', 1400, a.top, 40), box('glass', 1880, b.top, 40), box('tnt', 1790, G, 44))),
    enemies: [...a.enemies, ...b.enemies, foe('shieldguard', 1660, G), foe('basic', 1560, G)],
    events: [{ type: 'surpriseChest', when: { turn: 3 } }],
    pickups: [{ id: '4-6:reliquia', type: 'relic', pos: { x: 1640, y: 430 }, name: 'Cáliz de las nubes', hint: 'Flota en el aire, entre las dos islas de las torres gemelas (4-6).' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-7: La fortaleza de tres pisos. ESTRUCTURA PROTEGIDA POR UN ESCUDO: una cúpula cubre la fortaleza
// entera y los pájaros rebotan. El generador está fuera, a la izquierda: ¡rómpelo primero!
// Detrás espera un cofre dorado con cerradura (hace falta una llave).
// ---------------------------------------------------------------------------
const l7 = (() => {
  const fort = fortress('wood', 1770, { cols: 3, floors: 3, cell: 110, h: 84, mats: ['wood', 'wood', 'glass'], enemies: [['basic', 'helmet', 'basic'], ['bucket', 'basic'], ['bucket']] });
  const dome = shieldDome(1770, { radius: 340, gen: { x: 1330 }, id: 'cupula' });
  return finish({
    id: '4-7',
    name: 'La fortaleza de tres pisos',
    archetype: 'fortaleza-con-cúpula',
    scenery: 'floatisles',
    birds: ['black', 'green', 'red', 'yellow', 'blue', 'red'],
    tables: [8, 9],
    objective: { type: 'enemies', text: 'Una cúpula protege la fortaleza. Rompe el generador de la izquierda (o acierta 3 veces: se apaga sola) y derriba a los 6 gremlins' },
    starThresholds: [20000, 42000, 56000],
    boss: false,
    ...merge(fort, dome, build(box('tnt', 1985, G, 44))),
    // red de seguridad educativa: al tercer acierto la cúpula se apaga sola (mecanismo por acierto)
    mechanisms: [{ id: 'apagar-cupula', trigger: 'correct:3', action: 'disableShield', shieldId: 'cupula', lever: { x: 1250, y: G - 40 } }],
    pickups: [{ id: '4-7:cofre', type: 'chest', gold: true, key: true, pos: { x: 2190, y: G - 36 }, reward: { coins: 60, gems: 2 }, name: 'Cofre de la fortaleza', hint: 'Detrás de la fortaleza de tres pisos (4-7) hay un cofre dorado con cerradura: necesitas una llave.' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-8: La cadena de TNT. ESTRUCTURAS CON TRAMPAS: una caja de madera es TNT disfrazado (la delata una
// chispa) y el botón rojo del tejado suelta dos rocas sobre la última caseta. Se presenta la ARAÑA
// MECÁNICA, que cuelga de un hilo: córtalo y se cae.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const ha = frame('wood', 1380, G, 110, 80);
  const hb = frame('stone', 1640, G, 110, 80, { beamM: 'wood' });
  const hc = frame('wood', 1900, G, 110, 80);
  const fake = hiddenTnt(1380, ha.top, { disguise: 'wood', s: 44, tag: 'tnt-disfrazado' });
  const rocks = boulderTrap(1900, 440, { n: 2, s: 58, plate: { x: 1640, y: hb.top - 12 }, tag: 'rocas-del-techo' });
  const tw = frame('stone', 2150, G, 120, 120, { pw: 22 });
  return finish({
    id: '4-8',
    name: 'La cadena de TNT',
    archetype: 'trampas-en-cadena',
    scenery: 'bridges',
    birds: ['red', 'yellow', 'black', 'green', 'blue'],
    tables: [8, 9],
    objective: { type: 'fewBirds', value: 2, text: 'Derriba a los 5 enemigos. ¡Busca la caja con chispa y el botón rojo! Con las trampas bastan 2 pájaros' },
    starThresholds: [19000, 40000, 50000],
    boss: false,
    ...merge(fake, rocks, build(ha, hb, hc, box('tnt', 1510, G, 48), box('tnt', 1770, G, 48), tw)),
    enemies: [foe('basic', 1380, G), foe('basic', 1640, G), foe('bucket', 1900, G), foe('helmet', 2150, tw.top), { type: 'spiderbot', x: 1770, y: 470 }],
    pickups: [{ id: '4-8:mapa', type: 'map', pos: { x: 1380, y: G - 150 }, hiddenBehind: 'tnt-disfrazado', name: 'Mapa chamuscado', hint: 'En la cadena de TNT (4-8), haz explotar la caja de madera que suelta chispas.' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-9: El molino y la burbuja. PLATAFORMA GIRATORIA (un molino delante del castillo) y ZONA DE GRAVEDAD
// (dentro de la burbuja todo pesa menos). Se presenta el MAGO DIMENSIONAL: su portal azul manda al
// pájaro al portal naranja. Un fragmento del Sello del Fénix espera tras un candado de 3 aciertos.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const base = frame('stone', 1580, G, 240, 140, { pw: 26 }); // top 638
  const up = frame('ice', 1580, base.top, 180, 100); // top 516
  const rt1 = frame('stone', 2040, G, 130, 120, { pw: 24, beamM: 'ice' });
  const rt2 = frame('ice', 2040, rt1.top, 110, 90);
  return finish({
    id: '4-9',
    name: 'El molino y la burbuja',
    archetype: 'molino-y-burbuja-de-gravedad',
    scenery: 'floatisles',
    birds: ['green', 'black', 'blue', 'yellow', 'red', 'red'],
    tables: [8, 9], // solo las tablas del mundo 4
    objective: { type: 'enemies', text: 'Derriba a los 6 enemigos. Cuela el pájaro entre las aspas del molino. ¡En la burbuja todo flota!' },
    boss: false,
    ...merge(
      rotor(1300, 500, { w: 220, speed: 0.6 }),
      gravityField(2040, 500, 290, 600, 0.3),
      build(base, up, box('glass', 1510, up.top, 40), box('glass', 1650, up.top, 40), rt1, rt2, box('glass', 2040, rt2.top, 40))
    ),
    enemies: [foe('helmet', 1535, G), foe('basic', 1630, G), foe('bucket', 1580, base.top), { ...foe('dimmage', 1800, G), behavior: { id: 'dimPortal', exit: { dx: -430, dy: -260 } } }, foe('basic', 2040, G), foe('bucket', 2040, rt1.top)],
    pickups: [{ id: '4-9:fragmento', type: 'fragment', pos: { x: 1580, y: 410 }, mathLock: { sequence: 3 }, name: 'Fragmento real', hint: 'Sobre el castillo del molino y la burbuja (4-9) flota un fragmento con candado: acierta 3 multiplicaciones seguidas.' }],
  });
})();

// ---------------------------------------------------------------------------
// 4-10: JEFE DEL MUNDO (EXPANSIÓN 2.0, bosses-a). El REY DE LOS ENEMIGOS en su estrado de piedra,
// con 3 escudos giratorios. Espacio libre delante para su guardia real (fase 2).
// ---------------------------------------------------------------------------
const l10 = (() => {
  const daisTop = G - 30; // 770: estrado de piedra
  const tw1 = frame('wood', 1400, G, 140, 110);
  const tw2 = frame('glass', 1400, tw1.top, 130, 90);
  return finish({
    id: '4-10',
    name: 'El trono del Rey Gremlin',
    birds: ['red', 'yellow', 'blue', 'black', 'green', 'black', 'red'],
    tables: [8, 9],
    objective: { type: 'enemies', text: '¡Jefe final! Dispara por el hueco entre sus escudos. ¡3 aciertos seguidos los tiran todos!' },
    boss: true,
    archetype: 'jefe-rey-de-los-enemigos',
    scenery: 'kingdom',
    blocks: build(
      beam('stone', 1900, G, 340, 30),
      box('tnt', 1758, daisTop, 44),
      stack('stone', 2045, daisTop, 2, 46),
      tw1,
      tw2,
      box('tnt', 1540, G, 48),
      stack('stone', 2160, G, 3, 50)
    ),
    enemies: [
      { type: 'boss', bossType: 'king', x: 1900, y: daisTop - 85, questionsToDefeat: 6, bossName: 'REY DE LOS ENEMIGOS' },
      foe('helmet', 1400, G),
      foe('basic', 1400, tw1.top),
      foe('bucket', 1400, tw2.top),
      foe('helmet', 2160, G - 150),
    ],
  });
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10];
