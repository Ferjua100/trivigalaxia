// Mundo 9 — EL ABISMO DE LOS TITANES (4.0, segunda campaña). Dueño: agente `world9`. 14 niveles.
// Mundo subterráneo gigantesco: minas abandonadas, templos antiguos, puentes sobre abismos, cavernas de cristales y la
// Ciudad de los Titanes. Todas las tablas (2-12) mezcladas, con factor oculto (7 × ? = 56) a ratos.
//
//   9-1  La entrada de la mina        mina con dinamita · MINERO ACORAZADO                      (minas)
//   9-2  Los túneles del gusano       GUSANO GIGANTE (agujeros) + ROCAS GIGANTES que caen       (minas)
//   9-3  El montacargas               PLATAFORMAS DE MINA que suben y bajan                     (puentes)
//   9-4  La cueva de los cristales    CRISTALES EXPLOSIVOS en cadena · ESCORPIÓN DE PIEDRA      (cristales)
//   9-5  ESPECIAL El tesoro de los mineros   reja que abre el 2.º acierto, cofre con candado y gemas (minas)
//   9-6  El puente del abismo         SUELOS QUE SE DESPLOMAN · MURCIÉLAGO TITÁNICO             (puentes)
//   9-7  El templo de las runas       GUARDIÁN DE LAS PROFUNDIDADES · ESTALACTITAS              (templo)
//   9-8  El gólem del abismo          GÓLEM DE CRISTAL + cristales explosivos                   (cristales)
//   9-9  Las galerías profundas       ESTRUCTURAS SUBTERRÁNEAS (galerías bajo el suelo) + estalactitas + gusano (minas)
//   9-10 ESPECIAL La sala de la tabla del 8   una sola tabla: los aciertos apagan runas y abren la puerta (templo)
//   9-11 La Ciudad de los Titanes     torre altísima + montacargas con un ÉLITE (Berserker)     (ciudad)
//   9-12 El paso del coloso           abismo + rocas + gólem + minero de ÉLITE                  (templo)
//   9-13 DESAFÍO El reto del abismo   todo junto, con un Regenerador de élite                   (ciudad)
//   9-14 JEFE FINAL Kronos, el Titán de Piedra                                                  (ciudad)
// Enemigos presentados de uno en uno: minero (9-1), gusano (9-2), escorpión (9-4), murciélago (9-6), guardián (9-7),
// gólem (9-8). Mecánicas presentadas de una en una: rocas (9-2), plataformas (9-3), cristales (9-4), losas (9-6),
// estalactitas (9-7), galerías subterráneas (9-9). Después se combinan.
// Escenarios (uno por fondo, todos usados): w9_mines · w9_temple · w9_bridges · w9_crystals · w9_city.
// Versiones ascendidas: data/levels/ascended/world9.js (usa las ayudas exportadas aquí).
//
// Convenciones 4.0 (docs/V4_SPEC.md §3): ids '9-1' … '9-14' en orden (no cambian); variantes con
// foe(tipo, x, base, {variant}); `npm test` (tools/check-levels.mjs) valida esquema, apoyos y registros.
import { G, T, foe, box, frame, stack, seat } from './helpers.js';
import { fin, compose } from './world7.js';
import { tower, fortress, tallTower, platform, pitBunker, bunker, gate, wall } from './prefabs.js';
import { registerScenario } from '../scenery.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const GROUND = 'ground_world9';

// ---------------------------------------------------------------------------
// Escenarios del mundo (capas de profundidad, ambiente y luz). Los fondos son oscuros: un velo claro detrás del
// juego y una bruma en el horizonte hacen que estructuras y enemigos se lean bien.
// ---------------------------------------------------------------------------
const sil = (key, x, scale, color, o = {}) => ({ key, x, y: G - 34, depth: 'far', parallax: 0.45, silhouette: color, detail: 0.3, alpha: 0.9, ...o, scale: scale * 0.62 });
const near = (key, x, scale, o = {}) => ({ key, x, y: G + 12, scale, depth: 'near', parallax: 0.86, tint: 0xa8a098, ...o });
// (sin capas de primer plano: en este mundo la franja de debajo del suelo es zona de juego —galerías y abismos—)

