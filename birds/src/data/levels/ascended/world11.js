// Versiones ASCENDIDAS del mundo 11 — La Dimensión del Caos (4.0). Dueño: agente `world11`.
// Mapa { idDelNivel: cambios }. Los cambios SUSTITUYEN los campos del nivel base (blocks, enemies, mechanics, birds,
// starThresholds, name, bg, math, objective…). Regla de la petición (§14): NO basta con subir la vida. Cada nivel
// ascendido tiene OTRA estructura, OTRA combinación de enemigos (con variantes élite / ascendida / legendaria y élites
// del marco común), una mecánica u obstáculo que el nivel base no tenía y multiplicaciones más variadas (más factor
// oculto «7 × ? = 56» y tablas difíciles en algunos). El jefe final ascendido usa variant: 'ascended': Zerath gana el
// ataque «Lluvia de vacío» y una CUARTA fase («Colapso del multiverso»).
//
//   11-1  torre alta + fortín y un MURO FANTASMA delante              11-2  dos islas y dos columnas que SE TURNAN
//   11-3  DOS espejos (uno copia la torre, otro la fortaleza)         11-4  túnel de dos pisos con DOS parejas de portales
//   11-5  tablas del 8 y del 9, tres clones y un puente fantasma      11-6  torre de bloques fantasma y un espectro de élite
//   11-7  tres guardianes en cadena y un muro fantasma                11-8  tres islas, cambio CADA turno y un regenerador
//   11-9  tres oleadas con jefe de oleada (destructor de élite)       11-10 DOS destructores y columnas en vez de techo
//   11-11 el espejo recopia CADA turno y el portal sale sobre él      11-12 tres columnas, espectros en las islas e invocador
//   11-13 puerta con clon ascendido y cambio cada dos turnos          11-14 desafío: cinco pájaros, dos legendarios
//   11-15 Zerath ascendido (cuatro fases)
import { G, T, post, beam, box, foe, frame, stack, seat } from '../helpers.js';
import { fin, compose } from '../world7.js';
import { tower, fortress, tallTower, platform, hut, wall, phase } from '../prefabs.js';
import { gzone, GRAV, pair, PORTALS, ghost, PHASE, mirrorAt, MIRROR, SHIFT, slab, rampart, isle, grem, clone, pguard } from '../world11.js';

const HARD = [6, 7, 8, 9, 11, 12];
/** Cambios de un nivel ascendido = campos propios + piezas, con sus umbrales de estrellas */
const A = (o, ...pieces) => {
  const { fin: f, ...rest } = o;
  return fin(compose({ blocks: [], enemies: [], ...rest }, ...pieces), f || {});
};
const asc = { variant: 'ascended' };
const elite = { variant: 'elite' };
const legend = { variant: 'legendary' };

// ---------------------------------------------------------------------------
const a1 = A(
  {
    name: 'La ciudad del revés ascendida',
    archetype: 'asc-torre-alta-y-muro-fantasma',
    birds: ['red', 'blue', 'yellow', 'black', 'red', 'yellow', 'black', 'red'],
    math: { hidden: 0.4 },
    objective: { type: 'enemies', text: 'ASCENDIDO: un muro fantasma delante de la torre (un turno sí, otro no) y un duplicador de aura turquesa con SEGUNDA VIDA.' },
    mechanics: [PHASE()],
    blocks: [ghost(1290, G, 1), ghost(1290, G - 64, 1), ghost(1290, G - 128, 1)],
    enemies: [foe('dimdup', 2170, G, asc)],
  },
  tallTower('wood', 1480, 4, { enemies: ['dimdup', null, 'bucket', null], roof: 'basic' }),
  fortress('glass', 1850, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'glass'], enemies: [['basic', null, 'bucket'], ['dimdup', null]] }),
);

const a2 = (() => {
  const p = platform(1760, 380, 240);
  const q = platform(2130, 520, 200);
  return A(
    {
      name: 'Lluvia hacia arriba ascendida',
      archetype: 'asc-muralla-islas-y-columnas-por-turnos',
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'ice', 'black', 'red', 'yellow'], // integración: +1 (el bot lo perdía 4 de 4 veces)
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: dos columnas rosas que se turnan (la que parpadea se enciende en el turno siguiente), dos islas y un duplicador con SEGUNDA VIDA.' },
      mechanics: [GRAV([gzone(1150, 420, 230, { pattern: [1, 0] }), gzone(1680, 380, 200, { pattern: [0, 1] })])],
      blocks: rampart(1400, 3), // integración: muralla un bloque más baja
      enemies: [grem(1760, 391), foe('bucket', 1700, p.top), foe('basic', 1820, p.top), grem(2130, 531), foe('bucket', 2130, q.top), foe('dimdup', 1760, G, asc)], // integración: un solo duplicador (el de segunda vida) y sin el gremlin del patio
    },
    p,
    q,
  );
})();

