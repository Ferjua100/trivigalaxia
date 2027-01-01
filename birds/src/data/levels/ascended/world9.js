// Versiones ASCENDIDAS del mundo 9 — El Abismo de los Titanes (4.0). Dueño: agente `world9`.
// Mapa { idDelNivel: cambios }. Los cambios SUSTITUYEN los campos del nivel base (blocks, enemies, mechanics, events,
// birds, tables, starThresholds, name, bg, scenery, math, phases, objective…).
// Regla de la petición (§14): NO basta con subir la vida. Cada nivel ascendido tiene OTRA estructura, otra combinación
// de enemigos, un obstáculo o mecánica que el nivel base no tenía y más factor oculto (math.hidden 0,35-0,5):
//   9-1  la mina + ROCAS que caen y un escorpión        9-2  DOS gusanos (uno ascendido) y un montacargas
//   9-3  TRES montacargas con cristales y un gólem      9-4  cristales sobre LOSAS del abismo y estalactitas
//   9-5  DOS rejas (2.º y 4.º acierto) y un guardián    9-6  abismo de CUATRO losas, murciélago y rocas
//   9-7  templo de TRES pisos, gusano y guardián ascendido   9-8  DOS gólems (uno en montacargas) y cadena larga
//   9-9  TRES galerías (una abierta) y cristal en la tapa    9-10 tablas del 7 y del 8, guardián en montacargas
//   9-11 dos torres, EXPLOSIVO GIGANTE en el montacargas y rocas   9-12 abismo de tres losas con estalactitas encima
//   9-13 desafío con MINERO LEGENDARIO (su escudo cae con 2 aciertos seguidos)
//   9-14 Kronos ASCENDIDO: «Doble puñetazo», fase 4 «Corazón de cristal» y la arena sobre un abismo de losas
// Los enemigos con aura turquesa (variante `ascended`) tienen una SEGUNDA VIDA.
import { G, foe, box, frame } from '../helpers.js';
import { fin, compose } from '../world7.js';
import { tower, fortress, tallTower, platform, pitBunker, gate, wall } from '../prefabs.js';
import { stal, STALS, abyss, boom, BOOMS, lift, lifts, worm, bat, boulders } from '../world9.js';

const ASC = { variant: 'ascended' };

// 9-1 — La mina ascendida: torre de piedra de tres pisos, fortaleza ancha, ROCAS que caen y un minero ascendido.
const a1 = fin(
  compose(
    {
      name: 'La mina ascendida',
      archetype: 'ascendido-mina-con-rocas',
      birds: ['red', 'black', 'yellow', 'black', 'red', 'blue', 'red'],
      math: { hidden: 0.4 },
      objective: { type: 'enemies', text: 'Versión ascendida: caen rocas gigantes y el enemigo del aura turquesa tiene una SEGUNDA VIDA. ¡Deja que la roca le caiga encima!' },
      mechanics: [boulders([2110, 1590], { max: 3 })],
      blocks: [],
      enemies: [foe('miner', 2110, G, ASC), foe('stonescorp', 1590, G)],
    },
    tower('stone', 1360, 3, { mats: ['stone', 'stone', 'wood'], enemies: ['miner', null, 'bucket'] }),
    fortress('stone', 1820, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'wood'], enemies: [['helmet', null, 'basic'], ['basic', null]] }),
  ),
);

