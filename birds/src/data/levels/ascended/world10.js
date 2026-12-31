// Versiones ASCENDIDAS del mundo 10 — El Reino de los Dragones (4.0). Dueño: agente `world10`.
// Mapa { idDelNivel: cambios }. Los cambios SUSTITUYEN los campos del nivel base (blocks, enemies, mechanics, birds,
// starThresholds, name, bg, math, objective…). Regla de la petición (§14): NO basta con subir la vida. Cada nivel
// ascendido tiene OTRA estructura, OTRA combinación de enemigos (con variantes élite / ascendida / legendaria y
// élites del marco común), un obstáculo o mecánica que el nivel base no tenía y multiplicaciones más variadas
// (más factor oculto «7 × ? = 56» y tablas difíciles en algunos). El jefe final ascendido usa variant: 'ascended':
// Ignar gana el ataque del COMETA AZUL y una QUINTA fase («Llama eterna»).
//
//   10-1  torre alta + fortín de cristal y, entre ambos, una boca de fuego        10-2  TRES bocas (dos encendidas cada turno) y plataforma voladora
//   10-3  puente de piedra sobre TRES pilares de cera + rocas del volcán          10-4  muralla más alta y DOS remolinos que se turnan
//   10-5  más huevos, eclosionan antes y una boca de fuego corta el paso           10-6  cuatro plataformas (tres golpes) y un remolino para alcanzarlas
//   10-7  erupción CADA turno y cuatro salamandras en cadena                       10-8  armería de tres alturas con bocas A INTERVALOS
//   10-9  tablas del 11 y del 12, oro en plataformas voladoras y centinela         10-10 puente de cera y madera con un EXPLOSIVO GIGANTE encima
//   10-11 huevos en tres plataformas voladoras y dos dragones voladores            10-12 fragua de tres pisos de cera y un CAMBIAFORMAS
//   10-13 dos bocas a intervalos y un caballero LEGENDARIO en lo alto              10-14 desafío: cinco pájaros, dos legendarios
//   10-15 Ignar ascendido (cinco fases)
import { G, T, post, beam, box, foe, frame, stack, seat } from '../helpers.js';
import { fin, compose } from '../world7.js';
import { tower, fortress, tallTower, platform, hut, wall, bridge } from '../prefabs.js';
import { wax, waxFrame, WAX, egg, EGGS, gold, TREASURE, wing, WINGS, vents, vent, drafts, volc, rampart } from '../world10.js';

const HARD = [6, 7, 8, 9, 11, 12];
/** Cambios de un nivel ascendido = campos propios + piezas, con sus umbrales de estrellas */
const A = (o, ...pieces) => {
  const { fin: f, ...rest } = o;
  return fin(compose({ blocks: [], enemies: [], ...rest }, ...pieces), f || {});
};
const asc = { variant: 'ascended' };
const elite = { variant: 'elite' };

// ---------------------------------------------------------------------------
const a1 = A(
  {
    name: 'El castillo ascendido',
    archetype: 'asc-torre-alta-y-boca',
    birds: ['red', 'yellow', 'ice', 'black', 'red', 'blue', 'yellow', 'red'],
    math: { hidden: 0.4 },
    objective: { type: 'enemies', text: 'ASCENDIDO: una boca de fuego entre la torre y el fortín, y un dragón con aura turquesa que tiene SEGUNDA VIDA.' },
    mechanics: [vents([vent(1640, G, 'up', 270)])],
    enemies: [foe('dragonling', 2190, G, asc), foe('fireknight', 1495, G)],
  },
  tallTower('wood', 1350, 3, { enemies: ['dragonling', null, 'helmet'], roof: null }),
  fortress('stone', 1930, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'glass'], enemies: [[null, 'armordragon', 'bucket'], [null, 'dragonling']] }),
);

const a2 = (() => {
  const w = wing(1880, 520, 190, { dy: -120, period: 7000 });
  return A(
    {
      name: 'El patio de las tres antorchas',
      archetype: 'asc-tres-bocas-y-plataforma',
      birds: ['red', 'yellow', 'ice', 'black', 'blue', 'red', 'yellow', 'black', 'red'], // auditoría 4.0: +1 bomba
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres bocas de dragón, y cada turno hay DOS encendidas. Busca el hueco… o apágalas con hielo.' },
      mechanics: [vents([vent(1290, G, 'up', 280, 0), vent(1560, G, 'up', 280, 1), vent(1830, G, 'up', 190, 2)], { pattern: [1, 1, 0] }), WINGS()],
      enemies: [foe('fireknight', 1425, G), foe('armordragon', 1695, G), foe('dragonling', 1840, w.top, asc), foe('salamander', 1930, w.top)],
    },
    w,
    tower('stone', 2130, 2, { enemies: ['fireknight', 'helmet'] }),
  );
})();

