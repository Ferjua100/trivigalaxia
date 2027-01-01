// =====================================================================================================
// PLANTILLAS DE NIVELES SECRETOS (3.0) — agente "secrets".  ***  PLANTILLA: sustituir o adaptar  ***
// =====================================================================================================
// Un nivel de ejemplo, COMPLETAMENTE JUGABLE, de CADA TIPO (5). Hoy están publicados de verdad en
// worldN.js (1-S2, 2-S1, 3-S1, 4-S1, 5-S1) para que el sistema entero se pueda probar; los diseñadores
// (levels-12 … levels-56) pueden quedárselos, retocarlos o sustituirlos por los suyos conservando el id.
// Cada plantilla es una función (cambios = {}) → nivel, para reutilizarla con otro id, mundo o fondo:
//
//     import { treasureTemplate } from './templates.js';
//     export default [treasureTemplate({ id: '6-S2', world: 6, bg: 'bg_s_6', name: 'La cala del tesoro' })];
//
// TIPOS y cómo se montan (docs/V3_SPEC.md §3; reglas en systems/ChallengeSystem.js):
//  A  hidden     nivel normal al que se llega por una ENTRADA SECRETA de un nivel de campaña:
//                unlock {type:'path', levelId, entranceId}  (la entrada va en level.entrances de ese nivel).
//  B  challenge  challenge: { type: 'time', timeLimit: 150 }          contrarreloj (sobran segundos = puntos)
//                challenge: { type: 'oneshot' }                       un único lanzamiento
//                challenge: { type: 'tough', hpScale: 2 }             enemigos especialmente resistentes
//                challenge: { type: 'tables', table: 7, waves: [..] } una tabla concreta (+ oleadas)
//                Modificadores en cualquiera: table: n (solo esa tabla) y hpScale: k.
//  C  treasure   challenge: { type: 'treasure', chests: [{ x, y, hiddenBehind: 'tag', gold, coins }] }
//                OBJETIVO PROPIO: se gana al encontrar todos los cofres. Etiqueta (tag) solo los bloques
//                frágiles que tapan el cofre: aparece cuando no queda vivo NINGÚN bloque de ese tag.
//  D  survival   challenge: { type: 'survival', waves: 4 | [{ blocks, enemies }], lives: 3,
//                             birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'red'] }
//  E  legendary  challenge: { type: 'legendary', hpScale: 1.5 } + la mecánica más difícil del mundo y una
//                recompensa exclusiva (rewards.legendaryChests / fragments / cosmetic / badge).
//
// Todo nivel secreto necesita: id 'W-Sn', world, kind:'secret', secretType, name, description, hint,
// unlock, rewards (solo la 1.ª vez), bg exclusivo (bg_s_N), starThresholds (3 estrellas por puntos),
// enemigos propios y UNA mecánica especial. Nunca están descubiertos de salida.

import { G, box, foe, frame, stack, pyramid, seat } from '../helpers.js';
import { movingObstacle, tower, rotor, merge } from '../prefabs.js';

const apply = (level, changes) => ({ ...level, ...changes, world: changes.world || level.world });

