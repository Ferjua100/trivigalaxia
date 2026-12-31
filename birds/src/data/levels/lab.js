// LABORATORIO DE MECÁNICAS 3.0 (agente "mechanics"): un nivel de PRUEBAS por mecánica / prefab.
// NO forma parte de la campaña ni de los secretos: no se importa desde data/levels/index.js.
// Se juega solo desde QA:
//   const { LAB_LEVELS } = await import('/src/data/levels/lab.js');
//   __MB.goto('Game', { worldId: 1, levelIndex: 0, customLevel: LAB_LEVELS['lab-suspended'] });
// (MechanismsSystem sustituye el nivel cargado por `customLevel` y lo juega en modo 'lab': no guarda progreso.)
// Sirven también de EJEMPLO de uso de cada pieza para los diseñadores de niveles (docs/V3_SPEC.md §10-11).
// Pruebas automáticas: scratchpad/x3/mechanics/t_*.js (estabilidad 5 s + tiros reales).

import { G, T, foe, beam, post, box, checkLevel } from './helpers.js';
import {
  tower, fortress, platform, hut, wall, coreCell, merge, tallTower, hangingPlatform, wreckingBall, pitBunker, platforms, movingObstacle,
  shieldDome, cores, gloveTrap, boulderTrap, hiddenTnt, gate, drawbridge, rotor, gravityField, collapsing, protectorLink, secretDoor, phase, bunker,
} from './prefabs.js';

const base = (id, name, world, text) => ({
  id: `LAB-${id}`,
  labId: `lab-${id}`,
  name,
  world,
  birds: ['red', 'red', 'red', 'red', 'red'],
  tables: [2, 5],
  objective: { type: 'destroyAll', text },
  starThresholds: [5000, 20000, 40000],
});

const list = [];

// 1 ─ FORTALEZA VERTICAL de varios pisos (fortress + tower)
list.push({
  ...base('vertical', 'Fortaleza vertical', 1, '¡Derriba la fortaleza de tres pisos!'),
  archetype: 'fortaleza-vertical',
  ...merge(
    fortress('wood', 1480, { cols: 3, floors: 3, cell: 120, h: 96, mats: ['stone', 'wood', 'wood'], enemies: [['basic', null, 'basic'], [null, 'bucket'], ['basic']] }),
    tower('wood', 1960, 4, { span: 136, enemies: ['basic', null, 'basic', null], roof: 'basic' }),
  ),
});

// 2 ─ TORRES MUY ALTAS (tallTower): precisión
list.push({
  ...base('tall', 'Torres muy altas', 2, '¡Apunta bien a las torres más altas!'),
  archetype: 'torre-alta',
  ...merge(tallTower('wood', 1380, 5, { enemies: [null, 'basic', null, 'basic', null], roof: 'basic' }), tallTower('wood', 1900, 6, { h: 84, enemies: ['basic', null, null, 'bucket', null, null], roof: 'basic' })),
});

// 3 ─ ESTRUCTURAS SUSPENDIDAS (hangingPlatform + wreckingBall): cuerdas que se cortan
list.push({
  ...base('suspended', 'Colgados de un hilo', 4, '¡Corta las cuerdas con tus pájaros!'),
  archetype: 'suspendida',
  ...merge(
    hangingPlatform(1400, 520, 220, { enemies: ['basic', 'basic'], tag: 'colgada-a' }),
    hangingPlatform(1750, 420, 180, { enemies: ['bucket'], tag: 'colgada-b', splay: 30 }),
    wreckingBall(2050, 360, { s: 84, tag: 'bola' }),
    tower('glass', 2050, 1, { span: 140, enemies: ['basic'] }),
  ),
});

