// NIVELES SECRETOS del MUNDO 6 — Isla de los Grandes Desafíos (agente levels-56). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: la cala de los piratas (bg_s_6), con un ambiente distinto en cada nivel.
//
//   6-S1  TESORO         «La cala del tesoro»   tres cofres escondidos: en los barriles de ron, en el baúl
//                        del camarote y en la gruta, cuya reja solo se abre con 2 aciertos. Se descubre con
//                        el Mapa del pirata (objeto oculto tras los barriles del muelle de 6-2).
//   6-S2  SUPERVIVENCIA  «El abordaje pirata»   4 oleadas de piratas tras el timón gigante que no para de
//                        girar. Se descubre venciendo al gólem del candado (aparece siempre en 6-6) o
//                        encadenando 7 multiplicaciones seguidas en un mismo nivel.
//   6-S3  DESAFÍO        «La prueba del doce»   solo la tabla del 12, tres oleadas dentro de una burbuja de
//                        marea donde todo flota. Se descubre con 3 estrellas en 6-1, 6-2 y 6-3 (o con
//                        65.000 puntos en la ciudadela, 6-9).

import { G, T, box, foe, frame, stack, pyramid } from '../helpers.js';
import { tower, platform, gate, rotor, gravityField, merge } from '../prefabs.js';

const tagged = (list, tag) => list.map((b) => ({ ...b, tag }));