registerScenario('w9_mines', 9, 'Las minas abandonadas', 'bg_w9_mines', GROUND, {
  clouds: false,
  backdrop: { color: 0xd8c8b0, alpha: 0.16 },
  horizon: { color: 0x7a6a58, alpha: 0.42, h: 110 },
  layers: [sil('prop_minecart', 1260, 0.9, 0x2e241c), sil('prop_gears', 1980, 0.8, 0x2e241c, { flipX: true }), near('prop_minecart', 640, 0.42), near('prop_gears', 2330, 0.36, { tint: 0x8a8078 })],
  ambient: [{ type: 'dust', density: 0.7, tints: [0xffe0a8, 0xfff4d8] }, { type: 'fireflies', density: 0.5 }, { type: 'glints', density: 0.4, tints: [0x5ce8ff, 0x8affd8] }],
  glows: [{ x: 420, y: G - 200, scale: 2.2, color: 0xffb060, alpha: 0.3, parallax: 0.6, pulse: 0.2, speed: 3 }],
  vignette: 0.3,
});
registerScenario('w9_temple', 9, 'El templo subterráneo', 'bg_w9_temple', GROUND, {
  clouds: false,
  backdrop: { color: 0xc8d8e0, alpha: 0.2 },
  horizon: { color: 0x5a7a80, alpha: 0.42, h: 110 },
  layers: [sil('prop_column', 1220, 1.1, 0x1c2a30), sil('prop_arch', 1960, 1.0, 0x1c2a30), near('prop_column', 620, 0.5, { tint: 0x8a989c })],
  ambient: [{ type: 'motes', density: 0.8, tints: [0x5cffe0, 0xa8fff0] }, { type: 'fog', alpha: 0.26, tint: 0xb8e8e8 }, { type: 'glints', density: 0.3, tints: [0x5cffe0] }],
  glows: [{ x: 1500, y: G - 330, scale: 4, color: 0x40e8d0, alpha: 0.16, parallax: 0.5, pulse: 0.25, speed: 1.2 }],
  vignette: 0.3,
});
registerScenario('w9_bridges', 9, 'Los puentes del abismo', 'bg_w9_bridges', GROUND, {
  clouds: false,
  backdrop: { color: 0xd0d0c0, alpha: 0.18 },
  horizon: { color: 0x7a7a70, alpha: 0.5, h: 130 },
  layers: [sil('prop_bridge', 1350, 1.0, 0x2a2a24), sil('prop_floatrock', 2050, 0.8, 0x2a2a24, { y: 430, bob: { amp: 8, speed: 0.4 } }), near('prop_lanterntree', 650, 0.46, { tint: 0x98907c })],
  ambient: [{ type: 'fog', alpha: 0.36, tint: 0xd8d8c8 }, { type: 'fireflies', density: 0.9 }, { type: 'dust', density: 0.4, tints: [0xffe0a8] }],
  vignette: 0.28,
});
registerScenario('w9_crystals', 9, 'La caverna de los cristales', 'bg_w9_crystals', GROUND, {
  clouds: false,
  backdrop: { color: 0xe0d0f0, alpha: 0.18 },
  horizon: { color: 0x8a70b0, alpha: 0.42, h: 110 },
  layers: [sil('prop_icecrystal', 1240, 1.2, 0x2e2048), sil('prop_icecrystal', 2000, 0.9, 0x2e2048, { flipX: true }), near('prop_icecrystal', 650, 0.4, { tint: 0xc8a8f0 })],
  ambient: [{ type: 'glints', density: 1, tints: [0xd8a8ff, 0x8ae8ff, 0xffd890] }, { type: 'motes', density: 0.6, tints: [0xd8a8ff, 0x8ae8ff] }],
  glows: [{ x: 900, y: G - 260, scale: 4, color: 0xb070ff, alpha: 0.18, parallax: 0.5, pulse: 0.3, speed: 1 }],
  vignette: 0.26,
});
registerScenario('w9_city', 9, 'La Ciudad de los Titanes', 'bg_w9_city', GROUND, {
  clouds: false,
  backdrop: { color: 0xe8d8b8, alpha: 0.14 },
  horizon: { color: 0xa08a60, alpha: 0.42, h: 110 },
  layers: [sil('prop_watchtower', 1230, 1.1, 0x2e2618), sil('prop_arch', 1990, 1.0, 0x2e2618, { flipX: true }), near('prop_column', 640, 0.46, { tint: 0xa89878 })],
  ambient: [{ type: 'rays', alpha: 0.14, count: 3, from: 0.35, tint: 0xffe8a8 }, { type: 'dust', density: 0.8, tints: [0xffe8a8, 0xffffff] }, { type: 'embers', density: 0.3 }],
  vignette: 0.28,
});