// ---------------------------------------------------------------------------------------------------
// A. OCULTO — «La madriguera secreta». Se entra por la madriguera que hay detrás de la caja vieja del
//    nivel 1-7 (data/levels/world1.js: entrances + structures). Mecánica especial: un tronco que sube
//    y baja delante de la guarida (obstáculo móvil): hay que disparar cuando deja paso.
// ---------------------------------------------------------------------------------------------------
export function hiddenTemplate(changes = {}) {
  const den = frame('wood', 1640, G, 170, 110); // guarida
  const loft = frame('wood', 1640, den.top, 110, 70, { beamM: 'glass' }); // altillo
  const nest = stack('wood', 2000, G, 2); // nido del fondo
  const log = movingObstacle(1390, G - 120, { w: 40, h: 150, m: 'wood', dy: -230, period: 3400, tag: 'tronco' });
  return apply(
    {
      id: '1-S2',
      world: 1,
      kind: 'secret',
      secretType: 'hidden',
      template: true,
      name: 'La madriguera secreta',
      description: 'Bajo las raíces del bosque hay una madriguera llena de gremlins dormilones.',
      hint: 'En el nivel 1-7 hay una caja vieja que esconde algo. Rómpela y toca lo que aparezca con un pájaro.',
      unlock: { type: 'path', levelId: '1-7', entranceId: 'madriguera' },
      rewards: { coins: 50, gems: 2, hints: 1 },
      bg: 'bg_s_1',
      birds: ['red', 'red', 'yellow', 'red'],
      tables: [2, 3],
      objective: { type: 'enemies', text: 'Espera a que el tronco deje paso y derriba a los 4 gremlins' },
      starThresholds: [16000, 30000, 44000],
      archetype: 'guarida-con-obstáculo-móvil',
      ...merge(log, [...den.blocks, ...loft.blocks, ...nest.blocks]),
      enemies: [foe('basic', 1640, G), foe('basic', 1640, den.top), foe('mole', 1840, G), foe('bucket', 2000, nest.top)],
      scenery: { clouds: false, ambient: ['fireflies'], light: { color: 0x1b3a2a, alpha: 0.16 } },
    },
    changes,
  );
}

// ---------------------------------------------------------------------------------------------------
// C. TESORO — «La cámara del tesoro». Tres cofres escondidos dentro de vasijas de cristal. Objetivo
//    propio: encontrar los 3 cofres (los gremlins que queden salen corriendo). Se descubre rompiendo las
//    dos vasijas del nivel 2-2 o encontrando la calculadora antigua del 2-3.
// ---------------------------------------------------------------------------------------------------
export function treasureTemplate(changes = {}) {
  const altar = frame('wood', 1700, G, 170, 100); // altar con una vasija dentro
  const table = frame('stone', 2060, G, 180, 110, { pw: 26 }); // mesa de piedra con vasijas encima
  const decoy = stack('wood', 1520, G, 2); // cajas sin nada (despiste)
  const tag = (list, t) => list.map((b) => ({ ...b, tag: t }));
  return apply(
    {
      id: '2-S1',
      world: 2,
      kind: 'secret',
      secretType: 'treasure',
      template: true,
      name: 'La cámara del tesoro',
      description: 'En el corazón de la pirámide, los gremlins guardan cofres dentro de vasijas de cristal.',
      hint: 'En la pirámide de arena (2-2) hay dos vasijas de cristal. ¿Qué pasará si rompes las dos?',
      unlock: { any: [{ type: 'structure', levelId: '2-2', tag: 'vasijas' }, { type: 'object', objectId: 'calculator' }] },
      rewards: { coins: 80, gems: 3, fragments: 1 },
      bg: 'bg_s_2',
      birds: ['red', 'blue', 'red', 'yellow', 'red'],
      tables: [4, 5],
      objective: { type: 'treasure', text: 'Rompe las vasijas de cristal y encuentra los 3 cofres escondidos' },
      starThresholds: [16000, 34000, 52000],
      archetype: 'tesoro-en-vasijas',
      blocks: [
        // vasija A: dos cajas de cristal al aire libre
        ...tag(stack('glass', 1340, G, 2, 46).blocks, 'vasija-a'),
        ...decoy.blocks,
        // vasija B: dentro del altar de madera
        ...altar.blocks,
        ...tag([box('glass', 1700, G, 50)], 'vasija-b'),
        // vasija C: la grande, sobre la mesa de piedra
        ...table.blocks,
        ...tag([box('glass', 2060, table.top, 56)], 'vasija-c'),
      ],
      enemies: [foe('basic', 1520, decoy.top), foe('bucket', 1700, altar.top), foe('basic', 1880, G)],
      structures: [
        { tag: 'vasija-a', name: 'La vasija del guardián' },
        { tag: 'vasija-b', name: 'La vasija del altar' },
        { tag: 'vasija-c', name: 'La vasija real' },
      ],
      challenge: {
        type: 'treasure',
        chests: [
          { x: 1340, y: G - 40, hiddenBehind: 'vasija-a', coins: 12 },
          { x: 1700, y: G - 40, hiddenBehind: 'vasija-b', coins: 15 },
          { x: 2060, y: table.top - 40, hiddenBehind: 'vasija-c', gold: true, coins: 30, drop: false },
        ],
      },
      scenery: { clouds: false, light: { color: 0x3a2a10, alpha: 0.14 } },
    },
    changes,
  );
}

