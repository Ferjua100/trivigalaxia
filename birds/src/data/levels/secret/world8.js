// NIVELES SECRETOS del MUNDO 8 — Galaxia Multiplicadora (agente levels-78). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: el observatorio cósmico (bg_s_8), con un ambiente distinto en cada nivel.
//
//   8-S1  DESAFÍO     «Los titanes de acero»       enemigos ESPECIALMENTE RESISTENTES (el doble de vida) tras dos aspas giratorias.
//                     Se descubre con 3 ESTRELLAS en 8-1, 8-2 y 8-3.
//   8-S2  LEGENDARIO  «La supernova legendaria»    la gran cúpula de escudo (generador fuera), una burbuja sin
//                     gravedad y enemigos un 50 % más duros. Se descubre VENCIENDO AL GIGANTE dormilón que
//                     cae en 8-6 (encuentro especial) o con 80.000 PUNTOS en 8-13.
//   8-S3  OCULTO      «El planeta escondido»       islotes en el aire y un géiser de antigravedad que hace
//                     subir el disparo. Se descubre con el OBJETO OCULTO de 8-8 (el cristal de la baliza).

import { G, box, foe, frame, stack, seat } from '../helpers.js';
import { tower, platforms, shieldDome, rotor, gravityField, merge } from '../prefabs.js';
import { fin } from '../world7.js';

const SKY = { type: 'spaceSky' };
const LOW = { type: 'lowGravity' };

// ---------------------------------------------------------------------------------------------------
// 8-S1 · DESAFÍO de enemigos especialmente RESISTENTES (vida ×2, con su insignia de escudo). Mecánica
// especial: dos ASPAS GIRATORIAS que giran en sentidos contrarios delante de las torres.
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const tw = tower('glass', 1700, 2, { span: 150, h: [100, 90], mats: ['wood', 'glass'], enemies: ['robotscout', 'basic'] });
  const hut = frame('metal', 1980, G, 150, 100);
  const col = stack('metal', 2170, G, 2, 46);
  return {
    id: '8-S1',
    world: 8,
    kind: 'secret',
    secretType: 'challenge',
    name: 'Los titanes de acero',
    description: 'Los robots guardianes del observatorio llevan armadura doble. ¡Hará falta más de un golpe para cada uno!',
    hint: 'Consigue 3 estrellas en los tres primeros niveles de la galaxia: 8-1, 8-2 y 8-3.',
    unlock: { type: 'stars3', levels: ['8-1', '8-2', '8-3'] },
    rewards: { coins: 120, gems: 4, hints: 1 },
    scenery: 's8_observatory',
    archetype: 'titanes-resistentes-entre-aspas',
    birds: ['red', 'yellow', 'black', 'red', 'electric', 'red', 'black'],
    tables: [11, 12],
    objective: { type: 'enemies', text: '¡Enemigos el doble de resistentes! Cuela los pájaros entre las aspas y golpea más de una vez a cada uno de los 5 titanes' },
    gravity: { x: 0, y: 0.72 },
    launchScale: 0.9,
    starThresholds: [24000, 46000, 60000],
    ...merge(rotor(1340, 560, { w: 220, speed: 0.8 }), rotor(1500, 330, { w: 180, speed: -1, phase: 45, tag: 'rotor-b' }), tw, [...hut.blocks, ...col.blocks]),
    enemies: [...tw.enemies, foe('armoredrobot', 1980, G), foe('basic', 1980, hut.top), foe('bucket', 2170, col.top)],
    challenge: { type: 'tough', hpScale: 2 },
  };
})();
s1.mechanics = [SKY, LOW, ...s1.mechanics];

