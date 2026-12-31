// NIVELES SECRETOS del MUNDO 3 — Montañas de Cristal (agente levels-34). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: la caverna helada de la aurora (bg_s_3), con un ambiente distinto en cada nivel.
//
//   3-S1  DESAFÍO      «El reto de la aurora»        contrarreloj con la tabla del 6 y plataformas colgadas.
//                      Se descubre con 30.000 puntos en 3-1 (o venciendo al gremlin dorado).
//   3-S2  OCULTO       «La gruta de carámbanos»      carámbanos colgados sobre cada guarida y una cueva bajo
//                      el suelo. Se entra por la grieta azul escondida tras el muro de hielo que hay delante en 3-3.
//   3-S3  TESORO       «El tesoro del glaciar»       3 cofres congelados dentro de bloques de hielo; uno lo
//                      guarda un bloque de hielo que sube y baja. Se descubre destruyendo el muñeco de
//                      nieve de 3-6 (estructura secundaria).

import { G, box, foe, frame, stack } from '../helpers.js';
import { tower, hangingPlatform, wreckingBall, pitBunker, platform, movingObstacle, merge } from '../prefabs.js';

const tagged = (list, tag) => list.map((b) => ({ ...b, tag }));

// ---------------------------------------------------------------------------------------------------
// 3-S1 · DESAFÍO (contrarreloj + una sola tabla). Mecánica especial: dos plataformas colgadas de
// cuerdas; cortar una cuerda tira a los gremlins de golpe y ahorra segundos (cada segundo que sobra
// da puntos).
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const h1 = hangingPlatform(1440, 560, 210, { enemies: ['basic', 'basic'], tag: 'colgada-aurora-a' });
  const h2 = hangingPlatform(1990, 520, 170, { enemies: ['freezer'], tag: 'colgada-aurora-b' });
  const tw = tower('ice', 1750, 2, { span: 150, h: [110, 80], enemies: ['bucket', 'basic'] });
  return {
    id: '3-S1',
    world: 3,
    kind: 'secret',
    secretType: 'challenge',
    name: 'El reto de la aurora',
    description: 'Bajo la aurora, el hielo se derrite deprisa: ¡derriba a los gremlins antes de que acabe el tiempo!',
    hint: 'Consigue 30.000 puntos en el nivel 3-1 (Hielo frágil)… o vence al gremlin dorado cuando aparezca.',
    unlock: { any: [{ type: 'score', levelId: '3-1', min: 30000 }, { type: 'encounter', encounterId: 'golden' }] },
    rewards: { coins: 90, gems: 4, hints: 1 },
    scenery: 's3_aurora',
    birds: ['red', 'yellow', 'blue', 'black', 'red'],
    tables: [6],
    objective: { type: 'enemies', text: '¡Contrarreloj con la tabla del 6! Corta las cuerdas y derriba a los 5 gremlins a tiempo' },
    starThresholds: [22000, 42000, 60000],
    archetype: 'contrarreloj-con-plataformas-colgadas',
    ...merge(h1, h2, tw, [box('ice', 1750, tw.top, 40), box('tnt', 1900, G, 44)]),
    challenge: { type: 'time', timeLimit: 150, table: 6 },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 3-S2 · OCULTO. Mecánica especial: tres carámbanos enormes cuelgan sobre las guaridas (uno de ellos
// sobre una cueva subterránea). Cortar la cuerda justa vale más que un tiro directo.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const den = frame('ice', 1380, G, 130, 90); // guarida de hielo
  const ice1 = wreckingBall(1380, 420, { s: 74, m: 'ice', tag: 'carambano-1' });
  const cave = pitBunker(1700, { width: 220, depth: 90, lidM: 'ice', enemies: ['bucket', 'basic'], tag: 'tapa-de-la-gruta' });
  const ice2 = wreckingBall(1700, 380, { s: 84, m: 'stone', tag: 'carambano-2' });
  const hut = frame('stone', 1960, G, 150, 100, { pw: 26, beamM: 'ice' });
  const ice3 = wreckingBall(1960, 520, { s: 74, m: 'ice', tag: 'carambano-3' });
  return {
    id: '3-S2',
    world: 3,
    kind: 'secret',
    secretType: 'hidden',
    name: 'La gruta de carámbanos',
    description: 'Detrás de la grieta azul hay una gruta donde los carámbanos cuelgan sobre los gremlins dormidos.',
    hint: 'Delante de la escalera de cristal (3-3) hay un muro de hielo. Rómpelo y toca con otro pájaro la grieta azul que aparece.',
    unlock: { type: 'path', levelId: '3-3', entranceId: 'grieta' },
    rewards: { coins: 70, gems: 3, hints: 1 },
    scenery: {
      preset: 's3_aurora',
      ambient: [{ type: 'glints', density: 1.2, tints: [0xffffff, 0x9fe8ff, 0xd0b0ff] }, { type: 'motes', density: 0.7 }],
      light: { color: 0x0c2a55, alpha: 0.2 },
    },
    birds: ['red', 'blue', 'black', 'red', 'blue', 'red'],
    tables: [6, 7],
    objective: { type: 'enemies', text: 'Corta las cuerdas: ¡que los carámbanos caigan sobre los 5 gremlins de la gruta!' },
    starThresholds: [18000, 32000, 44000],
    archetype: 'gruta-de-carámbanos-colgados',
    ...merge(ice1, cave, ice2, ice3, [...den.blocks, ...hut.blocks, box('ice', 2190, G, 46)]),
    enemies: [foe('basic', 1380, G), ...cave.enemies, foe('helmet', 1960, G), foe('chameleon', 2135, G)],
    pickups: [{ id: '3-S2:gema', type: 'gem', variant: 'green', pos: { x: 1540, y: 470 }, name: 'Esmeralda de la gruta', hint: 'Brilla entre los carámbanos de la gruta secreta de las montañas.' }],
  };
})();