// 4 ─ FORTALEZA SUBTERRÁNEA (pitBunker): foso bajo el suelo con tapa
list.push({
  ...base('underground', 'El búnker enterrado', 5, '¡Rompe la tapa del búnker!'),
  archetype: 'subterránea',
  birds: ['red', 'black', 'red', 'red', 'red'],
  ...merge(
    pitBunker(1420, { width: 240, depth: 92, enemies: ['basic', 'basic'], lidM: 'wood', tag: 'tapa-a' }),
    pitBunker(1850, { width: 200, depth: 92, enemies: ['bucket'], lidM: 'stone', tag: 'tapa-b' }),
    tower('wood', 1850, 1, { base: G - T, enemies: ['basic'] }),
    pitBunker(2140, { width: 150, depth: 80, lid: false, enemies: ['basic'] }),
  ),
});

// 5 ─ VARIAS PLATAFORMAS (platforms): enemigos en zonas separadas
{
  const pf = platforms([
    [1300, 620, 200],
    [1620, 470, 200],
    [1940, 600, 220],
    [2140, 380, 160],
  ]);
  list.push({
    ...base('platforms', 'Plataformas en el aire', 4, '¡Un gremlin en cada plataforma!'),
    archetype: 'plataformas',
    blocks: [...pf.blocks, post('wood', 1894, pf.slots[2].base, 64), post('wood', 1986, pf.slots[2].base, 64), beam('wood', 1940, pf.slots[2].base - 64, 114)],
    enemies: [foe('basic', 1300, pf.slots[0].base), foe('bucket', 1620, pf.slots[1].base), foe('basic', 1940, pf.slots[2].base), foe('basic', 2140, pf.slots[3].base), foe('basic', 1500, G)],
  });
}

// 6 ─ ESCUDOS (shieldDome): generador fuera (se rompe) y generador dentro (se apaga con aciertos)
list.push({
  ...base('shield', 'La cúpula de energía', 6, '¡Apaga los escudos!'),
  archetype: 'escudo',
  birds: ['red', 'red', 'red', 'red', 'red', 'red'],
  ...merge(
    tower('wood', 1500, 2, { enemies: ['basic', 'basic'] }),
    shieldDome(1500, { radius: 265, id: 'fuera' }),
    hut('wood', 2000, { enemy: 'bucket' }),
    shieldDome(2000, { radius: 170, inside: true, correct: 2, id: 'dentro' }),
  ),
});
// el generador de dentro se pone a un lado de la cabaña (no encima)
list[list.length - 1].mechanics[1].x = 2110;

// 7 ─ TRAMPAS (gloveTrap, boulderTrap, hiddenTnt)
list.push({
  ...base('traps', 'La casa de las trampas', 5, '¡Usa las trampas a tu favor!'),
  archetype: 'trampas',
  ...merge(
    gloveTrap(1250, G, { dir: -55, power: 18 }),
    boulderTrap(1650, 430, { n: 2, s: 60, plate: { x: 1480, y: G - 12 }, tag: 'rocas' }),
    tower('wood', 1650, 1, { enemies: ['basic'], span: 150 }),
    hiddenTnt(1930, G, { tag: 'tnt-oculto' }),
    [box('wood', 1974, G), box('wood', 2018, G), box('wood', 1952, G - 44), box('wood', 1996, G - 44)],
    { blocks: [], enemies: [foe('basic', 1974, G - 88), foe('bucket', 2100, G)] },
  ),
});

// 8 ─ CAMINOS ALTERNATIVOS: puerta secreta que esconde una entrada + compuerta trasera que abre un acierto
{
  const fort = fortress('stone', 1560, { cols: 2, floors: 1, cell: 150, h: 110, enemies: [['basic', 'basic']] });
  const back = gate('stone', 1736, G, 132, { tag: 'trasera', trigger: 'correct:2', lever: { x: 1830, y: G - 40 } });
  const door = secretDoor('glass', 2080, { id: 'pasadizo', rows: 3, tag: 'muro-raro', name: 'El pasadizo del fondo' });
  list.push({
    ...base('paths', 'La puerta de atrás', 3, '¡Busca otro camino!'),
    archetype: 'caminos',
    ...merge(fort, back, door, { blocks: [], enemies: [foe('bucket', 2180, G)] }),
  });
}