// ---------------------------------------------------------------------------------------------------
// 8-S2 · LEGENDARIO. Mecánica especial: ESTRUCTURA PROTEGIDA POR UN ESCUDO (cúpula con el generador
// fuera, vigilado por un gólem de cristal) y una BURBUJA SIN GRAVEDAD al fondo. Enemigos ×1,5.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const tw = tower('stone', 1850, 2, { span: 170, h: [110, 90], mats: ['stone', 'wood'], enemies: ['armoredrobot', 'robotscout'] });
  const top = seat('bucket', 1850, tw.top, 'wood');
  const dome = shieldDome(1850, { radius: 235, gen: { x: 1500 }, id: 'cupula-nova' });
  const col = stack('glass', 2170, G, 3, 46);
  return {
    id: '8-S2',
    world: 8,
    kind: 'secret',
    secretType: 'legendary',
    name: 'La supernova legendaria',
    description: 'En el centro del observatorio arde una estrella a punto de estallar. Solo los mejores multiplicadores apagan su escudo.',
    hint: 'En la luna cristalina (8-6) cae del cielo un gigante dormilón: véncelo antes de que se marche. También vale conseguir 80.000 puntos en El núcleo galáctico (8-13).',
    unlock: { any: [{ type: 'encounter', encounterId: 'ogre' }, { type: 'score', levelId: '8-13', min: 80000 }] },
    rewards: { coins: 220, gems: 8, fragments: 1, legendaryChests: 1 },
    bg: 'bg_s_8',
    scenery: {
      preset: 's8_observatory',
      ambient: [{ type: 'embers', density: 0.7, tints: [0xffb060, 0xff7ad8] }, { type: 'stars', density: 1.2, bottom: 420 }],
      light: { color: 0x401028, alpha: 0.14 },
    },
    archetype: 'cúpula-legendaria-y-burbuja',
    birds: ['electric', 'black', 'meteor', 'red', 'yellow', 'blue', 'red', 'black'],
    tables: [7, 8, 9, 11, 12],
    objective: { type: 'enemies', text: 'Nivel legendario: rompe el generador para apagar la cúpula y vence a los robots. ¡Al gólem de cristal, dos turnos seguidos!' },
    gravity: { x: 0, y: 0.7 },
    launchScale: 0.88,
    starThresholds: [30000, 52000, 66000],
    ...merge(tw, dome, gravityField(2170, 480, 150, 640, 0.25), [...top.blocks, ...col.blocks, box('tnt', 1985, G, 44)]),
    enemies: [foe('crystalgolem', 1320, G), ...tw.enemies, top.enemy, foe('alien', 2170, col.top)],
    challenge: { type: 'legendary', hpScale: 1.5 },
  };
})();
s2.mechanics = [SKY, LOW, ...s2.mechanics];

// ---------------------------------------------------------------------------------------------------
// 8-S3 · OCULTO. Mecánica especial: GÉISER DE ANTIGRAVEDAD (zona donde todo sube) entre islotes en el aire.
// Un chamán de hielo congela las casetas y una araña mecánica cuelga entre los islotes.
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const pf = platforms([
    [1400, 650, 190],
    [1720, 510, 200],
    [2040, 630, 220],
  ]);
  const [i1, i2, i3] = pf.slots.map((s) => s.base);
  return fin({
    id: '8-S3',
    world: 8,
    kind: 'secret',
    secretType: 'hidden',
    name: 'El planeta escondido',
    description: 'La baliza alienígena señalaba un planeta que no sale en ningún mapa: islotes que flotan sobre géiseres.',
    hint: 'Al fondo del campo de energía (8-8) hay una baliza de cristal. Rómpela y recoge el cristal que guarda.',
    unlock: { type: 'object', objectId: '8-8:baliza' },
    rewards: { coins: 110, gems: 4, hints: 1 },
    bg: 'bg_s_8',
    scenery: {
      preset: 's8_observatory',
      ambient: [{ type: 'bubbles', density: 0.7, tints: [0x9fffe0, 0xffffff] }, { type: 'aurora', alpha: 0.26, tints: [0x7dffd8, 0x7d8cff] }, { type: 'stars', density: 1, bottom: 380 }],
      light: { color: 0x0a3040, alpha: 0.12 },
    },
    archetype: 'islotes-con-géiser-de-antigravedad',
    birds: ['red', 'blue', 'yellow', 'ice', 'red', 'red'],
    tables: [9, 11],
    objective: { type: 'enemies', text: 'Derriba a los 5 enemigos de los islotes. El géiser verde hace SUBIR lo que pasa por él: un tiro bajo llega al islote de arriba' },
    gravity: { x: 0, y: 0.66 },
    launchScale: 0.86,
    ...merge(pf, gravityField(1560, 690, 110, 220, -0.6, { color: 0x7dffb0, kinds: ['bird'] }), [...frame('wood', 1400, i1, 130, 86).blocks, ...frame('glass', 1720, i2, 140, 90).blocks, ...frame('wood', 2040, i3, 130, 86).blocks, box('tnt', 2128, i3, 40)]),
    enemies: [foe('alien', 1400, i1), foe('iceshaman', 1720, i2), foe('basic', 2040, i3), foe('alien', 1880, G), { type: 'spiderbot', x: 1880, y: 400 }],
  });
})();
s3.mechanics = [SKY, LOW, ...s3.mechanics];

export default [s1, s2, s3];