// ---------------------------------------------------------------------------------------------------
// 3-S3 · TESORO. Tres cofres congelados dentro de bloques de hielo. Mecánica especial: un bloque de
// hielo que sube y baja tapa el cofre de la plataforma: hay que lanzar cuando deja paso.
// Objetivo propio: encontrar los 3 cofres (los gremlins que queden salen corriendo).
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const isle = platform(1760, 560, 200);
  const table = frame('stone', 2090, G, 170, 110, { pw: 26 });
  const slab = movingObstacle(1590, 600, { w: 40, h: 170, m: 'ice', dy: -230, period: 5200 });
  return {
    id: '3-S3',
    world: 3,
    kind: 'secret',
    secretType: 'treasure',
    name: 'El tesoro del glaciar',
    description: 'Los gremlins congelaron sus cofres dentro del glaciar para que nadie los encontrara.',
    hint: 'En el puente helado (3-6) hay un muñeco de nieve a la izquierda. ¿Qué pasará si lo derribas entero?',
    unlock: { type: 'structure', levelId: '3-6', tag: 'muneco-de-nieve' },
    rewards: { coins: 80, gems: 3, fragments: 1 },
    scenery: {
      preset: 's3_aurora',
      ambient: [{ type: 'aurora', alpha: 0.3 }, { type: 'glints', density: 1.8, tints: [0xfff2a8, 0xffffff] }],
      light: { color: 0x4a3a10, alpha: 0.1 },
    },
    birds: ['red', 'blue', 'black', 'red', 'yellow'],
    tables: [6, 7],
    objective: { type: 'treasure', text: 'Rompe los bloques de hielo y encuentra los 3 cofres congelados. ¡Lanza cuando el hielo móvil esté abajo!' },
    starThresholds: [16000, 32000, 46000],
    archetype: 'tesoro-congelado-con-hielo-móvil',
    ...merge(isle, slab, [
      ...tagged(stack('ice', 1380, G, 2, 50).blocks, 'hielo-a'),
      ...stack('ice', 1470, G, 1, 44).blocks,
      ...tagged([box('ice', 1760, isle.top, 56)], 'hielo-b'),
      ...table.blocks,
      ...tagged([box('ice', 2090, table.top, 56)], 'hielo-c'),
    ]),
    enemies: [foe('freezer', 1470, G - 44), foe('basic', 1835, isle.top), foe('crystalgolem', 2090, G)],
    structures: [
      { tag: 'hielo-a', name: 'El bloque del guardián' },
      { tag: 'hielo-b', name: 'El bloque de la isla' },
      { tag: 'hielo-c', name: 'El bloque del gólem' },
    ],
    challenge: {
      type: 'treasure',
      chests: [
        { x: 1380, y: G - 40, hiddenBehind: 'hielo-a', coins: 12 },
        { x: 1760, y: isle.top - 40, hiddenBehind: 'hielo-b', coins: 15, drop: false },
        { x: 2090, y: table.top - 40, hiddenBehind: 'hielo-c', gold: true, coins: 30, drop: false },
      ],
    },
  };
})();

export default [s1, s2, s3];