// 9-2 — Dos gusanos (uno ascendido), cada uno con sus agujeros, un montacargas en medio y rocas desde el primer turno.
const a2 = (() => {
  const L = lift(1930, 560, 200, 'asc-montacargas-2', [{ dx: 0, dy: 150 }]);
  const hut = frame('stone', 1390, G, 140, 100);
  return fin(
    compose(
      {
        name: 'Los túneles ascendidos',
        archetype: 'ascendido-dos-gusanos-y-montacargas',
        birds: ['red', 'black', 'yellow', 'blue', 'red'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: DOS gusanos (el del aura turquesa vuelve una vez), un montacargas y rocas desde el primer disparo.' },
        mechanics: [boulders([1620, 1390, 1930], { startTurn: 1, max: 4 }), lifts(L)],
        blocks: [...hut.blocks],
        enemies: [foe('miner', 1390, G), worm([1250, 1520]), worm([2160, 1700], ASC), foe('helmet', 1885, L.top), foe('bucket', 1975, L.top)],
      },
      L,
    ),
  );
})();

// 9-3 — Tres montacargas: un guardián, un gólem con su cristal y un minero ascendido. Abajo, el escorpión.
const a3 = (() => {
  const A = lift(1380, 620, 200, 'asc-montacargas-3a', [{ dx: 0, dy: -160 }]);
  const B = lift(1690, 420, 200, 'asc-montacargas-3b', [{ dx: 0, dy: 180 }]);
  const C = lift(2010, 600, 210, 'asc-montacargas-3c', [{ dx: 0, dy: -150 }]);
  return fin(
    compose(
      {
        name: 'El montacargas ascendido',
        archetype: 'ascendido-tres-montacargas',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'black'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: tres montacargas. Uno lleva un gólem con un cristal explosivo al lado… ¡ya sabes qué hacer!' },
        mechanics: [lifts(A, B, C), BOOMS],
        blocks: [boom(1752, B.top)],
        enemies: [foe('deepguard', 1380, A.top), foe('abyssgolem', 1668, B.top), foe('miner', 1965, C.top, ASC), foe('basic', 2055, C.top), foe('stonescorp', 1690, G), bat(1535, 300)],
      },
      A,
      B,
      C,
    ),
  );
})();

// 9-4 — Los cristales están sobre LOSAS del abismo; una estalactita cuelga sobre el gólem y el escorpión es ascendido.
const a4 = (() => {
  const ab = abyss(1500, 1820, 2); // losas en 1580 y 1740
  const hut = frame('wood', 1740, G, 124, 100);
  const P = platform(2000, 600, 240);
  const tw = tower('glass', 1320, 2, { enemies: ['bucket', 'basic'] });
  return fin(
    compose(
      {
        name: 'La cueva ascendida',
        archetype: 'ascendido-cristales-sobre-el-abismo',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'black'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: los cristales están sobre losas agrietadas y una estalactita cuelga sobre el gólem. ¡Elige bien qué tirar primero!' },
        mechanics: [{ type: 'w9BoomCrystals', chainRadius: 265 }, STALS],
        blocks: [boom(1530, G), ...hut.blocks, boom(1740, hut.top), boom(1910, P.top), ...stal(1605, 130)],
        enemies: [foe('abyssgolem', 1605, G), foe('bucket', 1740, G), foe('stonescorp', 2010, P.top, ASC), foe('deepguard', 1880, G)], // el guardián, al borde del abismo: a x=2180 quedaba tapado por la plataforma (ni globo ni raso llegaban)
      },
      ab,
      P,
      tw,
    ),
  );
})();

// 9-5 — ESPECIAL ascendido: DOS rejas (el 2.º acierto abre la primera; el 4.º, la segunda) y un guardián entre ellas.
const a5 = (() => {
  const g1 = gate('stone', 1440, G, 200, { w: 26, tag: 'asc-reja-1', trigger: 'correct:2', lever: { x: 1200, y: G - 40 } });
  const mid = frame('stone', 1640, G, 170, 108, { pw: 24 });
  const g2 = gate('stone', 1840, G, 230, { w: 26, tag: 'asc-reja-2', trigger: 'correct:4', lever: { x: 1260, y: G - 40 } });
  const fort = fortress('wood', 2040, { cols: 2, floors: 2, cell: 120, h: 104, mats: ['stone', 'wood'], enemies: [['miner', 'helmet'], ['bucket']] });
  return fin(
    compose(
      {
        name: 'El tesoro ascendido',
        archetype: 'ascendido-dos-rejas',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'black', 'red'],
        math: { hidden: 0.45 },
        objective: { type: 'enemies', text: 'Versión ascendida: DOS rejas. El 2.º acierto sube la primera y el 4.º, la segunda. Mientras tanto… ¡tiros por arriba y estalactitas!' },
        mechanics: [STALS],
        blocks: [...mid.blocks, ...stal(1640, 130), box('tnt', 2040, fort.top, 44)],
        enemies: [foe('deepguard', 1640, G), foe('basic', 1640, mid.top), foe('stonescorp', 1300, G)],
        pickups: [],
      },
      g1,
      g2,
      fort,
    ),
  );
})();

