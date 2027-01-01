// NIVELES SECRETOS del MUNDO 1 — Bosque de las Tablas (dueño final: agente levels-12).
// Contrato completo en docs/V3_SPEC.md §3. Resumen del esquema (además del de un nivel normal):
//   id: '1-S1'            'W-Sn' (W = mundo, n = 1, 2, 3…). NO cambies un id ya publicado (guardado).
//   world: 1              mundo al que pertenece (fondo/suelo/música por defecto y mapa)
//   kind: 'secret'        siempre
//   secretType: 'hidden' | 'challenge' | 'treasure' | 'survival' | 'legendary'
//   name, description     nombre propio y una frase para la pantalla de descubrimiento
//   bg: 'bg_s_1'          escenario EXCLUSIVO (bg_s_1 … bg_s_8 u otro que no use la campaña)
//   unlock: condición declarativa (progression/SecretLevels.js): {type:'stars3', levels:[ids]} |
//           {type:'object', objectId} | {type:'structure', levelId, tag} | {type:'noErrors', levels:n|[ids]} |
//           {type:'path', levelId, entranceId} | {type:'encounter', encounterId} | {type:'score', levelId, min} |
//           {type:'streak', n} | {type:'fragments', n} | {all:[…]} | {any:[…]}
//   hint: 'texto'         pista (se enseña como "???" hasta que el jugador la desbloquea)
//   rewards: {coins, gems, fragments, cosmetic, badge}   solo la PRIMERA vez que se supera
//   starThresholds, birds, tables, objective, blocks, enemies, mechanics, events, pickups, mechanisms,
//   scenery, structures, entrances…  igual que cualquier nivel 3.0
//
// 1-S1 es el EJEMPLO jugable de la fundación: usa un poco de todo (escenario exclusivo con capas y
// ambiente, estructura con tag que esconde una llave, cofre con candado matemático, mecanismo que se abre
// al acertar y un evento programado).
// levels-12: 1-S2 (oculto, entrada secreta del 1-7), 1-S3 (desafío de UN lanzamiento, se abre con una gran
// puntuación en el 1-6) y 1-S4 (supervivencia por oleadas, se abre superando 2 niveles seguidos sin fallos).
// Los cuatro comparten el fondo exclusivo bg_s_1 pero cada uno con su propio ambiente y luz.

import { G, T, post, beam, box, foe, frame, stack, pyramid } from '../helpers.js';
import { tower, wreckingBall, merge } from '../prefabs.js';
import { hiddenTemplate } from './templates.js'; // PLANTILLA del agente secrets (tipo A, oculto): sustituir o adaptar

const F = frame('wood', 1300, G, 150, 110); // refugio de madera con un gremlin dentro
const CELL_TOP = G - 120; // celda de piedra con puerta (se abre con un mecanismo)

