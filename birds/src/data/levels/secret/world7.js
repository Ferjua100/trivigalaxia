// NIVELES SECRETOS del MUNDO 7 — El Reino de las Sombras (agente levels-78). Contrato: docs/V3_SPEC.md §3.
// Escenario exclusivo: la biblioteca encantada (bg_s_7), con un ambiente distinto en cada nivel.
//
//   7-S1  OCULTO         «La biblioteca prohibida»   una estantería indestructible (con repisa) parte la sala: los
//                        libros-portal llevan al pájaro al otro lado. Se descubre por el CAMINO ALTERNATIVO de
//                        7-6: rompe el montón de huesos y toca la cripta con otro pájaro.
//   7-S2  TESORO         «El tesoro de los libros»   3 cofres dentro de urnas de cristal: una en el atril, otra
//                        en un estante COLGADO de cuerdas y otra en el altar, tras unos libros y bajo una estantería encantada.
//                        Se descubre al hacer estallar el caldero del brujo de 7-10 (estructura secundaria).
//   7-S3  SUPERVIVENCIA  «La noche fantasma»         4 oleadas de sombras tras un cristal que aparece y
//                        desaparece. Se descubre superando 7-7 y 7-9 SIN FALLOS (o con una racha de 7 aciertos).

import { G, box, foe, frame, stack, pyramid } from '../helpers.js';
import { tower, hangingPlatform, merge } from '../prefabs.js';
import { fin } from '../world7.js';

const vanish = (x, y, w, h, phase = 0) => ({ m: 'stone', x, y, w, h, static: true, invulnerable: true, tag: 'w7_vanish', texture: 'fx_w7_platform', phase });
const tag = (list, t) => (list.blocks || list).map((b) => ({ ...b, tag: t }));

// ---------------------------------------------------------------------------------------------------
// 7-S1 · OCULTO. Mecánica especial: LIBROS-PORTAL. La gran estantería de metal no se rompe; el portal
// morado de la entrada lleva al pájaro detrás de ella, bajo la repisa, con la misma velocidad.
// ---------------------------------------------------------------------------------------------------
const s1 = (() => {
  const pre = frame('wood', 1330, G, 130, 100);
  const tw = tower('wood', 1810, 2, { span: 150, h: [100, 90], enemies: ['warlock', 'basic'] });
  const hut = frame('stone', 2090, G, 140, 100);
  return fin({
    id: '7-S1',
    world: 7,
    kind: 'secret',
    secretType: 'hidden',
    name: 'La biblioteca prohibida',
    description: 'Bajo el cementerio hay una biblioteca que nadie visita… salvo los fantasmas que no paran de copiarse.',
    hint: 'En el cementerio mágico (7-6) hay un montón de huesos al fondo. Rómpelo y toca con otro pájaro lo que aparece.',
    unlock: { type: 'path', levelId: '7-6', entranceId: 'cripta' },
    rewards: { coins: 90, gems: 3, fragments: 1 },
    scenery: 's7_library',
    archetype: 'biblioteca-partida-con-portales',
    birds: ['red', 'yellow', 'blue', 'red', 'black', 'red', 'yellow'],
    tables: [7, 8],
    starThresholds: [20000, 40000, 52000],
    objective: { type: 'enemies', text: 'La estantería de metal no se rompe: ¡lanza el pájaro por el libro-portal y saldrá al otro lado! El fantasma de verdad suelta chispitas.' },
    mechanics: [
      { type: 'shadowAmbience', theme: 'palace', props: false, motes: 8 },
      { type: 'teleportBlock', radius: 46, pairs: [{ a: { x: 1040, y: 520 }, b: { x: 1660, y: 705 } }] },
    ],
    blocks: [
      ...pre.blocks,
      // la gran estantería (pared y repisa de metal, indestructibles): solo se pasa por el libro-portal
      { m: 'metal', x: 1560, y: G - 210, w: 40, h: 420, static: true, invulnerable: true },
      { m: 'metal', x: 1750, y: G - 405, w: 340, h: 30, static: true, invulnerable: true },
      ...tw.blocks,
      ...hut.blocks,
    ],
    enemies: [foe('basic', 1330, G), ...tw.enemies, foe('bucket', 2090, G), { type: 'dupghost', x: 1810, y: 270 }],
  });
})();

