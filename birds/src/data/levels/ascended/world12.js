// Versiones ASCENDIDAS del mundo 12 — El Universo Legendario (4.0). Dueño: agente `world12`.
// Mapa { idDelNivel: cambios }. Los cambios SUSTITUYEN los campos del nivel base (blocks, enemies, mechanics, birds,
// starThresholds, name, bg, math, objective…). Regla de la petición (§14): NO basta con subir la vida. Cada nivel
// ascendido tiene OTRA estructura, OTRA combinación de enemigos (con variantes élite / ascendida / legendaria y élites
// del marco común), una mecánica u obstáculo que el nivel base no tenía y multiplicaciones más variadas (más factor
// oculto «7 × ? = 56» y tablas difíciles en algunos). El jefe final ascendido usa variant: 'ascended': Astrion gana el
// ataque «Eclipse» y una QUINTA fase («El nacimiento de una estrella»).
//
//   12-1  torre alta + fortín bajo un PLANETA y un soldado ascendido     12-2  DOS murallas y DOS planetas, un devorador
//   12-3  dos órbitas que giran en sentidos contrarios y dos cazadores   12-4  tres alienígenas y un escudo que los tapa
//   12-5  tablas del 11 y del 12, dos robots y un imán                   12-6  meteoritos CADA turno y un explosivo gigante
//   12-7  DOS murallas de luz (un generador detrás de la primera)        12-8  dos imanes que CAMBIAN de polo cada 2 turnos
//   12-9  tres oleadas con agujero negro y robot de élite                12-10 dos agujeros negros en cadena y dos devoradores
//   12-11 tres planetas, torre altísima y un guardián legendario         12-12 dos órbitas sin parar + meteoritos
//   12-13 antesala con dos escudos, imán azul y soldados ascendidos      12-14 desafío: cinco pájaros, robot legendario
//   12-15 Astrion ascendido (cinco fases)
import { G, box, foe, stack } from '../helpers.js';
import { fin, compose } from '../world7.js';
import { tower, fortress, tallTower, platform, hut, wall, gate, phase } from '../prefabs.js';
import { planet, PLANETS, hole, HOLES, METEORS, swall, SHIELDS, shieldGen, orbitPlat, ORBIT, magnet, MAGNETS, rampart, hunter, eater, cguard } from '../world12.js';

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
    name: 'La ciudad de las estrellas ascendida',
    archetype: 'asc-torre-alta-fortin-y-planeta',
    birds: ['red', 'blue', 'yellow', 'black', 'red', 'gravity', 'black', 'red'],
    math: { hidden: 0.4 },
    objective: { type: 'enemies', text: 'ASCENDIDO: un planeta curva tus tiros sobre la ciudad y el soldado del aura turquesa tiene una SEGUNDA VIDA.' },
    mechanics: [PLANETS([planet(1400, 210, { r: 270, pull: 1.5 })])],
    enemies: [foe('starsoldier', 2090, G, asc), cguard(1260, G, 'top')],
  },
  tallTower('wood', 1480, 4, { enemies: ['starsoldier', null, 'bucket', null], roof: 'basic' }),
  fortress('metal', 1820, { cols: 3, floors: 2, cell: 120, mats: ['metal', 'glass'], enemies: [['starsoldier', 'starsoldier', null], ['bucket', null]] }),
);

const a2 = (() => {
  const p = platform(1560, 430, 200);
  return A(
    {
      name: 'El planeta vecino ascendido',
      archetype: 'asc-dos-murallas-dos-planetas',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'gravity', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: dos murallas y dos planetas. Usa el primero para saltar y el segundo para caer… y no dejes comer al devorador.' },
      mechanics: [PLANETS([planet(1400, 190, { r: 260, pull: 1.6 }), planet(1960, 260, { r: 250, pull: 1.5, size: 46 })])],
      blocks: [...rampart(1290, 3), ...rampart(1760, 4)],
      enemies: [foe('starsoldier', 1510, p.top), foe('ancientalien', 1610, p.top), eater(1560, 610), foe('bucket', 1440, G), foe('starsoldier', 1640, G, elite)],
    },
    p,
    fortress('stone', 2010, { cols: 2, floors: 1, cell: 120, enemies: [['starsoldier', 'helmet']] }),
  );
})();

