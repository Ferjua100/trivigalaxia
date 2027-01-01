// NIVELES SECRETOS del MUNDO 4 — Reino de las Multiplicaciones (agente levels-34). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: la cámara real del tesoro (bg_s_4), con un ambiente distinto en cada nivel.
//
//   4-S1  SUPERVIVENCIA  «La guardia del tesoro real»  4 oleadas de la guardia del rey con un rastrillo que
//                        sube y baja delante. Se descubre superando 3 niveles seguidos sin fallar.
//   4-S2  LEGENDARIO     «La cámara de los núcleos»    fortaleza con 3 núcleos de energía que alimentan la
//                        barrera del tesorero; enemigos un 50 % más duros. Se descubre con 3 estrellas en
//                        4-7, 4-8 y 4-9 (o con una racha de 10 aciertos seguidos).
//   4-S3  DESAFÍO        «El disparo del rey»          un único lanzamiento: el botón rojo suelta las rocas
//                        del techo. Se descubre con la Llave real (objeto secreto del cielo de 4-4) o
//                        venciendo al guardián del cofre, que aparece siempre en 4-4.

import { G, T, box, foe, frame, stack, pyramid, seat } from '../helpers.js';
import { tower, platform, movingObstacle, coreCell, cores, boulderTrap, merge } from '../prefabs.js';

// ---------------------------------------------------------------------------------------------------
// 4-S1 · SUPERVIVENCIA. Cuatro oleadas (la primera es el propio nivel); con cada una llegan pájaros de
// refuerzo. Tres vidas. Mecánica especial: el rastrillo de la cámara sube y baja durante todo el nivel.
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const grille = movingObstacle(1300, G - 85, { w: 34, h: 170, m: 'stone', dy: -250, period: 4200, tag: 'rastrillo-real' });
  const h1 = frame('wood', 1520, G, 130, 90);
  const h2 = frame('stone', 1860, G, 150, 100, { beamM: 'wood' });
  const wave2 = (() => {
    const t = tower('wood', 1640, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
    const s = stack('glass', 1990, G, 2);
    return { blocks: [...t.blocks, ...s.blocks], enemies: [...t.enemies, { ...foe('ironknight', 1460, G), behavior: { id: 'frontShield', front: 'left' } }, foe('basic', 1990, s.top)] };
  })();
  const wave3 = (() => {
    const p = pyramid('wood', 1500, G, 3);
    const f = frame('stone', 1880, G, 170, 110, { pw: 26, beamM: 'wood' });
    return { blocks: [...p.blocks, ...f.blocks, box('tnt', 2020, G, 44)], enemies: [foe('basic', 1500, p.top), foe('shieldguard', 1700, G), foe('helmet', 1880, G), foe('bucket', 1880, f.top)] };
  })();
  const wave4 = (() => {
    const t1 = tower('stone', 1500, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['bucket', 'basic'] });
    const t2 = tower('wood', 1930, 2, { span: 140, h: 95, enemies: ['helmet', 'squire'] });
    return { blocks: [...t1.blocks, ...t2.blocks, box('tnt', 1715, G, 44)], enemies: [...t1.enemies, ...t2.enemies] };
  })();
  return {
    id: '4-S1',
    world: 4,
    kind: 'secret',
    secretType: 'survival',
    name: 'La guardia del tesoro real',
    description: 'Los guardias del rey llegan en oleadas para proteger el tesoro. ¡Aguanta las cuatro!',
    hint: 'Supera 3 niveles seguidos sin fallar ninguna multiplicación.',
    unlock: { type: 'noErrors', levels: 3 },
    rewards: { coins: 110, gems: 5, hints: 1 },
    scenery: 's4_treasury',
    birds: ['red', 'yellow', 'green'],
    tables: [8, 9],
    objective: { type: 'enemies', text: '¡Supervivencia! Supera las 4 oleadas de la guardia real. Lanza cuando el rastrillo esté arriba. Tienes 3 vidas' },
    starThresholds: [40000, 80000, 115000],
    archetype: 'supervivencia-con-rastrillo',
    ...merge(grille, [...h1.blocks, ...h2.blocks]),
    enemies: [foe('basic', 1520, G), foe('basic', 1860, G), foe('basic', 1860, h2.top)],
    challenge: { type: 'survival', waves: [wave2, wave3, wave4], lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'black'] },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 4-S2 · LEGENDARIO. Mecánica especial: FORTALEZA CON VARIOS NÚCLEOS. Los tres núcleos de energía
