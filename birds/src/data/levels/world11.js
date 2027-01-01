// Mundo 11 — LA DIMENSIÓN DEL CAOS (4.0, segunda campaña). Dueño: agente `world11`.
// Islas flotantes, portales, estructuras imposibles y colores intensos. 15 niveles: 11 normales, 2 especiales,
// 1 desafío y el jefe final (ZERATH, EL DEVORADOR DE MUNDOS). Tablas 2-12 mezcladas y factor oculto (7 × ? = 56).
//
// Cada nivel tiene una CONFIGURACIÓN distinta y los enemigos y mecánicas se presentan de uno en uno:
//   11-1  tres torres clásicas .................................. presenta el DUPLICADOR DIMENSIONAL (se parte en dos)
//   11-2  muralla altísima + columna de GRAVEDAD INVERTIDA ...... presenta el GREMLIN DE GRAVEDAD (vive en el techo)
//   11-3  fortaleza con un ESPEJO que la duplica delante ......... (rompe el espejo y el reflejo se hace añicos)
//   11-4  túnel blindado al que solo se entra por un PORTAL ...... (la línea de puntos salta de portal a portal)
//   11-5  ESPECIAL «el baile de los clones»: SOLO la tabla del 9; presenta el CLON PERFECTO (¿cuál es el de verdad?)
//   11-6  BLOQUES FANTASMA: un muro y un puente que se turnan ... presenta el ESPECTRO CAMBIANTE (fuego / hielo)
//   11-7  torre alta y dos GUARDIANES DE PORTALES en cadena ...... (dispara al guardián y tu pájaro cae sobre la torre)
//   11-8  ESCENARIO QUE CAMBIA: dos islas que suben y bajan y el fondo cambia cada dos turnos
//   11-9  ESPECIAL «oleadas del portal»: tres oleadas, cada una en una dimensión distinta
//   11-10 fortaleza bajo un TECHO de gravedad invertida .......... presenta el DESTRUCTOR DE DIMENSIONES (rompe la línea)
//   11-11 espejo que VUELVE A COPIAR + portal para saltarse el reflejo + duplicador de ÉLITE
//   11-12 dos columnas de gravedad que SE TURNAN, islas altas, espectros y un cambiaformas de élite
//   11-13 la puerta del devorador: muro fantasma, clon, guardián de portales, destructor y escenario que cambia
//   11-14 DESAFÍO: cinco pájaros contados; portal, columna de gravedad, bloques fantasma y un destructor LEGENDARIO
//   11-15 JEFE FINAL: Zerath, el Devorador de Mundos (tres fases; entities/bosses/v4/zerath.js)
// Escenarios (se usan los cinco fondos, nunca más de dos niveles seguidos con el mismo): Ciudad Invertida, Bosque de
// los Espejos, Fortaleza Dimensional, Laberinto Infinito, Núcleo del Caos (+ el núcleo oscuro del combate con Zerath).
// Mecánicas: systems/mechanics/v4w11.js · enemigos: data/enemies/v4w11.js + entities/behaviors/v4w11.js.
// Versiones ascendidas: data/levels/ascended/world11.js (mismos ids).
import { G, T, post, beam, box, foe, frame, stack, seat } from './helpers.js';
import { fin, compose } from './world7.js';
import { tower, fortress, tallTower, platform, hut, wall, phase } from './prefabs.js';
import { registerScenario } from '../scenery.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const GROUND = 'ground_world11';

// ---------------------------------------------------------------------------
// Escenarios del mundo (capas de profundidad con parallax, ambiente y resplandores)
// ---------------------------------------------------------------------------
const sil = (key, x, scale, color, o = {}) => ({ key, x, y: G - 34, depth: 'far', parallax: 0.45, silhouette: color, detail: 0.3, alpha: 0.9, ...o, scale: scale * 0.62 });
const float = (key, x, y, scale, color, o = {}) => ({ key, x, y, depth: 'far', parallax: 0.5, silhouette: color, detail: 0.34, alpha: 0.85, bob: { amp: 10, speed: 0.4 }, ...o, scale: scale * 0.62 });
const near = (key, x, scale, o = {}) => ({ key, x, y: G + 12, scale, depth: 'near', parallax: 0.86, tint: 0xc0a8e0, ...o });
const front = (key, x, scale, peek = 90, o = {}) => ({ key, x, y: 900 - peek, origin: [0.5, 0], scale, depth: 'front', parallax: 1.22, tint: 0x3a2458, ...o });
const MOTES = { type: 'motes', density: 0.8, tints: [0xff7ad9, 0x6bd6ff, 0xfff59d, 0xb388ff] };