const s1 = {
  id: '1-S1',
  world: 1,
  kind: 'secret',
  secretType: 'hidden',
  name: 'El árbol hueco',
  description: 'Dentro del árbol más viejo del bosque los gremlins guardan un tesoro.',
  hint: 'Consigue 3 estrellas en los tres primeros niveles del bosque… o encadena 8 aciertos seguidos.',
  unlock: { any: [{ type: 'stars3', levels: ['1-1', '1-2', '1-3'] }, { type: 'streak', n: 8 }] },
  rewards: { coins: 60, gems: 3, fragments: 1 },
  bg: 'bg_s_1',
  birds: ['red', 'red', 'red', 'red'],
  tables: [2, 3],
  objective: { type: 'enemies', text: 'Derriba a los 3 gremlins del árbol hueco' },
  starThresholds: [12000, 22000, 29000],
  archetype: 'celda-con-mecanismo',
  blocks: [
    ...F.blocks,
    box('wood', 1300, F.top, 40),
    // tocón: estructura secundaria con tag. Al romper TODOS sus bloques aparece la llave escondida.
    { ...box('wood', 1620, G, 48), tag: 'tocon' },
    { ...box('wood', 1620, G - 48, 48), tag: 'tocon' },
    // celda: dos muros de piedra, techo y una PUERTA estática que abre el mecanismo 'puerta'
    post('stone', 1980, G, 120, 26),
    beam('stone', 1925, CELL_TOP, 136),
    { m: 'stone', x: 1870, y: G - 60, w: 26, h: 120, static: true, invulnerable: true, tag: 'puerta', texture: 'block_metal' },
  ],
  enemies: [foe('basic', 1300, G), foe('basic', 1470, G), foe('bucket', 1925, G)],
  // estructuras "secundarias" que cuentan para la exploración (save.exploration.structures['1-S1:tocon'])
  structures: [{ tag: 'tocon', name: 'El tocón viejo' }],
  pickups: [
    { id: '1-S1:llave', type: 'key', pos: { x: 1620, y: G - 60 }, hiddenBehind: 'tocon' },
    { id: '1-S1:cofre', type: 'chest', pos: { x: 2130, y: G - 34 }, mathLock: { sequence: 3 }, reward: { coins: 40 } },
  ],
  mechanisms: [{ id: 'puerta', trigger: 'correct:2', action: 'openGate', targetTag: 'puerta', lever: { x: 1790, y: G - 40 } }],
  events: [{ type: 'supplyDrop', when: { turn: 2 }, x: 1730 }],
  scenery: {
    clouds: false,
    layers: [
      { key: 'prop_mushroom', x: 560, y: G + 6, scale: 0.4, depth: 'near', parallax: 0.85 },
      { key: 'prop_fern', x: 1180, y: G + 8, scale: 0.6, depth: 'near', parallax: 0.85, flipX: true },
      { key: 'prop_lanterntree', x: 1750, y: G + 10, scale: 1.1, depth: 'mid', parallax: 0.6, alpha: 0.95 },
      // primer plano: solo asoman las hojas por el borde inferior (parallax > 1 = se mueve más que el juego)
      { key: 'prop_fern', x: 980, y: G + 190, scale: 1.0, depth: 'front', parallax: 1.25 },
    ],
    ambient: ['fireflies'],
    light: { color: 0x1b3a2a, alpha: 0.18 },
  },
};

// ---------------------------------------------------------------------------------------------------
// 1-S2 (A, OCULTO) «La madriguera secreta». Se entra por la madriguera que tapa la caja vieja del 1-7.
// Diseño de la plantilla del agente secrets (guarida + tronco que sube y baja), con ambiente propio
// (bajo las raíces: esporas y polvo, luz parda) y una gema escondida detrás del nido del fondo.
// ---------------------------------------------------------------------------------------------------
const s2 = hiddenTemplate({
  template: false,
  hint: 'En el nivel 1-7, detrás de la casa del árbol, hay una caja vieja que esconde algo. Rómpela y toca lo que aparezca con otro pájaro.',
  birds: ['red', 'red', 'yellow', 'red', 'yellow', 'red'], // INTEGRACIÓN 3.0: un pájaro más (el tronco móvil costaba demasiado para el mundo 1)
  scenery: { preset: 's1_hollow', ambient: [{ type: 'spores', density: 0.9 }, { type: 'dust', density: 0.6 }], backdrop: { color: 0xc09a68, alpha: 0.7, blend: 'multiply' }, light: { color: 0x3a2a14, alpha: 0.12 } },
  pickups: [{ id: '1-S2:gema', type: 'gem', variant: 'blue', pos: { x: 2140, y: G - 60 } }],
});

// ---------------------------------------------------------------------------------------------------
// 1-S3 (B, DESAFÍO: UN ÚNICO LANZAMIENTO, tabla del 3) «El tiro del maestro». Una roca enorme cuelga de
// una cuerda sobre un barril de TNT: corta la cuerda (o dale a un barril) y la explosión en cadena hace
// el resto. Se descubre consiguiendo 38.000 puntos en la pirámide de cajas (1-6).
// ---------------------------------------------------------------------------------------------------
const M3 = frame('wood', 1640, G, 220, 100); // cabaña central (top 678)
const B3 = wreckingBall(1640, 420, { s: 84, tag: 'roca' }); // roca colgada sobre el barril
const R3 = frame('glass', 1855, G, 130, 90, { beamM: 'wood' }); // invernadero pegado a la cabaña (top 688)