const a3 = (() => {
  const C1 = [1500, 400, 200, 120];
  const C2 = [1960, 400, 200, 120];
  const a = orbitPlat(...C1, 0.25, { w: 160 });
  const b = orbitPlat(...C1, 0.75, { w: 160 });
  const c = orbitPlat(...C2, 0.25, { w: 160, dir: -1 });
  const d = orbitPlat(...C2, 0.75, { w: 160, dir: -1 });
  return A(
    {
      name: 'Tres en órbita ascendido',
      archetype: 'asc-dos-orbitas-contrarias',
      birds: ['red', 'yellow', 'blue', 'red', 'yellow', 'black', 'blue', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: dos órbitas que giran en sentidos contrarios y dos cazadores. ¡Recuerda que cada cazador solo esquiva una vez!' },
      mechanics: [ORBIT({ steps: 4 })],
      blocks: [a, b, c, d],
      enemies: [foe('starsoldier', a.x, a.y - 15, elite), foe('helmet', b.x, b.y - 15), cguard(c.x, c.y - 15, 'top'), foe('bucket', d.x, d.y - 15), hunter(1730, 250, [[1730, 430]]), hunter(1250, 420, [[1250, 580]]), foe('basic', 1730, G)],
    },
    hut('stone', 1260, { enemy: 'starsoldier' }),
    hut('glass', 2140, { enemy: 'bucket' }),
  );
})();

const a4 = (() => {
  const ped = stack('stone', 1190, G, 1);
  return A(
    {
      name: 'El sabio de cristal ascendido',
      archetype: 'asc-tres-sabios-tras-un-escudo',
      birds: ['red', 'yellow', 'blue', 'red', 'ice', 'yellow', 'black', 'red'],
      math: { hidden: 0.4, factorMin: 3 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres alienígenas tras una muralla de luz. Apaga el escudo y distráelos con tus aciertos: ¡lo que levitan se estrella!' },
      mechanics: [SHIELDS([swall(1330, 420, G, 'w12_gen', 3)])],
      blocks: [...ped.blocks, shieldGen(1190, ped.top)],
      enemies: [foe('helmet', 1450, G), foe('ancientalien', 1560, G), foe('bucket', 1670, G), foe('ancientalien', 1790, G, elite), foe('starsoldier', 1880, G), foe('elite_regen', 2100, G)],
    },
    tower('glass', 1990, 3, { mats: ['stone', 'glass', 'glass'], enemies: ['starsoldier', null, 'ancientalien'] }),
  );
})();

const a5 = (() => {
  const door = gate('stone', 1700, G, 240, { w: 26, tag: 'compuerta-estelar', trigger: 'correct:4', lever: { x: 1160, y: G - 40 } });
  return A(
    {
      name: 'Las tablas del 11 y del 12',
      archetype: 'asc-dos-tablas-dos-robots-e-iman',
      tables: [11, 12],
      math: { hidden: 0.2 },
      birds: ['red', 'yellow', 'black', 'red', 'electric', 'yellow', 'black', 'red'],
      objective: { type: 'enemies', text: 'ASCENDIDO: las tablas del 11 y del 12. Dos robots colosales (¡afloja sus tornillos!), una compuerta de cuatro aciertos y un imán.' },
      mechanics: [MAGNETS({ radius: 300 })],
      blocks: [magnet(1960, 330, 1)],
      enemies: [foe('colossusbot', 1330, G), foe('basic', 1520, G), foe('colossusbot', 1830, G, asc)],
      fin: { extra: 8000 },
    },
    door,
    fortress('metal', 2040, { cols: 2, floors: 2, cell: 110, mats: ['metal', 'metal'], enemies: [['starsoldier', 'bucket'], ['helmet']] }),
  );
})();

const a6 = A(
  {
    name: 'Lluvia sobre el cristal ascendida',
    archetype: 'asc-meteoritos-cada-turno',
    birds: ['red', 'yellow', 'blue', 'red', 'black', 'red', 'yellow'],
    math: { hidden: 0.45 },
    objective: { type: 'enemies', text: 'ASCENDIDO: cae un meteorito en CADA turno. Y si vences al explosivo gigante cuando esté rodeado… ¡se lleva a sus vecinos!' },
    mechanics: [METEORS({ every: 1, first: 2, spots: [2090, 1330, 1700, 1500, 1900] })],
    enemies: [foe('elite_bomb', 1700, G), foe('starsoldier', 1560, G), foe('starsoldier', 1840, G)],
  },
  tallTower('stone', 1330, 3, { stoneFloors: 3, enemies: ['bucket', null, 'helmet'], roof: 'basic' }),
  fortress('stone', 1700, { cols: 3, floors: 1, cell: 150, h: 130, enemies: [[null, null, null]] }),
  tower('glass', 2090, 3, { mats: ['stone', 'glass', 'glass'], enemies: ['helmet', 'ancientalien', null], roof: 'bucket' }),
);

const a7 = (() => {
  const p1 = stack('stone', 1180, G, 2);
  const p2 = stack('stone', 1480, G, 1);
  const tw = tower('wood', 2140, 2, { mats: ['stone', 'wood'], enemies: ['starsoldier', null] });
  return A(
    {
      name: 'La muralla de luz ascendida',
      archetype: 'asc-dos-murallas-de-luz',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'black', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: DOS murallas de luz. El generador de la segunda está detrás de la primera… ¡y una racha de 2 las apaga las dos!' },
      mechanics: [SHIELDS([swall(1310, 360, G, 'w12_gen_a', 3), swall(1640, 300, G, 'w12_gen_b', 3)])],
      blocks: [...p1.blocks, shieldGen(1180, p1.top, 'w12_gen_a'), ...p2.blocks, shieldGen(1480, p2.top, 'w12_gen_b')],
      enemies: [cguard(1390, G, 'top'), cguard(1735, G, 'front', elite), cguard(2140, tw.top, 'top')],
    },
    fortress('stone', 1920, { cols: 2, floors: 1, cell: 125, enemies: [['starsoldier', 'bucket']] }),
    tw,
  );
})();

const a8 = A(
  {
    name: 'El gran imán ascendido',
    archetype: 'asc-dos-imanes-que-cambian-de-polo',
    birds: ['red', 'yellow', 'electric', 'red', 'black', 'blue', 'electric', 'red'],
    math: { hidden: 0.4 },
    objective: { type: 'enemies', text: 'ASCENDIDO: dos imanes que cambian de polo cada dos turnos (el aro avisa). Rojo atrae, azul repele: ¡elige bien cuándo tocarlos!' },
    mechanics: [MAGNETS({ radius: 290, flip: 2 })],
    blocks: [magnet(1480, 280, 1), magnet(1990, 300, -1)],
    enemies: [foe('colossusbot', 1740, G), foe('starsoldier', 1345, G, asc)],
  },
  tallTower('metal', 1480, 3, { stoneFloors: 0, mats: ['metal', 'metal', 'metal'], enemies: ['starsoldier', 'bucket', null], roof: 'helmet' }),
  fortress('metal', 1990, { cols: 2, floors: 2, cell: 120, enemies: [['starsoldier', 'cosmicguard'], ['bucket']] }),
  wall('glass', 1260, 1, 3),
);

const a9 = (() => {
  const p2 = platform(1560, 470, 240);
  const w2 = phase(
    'El núcleo galáctico',
    p2,
    fortress('stone', 1960, { cols: 2, floors: 2, cell: 120, mats: ['stone', 'glass'], enemies: [['starsoldier', null], ['helmet']] }),
    { blocks: [], enemies: [eater(1560, 280), foe('ancientalien', 1500, p2.top), foe('bucket', 1620, p2.top), foe('basic', 1420, G)], mechanics: [HOLES([hole(1000, 250, 9, -6, { r: 220, pull: 1.8 })], { hint: false })] },
    { birds: ['red', 'yellow', 'ice', 'blue', 'black'], scenery: 'w12_core' },
  );
  const w3 = phase(
    'El trono del universo',
    tower('stone', 1300, 2, { enemies: ['starsoldier', null], roof: 'bucket' }),
    fortress('metal', 1790, { cols: 2, floors: 2, cell: 130, h: 104, mats: ['metal', 'glass'], enemies: [[null, 'starsoldier'], ['cosmicguard']] }),
    { blocks: [], enemies: [foe('colossusbot', 1520, G, elite), hunter(2040, 380, [[2040, 560]]), foe('starsoldier', 2080, G, asc)] },
    { birds: ['black', 'red', 'yellow', 'meteor', 'black', 'red'], scenery: 'w12_throne' },
  );
  return A(
    {
      name: 'Asalto en tres órbitas ascendido',
      archetype: 'asc-tres-oleadas-con-jefe-de-oleada',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'ASCENDIDO: tres oleadas. En la segunda hay un agujero negro; en la tercera manda un robot colosal de élite.' },
      phases: [w2, w3],
      enemies: [cguard(2060, G, 'front', elite)],
      fin: { extra: 10000 },
    },
    tallTower('wood', 1400, 3, { enemies: ['starsoldier', null, 'basic'], roof: 'bucket' }),
    fortress('glass', 1800, { cols: 2, floors: 1, cell: 120, enemies: [['starsoldier', 'helmet']] }),
  );
})();

const a10 = (() => {
  const p = platform(1950, 400, 240);
  return A(
    {
      name: 'El devorador ascendido',
      archetype: 'asc-dos-agujeros-en-cadena',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'black', 'red'],
      math: { hidden: 0.45 },
      objective: { type: 'enemies', text: 'ASCENDIDO: dos agujeros negros. El primero te lanza por encima de la muralla; el segundo, hacia abajo. Y hay DOS devoradores hambrientos.' },
      mechanics: [HOLES([hole(980, 440, 9, -13), hole(1640, 160, 4, 13, { r: 210, pull: 1.8 })])],
      blocks: rampart(1380, 5),
      enemies: [eater(1560, 520), eater(1715, 440), foe('starsoldier', 1890, p.top), foe('starsoldier', 2010, p.top, elite), foe('ancientalien', 2100, G)],
    },
    p,
    fortress('stone', 1760, { cols: 2, floors: 1, cell: 120, enemies: [['helmet', 'bucket']] }),
  );
})();