// 9-6 — Abismo de CUATRO losas, un murciélago, un cubo ascendido y rocas que caen sobre las losas.
const a6 = (() => {
  const ab = abyss(1480, 2080, 4); // losas en 1555, 1705, 1855 y 2005
  const t = tower('wood', 1705, 1, { span: 124, enemies: ['miner'], roof: 'basic' });
  const f = frame('stone', 2005, G, 130, 100);
  return fin(
    compose(
      {
        name: 'El puente ascendido',
        archetype: 'ascendido-cuatro-losas-y-rocas',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'black', 'red'],
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: cuatro losas, un murciélago y rocas que caen donde marca la sombra. ¡Que las rocas trabajen para ti!' },
        mechanics: [boulders([1855, 1555], { max: 2 }), BOOMS],
        blocks: [boom(1905, G), ...f.blocks],
        enemies: [foe('abyssgolem', 1555, G), foe('deepguard', 1840, G), foe('bucket', 2005, G, ASC), foe('stonescorp', 1300, G), bat(1340, 480)],
      },
      ab,
      t,
    ),
  );
})();

// 9-7 — Templo de TRES pisos, guardián ascendido en la puerta, un gusano detrás y un murciélago.
const a7 = (() => {
  const fort = fortress('stone', 1780, { cols: 3, floors: 3, cell: 128, h: 100, mats: ['stone', 'stone', 'wood'], enemies: [['deepguard', null, 'miner'], ['helmet', 'bucket'], ['basic']] });
  const back = wall('wood', 1440, 1, 2);
  return fin(
    compose(
      {
        name: 'El templo ascendido',
        archetype: 'ascendido-templo-de-tres-pisos',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'black', 'red'],
        math: { hidden: 0.45 },
        objective: { type: 'enemies', text: 'Versión ascendida: el templo tiene tres pisos, el guardián de la puerta vuelve una vez y un gusano ronda por detrás.' },
        mechanics: [STALS],
        blocks: [...stal(1652, 130), ...stal(1908, 130)],
        enemies: [foe('deepguard', 1365, G, ASC), worm([2130, 1240]), bat(1480, 380)],
      },
      fort,
      back,
    ),
  );
})();