// ---------------------------------------------------------------------------
// Ayudas del mundo 9 (las usa también data/levels/ascended/world9.js)
// ---------------------------------------------------------------------------
/** ESTALACTITA colgada de un saliente del techo: [saliente (no se rompe), estalactita (cae si la tocan)] */
export const stal = (x, len = 120, top = 150) => [
  { m: 'stone', x, y: top / 2 - 10, w: 122, h: top + 20, static: true, invulnerable: true, texture: 'fx_w9_ceiling', tag: 'w9_ceiling' },
  { m: 'stone', x, y: top + len / 2, w: Math.ceil(len / 1.94), h: len, static: true, hold: true, hp: 380, tag: 'w9_stal', texture: 'obj_stalactite' },
];
export const STALS = { type: 'w9Stalactites' };
/** LOSA AGRIETADA con su cara de arriba a ras de suelo (va dentro de un abismo) */
export const slab = (x, w = 144) => ({ m: 'stone', x, y: G + 22, w, h: 44, static: true, tag: 'w9_slab', texture: 'obj_crackslab' });
/** ABISMO entre x1 y x2 tapado por n losas agrietadas → pieza {blocks, mechanics} (apoya encima con base G) */
export function abyss(x1, x2, n = 2, opts = {}) {
  const w = (x2 - x1) / n;
  const blocks = [];
  for (let i = 0; i < n; i++) blocks.push(slab(x1 + (i + 0.5) * w, w - 6));
  return { blocks, enemies: [], mechanics: [{ type: 'pit', x: (x1 + x2) / 2, w: x2 - x1, depth: 95, abyss: true }, { type: 'w9Slabs', ...opts }] };
}
/** CRISTAL EXPLOSIVO apoyado en `base` */
export const boom = (x, base = G) => ({ m: 'glass', x, y: base - 24, w: 44, h: 48, hp: 12, tag: 'w9_boom', texture: 'obj_boomcrystal' });
export const BOOMS = { type: 'w9BoomCrystals' };
/** PLATAFORMA DE MINA: pieza {blocks, top, lift}; pasa los `lift` a lifts(a, b…) */
export function lift(x, y, w, tag, stops) {
  return { blocks: [{ m: 'wood', x, y, w, h: T, static: true, invulnerable: true, tag }], enemies: [], top: y - T / 2, lift: { tag, stops } };
}
export const lifts = (...list) => ({ type: 'w9Lifts', lifts: list.map((l) => l.lift) });
/** GUSANO con sus agujeros (x sobre el suelo; el primero es donde empieza) */
export const worm = (holes, extra = null) => ({ ...foe('worm', holes[0], G, extra), behavior: { id: 'w9Worm', holes } });
/** MURCIÉLAGO titánico en el aire */
export const bat = (x, y, extra = null) => ({ type: 'titanbat', x, y, ...(extra || {}) });
/** ROCAS que caen: boulders([x…], {every, startTurn, max}) */
export const boulders = (xs, opts = {}) => ({ type: 'w9Boulders', xs, every: 2, startTurn: 2, ...opts });
/** Enemigo sentado en lo alto de una pieza */
const onTop = (type, x, base, m = 'wood') => {
  const s = seat(type, x, base, m);
  return { blocks: s.blocks, enemies: [s.enemy] };
};

