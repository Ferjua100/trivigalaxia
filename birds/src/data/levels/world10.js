// Mundo 10 — EL REINO DE LOS DRAGONES (4.0, segunda campaña). Dueño: agente `world10`.
// Volcanes, castillos medievales, montañas flotantes y dragones. 15 niveles: 11 normales, 2 especiales, 1 desafío y
// el jefe final (IGNAR, EL DRAGÓN ETERNO). Tablas 2-12 mezcladas y factor oculto (7 × ? = 56) con moderación.
//
// Cada nivel tiene una CONFIGURACIÓN distinta y los enemigos y mecánicas se presentan de uno en uno:
//   10-1  castillo de dos torres ............................ presenta el DRAGÓN JOVEN (nube de humo)
//   10-2  patio con dos BOCAS DE FUEGO que se turnan ......... presenta el CABALLERO DE FUEGO (parada)
//   10-3  techo de piedra sobre pilares de CERA .............. presenta el GUARDIÁN DE LAVA (lava / roca)
//   10-4  muralla altísima + CORRIENTE DE AIRE ............... presenta el DRAGÓN VOLADOR (se marea si aciertas a la primera)
//   10-5  ESPECIAL «rescate»: HUEVOS de dragón que eclosionan (toca el huevo antes y lo pones a salvo)
//   10-6  tres PLATAFORMAS VOLADORAS ......................... presenta el DRAGÓN BLINDADO (armadura)
//   10-7  fuerte de madera bajo las ROCAS VOLCÁNICAS ......... presenta la SALAMANDRA EXPLOSIVA (corre y explota)
//   10-8  armería de dos pisos: bocas de fuego + cera (el fuego derrite la puerta y quita armaduras)
//   10-9  ESPECIAL «tesoro»: la cámara del dragón dorado, SOLO la tabla del 12, montones de oro que dan monedas
//   10-10 puente de madera sobre bocas de fuego (se quema por turnos) + corriente de aire + ÉLITE berserker
//   10-11 criadero en las alturas: torre altísima, huevos, plataformas voladoras y dragones voladores
//   10-12 fragua de cera bajo las rocas del volcán (cera que se derrite a la vez por turnos y por calor) + élite
//   10-13 guardia del palacio: gran fortaleza de tres pisos y una boca de fuego A INTERVALOS (de reloj)
//   10-14 DESAFÍO: 5 pájaros contados, dragón LEGENDARIO en una plataforma voladora, todo mezclado
//   10-15 JEFE FINAL: Ignar, el Dragón Eterno (cuatro fases; entities/bosses/v4/ignar.js)
// Escenarios (se usan los cinco fondos, nunca más de dos niveles seguidos con el mismo): Castillo de los Dragones,
// Valle de Lava, Nido de Dragones, Montañas Ardientes, Palacio del Dragón Dorado (+ el palacio en llamas del jefe).
// Mecánicas: systems/mechanics/v4w10.js · enemigos: data/enemies/v4w10.js + entities/behaviors/v4w10.js.
// Versiones ascendidas: data/levels/ascended/world10.js (mismos ids).
import { G, T, post, beam, box, foe, frame, stack, seat } from './helpers.js';
import { fin, compose } from './world7.js';
import { tower, fortress, tallTower, platform, hut, wall, bridge } from './prefabs.js';
import { registerScenario } from '../scenery.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const GROUND = 'ground_world10';

// ---------------------------------------------------------------------------
// Escenarios del mundo (capas de profundidad con parallax, ambiente y resplandores de lava)
// ---------------------------------------------------------------------------
const sil = (key, x, scale, color, o = {}) => ({ key, x, y: G - 34, depth: 'far', parallax: 0.45, silhouette: color, detail: 0.32, alpha: 0.9, ...o, scale: scale * 0.62 });
const mid = (key, x, scale, o = {}) => ({ key, x, y: G + 8, scale, depth: 'mid', parallax: 0.62, ...o });
const near = (key, x, scale, o = {}) => ({ key, x, y: G + 12, scale, depth: 'near', parallax: 0.86, tint: 0xc8b0a0, ...o });
const front = (key, x, scale, peek = 90, o = {}) => ({ key, x, y: 900 - peek, origin: [0.5, 0], scale, depth: 'front', parallax: 1.22, tint: 0x5a3a30, ...o });
const EMBERS = { type: 'embers', density: 0.7 };