const a11 = A(
  {
    name: 'Danza de planetas ascendida',
    archetype: 'asc-tres-planetas-y-torre-altisima',
    math: { hidden: 0.45, factorMin: 3 },
    tables: HARD,
    birds: ['red', 'yellow', 'blue', 'gravity', 'red', 'black', 'yellow', 'meteor', 'red'],
    objective: { type: 'enemies', text: 'ASCENDIDO: tres planetas, las tablas más difíciles y un guardián LEGENDARIO: dos aciertos seguidos tiran su escudo dorado.' },
    mechanics: [PLANETS([planet(1150, 330, { r: 240, pull: 1.4 }), planet(1500, 130, { r: 240, pull: 1.5, size: 44 }), planet(2130, 300, { r: 250, pull: 1.6, size: 48 })])],
    enemies: [cguard(1290, G, 'front', legend), foe('ancientalien', 2000, G), foe('starsoldier', 2090, G)],
  },
  tallTower('wood', 1760, 5, { enemies: ['starsoldier', null, 'bucket', null, 'helmet'], roof: 'basic' }),
  hut('stone', 1500, { enemy: 'starsoldier' }),
);

const a12 = (() => {
  const C1 = [1480, 380, 190, 110];
  const C2 = [2000, 340, 180, 110];
  const a = orbitPlat(...C1, 0, { w: 160 });
  const b = orbitPlat(...C1, 0.5, { w: 160 });
  const c = orbitPlat(...C2, 0.5, { w: 160, dir: -1 });
  return A(
    {
      name: 'El corazón de la galaxia ascendido',
      archetype: 'asc-dos-orbitas-continuas-y-meteoritos',
      math: { hidden: 0.45 },
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'meteor', 'yellow', 'black', 'red'],
      objective: { type: 'enemies', text: 'ASCENDIDO: dos órbitas que no paran, dos devoradores en el centro y meteoritos cada tres turnos. ¡Tus aciertos apuntan los meteoritos!' },
      mechanics: [ORBIT({ mode: 'spin', period: 24000 }), METEORS({ every: 3, spots: [1480, 2000, 1740] })],
      blocks: [a, b, c],
      enemies: [eater(1480, 380), eater(2000, 340), cguard(a.x, a.y - 15, 'top', elite), foe('starsoldier', b.x, b.y - 15), foe('helmet', c.x, c.y - 15), foe('colossusbot', 1740, G)],
    },
    hut('metal', 1480, { enemy: 'starsoldier' }),
    hut('metal', 2000, { enemy: 'starsoldier' }),
    wall('stone', 1250, 1, 2),
  );
})();