// ---------------------------------------------------------------------------
// 9-1: La entrada de la mina. Bienvenida al Abismo: una torre de madera, la caseta de piedra con dinamita encima y
// el MINERO ACORAZADO (coraza por delante; entre disparos arregla los bloques agrietados).
// ---------------------------------------------------------------------------
const l1 = fin(
  compose(
    {
      id: '9-1',
      name: 'La entrada de la mina',
      kind: 'normal',
      archetype: 'mina-con-dinamita',
      scenery: 'w9_mines',
      birds: ['red', 'black', 'yellow', 'red', 'red'],
      tables: ALL,
      objective: { type: 'enemies', text: '¡Bienvenido al Abismo! La coraza del minero para los golpes de frente: tírale la mina encima o usa la dinamita.' },
      blocks: [],
      enemies: [],
    },
    tower('wood', 1380, 2, { mats: ['stone', 'wood'], enemies: ['miner', 'basic'] }),
    fortress('stone', 1800, { cols: 2, floors: 2, mats: ['stone', 'wood'], enemies: [['helmet', 'miner'], [null]] }),
    { blocks: [box('tnt', 1800, G - 100 - T, 44)], enemies: [] },
  ),
);

// ---------------------------------------------------------------------------
// 9-2: Los túneles del gusano. Se presentan el GUSANO GIGANTE (tres agujeros: tras cada disparo sale por otro) y las
// ROCAS GIGANTES: la sombra avisa dónde caerá la siguiente al terminar el disparo.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const a = frame('wood', 1420, G, 140, 100);
  return fin(
    compose(
      {
        id: '9-2',
        name: 'Los túneles del gusano',
        kind: 'normal',
        archetype: 'agujeros-de-gusano-y-rocas',
        scenery: 'w9_mines',
        birds: ['red', 'yellow', 'blue', 'black', 'red', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: 'El gusano gigante cambia de agujero después de cada disparo. Y ojo a la sombra: ¡ahí caerá una roca gigante!' },
        mechanics: [boulders([1640, 1900, 1420])],
        blocks: [...a.blocks, box('wood', 1420, a.top)],
        enemies: [foe('basic', 1420, G), worm([1640, 1230, 2130])],
      },
      tower('stone', 1900, 2, { mats: ['stone', 'wood'], enemies: ['helmet', 'basic'] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-3: El montacargas. PLATAFORMAS DE MINA colgadas de cadenas: después de cada disparo una sube y la otra baja con
// todo lo que llevan (la silueta amarilla enseña adónde irán).
// ---------------------------------------------------------------------------
const l3 = (() => {
  const A = lift(1400, 640, 210, 'montacargas-a', [{ dx: 0, dy: -170 }]);
  const B = lift(1740, 440, 200, 'montacargas-b', [{ dx: 0, dy: 190 }]);
  const c = frame('stone', 2080, G, 150, 100);
  const roof = onTop('basic', 2080, c.top);
  return fin(
    compose(
      {
        id: '9-3',
        name: 'El montacargas',
        kind: 'normal',
        archetype: 'plataformas-de-mina',
        scenery: 'w9_bridges',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: 'Las plataformas de mina suben y bajan después de cada disparo. Mira la silueta amarilla y apunta adonde VAN a estar… o adonde están ahora.' },
        mechanics: [lifts(A, B)],
        blocks: [box('glass', 1675, B.top, 36), box('glass', 1805, B.top, 36)],
        enemies: [foe('miner', 1355, A.top), foe('basic', 1445, A.top), foe('bucket', 1740, B.top), foe('helmet', 2080, G)],
      },
      A,
      B,
      c.blocks,
      roof,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-4: La cueva de los cristales. CRISTALES EXPLOSIVOS: uno enciende al siguiente (cadena de cuatro). Se presenta el
// ESCORPIÓN DE PIEDRA, que se escabulle de lado al lanzar (la flecha dice adónde).
// ---------------------------------------------------------------------------
const l4 = (() => {
  const a = stack('stone', 1480, G, 2);
  const P = platform(1700, 610, 340);
  const under = frame('glass', 1700, G, 130, 100);
  const tw = tower('wood', 1990, 2, { enemies: ['bucket', 'basic'] });
  const f = frame('wood', 2170, G, 130, 100);
  return fin(
    compose(
      {
        id: '9-4',
        name: 'La cueva de los cristales',
        kind: 'normal',
        archetype: 'cristales-en-cadena',
        scenery: 'w9_crystals',
        birds: ['red', 'yellow', 'red', 'blue', 'black', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: '¡Cristales explosivos! Rompe uno y encenderá al de al lado: una reacción en cadena. El escorpión de piedra se escabulle: apunta a la punta de su flecha.' },
        mechanics: [{ type: 'w9BoomCrystals', chainRadius: 285 }],
        blocks: [boom(1480, a.top), boom(1570, P.top), boom(1830, P.top), boom(1990, tw.top)],
        enemies: [foe('stonescorp', 1290, G), foe('stonescorp', 1700, P.top), foe('basic', 1700, G), foe('miner', 2170, G)],
      },
      a.blocks,
      P,
      under.blocks,
      tw,
      f.blocks,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-5: ESPECIAL — El tesoro de los mineros. MECANISMO POR ACIERTOS: el 2.º acierto sube la reja de la cámara. Dentro,
// un cofre dorado con candado matemático y dos gemas. Una caja de dinamita corona la cámara.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const a = frame('wood', 1310, G, 130, 100);
  const door = gate('stone', 1500, G, 210, { w: 26, tag: 'reja-de-la-mina', trigger: 'correct:2', lever: { x: 1200, y: G - 40 } });
  const fort = fortress('wood', 1820, { cols: 3, floors: 2, cell: 126, h: 104, mats: ['stone', 'wood'], enemies: [['miner', null, 'bucket'], ['basic', 'helmet']] });
  return fin(
    compose(
      {
        id: '9-5',
        name: 'El tesoro de los mineros',
        kind: 'special',
        archetype: 'cámara-del-tesoro-con-reja',
        scenery: 'w9_mines',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'red'],
        tables: ALL,
        math: { hidden: 0.25 },
        objective: { type: 'enemies', text: '¡La cámara del tesoro! El 2.º acierto sube la reja. Dentro hay un cofre dorado con candado y gemas: ¡tócalos con un pájaro!' },
        blocks: [...a.blocks, box('tnt', 1820, fort.top, 44)],
        enemies: [foe('basic', 1310, G)],
        pickups: [
          { id: '9-5:cofre', type: 'chest', gold: true, pos: { x: 1820, y: G - 38 }, mathLock: { sequence: 2 }, reward: { coins: 90, gems: 2 }, name: 'Cofre de los mineros', hint: 'En la cámara del tesoro de la mina (9-5), detrás de la reja.' },
          { id: '9-5:gema-azul', type: 'gem', variant: 'blue', pos: { x: 1640, y: 470 }, name: 'Gema de la veta azul', hint: 'Flota sobre la reja de la cámara del tesoro (9-5).' },
          { id: '9-5:gema-verde', type: 'gem', variant: 'green', pos: { x: 2150, y: G - 44 }, name: 'Gema de la veta verde', hint: 'Al fondo de la cámara del tesoro (9-5), en el suelo.' },
        ],
      },
      door,
      fort,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-6: El puente del abismo. SUELOS QUE SE DESPLOMAN: tres losas agrietadas tapan un abismo; al segundo golpe caen con
// todo lo de encima. Se presenta el MURCIÉLAGO TITÁNICO (su aletazo levanta al pájaro que entra en su cono).
// ---------------------------------------------------------------------------
const l6 = (() => {
  const ab = abyss(1560, 2010, 3); // losas en 1635, 1785 y 1935
  const t1 = tower('wood', 1635, 1, { span: 124, enemies: ['bucket'], roof: 'basic' });
  const t2 = frame('stone', 1785, G, 130, 100);
  const left = frame('wood', 1330, G, 130, 100);
  const right = stack('stone', 2140, G, 2);
  return fin(
    compose(
      {
        id: '9-6',
        name: 'El puente del abismo',
        kind: 'normal',
        archetype: 'losas-sobre-el-abismo',
        scenery: 'w9_bridges',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: 'Las losas agrietadas tapan un abismo sin fondo: golpéalas dos veces y caerán con todo lo de encima. El murciélago da un aletazo… y luego se cansa un turno.' },
        blocks: [...t2.blocks, box('wood', 1785, t2.top), box('wood', 1980, G), ...left.blocks, ...right.blocks],
        enemies: [foe('helmet', 1785, G), foe('miner', 1920, G), foe('basic', 1330, G), foe('basic', 2140, right.top), bat(1420, 470)],
      },
      ab,
      t1,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-7: El templo de las runas. Se presenta el GUARDIÁN DE LAS PROFUNDIDADES (su escudo para los pájaros de frente; cada
// acierto apaga una runa) y las ESTALACTITAS que cuelgan sobre el templo.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const fort = fortress('stone', 1840, { cols: 3, floors: 2, cell: 128, h: 104, mats: ['stone', 'wood'], enemies: [['deepguard', null, 'helmet'], ['bucket', 'basic']] });
  const back = wall('wood', 1470, 1, 2);
  const st = stack('stone', 2170, G, 1);
  return fin(
    compose(
      {
        id: '9-7',
        name: 'El templo de las runas',
        kind: 'normal',
        archetype: 'templo-con-guardianes-y-estalactitas',
        scenery: 'w9_temple',
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: 'El escudo de runas del guardián para los pájaros de frente. Cada ACIERTO apaga una runa… y las estalactitas del techo caen si les das.' },
        mechanics: [STALS],
        blocks: [...stal(1712), ...stal(1968), ...st.blocks],
        enemies: [foe('deepguard', 1400, G), foe('basic', 2170, st.top)],
      },
      fort,
      back,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-8: El gólem del abismo. Se presenta el GÓLEM DE CRISTAL: cada golpe solo le rompe una capa… pero una explosión las
// rompe todas. Tres cristales en cadena llevan la explosión hasta su celda.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const tw = tower('glass', 1370, 2, { enemies: ['basic', 'bucket'] });
  const cell = frame('stone', 1900, G, 180, 112, { pw: 24 });
  const hut = frame('wood', 2140, G, 130, 100);
  return fin(
    compose(
      {
        id: '9-8',
        name: 'El gólem del abismo',
        kind: 'normal',
        archetype: 'gólem-y-cadena-de-cristales',
        scenery: 'w9_crystals',
        birds: ['red', 'black', 'yellow', 'red', 'blue', 'red'],
        tables: ALL,
        objective: { type: 'enemies', text: 'El gólem de cristal tiene tres capas: cada golpe rompe solo una. ¡Pero una explosión las rompe todas! Enciende la cadena de cristales.' },
        mechanics: [BOOMS],
        blocks: [box('stone', 1600, G), boom(1600, G - 44), box('stone', 1740, G), boom(1740, G - 44), ...cell.blocks, boom(1900, cell.top), ...hut.blocks],
        enemies: [foe('abyssgolem', 1900, G), foe('helmet', 2140, G), foe('stonescorp', 2140, hut.top)],
      },
      tw,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-9: Las galerías profundas. ESTRUCTURAS SUBTERRÁNEAS: dos galerías bajo el nivel del suelo con su tapa; encima de
// cada una cuelga una estalactita que la rompe al caer; al fondo, una madriguera de tierra. Entre ellas, el gusano.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const pA = pitBunker(1420, { width: 230, depth: 92, lidM: 'wood', enemies: ['miner'], tag: 'tapa-galería-a' });
  const pB = pitBunker(1880, { width: 240, depth: 92, lidM: 'stone', enemies: ['bucket', 'helmet'], tag: 'tapa-galería-b' });
  const den = bunker(2140, { width: 130, depth: 104, wall: 40, roofM: 'wood', enemies: ['basic'] }); // madriguera de tierra
  return fin(
    compose(
      {
        id: '9-9',
        name: 'Las galerías profundas',
        kind: 'normal',
        archetype: 'galerías-subterráneas-con-estalactitas',
        scenery: 'w9_mines',
        birds: ['red', 'black', 'yellow', 'blue', 'red', 'black'],
        tables: ALL,
        objective: { type: 'enemies', text: 'Los mineros se esconden en galerías BAJO el suelo. Rompe las tapas: tira las estalactitas, usa la dinamita o un tiro por arriba.' },
        mechanics: [STALS],
        blocks: [...stal(1420, 130), ...stal(1880, 130), box('tnt', 1880, pB.top, 44)],
        enemies: [worm([1645, 1200]), bat(1645, 400)],
      },
      pA,
      pB,
      den,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-10: ESPECIAL — La sala de la tabla del 8. UNA SOLA TABLA (con factor oculto: 8 × ? = 56). Tres guardianes: cada
// acierto apaga una runa de TODOS; el 3.er acierto, además, abre la puerta de las runas.
// ---------------------------------------------------------------------------
const l10 = (() => {
  const under = frame('stone', 1620, G, 150, 100);
  const door = gate('stone', 1830, G, 230, { w: 26, tag: 'puerta-de-las-runas', trigger: 'correct:3', lever: { x: 1200, y: G - 40 } });
  const inner = frame('stone', 2040, G, 170, 110, { pw: 24 });
  return fin(
    compose(
      {
        id: '9-10',
        name: 'La sala de la tabla del 8',
        kind: 'special',
        archetype: 'una-sola-tabla-runas-y-puerta',
        scenery: 'w9_temple',
        birds: ['red', 'yellow', 'red', 'blue', 'black', 'red'],
        tables: [8],
        math: { hidden: 0.35 },
        objective: { type: 'enemies', text: '¡Solo la tabla del 8! Cada acierto apaga una runa de los tres guardianes, y el 3.er acierto abre la puerta de las runas.' },
        blocks: [...under.blocks, ...inner.blocks],
        enemies: [foe('deepguard', 1360, G), foe('deepguard', 1620, under.top), foe('basic', 1620, G), foe('deepguard', 2040, G), foe('bucket', 2040, inner.top)],
      },
      door,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-11: La Ciudad de los Titanes. TORRE ALTÍSIMA de cuatro pisos, un montacargas con un BERSERKER de élite (cada golpe
// que aguanta lo enfurece: mejor uno fuerte) y la caseta del escorpión. Un murciélago vigila el hueco.
// ---------------------------------------------------------------------------
const l11 = (() => {
  const tt = tallTower('wood', 1460, 4, { enemies: ['miner', null, 'bucket', null], roof: 'basic' });
  const L = lift(1810, 610, 220, 'montacargas-c', [{ dx: 0, dy: -160 }]);
  const f = frame('stone', 2110, G, 170, 104, { pw: 24 });
  return fin(
    compose(
      {
        id: '9-11',
        name: 'La Ciudad de los Titanes',
        kind: 'normal',
        archetype: 'torre-altísima-y-montacargas-con-élite',
        scenery: 'w9_city',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'black', 'red'],
        tables: ALL,
        math: { hidden: 0.2 },
        objective: { type: 'enemies', text: '¡La ciudad de los titanes! En el montacargas viaja un Berserker de élite: cada golpe flojo lo enfurece, así que dale uno bien fuerte.' },
        mechanics: [lifts(L)],
        blocks: [...f.blocks],
        enemies: [foe('elite_berserker', 1810, L.top), foe('stonescorp', 2110, G), foe('helmet', 2110, f.top), bat(1650, 360)],
      },
      tt,
      L,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-12: El paso del coloso. Abismo de dos losas (con el gólem encima), ROCAS que caen cada dos turnos y una fortaleza
// con un MINERO DE ÉLITE (coraza de élite + coraza de minero: tírale la roca o el techo).
// ---------------------------------------------------------------------------
const l12 = (() => {
  const left = stack('stone', 1290, G, 2);
  const ab = abyss(1470, 1790, 2); // losas en 1550 y 1710
  const hut = frame('wood', 1710, G, 130, 100);
  const fort = fortress('stone', 2020, { cols: 2, floors: 2, cell: 130, h: 104, mats: ['stone', 'wood'], enemies: [[null, 'stonescorp'], ['helmet']] });
  return fin(
    compose(
      {
        id: '9-12',
        name: 'El paso del coloso',
        kind: 'normal',
        archetype: 'abismo-rocas-y-fortaleza-de-élite',
        scenery: 'w9_temple',
        birds: ['red', 'black', 'yellow', 'red', 'blue', 'black', 'red'],
        tables: ALL,
        math: { hidden: 0.2 },
        objective: { type: 'enemies', text: 'El gólem está sobre una losa agrietada: ¡al abismo con él! Las rocas gigantes caen donde marca la sombra; aprovéchalas contra el minero de élite.' },
        mechanics: [boulders([2020, 1550, 1300])],
        blocks: [...left.blocks, box('wood', 1608, G, 36), ...hut.blocks],
        enemies: [foe('basic', 1290, left.top), foe('abyssgolem', 1546, G), foe('bucket', 1710, G), foe('miner', 1955, G, { variant: 'elite' })],
      },
      ab,
      fort,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 9-13: DESAFÍO — El reto del abismo. Todo junto y con los pájaros justos: murciélago, guardián, losas con cristales,
// montacargas con el gólem y un REGENERADOR de élite al fondo (si pasa un turno sin golpes, se cura).
// ---------------------------------------------------------------------------
const l13 = (() => {
  const ab = abyss(1480, 1800, 2, { hp: 40 }); // losas en 1560 y 1720
  const t1 = tower('wood', 1560, 1, { span: 124, enemies: ['miner'] });
  const L = lift(2000, 610, 210, 'montacargas-d', [{ dx: 0, dy: 130 }]);
  return fin(
    compose(
      {
        id: '9-13',
        name: 'El reto del abismo',
        kind: 'challenge',
        archetype: 'desafío-todo-el-abismo',
        scenery: 'w9_city',
        birds: ['red', 'black', 'yellow', 'blue', 'black', 'red'],
        tables: ALL,
        math: { hidden: 0.3 },
        objective: { type: 'enemies', text: '¡DESAFÍO! Usa todo lo aprendido: losas al abismo, cristales en cadena y explosiones contra el gólem. Al Regenerador hay que vencerlo sin darle un turno de descanso.' },
        mechanics: [{ type: 'w9BoomCrystals', chainRadius: 270 }, lifts(L)],
        blocks: [boom(1560, t1.top), boom(1768, G), boom(2062, L.top)],
        enemies: [bat(1320, 520), foe('deepguard', 1300, G), foe('stonescorp', 1695, G), foe('abyssgolem', 1968, L.top), foe('elite_regen', 2180, G)],
      },
      ab,
      t1,
      L,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 9-14: JEFE FINAL — KRONOS, EL TITÁN DE PIEDRA (entities/bosses/v4/kronos.js). Sus dos puños son piezas independientes;
// el cristal de su frente y las runas de su pecho se debilitan por separado. Herramientas de la arena: dos cristales
// explosivos a sus pies (agrietan sus puños), dos estalactitas sobre su cabeza (rompen el cristal de la frente) y la
// torre de su guardia, que él mismo aplasta a puñetazos.
// ---------------------------------------------------------------------------
const l14 = (() => {
  const L1 = frame('stone', 1400, G, 150, 110, { pw: 24 });
  const L2 = frame('wood', 1400, L1.top, 140, 90);
  return {
    id: '9-14',
    name: 'Kronos, el Titán de Piedra',
    kind: 'boss',
    archetype: 'jefe-final-kronos',
    scenery: 'w9_city',
    birds: ['red', 'black', 'yellow', 'red', 'blue', 'black', 'red', 'yellow', 'red'],
    tables: ALL,
    math: { hidden: 0.2 },
    objective: { type: 'enemies', text: '¡KRONOS! Rompe sus dos puños, el cristal de su frente y las runas de su pecho. Los cristales explosivos y las estalactitas te ayudan, ¡y cada acierto es un golpe!' },
    boss: true,
    starThresholds: [30000, 56000, 72000],
    mechanics: [{ type: 'w9BoomCrystals', radius: 170, damage: 100 }, STALS],
    blocks: [...L1.blocks, ...L2.blocks, box('glass', 1400, L2.top, 44), box('stone', 1770, G), boom(1770, G - 44), boom(1705, G), box('tnt', 1600, G, 44), ...stal(1985, 130), ...stal(2110, 120)],
    enemies: [{ type: 'boss', bossType: 'kronos', x: 2040, y: G - 99 }, foe('miner', 1400, G), foe('basic', 1400, L1.top)],
  };
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14];