const a3 = (() => {
  const ped = stack('stone', 1700, G, 2);
  const hi = platform(1700, 420, 120);
  const F = fortress('stone', 1930, { cols: 2, floors: 1, cell: 110, tag: 'w11_ascF', enemies: [['helmet', 'dimdup']] });
  return A(
    {
      name: 'El bosque de los mil espejos',
      archetype: 'asc-dos-espejos',
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'black', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: DOS espejos. El de abajo copia la torre; el de la isla, el fortín. ¡Y sobre el fortín hay un clon con sus reflejos!' },
      mechanics: [MIRROR()],
      blocks: [...ped.blocks, mirrorAt(1700, ped.top, 'w11_ascT'), mirrorAt(1700, hi.top, 'w11_ascF')],
      enemies: [
        foe('basic', 1250, G),
        foe('bucket', 1415, G),
        clone(1930, F.top, [
          [1860, F.top],
          [2000, F.top],
        ]),
      ],
    },
    hi,
    tower('wood', 2150, 2, { tag: 'w11_ascT', enemies: ['dimdup', 'bucket'] }),
    F,
  );
})();

const a4 = (() => {
  const r1 = G - 183; // techo del piso de abajo (cara superior en r1 − 13)
  const f1 = r1 - 13; // suelo del piso de arriba
  const r2 = f1 - 164 - 13; // techo del piso de arriba
  return A(
    {
      name: 'Atajos imposibles ascendidos',
      archetype: 'asc-tunel-de-dos-pisos',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red', 'blue'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: un túnel de DOS pisos y dos parejas de portales. La de abajo lleva al piso bajo; la de arriba, al alto.' },
      mechanics: [PORTALS([pair(960, 620, 1600, G - 85), pair(900, 380, 1600, f1 - 82)])],
      blocks: [slab(1513, G - 85, 26, 170), slab(1790, r1, 580, 26), slab(1513, f1 - 82, 26, 164), slab(1790, r2, 580, 26), box('glass', 1790, G), box('glass', 1790, f1)],
      enemies: [foe('helmet', 1700, G, elite), foe('dimdup', 1880, G), foe('dimdestroyer', 2010, G), foe('bucket', 1700, f1), foe('dimdup', 1880, f1, asc), foe('bucket', 2010, f1), foe('basic', 1650, r2 - 13), foe('dimdup', 1930, r2 - 13)],
    },
    tower('stone', 2180, 1, { enemies: ['helmet'], roof: 'basic' }),
  );
})();

const a5 = (() => {
  const p = platform(1560, 470, 420);
  const by = G - 250;
  return A(
    {
      name: 'El gran baile de los clones',
      archetype: 'asc-tres-clones-y-puente-fantasma',
      tables: [8, 9],
      math: { hidden: 0.3 },
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red', 'blue'],
      objective: { type: 'enemies', text: 'ASCENDIDO: tablas del 8 y del 9. TRES clones, uno de ellos sobre un puente fantasma… ¡y ahora cambian de sitio CADA turno!' },
      mechanics: [PHASE()],
      blocks: [ghost(1950, by + 64, 0), ghost(2014, by + 64, 0), ghost(2078, by + 64, 0), ghost(2142, by + 64, 0)],
      enemies: [
        foe('clone', 1300, G, { behavior: { id: 'w11Clone', shuffle: 1, spots: [[1180, G], [1420, G]] } }),
        foe('clone', 1560, p.top, { behavior: { id: 'w11Clone', shuffle: 1, spots: [[1430, p.top], [1690, p.top]] }, ...elite }),
        foe('clone', 2046, by, { behavior: { id: 'w11Clone', shuffle: 1, spots: [[1966, by], [2126, by]] } }),
        foe('dimdup', 1700, G),
        foe('bucket', 2046, G),
      ],
      fin: { extra: 9000 },
    },
    p,
  );
})();