registerScenario('w10_castle', 10, 'El Castillo de los Dragones', 'bg_w10_castle', GROUND, {
  clouds: false,
  backdrop: { color: 0xffe8d0, alpha: 0.16 },
  horizon: { color: 0xd89a70, alpha: 0.42, h: 110 },
  layers: [
    sil('prop_watchtower', 1210, 1.15, 0x4a2a30),
    sil('prop_arch', 2010, 1.0, 0x4a2a30, { flipX: true }),
    mid('obj_banner', 760, 0.34, { y: G - 6, tint: 0xd8b8a8, sway: { amp: 1.4, speed: 0.8 } }),
    near('prop_campfire', 640, 0.4),
    near('obj_banner', 2360, 0.42, { y: G + 4, sway: { amp: 1.6, speed: 0.7 } }),
    front('prop_column', 2300, 0.9, 80, { tint: 0x4a3030 }),
  ],
  ambient: [EMBERS, { type: 'dust', density: 0.5, tints: [0xffd8a8, 0xfff0d8] }, { type: 'rays', alpha: 0.1, count: 3, from: 0.2, tint: 0xffd0a0 }],
  glows: [{ x: 640, y: G - 60, scale: 1.6, color: 0xff9040, alpha: 0.4, parallax: 0.86, pulse: 0.3, speed: 4 }],
  vignette: 0.24,
});
registerScenario('w10_valley', 10, 'El Valle de Lava', 'bg_w10_valley', GROUND, {
  clouds: false,
  backdrop: { color: 0xffd8b8, alpha: 0.18 },
  horizon: { color: 0xc86a38, alpha: 0.46, h: 120 },
  layers: [
    sil('prop_lavarock', 1960, 0.7, 0x3a1c18, { alpha: 0.6 }),
    near('prop_lavarock', 650, 0.36),
    near('prop_lavarock', 2340, 0.3, { flipX: true }),
    front('prop_lavarock', 1540, 0.8, 70, { tint: 0x4a2620 }),
  ],
  ambient: [{ type: 'embers', density: 1.1 }, { type: 'steam', density: 0.5, alpha: 0.22 }],
  glows: [
    { x: 1100, y: G - 20, scale: 5, color: 0xff5a1a, alpha: 0.2, parallax: 0.6, pulse: 0.3, speed: 1.2 },
    { x: 2100, y: G - 40, scale: 4, color: 0xff7a1a, alpha: 0.16, parallax: 0.6, pulse: 0.25, speed: 0.9 },
  ],
  vignette: 0.3,
});
registerScenario('w10_nest', 10, 'El Nido de los Dragones', 'bg_w10_nest', GROUND, {
  clouds: false,
  backdrop: { color: 0xfff4e0, alpha: 0.2 },
  horizon: { color: 0xe8c8a0, alpha: 0.44, h: 110 },
  layers: [
    sil('prop_floatrock', 1220, 0.8, 0x6a5a48, { y: 400, bob: { amp: 9, speed: 0.4 } }),
    sil('prop_waterfallrock', 2010, 1.0, 0x6a5a48),
    near('prop_fern', 620, 0.46, { tint: 0xc8d0b0 }),
    front('prop_fern', 1580, 0.9, 80, { tint: 0x5a6048 }),
  ],
  ambient: [{ type: 'leaves', density: 0.4 }, { type: 'dust', density: 0.6, tints: [0xffffff, 0xffe8b8] }, { type: 'rays', alpha: 0.12, count: 3, from: 0.3, tint: 0xfff0c8 }],
  vignette: 0.18,
});
registerScenario('w10_mountains', 10, 'Las Montañas Ardientes', 'bg_w10_mountains', GROUND, {
  clouds: false,
  backdrop: { color: 0xffd0c0, alpha: 0.18 },
  horizon: { color: 0xb85a48, alpha: 0.46, h: 120 },
  layers: [
    sil('prop_floatrock', 1200, 0.9, 0x3a1820, { y: 380, bob: { amp: 10, speed: 0.35 } }),
    sil('prop_floatrock', 2040, 0.6, 0x3a1820, { y: 300, bob: { amp: 8, speed: 0.45 }, flipX: true }),
    near('prop_lavarock', 660, 0.34),
    front('prop_floatrock', 2300, 0.6, 60, { tint: 0x4a2028 }),
  ],
  ambient: [{ type: 'embers', density: 1.2, tints: [0xff6a00, 0xffc93c, 0xff3d00] }, { type: 'fog', alpha: 0.2, tint: 0xffc8a8 }],
  glows: [{ x: 1500, y: 200, scale: 6, color: 0xff6a3a, alpha: 0.14, parallax: 0.4, pulse: 0.2, speed: 0.6 }],
  vignette: 0.3,
});
registerScenario('w10_palace', 10, 'El Palacio del Dragón Dorado', 'bg_w10_palace', GROUND, {
  clouds: false,
  backdrop: { color: 0xfff0d0, alpha: 0.16 },
  horizon: { color: 0xc89a48, alpha: 0.4, h: 100 },
  layers: [
    near('prop_coinpile', 640, 0.42, { tint: 0xe0d0a8 }),
    near('obj_banner', 2370, 0.44, { y: G + 4, sway: { amp: 1.4, speed: 0.7 } }),
    front('prop_coinpile', 2280, 0.8, 70, { tint: 0x6a5020 }),
  ],
  ambient: [{ type: 'glints', density: 0.8, tints: [0xffe08a, 0xffffff, 0xffc93c], top: 380 }, { type: 'dust', density: 0.6, tints: [0xffe8a8, 0xffffff] }, { type: 'rays', alpha: 0.12, count: 3, from: 0.4, tint: 0xfff0b0 }],
  vignette: 0.24,
});
// el palacio durante el combate con Ignar: de noche y con brasas (variante del mismo fondo)
registerScenario('w10_throne', 10, 'El salón del trono de Ignar', 'bg_w10_palace', GROUND, {
  variant: true,
  clouds: false,
  backdrop: { color: 0xa85a48, alpha: 0.8, blend: 'multiply' },
  horizon: { color: 0x8a3a20, alpha: 0.5, h: 120 },
  layers: [near('prop_coinpile', 640, 0.42, { tint: 0xc8a070 }), near('obj_banner', 2380, 0.44, { y: G + 4, tint: 0xb08878, sway: { amp: 1.4, speed: 0.7 } }), front('prop_coinpile', 2330, 0.8, 70, { tint: 0x5a3018 })],
  ambient: [{ type: 'embers', density: 1.4 }, { type: 'glints', density: 0.4, tints: [0xffe08a, 0xffc93c], top: 380 }],
  glows: [{ x: 1500, y: G - 60, scale: 7, color: 0xff5a1a, alpha: 0.16, parallax: 0.7, pulse: 0.3, speed: 1.1 }],
  vignette: 0.36,
});