const s3 = {
  id: '1-S3',
  world: 1,
  kind: 'secret',
  secretType: 'challenge',
  name: 'El tiro del maestro',
  description: 'Un solo pájaro, un solo lanzamiento. ¿Sabrás encontrar el punto débil de la guarida?',
  hint: 'Consigue 38.000 puntos o más en la pirámide de cajas (nivel 1-6).',
  unlock: { type: 'score', levelId: '1-6', min: 38000 },
  rewards: { coins: 70, gems: 3, hints: 1 },
  bg: 'bg_s_1',
  birds: ['yellow'],
  tables: [3],
  objective: { type: 'enemies', text: '¡Un único lanzamiento! Corta la cuerda de la roca o dale al TNT para vencer a los 3 gremlins a la vez' },
  starThresholds: [15000, 20000, 21000], // ganar = 1; con la explosión en cadena = 2; soltando además la roca = 3
  archetype: 'un-lanzamiento-con-roca-colgada',
  ...merge(B3, [...M3.blocks, box('tnt', 1640, M3.top, 46), box('tnt', 1722, M3.top, 44), ...R3.blocks, box('glass', 1825, R3.top, 40), box('glass', 1885, R3.top, 40), box('glass', 1480, G, 40), box('glass', 1480, G - 40, 40)]),
  enemies: [foe('basic', 1590, G), foe('basic', 1690, G), foe('basic', 1855, G)],
  challenge: { type: 'oneshot', table: 3 },
  scenery: { preset: 's1_hollow', ambient: [{ type: 'rays', alpha: 0.3, count: 5, from: 0.4, tint: 0xfff2b0, angle: 8 }, { type: 'leaves', density: 0.5 }], light: { color: 0x4a3a10, alpha: 0.12 } },
};

// ---------------------------------------------------------------------------------------------------
// 1-S4 (D, SUPERVIVENCIA) «La noche de los topos». De noche, los topos y sus amigos salen en cuatro
// oleadas. Tres vidas, pájaros de refuerzo en cada oleada y una caja de suministros que cae del cielo.
// Se descubre superando 2 niveles seguidos sin fallar ninguna multiplicación.
// ---------------------------------------------------------------------------------------------------
const mole = (x, holes) => ({ ...foe('mole', x, G), behavior: { id: 'burrower', holes } });
const N4 = frame('wood', 1500, G, 130, 90);
const wave2 = (() => {
  const t = tower('wood', 1650, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
  return { blocks: [...t.blocks], enemies: [...t.enemies, mole(1950, [1880, 2060])] };
})();
const wave3 = (() => {
  const p = pyramid('wood', 1480, G, 3);
  const f = frame('stone', 1900, G, 170, 110, { pw: 26, beamM: 'wood' });
  return { blocks: [...p.blocks, ...f.blocks, box('tnt', 2040, G, 44)], enemies: [foe('basic', 1480, p.top), foe('helmet', 1900, G), mole(1700, [1640, 1760])] };
})();
const wave4 = (() => {
  const t1 = tower('wood', 1400, 2, { span: 140, h: 95, enemies: ['bucket', 'basic'] });
  const t2 = tower('wood', 2050, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['basic', 'bucket'] });
  return { blocks: [...t1.blocks, ...t2.blocks, box('tnt', 1930, G, 44)], enemies: [...t1.enemies, ...t2.enemies, mole(1650, [1560, 1780])] };
})();

const s4 = {
  id: '1-S4',
  world: 1,
  kind: 'secret',
  secretType: 'survival',
  name: 'La noche de los topos',
  description: 'Cuando se hace de noche, los topos salen de sus túneles con todos sus amigos. ¡Aguanta las cuatro oleadas!',
  hint: 'Supera 2 niveles seguidos sin fallar ninguna multiplicación.',
  unlock: { type: 'noErrors', levels: 2 },
  rewards: { coins: 90, gems: 4, hints: 1 },
  bg: 'bg_s_1',
  birds: ['red', 'yellow', 'red'],
  tables: [1, 2, 3],
  objective: { type: 'enemies', text: '¡Supervivencia! Supera las 4 oleadas de topos y gremlins. Tienes 3 vidas' },
  starThresholds: [45000, 85000, 118000],
  archetype: 'supervivencia-de-topos',
  blocks: [...N4.blocks, ...stack('wood', 1820, G, 2).blocks],
  enemies: [foe('basic', 1500, G), foe('basic', 1820, G - 88), mole(2050, [1980, 2140])],
  challenge: { type: 'survival', waves: [wave2, wave3, wave4], lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'red'] },
  events: [{ type: 'supplyDrop', when: { turn: 3 }, prize: 'bird' }],
  scenery: { preset: 's1_hollow', ambient: [{ type: 'fog', density: 0.6 }, { type: 'fireflies', density: 0.5 }, { type: 'stars', density: 0.4 }], backdrop: { color: 0x4a5ab0, alpha: 0.85, blend: 'multiply' }, light: { color: 0x101a40, alpha: 0.14 } },
};

export default [s1, s2, s3, s4];