const a13 = (() => {
  const p1 = stack('stone', 1180, G, 2);
  const p2 = stack('stone', 2090, G, 3);
  return A(
    {
      name: 'La antesala del trono ascendida',
      archetype: 'asc-gran-fortaleza-con-dos-escudos',
      math: { hidden: 0.45 },
      birds: ['red', 'yellow', 'black', 'blue', 'red', 'electric', 'black', 'meteor', 'red'],
      objective: { type: 'enemies', text: 'ASCENDIDO: dos escudos (el segundo generador está al fondo), un imán AZUL que repele y soldados con segunda vida. ¡Todo lo que sabes!' },
      mechanics: [SHIELDS([swall(1310, 400, G, 'w12_gen_a', 3), swall(1560, 120, 520, 'w12_gen_b', 3)]), MAGNETS({ radius: 300, flip: 3 }), METEORS({ every: 2, spots: [1800, 1990, 1440] })],
      blocks: [...p1.blocks, shieldGen(1180, p1.top, 'w12_gen_a'), ...p2.blocks, shieldGen(2090, p2.top, 'w12_gen_b'), magnet(1800, 270, -1)],
      enemies: [foe('colossusbot', 1440, G, elite), foe('starsoldier', 1600, G, asc)],
    },
    fortress('metal', 1800, { cols: 2, floors: 2, cell: 124, enemies: [['starsoldier', 'cosmicguard'], ['bucket']] }),
    tower('stone', 1990, 2, { enemies: ['starsoldier', null], roof: 'helmet' }),
  );
})();