// 9-8 — DOS gólems: uno viaja en un montacargas con su cristal; el otro (ascendido) espera en su celda.
const a8 = (() => {
  const L = lift(1500, 600, 220, 'asc-montacargas-8', [{ dx: 0, dy: 130 }]);
  const cell = frame('stone', 1960, G, 180, 112, { pw: 24 });
  return fin(
    compose(
      {
        name: 'El gólem ascendido',
        archetype: 'ascendido-dos-gólems',
        birds: ['red', 'black', 'yellow', 'red', 'blue'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: dos gólems. Al del aura turquesa hay que romperle las capas DOS veces… o hacerle llegar dos explosiones.' },
        mechanics: [BOOMS, lifts(L)],
        blocks: [boom(1565, L.top), box('stone', 1700, G), boom(1700, G - 44), boom(1820, G), ...cell.blocks, boom(1960, cell.top), box('tnt', 2110, G, 44)],
        enemies: [foe('abyssgolem', 1470, L.top), foe('abyssgolem', 1960, G, ASC), foe('deepguard', 1270, G), foe('basic', 2190, G)],
      },
      L,
    ),
  );
})();

// 9-9 — TRES galerías: una con tapa, una ABIERTA (solo se llega por arriba) y otra con un cristal en la tapa, más el
// gusano y un murciélago encima. (El gusano NO es ascendido: con segunda vida y cambiando de agujero dejaba el nivel
// sin margen para 8-9 años; a cambio hay ocho pájaros para siete objetivos repartidos en tres alturas.)
const a9 = (() => {
  const pA = pitBunker(1340, { width: 200, depth: 92, lidM: 'wood', enemies: ['miner'], tag: 'asc-tapa-a' });
  const pB = pitBunker(1680, { width: 220, depth: 92, lid: false, enemies: ['deepguard'] });
  const pC = pitBunker(2030, { width: 220, depth: 92, lidM: 'wood', enemies: ['bucket'], tag: 'asc-tapa-c' }); // integración: un enemigo menos en la galería más lejana
  return fin(
    compose(
      {
        name: 'Las galerías ascendidas',
        archetype: 'ascendido-tres-galerías',
        birds: ['red', 'black', 'yellow', 'blue', 'red', 'black', 'red', 'yellow', 'black'], // integración: +1 (el bot lo perdía 4 de 4 veces)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: tres galerías. La del centro no tiene tapa: tiro por arriba o estalactita. En la última, el cristal de la tapa hace el trabajo.' },
        mechanics: [STALS, BOOMS],
        blocks: [...stal(1340, 130), ...stal(1680, 130), boom(2030, pC.top)],
        enemies: [worm([1510, 1850]), bat(1850, 380)],
      },
      pA,
      pB,
      pC,
    ),
  );
})();

// 9-10 — ESPECIAL ascendido: tablas del 7 y del 8 con factor oculto. Un guardián viaja en montacargas.
const a10 = (() => {
  const L = lift(1400, 640, 200, 'asc-montacargas-10', [{ dx: 0, dy: -140 }]);
  const hut = frame('stone', 1660, G, 150, 100);
  const door = gate('stone', 1860, G, 230, { w: 26, tag: 'asc-puerta-de-las-runas', trigger: 'correct:3', lever: { x: 1200, y: G - 40 } });
  const inner = frame('stone', 2070, G, 180, 112, { pw: 24 });
  return fin(
    compose(
      {
        name: 'La sala de las tablas del 7 y del 8',
        archetype: 'ascendido-dos-tablas-y-runas',
        birds: ['red', 'yellow', 'red', 'blue', 'black', 'red'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        tables: [7, 8],
        math: { hidden: 0.5 },
        objective: { type: 'enemies', text: 'Versión ascendida: tablas del 7 y del 8, casi siempre con un factor escondido. Cada acierto apaga una runa; el 3.º abre la puerta.' },
        mechanics: [lifts(L)],
        blocks: [...hut.blocks, ...inner.blocks],
        enemies: [foe('deepguard', 1400, L.top), foe('deepguard', 1660, G), foe('bucket', 1660, hut.top), foe('abyssgolem', 2070, G), foe('deepguard', 2070, inner.top, ASC)],
      },
      L,
      door,
    ),
  );
})();

// 9-11 — Dos torres, un EXPLOSIVO GIGANTE de élite en el montacargas (al caer lo arrasa todo) y rocas cada tres turnos.
const a11 = (() => {
  const t1 = tower('stone', 1350, 3, { mats: ['stone', 'wood', 'wood'], enemies: ['miner', null, 'bucket'], roof: 'basic' });
  const L = lift(1660, 520, 210, 'asc-montacargas-11', [{ dx: 0, dy: 170 }]);
  const t2 = tallTower('wood', 1970, 4, { enemies: ['deepguard', null, 'helmet', null], roof: 'bucket' });
  return fin(
    compose(
      {
        name: 'La ciudad ascendida',
        archetype: 'ascendido-dos-torres-y-explosivo-gigante',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'black', 'red'],
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: el Explosivo gigante del montacargas estalla al caer y daña a sus aliados. Espera a que baje entre las dos torres…' },
        mechanics: [lifts(L), boulders([1350, 1970], { every: 3, startTurn: 3, max: 2 })],
        blocks: [],
        enemies: [foe('elite_bomb', 1660, L.top), foe('stonescorp', 2180, G, ASC), bat(1660, 280)],
      },
      t1,
      L,
      t2,
    ),
  );
})();

// 9-12 — Abismo de tres losas con estalactitas encima; el gólem es ascendido y en la celda espera un Berserker de élite.
const a12 = (() => {
  const left = frame('wood', 1280, G, 130, 100);
  const ab = abyss(1420, 1870, 3); // losas en 1495, 1645 y 1795
  const t = tower('wood', 1645, 1, { span: 124, enemies: ['bucket'], roof: 'basic' });
  const cell = frame('stone', 2060, G, 190, 112, { pw: 24 });
  return fin(
    compose(
      {
        name: 'El paso ascendido',
        archetype: 'ascendido-losas-con-estalactitas',
        birds: ['red', 'black', 'yellow', 'red', 'blue', 'black'], // auditoría 4.0: un pájaro menos (el ascendido no era más difícil que el base)
        math: { hidden: 0.4 },
        objective: { type: 'enemies', text: 'Versión ascendida: sobre las losas cuelgan estalactitas. Una estalactita rompe la losa… y todo lo de encima cae al abismo, ¡aunque tenga dos vidas!' },
        mechanics: [STALS],
        blocks: [...left.blocks, ...stal(1495, 130), ...stal(1795, 130), box('wood', 1840, G, 36), ...cell.blocks],
        enemies: [foe('basic', 1280, G), foe('abyssgolem', 1495, G, ASC), foe('deepguard', 1780, G), foe('elite_berserker', 2060, G), foe('helmet', 2060, cell.top)],
      },
      ab,
      t,
    ),
  );
})();

// 9-13 — DESAFÍO ascendido: MINERO LEGENDARIO sobre una losa (su escudo cae con 2 aciertos seguidos… o con la losa),
// dos montacargas, gólem en su caseta con cristal y un Regenerador de élite.
const a13 = (() => {
  const A = lift(1370, 600, 200, 'asc-montacargas-13a', [{ dx: 0, dy: -150 }]);
  const ab = abyss(1540, 1860, 2, { hp: 40 }); // losas en 1620 y 1780
  const hut = frame('wood', 1780, G, 130, 100);
  const B = lift(2020, 480, 200, 'asc-montacargas-13b', [{ dx: 0, dy: 170 }]);
  return fin(
    compose(
      {
        name: 'El reto ascendido',
        archetype: 'ascendido-desafío-con-legendario',
        birds: ['red', 'black', 'yellow', 'blue', 'black', 'red', 'black'],
        math: { hidden: 0.45 },
        objective: { type: 'enemies', text: '¡DESAFÍO ASCENDIDO! El minero de la corona es LEGENDARIO: su escudo cae con dos aciertos seguidos… o con la losa que pisa.' },
        mechanics: [{ type: 'w9BoomCrystals', chainRadius: 270 }, lifts(A, B)],
        blocks: [boom(1430, A.top), ...hut.blocks, boom(1780, hut.top)],
        enemies: [foe('stonescorp', 1345, A.top, ASC), foe('miner', 1620, G, { variant: 'legendary' }), foe('abyssgolem', 1780, G), foe('deepguard', 2020, B.top), foe('elite_regen', 2185, G), bat(1700, 330)],
      },
      A,
      ab,
      B,
    ),
    { spare: 1 },
  );
})();

// 9-14 — KRONOS ASCENDIDO: ataque nuevo «Doble puñetazo», regenera dos veces y FASE 4 «Corazón de cristal» (puños de
// cristal + «Lluvia de cristal» + factor oculto). La torre de su guardia está sobre un abismo de losas: sus puñetazos
// las desploman.
const a14 = (() => {
  const ab = abyss(1380, 1680, 2); // losas en 1455 y 1605
  const f = frame('stone', 1455, G, 130, 100);
  return {
    name: 'Kronos ascendido',
    archetype: 'ascendido-jefe-final-kronos',
    birds: ['red', 'black', 'yellow', 'red', 'blue', 'black', 'red', 'yellow', 'black', 'red'],
    math: { hidden: 0.35 },
    objective: { type: 'enemies', text: '¡KRONOS ASCENDIDO! Da puñetazos dobles, regenera sus puños y, al final, su corazón de cristal los hace renacer. ¡Rompe primero el cristal de su frente!' },
    starThresholds: [32000, 60000, 78000],
    mechanics: [...ab.mechanics, { type: 'w9BoomCrystals', radius: 170, damage: 100 }, STALS],
    blocks: [...ab.blocks, ...f.blocks, box('glass', 1455, f.top, 44), box('stone', 1770, G), boom(1770, G - 44), boom(1705, G), ...stal(1985, 130), ...stal(2110, 120)],
    enemies: [{ type: 'boss', bossType: 'kronos', variant: 'ascended', x: 2040, y: G - 99 }, foe('miner', 1455, G, ASC), foe('deepguard', 1605, G)],
  };
})();

export default {
  '9-1': a1,
  '9-2': a2,
  '9-3': a3,
  '9-4': a4,
  '9-5': a5,
  '9-6': a6,
  '9-7': a7,
  '9-8': a8,
  '9-9': a9,
  '9-10': a10,
  '9-11': a11,
  '9-12': a12,
  '9-13': a13,
  '9-14': a14,
};