// ---------------------------------------------------------------------------------------------------
// 7-S2 · TESORO. Se gana al encontrar los 3 cofres (queden o no enemigos). Mecánica especial: la urna del
// centro está en un ESTANTE COLGADO de cuerdas (córtalas y la urna se rompe al caer) y sobre la urna del
// fondo levita una ESTANTERÍA ENCANTADA: un buen golpe rompe el hechizo y cae pesada.
// ---------------------------------------------------------------------------------------------------
const s2 = (() => {
  const shelf = hangingPlatform(1670, 440, 200, { tag: 'estante-colgado' });
  const altar = frame('stone', 2060, G, 180, 110, { pw: 26 });
  const decoy = stack('wood', 1500, G, 2);
  return {
    id: '7-S2',
    world: 7,
    kind: 'secret',
    secretType: 'treasure',
    name: 'El tesoro de los libros',
    description: 'El brujo escondía sus monedas en urnas de cristal, entre libros que flotan. ¡Encuentra los tres cofres!',
    hint: 'El caldero del brujo de las sombras (7-10) parece una caja de madera, pero echa chispas. Suelta primero las rocas con el botón rojo y hazlo estallar con un tiro alto.',
    unlock: { type: 'structure', levelId: '7-10', tag: 'caldero-del-brujo' },
    rewards: { coins: 120, gems: 4, hints: 1 },
    bg: 'bg_s_7',
    scenery: {
      preset: 's7_library',
      ambient: [{ type: 'glints', density: 1, top: 460 }, { type: 'dust', density: 0.8 }],
      light: { color: 0x40300a, alpha: 0.12 },
    },
    archetype: 'tesoro-en-urnas-colgadas-y-encantadas',
    birds: ['red', 'blue', 'yellow', 'red', 'black', 'red'],
    tables: [6, 9],
    objective: { type: 'treasure', text: 'Rompe las 3 urnas de cristal y encuentra los cofres. ¡Una cuelga de cuerdas y otra está en el altar, detrás de los libros!' },
    starThresholds: [14000, 28000, 40000],
    ...merge(shelf, [
      ...tag(stack('glass', 1340, G, 2, 46), 'urna-del-atril'),
      ...decoy.blocks,
      ...tag([box('glass', 1670, shelf.top, 56)], 'urna-colgada'),
      ...altar.blocks,
      box('wood', 2000, altar.top, 44),
      box('wood', 2000, altar.top - 44, 44),
      ...tag([box('glass', 2078, altar.top, 56)], 'urna-del-altar'),
      { m: 'stone', x: 2078, y: 480, w: 150, h: 34, tag: 'w7_enchanted', move: { type: 'linear', dy: -16, period: 2600 } },
    ]),
    enemies: [foe('basic', 1500, decoy.top), foe('skeleton', 2060, G), { type: 'ghost', x: 1860, y: 620 }],
    mechanics: [...shelf.mechanics, { type: 'shadowAmbience', theme: 'palace', props: false, motes: 6 }, { type: 'enchantedBlock' }],
    structures: [
      { tag: 'urna-del-atril', name: 'La urna del atril' },
      { tag: 'urna-colgada', name: 'La urna colgada' },
      { tag: 'urna-del-altar', name: 'La urna del altar' },
    ],
    challenge: {
      type: 'treasure',
      chests: [
        { x: 1340, y: G - 40, hiddenBehind: 'urna-del-atril', coins: 15 },
        { x: 1670, y: shelf.top - 40, hiddenBehind: 'urna-colgada', coins: 20 },
        { x: 2078, y: altar.top - 40, hiddenBehind: 'urna-del-altar', gold: true, coins: 35, drop: false },
      ],
    },
  };
})();

