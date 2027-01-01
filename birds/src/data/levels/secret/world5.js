// NIVELES SECRETOS del MUNDO 5 — Volcán de los Números (agente levels-56). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: la forja de dentro del volcán (bg_s_5), con un ambiente distinto en cada nivel.
//
//   5-S1  LEGENDARIO  «La forja del volcán»     gremlins un 50 % más duros, la pala de la forja girando
//                     delante y el martillo pilón colgado de una cuerda sobre el jefe. Se descubre con 3
//                     fragmentos del Sello del Fénix (o superando los otros dos secretos del volcán).
//   5-S2  OCULTO      «La galería del minero»   se entra por el camino alternativo de 5-8 (detrás de los
//                     tablones viejos). El ascensor de la mina cuelga de dos cuerdas justo encima del pozo.
//   5-S3  DESAFÍO     «La erupción»             contrarreloj: el volcán lanza meteoritos mientras corre el
//                     tiempo. Se descubre rompiendo la vagoneta vieja de 5-2 (estructura secundaria) o
//                     superando 5-3 y 5-4 sin ningún fallo.

import { G, box, foe, frame, seat } from '../helpers.js';
import { tower, rotor, hangingPlatform, wreckingBall, pitBunker, merge } from '../prefabs.js';
import { getScenario } from '../../scenery.js';

// escenario sin el decorado de primer plano (taparía lo que hay bajo el suelo en los niveles con pozo)
const noFront = (id, extra = {}) => ({ preset: id, layers: ((getScenario(id) || {}).layers || []).filter((l) => l.depth !== 'front'), ...extra });

// ---------------------------------------------------------------------------------------------------
// 5-S1 · LEGENDARIO. Mecánicas especiales: la PALA GIRATORIA de la forja (hay que colar el pájaro) y el
// MARTILLO PILÓN, una roca colgada de una cuerda sobre el jefe acorazado: cortarla lo aplasta.
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const blade = rotor(1380, G - 300, { w: 230, speed: 0.75 });
  const base = frame('stone', 1760, G, 260, 110, { pw: 28, bh: 24 });
  const mid = frame('stone', 1760, base.top, 150, 90, { pw: 24, beamM: 'wood' });
  const boss = seat('armored', 1760, mid.top, 'stone');
  const hammer = wreckingBall(1760, 320, { s: 80, tag: 'martillo-pilon' });
  const hutR = frame('wood', 2080, G, 140, 100);
  const watch = seat('basic', 2080, hutR.top, 'wood');
  return {
    id: '5-S1',
    world: 5,
    kind: 'secret',
    secretType: 'legendary',
    name: 'La forja del volcán',
    description: 'En el corazón del volcán, los gremlins más duros forjan sus armaduras. Solo los mejores lo logran.',
    hint: 'Reúne 3 fragmentos del Sello del Fénix… o supera los otros dos niveles secretos del volcán.',
    unlock: { any: [{ type: 'fragments', n: 3 }, { all: [{ type: 'secretDone', secretId: '5-S2' }, { type: 'secretDone', secretId: '5-S3' }] }] },
    rewards: { coins: 200, gems: 8, fragments: 1, legendaryChests: 1 },
    scenery: { preset: 's5_forge', light: { color: 0x4a1408, alpha: 0.14 } },
    birds: ['red', 'black', 'yellow', 'red', 'black', 'yellow', 'green'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: 'Nivel legendario: esquiva la pala de la forja, corta la cuerda del martillo pilón y vence a los 6 gremlins acorazados' },
    starThresholds: [28000, 50000, 66000],
    archetype: 'forja-legendaria-con-pala-y-martillo',
    ...merge(blade, hammer, [...base.blocks, ...mid.blocks, ...boss.blocks, ...hutR.blocks, ...watch.blocks, box('tnt', 1695, G, 44)]),
    enemies: [foe('crystalgolem', 1530, G), foe('helmet', 1800, G), foe('bucket', 1760, base.top), boss.enemy, foe('bucket', 2080, G), watch.enemy],
    challenge: { type: 'legendary', hpScale: 1.5 },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 5-S2 · OCULTO. Mecánica especial: el ASCENSOR DE LA MINA cuelga de dos cuerdas justo encima del pozo
// (búnker bajo el suelo): si cortas una cuerda, la jaula cae y revienta la tapa. Topo y robot perforador.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const cage = hangingPlatform(1480, 520, 240, { enemies: ['basic', 'bucket'], tag: 'jaula-del-ascensor' });
  const pit = pitBunker(1480, { width: 220, depth: 92, enemies: ['helmet'], lidM: 'wood', tag: 'tapa-del-pozo' });
  const shed = frame('wood', 2110, G, 130, 90);
  return {
    id: '5-S2',
    world: 5,
    kind: 'secret',
    secretType: 'hidden',
    name: 'La galería del minero',
    description: 'Detrás de los tablones viejos hay una galería olvidada, con su ascensor colgando sobre el pozo.',
    hint: 'En el laberinto de lava (5-8), al fondo, hay unos tablones viejos. Rómpelos y lanza otro pájaro a lo que aparezca.',
    unlock: { type: 'path', levelId: '5-8', entranceId: 'galeria' },
    rewards: { coins: 80, gems: 3, fragments: 1 },
    scenery: noFront('s5_forge', { ambient: [{ type: 'dust', density: 1.1, tints: [0xffd89a, 0xffb060] }, { type: 'glints', density: 0.8, top: 300 }], light: { color: 0x2a1a10, alpha: 0.16 }, glows: [] }),
    birds: ['red', 'yellow', 'black', 'blue', 'red', 'green'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: 'Corta las cuerdas del ascensor para que caiga sobre el pozo y derriba a los 6 gremlins de la galería' },
    starThresholds: [22000, 48000, 70000],
    archetype: 'galeria-con-ascensor-colgado',
    ...merge(cage, pit, [...shed.blocks, box('tnt', 2210, G, 44)]),
    enemies: [...cage.enemies, ...pit.enemies, { ...foe('mole', 1720, G), behavior: { id: 'burrower', holes: [1720, 1960] } }, foe('drillbot', 1850, G), foe('basic', 2110, G)],
  };
})();