// ---------------------------------------------------------------------------
// Ayudas del mundo 10 (las usa también data/levels/ascended/world10.js)
// ---------------------------------------------------------------------------
/** BLOQUE DE CERA apoyado en `base` (se derrite: mecánica w10Wax) */
export const wax = (x, base, w = 60, h = 70) => ({ m: 'wood', x, y: base - h / 2, w, h, hp: 38, texture: 'obj_waxblock', tag: 'w10_wax' });
/** Marco con pilares de CERA y viga de piedra: {blocks, top} */
export function waxFrame(cx, base, span, h, pw = 44, beamM = 'stone') {
  const off = span / 2 - pw / 2;
  return { blocks: [wax(cx - off, base, pw, h), wax(cx + off, base, pw, h), beam(beamM, cx, base - h, span)], top: base - h - T };
}
export const WAX = (o = {}) => ({ type: 'w10Wax', ...o });
/** HUEVO DE DRAGÓN apoyado en `base` (extra = turnos de más antes de eclosionar) */
export const egg = (x, base, extra = 0) => ({ m: 'glass', x, y: base - 29, w: 44, h: 58, hp: 16, texture: 'obj_dragonegg', tag: 'w10_egg', hatchExtra: extra });
export const EGGS = (o = {}) => ({ type: 'w10Eggs', ...o });
/** MONTÓN DE ORO apoyado en `base` */
export const gold = (x, base, w = 84, h = 60) => ({ m: 'glass', x, y: base - h / 2, w, h, hp: 18, texture: 'obj_treasurepile', tag: 'w10_treasure' });
export const TREASURE = (o = {}) => ({ type: 'w10Treasure', ...o });
/** PLATAFORMA VOLADORA: pieza {blocks, top}. move = {dy, period} (sube y baja; con dx lo que lleva encima resbala) */
export function wing(x, y, w = 180, move = { dy: -120, period: 7000 }) {
  return { blocks: [{ m: 'stone', x, y, w, h: 26, static: true, invulnerable: true, tag: 'w10_wing', move: { type: 'linear', ...move } }], enemies: [], top: y - 13 };
}
export const WINGS = (o = {}) => ({ type: 'w10WingPlats', ...o });
/** BOCAS DE FUEGO: vents(lista, opciones) */
export const vents = (list, o = {}) => ({ type: 'w10FireVents', vents: list, ...o });
/** Boca apoyada en `base` */
export const vent = (x, base, dir = 'up', len = 280, phase = 0) => ({ x, y: base - 41, dir, len, phase });
export const drafts = (list, o = {}) => ({ type: 'w10Updrafts', drafts: list, ...o });
export const volc = (o = {}) => ({ type: 'w10VolcRocks', ...o });
/** MURALLA indestructible de n sillares (60 × 90) desde el suelo */
export const rampart = (x, n, base = G) => Array.from({ length: n }, (_, i) => ({ m: 'stone', x, y: base - 45 - i * 90, w: 60, h: 90, static: true, invulnerable: true, tag: 'w10_rampart' }));

