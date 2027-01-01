// Mundo 8 — GALAXIA MULTIPLICADORA. 14 niveles. Todas las tablas del 2 al 12 (foco en 7, 8, 9, 11 y 12).
//
// REDISEÑO 3.0 (agente levels-78). Se conservan ids, nombres, tipo (kind), tablas, tipo de objetivo, jefes
// y las mecánicas propias del mundo (gravedad baja, plataformas con propulsores, lluvia de meteoritos,
// imanes, campo de energía con generadores, barreras móviles). Cada nivel tiene una CONFIGURACIÓN distinta:
//   8-1  asteroide y casetas (zonas separadas, sencillo)     8-2  FORTALEZA VERTICAL bajo los meteoritos
//   8-3  plataformas con propulsores + araña mecánica        8-4  ANTENA ALTÍSIMA + robot perforador + gravedad lunar (evento)
//   8-5  JEFE Robot Destructor 2.0                           8-6  cráteres SUBTERRÁNEOS + gólem de cristal + gigante (encuentro)
//   8-7  ESPECIAL imanes + bola COLGADA                      8-8  campo de energía (ESCUDO) y baliza secreta
//   8-9  aspa GIRATORIA + puerta móvil + chamán de hielo     8-10 ESPECIAL gravedad cero con POZO DE GRAVEDAD
//   8-11 gigante bajo la roca colgada + GUARDIÁN DE ESCUDO   8-12 DESAFÍO de los DOS NÚCLEOS
//   8-13 DOS FASES: el campo de energía y el reactor de TRES NÚCLEOS (meteoritos)   8-14 JEFE FINAL Emperador Galáctico
// Enemigos 3.0 presentados de uno en uno: araña mecánica (8-3), robot perforador (8-4), gólem de cristal
// (8-6), chamán de hielo (8-9), guardián de escudo (8-11), mago dimensional (8-13, fase 2).
// Escenarios (level.scenery): w8_meteors · w8_station · w8_robot · w8_moon · alienplanet · galaxy · w8_core
// (nunca más de 2 seguidos iguales; se usan los 7).
// Secretos que se descubren desde aquí (data/levels/secret/world8.js):
//   8-S1 (desafío)    3 estrellas en 8-1, 8-2 y 8-3
//   8-S2 (legendario) vencer al gigante dormilón que cae en 8-6 (u 80.000 puntos en 8-13)
//   8-S3 (oculto)     el cristal escondido en la baliza alienígena de 8-8 (objeto oculto)
// El objeto secreto 2.0 de 8-3 (Cohete de juguete) sigue igual (posición automática alcanzable).
//
// Reglas de diseño (comprobadas en QA con Playwright):
//  - Todo apoyado con las ayudas de helpers.js / prefabs.js: nada se mueve al empezar.
//  - Las plataformas flotantes (tag 'float') y los obstáculos (tag 'obstacle') son estáticos y se mueven
//    despacio solo mientras el jugador apunta o el pájaro vuela; las estructuras de encima no se sueltan.
//  - Con gravedad baja los pájaros vuelan más lejos: launchScale < 1 y la trayectoria prevista lo muestra.
//  - Pájaros: refuerzo en los niveles de jefe = questionsToDefeat + 1 (y BossBase añade refuerzos).

import { G, T, post, beam, box, foe, frame, stack } from './helpers.js';
import { build } from './world4.js';
import { fin, compose } from './world7.js';
import { tower, fortress, tallTower, platform, wreckingBall, pitBunker, coreCell, cores, rotor, gravityField, phase } from './prefabs.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const tagged = (list, tag) => build(list).map((b) => ({ ...b, tag }));