// ---------------------------------------------------------------------------------------------------
// B. DESAFÍO — «El reto de la aurora». Contrarreloj con una sola tabla (la del 6). Cada segundo que
//    sobra da puntos. Para las otras variantes basta cambiar `challenge` (ver la cabecera).
// ---------------------------------------------------------------------------------------------------
export function challengeTemplate(changes = {}) {
  const a = frame('ice', 1420, G, 130, 90);
  const b = frame('ice', 1750, G, 150, 110, { beamM: 'wood' });
  const b2 = frame('ice', 1750, b.top, 110, 80);
  const c = stack('ice', 2050, G, 2, 50);
  return apply(
    {
      id: '3-S1',
      world: 3,
      kind: 'secret',
      secretType: 'challenge',
      template: true,
      name: 'El reto de la aurora',
      description: 'Bajo la aurora, el hielo se derrite deprisa: ¡derriba a los gremlins antes de que acabe el tiempo!',
      hint: 'Consigue 30.000 puntos en el nivel 3-1… o vence al gremlin dorado cuando aparezca.',
      unlock: { any: [{ type: 'score', levelId: '3-1', min: 30000 }, { type: 'encounter', encounterId: 'golden' }] },
      rewards: { coins: 90, gems: 4, hints: 1 },
      bg: 'bg_s_3',
      birds: ['red', 'yellow', 'blue', 'red', 'yellow'],
      tables: [6],
      objective: { type: 'enemies', text: '¡Contrarreloj con la tabla del 6! Derriba a los 5 gremlins a tiempo' },
      starThresholds: [20000, 40000, 58000],
      archetype: 'contrarreloj-de-hielo',
      blocks: [...a.blocks, box('ice', 1420, a.top, 44), ...b.blocks, ...b2.blocks, box('tnt', 1890, G, 44), ...c.blocks],
      enemies: [foe('basic', 1420, G), foe('basic', 1750, G), foe('bucket', 1750, b.top), foe('helmet', 1750, b2.top), foe('basic', 2050, c.top)],
      challenge: { type: 'time', timeLimit: 150, table: 6 },
      scenery: { clouds: false, ambient: [{ type: 'snow', density: 0.8 }] },
    },
    changes,
  );
}

// ---------------------------------------------------------------------------------------------------
// D. SUPERVIVENCIA — «La guardia del tesoro real». Cuatro oleadas (la primera es el propio nivel); con
//    cada oleada llegan pájaros de refuerzo. Tres vidas: se pierde una al quedarse sin pájaros.
// ---------------------------------------------------------------------------------------------------
export function survivalTemplate(changes = {}) {
  const h1 = frame('wood', 1480, G, 130, 90);
  const h2 = frame('stone', 1820, G, 150, 100, { beamM: 'wood' });
  const wave2 = (() => {
    const t = tower('wood', 1600, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
    const s = stack('glass', 1950, G, 2);
    return { blocks: [...t.blocks, ...s.blocks], enemies: [...t.enemies, foe('basic', 1950, s.top)] };
  })();
  const wave3 = (() => {
    const p = pyramid('wood', 1450, G, 3);
    const f = frame('stone', 1850, G, 170, 110, { pw: 26, beamM: 'wood' });
    return { blocks: [...p.blocks, ...f.blocks, box('tnt', 1990, G, 44)], enemies: [foe('basic', 1450, p.top), foe('helmet', 1850, G), foe('bucket', 1850, f.top)] };
  })();
  const wave4 = (() => {
    const t1 = tower('stone', 1450, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['bucket', 'basic'] });
    const t2 = tower('wood', 1900, 2, { span: 140, h: 95, enemies: ['helmet', 'squire'] });
    return { blocks: [...t1.blocks, ...t2.blocks, box('tnt', 1680, G, 44)], enemies: [...t1.enemies, ...t2.enemies] };
  })();
  return apply(
    {
      id: '4-S1',
      world: 4,
      kind: 'secret',
      secretType: 'survival',
      template: true,
      name: 'La guardia del tesoro real',
      description: 'Los guardias del rey llegan en oleadas para proteger el tesoro. ¡Aguanta las cuatro!',
      hint: 'Supera 3 niveles seguidos sin fallar ninguna multiplicación.',
      unlock: { type: 'noErrors', levels: 3 },
      rewards: { coins: 110, gems: 5, fragments: 1 },
      bg: 'bg_s_4',
      birds: ['red', 'yellow', 'red'],
      tables: [8, 9],
      objective: { type: 'enemies', text: '¡Supervivencia! Supera las 4 oleadas de guardias. Tienes 3 vidas' },
      starThresholds: [40000, 80000, 115000],
      archetype: 'supervivencia-por-oleadas',
      blocks: [...h1.blocks, ...h2.blocks],
      enemies: [foe('basic', 1480, G), foe('basic', 1820, G), foe('basic', 1820, h2.top)],
      challenge: { type: 'survival', waves: [wave2, wave3, wave4], lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'black'] },
      scenery: { clouds: false, light: { color: 0x3a2a10, alpha: 0.12 } },
    },
    changes,
  );
}