registerScenario('w11_city', 11, 'La Ciudad Invertida', 'bg_w11_city', GROUND, {
  clouds: false,
  backdrop: { color: 0x241040, alpha: 0.36 },
  horizon: { color: 0x7a4ac0, alpha: 0.4, h: 110 },
  layers: [
    float('prop_floatrock', 1180, 250, 0.8, 0x4a2a80),
    float('prop_floatrock', 2060, 330, 0.6, 0x4a2a80, { flipX: true, bob: { amp: 8, speed: 0.5 } }),
    sil('prop_antenna', 760, 0.9, 0x3a2068),
    near('prop_icecrystal', 640, 0.36, { tint: 0xd8a8ff }),
    near('prop_icecrystal', 2350, 0.3, { tint: 0xa8d8ff, flipX: true }),
    front('prop_floatrock', 2290, 0.6, 60),
  ],
  ambient: [MOTES, { type: 'stars', density: 0.5, bottom: 300 }, { type: 'aurora', alpha: 0.22, tints: [0xff5ae0, 0x6bd6ff, 0xb388ff] }],
  glows: [{ x: 1500, y: 240, scale: 6, color: 0xff5ae0, alpha: 0.1, parallax: 0.4, pulse: 0.25, speed: 0.6 }],
  vignette: 0.26,
});
registerScenario('w11_mirrors', 11, 'El Bosque de los Espejos', 'bg_w11_mirrors', GROUND, {
  clouds: false,
  backdrop: { color: 0x20305a, alpha: 0.36 },
  horizon: { color: 0x7ad0d8, alpha: 0.36, h: 110 },
  layers: [
    sil('prop_tree', 1230, 1.0, 0x4a7a90, { alpha: 0.7 }),
    sil('prop_icecrystal', 2020, 0.9, 0x5a6aa0),
    near('prop_icecrystal', 650, 0.4, { tint: 0xd0f0ff }),
    near('prop_mushroom', 2350, 0.32, { tint: 0xe0c0ff }),
    front('prop_icecrystal', 1560, 0.8, 70, { tint: 0x2a4868 }),
  ],
  ambient: [{ type: 'glints', density: 1, tints: [0xffffff, 0xb3e5fc, 0xffc8f0], top: 340 }, { type: 'petals', density: 0.4 }, { type: 'rays', alpha: 0.1, count: 3, from: 0.3, tint: 0xd0f8ff }],
  vignette: 0.22,
});
registerScenario('w11_fortress', 11, 'La Fortaleza Dimensional', 'bg_w11_fortress', GROUND, {
  clouds: false,
  backdrop: { color: 0x180c38, alpha: 0.4 },
  horizon: { color: 0x6a4ab8, alpha: 0.4, h: 110 },
  layers: [
    sil('prop_watchtower', 1210, 1.1, 0x33205e),
    sil('prop_arch', 2030, 1.0, 0x33205e, { flipX: true }),
    float('prop_floatrock', 1640, 230, 0.5, 0x4a2a80),
    near('prop_column', 640, 0.4, { tint: 0xb8a0e0 }),
    front('prop_column', 2310, 0.9, 80, { tint: 0x2a1a48 }),
  ],
  ambient: [MOTES, { type: 'fog', alpha: 0.18, tint: 0xc8a8ff }, { type: 'stars', density: 0.4, bottom: 260 }],
  glows: [
    { x: 1100, y: 520, scale: 3.4, color: 0xb04dff, alpha: 0.16, parallax: 0.5, pulse: 0.3, speed: 1.3 },
    { x: 2000, y: 540, scale: 3, color: 0x5cff8a, alpha: 0.14, parallax: 0.5, pulse: 0.3, speed: 1.1 },
  ],
  vignette: 0.28,
});
registerScenario('w11_maze', 11, 'El Laberinto Infinito', 'bg_w11_maze', GROUND, {
  clouds: false,
  backdrop: { color: 0x200c40, alpha: 0.34 },
  horizon: { color: 0xa85ac8, alpha: 0.38, h: 100 },
  layers: [
    sil('prop_arch', 1240, 1.0, 0x4a2278),
    sil('prop_column', 2040, 1.0, 0x4a2278),
    near('prop_signpost', 650, 0.36, { tint: 0xd0a8f0 }),
    near('prop_signpost', 2360, 0.32, { tint: 0xd0a8f0, flipX: true }),
    front('prop_arch', 2330, 0.9, 90, { tint: 0x2e1650 }),
  ],
  ambient: [{ type: 'dust', density: 0.7, tints: [0xffc8a8, 0xff9cf0, 0xfff0d8] }, { type: 'rays', alpha: 0.1, count: 3, from: 0.5, tint: 0xffc8a0, angle: -12 }],
  vignette: 0.26,
});
registerScenario('w11_core', 11, 'El Núcleo del Caos', 'bg_w11_core', GROUND, {
  clouds: false,
  backdrop: { color: 0x0c0a28, alpha: 0.36 },
  horizon: { color: 0x5a6ac8, alpha: 0.36, h: 110 },
  layers: [
    float('prop_floatrock', 1150, 300, 0.7, 0x2a2458, { bob: { amp: 14, speed: 0.6 } }),
    float('prop_floatrock', 2080, 240, 0.9, 0x2a2458, { flipX: true, bob: { amp: 12, speed: 0.45 } }),
    near('prop_lavarock', 650, 0.34, { tint: 0x9a8ad8 }),
    front('prop_floatrock', 2310, 0.6, 60, { tint: 0x1e1840 }),
  ],
  ambient: [MOTES, { type: 'embers', density: 0.7, tints: [0xff5ae0, 0x6bd6ff, 0xfff59d, 0x8bff8b] }, { type: 'aurora', alpha: 0.26, tints: [0x8bff8b, 0x6bd6ff, 0xff5ae0] }],
  glows: [{ x: 1500, y: 300, scale: 7, color: 0x6bd6ff, alpha: 0.12, parallax: 0.4, pulse: 0.3, speed: 0.9 }],
  vignette: 0.3,
});
// el Núcleo durante el combate con Zerath: más oscuro y cargado (variante del mismo fondo)
registerScenario('w11_zerath', 11, 'La boca del Devorador', 'bg_w11_core', GROUND, {
  variant: true,
  clouds: false,
  backdrop: { color: 0x7a5ab8, alpha: 0.7, blend: 'multiply' },
  horizon: { color: 0x4a2a98, alpha: 0.5, h: 120 },
  layers: [float('prop_floatrock', 1150, 300, 0.7, 0x1a1040, { bob: { amp: 14, speed: 0.6 } }), near('prop_lavarock', 650, 0.34, { tint: 0x7a6ab8 }), front('prop_floatrock', 2330, 0.6, 60, { tint: 0x140c30 })],
  ambient: [{ type: 'embers', density: 1.2, tints: [0xb04dff, 0xff5ae0, 0x6bd6ff] }, { type: 'stars', density: 0.6, bottom: 320 }],
  glows: [{ x: 1500, y: 320, scale: 8, color: 0xb04dff, alpha: 0.16, parallax: 0.5, pulse: 0.35, speed: 1.2 }],
  vignette: 0.36,
});