// ---------------------------------------------------------------------------
// Ayudas del mundo 8
// ---------------------------------------------------------------------------
/** Plataforma flotante cinemática (estática, invulnerable). Devuelve {blocks, top} (apoyar encima con top) */
const plat = (x, y, w, move) => ({
  blocks: [{ m: 'metal', x, y, w, h: 22, static: true, invulnerable: true, tag: 'float', texture: 'fx_w8_platform', move }],
  top: y - 11,
});
/** Muro de energía vertical (tag 'field') apoyado en `base` */
const field = (x, base, h, w = 28) => ({ m: 'glass', x, y: base - h / 2, w, h, static: true, invulnerable: true, tag: 'field', texture: 'fx_w8_field' });
/** Techo de energía horizontal (tag 'field') con su cara inferior en `bottom` */
const fieldRoof = (x, bottom, w, h = 24) => ({ m: 'glass', x, y: bottom - h / 2, w, h, static: true, invulnerable: true, tag: 'field', texture: 'fx_w8_field' });
/** Generador del campo de energía (frágil) apoyado en `base` */
const gen = (x, base, s = 50) => ({ m: 'glass', x, y: base - s / 2, w: s, h: s, hp: 22, tag: 'generator', texture: 'fx_w8_generator' });
/** Pilar estático (soporte de imanes) */
const pylon = (x, base, h, w = 30) => ({ m: 'metal', x, y: base - h / 2, w, h, static: true, invulnerable: true, tag: 'pylon' });
/** Imán estático (rompible) apoyado en `base`; polarity 1 = atrae, -1 = repele */
const magnet = (x, base, polarity = 1, s = 64) => ({ m: 'metal', x, y: base - s / 2, w: s, h: s, static: true, hp: 110, tag: 'magnet', texture: 'fx_w8_magnet', polarity });
/** Barrera móvil (tag 'obstacle') */
const bar = (x, y, w, h, move) => ({ m: 'metal', x, y, w, h, static: true, invulnerable: true, tag: 'obstacle', texture: 'fx_w8_obstacle', move });
/** Enemigo volador colocado en el aire (dron) */
const fly = (type, x, y, behavior) => ({ type, x, y, ...(behavior ? { behavior } : {}) });

const SKY = { type: 'spaceSky' };
const LOW = { type: 'lowGravity' };
const fin8 = (level) => fin(level, { spare: 1 });