const a6 = (() => {
  // torre de bloques fantasma alternos: cada turno desaparece un piso distinto
  const col = [0, 1, 2, 3].map((i) => ghost(1520, G - i * 64, (i + 1) % 2));
  const shelf = [1836, 1900, 1964].map((x) => ghost(x, G - 236, 1));
  return A(
    {
      name: 'Ahora sí, ahora no… ¡ahora tampoco!',
      archetype: 'asc-torre-fantasma',
      birds: ['red', 'yellow', 'blue', 'ice', 'red', 'black', 'yellow', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: una torre de bloques fantasma (cada turno falta un piso distinto), un espectro de élite y un regenerador.' },
      mechanics: [PHASE()],
      blocks: [...col, ...shelf],
      enemies: [foe('dimdup', 1520, G - 256), { type: 'shiftspecter', x: 1700, y: 300, ...elite }, { type: 'shiftspecter', x: 1320, y: 470 }, foe('elite_regen', 2150, G), foe('dimdup', 1845, G, asc)],
    },
    fortress('wood', 1900, { cols: 2, floors: 1, cell: 120, h: 130, enemies: [[null, 'bucket']] }),
  );
})();

const a7 = (() => {
  const p = platform(1560, 520, 220);
  const q = platform(2110, 500, 220);
  return A(
    {
      name: 'La fortaleza de los tres portales',
      archetype: 'asc-tres-guardianes-en-cadena',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'black', 'red', 'yellow', 'black'], // auditoría 4.0: +1 bomba
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: TRES guardianes en cadena y un muro fantasma delante del primero. El portal de cada guardián suelta tu pájaro sobre el siguiente.' },
      mechanics: [PHASE()],
      blocks: [ghost(1200, G, 1), ghost(1200, G - 64, 1)],
      enemies: [pguard(1330, G, 1560, 330), pguard(1560, p.top, 2110, 300, elite), pguard(2110, q.top, 1840, 400), foe('basic', 1560, G), foe('dimdup', 2110, G, asc)],
    },
    p,
    q,
    tower('wood', 1840, 2, { mats: ['wood', 'wood'], enemies: ['helmet', 'dimdup'], roof: 'bucket' }),
  );
})();

const a8 = (() => {
  const a = isle(1380, 600, 220, 'w11_isleA');
  const b = isle(1720, 420, 220, 'w11_isleB');
  const c = isle(2070, 560, 220, 'w11_isleC');
  return A(
    {
      name: 'Las islas que nunca paran',
      archetype: 'asc-tres-islas-cada-turno',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red', 'blue', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres islas y la dimensión cambia CADA turno. Al regenerador, dale todos los turnos o se cura.' },
      mechanics: [SHIFT({ every: 1, scenes: ['w11_core', 'w11_mirrors', 'w11_maze', 'w11_fortress'], moves: [{ tag: 'w11_isleA', dy: -160 }, { tag: 'w11_isleB', dy: 150 }, { tag: 'w11_isleC', dy: -170 }] })],
      enemies: [foe('dimdup', 1330, a.top), foe('bucket', 1430, a.top), grem(1380, 611), foe('elite_regen', 1720, b.top), grem(1720, 431), foe('helmet', 2020, c.top), foe('dimdup', 2120, c.top, asc), grem(2070, 571), { type: 'shiftspecter', x: 1550, y: 300 }],
    },
    a,
    b,
    c,
    hut('stone', 1890, { enemy: 'helmet' }),
  );
})();