// 9 ─ OBSTÁCULOS MÓVILES (movingObstacle)
list.push({
  ...base('moving', 'Muros que suben y bajan', 3, '¡Lanza cuando el muro esté abajo!'),
  archetype: 'móvil',
  ...merge(
    movingObstacle(1250, G - 80, { h: 160, dy: -260, period: 3600 }),
    movingObstacle(1640, 300, { w: 160, h: 36, dx: 220, dy: 0, period: 4200, phase: 900 }),
    tower('wood', 1500, 2, { enemies: ['basic', 'basic'] }),
    hut('wood', 1960, { enemy: 'bucket' }),
  ),
});

// 10 ─ PLATAFORMA GIRATORIA (rotor)
list.push({
  ...base('rotor', 'El molino loco', 6, '¡Cuela el pájaro entre las aspas!'),
  archetype: 'giratoria',
  ...merge(rotor(1420, 520, { w: 280, speed: 0.7 }), rotor(1880, 400, { w: 220, speed: -0.9, phase: 45, tag: 'rotor-b' }), tower('wood', 1650, 2, { enemies: ['basic', 'basic'] }), hut('wood', 2100, { enemy: 'basic' })),
});

// 11 ─ VARIOS NÚCLEOS (coreCell + cores): hay que destruirlos todos; al caer el último se apaga la barrera
{
  const a = coreCell('stone', 1320);
  const b = coreCell('wood', 1640, { base: G - 150 });
  const c = coreCell('wood', 2040);
  const pf = platform(1640, G - 150 + T / 2, 220, { m: 'stone' });
  list.push({
    ...base('cores', 'Los tres núcleos', 7, '¡Destruye los tres núcleos de energía!'),
    archetype: 'núcleos',
    ...merge(a, b, c, pf, cores(a.core, b.core, c.core, { powers: 'barrera', defeatAll: true }), {
      blocks: [{ m: 'metal', x: 1840, y: G - 70, w: 30, h: 140, static: true, invulnerable: true, tag: 'barrera', texture: 'fx_barrier' }],
      enemies: [foe('bucket', 1900, G)],
    }),
  });
}

// 12 ─ ZONAS DE GRAVEDAD (gravityField)
list.push({
  ...base('gravity', 'La burbuja flotante', 8, '¡Dentro de la burbuja todo flota!'),
  archetype: 'gravedad',
  ...merge(gravityField(1450, 470, 300, 620, 0.25), gravityField(1950, 520, 260, 540, 1.9, { color: 0xffab91 }), tower('wood', 1450, 2, { enemies: ['basic', 'basic'] }), tower('wood', 1950, 2, { enemies: ['basic', 'bucket'] })),
});

// 13 ─ TERRENO QUE SE DERRUMBA (collapsing): un tramo después de cada disparo
list.push({
  ...base('collapse', 'El suelo se hunde', 5, '¡El suelo se hunde poco a poco!'),
  archetype: 'derrumbe',
  birds: ['red', 'red', 'red', 'red', 'red', 'red'],
  ...merge(
    collapsing(1300, 2100, { segments: 4, everyTurns: 1, depth: 80 }),
    tower('wood', 1400, 1, { enemies: ['basic'] }),
    tower('wood', 1600, 2, { enemies: ['basic', null], roof: 'basic' }),
    hut('stone', 1800, { enemy: 'bucket' }),
    tower('wood', 2000, 1, { enemies: ['helmet'] }),
  ),
});

// 14 ─ ENEMIGOS QUE SE PROTEGEN (protectorLink): el del casco protege a los demás
list.push({
  ...base('protector', 'El guardián y su tropa', 6, '¡Derriba primero al guardián!'),
  archetype: 'protector',
  ...merge(
    protectorLink({ guardType: 'helmet', radius: 300, reduce: 0.75 }),
    tower('wood', 1600, 2, { span: 140, enemies: [null, 'helmet'] }),
    { blocks: [], enemies: [foe('basic', 1400, G), foe('basic', 1790, G), foe('basic', 2150, G)] },
    wall('wood', 1500, 1, 1),
  ),
});