const a3 = (() => {
  const P = 44;
  const deck = [wax(1420, G, P, 120), wax(1640, G, P, 120), wax(1860, G, P, 120), beam('stone', 1519, G - 120, 242), beam('stone', 1761, G - 120, 242)];
  const top = G - 120 - T;
  return A(
    {
      name: 'El valle que se derrite',
      archetype: 'asc-puente-sobre-cera',
      birds: ['red', 'ice', 'yellow', 'black', 'ice', 'red', 'blue'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: un puente de piedra sobre tres pilares de cera, dos guardianes de lava debajo… y el volcán despierto.' },
      mechanics: [WAX({ every: 2, startTurn: 1 }), volc({ every: 3, startTurn: 2, count: 2, xs: [1530, 2100, 1750, 1300], max: 2 })],
      blocks: [...deck, box('stone', 1519, top), box('wood', 1761, top)],
      enemies: [foe('lavaguard', 1530, G), foe('lavaguard', 1750, G, asc), foe('salamander', 1600, top), foe('fireknight', 1840, top), foe('dragonling', 1440, top)],
    },
    hut('stone', 2110, { enemy: 'armordragon' }),
  );
})();

const a4 = (() => {
  const p = platform(1700, 400, 260);
  const q = platform(2080, 540, 200);
  return A(
    {
      name: 'El cañón de los dos remolinos',
      archetype: 'asc-muralla-y-dos-remolinos',
      birds: ['red', 'yellow', 'blue', 'black', 'yellow', 'red', 'blue', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: la muralla es aún más alta y hay dos remolinos que se turnan: uno funciona en los turnos impares y otro en los pares.' },
      mechanics: [drafts([{ x: 1200, w: 140, top: 420, pattern: [1, 0] }, { x: 1545, w: 130, top: 430, pattern: [0, 1] }])],
      blocks: rampart(1385, 6),
      enemies: [foe('armordragon', 1650, p.top), foe('fireknight', 1760, p.top), foe('dragonling', 2080, q.top, elite), { type: 'flydragon', x: 1560, y: 220, behavior: { id: 'w10Fly', rx: 70 } }, { type: 'flydragon', x: 1930, y: 420, behavior: { id: 'w10Fly', rx: 70, period: 6200, phase: 0 } }, foe('salamander', 1840, G), foe('helmet', 1930, G)],
    },
    p,
    q,
    wall('stone', 1740, 1, 2),
  );
})();

const a5 = (() => {
  const b = platform(1700, 540, 250, { m: 'wood' });
  const c = platform(1930, 440, 250, { m: 'wood' });
  return A(
    {
      name: 'El nido en llamas',
      archetype: 'asc-huevos-con-prisa',
      birds: ['red', 'blue', 'yellow', 'ice', 'blue', 'red', 'black', 'yellow', 'red'], // auditoría 4.0: +1 bomba
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: seis huevos que eclosionan antes y una boca de fuego delante del nido. ¡Date prisa en ponerlos a salvo!' },
      mechanics: [EGGS({ hatch: 2 }), vents([vent(1270, G, 'up', 250)])],
      blocks: [egg(1400, G), egg(1500, G, 1), egg(1630, b.top, 1), egg(1865, c.top, 2), egg(1995, c.top, 3), egg(1830, G, 2)],
      fin: { extra: 12000 },
      enemies: [foe('fireknight', 1590, G), foe('dragonling', 1760, b.top, asc), foe('armordragon', 1930, c.top), { type: 'flydragon', x: 1640, y: 300, behavior: { id: 'w10Fly', rx: 70 } }, { type: 'flydragon', x: 1470, y: 380, behavior: { id: 'w10Fly', rx: 70, period: 6000 } }],
    },
    b,
    c,
    hut('wood', 2060, { enemy: 'bucket' }),
  );
})();

const a6 = (() => {
  const a = wing(1400, 640, 170, { dy: -110, period: 6000 });
  const b = wing(1640, 420, 180, { dy: 120, period: 8000 });
  const c = wing(1840, 600, 190, { dy: -70, period: 9000 });
  const d = wing(2010, 420, 170, { dy: 80, period: 7000 });
  return A(
    {
      name: 'Las islas errantes',
      archetype: 'asc-cuatro-plataformas',
      birds: ['red', 'yellow', 'black', 'blue', 'red', 'yellow', 'black', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: cuatro plataformas que aguantan TRES golpes, cada una más alta. El remolino te ayuda a llegar arriba.' },
      mechanics: [WINGS({ hits: 3 }), drafts([{ x: 1220, w: 140, top: 430 }])],
      enemies: [foe('dragonling', 1400, a.top), foe('armordragon', 1640, b.top, asc), foe('dragonling', 1800, c.top), foe('salamander', 1885, c.top), foe('dragonling', 2010, d.top, elite), foe('fireknight', 2160, G)],
    },
    a,
    b,
    c,
    d,
  );
})();

const a7 = A(
  {
    name: 'La gran erupción',
    archetype: 'asc-erupcion-continua',
    birds: ['red', 'blue', 'yellow', 'black', 'red', 'ice', 'yellow'],
    math: { hidden: 0.45 },
    objective: { type: 'enemies', text: 'ASCENDIDO: el volcán lanza rocas CADA turno. Cuatro salamandras y un búnker de piedra: ¡provoca la reacción en cadena!' },
    mechanics: [volc({ every: 1, startTurn: 1, count: 2, xs: [1420, 1900, 1650, 2140, 1530, 2020, 1760, 1300], max: 5 })],
    blocks: [...frame('stone', 1420, G, 170, 110).blocks, box('stone', 1420, G - 110 - T), ...stack('wood', 1650, G, 2).blocks],
    enemies: [foe('lavaguard', 1420, G, elite), foe('salamander', 1560, G), foe('salamander', 1730, G), foe('bucket', 1650, G - 88)],
  },
  fortress('stone', 1990, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'wood'], enemies: [['salamander', 'armordragon', 'salamander'], ['fireknight', 'dragonling']] }),
);

const a8 = (() => {
  const s1 = platform(1700, 620, 420);
  const s2 = platform(1880, 440, 380);
  return A(
    {
      name: 'La armería al rojo',
      archetype: 'asc-armeria-de-tres-alturas',
      birds: ['red', 'yellow', 'black', 'ice', 'red', 'blue', 'ice', 'red'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres alturas y bocas de fuego que van A INTERVALOS. Espera a que se apaguen… y usa su calor contra las armaduras.' },
      mechanics: [vents([vent(1240, G, 'right', 270), vent(1530, s1.top, 'up', 190, 0.5)], { mode: 'time', period: 5000, on: 1700 }), WAX({ every: 0 })],
      blocks: [wax(1440, G, 60, 75), wax(1440, G - 75, 60, 75), wax(1740, s2.top, 54, 70)],
      enemies: [foe('armordragon', 1590, G, elite), foe('salamander', 1720, G), foe('lavaguard', 1850, G), foe('fireknight', 1650, s1.top), foe('dragonling', 1800, s1.top), foe('armordragon', 1850, s2.top), foe('fireknight', 1980, s2.top, asc)],
    },
    s1,
    s2,
  );
})();

const a9 = (() => {
  const w1 = wing(1380, 560, 180, { dy: -120, period: 6500 });
  const w2 = wing(2000, 470, 190, { dy: 130, period: 7500 });
  const f = fortress('stone', 1730, { cols: 3, floors: 2, cell: 124, enemies: [['fireknight', null, 'lavaguard'], [null, 'armordragon']] });
  return A(
    {
      name: 'El tesoro ascendido',
      archetype: 'asc-tesoro-en-el-aire',
      tables: [11, 12],
      math: { hidden: 0.3 },
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'black', 'red'],
      objective: { type: 'enemies', text: 'ASCENDIDO: tablas del 11 y del 12, también con factor oculto. El oro vuela en plataformas y lo vigila un centinela.' },
      mechanics: [TREASURE({ coins: 8, bonus: 8000 }), WINGS()],
      blocks: [gold(1380, w1.top), gold(2000, w2.top), gold(1730, G, 76, 54), gold(1668, f.top - 0, 76, 54), gold(2200, G, 76, 54), gold(1250, G)],
      fin: { extra: 8000 },
      enemies: [foe('elite_sentinel', 1500, G), { type: 'flydragon', x: 1560, y: 300, behavior: { id: 'w10Fly', rx: 70 } }, foe('dragonling', 2090, G, asc)],
    },
    f,
    w1,
    w2,
  );
})();

const a10 = (() => {
  const top = G - 150 - T;
  const deck = [wax(1420, G, 50, 150), post('stone', 1620, G, 150, 44), wax(1820, G, 50, 150), post('stone', 2020, G, 150, 44), beam('wood', 1509, G - 150, 222), beam('wood', 1720, G - 150, 200), beam('wood', 1931, G - 150, 222)];
  return A(
    {
      name: 'El puente en llamas',
      archetype: 'asc-puente-de-cera-y-madera',
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'ice', 'yellow', 'red'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: medio puente se sostiene sobre cera y tres bocas lo queman. ¡El explosivo gigante puede hacerte el trabajo!' },
      mechanics: [vents([vent(1520, G, 'up', 92, 0), vent(1720, G, 'up', 92, 1), vent(1920, G, 'up', 92, 0)], { burn: 30 }), WAX({ every: 0 }), drafts([{ x: 1250, w: 140, top: 480 }])],
      blocks: deck,
      enemies: [foe('fireknight', 1500, top), foe('elite_bomb', 1720, top), foe('armordragon', 1930, top), foe('dragonling', 2020, top, asc), foe('salamander', 2140, G), foe('lavaguard', 2220, G)],
    },
  );
})();

const a11 = (() => {
  const a = wing(1420, 600, 190, { dy: -120, period: 6500 });
  const b = wing(1740, 460, 190, { dy: 130, period: 7500 });
  const c = wing(1960, 440, 190, { dy: 100, period: 8500 });
  return A(
    {
      name: 'El criadero ascendido',
      archetype: 'asc-huevos-en-plataformas',
      birds: ['red', 'blue', 'yellow', 'red', 'black', 'blue', 'yellow', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: todos los huevos viajan en plataformas voladoras y eclosionan en dos turnos. ¡Apunta bien!' },
      mechanics: [EGGS({ hatch: 2 }), WINGS()],
      blocks: [egg(1375, a.top), egg(1700, b.top, 1), egg(1915, c.top, 2), egg(1560, G, 1), egg(2200, G, 3)],
      fin: { extra: 10000 },
      enemies: [foe('dragonling', 1460, a.top), foe('fireknight', 1790, b.top), foe('armordragon', 2005, c.top, elite), { type: 'flydragon', x: 1590, y: 300, behavior: { id: 'w10Fly', rx: 60, ry: 40 } }, { type: 'flydragon', x: 1280, y: 330, behavior: { id: 'w10Fly', rx: 70, ry: 36, period: 6000 } }, foe('salamander', 1650, G), foe('helmet', 1740, G)],
    },
    a,
    b,
    c,
  );
})();

const a12 = (() => {
  const P = 44;
  const f1 = [wax(1440, G, P, 100), wax(1620, G, P, 100), wax(1800, G, P, 100), beam('stone', 1620, G - 100, 404)];
  const t1 = G - 100 - T;
  const f2 = [wax(1530, t1, P, 96), wax(1710, t1, P, 96), beam('stone', 1620, t1 - 96, 224)];
  const t2 = t1 - 96 - T;
  const f3 = waxFrame(1620, t2, 150, 90, 40, 'wood');
  return A(
    {
      name: 'La fragua ascendida',
      archetype: 'asc-fortaleza-de-cera-de-tres-pisos',
      birds: ['red', 'ice', 'black', 'yellow', 'red', 'blue', 'ice', 'black'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres pisos de cera y un CAMBIAFORMAS: su escudo enseña a qué es resistente. ¡Cambia de tipo de ataque!' },
      mechanics: [WAX({ every: 2, startTurn: 2 }), volc({ every: 2, startTurn: 1, count: 2, xs: [1620, 2090, 1440, 1800, 1960, 1300], max: 4 })],
      blocks: [...f1, ...f2, ...f3.blocks],
      enemies: [foe('lavaguard', 1530, G, asc), foe('salamander', 1710, G), foe('armordragon', 1620, t1), foe('dragonling', 1620, t2), foe('fireknight', 1620, f3.top), foe('elite_shifter', 1950, G)],
    },
    tower('stone', 2110, 2, { enemies: ['lavaguard', 'salamander'] }),
  );
})();

const a13 = (() => {
  const g1 = frame('stone', 1300, G, 150, 120);
  return A(
    {
      name: 'La guardia de élite',
      archetype: 'asc-guardia-de-elite',
      tables: HARD,
      math: { hidden: 0.4 },
      birds: ['red', 'yellow', 'black', 'blue', 'red', 'ice', 'black', 'yellow', 'red'],
      objective: { type: 'enemies', text: 'ASCENDIDO: tablas difíciles, dos bocas a intervalos y un caballero LEGENDARIO en lo alto: dos aciertos seguidos tiran su escudo.' },
      mechanics: [vents([vent(1470, G, 'up', 300, 0), vent(2190, G, 'up', 240, 0.5)], { mode: 'time', period: 5200, on: 1700 })],
      blocks: [...g1.blocks, box('stone', 1300, g1.top)],
      enemies: [foe('elite_berserker', 1300, G), foe('armordragon', 1780, G, asc), { type: 'flydragon', x: 1540, y: 250, behavior: { id: 'w10Fly', rx: 60 } }, foe('fireknight', 1780, G - 366, { variant: 'legendary' })],
    },
    fortress('stone', 1780, { cols: 3, floors: 3, cell: 120, mats: ['stone', 'stone', 'stone'], enemies: [['salamander', null, 'lavaguard'], ['fireknight', 'salamander'], [null]] }),
  );
})();

const a14 = (() => {
  const a = waxFrame(1620, G, 250, 110);
  const w = wing(1900, 420, 190, { dy: 120, period: 7500 });
  const w2 = wing(2090, 590, 170, { dy: -80, period: 6500 });
  return A(
    {
      name: 'La prueba ascendida',
      archetype: 'asc-desafio-dos-legendarios',
      tables: HARD,
      math: { hidden: 0.5 },
      birds: ['yellow', 'black', 'ice', 'blue', 'black'],
      objective: { type: 'enemies', text: 'DESAFÍO ASCENDIDO: cinco pájaros, tablas difíciles y DOS dragones legendarios. ¡Encadena aciertos para tirar sus escudos!' },
      mechanics: [drafts([{ x: 1245, w: 150, top: 430 }]), WAX({ every: 1 }), WINGS(), volc({ every: 2, startTurn: 2, count: 2, xs: [2090, 1620, 1900], max: 2 })],
      blocks: [...rampart(1410, 4), ...a.blocks, box('stone', 1560, a.top), box('stone', 1680, a.top)],
      fin: { spare: 1 },
      enemies: [foe('lavaguard', 1620, G, elite), foe('salamander', 1620, a.top), foe('dragonling', 1900, w.top, { variant: 'legendary' }), foe('armordragon', 2090, w2.top, { variant: 'legendary' }), foe('salamander', 1960, G)],
    },
    w,
    w2,
  );
})();

// Ignar ascendido: cinco fases y el cometa azul. El salón tiene una vela gigante de cera y una salamandra de guardia.
const a15 = {
  ...compose(
    {
      name: 'Ignar, la Llama Eterna',
      archetype: 'asc-jefe-final-cinco-fases',
      math: { hidden: 0.4 },
      birds: ['red', 'yellow', 'blue', 'black', 'ice', 'red', 'yellow', 'black', 'red'],
      objective: { type: 'boss', text: 'JEFE ASCENDIDO: Ignar lanza cometas azules y, cuando parece vencido, RENACE en llamas azules. ¡Cinco fases!' },
      mechanics: [WAX({ every: 0 })],
      blocks: [wax(1300, G, 70, 90), wax(1300, G - 90, 70, 90)],
      enemies: [{ type: 'boss', bossType: 'ignar', variant: 'ascended', x: 2030, y: G - 99 }, foe('fireknight', 1300, G - 180, elite), foe('salamander', 1210, G)],
    },
  ),
  starThresholds: [70000, 135000, 160000],
};

export default {
  '10-1': a1,
  '10-2': a2,
  '10-3': a3,
  '10-4': a4,
  '10-5': a5,
  '10-6': a6,
  '10-7': a7,
  '10-8': a8,
  '10-9': a9,
  '10-10': a10,
  '10-11': a11,
  '10-12': a12,
  '10-13': a13,
  '10-14': a14,
  '10-15': a15,
};