// ---------------------------------------------------------------------------------------------------
// 5-S3 · DESAFÍO contrarreloj. Mecánica especial: la ERUPCIÓN. Tras el 2.º y el 4.º disparo cae una
// lluvia de meteoritos (avisada) que rompe parte del escenario. Los segundos que sobran dan puntos.
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const t1 = tower('stone', 1420, 2, { span: 130, h: 90, pw: 24, mats: ['stone', 'wood'], enemies: ['basic', 'bucket'] });
  const t2 = frame('stone', 1720, G, 150, 100, { pw: 24, beamM: 'wood' });
  const t3 = tower('wood', 2020, 2, { span: 130, h: 90, enemies: ['bucket', 'basic'] });
  return {
    id: '5-S3',
    world: 5,
    kind: 'secret',
    secretType: 'challenge',
    name: 'La erupción',
    description: '¡El volcán va a estallar! Derriba a los gremlins antes de que la lava lo cubra todo.',
    hint: 'En la entrada de la cueva de magma (5-2) hay una vagoneta vieja: rómpela. También vale superar 5-3 y 5-4 sin fallar ninguna multiplicación.',
    unlock: { any: [{ type: 'structure', levelId: '5-2', tag: 'vagoneta-vieja' }, { type: 'noErrors', levels: ['5-3', '5-4'] }] },
    rewards: { coins: 100, gems: 4, hints: 1 },
    scenery: { preset: 's5_forge', ambient: [{ type: 'embers', density: 2.2 }, { type: 'rays', alpha: 0.18, count: 3, tint: 0xff8a3a }], light: { color: 0x6a1808, alpha: 0.2 } },
    birds: ['red', 'yellow', 'black', 'blue', 'green', 'red'],
    tables: [6, 7, 8, 9, 10],
    objective: { type: 'enemies', text: '¡Contrarreloj! El volcán lanza meteoritos. Derriba a los 6 gremlins antes de que se acabe el tiempo' },
    starThresholds: [30000, 62000, 86000],
    archetype: 'contrarreloj-con-erupcion',
    blocks: [...t1.blocks, ...t2.blocks, ...t3.blocks, box('tnt', 1870, G, 44)],
    enemies: [...t1.enemies, foe('helmet', 1720, G), foe('babydragon', 1720, t2.top), ...t3.enemies],
    events: [{ type: 'meteors', when: { afterShots: 2 }, count: 2 }, { type: 'meteors', when: { afterShots: 4 }, count: 2 }],
    challenge: { type: 'time', timeLimit: 150 },
  };
})();

export default [s1, s2, s3];