// ---------------------------------------------------------------------------
// Ayudas del mundo 11 (las usa también data/levels/ascended/world11.js)
// ---------------------------------------------------------------------------
/** COLUMNA DE GRAVEDAD INVERTIDA (mecánica w11Gravity): gzone(x, ancho, techo, {bottom, pattern, phase}) */
export const gzone = (x, w = 420, top = 230, o = {}) => ({ x, w, top, ...o });
export const GRAV = (zones, o = {}) => ({ type: 'w11Gravity', zones, ...o });
/** PAREJA DE PORTALES (mecánica w11Portals): pair(ax, ay, bx, by, radio) → verde en A, morado en B */
export const pair = (ax, ay, bx, by, r = 46) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by }, r });
export const PORTALS = (pairs, o = {}) => ({ type: 'w11Portals', pairs, ...o });
/** BLOQUE FANTASMA apoyado en `base` (grupo 0: sólido en los turnos impares; grupo 1: en los pares) */
export const ghost = (x, base, group = 0, s = 64) => ({ m: 'glass', x, y: base - s / 2, w: s, h: s, static: true, invulnerable: true, texture: 'obj_phaseblock', tag: 'w11_phase', group });
export const PHASE = (o = {}) => ({ type: 'w11Phase', ...o });
/** ESPEJO apoyado en `base`: duplica al otro lado todos los bloques con el tag `src` */
export const mirrorAt = (x, base, src = 'w11_src', o = {}) => ({ m: 'glass', x, y: base - 40, w: 60, h: 80, hp: 24, texture: 'obj_mirror', tag: 'w11_mirror', src, ...o });
export const MIRROR = (o = {}) => ({ type: 'w11Mirror', ...o });
export const SHIFT = (o = {}) => ({ type: 'w11Shift', ...o });
/** Losa estática indestructible (muros y techos imposibles) */
export const slab = (x, y, w, h, o = {}) => ({ m: 'stone', x, y, w, h, static: true, invulnerable: true, tag: 'w11_slab', ...o });
/** MURALLA indestructible de n sillares (60 × 90) desde el suelo */
export const rampart = (x, n, base = G) => Array.from({ length: n }, (_, i) => slab(x, base - 45 - i * 90, 60, 90));
/** ISLA flotante (plataforma estática) con tag: las mueve la mecánica w11Shift */
export const isle = (x, y, w = 240, tag = 'w11_isle') => platform(x, y, w, { tag });
/** GREMLIN DE GRAVEDAD pegado bajo una plataforma cuya cara inferior está en `bottom` */
export const grem = (x, bottom, extra = null) => ({ type: 'gravgremlin', x, y: bottom + 31, ...(extra || {}) });
/** CLON PERFECTO apoyado en `base` con reflejos en `spots` = [[x, base]…] */
export const clone = (x, base, spots, extra = null) => foe('clone', x, base, { behavior: { id: 'w11Clone', spots }, ...(extra || {}) });
/** GUARDIÁN DE PORTALES apoyado en `base` cuyo portal suelta al pájaro en (ex, ey) cayendo recto */
export const pguard = (x, base, ex, ey, extra = null) => foe('portalguard', x, base, { behavior: { id: 'w11PortalGuard', exit: { x: ex, y: ey } }, ...(extra || {}) });