// alimentan la barrera que protege al tesorero; al destruirlos, la barrera se apaga. Enemigos ×1,5.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const a = coreCell('stone', 1340);
  const isle = platform(1640, G - 150 + T / 2, 230, { m: 'stone' });
  const b = coreCell('wood', 1600, { base: G - 150 });
  const c = coreCell('stone', 2170);
  const vault = frame('stone', 1990, G, 150, 110, { pw: 26 });
  const boss = seat('bucket', 1990, vault.top, 'stone');
  return {
    id: '4-S2',
    world: 4,
    kind: 'secret',
    secretType: 'legendary',
    name: 'La cámara de los núcleos',
    description: 'Tres núcleos de energía protegen el tesoro del rey. Solo los mejores multiplicadores los apagan.',
    hint: 'Consigue 3 estrellas en los niveles 4-7, 4-8 y 4-9… o encadena 10 aciertos seguidos en un mismo nivel (en la supervivencia hay muchas preguntas).',
    unlock: { any: [{ type: 'stars3', levels: ['4-7', '4-8', '4-9'] }, { type: 'streak', n: 10 }] },
    rewards: { coins: 200, gems: 8, fragments: 1, legendaryChests: 1 },
    scenery: {
      preset: 's4_treasury',
      ambient: [{ type: 'embers', density: 0.6 }, { type: 'glints', density: 0.8, top: 480 }],
      light: { color: 0x2a1040, alpha: 0.18 },
    },
    birds: ['red', 'black', 'yellow', 'green', 'blue', 'black', 'red'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: 'Nivel legendario: destruye los 3 núcleos para apagar la barrera y vence a la guardia del tesoro' },
    starThresholds: [30000, 52000, 66000],
    archetype: 'fortaleza-legendaria-de-núcleos',
    ...merge(a, isle, b, c, cores(a.core, b.core, c.core, { powers: 'barrera-real' }), [
      ...vault.blocks,
      ...boss.blocks,
      { m: 'metal', x: 1880, y: G - 80, w: 30, h: 160, static: true, invulnerable: true, tag: 'barrera-real', texture: 'fx_barrier' },
      box('tnt', 1720, isle.top, 40),
    ]),
    enemies: [{ ...foe('ironknight', 1480, G), behavior: { id: 'frontShield', front: 'left' } }, foe('helmet', 1990, G), boss.enemy],
    challenge: { type: 'legendary', hpScale: 1.5 },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 4-S3 · DESAFÍO de UN ÚNICO LANZAMIENTO. Mecánica especial: trampa de rocas. El botón rojo de la
// columna suelta las tres rocas del techo, una sobre cada guardia. Solo la tabla del 9.
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const col = stack('stone', 1300, G, 3, 50); // columna del botón (650)
  const rocks = boulderTrap(1760, 400, { n: 3, s: 62, gap: 148, plate: { x: 1300, y: col.top - 12 }, tag: 'rocas-del-rey' });
  const huts = [1550, 1760, 1970].map((x, i) => frame(i === 1 ? 'wood' : 'glass', x, G, 120, 86));
  return {
    id: '4-S3',
    world: 4,
    kind: 'secret',
    secretType: 'challenge',
    name: 'El disparo del rey',
    description: 'La puerta del tesoro se abre con la Llave real… y solo hay un pájaro para vencer a sus tres guardias.',
    hint: 'Muy alto, en el cielo del puente levadizo (4-4), brilla la Llave real. También vale vencer al guardián del cofre que aparece allí.',
    unlock: { any: [{ type: 'object', objectId: 'key' }, { type: 'encounter', encounterId: 'chestguard' }] },
    rewards: { coins: 100, gems: 4, hints: 1 },
    scenery: {
      preset: 's4_treasury',
      ambient: [{ type: 'dust', density: 1.2 }, { type: 'rays', density: 0.6 }],
      light: { color: 0x40280a, alpha: 0.1 },
    },
    birds: ['red'],
    tables: [9],
    objective: { type: 'enemies', text: '¡Un único lanzamiento! Dale al botón rojo de la columna para soltar las rocas sobre los 3 guardias' },
    starThresholds: [12000, 18000, 20500],
    archetype: 'un-lanzamiento-con-trampa-de-rocas',
    ...merge(rocks, [...col.blocks, ...huts.flatMap((h) => h.blocks)]),
    enemies: [foe('basic', 1550, G), foe('thief', 1760, G), foe('basic', 1970, G)],
    challenge: { type: 'oneshot', table: 9 },
  };
})();

export default [s1, s2, s3];