// ---------------------------------------------------------------------------------------------------
// 6-S1 · TESORO. Objetivo propio: encontrar los 3 cofres. Mecánica especial: la REJA DE LA GRUTA es un
// mecanismo por acierto (se abre con el 2.º); bajo el techo de roca no entra ningún tiro por arriba.
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const cabin = frame('wood', 1640, G, 170, 100);
  const roof = platform(2070, 600, 250); // techo de la gruta (roca indestructible)
  const reja = gate('stone', 1930, G, G - roof.top - T, { w: 26, tag: 'reja-de-la-gruta', trigger: 'correct:2', lever: { x: 1200, y: G - 40 } });
  const pedestal = box('stone', 2070, G, 50);
  return {
    id: '6-S1',
    world: 6,
    kind: 'secret',
    secretType: 'treasure',
    name: 'La cala del tesoro',
    description: 'El mapa del pirata lleva a una cala escondida. ¡Los gremlins han guardado tres cofres!',
    hint: 'En el faro de cristal (6-2), rompe los barriles del muelle del fondo: esconden el Mapa del pirata.',
    unlock: { type: 'object', objectId: '6-2:mapa' },
    rewards: { coins: 120, gems: 4, fragments: 1 },
    scenery: 's6_cove',
    birds: ['red', 'blue', 'yellow', 'red', 'black', 'gold'],
    tables: [6, 7, 8, 9, 11, 12],
    objective: { type: 'treasure', text: 'Encuentra los 3 cofres: en los barriles, en el camarote y en la gruta. ¡La reja se abre con 2 aciertos!' },
    starThresholds: [16000, 32000, 46000],
    archetype: 'tesoro-en-la-cala-con-reja',
    ...merge(reja, roof, [
      ...tagged(stack('wood', 1350, G, 2, 46).blocks, 'barriles-de-ron'),
      ...cabin.blocks,
      ...tagged([box('glass', 1640, G, 50)], 'baul-del-camarote'),
      pedestal,
      ...tagged([box('glass', 2070, G - 50, 54)], 'vasija-de-la-gruta'),
      box('wood', 2200, G, 44),
    ]),
    enemies: [foe('turtle', 1490, G), foe('thief', 1640, cabin.top), foe('jumper', 1800, G)],
    structures: [
      { tag: 'barriles-de-ron', name: 'Los barriles de ron' },
      { tag: 'baul-del-camarote', name: 'El baúl del camarote' },
      { tag: 'vasija-de-la-gruta', name: 'La vasija de la gruta' },
    ],
    challenge: {
      type: 'treasure',
      chests: [
        { x: 1350, y: G - 40, hiddenBehind: 'barriles-de-ron', coins: 15 },
        { x: 1640, y: G - 40, hiddenBehind: 'baul-del-camarote', coins: 20 },
        { x: 2070, y: G - 90, hiddenBehind: 'vasija-de-la-gruta', gold: true, coins: 40 },
      ],
    },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 6-S2 · SUPERVIVENCIA. Cuatro oleadas (la primera es el propio nivel), 3 vidas. Mecánica especial: el
// TIMÓN GIGANTE (plataforma giratoria) gira delante durante todo el nivel.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const wheel = rotor(1330, 470, { w: 220, speed: 0.6 });
  const h1 = frame('wood', 1560, G, 130, 90);
  const h2 = frame('stone', 1900, G, 150, 100, { beamM: 'wood' });
  const wave2 = (() => {
    const t = tower('wood', 1640, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
    const s = stack('glass', 1990, G, 2);
    return { blocks: [...t.blocks, ...s.blocks], enemies: [...t.enemies, foe('turtle', 1470, G), foe('basic', 1990, s.top)] };
  })();
  const wave3 = (() => {
    const p = pyramid('wood', 1520, G, 3);
    const f = frame('stone', 1900, G, 170, 110, { pw: 26, beamM: 'wood' });
    return { blocks: [...p.blocks, ...f.blocks, box('tnt', 2040, G, 44)], enemies: [foe('basic', 1520, p.top), foe('jumper', 1720, G), foe('helmet', 1900, G), foe('bucket', 1900, f.top)] };
  })();
  const wave4 = (() => {
    const t1 = tower('stone', 1520, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['bucket', 'basic'] });
    const t2 = tower('wood', 1940, 2, { span: 140, h: 95, enemies: ['helmet', 'thief'] });
    return { blocks: [...t1.blocks, ...t2.blocks, box('tnt', 1730, G, 44)], enemies: [...t1.enemies, ...t2.enemies] };
  })();
  return {
    id: '6-S2',
    world: 6,
    kind: 'secret',
    secretType: 'survival',
    name: 'El abordaje pirata',
    description: '¡Al abordaje! Los piratas gremlin llegan en oleadas a la cala. Aguanta las cuatro.',
    hint: 'En el archipiélago de torres (6-6) aparece un gólem con candado: véncelo con el pájaro que pide. También vale encadenar 7 aciertos seguidos en un mismo nivel.',
    unlock: { any: [{ type: 'encounter', encounterId: 'runelock' }, { type: 'streak', n: 7 }] },
    rewards: { coins: 110, gems: 5, hints: 1 },
    scenery: { preset: 's6_cove', ambient: [{ type: 'rain', density: 0.7 }, { type: 'fog', alpha: 0.35, tint: 0xa0c0d0, speed: 12 }], light: { color: 0x1a2a4a, alpha: 0.2 } },
    birds: ['red', 'yellow', 'blue'],
    tables: [7, 8, 9, 11, 12],
    objective: { type: 'enemies', text: '¡Supervivencia! Supera las 4 oleadas de piratas. Cuela el pájaro por el timón gigante. Tienes 3 vidas' },
    starThresholds: [50000, 100000, 140000],
    archetype: 'supervivencia-con-timon-giratorio',
    ...merge(wheel, [...h1.blocks, ...h2.blocks]),
    enemies: [foe('basic', 1560, G), foe('thief', 1730, G), foe('basic', 1900, h2.top)],
    challenge: { type: 'survival', waves: [wave2, wave3, wave4], lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'black'] },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 6-S3 · DESAFÍO de UNA TABLA CONCRETA (la del 12) con tres oleadas. Mecánica especial: la BURBUJA DE
// MAREA, una gran zona de poca gravedad donde los pájaros flotan y todo cae despacio.
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const a = tower('wood', 1500, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
  const b = frame('glass', 1820, G, 140, 100);
  const wave2 = (() => {
    const f = frame('wood', 1560, G, 150, 100);
    const s = stack('glass', 1900, G, 2);
    return { blocks: [...f.blocks, ...s.blocks, box('tnt', 1740, G, 44)], enemies: [foe('helmet', 1560, G), foe('basic', 1560, f.top), foe('basic', 1900, s.top)] };
  })();
  const wave3 = (() => {
    const t = tower('stone', 1680, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['bucket', 'basic'] });
    return { blocks: [...t.blocks, box('tnt', 1830, G, 44)], enemies: [...t.enemies, foe('turtle', 1480, G), foe('helmet', 1960, G)] };
  })();
  return {
    id: '6-S3',
    world: 6,
    kind: 'secret',
    secretType: 'challenge',
    name: 'La prueba del doce',
    description: 'Cuando sube la marea, la cala se llena de una burbuja mágica: dentro todo flota. ¡Y solo vale la tabla del 12!',
    hint: 'Consigue 3 estrellas en los niveles 6-1, 6-2 y 6-3… o llega a 65.000 puntos en la ciudadela de los campeones (6-9).',
    unlock: { any: [{ type: 'stars3', levels: ['6-1', '6-2', '6-3'] }, { type: 'score', levelId: '6-9', min: 65000 }] },
    rewards: { coins: 100, gems: 4, hints: 1 },
    scenery: { preset: 's6_cove', ambient: [{ type: 'bubbles', density: 1.6, tints: [0xc0fff0, 0xffffff] }, { type: 'glints', density: 0.9, top: 420 }], light: { color: 0x0a3a5a, alpha: 0.16 } },
    birds: ['red', 'yellow', 'blue', 'red', 'yellow'], // QA 3.0: un pájaro más (la burbuja ya no derriba nada sola)
    tables: [12],
    objective: { type: 'enemies', text: '¡Solo la tabla del 12! Supera las 3 oleadas. Dentro de la burbuja de marea los pájaros flotan: apunta más bajo' },
    starThresholds: [40000, 70000, 90000],
    archetype: 'tabla-del-12-en-burbuja-de-marea',
    ...merge(a, gravityField(1750, 440, 800, 660, 0.4, { color: 0x80deea }), [...b.blocks]),
    enemies: [...a.enemies, foe('helmet', 1820, G)],
    challenge: { type: 'tables', table: 12, waves: [wave2, wave3], birdsPerWave: ['red', 'yellow'] },
  };
})();

export default [s1, s2, s3];