// ---------------------------------------------------------------------------
// 8-1: Despegue galáctico. Primera vez con poca gravedad. ZONAS SEPARADAS y sencillas: la caseta de metal,
// el asteroide (una roca en el aire que no se rompe) y la torreta del fondo. Alienígena y robot explorador.
// ---------------------------------------------------------------------------
const l1 = (() => {
  const a = frame('metal', 1420, G, 150, 100);
  const rock = platform(1760, 610, 220);
  const b = frame('glass', 1760, rock.top, 150, 90);
  const c = stack('metal', 2080, G, 2, 50);
  return fin(
    compose(
      {
        id: '8-1',
        name: 'Despegue galáctico',
        kind: 'normal',
        archetype: 'asteroide-y-casetas',
        scenery: 'w8_meteors',
        birds: ['red', 'gravity', 'yellow', 'red', 'red'],
        tables: [11],
        objective: { type: 'enemies', text: '¡Bienvenido a la galaxia! Aquí hay poca gravedad: los pájaros vuelan más lejos. Mira bien la trayectoria' },
        boss: false,
        gravity: { x: 0, y: 0.62 },
        launchScale: 0.84,
        mechanics: [SKY, LOW],
        blocks: build(a, box('glass', 1420, a.top, 44), b, c),
        enemies: [foe('robotscout', 1420, G), foe('basic', 1760, rock.top), foe('alien', 1590, G), foe('helmet', 2080, c.top)],
        pickups: [{ id: '8-1:gema', type: 'gem', variant: 'green', pos: { x: 1930, y: 470 }, name: 'Esmeralda espacial', hint: 'Flota entre el asteroide y la torreta del fondo en Despegue galáctico (8-1).' }],
      },
      rock,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 8-2: Lluvia de meteoritos. FORTALEZA VERTICAL de varias celdas: al final de cada turno caen meteoritos
// avisados que la van rompiendo. Al fondo, un refugio de cristal con TNT.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const fort = fortress('stone', 1690, { cols: 3, floors: 2, cell: 130, h: 100, mats: ['stone', 'wood'], enemies: [['basic', 'robotscout', 'basic'], ['bucket', null]] });
  const t3 = frame('glass', 2090, G, 130, 100);
  return fin(
    compose(
      {
        id: '8-2',
        name: 'Lluvia de meteoritos',
        kind: 'normal',
        archetype: 'fortaleza-bajo-los-meteoritos',
        scenery: 'w8_meteors',
        birds: ['red', 'meteor', 'blue', 'yellow', 'red', 'red'],
        tables: [12],
        objective: { type: 'enemies', text: '¡Cuidado, caen meteoritos! El anillo rojo avisa dónde caerán… ¡y te ayudan a romper la fortaleza!' },
        boss: false,
        gravity: { x: 0, y: 0.7 },
        launchScale: 0.88,
        mechanics: [SKY, LOW, { type: 'meteorShower', count: 2, damage: 45 }],
        blocks: build(t3, box('tnt', 2090, t3.top, 44)),
        enemies: [foe('alien', 2090, G)],
        pickups: [{ id: '8-2:llave', type: 'key', pos: { x: 1320, y: 540 }, name: 'Llave de meteorito', hint: 'Flota delante de la fortaleza de Lluvia de meteoritos (8-2), a media altura.' }],
      },
      fort,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 8-3: Plataformas flotantes en la estación espacial (con propulsores: suben, bajan y van de lado).
// Se presenta la ARAÑA MECÁNICA: cuelga de un hilo; córtalo y se estropea al caer.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const p1 = plat(1470, 600, 220, { type: 'linear', dx: 0, dy: -40, period: 7000 });
  const f1 = frame('wood', 1470, p1.top, 170, 90);
  const p2 = plat(1990, 520, 200, { type: 'linear', dx: -60, dy: 0, period: 9000 });
  const f2 = frame('stone', 1990, p2.top, 150, 80);
  const g = stack('metal', 1730, G, 2, 50);
  return fin8({
    id: '8-3',
    name: 'Plataformas flotantes',
    kind: 'normal',
    archetype: 'plataformas-con-propulsores',
    scenery: 'w8_station',
    birds: ['red', 'blue', 'yellow', 'gravity', 'red', 'red'],
    tables: [7],
    objective: { type: 'enemies', text: 'Las plataformas flotan con sus propulsores: ¡espera el momento justo! Corta el hilo de la araña mecánica.' },
    boss: false,
    gravity: { x: 0, y: 0.66 },
    launchScale: 0.85,
    mechanics: [SKY, LOW, { type: 'floatingPlatform' }],
    blocks: build(p1, f1, box('glass', 1470, f1.top, 44), p2, f2, g),
    enemies: [foe('alien', 1470, p1.top), foe('basic', 1990, p2.top), foe('helmet', 1730, g.top), foe('robotscout', 1870, G), { type: 'spiderbot', x: 1730, y: 400 }],
  });
})();

// ---------------------------------------------------------------------------
// 8-4: Patrulla robótica. TORRE MUY ALTA de precisión (la antena del Planeta Robot, cinco pisos) vigilada
// por drones. Se presenta el ROBOT PERFORADOR: excava y rompe desde abajo… ¡incluso su propia antena!
// En el 3.er turno la gravedad se vuelve lunar durante dos disparos (evento solo de la galaxia).
// ---------------------------------------------------------------------------
const l4 = (() => {
  const tw = tallTower('wood', 1740, 5, { mats: ['stone', 'stone', 'wood', 'wood', 'glass'], enemies: ['robotscout', null, 'basic', null, 'bucket'] });
  const a = frame('metal', 1400, G, 150, 100);
  return fin(
    compose(
      {
        id: '8-4',
        name: 'Patrulla robótica',
        kind: 'normal',
        archetype: 'antena-altísima-con-drones',
        scenery: 'w8_robot',
        birds: ['red', 'yellow', 'electric', 'blue', 'red', 'black'],
        tables: [8],
        objective: { type: 'enemies', text: '¡Drones a la vista! Tócalos en el aire y caerán. El robot perforador excava: dale cuando asome.' },
        boss: false,
        gravity: { x: 0, y: 0.75 },
        launchScale: 0.9,
        mechanics: [SKY, LOW],
        blocks: build(a),
        enemies: [
          foe('robotscout', 1400, G),
          fly('drone', 1560, 430, { id: 'hover', range: 80, amp: 36 }),
          fly('drone', 2010, 330, { id: 'hover', range: 70, amp: 30, phase: 2 }),
          foe('drillbot', 2080, G),
        ],
        events: [{ type: 'lowGravity', when: { turn: 3 } }],
      },
      tw,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 8-5: JEFE INTERMEDIO — ¡El Robot Destructor vuelve! (revancha en el Planeta Robot)
// ---------------------------------------------------------------------------
const l5 = (() => {
  const plat0 = frame('metal', 1850, G, 300, 120, { pw: 30, bh: 26 }); // top 654
  const canH = 250;
  const canB = plat0.top - canH; // 404
  const L1 = frame('stone', 1450, G, 150, 110, { pw: 24 }); // top 668
  const L2 = frame('wood', 1450, L1.top, 140, 100); // top 546
  const R = frame('metal', 2160, G, 120, 110); // top 668
  return {
    id: '8-5',
    name: '¡El Robot Destructor vuelve!',
    kind: 'boss',
    archetype: 'jefe-robot-destructor',
    scenery: 'w8_robot',
    birds: ['electric', 'red', 'meteor', 'blue', 'electric', 'yellow', 'red'],
    tables: [7, 8],
    objective: { type: 'enemies', text: '¡El Robot Destructor quiere la revancha! Acierta para golpearlo y usa el rayo de Chispa contra su escudo' },
    boss: true,
    starThresholds: [34000, 70000, 78000],
    mechanics: [SKY],
    blocks: build(
      plat0,
      box('tnt', 1790, G, 48),
      box('tnt', 1910, G, 48),
      post('metal', 1717, plat0.top, canH, 26),
      post('metal', 1983, plat0.top, canH, 26),
      beam('metal', 1850, canB, 300),
      L1,
      L2,
      box('glass', 1450, L2.top, 44),
      R,
      box('tnt', 1600, G, 48),
    ),
    enemies: [
      { type: 'boss', bossType: 'robot', x: 1850, y: plat0.top - 80, hp: 750, questionsToDefeat: 6, bossName: 'ROBOT DESTRUCTOR 2.0' },
      foe('robotscout', 1450, G),
      foe('basic', 1450, L1.top),
      foe('robotscout', 1850, G),
      foe('helmet', 2160, R.top),
      fly('drone', 2160, 420, { id: 'hover', range: 60, amp: 30 }),
    ],
    pickups: [{ id: '8-5:reliquia', type: 'relic', pos: { x: 1280, y: 430 }, name: 'Tuerca del Robot Destructor', hint: 'Flota delante de la torre de entrada, en la revancha del Robot Destructor (8-5).' }],
  };
})();

// ---------------------------------------------------------------------------
// 8-6: La luna cristalina. FORTALEZAS SUBTERRÁNEAS: dos cráteres (uno tapado con hielo) y una aguja de hielo
// y cristal entre ellos. Se presenta el GÓLEM DE CRISTAL (hay que darle dos turnos seguidos). En el 2.º
// turno cae del cielo el gigante dormilón: vencerlo descubre un nivel legendario (8-S2).
// ---------------------------------------------------------------------------
const l6 = (() => {
  const c1 = pitBunker(1440, { width: 240, depth: 90, lidM: 'ice', tag: 'tapa-de-hielo' });
  const tw = tower('glass', 1670, 2, { span: 130, h: [100, 86], mats: ['ice', 'glass'], enemies: [null, 'bucket'] });
  const c2 = pitBunker(1890, { width: 190, depth: 90, lid: false, enemies: ['basic'] });
  return fin(
    compose(
      {
        id: '8-6',
        name: 'La luna cristalina',
        kind: 'normal',
        archetype: 'cráteres-lunares',
        scenery: 'w8_moon',
        birds: ['ice', 'red', 'blue', 'yellow', 'gravity', 'red', 'black'],
        tables: [9],
        objective: { type: 'enemies', text: 'Los alienígenas se esconden en los cráteres: ¡rompe la tapa de hielo y haz estallar el TNT! Al gólem de cristal hay que darle dos turnos seguidos.' },
        boss: false,
        gravity: { x: 0, y: 0.56 },
        launchScale: 0.8,
        mechanics: [SKY, LOW],
        blocks: [box('tnt', 1440, G + 90, 40)],
        enemies: [foe('alien', 1382, G + 90), foe('alien', 1498, G + 90), foe('crystalgolem', 2130, G)],
        encounters: [{ id: 'ogre', when: { turn: 2 }, pos: { x: 1240 } }],
      },
      c1,
      tw,
      c2,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 8-7 (ESPECIAL): Imanes espaciales. El imán rojo atrae al pájaro, el azul lo empuja. ESTRUCTURA
// SUSPENDIDA: una gran bola de piedra cuelga sobre el búnker del robot blindado: corta la cuerda.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const t = frame('metal', 1740, G, 180, 110); // top 668
  const s = stack('metal', 2170, G, 2, 44); // top 712
  const ball = wreckingBall(1740, 330, { s: 76, tag: 'bola-de-la-estacion' });
  const hL = 230,
    hR = 250;
  return fin(
    compose(
      {
        id: '8-7',
        name: 'Imanes espaciales',
        kind: 'special',
        archetype: 'imanes-y-bola-colgada',
        scenery: 'w8_station',
        birds: ['electric', 'red', 'electric', 'meteor', 'blue', 'red'],
        tables: [11, 12],
        objective: { type: 'enemies', text: '¡Nivel especial! El imán ROJO atrae a los pájaros y el AZUL los empuja. Corta la cuerda de la bola: ¡caerá sobre el búnker!' },
        boss: false,
        gravity: { x: 0, y: 0.8 },
        launchScale: 0.92,
        mechanics: [SKY, LOW, { type: 'magneticBlock', radius: 290 }],
        blocks: build(pylon(1450, G, hL), magnet(1450, G - hL, -1), pylon(1990, G, hR), magnet(1990, G - hR, 1), t, s),
        enemies: [foe('armoredrobot', 1740, G), foe('robotscout', 1740, t.top), foe('helmet', 2170, s.top), foe('basic', 1600, G)],
      },
      ball,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 8-8: El campo de energía. ESTRUCTURA PROTEGIDA POR UN ESCUDO: rompe los 2 generadores o consigue una
// racha de 3 aciertos. Al fondo, la baliza alienígena de cristal esconde algo… (lleva a 8-S3).
// ---------------------------------------------------------------------------
const l8 = (() => {
  const wh = 250;
  const inner = frame('wood', 1810, G, 180, 110); // top 668
  const gt = stack('metal', 2120, G, 3, 46); // top 662
  return fin8({
    id: '8-8',
    name: 'El campo de energía',
    kind: 'normal',
    archetype: 'campo-de-energía-con-generadores',
    scenery: 'alienplanet',
    birds: ['red', 'yellow', 'blue', 'electric', 'red', 'black'],
    tables: [6, 7],
    objective: { type: 'enemies', text: 'Un campo de energía protege a los gremlins. ¡Rompe los 2 generadores o consigue una racha de 3 aciertos!' },
    boss: false,
    gravity: { x: 0, y: 0.75 },
    launchScale: 0.9,
    mechanics: [SKY, LOW, { type: 'energyField', streak: 3 }],
    blocks: build(field(1640, G, wh), field(2000, G, wh), fieldRoof(1820, G - wh, 384), inner, gen(1450, G), gt, gen(2120, gt.top), tagged(stack('glass', 2222, G, 2, 44), 'baliza-alienigena')),
    enemies: [foe('basic', 1810, G), foe('helmet', 1810, inner.top), foe('bucket', 1945, G), fly('drone', 1820, 430, { id: 'hover', range: 120, amp: 30 }), foe('alien', 1290, G)],
    structures: [{ tag: 'baliza-alienigena', name: 'La baliza alienígena' }],
    pickups: [{ id: '8-8:baliza', type: 'relic', pos: { x: 2222, y: G - 50 }, hiddenBehind: 'baliza-alienigena', name: 'Cristal de la baliza', hint: 'Al fondo del campo de energía (8-8) hay una baliza de cristal. Rómpela y recoge lo que guarda.' }],
  });
})();

// ---------------------------------------------------------------------------
// 8-9: Barreras giratorias. PLATAFORMA GIRATORIA (un aspa sobre su eje) y una puerta que sube y baja.
// Se presenta el CHAMÁN DE HIELO: congela los bloques cercanos (resbalan y se rompen fácil).
// En el 3.er turno cae una caja de ayuda.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const rot = rotor(1400, 540, { w: 240, speed: 0.8 });
  const tw = tower('wood', 1860, 2, { span: 160, h: [110, 90], enemies: ['basic', 'robotscout'] });
  const b = frame('glass', 2130, G, 140, 110);
  return fin(
    compose(
      {
        id: '8-9',
        name: 'Barreras giratorias',
        kind: 'normal',
        archetype: 'aspa-giratoria-y-puerta-móvil',
        scenery: 'w8_robot',
        birds: ['red', 'blue', 'ninja', 'yellow', 'black', 'red'],
        tables: [8, 9],
        objective: { type: 'enemies', text: 'El aspa gira y la puerta sube y baja: ¡lanza en el momento justo! El chamán convierte los bloques en hielo.' },
        boss: false,
        gravity: { x: 0, y: 0.72 },
        launchScale: 0.9,
        mechanics: [SKY, LOW, { type: 'movingObstacle' }],
        blocks: build(bar(1620, 470, 26, 150, { type: 'linear', dx: 0, dy: 170, period: 4600 }), box('tnt', 1730, G, 44), b),
        enemies: [foe('iceshaman', 1995, G), foe('bucket', 2130, G), foe('alien', 2130, b.top)],
        events: [{ type: 'supplyDrop', when: { turn: 3 } }],
      },
      rot,
      tw,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 8-10 (ESPECIAL): Gravedad cero. Casi sin gravedad… salvo en el POZO DE GRAVEDAD naranja del centro
// (ZONA DE GRAVEDAD DIFERENTE), donde todo pesa mucho más. Dos plataformas flotantes y un dron.
// Los tiros altos pasan por encima del pozo; justo sobre él flota un fragmento del Sello del Fénix.
// ---------------------------------------------------------------------------
const l10 = (() => {
  const p1 = plat(1420, 590, 200, { type: 'linear', dx: 0, dy: -50, period: 8000 }); // top 579
  const f1 = frame('wood', 1420, p1.top, 150, 90);
  const f2 = frame('stone', 1760, G, 160, 100);
  const p3 = plat(2100, 610, 220, { type: 'linear', dx: 0, dy: -40, period: 6000, phase: 3000 }); // top 599
  const f3 = frame('glass', 2100, p3.top, 160, 90);
  return fin(
    compose(
      {
        id: '8-10',
        name: 'Gravedad cero',
        kind: 'special',
        archetype: 'gravedad-cero-con-pozo',
        scenery: 'w8_moon',
        birds: ['gravity', 'red', 'yellow', 'blue', 'red', 'red'],
        tables: [11],
        objective: { type: 'enemies', text: '¡Nivel especial! Casi no hay gravedad: los pájaros vuelan casi rectos… salvo en el pozo naranja, donde todo pesa mucho. ¡Pasa por encima!' },
        boss: false,
        gravity: { x: 0, y: 0.38 },
        launchScale: 0.72,
        mechanics: [SKY, { type: 'lowGravity', motes: 26 }, { type: 'floatingPlatform' }],
        blocks: build(p1, f1, f2, p3, f3),
        enemies: [foe('alien', 1420, p1.top), foe('basic', 1760, G), foe('alien', 1760, f2.top), foe('alien', 2100, p3.top), fly('drone', 1580, 430, { id: 'hover', range: 40, amp: 24 })],
        pickups: [{ id: '8-10:fragmento', type: 'fragment', pos: { x: 1760, y: 380 }, name: 'Fragmento de la luna', hint: 'Flota justo encima del pozo de gravedad naranja de Gravedad cero (8-10).' }],
      },
      gravityField(1760, 610, 230, 380, 2.2, { color: 0xffab91 }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 8-11: El alienígena gigante. Una roca enorme cuelga justo encima de él: corta la cuerda (los bloques le
// duelen el doble). Se presenta el GUARDIÁN DE ESCUDO: su cúpula azul protege a los que tiene cerca
// (ENEMIGOS QUE SE PROTEGEN); véncelo primero o encadena 2 aciertos.
// ---------------------------------------------------------------------------
const l11 = (() => {
  const a = frame('wood', 1400, G, 140, 100); // top 678
  const c = frame('glass', 2165, G, 130, 100);
  const rock = wreckingBall(1700, 370, { s: 96, tag: 'roca-colgada' });
  return fin(
    compose(
      {
        id: '8-11',
        name: 'El alienígena gigante',
        kind: 'normal',
        archetype: 'gigante-bajo-la-roca-y-cúpula',
        scenery: 'alienplanet',
        birds: ['red', 'meteor', 'gravity', 'yellow', 'blue', 'red'],
        tables: [12],
        objective: { type: 'enemies', text: 'El gigante hace flotar a los pájaros con su aura. ¡Corta la cuerda y la roca le caerá encima! El guardián protege a sus amigos con su cúpula.' },
        boss: false,
        gravity: { x: 0, y: 0.62 },
        launchScale: 0.85,
        mechanics: [SKY, LOW],
        blocks: build(a, box('glass', 1400, a.top, 40), c),
        enemies: [foe('giantalien', 1700, G), foe('alien', 1400, a.top - 40), foe('alien', 1935, G), foe('shieldguard', 2045, G), foe('basic', 2165, G)],
      },
      rock,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 8-12 (DESAFÍO, opcional): solo 3 pájaros, todas las tablas, meteoritos y un aspa giratoria.
// FORTALEZA CON VARIOS NÚCLEOS: al destruir los DOS núcleos de energía, todos los robots se apagan.
// Reto extra (fewBirds): ganar usando solo 2 de los 3 pájaros.
// ---------------------------------------------------------------------------
const l12 = (() => {
  const a = coreCell('glass', 1610);
  const isle = platform(1960, G - 150 + T / 2, 230, { m: 'stone' });
  const b = coreCell('wood', 1960, { base: G - 150 });
  return fin(
    compose(
      {
        id: '8-12',
        name: 'Desafío de la galaxia',
        kind: 'challenge',
        optional: true,
        archetype: 'desafío-de-los-dos-núcleos',
        scenery: 'galaxy',
        birds: ['red', 'meteor', 'electric'],
        tables: ALL,
        objective: { type: 'fewBirds', value: 2, text: '¡Desafío! Solo 3 pájaros y todas las tablas. Destruye los 2 núcleos de energía y los robots se apagarán. ¿Puedes con solo 2?' },
        boss: false,
        starThresholds: [14000, 26000, 36000],
        gravity: { x: 0, y: 0.66 },
        launchScale: 0.86,
        mechanics: [SKY, LOW, { type: 'meteorShower', count: 1, damage: 35 }],
        blocks: build(box('tnt', 1480, G, 44)),
        enemies: [foe('armoredrobot', 1790, G), foe('alien', 2160, G)],
      },
      rotor(1330, 540, { w: 200, speed: -1.0 }),
      a,
      isle,
      b,
      cores(a.core, b.core, { defeatAll: true }),
    ),
    { spare: 1, extra: 8000 },
  );
})();

// ---------------------------------------------------------------------------
// 8-13: El núcleo galáctico. NIVEL EN DOS FASES: primero el campo de energía (generadores, uno flota) y
// después aparece el REACTOR con sus TRES NÚCLEOS, defendido por el mago dimensional. Antes del 2.º disparo
// caen dos meteoritos avisados (flojos: agrietan, no arrasan).
// ---------------------------------------------------------------------------
const l13 = (() => {
  const p1 = plat(1420, 590, 200, { type: 'linear', dx: 0, dy: -40, period: 7000 }); // top 579
  const f1 = frame('wood', 1420, p1.top, 140, 90);
  const p2 = plat(1660, 470, 140, { type: 'linear', dx: 50, dy: 0, period: 9000 }); // top 459
  const wh = 240;
  const inner = frame('metal', 2030, G, 160, 110); // top 668
  const ca = coreCell('glass', 1400);
  const isle = platform(1720, G - 150 + T / 2, 230, { m: 'stone' });
  const cb = coreCell('wood', 1720, { base: G - 150 });
  const cc = coreCell('stone', 2030);
  return fin(
    {
      id: '8-13',
      name: 'El núcleo galáctico',
      kind: 'normal',
      archetype: 'dos-fases-campo-y-reactor',
      scenery: 'w8_core',
      birds: ['electric', 'red', 'gravity', 'meteor', 'blue', 'red'],
      tables: [7, 8, 9, 11, 12],
      objective: { type: 'enemies', text: '¡El corazón de la galaxia! Fase 1: apaga el campo de energía (generadores o racha de 3). Fase 2: destruye los 3 núcleos del reactor.' },
      boss: false,
      gravity: { x: 0, y: 0.62 },
      launchScale: 0.85,
      mechanics: [SKY, LOW, { type: 'floatingPlatform' }, { type: 'energyField', streak: 3 }],
      blocks: build(p1, f1, p2, gen(1660, p2.top), gen(1790, G), field(1880, G, wh), field(2190, G, wh), fieldRoof(2035, G - wh, 334), inner),
      enemies: [foe('alien', 1420, p1.top), foe('armoredrobot', 2030, G), foe('robotscout', 2030, inner.top), fly('drone', 2035, 420, { id: 'hover', range: 110, amp: 26 })],
      phases: [phase('El reactor del núcleo', ca, isle, cb, cc, cores(ca.core, cb.core, cc.core), { blocks: [], enemies: [foe('robotscout', 1560, G), foe('dimmage', 2190, G)] }, { birds: ['red', 'black', 'yellow'] })],
      events: [{ type: 'meteors', when: { turn: 2 }, count: 2, damage: 35, radius: 90 }],
    },
    { spare: 2, extra: 12000 },
  );
})();

// ---------------------------------------------------------------------------
// 8-14: JEFE FINAL — El Emperador Galáctico (su arena activa la gravedad baja por sí sola).
// ---------------------------------------------------------------------------
const l14 = (() => {
  const dais = frame('metal', 1860, G, 320, 110, { pw: 30, bh: 26 }); // top 664
  const L1 = frame('stone', 1430, G, 150, 110, { pw: 24 }); // top 668
  const L2 = frame('wood', 1430, L1.top, 140, 90); // top 556
  const R = frame('metal', 2170, G, 120, 110); // top 668
  return {
    id: '8-14',
    name: 'El Emperador Galáctico',
    kind: 'boss',
    archetype: 'jefe-final-emperador-galáctico',
    scenery: 'w8_core',
    birds: ['electric', 'meteor', 'gravity', 'red', 'ice', 'ninja', 'yellow', 'red'],
    tables: ALL,
    objective: { type: 'enemies', text: '¡LA BATALLA FINAL! Rompe los generadores del Emperador Galáctico y acierta para golpearlo. ¡Salva la galaxia!' },
    boss: true,
    starThresholds: [32000, 66500, 80500],
    mechanics: [SKY],
    blocks: build(dais, box('tnt', 1780, G, 48), box('tnt', 1940, G, 48), L1, L2, box('glass', 1430, L2.top, 44), R, box('tnt', 1610, G, 48)),
    enemies: [
      { type: 'boss', bossType: 'emperor', x: 1860, y: dais.top - 100, questionsToDefeat: 6, bossName: 'EMPERADOR GALÁCTICO' },
      foe('robotscout', 1430, G),
      foe('alien', 1430, L1.top),
      foe('armoredrobot', 1860, G),
      foe('helmet', 2170, R.top),
    ],
    pickups: [{ id: '8-14:estrella', type: 'goldStar', pos: { x: 1270, y: 420 }, name: 'Estrella del Emperador', hint: 'Flota delante de la primera torre en la batalla final contra el Emperador Galáctico (8-14).' }],
  };
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14];