// 15 ─ NIVEL POR FASES (level.phases): al limpiar una fase aparece la siguiente
list.push({
  ...base('phases', 'Tres asaltos', 8, '¡Supera las tres fases!'),
  archetype: 'fases',
  birds: ['red', 'red', 'red'],
  ...merge(tower('wood', 1350, 1, { enemies: ['basic'] })),
  phases: [
    phase('La torre doble', tower('wood', 1700, 2, { enemies: ['basic', 'basic'] }), { birds: ['red', 'red'] }),
    phase('El búnker final', bunker(2050, { enemies: ['bucket'], roofM: 'wood' }), tower('wood', 1500, 1, { enemies: ['basic'] }), { birds: ['black', 'red'] }),
  ],
});

// 16 ─ MECANISMOS POR ACIERTO: cada acierto mueve algo (compuerta, puente, plataforma, escudo, cuerda, trampa, suelo)
{
  const g1 = gate('stone', 1240, G, 150, { tag: 'compuerta', trigger: 'correct:1', lever: { x: 1150, y: G - 40 } });
  const db = drawbridge('wood', 1400, G, 170, { tag: 'levadizo', trigger: 'correct:2', lever: { x: 1330, y: G - 40 }, side: 'left' });
  const lift = platform(1700, 660, 180, { tag: 'ascensor' });
  const hang = hangingPlatform(1960, 470, 170, { enemies: ['basic'], tag: 'colgada', cuttable: false });
  const rocks = boulderTrap(2160, 380, { n: 1, s: 64, tag: 'roca', trigger: 'manual', id: 'roca' });
  list.push({
    ...base('mechanisms', 'La fábrica de aciertos', 6, '¡Cada acierto pone algo en marcha!'),
    archetype: 'mecanismos',
    birds: ['red', 'red', 'red', 'red', 'red', 'red', 'red', 'red'],
    ...merge(g1, db, lift, hang, rocks, shieldDome(1530, { radius: 96, inside: true, external: true, id: 'mini' }), collapsing(1820, 2100, { segments: 2, trigger: 'manual', depth: 70 }), {
      blocks: [],
      enemies: [foe('basic', 1700, lift.top), foe('basic', 1600, G), foe('bucket', 2160, G)],
    }),
  });
  const lv = list[list.length - 1];
  // el generador del mini-escudo va a un lado del gremlin protegido
  lv.mechanics.find((m) => m.type === 'shieldGenerator').x = 1500;
  lv.enemies.find((e) => e.x === 1600).x = 1575;
  lv.mechanisms.push(
    { id: 'escudo', trigger: 'correct:3', action: 'disableShield', shieldId: 'mini', lever: { x: 1640, y: G - 40 } },
    { id: 'ascensor', trigger: 'correct:4', action: 'slidePlatform', targetTag: 'ascensor', dy: -180, lever: { x: 1790, y: G - 40 } },
    { id: 'cuerda', trigger: 'correct:5', action: 'cutRope', targetTag: 'colgada', rope: 0 },
    { id: 'roca', trigger: 'correct:6', action: 'fireTrap', trapId: 'roca' },
    { id: 'suelo', trigger: 'correct:7', action: 'collapseGround' },
  );
}

export const LAB_LEVELS = Object.fromEntries(list.map((l) => [l.labId, l]));
export const LAB_IDS = list.map((l) => l.labId);

/** Problemas de construcción de cada nivel del laboratorio (helpers.checkLevel) → {id: [textos]} */
export function checkLab() {
  const out = {};
  for (const l of list) {
    const p = checkLevel(l);
    if (p.length) out[l.labId] = p;
  }
  return out;
}

export default LAB_LEVELS;