const L = (o) => ({ kind: 'normal', ground: GROUND, tables: ALL, blocks: [], enemies: [], ...o });

// ---------------------------------------------------------------------------
// 10-1: Las puertas del castillo. Bienvenida: dos estructuras clásicas y el DRAGÓN JOVEN (tose humo).
// ---------------------------------------------------------------------------
const l1 = fin(
  compose(
    L({
      id: '10-1',
      name: 'Las puertas del castillo',
      archetype: 'castillo-de-dos-torres',
      bg: 'bg_w10_castle',
      birds: ['red', 'yellow', 'blue', 'red', 'red', 'yellow'],
      objective: { type: 'enemies', text: '¡Dragones jóvenes en el castillo! Aún no saben echar fuego: tosen humo. Derriba las torres.' },
    }),
    tower('stone', 1400, 2, { enemies: ['dragonling', null], roof: 'basic' }),
    fortress('wood', 1830, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'wood'], enemies: [['bucket', null, 'dragonling'], [null, 'helmet']] }),
  ),
);

// ---------------------------------------------------------------------------
// 10-2: El patio de las antorchas. BOCAS DE FUEGO que se turnan (una cada turno) y el CABALLERO DE FUEGO.
// ---------------------------------------------------------------------------
const l2 = fin(
  compose(
    L({
      id: '10-2',
      name: 'El patio de las antorchas',
      archetype: 'patio-con-bocas-de-fuego',
      bg: 'bg_w10_castle',
      birds: ['red', 'yellow', 'red', 'black', 'blue', 'red'],
      objective: { type: 'enemies', text: 'Las bocas de dragón se turnan para echar fuego. ¡Y cuidado con el caballero: para el primer golpe!' },
      mechanics: [vents([vent(1330, G, 'up', 290), vent(1660, G, 'up', 290, 1)])],
      enemies: [foe('fireknight', 1495, G)],
    }),
    hut('wood', 1860, { enemy: 'dragonling' }),
    tower('stone', 2100, 1, { enemies: ['helmet'], roof: 'fireknight' }),
  ),
);