const a9 = (() => {
  const p2 = platform(1750, 500, 300);
  const w2 = phase(
    'La ciudad invertida',
    p2,
    tower('glass', 1420, 2, { enemies: ['dimdup', 'bucket'] }),
    { blocks: [], enemies: [grem(1750, 511), clone(1750, p2.top, [[1650, p2.top], [1850, p2.top]]), pguard(2080, G, 1750, 250)] },
    { birds: ['red', 'yellow', 'ice', 'blue', 'red'], scenery: 'w11_city' },
  );
  const w3 = phase(
    'El núcleo del caos',
    fortress('stone', 1760, { cols: 3, floors: 2, cell: 120, mats: ['stone', 'stone'], enemies: [['helmet', null, 'bucket'], ['dimdup', null]] }),
    { blocks: [], enemies: [foe('dimdestroyer', 1760, G, elite), { type: 'shiftspecter', x: 1400, y: 420 }] },
    { birds: ['black', 'red', 'yellow', 'black', 'red', 'blue'], scenery: 'w11_core' },
  );
  return A(
    {
      name: 'Oleadas del portal ascendidas',
      archetype: 'asc-oleadas-con-jefe-de-oleada',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres oleadas más duras. En la última espera un destructor de élite dentro de su fortaleza.' },
      phases: [w2, w3],
      fin: { extra: 10000 },
    },
    fortress('wood', 1500, { cols: 3, floors: 2, cell: 110, mats: ['wood', 'glass'], enemies: [['dimdup', 'bucket', 'basic'], ['helmet', null]] }),
    tower('stone', 1960, 2, { enemies: ['bucket', null] }),
    { blocks: [], enemies: [foe('dimdup', 1960, G - 122, asc)] },
  );
})();

const a10 = A(
  {
    name: 'El laberinto sin salida',
    archetype: 'asc-dos-destructores',
    birds: ['red', 'yellow', 'black', 'blue', 'red', 'yellow', 'black', 'red'],
    math: { hidden: 0.45 },
    objective: { type: 'enemies', text: 'ASCENDIDO: DOS destructores (la línea de puntería, más corta todavía) y columnas rosas en vez de techo. ¡Acierta a la primera!' },
    mechanics: [GRAV([gzone(1130, 420, 230), gzone(1720, 300, 330, { pattern: [0, 1] })])],
    enemies: [foe('dimdestroyer', 1470, G, { behavior: { id: 'w11Destroyer', limit: 0.4 } }), foe('basic', 2200, G)],
  },
  tallTower('stone', 1950, 3, { enemies: ['dimdestroyer', 'dimdup', null], roof: 'bucket' }),
  hut('wood', 1700, { enemy: 'dimdup' }),
  wall('glass', 1360, 1, 3),
);

const a11 = (() => {
  const ped = stack('stone', 1745, G, 3);
  return A(
    {
      name: 'Reflejos y atajos ascendidos',
      archetype: 'asc-espejo-cada-turno',
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'black', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: el espejo vuelve a copiar CADA turno. El portal verde te deja justo delante de él… ¡no falles!' },
      mechanics: [MIRROR({ every: 1 }), PORTALS([pair(1000, 560, 1665, G - 172)])],
      blocks: [...ped.blocks, mirrorAt(1745, ped.top, 'w11_fortB')],
      enemies: [foe('bucket', 1445, G), foe('dimdup', 1550, G), { type: 'shiftspecter', x: 1500, y: 430 }],
    },
    fortress('stone', 1990, { cols: 2, floors: 2, cell: 110, mats: ['stone', 'wood'], tag: 'w11_fortB', enemies: [[null, null], [null]] }),
    { blocks: [], enemies: [foe('dimdup', 1940, G, legend), foe('helmet', 2045, G)] },
    hut('wood', 2180, { enemy: 'dimdup', span: 120 }),
  );
})();

const a12 = (() => {
  const a = platform(1470, 300, 200);
  const b = platform(1830, 360, 200);
  const c = platform(2140, 290, 180);
  return A(
    {
      name: 'Huracán en el núcleo',
      archetype: 'asc-tres-columnas-e-invocador',
      tables: HARD,
      math: { hidden: 0.4 },
      birds: ['red', 'yellow', 'blue', 'ice', 'red', 'black', 'yellow', 'red', 'blue'],
      objective: { type: 'enemies', text: 'ASCENDIDO: tablas difíciles, tres columnas que se turnan y un invocador en el suelo. ¡Véncelo pronto o llamará a sus amigos!' },
      mechanics: [GRAV([gzone(1130, 420, 180, { pattern: [1, 0, 0] }), gzone(1650, 300, 220, { pattern: [0, 1, 0] }), gzone(1990, 240, 170, { pattern: [0, 0, 1] })])],
      enemies: [foe('dimdup', 1420, a.top), foe('bucket', 1520, a.top), { type: 'shiftspecter', x: 1650, y: 430 }, foe('helmet', 1830, b.top, elite), foe('dimdup', 2140, c.top, asc), foe('elite_summoner', 1560, G)],
    },
    a,
    b,
    c,
    wall('stone', 1830, 2, 2),
  );
})();