// ---------------------------------------------------------------------------------------------------
// E. LEGENDARIO — «La forja del volcán». Gremlins un 50 % más duros, una pala de forja que gira delante
//    de la fortaleza y TNT bien escondido. Recompensa exclusiva: un cofre legendario y 2 fragmentos.
// ---------------------------------------------------------------------------------------------------
export function legendaryTemplate(changes = {}) {
  const base = frame('stone', 1760, G, 260, 110, { pw: 28, bh: 24 });
  const mid = frame('stone', 1760, base.top, 150, 90, { pw: 24, beamM: 'wood' });
  const boss = seat('armored', 1760, mid.top, 'stone');
  const hutR = frame('stone', 2080, G, 140, 100, { pw: 24, beamM: 'wood' });
  const watch = seat('basic', 2080, hutR.top, 'wood');
  const blade = rotor(1400, G - 300, { w: 230, speed: 0.75 });
  return apply(
    {
      id: '5-S1',
      world: 5,
      kind: 'secret',
      secretType: 'legendary',
      template: true,
      name: 'La forja del volcán',
      description: 'En el corazón del volcán, los gremlins más duros forjan sus armaduras. Solo los mejores lo logran.',
      hint: 'Reúne 3 fragmentos del Sello del Fénix… o supera el reto de la aurora y la guardia del tesoro real.',
      unlock: { any: [{ type: 'fragments', n: 3 }, { all: [{ type: 'secretDone', secretId: '3-S1' }, { type: 'secretDone', secretId: '4-S1' }] }] },
      rewards: { coins: 200, gems: 8, fragments: 2, legendaryChests: 1 },
      bg: 'bg_s_5',
      birds: ['red', 'black', 'yellow', 'red', 'black', 'yellow'],
      tables: [6, 7, 8, 9],
      objective: { type: 'enemies', text: 'Nivel legendario: esquiva la pala de la forja y vence a los 6 gremlins acorazados' },
      starThresholds: [30000, 55000, 75000],
      archetype: 'forja-legendaria-con-pala-giratoria',
      ...merge(blade, [...base.blocks, ...mid.blocks, ...boss.blocks, ...hutR.blocks, ...watch.blocks, box('tnt', 1695, G, 44), box('stone', 1560, G, 50)]),
      enemies: [foe('helmet', 1800, G), foe('bucket', 1760, base.top), boss.enemy, foe('basic', 1560, G - 50), foe('bucket', 2080, G), watch.enemy],
      challenge: { type: 'legendary', hpScale: 1.5 },
      scenery: { clouds: false, light: { color: 0x4a1408, alpha: 0.14 } },
    },
    changes,
  );
}

export const SECRET_TEMPLATES = { hidden: hiddenTemplate, challenge: challengeTemplate, treasure: treasureTemplate, survival: survivalTemplate, legendary: legendaryTemplate };
export default SECRET_TEMPLATES;