// ---------------------------------------------------------------------------
// 10-3: El valle de lava. CERA: un techo de piedra sobre pilares de cera que se derriten cada turno, y el
// GUARDIÁN DE LAVA debajo (un turno lava, otro roca).
// ---------------------------------------------------------------------------
const l3 = (() => {
  const a = waxFrame(1500, G, 264, 110);
  const c = frame('wood', 2110, G, 150, 100);
  return fin(
    compose(
      L({
        id: '10-3',
        name: 'El valle de lava',
        archetype: 'techo-sobre-pilares-de-cera',
        bg: 'bg_w10_valley',
        birds: ['red', 'ice', 'yellow', 'red', 'black', 'red'],
        objective: { type: 'enemies', text: 'Con el calor del valle, la cera se derrite un poco cada turno. Al guardián de lava, dale cuando NO brille.' },
        mechanics: [WAX({ every: 1 })],
        blocks: [...a.blocks, box('stone', 1420, a.top), box('stone', 1580, a.top), wax(1880, G, 70, 80), wax(1880, G - 80, 70, 80), ...c.blocks, box('wood', 2110, c.top)],
        enemies: [foe('lavaguard', 1500, G), foe('bucket', 1500, a.top), foe('dragonling', 1700, G), foe('dragonling', 1880, G - 160), foe('helmet', 2110, G)],
      }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-4: Corrientes del cañón. Una MURALLA altísima y una CORRIENTE DE AIRE que sube al pájaro por encima.
// Se presenta el DRAGÓN VOLADOR (da vueltas; acertar a la primera lo marea).
// ---------------------------------------------------------------------------
const l4 = (() => {
  const p = platform(1840, 440, 240);
  return fin(
    compose(
      L({
        id: '10-4',
        name: 'Corrientes del cañón',
        archetype: 'muralla-y-corriente-de-aire',
        bg: 'bg_w10_valley',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'black', 'red'],
        objective: { type: 'enemies', text: 'La muralla es muy alta… Apunta bajo, al remolino de aire caliente, y tu pájaro subirá por encima. ¡Mira cómo sube la línea de puntos!' },
        mechanics: [drafts([{ x: 1215, w: 150, top: 430 }])],
        blocks: rampart(1410, 4),
        enemies: [foe('bucket', 1790, p.top), foe('helmet', 1890, p.top), { type: 'flydragon', x: 1760, y: 250 }],
      }),
      p,
      fortress('wood', 1600, { cols: 2, floors: 1, cell: 120, enemies: [['dragonling', 'dragonling']] }),
      tower('wood', 2060, 2, { enemies: ['helmet', null], roof: 'bucket' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-5 (ESPECIAL): El nido de los dragones. HUEVOS que eclosionan: toca el huevo antes con un pájaro y lo pones a salvo.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const b = platform(1720, 560, 260, { m: 'wood' });
  const c = platform(1940, 430, 230, { m: 'wood' });
  return fin(
    compose(
      L({
        id: '10-5',
        name: 'El nido de los dragones',
        kind: 'special',
        archetype: 'rescate-de-huevos',
        bg: 'bg_w10_nest',
        birds: ['red', 'blue', 'yellow', 'red', 'blue', 'red', 'yellow'],
        objective: { type: 'enemies', text: 'ESPECIAL: ¡los huevos van a eclosionar! Tócalos antes con un pájaro para ponerlos a salvo… y derrota a los dragones.' },
        mechanics: [EGGS({ hatch: 3 })],
        blocks: [egg(1370, G), egg(1640, b.top, 1), egg(1885, c.top, 2), egg(1995, c.top, 2)],
        enemies: [foe('dragonling', 1450, G), foe('dragonling', 1770, b.top), foe('bucket', 1940, c.top), { type: 'flydragon', x: 1560, y: 300 }],
      }),
      wall('wood', 1290, 1, 2),
      b,
      c,
      hut('wood', 2110, { enemy: 'helmet' }),
    ),
    { extra: 9000 },
  );
})();

// ---------------------------------------------------------------------------
// 10-6: Las islas aladas. PLATAFORMAS VOLADORAS (dos golpes y caen) y el DRAGÓN BLINDADO (armadura).
// ---------------------------------------------------------------------------
const l6 = (() => {
  const a = wing(1380, 610, 170, { dy: -130, period: 6500 });
  const b = wing(1690, 470, 200, { dy: 110, period: 9000 });
  const c = wing(2090, 540, 190, { dy: 130, period: 7500 });
  return fin(
    compose(
      L({
        id: '10-6',
        name: 'Las islas aladas',
        archetype: 'plataformas-voladoras',
        bg: 'bg_w10_mountains',
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Las plataformas con alas van y vienen. Con dos golpes pierden las plumas… ¡y caen con lo que llevan!' },
        mechanics: [WINGS()],
        enemies: [foe('dragonling', 1380, a.top), foe('armordragon', 1690, b.top), foe('bucket', 2050, c.top), foe('helmet', 2130, c.top), foe('dragonling', 1560, G)],
      }),
      a,
      b,
      c,
      hut('stone', 1880, { enemy: 'armordragon' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-7: La lluvia del volcán. ROCAS VOLCÁNICAS (las dianas avisan) y la SALAMANDRA EXPLOSIVA (corre y explota).
// ---------------------------------------------------------------------------
const l7 = fin(
  compose(
    L({
      id: '10-7',
      name: 'La lluvia del volcán',
      archetype: 'fuerte-bajo-el-volcan',
      bg: 'bg_w10_mountains',
      birds: ['red', 'blue', 'yellow', 'red', 'black', 'red', 'yellow'],
      objective: { type: 'enemies', text: 'El volcán lanza rocas ardiendo: mira las dianas. A la salamandra, un golpecito… ¡y que explote junto a sus amigos!' },
      mechanics: [volc({ every: 2, startTurn: 2, count: 2, xs: [1500, 1960, 1720, 2150, 1400, 2060], max: 3 })],
      blocks: [box('wood', 2090, G)],
      enemies: [foe('helmet', 2170, G)],
    }),
    fortress('wood', 1500, { cols: 3, floors: 2, cell: 110, enemies: [['salamander', 'helmet', 'dragonling'], ['bucket', 'salamander']] }),
    tower('stone', 1950, 2, { enemies: ['salamander', 'fireknight'] }),
  ),
);

// ---------------------------------------------------------------------------
// 10-8: La armería ardiente. Dos pisos: abajo, una boca de fuego derrite la puerta de cera y le quita la armadura
// al dragón blindado; arriba, otra boca hace de muro de fuego un turno sí y otro no.
// ---------------------------------------------------------------------------
const l8 = (() => {
  const shelf = platform(1770, 590, 580);
  return fin(
    compose(
      L({
        id: '10-8',
        name: 'La armería ardiente',
        archetype: 'armeria-de-dos-pisos',
        bg: 'bg_w10_castle',
        birds: ['red', 'yellow', 'black', 'ice', 'red', 'blue', 'red'],
        objective: { type: 'enemies', text: 'El fuego de la armería derrite la puerta de cera… ¡y pone al rojo la armadura del dragón blindado!' },
        mechanics: [vents([vent(1250, G, 'right', 270, 1), vent(1525, shelf.top, 'up', 230, 0)]), WAX({ every: 0 })],
        blocks: [wax(1440, G, 60, 70), wax(1440, G - 70, 60, 70), box('wood', 2130, G)],
        enemies: [foe('armordragon', 1590, G), foe('salamander', 1720, G), foe('fireknight', 1850, G), foe('fireknight', 1960, shelf.top), foe('bucket', 2200, G)],
      }),
      shelf,
      hut('wood', 1760, { enemy: 'dragonling', base: shelf.top }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-9 (ESPECIAL): El tesoro del dragón dorado. SOLO la tabla del 12 y montones de oro que dan monedas.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const col = stack('stone', 1290, G, 3);
  const f = fortress('stone', 1680, { cols: 3, floors: 2, cell: 120, enemies: [[null, 'lavaguard', null], ['fireknight', 'fireknight']] });
  const w = wing(1990, 540, 190, { dy: -110, period: 7000 });
  return fin(
    compose(
      L({
        id: '10-9',
        name: 'El tesoro del dragón dorado',
        kind: 'special',
        archetype: 'camara-del-tesoro',
        bg: 'bg_w10_palace',
        tables: [12],
        math: { hidden: 0 },
        birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'ESPECIAL: la cámara del tesoro. Solo la TABLA DEL 12. ¡Rompe los montones de oro y llévate las monedas!' },
        mechanics: [TREASURE({ coins: 6 }), WINGS()],
        blocks: [...col.blocks, gold(1290, col.top), gold(1566, G, 76, 54), gold(1794, G, 76, 54), gold(1680, f.top), gold(1990, w.top), gold(2190, G, 76, 54)],
        enemies: [{ type: 'flydragon', x: 1480, y: 300 }, foe('armordragon', 2095, G)],
      }),
      f,
      w,
    ),
    { extra: 5000 },
  );
})();

// ---------------------------------------------------------------------------
// 10-10: El puente de fuego. Un puente de madera sobre dos bocas de fuego que lo van quemando, una corriente de
// aire para subir a él y el primer ÉLITE del mundo (berserker).
// ---------------------------------------------------------------------------
const l10 = (() => {
  const br = bridge('wood', 1380, 1980, G - 170, { step: 150, pillarM: 'stone' });
  return fin(
    compose(
      L({
        id: '10-10',
        name: 'El puente de fuego',
        archetype: 'puente-que-se-quema',
        bg: 'bg_w10_valley',
        birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Las bocas de fuego queman el puente de madera turno a turno. ¡Ojo con el berserker: cada golpe lo enfada más!' },
        mechanics: [vents([vent(1470, G, 'up', 112), vent(1890, G, 'up', 112, 1)], { burn: 30 }), drafts([{ x: 1235, w: 140, top: 470 }])],
        blocks: [post('stone', 1402, G, 170, 44), post('stone', 1958, G, 170, 44)],
        enemies: [foe('dragonling', 1455, br.top), foe('fireknight', 1605, br.top), foe('elite_berserker', 1755, br.top), foe('helmet', 1905, br.top), foe('salamander', 1605, G), foe('salamander', 1755, G)],
      }),
      br,
      tower('stone', 2140, 1, { enemies: ['armordragon'] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-11: El criadero de las alturas. Torre altísima con huevos, plataformas voladoras con más huevos y dragones voladores.
// ---------------------------------------------------------------------------
const l11 = (() => {
  const a = wing(1810, 520, 190, { dy: -130, period: 7000 });
  const b = wing(2020, 570, 180, { dy: -60, period: 9000 });
  return fin(
    compose(
      L({
        id: '10-11',
        name: 'El criadero de las alturas',
        archetype: 'torre-nido-y-plataformas',
        bg: 'bg_w10_nest',
        birds: ['red', 'blue', 'yellow', 'red', 'black', 'blue', 'yellow', 'red'],
        objective: { type: 'enemies', text: '¡Huevos por todas partes y cada vez más arriba! Ponlos a salvo antes de que nazcan más dragones.' },
        mechanics: [EGGS({ hatch: 3 }), WINGS()],
        blocks: [egg(1500, G - 114), egg(1500, G - 342, 2), egg(1765, a.top, 1), egg(1980, b.top, 2)],
        enemies: [foe('dragonling', 1850, a.top, { variant: 'elite' }), foe('bucket', 2055, b.top), { type: 'flydragon', x: 1670, y: 215, behavior: { id: 'w10Fly', ry: 38 } }],
      }),
      tallTower('wood', 1500, 4, { enemies: ['dragonling', null, 'helmet', null], roof: 'bucket' }),
      a,
      b,
      hut('wood', 2090, { enemy: 'armordragon' }),
    ),
    { extra: 9000 },
  );
})();

// ---------------------------------------------------------------------------
// 10-12: La fragua del volcán. Una fortaleza con pilares de CERA bajo las ROCAS del volcán: la cera se derrite
// cada dos turnos y, además, con el calor de cada roca. Guardián de lava de ÉLITE.
// ---------------------------------------------------------------------------
const l12 = (() => {
  const P = 44;
  const lower = [wax(1500, G, P, 110), wax(1680, G, P, 110), wax(1860, G, P, 110), beam('stone', 1680, G - 110, 404)];
  const t1 = G - 110 - T;
  const upper = [wax(1590, t1, P, 100), wax(1770, t1, P, 100), beam('stone', 1680, t1 - 100, 224)];
  const t2 = t1 - 100 - T;
  return fin(
    compose(
      L({
        id: '10-12',
        name: 'La fragua del volcán',
        archetype: 'fortaleza-de-cera',
        bg: 'bg_w10_mountains',
        birds: ['red', 'ice', 'black', 'yellow', 'red', 'blue', 'ice'],
        objective: { type: 'enemies', text: 'Toda la fragua se sostiene sobre cera… y el volcán no deja de lanzar rocas. ¡El hielo enfría a los guardianes de lava!' },
        mechanics: [WAX({ every: 2, startTurn: 2 }), volc({ every: 2, startTurn: 1, count: 2, xs: [1680, 2090, 1500, 1860, 1960, 1400], max: 3 })],
        blocks: [...lower, ...upper],
        enemies: [foe('lavaguard', 1590, G, { variant: 'elite' }), foe('salamander', 1770, G), foe('armordragon', 1680, t1), foe('fireknight', 1680, t2)],
      }),
      tower('stone', 2090, 2, { enemies: ['lavaguard', 'dragonling'] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-13: La guardia del palacio. Gran fortaleza de tres pisos con la guardia al completo y una boca de fuego
// que va A INTERVALOS (de reloj: lanza cuando se apague).
// ---------------------------------------------------------------------------
const l13 = (() => {
  const gate = frame('stone', 1320, G, 150, 120);
  const s = seat('dragonling', 1320, gate.top);
  const h = frame('wood', 2150, G, 130, 100);
  return fin(
    compose(
      L({
        id: '10-13',
        name: 'La guardia del palacio',
        archetype: 'gran-fortaleza-de-tres-pisos',
        bg: 'bg_w10_palace',
        math: { hidden: 0.3 },
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'ice', 'black', 'red'],
        objective: { type: 'enemies', text: 'La guardia entera del Dragón Dorado. La boca de fuego va por su cuenta: ¡lanza cuando la llama se apague!' },
        mechanics: [vents([vent(1490, G, 'up', 300)], { mode: 'time', period: 4800, on: 1600 })],
        blocks: [...gate.blocks, ...s.blocks, ...h.blocks],
        enemies: [foe('fireknight', 1320, G), s.enemy, foe('armordragon', 1780, G, { variant: 'elite' }), foe('helmet', 2150, G), { type: 'flydragon', x: 1560, y: 270 }],
      }),
      fortress('stone', 1780, { cols: 3, floors: 3, cell: 110, mats: ['stone', 'stone', 'glass'], enemies: [['salamander', null, 'fireknight'], [null, null], ['dragonling']] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 10-14 (DESAFÍO): La prueba del dragón. Cinco pájaros contados y de todo un poco: corriente de aire para saltar la
// muralla, techo sobre cera, un dragón LEGENDARIO en una plataforma voladora (dos aciertos seguidos tiran su escudo)
// y una salamandra junto al dragón blindado.
// ---------------------------------------------------------------------------
const l14 = (() => {
  const a = waxFrame(1640, G, 250, 110);
  const w = wing(1940, 400, 190, { dy: 130, period: 7500 });
  return fin(
    compose(
      L({
        id: '10-14',
        name: 'La prueba del dragón',
        kind: 'challenge',
        archetype: 'desafio-cinco-pajaros',
        bg: 'bg_w10_mountains',
        math: { hidden: 0.35 },
        birds: ['yellow', 'black', 'ice', 'blue', 'red'],
        objective: { type: 'enemies', text: 'DESAFÍO: solo cinco pájaros. Usa el remolino, la cera, las rocas del volcán… ¡y dos aciertos seguidos contra el dragón legendario!' },
        mechanics: [drafts([{ x: 1245, w: 150, top: 430 }]), WAX({ every: 1 }), WINGS(), volc({ every: 3, startTurn: 2, count: 2, xs: [2130, 1640], max: 1 })],
        blocks: [...rampart(1410, 4), ...a.blocks, box('stone', 1640, a.top)],
        enemies: [foe('lavaguard', 1640, G), foe('dragonling', 1940, w.top, { variant: 'legendary' }), foe('salamander', 2090, G), foe('armordragon', 2180, G)],
      }),
      w,
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 10-15 (JEFE FINAL): Ignar, el Dragón Eterno. Cuatro fases (entities/bosses/v4/ignar.js).
// El salón queda despejado entre la torre de guardia y el trono: ahí van sus hogueras, corrientes y géiseres.
// ---------------------------------------------------------------------------
const l15 = compose(
  L({
    id: '10-15',
    name: 'Ignar, el Dragón Eterno',
    kind: 'boss',
    archetype: 'jefe-final-cuatro-fases',
    scenery: 'w10_throne',
    math: { hidden: 0.25 },
    birds: ['red', 'yellow', 'blue', 'black', 'ice', 'red', 'yellow', 'red'],
    objective: { type: 'boss', text: 'JEFE FINAL: Ignar, el Dragón Eterno. Cuatro fases de fuego. ¡Cada acierto es un golpe matemático!' },
    boss: true,
    starThresholds: [40000, 70000, 92000],
    enemies: [{ type: 'boss', bossType: 'ignar', x: 2030, y: G - 99 }],
  }),
  tower('stone', 1285, 1, { enemies: ['dragonling'], roof: 'fireknight' }),
);

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14, l15];