// ---------------------------------------------------------------------------------------------------
// 7-S3 · SUPERVIVENCIA. Cuatro oleadas (la primera es el propio nivel); con cada una llegan pájaros de
// refuerzo. Tres vidas. Mecánica especial: el cristal de sombra de la entrada aparece y desaparece.
// ---------------------------------------------------------------------------------------------------
const s3 = (() => {
  const h1 = frame('wood', 1520, G, 130, 90);
  const h2 = frame('stone', 1860, G, 150, 100, { beamM: 'wood' });
  const wave2 = (() => {
    const t = tower('wood', 1640, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
    const s = stack('glass', 1990, G, 2);
    return { blocks: [...t.blocks, ...s.blocks], enemies: [...t.enemies, foe('skeleton', 1450, G), foe('basic', 1990, s.top)] };
  })();
  const wave3 = (() => {
    const p = pyramid('wood', 1500, G, 3);
    const f = frame('stone', 1880, G, 170, 110, { pw: 26, beamM: 'wood' });
    return { blocks: [...p.blocks, ...f.blocks, box('tnt', 2020, G, 44)], enemies: [foe('basic', 1500, p.top), foe('warlock', 1880, G), foe('bucket', 1880, f.top), { type: 'ghost', x: 1700, y: 520 }] };
  })();
  const wave4 = (() => {
    const t1 = tower('stone', 1500, 2, { span: 140, h: 95, mats: ['stone', 'wood'], enemies: ['bucket', 'basic'] });
    const t2 = tower('wood', 1930, 2, { span: 140, h: 95, enemies: ['helmet', 'skeleton'] });
    return { blocks: [...t1.blocks, ...t2.blocks, box('tnt', 1715, G, 44)], enemies: [...t1.enemies, ...t2.enemies, foe('darkknight', 2150, G)] };
  })();
  return {
    id: '7-S3',
    world: 7,
    kind: 'secret',
    secretType: 'survival',
    name: 'La noche fantasma',
    description: 'A medianoche, las sombras de la biblioteca salen de los libros… ¡en cuatro oleadas!',
    hint: 'Supera los dos niveles especiales del reino, Linternas en la noche (7-7) y Portales de la torre (7-9), sin fallar ninguna multiplicación.',
    unlock: { any: [{ type: 'noErrors', levels: ['7-7', '7-9'] }, { type: 'streak', n: 7 }] },
    rewards: { coins: 130, gems: 5, hints: 1 },
    bg: 'bg_s_7',
    scenery: {
      preset: 's7_library',
      ambient: [{ type: 'fog', alpha: 0.4, tint: 0xb8a0e8, speed: 9 }, { type: 'fireflies', density: 0.8, tint: 0xc8a8ff }],
      light: { color: 0x140a30, alpha: 0.2 },
    },
    archetype: 'supervivencia-con-cristal-de-sombra',
    birds: ['red', 'yellow', 'blue'],
    tables: [6, 7, 8, 9],
    objective: { type: 'enemies', text: '¡Supervivencia! Supera las 4 oleadas de sombras. Dispara cuando el cristal de la entrada no esté. Tienes 3 vidas' },
    starThresholds: [40000, 80000, 115000],
    blocks: [vanish(1290, G - 110, 28, 220, 0), ...h1.blocks, ...h2.blocks],
    enemies: [foe('basic', 1520, G), foe('skeleton', 1860, G), foe('basic', 1860, h2.top)],
    mechanics: [{ type: 'shadowAmbience', theme: 'palace', props: false, motes: 8 }, { type: 'vanishingPlatform', on: 3000, off: 2800 }],
    challenge: { type: 'survival', waves: [wave2, wave3, wave4], lives: 3, birdsPerWave: ['red', 'yellow'], refillBirds: ['red', 'red', 'black'] },
  };
})();

export default [s1, s2, s3];