const a14 = (() => {
  const C = [1620, 380, 210, 120];
  const a = orbitPlat(...C, 0, { w: 160 });
  const b = orbitPlat(...C, 0.5, { w: 160 });
  return A(
    {
      name: 'La prueba de las estrellas ascendida',
      archetype: 'asc-desafio-cinco-pajaros',
      math: { hidden: 0.5 },
      tables: HARD,
      birds: ['yellow', 'black', 'meteor', 'blue', 'black'],
      objective: { type: 'enemies', text: 'DESAFÍO ASCENDIDO: cinco pájaros y las tablas difíciles. Tus aciertos lo son todo: aflojan al robot legendario y apuntan los meteoritos.' },
      mechanics: [ORBIT({ steps: 4 }), METEORS({ every: 2, first: 1, spots: [1930, 1620, 2130] }), PLANETS([planet(1150, 240, { r: 240, pull: 1.5 })])],
      blocks: [a, b],
      enemies: [foe('starsoldier', a.x, a.y - 15, asc), foe('bucket', b.x, b.y - 15), foe('colossusbot', 1930, G, legend), eater(2030, 420)],
      fin: { spare: 1 },
    },
    hut('glass', 1360, { enemy: 'starsoldier' }),
    wall('glass', 2130, 1, 2),
  );
})();

// 12-15: Astrion ASCENDIDO (cinco fases y «Eclipse»). La arena cambia: una plataforma orbital con un guardián y una
// torre de metal con soldados de segunda vida.
const a15 = (() => {
  const o = orbitPlat(1340, 400, 150, 90, 0.5, { w: 160 });
  return compose(
    {
      name: 'Astrion, el Dios de las Estrellas (ascendido)',
      archetype: 'asc-jefe-final-cinco-fases',
      math: { hidden: 0.45 },
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'meteor', 'yellow', 'ice', 'black', 'red'],
      objective: { type: 'boss', text: 'ASCENDIDO: Astrion tiene CINCO fases y un ataque nuevo, el Eclipse. Cuando nazca la estrella… ¡solo tus aciertos podrán apagarla!' },
      starThresholds: [55000, 90000, 118000],
      mechanics: [ORBIT({ steps: 4, hint: false })],
      blocks: [o, box('metal', 1500, G), box('metal', 1500, G - 44)],
      enemies: [{ type: 'boss', bossType: 'astrion', x: 1960, y: G - 101, variant: 'ascended' }, cguard(o.x, o.y - 15, 'front'), foe('starsoldier', 1400, G, asc)],
    },
    tower('metal', 1240, 2, { mats: ['metal', 'glass'], enemies: ['starsoldier', null], roof: 'bucket' }),
  );
})();

export default {
  '12-1': a1,
  '12-2': a2,
  '12-3': a3,
  '12-4': a4,
  '12-5': a5,
  '12-6': a6,
  '12-7': a7,
  '12-8': a8,
  '12-9': a9,
  '12-10': a10,
  '12-11': a11,
  '12-12': a12,
  '12-13': a13,
  '12-14': a14,
  '12-15': a15,
};