const a13 = (() => {
  const top = isle(1760, 300, 300, 'w11_gate');
  return A(
    {
      name: 'La puerta del devorador ascendida',
      archetype: 'asc-gran-fortaleza-del-caos',
      birds: ['red', 'yellow', 'black', 'blue', 'red', 'ice', 'black', 'yellow', 'red'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: la puerta cambia cada dos turnos, el clon tiene segunda vida y hay un gigante explosivo: ¡véncelo rodeado!' },
      mechanics: [PHASE(), SHIFT({ every: 2, scenes: ['w11_fortress', 'w11_core'], moves: [{ tag: 'w11_gate', dy: 160 }] }), PORTALS([pair(980, 300, 2160, 380)])],
      blocks: [ghost(1290, G, 0), ghost(1290, G - 64, 0), ghost(1290, G - 128, 1)],
      enemies: [pguard(1420, G, 1760, 130), clone(1760, top.top, [[1660, top.top], [1860, top.top]], asc), grem(1760, 311), foe('dimdup', 2160, G)],
    },
    top,
    fortress('stone', 1760, { cols: 3, floors: 2, cell: 120, mats: ['stone', 'wood'], enemies: [['dimdestroyer', 'elite_bomb', 'helmet'], ['dimdup', 'bucket']] }),
  );
})();

const a14 = (() => {
  const roofY = G - 175;
  const p = platform(2090, 430, 220);
  return A(
    {
      name: 'La prueba del caos ascendida',
      archetype: 'asc-desafio-dos-legendarios',
      tables: HARD,
      math: { hidden: 0.45 },
      birds: ['yellow', 'black', 'blue', 'ice', 'red'],
      objective: { type: 'enemies', text: 'DESAFÍO ASCENDIDO: cinco pájaros, tablas difíciles y DOS legendarios. Encadena dos aciertos para tirar sus escudos.' },
      mechanics: [PORTALS([pair(940, 520, 1560, G - 88)]), GRAV([gzone(1120, 400, 220)]), PHASE(), MIRROR()],
      blocks: [slab(1487, G - 81, 26, 162), slab(1700, roofY, 452, 26), ghost(1960, G, 1), ghost(1960, G - 64, 1), mirrorAt(1700, roofY - 13, 'w11_ascH')],
      enemies: [foe('dimdup', 1640, G, legend), foe('bucket', 1790, G), foe('dimdestroyer', 2090, p.top, legend), grem(2090, 441), { type: 'shiftspecter', x: 1400, y: 380 }, foe('dimdup', 2090, G)],
      fin: { spare: 1 },
    },
    p,
    hut('wood', 1850, { enemy: null, base: roofY - 13, span: 110, tag: 'w11_ascH' }),
  );
})();

// 11-15: Zerath ASCENDIDO (cuatro fases y «Lluvia de vacío»). La arena cambia: dos islas que suben y bajan, una torre de
// cristal y esbirros con segunda vida.
const a15 = (() => {
  const i1 = isle(1250, 520, 200, 'zerath_isle');
  const i2 = isle(1500, 360, 200, 'zerath_isle');
  return compose(
    {
      name: 'Zerath, el Devorador de Mundos (ascendido)',
      archetype: 'asc-jefe-final-cuatro-fases',
      math: { hidden: 0.4 },
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'ice', 'black', 'red'],
      objective: { type: 'boss', text: 'ASCENDIDO: Zerath tiene CUATRO fases y hace llover orbes de vacío. En la última… ¡todo a la vez!' },
      starThresholds: [50000, 82000, 108000],
      blocks: [],
      enemies: [{ type: 'boss', bossType: 'zerath', x: 1975, y: G - 97, variant: 'ascended' }, foe('dimdup', 1250, i1.top, asc), foe('bucket', 1500, i2.top), grem(1500, 371)],
    },
    i1,
    i2,
    tower('glass', 1400, 2, { mats: ['stone', 'glass'], enemies: ['dimdup', null] }),
    wall('wood', 1200, 2, 2),
  );
})();

export default {
  '11-1': a1,
  '11-2': a2,
  '11-3': a3,
  '11-4': a4,
  '11-5': a5,
  '11-6': a6,
  '11-7': a7,
  '11-8': a8,
  '11-9': a9,
  '11-10': a10,
  '11-11': a11,
  '11-12': a12,
  '11-13': a13,
  '11-14': a14,
  '11-15': a15,
};
