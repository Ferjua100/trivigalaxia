// NIVELES SECRETOS del MUNDO 2 — Desierto Matemático (dueño: agente levels-12).
// Esquema en data/levels/secret/world1.js; contrato en docs/V3_SPEC.md §3. Fondo exclusivo: 'bg_s_2'
// (la cámara del tesoro de la pirámide), con un ambiente distinto en cada nivel.
//   2-S1 (C, tesoro)      «La cámara del tesoro»   ← romper las vasijas del 2-2 o la calculadora antigua del 2-3
//   2-S2 (B, desafío)     «El reloj de arena» (contrarreloj, tabla del 5) ← vencer a un enemigo especial
//                         (el gremlin emboscado de la tinaja del 2-6, o el gremlin dorado)
//   2-S3 (E, legendario)  «El sarcófago del faraón» ← objeto oculto: la reliquia de la almena del 2-8
import { G, box, foe, stack, frame } from '../helpers.js';
import { tower, fortress, rotor, shieldDome, merge } from '../prefabs.js';
import { treasureTemplate } from './templates.js';

// 2-S1: diseño de la plantilla del agente secrets (tres cofres dentro de vasijas de cristal), con el
// ambiente de la cámara: polvo dorado, destellos y antorchas.
const s1 = treasureTemplate({
  template: false,
  starThresholds: [16000, 30000, 44000],
  scenery: { preset: 's2_pyramid', light: { color: 0x3a2a10, alpha: 0.14 } },
});

// ---------------------------------------------------------------------------------------------------
// 2-S2 (B, DESAFÍO: CONTRARRELOJ con la tabla del 5) «El reloj de arena». Las aspas de un molino
// de arena giran delante de las casetas: hay que colar el pájaro entre ellas antes de que se acabe el
// tiempo. Enemigos: explorador, saltarín y gremlins con cubo.
// ---------------------------------------------------------------------------------------------------
const A2 = frame('wood', 1570, G, 130, 90); // caseta (top 688)
const B2 = tower('wood', 1920, 2, { span: 130, h: 90, enemies: ['basic', 'bucket'] });
const C2 = stack('glass', 2140, G, 2, 46); // vasijas (top 708)

const s2 = {
  id: '2-S2',
  world: 2,
  kind: 'secret',
  secretType: 'challenge',
  name: 'El reloj de arena',
  description: 'El reloj de arena ya está corriendo: ¡derriba a los gremlins del molino antes de que caiga el último grano!',
  hint: 'En el templo de las trampas (2-6) hay una tinaja agrietada: rómpela y vence al gremlin que salga. También vale vencer al gremlin dorado.',
  unlock: { any: [{ type: 'encounter', encounterId: 'ambusher' }, { type: 'encounter', encounterId: 'golden' }] },
  rewards: { coins: 90, gems: 4, hints: 1 },
  bg: 'bg_s_2',
  birds: ['red', 'blue', 'yellow', 'red', 'blue', 'red'],
  tables: [5],
  objective: { type: 'enemies', text: '¡Contrarreloj con la tabla del 5! Cuela los pájaros entre las aspas y derriba a los 5 gremlins' },
  starThresholds: [24000, 42000, 56000],
  archetype: 'contrarreloj-con-molino',
  ...merge(rotor(1340, 500, { w: 230, speed: 0.7 }), B2, [...A2.blocks, ...C2.blocks]),
  enemies: [foe('scout', 1570, G), foe('jumper', 1745, G), ...B2.enemies, foe('basic', 2140, C2.top)],
  challenge: { type: 'time', timeLimit: 150, table: 5 },
  scenery: { preset: 's2_pyramid', ambient: [{ type: 'sand', density: 0.8 }, { type: 'dust', density: 0.8 }], backdrop: { color: 0xfff0c8, alpha: 0.28 }, light: { color: 0x40300a, alpha: 0.06 } },
};

// ---------------------------------------------------------------------------------------------------
// 2-S3 (E, LEGENDARIO) «El sarcófago del faraón». La fortaleza está bajo una cúpula de energía: primero
// hay que romper el generador (detrás de un murete), y los guardianes aguantan un 50 % más. Recompensa
// exclusiva: un cofre legendario y un fragmento del Sello del Fénix.
// ---------------------------------------------------------------------------------------------------
const F3 = fortress('stone', 1820, { cols: 3, floors: 2, cell: 126, h: 96, mats: ['stone', 'wood'], enemies: [['bucket', 'helmet', 'bucket'], ['basic', 'basic']] }); // top 564
const D3 = shieldDome(1820, { radius: 290, id: 'sarcofago' }); // generador fuera, en x = 1460
const W3 = stack('stone', 1370, G, 2); // murete delante del generador

const s3 = {
  id: '2-S3',
  world: 2,
  kind: 'secret',
  secretType: 'legendary',
  name: 'El sarcófago del faraón',
  description: 'La cámara más profunda de la pirámide, protegida por una cúpula de energía. Solo los mejores exploradores la superan.',
  hint: 'En lo alto de la gran muralla (2-8) hay una almena de cristal. Rómpela con un pájaro y recoge la reliquia que esconde.',
  unlock: { type: 'object', objectId: '2-8:reliquia' },
  rewards: { coins: 200, gems: 8, fragments: 1, legendaryChests: 1 },
  bg: 'bg_s_2',
  birds: ['red', 'blue', 'yellow', 'red', 'blue', 'yellow', 'red'],
  tables: [4, 5],
  objective: { type: 'enemies', text: 'Nivel legendario: rompe el generador para apagar la cúpula y vence a los 6 guardianes del faraón' },
  starThresholds: [30000, 50000, 66000],
  archetype: 'fortaleza-legendaria-bajo-cúpula',
  ...merge(F3, D3, [...W3.blocks, box('tnt', 1820, F3.top, 44)]),
  enemies: [...F3.enemies, foe('turtle', 2180, G)],
  challenge: { type: 'legendary', hpScale: 1.5 },
  scenery: {
    preset: 's2_pyramid',
    ambient: [{ type: 'embers', density: 0.9, tints: [0xff8040, 0xffc060] }, { type: 'motes', density: 0.5 }],
    backdrop: { color: 0xd06048, alpha: 0.72, blend: 'multiply' },
    light: { color: 0x4a1408, alpha: 0.1 },
  },
};

export default [s1, s2, s3];