const L = (o) => ({ kind: 'normal', ground: GROUND, tables: ALL, blocks: [], enemies: [], ...o });

// ---------------------------------------------------------------------------
// 11-1: La ciudad del revés. Bienvenida: tres torres clásicas y el DUPLICADOR DIMENSIONAL.
// ---------------------------------------------------------------------------
const l1 = fin(
  compose(
    L({
      id: '11-1',
      name: 'La ciudad del revés',
      archetype: 'tres-torres-del-caos',
      bg: 'bg_w11_city',
      birds: ['red', 'blue', 'yellow', 'red', 'red', 'yellow'],
      objective: { type: 'enemies', text: '¡Bienvenido a la Dimensión del Caos! Los duplicadores se parten en dos si aguantan un golpe: ¡dales fuerte!' },
    }),
    tower('glass', 1380, 2, { mats: ['stone', 'glass'], enemies: ['dimdup', 'basic'] }),
    tower('wood', 1680, 3, { mats: ['wood', 'glass', 'wood'], enemies: [null, 'bucket', 'dimdup'] }),
    tower('stone', 1990, 2, { enemies: ['helmet', 'dimdup'] }),
  ),
);

// ---------------------------------------------------------------------------
// 11-2: Lluvia hacia arriba. Una MURALLA altísima y, delante, una columna de GRAVEDAD INVERTIDA que sube al pájaro
// por encima (la línea de puntos lo enseña). Se presenta el GREMLIN DE GRAVEDAD, pegado bajo una isla.
// ---------------------------------------------------------------------------
const l2 = (() => {
  const p = platform(1950, 440, 250);
  return fin(
    compose(
      L({
        id: '11-2',
        name: 'Lluvia hacia arriba',
        archetype: 'muralla-y-gravedad-invertida',
        bg: 'bg_w11_city',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'La muralla es muy alta… Apunta a la columna rosa: allí dentro tu pájaro cae HACIA ARRIBA. ¡Sigue la línea de puntos!' },
        mechanics: [GRAV([gzone(1150, 480, 240)])],
        blocks: rampart(1420, 5),
        enemies: [grem(1950, 451), foe('helmet', 1950, p.top), foe('basic', 1950, G)],
      }),
      p,
      fortress('wood', 1660, { cols: 2, floors: 1, cell: 120, enemies: [['dimdup', 'bucket']] }),
      tower('stone', 2160, 2, { enemies: ['dimdup', null], roof: 'bucket' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-3: El bosque de los espejos. Una fortaleza de piedra y, delante, su REFLEJO: un espejo en lo alto de un pedestal
// la duplica y el reflejo tapa el tiro. Rompe el espejo y el reflejo entero se hace añicos.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const ped = stack('stone', 1690, G, 3);
  return fin(
    compose(
      L({
        id: '11-3',
        name: 'El bosque de los espejos',
        archetype: 'fortaleza-y-su-reflejo',
        bg: 'bg_w11_mirrors',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'red', 'yellow'],
        objective: { type: 'enemies', text: 'El espejo ha copiado la fortaleza… ¡y el reflejo te tapa el tiro! Rompe el espejo y el reflejo se hará añicos.' },
        mechanics: [MIRROR()],
        blocks: [...ped.blocks, mirrorAt(1690, ped.top, 'w11_fortA')],
        enemies: [foe('basic', 1390, G)],
      }),
      fortress('stone', 1990, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'wood'], tag: 'w11_fortA', enemies: [['dimdup', null, 'bucket'], ['helmet', 'dimdup']] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-4: Atajos imposibles. Un TÚNEL blindado (muro y techo indestructibles) al que solo se entra por un PORTAL:
// el verde está en el aire, a tiro; el morado, dentro del túnel. El pájaro sale igual de rápido y barre el túnel.
// ---------------------------------------------------------------------------
const l4 = (() => {
  const roofY = G - 183;
  return fin(
    compose(
      L({
        id: '11-4',
        name: 'Atajos imposibles',
        archetype: 'tunel-blindado-y-portal',
        bg: 'bg_w11_fortress',
        birds: ['red', 'yellow', 'blue', 'red', 'yellow', 'black', 'red'],
        objective: { type: 'enemies', text: 'El túnel está blindado… pero tiene un portal dentro. Mete tu pájaro por el portal verde: ¡la línea de puntos salta con él!' },
        mechanics: [PORTALS([pair(960, 560, 1590, G - 90)])],
        blocks: [slab(1513, G - 85, 26, 170), slab(1800, roofY, 600, 26), box('wood', 1760, G), box('wood', 1760, G - 44)],
        enemies: [foe('helmet', 1680, G), foe('dimdup', 1850, G), foe('bucket', 1990, G), foe('dimdup', 1640, roofY - 13), foe('bucket', 1960, roofY - 13)],
      }),
      hut('wood', 1800, { enemy: 'basic', base: roofY - 13 }),
      tower('stone', 2180, 1, { enemies: ['helmet'], roof: 'basic' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-5 (ESPECIAL): El baile de los clones. SOLO la tabla del 9. Dos CLONES PERFECTOS, cada uno con dos reflejos:
// los reflejos parpadean y un acierto a la primera señala al auténtico con una estrella.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const p = platform(1900, 500, 560);
  return fin(
    compose(
      L({
        id: '11-5',
        name: 'El baile de los clones',
        kind: 'special',
        archetype: 'clones-y-reflejos',
        bg: 'bg_w11_mirrors',
        tables: [9],
        math: { hidden: 0 },
        birds: ['red', 'yellow', 'blue', 'red', 'yellow', 'red', 'blue'],
        objective: { type: 'enemies', text: 'ESPECIAL: solo la TABLA DEL 9. ¿Cuál es el clon de verdad? Acierta a la primera… ¡y una estrella te lo dirá!' },
        blocks: [box('glass', 1325, G), box('glass', 1475, G), box('glass', 1820, p.top), box('glass', 1980, p.top)],
        enemies: [
          clone(1400, G, [
            [1250, G],
            [1550, G],
          ]),
          clone(1900, p.top, [
            [1740, p.top],
            [2060, p.top],
          ]),
          foe('basic', 1900, G),
        ],
      }),
      p,
      hut('wood', 2150, { enemy: 'bucket' }),
    ),
    { extra: 6000 },
  );
})();

// ---------------------------------------------------------------------------
// 11-6: Ahora sí, ahora no. BLOQUES FANTASMA: un muro que aparece en los turnos pares y un puente que desaparece
// en ellos (¡con los gremlins que lleva encima!). Se presenta el ESPECTRO CAMBIANTE (fuego / hielo).
// ---------------------------------------------------------------------------
const l6 = (() => {
  const by = G - 330; // cara superior del puente fantasma
  const bridge = [1800, 1864, 1928, 1992].map((x) => ghost(x, by + 64, 0));
  return fin(
    compose(
      L({
        id: '11-6',
        name: 'Ahora sí, ahora no',
        archetype: 'muro-y-puente-fantasma',
        bg: 'bg_w11_city',
        birds: ['red', 'yellow', 'blue', 'red', 'ice', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Los bloques fantasma aparecen un turno sí y otro no. Al espectro, dale dos veces: el primer golpe lo cambia de fuego a hielo.' },
        mechanics: [PHASE()],
        blocks: [ghost(1330, G, 1), ghost(1330, G - 64, 1), ghost(1330, G - 128, 1), ...bridge],
        enemies: [foe('bucket', 1816, by), foe('helmet', 1976, by), { type: 'shiftspecter', x: 1700, y: 330 }, { type: 'shiftspecter', x: 2150, y: 560 }],
      }),
      fortress('wood', 1560, { cols: 2, floors: 2, cell: 115, mats: ['wood', 'glass'], enemies: [['dimdup', 'bucket'], ['basic']] }),
      hut('stone', 1900, { enemy: 'dimdup' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-7: La fortaleza de los portales. Dos GUARDIANES DE PORTALES en cadena: el del suelo manda tu pájaro a lo alto de
// la torre; el de la isla, sobre la cabeza del primero. La línea de puntos enseña por dónde saldrá.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const tw = tower('stone', 2110, 2, { enemies: ['basic', null] });
  return fin(
    compose(
      L({
        id: '11-7',
        name: 'La fortaleza de los portales',
        archetype: 'torre-y-guardianes-de-portales',
        bg: 'bg_w11_fortress',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Los guardianes llevan un portal por escudo: tu pájaro entra… y sale por el portal morado. ¡Úsalo a tu favor!' },
        enemies: [pguard(1390, G, 1760, 170), pguard(2110, tw.top, 1380, 420)],
      }),
      tallTower('wood', 1760, 3, { enemies: ['dimdup', null, 'bucket'], roof: 'helmet' }),
      tw,
      wall('wood', 1560, 1, 2),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-8: La isla que no se está quieta. El ESCENARIO CAMBIA cada dos turnos: otra dimensión de fondo y las dos islas
// suben y bajan con lo que llevan (y con los gremlins de gravedad que cuelgan debajo).
// ---------------------------------------------------------------------------
const l8 = (() => {
  const a = isle(1480, 580, 250, 'w11_isleA');
  const b = isle(1890, 380, 250, 'w11_isleB');
  return fin(
    compose(
      L({
        id: '11-8',
        name: 'La isla que no se está quieta',
        archetype: 'islas-que-cambian-de-sitio',
        bg: 'bg_w11_fortress',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red', 'blue'],
        objective: { type: 'enemies', text: 'Mira el contador: cada dos turnos la dimensión cambia y las islas suben o bajan. ¡Elige bien el momento!' },
        mechanics: [SHIFT({ every: 2, scenes: ['w11_maze', 'w11_fortress'], moves: [{ tag: 'w11_isleA', dy: -150 }, { tag: 'w11_isleB', dy: 170 }] })],
        blocks: [box('wood', 1480, a.top)],
        enemies: [foe('dimdup', 1410, a.top), foe('helmet', 1550, a.top), grem(1480, 591), foe('bucket', 1830, b.top), foe('dimdup', 1950, b.top), grem(1890, 391)],
      }),
      a,
      b,
      hut('stone', 2150, { enemy: 'helmet' }),
      wall('wood', 1700, 1, 2),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-9 (ESPECIAL): Oleadas del portal. Tres oleadas, cada una en una dimensión distinta (el escenario cambia con
// cada oleada) y con pájaros de refuerzo.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const p2 = platform(1700, 520, 260);
  const w2 = phase(
    'El bosque de los espejos',
    fortress('glass', 1500, { cols: 2, floors: 1, cell: 120, enemies: [['bucket', 'dimdup']] }),
    p2,
    { blocks: [], enemies: [{ type: 'shiftspecter', x: 1700, y: 320 }, foe('helmet', 1700, p2.top), pguard(2000, G, 1700, 200)] },
    { birds: ['red', 'yellow', 'ice', 'blue'], scenery: 'w11_mirrors' },
  );
  const w3 = phase(
    'El núcleo del caos',
    tower('stone', 1420, 2, { enemies: ['dimdup', null], roof: 'bucket' }),
    fortress('stone', 1850, { cols: 3, floors: 2, cell: 110, mats: ['stone', 'wood'], enemies: [['helmet', 'dimdestroyer', 'bucket'], [null, 'dimdup']] }),
    { birds: ['black', 'red', 'yellow', 'blue', 'red'], scenery: 'w11_core' },
  );
  return fin(
    compose(
      L({
        id: '11-9',
        name: 'Oleadas del portal',
        kind: 'special',
        archetype: 'tres-oleadas-tres-dimensiones',
        bg: 'bg_w11_maze',
        birds: ['red', 'yellow', 'blue', 'red', 'black'],
        objective: { type: 'enemies', text: 'ESPECIAL: tres oleadas, cada una en una dimensión distinta. Con cada oleada llegan pájaros de refuerzo.' },
        phases: [w2, w3],
      }),
      tower('wood', 1400, 2, { enemies: ['dimdup', 'basic'] }),
      hut('wood', 1700, { enemy: 'bucket' }),
      tower('glass', 2000, 1, { enemies: ['basic'], roof: 'basic' }),
    ),
    { extra: 8000 },
  );
})();

// ---------------------------------------------------------------------------
// 11-10: El laberinto infinito. Una fortaleza bajo un TECHO de gravedad invertida (los globos rebotan hacia arriba:
// hay que tirar raso) y el DESTRUCTOR DE DIMENSIONES, que rompe la línea de puntería.
// ---------------------------------------------------------------------------
const l10 = fin(
  compose(
    L({
      id: '11-10',
      name: 'El laberinto infinito',
      archetype: 'fortaleza-bajo-techo-de-gravedad',
      bg: 'bg_w11_maze',
      birds: ['red', 'yellow', 'black', 'blue', 'red', 'yellow', 'red'],
      objective: { type: 'enemies', text: 'El destructor rompe tu línea de puntería: acierta a la primera para verla entera. ¡Y ojo con el techo rosa: tira raso!' },
      mechanics: [GRAV([gzone(1760, 760, 150, { bottom: 400 })], { hint: '¡Un techo de gravedad invertida! Los tiros altos rebotan hacia arriba al entrar en la franja rosa: dispara raso, por debajo' })],
      enemies: [foe('basic', 2190, G)],
    }),
    tower('wood', 1330, 1, { enemies: ['dimdup'], roof: 'basic' }),
    fortress('stone', 1760, { cols: 3, floors: 2, cell: 120, mats: ['stone', 'wood'], enemies: [['bucket', 'dimdestroyer', 'helmet'], ['dimdup', null]] }),
  ),
);

// ---------------------------------------------------------------------------
// 11-11: Reflejos y atajos. El espejo VUELVE A COPIAR cada dos turnos lo que le rompas al reflejo, y un portal permite
// saltárselo: el pájaro sale justo detrás… camino del espejo. Primer ÉLITE del mundo (duplicador de élite).
// ---------------------------------------------------------------------------
const l11 = (() => {
  const ped = stack('stone', 1745, G, 2);
  return fin(
    compose(
      L({
        id: '11-11',
        name: 'Reflejos y atajos',
        archetype: 'espejo-que-recopia-y-portal',
        bg: 'bg_w11_maze',
        birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Este espejo vuelve a copiar lo que rompas cada dos turnos. El portal verde te lleva justo detrás del reflejo… ¡a por el espejo!' },
        mechanics: [MIRROR({ every: 2 }), PORTALS([pair(980, 600, 1640, G - 130)])],
        blocks: [...ped.blocks, mirrorAt(1745, ped.top, 'w11_fortB')],
        enemies: [foe('bucket', 1500, G)],
      }),
      tower('stone', 1990, 2, { tag: 'w11_fortB', mats: ['stone', 'wood'], enemies: [null, 'bucket'] }),
      { blocks: [], enemies: [foe('dimdup', 1990, G, { variant: 'elite' })] },
      hut('wood', 2160, { enemy: 'helmet' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-12: Tormenta en el núcleo. Dos columnas de gravedad invertida que SE TURNAN (una cada turno) para llegar a las
// islas altas, espectros flotando y un cambiaformas de élite en el suelo.
// ---------------------------------------------------------------------------
const l12 = (() => {
  const a = platform(1540, 330, 230);
  return fin(
    compose(
      L({
        id: '11-12',
        name: 'Tormenta en el núcleo',
        archetype: 'columnas-que-se-turnan-isla-y-torre',
        bg: 'bg_w11_core',
        math: { hidden: 0.3 },
        birds: ['red', 'yellow', 'blue', 'ice', 'red', 'black', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Las columnas rosas se turnan: la que parpadea se enciende en el turno siguiente. ¡Súbete a ellas para llegar a lo más alto!' },
        mechanics: [GRAV([gzone(1140, 420, 200, { pattern: [1, 0] }), gzone(1760, 300, 190, { pattern: [0, 1] })])],
        enemies: [foe('dimdup', 1490, a.top), foe('bucket', 1590, a.top), { type: 'shiftspecter', x: 1760, y: 520 }, foe('elite_shifter', 2190, G)],
      }),
      a,
      fortress('glass', 1560, { cols: 2, floors: 1, cell: 110, enemies: [['bucket', 'basic']] }),
      tallTower('wood', 2020, 4, { enemies: [null, 'helmet', null, 'dimdup'], roof: 'bucket' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-13: La puerta del devorador. De todo: un muro fantasma, un clon con dos reflejos, un guardián de portales que
// manda el pájaro sobre la fortaleza, el destructor dentro… y el escenario cambia en los turnos 4 y 7.
// ---------------------------------------------------------------------------
const l13 = (() => {
  const top = isle(1770, 330, 270, 'w11_gate');
  return fin(
    compose(
      L({
        id: '11-13',
        name: 'La puerta del devorador',
        archetype: 'gran-fortaleza-del-caos',
        bg: 'bg_w11_core',
        math: { hidden: 0.3 },
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'ice', 'black', 'red'],
        objective: { type: 'enemies', text: 'La guardia entera de Zerath. Usa lo que has aprendido: fantasmas, clones, portales… ¡y atento al contador de cambio!' },
        mechanics: [PHASE(), SHIFT({ at: [4, 7], scenes: ['w11_maze', 'w11_core'], moves: [{ tag: 'w11_gate', dy: 150 }] })],
        blocks: [ghost(1300, G, 0), ghost(1300, G - 64, 0)],
        enemies: [
          pguard(1420, G, 1770, 150),
          clone(1770, top.top, [
            [1680, top.top],
            [1860, top.top],
          ]),
          foe('basic', 2180, G),
        ],
      }),
      top,
      fortress('stone', 1780, { cols: 3, floors: 1, cell: 120, enemies: [['dimdup', 'dimdestroyer', 'bucket']] }),
      tower('wood', 2080, 1, { enemies: ['helmet'], roof: 'dimdup' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 11-14 (DESAFÍO): La prueba del caos. Cinco pájaros contados: portal al túnel, columna de gravedad para saltar la
// muralla, bloques fantasma y un destructor LEGENDARIO (dos aciertos seguidos tiran su escudo).
// ---------------------------------------------------------------------------
const l14 = (() => {
  const roofY = G - 175;
  return fin(
    compose(
      L({
        id: '11-14',
        name: 'La prueba del caos',
        kind: 'challenge',
        archetype: 'desafio-cinco-pajaros',
        bg: 'bg_w11_maze',
        math: { hidden: 0.35 },
        birds: ['yellow', 'black', 'blue', 'ice', 'red'],
        objective: { type: 'enemies', text: 'DESAFÍO: solo cinco pájaros. Portal, columna rosa, bloques fantasma… ¡y dos aciertos seguidos contra el destructor legendario!' },
        mechanics: [PORTALS([pair(940, 520, 1560, G - 88)]), GRAV([gzone(1120, 400, 240)]), PHASE()],
        blocks: [slab(1487, G - 81, 26, 162), slab(1700, roofY, 452, 26), ghost(1960, G, 1), ghost(1960, G - 64, 1)],
        enemies: [foe('dimdup', 1660, G), foe('bucket', 1790, G), foe('dimdestroyer', 2100, G, { variant: 'legendary' }), { type: 'shiftspecter', x: 1700, y: roofY - 150 }, foe('dimdup', 1840, roofY - 13)],
      }),
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 11-15 (JEFE FINAL): Zerath, el Devorador de Mundos. Tres fases (entities/bosses/v4/zerath.js).
// El lado derecho queda despejado: ahí están los TRES sitios (1760, 1975, 2185) por los que se barajan Zerath y sus
// copias. A la izquierda, una torre, un fortín (lo que Zerath devora) y una isla que sube y baja con cada «cambio de mundo».
// ---------------------------------------------------------------------------
const l15 = (() => {
  const is = isle(1400, 440, 230, 'zerath_isle');
  return compose(
    L({
      id: '11-15',
      name: 'Zerath, el Devorador de Mundos',
      kind: 'boss',
      archetype: 'jefe-final-tres-fases',
      scenery: 'w11_zerath',
      math: { hidden: 0.25 },
      birds: ['red', 'yellow', 'blue', 'black', 'red', 'yellow', 'ice', 'red'],
      objective: { type: 'boss', text: 'JEFE FINAL: Zerath, el Devorador de Mundos. Cambia el mundo, se copia a sí mismo y rompe las leyes. ¡Cada acierto es un golpe matemático!' },
      boss: true,
      starThresholds: [40000, 68000, 90000],
      blocks: [box('wood', 1400, is.top)],
      enemies: [{ type: 'boss', bossType: 'zerath', x: 1975, y: G - 97 }, foe('dimdup', 1345, is.top), foe('bucket', 1455, is.top)],
    }),
    is,
    tower('stone', 1200, 1, { enemies: ['dimdup'], roof: 'basic' }),
    fortress('wood', 1410, { cols: 2, floors: 1, cell: 110, enemies: [['bucket', null]] }),
  );
})();

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14, l15];
