// ESCENARIOS 3.0 (dueño: agente "scenery"). Datos para systems/ScenerySystem.js. Contrato: V3_SPEC §7.
//
// Un ESCENARIO = fondo + suelo a juego + capas de profundidad con parallax + efectos ambientales + luz.
// Cada mundo tiene varios (≥ 4) y cada nivel secreto usa el exclusivo de su mundo (bg_s_N).
//
//   level.scenery = 'garden'                       → el nivel usa ese escenario (pone también fondo y suelo)
//   level.bg      = 'bg_v_garden'                  → igual: sin `scenery`, se usa el escenario de ese fondo
//   level.scenery = { preset: 'garden', ambient: ['rain'], light: {...} }   → escenario con cambios
//   level.scenery = { layers, ambient, light… }    → decorado propio (se le añade el suelo/velo del fondo)
//   level.scenery = false                          → sin decorado (solo fondo y suelo del mundo)
//   sin nada                                       → el escenario clásico del mundo
// level.bg y level.ground, si están, mandan siempre sobre los del escenario.
//
// Campos de un escenario (todos opcionales menos bg):
//   id, world, name, bg, ground, secret
//   clouds: false                     sin nubes (interiores, cuevas, espacio)        cloudTint, cloudAlpha
//   backdrop: {color, alpha, blend}   velo sobre el FONDO (detrás del juego): baja contraste/saturación
//                                     para que estructuras y enemigos se lean bien. blend:'multiply' tiñe sin
//                                     perder contraste (noche, atardecer, tormenta)
//   horizon: {color, alpha, h}        bruma que funde el fondo con el suelo (sin costura)
//   layers: [{key, x, y, scale, depth:'far'|'mid'|'near'|'ground'|'front', parallax, flipX, alpha, tint,
//             silhouette: color (+ detail 0..1), sway: {amp, speed}, bob: {amp, speed}, origin}]
//   ambient: ['fireflies', {type:'leaves', density, tints}]      (systems/scenery/ambient.js)
//   light: {color, alpha, blend}      tinte de pantalla (encima del juego, debajo del HUD). Es una capa a
//                                     pantalla completa: ningún escenario del catálogo la usa; queda para
//                                     niveles concretos (level.scenery = {preset, light}) y eventos
//   vignette: 0..1 | {alpha, color}   viñeta
//   glows: [{x, y, scale, color, alpha, parallax, pulse, speed}]  resplandores aditivos (lava, lunas, faroles)
//
// PARALLAX: `x` es la posición en pantalla con la cámara en 0; con la cámara en scrollX la capa se dibuja en
// x − scrollX·parallax. La cámara recorre 800 px: una capa con parallax p puede colocarse hasta x = 1600 + 800·p.

import { GROUND_Y as G, GAME_H } from '../config/constants.js';

// ---- ayudas para escribir capas -------------------------------------------------------------------
/** plano lejano: el dibujo fundido con el color de la bruma (`silhouette`) y desenfocado; `detail` 0..1 = cuánto
 *  se conserva (0 = silueta plana). Se apoya algo por ENCIMA de la línea del suelo y es pequeño: está lejos,
 *  no en el plano del juego. */
const sil = (key, x, scale, color, o = {}) => ({ key, x, y: G - 34, depth: 'far', parallax: 0.45, silhouette: color, detail: 0.36, ...o, scale: scale * 0.62, alpha: Math.min(1, 0.72 + (o.alpha ?? 0.5) * 0.5) });
/** plano medio: detrás de la bruma del horizonte */
const mid = (key, x, scale, o = {}) => ({ key, x, y: G + 8, scale, depth: 'mid', parallax: 0.62, ...o });
const dim = (c, k) => (Math.round(((c >> 16) & 255) * k) << 16) | (Math.round(((c >> 8) & 255) * k) << 8) | Math.round((c & 255) * k);
/** plano cercano: justo detrás del suelo (algo apagado: es decorado, no un objetivo) */
const near = (key, x, scale, o = {}) => ({ key, x, y: G + 12, scale, depth: 'near', parallax: 0.86, ...o, tint: dim(o.tint ?? 0xe0e0e0, 0.86) });
/** primer plano: asoma `peek` px por el borde inferior (solo tapa la franja de suelo, nunca el juego) */
const front = (key, x, scale, peek = 96, o = {}) => ({ key, x, y: GAME_H - peek, origin: [0.5, 0], scale, depth: 'front', parallax: 1.22, tint: 0x8894a8, ...o });

const SWAY = { amp: 1.2, speed: 0.6 };

export const SCENARIOS = {};
const byBg = {};
function S(id, world, name, bg, ground, def = {}) {
  const sc = { id, world, name, bg, ground, ...def };
  SCENARIOS[id] = sc;
  if (!def.variant && !byBg[bg]) byBg[bg] = sc; // el primero de cada fondo es su escenario por defecto
  return sc;
}

// ====================================================================================================
// MUNDO 1 — Bosque de las Tablas
// ====================================================================================================
S('forest', 1, 'El claro del bosque', 'bg_world1', 'ground_world1', {
  horizon: { color: 0xcfeecb, alpha: 0.4, h: 110 },
  layers: [
    sil('prop_tree', 1180, 1.25, 0x4f8f6a, { alpha: 0.4 }),
    sil('prop_tree', 1840, 1.0, 0x4f8f6a, { alpha: 0.34, flipX: true }),
    near('prop_fern', 610, 0.5, { tint: 0xd8e8d0 }),
    near('prop_mushroom', 2050, 0.36, { tint: 0xd8e8d0 }),
    front('prop_fern', 1330, 0.95, 84),
  ],
  ambient: [{ type: 'leaves', density: 0.6 }, { type: 'rays', alpha: 0.13, count: 3, from: 0.2 }],
  vignette: 0.16,
});
S('forestfalls', 1, 'Las cascadas gigantes', 'bg_v_forestfalls', 'ground_forest', {
  clouds: false,
  backdrop: { color: 0xdff2e4, alpha: 0.14 },
  horizon: { color: 0xbfe8dc, alpha: 0.5, h: 130 },
  layers: [
    sil('prop_waterfallrock', 1500, 1.3, 0x5f9a8c, { alpha: 0.4 }),
    mid('prop_tree', 2180, 1.05, { tint: 0xa8c8b8, sway: SWAY }),
    near('prop_fern', 690, 0.55, { tint: 0xcfe0cf }),
    near('prop_fern', 2330, 0.6, { tint: 0xcfe0cf, flipX: true }),
    front('prop_fern', 480, 1.0, 88),
    front('prop_mushroom', 2260, 0.5, 80),
  ],
  ambient: [{ type: 'fog', alpha: 0.42, tint: 0xe8fff8 }, { type: 'leaves', density: 0.5 }, { type: 'rays', alpha: 0.16, count: 3, from: 0.3, tint: 0xf0ffe0 }],
  vignette: 0.2,
});
S('garden', 1, 'El jardín mágico', 'bg_v_garden', 'ground_garden', {
  clouds: false,
  backdrop: { color: 0xf4fbe8, alpha: 0.2 },
  horizon: { color: 0xd8f2b0, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_mushroom', 1250, 0.9, 0x86b86a, { alpha: 0.36 }),
    sil('prop_tree', 2010, 1.0, 0x86b86a, { alpha: 0.32 }),
    near('prop_mushroom', 650, 0.4, { tint: 0xe0e8e0 }),
    near('prop_signpost', 1010, 0.42, { tint: 0xe0e0d8 }),
    front('prop_fern', 1820, 0.9, 80),
  ],
  ambient: [{ type: 'petals', density: 0.8 }, { type: 'dust', density: 0.5, tints: [0xffffff, 0xffe9a8, 0xffc8e8] }],
  vignette: 0.12,
});
S('forest_dusk', 1, 'El bosque al anochecer', 'bg_world1', 'ground_forest', {
  variant: true,
  backdrop: { color: 0x5a6ec0, alpha: 0.82, blend: 'multiply' },
  horizon: { color: 0x3a4a80, alpha: 0.45, h: 120 },
  cloudTint: 0x9aa8c8,
  layers: [
    sil('prop_tree', 1180, 1.25, 0x1f3a48, { alpha: 0.55 }),
    sil('prop_lanterntree', 1900, 1.0, 0x1f3a48, { alpha: 0.5 }),
    near('prop_lanterntree', 640, 0.6, { tint: 0x9aa8c0 }),
    near('prop_fern', 2080, 0.55, { tint: 0x8aa0b0 }),
    front('prop_fern', 1330, 0.95, 84, { tint: 0x56647c }),
  ],
  ambient: [{ type: 'fireflies', density: 1.3 }, { type: 'stars', density: 0.6, bottom: 260 }],
  glows: [{ x: 600, y: G - 110, scale: 1.6, color: 0xffb060, alpha: 0.5, parallax: 0.86, pulse: 0.25, speed: 4, depth: 'near' }],
  vignette: 0.34,
});

// ====================================================================================================
// MUNDO 2 — Desierto Matemático
// ====================================================================================================
S('desert', 2, 'Las dunas doradas', 'bg_world2', 'ground_world2', {
  horizon: { color: 0xffe2a8, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_cactus', 1120, 0.9, 0xc98a4a, { alpha: 0.4 }),
    sil('prop_column', 1890, 1.0, 0xc98a4a, { alpha: 0.34 }),
    near('prop_cactus', 640, 0.4, { tint: 0xf0e0c8 }),
    front('prop_cactus', 2250, 0.8, 70),
  ],
  ambient: [{ type: 'sand', density: 0.7 }, { type: 'dust', density: 0.5 }],
  vignette: 0.14,
});
S('ruins', 2, 'Las ruinas antiguas', 'bg_v_ruins', 'ground_ruins', {
  cloudTint: 0xffd8b0,
  cloudAlpha: 0.6,
  backdrop: { color: 0xfff0d8, alpha: 0.16 },
  horizon: { color: 0xffc98a, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_arch', 1230, 1.2, 0xb8683a, { alpha: 0.38 }),
    sil('prop_column', 1980, 1.05, 0xb8683a, { alpha: 0.34 }),
    near('prop_column', 660, 0.5, { tint: 0xf0d8c0 }),
    near('prop_palm', 2290, 0.8, { tint: 0xe8d0b8, sway: SWAY }),
    front('prop_column', 1560, 0.9, 74, { tint: 0x8a6a58 }),
  ],
  ambient: [{ type: 'dust', density: 1 }, { type: 'sand', density: 0.4 }, { type: 'rays', alpha: 0.12, count: 3, from: 0.55, tint: 0xffe0a8, angle: -14 }],
  vignette: 0.2,
});
S('temple', 2, 'El templo abandonado', 'bg_v_temple', 'ground_temple', {
  clouds: false,
  backdrop: { color: 0xe8f0d0, alpha: 0.2 },
  horizon: { color: 0xb8c890, alpha: 0.5, h: 130 },
  layers: [
    sil('prop_arch', 1300, 1.15, 0x4f6a3a, { alpha: 0.42 }),
    mid('prop_column', 2140, 0.95, { tint: 0x9aa880 }),
    near('prop_fern', 640, 0.5, { tint: 0xc8d4b8 }),
    near('prop_fern', 2360, 0.6, { tint: 0xc8d4b8, flipX: true }),
    front('prop_fern', 900, 1.0, 86, { tint: 0x5c6c50 }),
    front('prop_fern', 2500, 1.0, 86, { tint: 0x5c6c50, flipX: true }),
  ],
  ambient: [{ type: 'fog', alpha: 0.4, tint: 0xe8f8d8 }, { type: 'rays', alpha: 0.2, count: 4, from: 0.2, tint: 0xf8ffd0 }, { type: 'dust', density: 0.6, tints: [0xf8ffd0, 0xd8f0a0] }],
  vignette: 0.26,
});
S('desert_night', 2, 'El desierto de noche', 'bg_world2', 'ground_world2', {
  variant: true,
  backdrop: { color: 0x5964bc, alpha: 0.86, blend: 'multiply' },
  horizon: { color: 0x3a4690, alpha: 0.45, h: 120 },
  cloudTint: 0x8a94c8,
  layers: [
    sil('prop_cactus', 1120, 0.9, 0x1c2850, { alpha: 0.6 }),
    sil('prop_arch', 1900, 1.0, 0x1c2850, { alpha: 0.5 }),
    near('prop_cactus', 660, 0.42, { tint: 0x8a94c0 }),
    front('prop_cactus', 2250, 0.8, 70, { tint: 0x4a5478 }),
  ],
  ambient: [{ type: 'stars', density: 1.3 }, { type: 'fireflies', density: 0.5, tint: 0xffe0a0 }],
  glows: [{ x: 1290, y: 120, scale: 4, color: 0xd8e0ff, alpha: 0.3, pulse: 0.12, speed: 0.5 }],
  vignette: 0.34,
});

// ====================================================================================================
// MUNDO 3 — Montañas de Cristal
// ====================================================================================================
S('peaks', 3, 'Las cumbres de cristal', 'bg_world3', 'ground_world3', {
  horizon: { color: 0xe4ecff, alpha: 0.5, h: 110 },
  layers: [
    sil('prop_icecrystal', 1200, 1.2, 0x6f86c8, { alpha: 0.36 }),
    sil('prop_snowpine', 1960, 1.1, 0x6f86c8, { alpha: 0.34 }),
    near('prop_icecrystal', 640, 0.4, { tint: 0xe0e8f8 }),
    front('prop_icecrystal', 2200, 0.8, 76, { tint: 0x8090c0 }),
  ],
  ambient: [{ type: 'snow', density: 0.6 }, { type: 'aurora', alpha: 0.28 }],
  vignette: 0.16,
});
S('crystalcave', 3, 'La cueva de los cristales', 'bg_v_crystalcave', 'ground_cave', {
  clouds: false,
  backdrop: { color: 0x2a1c44, alpha: 0.36 },
  horizon: { color: 0x6a4e86, alpha: 0.55, h: 130 },
  layers: [
    sil('prop_icecrystal', 1260, 1.3, 0x3c2a5e, { alpha: 0.55 }),
    sil('prop_icecrystal', 2020, 1.0, 0x3c2a5e, { alpha: 0.5, flipX: true }),
    near('prop_icecrystal', 650, 0.42, { tint: 0xc8b8e8 }),
    near('prop_mushroom', 2330, 0.4, { tint: 0xc8b8e8 }),
    front('prop_icecrystal', 1500, 0.9, 80, { tint: 0x6a5a98 }),
  ],
  ambient: [{ type: 'spores', density: 0.8, tints: [0x7de3ff, 0xff9ae0, 0xc8a8ff] }, { type: 'glints', density: 0.8, tints: [0xbff4ff, 0xffd0f4, 0xffffff], top: 200 }],
  glows: [{ x: 880, y: 430, scale: 5, color: 0x6fd8ff, alpha: 0.22, pulse: 0.3, speed: 0.9 }, { x: 1500, y: 520, scale: 4, color: 0xff8ae0, alpha: 0.18, pulse: 0.3, speed: 0.7 }],
  vignette: 0.4,
});
S('snowcastle', 3, 'El castillo nevado', 'bg_v_snowcastle', 'ground_snow', {
  backdrop: { color: 0xffffff, alpha: 0.12 },
  horizon: { color: 0xeaf4ff, alpha: 0.6, h: 120 },
  cloudAlpha: 0.6,
  layers: [
    sil('prop_snowpine', 1160, 1.2, 0x7f9cc4, { alpha: 0.4 }),
    sil('prop_watchtower', 1950, 1.2, 0x7f9cc4, { alpha: 0.36 }),
    near('prop_snowpine', 650, 0.55, { tint: 0xe4ecf8 }),
    near('prop_snowpine', 2320, 0.7, { tint: 0xe4ecf8, flipX: true }),
    front('prop_snowpine', 1520, 1.0, 84, { tint: 0x8a9cc0 }),
  ],
  ambient: [{ type: 'snow', density: 1.2 }, { type: 'fog', alpha: 0.35, tint: 0xffffff, speed: 22 }],
  vignette: 0.14,
});
S('peaks_blizzard', 3, 'La ventisca', 'bg_world3', 'ground_snow', {
  variant: true,
  backdrop: { color: 0xdfe8f8, alpha: 0.34 },
  horizon: { color: 0xf0f6ff, alpha: 0.7, h: 150 },
  layers: [
    sil('prop_snowpine', 1160, 1.2, 0x8a9cc0, { alpha: 0.45 }),
    sil('prop_icecrystal', 1960, 1.1, 0x8a9cc0, { alpha: 0.4 }),
    near('prop_snowpine', 650, 0.55, { tint: 0xd8e0f0 }),
    front('prop_icecrystal', 2200, 0.8, 76, { tint: 0x8090c0 }),
  ],
  ambient: [{ type: 'snow', density: 2.4 }, { type: 'sand', density: 1.2, tints: [0xffffff, 0xe0ecff], alpha: 0.5 }, { type: 'fog', alpha: 0.55, speed: 40 }],
  vignette: 0.3,
});

// ====================================================================================================
// MUNDO 4 — Reino de las Multiplicaciones
// ====================================================================================================
S('kingdom', 4, 'El reino de los castillos', 'bg_world4', 'ground_world4', {
  horizon: { color: 0xe0f2e0, alpha: 0.4, h: 110 },
  layers: [
    sil('prop_watchtower', 1220, 1.3, 0x7f9ab8, { alpha: 0.36 }),
    sil('prop_tree', 1960, 1.0, 0x6f9a7a, { alpha: 0.34 }),
    near('prop_signpost', 640, 0.42, { tint: 0xe8e8e0 }),
    front('prop_fern', 2180, 0.9, 80),
  ],
  ambient: [{ type: 'leaves', density: 0.35, tints: [0xffffff, 0xffe9a8, 0xff9ec7, 0x9ad0ff], key: 'sc_petal' }, { type: 'rays', alpha: 0.1, count: 3, from: 0.5 }],
  vignette: 0.12,
});
S('bridges', 4, 'Los puentes colgantes', 'bg_v_bridges', 'ground_bridges', {
  clouds: false,
  backdrop: { color: 0xe8f6f4, alpha: 0.2 },
  horizon: { color: 0xc4e8e0, alpha: 0.55, h: 130 },
  layers: [
    sil('prop_bridge', 1380, 1.6, 0x5f8a80, { alpha: 0.4, y: G - 190 }),
    sil('prop_watchtower', 2060, 1.25, 0x5f8a80, { alpha: 0.4 }),
    mid('prop_tree', 2380, 1.0, { tint: 0xa8c8b8, sway: SWAY }),
    near('prop_signpost', 660, 0.44, { tint: 0xe0e4dc }),
    front('prop_fern', 1150, 0.95, 82),
    front('prop_fern', 2550, 0.95, 82, { flipX: true }),
  ],
  ambient: [{ type: 'fog', alpha: 0.5, tint: 0xf0ffff, y: G - 110 }, { type: 'leaves', density: 0.4 }],
  vignette: 0.18,
});
S('floatisles', 4, 'Las islas flotantes', 'bg_v_floatisles', 'ground_isles', {
  backdrop: { color: 0xfff6e0, alpha: 0.2 },
  horizon: { color: 0xffe8b8, alpha: 0.55, h: 120 },
  cloudTint: 0xfff0d8,
  layers: [
    sil('prop_floatrock', 1150, 0.8, 0xc8a070, { alpha: 0.42, y: 400, bob: { amp: 10, speed: 0.5 } }),
    sil('prop_floatrock', 1900, 0.55, 0xc8a070, { alpha: 0.36, y: 300, bob: { amp: 8, speed: 0.4 }, flipX: true }),
    mid('prop_floatrock', 2300, 0.6, { y: 470, tint: 0xe8d8c0, bob: { amp: 12, speed: 0.45 } }),
    near('prop_tree', 2420, 0.8, { tint: 0xe8e0c8, sway: SWAY }),
    front('prop_fern', 700, 0.9, 80),
  ],
  ambient: [{ type: 'dust', density: 0.7, tints: [0xffffff, 0xfff0c0] }, { type: 'rays', alpha: 0.16, count: 4, from: 0.55, tint: 0xfff0c0, angle: -10 }],
  vignette: 0.12,
});
S('kingdom_sunset', 4, 'El reino al atardecer', 'bg_world4', 'ground_world4', {
  variant: true,
  backdrop: { color: 0xffa070, alpha: 0.72, blend: 'multiply' },
  horizon: { color: 0xffb880, alpha: 0.5, h: 130 },
  cloudTint: 0xffc8a0,
  layers: [
    sil('prop_watchtower', 1220, 1.3, 0x7a4a5a, { alpha: 0.5 }),
    sil('prop_tree', 1960, 1.0, 0x7a4a5a, { alpha: 0.45 }),
    near('prop_signpost', 640, 0.42, { tint: 0xf0c8a8 }),
    front('prop_fern', 2180, 0.9, 80, { tint: 0x7a5a5a }),
  ],
  ambient: [{ type: 'dust', density: 0.8, tints: [0xffe0a0, 0xffb060] }, { type: 'rays', alpha: 0.2, count: 4, from: 0.6, tint: 0xffc070, angle: -18 }],
  vignette: 0.28,
});

// ====================================================================================================
// MUNDO 5 — Volcán de los Números
// ====================================================================================================
S('lavafields', 5, 'Los campos de lava', 'bg_world5', 'ground_world5', {
  horizon: { color: 0xff9a5a, alpha: 0.4, h: 110 },
  cloudTint: 0xc87a5a,
  cloudAlpha: 0.5,
  layers: [
    sil('prop_lavarock', 1240, 1.2, 0x6a2a1c, { alpha: 0.5 }),
    sil('prop_lavarock', 1980, 0.9, 0x6a2a1c, { alpha: 0.45, flipX: true }),
    near('prop_lavarock', 650, 0.36),
    front('prop_lavarock', 2240, 0.8, 70, { tint: 0x6a5050 }),
  ],
  ambient: [{ type: 'embers', density: 0.8 }],
  vignette: 0.24,
});
S('volcano', 5, 'El volcán activo', 'bg_v_volcano', 'ground_lava', {
  clouds: false,
  backdrop: { color: 0x3a1a14, alpha: 0.26 },
  horizon: { color: 0xa84a24, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_lavarock', 1180, 1.3, 0x2a1210, { alpha: 0.6 }),
    sil('prop_lavarock', 2050, 1.0, 0x2a1210, { alpha: 0.55, flipX: true }),
    near('prop_lavarock', 660, 0.4),
    near('prop_lavarock', 2350, 0.5, { flipX: true }),
    front('prop_lavarock', 1480, 0.85, 72, { tint: 0x5a4040 }),
  ],
  ambient: [{ type: 'embers', density: 1.3 }, { type: 'steam', density: 0.5, tints: [0x5a3a34], alpha: 0.4 }],
  glows: [{ x: 960, y: 250, scale: 5, color: 0xff6a1a, alpha: 0.3, pulse: 0.35, speed: 1.3 }, { x: 420, y: 700, scale: 4, color: 0xff7a1a, alpha: 0.22, pulse: 0.3, speed: 1.7 }, { x: 1640, y: 720, scale: 4, color: 0xff7a1a, alpha: 0.22, pulse: 0.3, speed: 1.1 }],
  vignette: 0.36,
});
S('mines', 5, 'Las minas subterráneas', 'bg_v_mines', 'ground_mine', {
  clouds: false,
  backdrop: { color: 0x2a1a18, alpha: 0.3 },
  horizon: { color: 0x7a5244, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_minecart', 1260, 1.0, 0x2e1c18, { alpha: 0.55 }),
    sil('prop_gears', 2040, 1.0, 0x2e1c18, { alpha: 0.5 }),
    near('prop_minecart', 660, 0.4, { tint: 0xe0c8b8 }),
    near('prop_coinpile', 2340, 0.38, { tint: 0xa08c7c }),
    front('prop_minecart', 1600, 0.8, 70, { tint: 0x6a5a58 }),
  ],
  ambient: [{ type: 'dust', density: 0.9, tints: [0xffd89a, 0xffb060] }, { type: 'glints', density: 0.7, tints: [0xffe08a, 0x9affc8, 0xff9ab8, 0x9ad8ff], top: 250 }],
  glows: [{ x: 560, y: 380, scale: 3, color: 0xffb04a, alpha: 0.3, pulse: 0.2, speed: 3 }, { x: 1330, y: 330, scale: 3, color: 0xffb04a, alpha: 0.3, pulse: 0.2, speed: 2.4 }],
  vignette: 0.42,
});
S('lavafields_ash', 5, 'La lluvia de ceniza', 'bg_world5', 'ground_lava', {
  variant: true,
  backdrop: { color: 0x8a6e74, alpha: 0.8, blend: 'multiply' },
  horizon: { color: 0x6a4038, alpha: 0.55, h: 130 },
  cloudTint: 0x5a4a50,
  layers: [
    sil('prop_lavarock', 1240, 1.2, 0x241418, { alpha: 0.6 }),
    sil('prop_lavarock', 1980, 0.9, 0x241418, { alpha: 0.55, flipX: true }),
    near('prop_lavarock', 650, 0.36),
    front('prop_lavarock', 2240, 0.8, 70, { tint: 0x5a4444 }),
  ],
  ambient: [{ type: 'snow', density: 0.9 }, { type: 'embers', density: 1 }, { type: 'fog', alpha: 0.4, tint: 0x8a6a66 }],
  vignette: 0.38,
});

// ====================================================================================================
// MUNDO 6 — Isla de los Grandes Desafíos
// ====================================================================================================
S('island', 6, 'La playa del atardecer', 'bg_world6', 'ground_world6', {
  horizon: { color: 0xffe8c0, alpha: 0.4, h: 100 },
  cloudTint: 0xffd8c8,
  layers: [
    sil('prop_palm', 1200, 1.2, 0xe8a890, { alpha: 0.4, sway: SWAY }),
    sil('prop_palm', 1960, 0.95, 0xe8a890, { alpha: 0.36, flipX: true, sway: SWAY }),
    near('prop_signpost', 650, 0.42, { tint: 0xf0e0d0 }),
    front('prop_palm', 2300, 1.0, 96, { tint: 0x8a6a70 }),
  ],
  ambient: [{ type: 'dust', density: 0.5, tints: [0xffffff, 0xffe0b0] }, { type: 'rays', alpha: 0.12, count: 3, from: 0.5, tint: 0xffd0a0, angle: -8 }],
  vignette: 0.14,
});
S('swamp', 6, 'El pantano misterioso', 'bg_v_swamp', 'ground_swamp', {
  clouds: false,
  backdrop: { color: 0x9ab8a0, alpha: 0.2 },
  horizon: { color: 0x7a9a86, alpha: 0.55, h: 130 },
  layers: [
    sil('prop_swamptree', 1220, 1.3, 0x2e4a40, { alpha: 0.5 }),
    sil('prop_swamptree', 2030, 1.05, 0x2e4a40, { alpha: 0.45, flipX: true }),
    near('prop_lanterntree', 660, 0.55, { tint: 0xc0d0c0 }),
    near('prop_fern', 2350, 0.55, { tint: 0xa8c0a8 }),
    front('prop_swamptree', 1560, 0.95, 84, { tint: 0x4a5a54 }),
  ],
  ambient: [{ type: 'fog', alpha: 0.55, tint: 0xc8f0d8, speed: 9 }, { type: 'fireflies', density: 1.2, tint: 0xb8ff9a }, { type: 'bubbles', density: 0.7 }, { type: 'spores', density: 0.5, tints: [0x9dffb0, 0xd8ffa0] }],
  vignette: 0.36,
});
S('mechcity', 6, 'La ciudad mecánica', 'bg_v_mechcity', 'ground_metal', {
  clouds: false,
  backdrop: { color: 0xf4ead8, alpha: 0.26 },
  horizon: { color: 0xe0c8a0, alpha: 0.5, h: 110 },
  layers: [
    sil('prop_gears', 1240, 1.2, 0x8a6a4a, { alpha: 0.42 }),
    sil('prop_antenna', 2010, 1.0, 0x8a6a4a, { alpha: 0.38 }),
    near('prop_gears', 660, 0.42, { tint: 0xe8dcc8 }),
    front('prop_gears', 2280, 0.85, 76, { tint: 0x7a6a5a }),
  ],
  ambient: [{ type: 'steam', density: 1 }, { type: 'embers', density: 0.35, tints: [0xffd08a, 0xffa040] }],
  vignette: 0.18,
});
S('island_storm', 6, 'La tormenta tropical', 'bg_world6', 'ground_world6', {
  variant: true,
  backdrop: { color: 0x6676a2, alpha: 0.88, blend: 'multiply' },
  horizon: { color: 0x56668a, alpha: 0.55, h: 130 },
  cloudTint: 0x6a7488,
  layers: [
    sil('prop_palm', 1200, 1.2, 0x24304a, { alpha: 0.6, sway: { amp: 3.5, speed: 2.2 } }),
    sil('prop_palm', 1960, 0.95, 0x24304a, { alpha: 0.55, flipX: true, sway: { amp: 3.5, speed: 2.6 } }),
    near('prop_signpost', 650, 0.42, { tint: 0x9aa4b8 }),
    front('prop_palm', 2300, 1.0, 96, { tint: 0x4a5468, sway: { amp: 2.5, speed: 2.4 } }),
  ],
  ambient: [{ type: 'rain', density: 1 }, { type: 'fog', alpha: 0.4, tint: 0xa8b8d0, speed: 46 }],
  vignette: 0.36,
});

// ====================================================================================================
// MUNDO 7 — El Reino de las Sombras
// ====================================================================================================
const W7_BACK = { color: 0x8a7ac0, alpha: 0.16 }; // aclara un poco: los gremlins morados se distinguen mejor
const W7_HAZE = { color: 0x6a5a9a, alpha: 0.5, h: 120 };
S('shadow', 7, 'El bosque de las sombras', 'bg_world7', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: W7_HAZE,
  layers: [
    sil('prop_swamptree', 1240, 1.2, 0x241a40, { alpha: 0.55 }),
    sil('prop_lanterntree', 2000, 1.0, 0x241a40, { alpha: 0.5 }),
    near('prop_mushroom', 650, 0.38, { tint: 0xc8b8e8 }),
    front('prop_mushroom', 2260, 0.55, 70, { tint: 0x7a6aa8 }),
  ],
  ambient: [{ type: 'fireflies', density: 0.9, tint: 0xc8a8ff }, { type: 'fog', alpha: 0.4, tint: 0xb8a0e8, speed: 10 }],
  vignette: 0.34,
});
S('ghosttown', 7, 'El pueblo fantasma', 'bg_v_ghosttown', 'ground_ghost', {
  clouds: false,
  backdrop: { color: 0x8a7ac0, alpha: 0.2 },
  horizon: { color: 0x5a4a8a, alpha: 0.55, h: 130 },
  layers: [
    sil('prop_gravestone', 1220, 0.9, 0x1e1638, { alpha: 0.6 }),
    sil('prop_lanterntree', 2010, 1.1, 0x1e1638, { alpha: 0.55 }),
    near('prop_lanterntree', 660, 0.55, { tint: 0xc0b0e0 }),
    near('prop_gravestone', 2340, 0.4, { tint: 0xb0a0d0 }),
    front('prop_gravestone', 1540, 0.8, 70, { tint: 0x5a5080 }),
  ],
  ambient: [{ type: 'fog', alpha: 0.5, tint: 0xc0a8f0, speed: 8 }, { type: 'embers', density: 0.5, tints: [0xffb060, 0xffd890] }, { type: 'stars', density: 0.7, bottom: 240 }],
  glows: [{ x: 1180, y: 150, scale: 4.5, color: 0xc8d8ff, alpha: 0.22, pulse: 0.15, speed: 0.6 }],
  vignette: 0.38,
});
S('w7_forest', 7, 'El bosque embrujado', 'bg_w7_forest', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: W7_HAZE,
  layers: [
    sil('prop_swamptree', 1300, 1.3, 0x241a40, { alpha: 0.55, flipX: true }),
    near('prop_mushroom', 660, 0.4, { tint: 0xc8b8e8 }),
    near('prop_lanterntree', 2340, 0.6, { tint: 0xb8a8d8 }),
    front('prop_swamptree', 1700, 0.95, 80, { tint: 0x4a4070 }),
  ],
  ambient: [{ type: 'spores', density: 0.8, tints: [0x9ad8ff, 0xc8a8ff] }, { type: 'fog', alpha: 0.45, tint: 0xb8a0e8, speed: 10 }, { type: 'rays', alpha: 0.1, count: 3, from: 0.5, tint: 0xc8b8ff }],
  vignette: 0.36,
});
S('w7_castle', 7, 'El castillo de la luna', 'bg_w7_castle', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: W7_HAZE,
  layers: [
    sil('prop_watchtower', 1180, 1.25, 0x241a40, { alpha: 0.55 }),
    sil('prop_lanterntree', 2040, 1.0, 0x241a40, { alpha: 0.5 }),
    near('prop_gravestone', 650, 0.36, { tint: 0xb0a0d0 }),
    front('prop_lanterntree', 2280, 0.9, 84, { tint: 0x5a5080 }),
  ],
  ambient: [{ type: 'stars', density: 0.8, bottom: 260 }, { type: 'fireflies', density: 0.7, tint: 0xffd890 }, { type: 'fog', alpha: 0.35, tint: 0xb8a0e8 }],
  glows: [{ x: 1330, y: 150, scale: 5, color: 0xfff0d0, alpha: 0.22, pulse: 0.12, speed: 0.5 }],
  vignette: 0.34,
});
S('w7_graveyard', 7, 'El cementerio de los susurros', 'bg_w7_graveyard', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: { color: 0x5a6aa0, alpha: 0.55, h: 130 },
  layers: [
    sil('prop_gravestone', 1240, 1.0, 0x1e2244, { alpha: 0.55 }),
    sil('prop_gravestone', 1980, 0.8, 0x1e2244, { alpha: 0.5, flipX: true }),
    near('prop_gravestone', 660, 0.4, { tint: 0xb0b0d8 }),
    front('prop_gravestone', 2260, 0.8, 70, { tint: 0x505880 }),
  ],
  ambient: [{ type: 'fog', alpha: 0.6, tint: 0xa8c8f0, speed: 7 }, { type: 'spores', density: 0.6, tints: [0x9affd8, 0xa8d8ff] }],
  vignette: 0.4,
});
S('w7_tower', 7, 'La torre del hechicero', 'bg_w7_tower', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: W7_HAZE,
  layers: [
    sil('prop_floatrock', 1150, 0.6, 0x241a50, { alpha: 0.55, y: 380, bob: { amp: 10, speed: 0.5 } }),
    sil('prop_floatrock', 1960, 0.45, 0x241a50, { alpha: 0.5, y: 300, bob: { amp: 8, speed: 0.4 } }),
    near('prop_icecrystal', 660, 0.36, { tint: 0xb8a0e8 }),
    front('prop_icecrystal', 2240, 0.8, 74, { tint: 0x5a4a90 }),
  ],
  ambient: [{ type: 'motes', density: 1 }, { type: 'stars', density: 0.8, bottom: 300 }],
  glows: [{ x: 1020, y: 250, scale: 5, color: 0xb070ff, alpha: 0.22, pulse: 0.3, speed: 1 }],
  vignette: 0.36,
});
S('w7_palace', 7, 'El palacio de amatista', 'bg_w7_palace', 'ground_world7', {
  clouds: false,
  backdrop: W7_BACK,
  horizon: { color: 0x5a5ab0, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_icecrystal', 1260, 1.2, 0x241a58, { alpha: 0.55 }),
    sil('prop_watchtower', 2040, 1.1, 0x241a58, { alpha: 0.5 }),
    near('prop_icecrystal', 650, 0.38, { tint: 0xc0a8f0 }),
    front('prop_icecrystal', 1500, 0.85, 76, { tint: 0x5a4a90 }),
  ],
  ambient: [{ type: 'stars', density: 1, bottom: 300 }, { type: 'glints', density: 0.7, tints: [0xd8b8ff, 0xffffff], top: 250 }, { type: 'motes', density: 0.5 }],
  vignette: 0.34,
});

// ====================================================================================================
// MUNDO 8 — Galaxia Multiplicadora
// ====================================================================================================
const W8_STARS = { type: 'stars', density: 0.7, bottom: 380 };
S('galaxy', 8, 'El planeta de los cráteres', 'bg_world8', 'ground_world8', {
  clouds: false,
  backdrop: { color: 0x2a2048, alpha: 0.2 },
  horizon: { color: 0xb88a9a, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_antenna', 1220, 1.0, 0x4a3458, { alpha: 0.5 }),
    sil('prop_floatrock', 1980, 0.5, 0x4a3458, { alpha: 0.5, y: 380, bob: { amp: 10, speed: 0.4 } }),
    near('prop_icecrystal', 660, 0.34, { tint: 0xe0c8d8 }),
    front('prop_antenna', 2260, 0.8, 80, { tint: 0x6a5a78 }),
  ],
  ambient: [W8_STARS, { type: 'dust', density: 0.5, tints: [0xffd0b0, 0xb0e0ff] }],
  vignette: 0.3,
});
S('alienplanet', 8, 'El planeta alienígena', 'bg_v_alienplanet', 'ground_alien', {
  clouds: false,
  backdrop: { color: 0x241a4a, alpha: 0.3 },
  horizon: { color: 0xc86a78, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_alienplant', 1220, 1.2, 0x3a2058, { alpha: 0.55 }),
    sil('prop_alienplant', 2020, 0.95, 0x3a2058, { alpha: 0.5, flipX: true }),
    near('prop_alienplant', 660, 0.42, { tint: 0xd8c0e0, sway: SWAY }),
    near('prop_alienplant', 2350, 0.55, { tint: 0xd8c0e0, flipX: true, sway: SWAY }),
    front('prop_alienplant', 1560, 0.9, 84, { tint: 0x6a4a80 }),
  ],
  ambient: [W8_STARS, { type: 'spores', density: 1, tints: [0x5cf2e0, 0xff7ad8, 0xb8ff9a] }, { type: 'bubbles', density: 0.5, tints: [0xff9ae0, 0x9afff0] }],
  glows: [{ x: 1500, y: 170, scale: 5, color: 0x8ab8ff, alpha: 0.2, pulse: 0.15, speed: 0.5 }],
  vignette: 0.32,
});
S('w8_meteors', 8, 'La lluvia de meteoritos', 'bg_w8_meteors', 'ground_alien', {
  clouds: false,
  backdrop: { color: 0x2a2048, alpha: 0.22 },
  horizon: { color: 0xb88a9a, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_lavarock', 1260, 1.1, 0x4a2a48, { alpha: 0.5 }),
    sil('prop_floatrock', 1990, 0.5, 0x4a2a48, { alpha: 0.5, y: 360, bob: { amp: 10, speed: 0.4 } }),
    near('prop_lavarock', 660, 0.34, { tint: 0xe0c0c8 }),
    front('prop_lavarock', 2260, 0.8, 70, { tint: 0x6a4a60 }),
  ],
  ambient: [W8_STARS, { type: 'embers', density: 0.6, tints: [0xffb060, 0xff7ad8, 0x7ad8ff] }],
  vignette: 0.3,
});
S('w8_station', 8, 'La estación espacial', 'bg_w8_station', 'ground_station', {
  clouds: false,
  backdrop: { color: 0xf0e8f0, alpha: 0.2 },
  horizon: { color: 0xc8b0b8, alpha: 0.45, h: 100 },
  layers: [
    sil('prop_antenna', 1240, 1.1, 0x5a4a60, { alpha: 0.4 }),
    sil('prop_gears', 2000, 0.9, 0x5a4a60, { alpha: 0.36 }),
    near('prop_antenna', 660, 0.4, { tint: 0xe0d8e0 }),
    front('prop_antenna', 2280, 0.8, 80, { tint: 0x6a6070 }),
  ],
  ambient: [{ type: 'motes', density: 0.6, tints: [0x7dfff0, 0xffffff] }, { type: 'steam', density: 0.4, alpha: 0.25 }],
  vignette: 0.24,
});
S('w8_moon', 8, 'La luna de cristal', 'bg_w8_moon', 'ground_moon', {
  clouds: false,
  backdrop: { color: 0x2a2050, alpha: 0.24 },
  horizon: { color: 0xc8a8e0, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_icecrystal', 1240, 1.2, 0x4a3a78, { alpha: 0.5 }),
    sil('prop_icecrystal', 2010, 0.9, 0x4a3a78, { alpha: 0.45, flipX: true }),
    near('prop_icecrystal', 660, 0.38, { tint: 0xe8d0f0 }),
    front('prop_icecrystal', 1520, 0.85, 76, { tint: 0x7a68a8 }),
  ],
  ambient: [W8_STARS, { type: 'glints', density: 0.9, tints: [0xffc0f0, 0xc0f0ff, 0xffffff], top: 420 }, { type: 'dust', density: 0.4, tints: [0xffffff, 0xe0c0ff] }],
  vignette: 0.3,
});
S('w8_robot', 8, 'El planeta robot', 'bg_w8_robot', 'ground_station', {
  clouds: false,
  backdrop: { color: 0xe8f0e8, alpha: 0.18 },
  horizon: { color: 0xc8b8a0, alpha: 0.45, h: 100 },
  layers: [
    sil('prop_gears', 1260, 1.1, 0x4a5a58, { alpha: 0.42 }),
    sil('prop_antenna', 2010, 1.0, 0x4a5a58, { alpha: 0.4 }),
    near('prop_gears', 660, 0.4, { tint: 0xe0e0d8 }),
    front('prop_gears', 2280, 0.85, 76, { tint: 0x6a6a68 }),
  ],
  ambient: [{ type: 'steam', density: 0.8 }, { type: 'stars', density: 0.6, bottom: 220 }, { type: 'embers', density: 0.3, tints: [0x9affc8, 0xffe08a] }],
  vignette: 0.26,
});
S('w8_core', 8, 'El corazón de la galaxia', 'bg_w8_core', 'ground_cosmic', {
  clouds: false,
  backdrop: { color: 0x1c1838, alpha: 0.3 },
  horizon: { color: 0x7a6a8a, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_floatrock', 1200, 0.7, 0x2a2248, { alpha: 0.55, y: 420, bob: { amp: 12, speed: 0.5 } }),
    sil('prop_floatrock', 2000, 0.5, 0x2a2248, { alpha: 0.5, y: 330, bob: { amp: 9, speed: 0.4 }, flipX: true }),
    near('prop_floatrock', 2380, 0.4, { y: 620, tint: 0xc8c0e0, bob: { amp: 8, speed: 0.6 } }),
    front('prop_alienplant', 760, 0.8, 76, { tint: 0x5a4a78 }),
  ],
  ambient: [W8_STARS, { type: 'motes', density: 1, tints: [0xffd890, 0xff9ae0, 0x9ad8ff] }],
  glows: [{ x: 1150, y: 330, scale: 7, color: 0xffc070, alpha: 0.22, pulse: 0.3, speed: 0.8 }],
  vignette: 0.36,
});

// ====================================================================================================
// NIVELES SECRETOS — un escenario exclusivo por mundo (bg_s_1 … bg_s_8), todos interiores
// ====================================================================================================
S('s1_hollow', 1, 'El interior del árbol hueco', 'bg_s_1', 'ground_hollow', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x2a3a2a, alpha: 0.22 },
  horizon: { color: 0x8a9a5a, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_lanterntree', 1280, 1.1, 0x2a3a26, { alpha: 0.5 }),
    near('prop_mushroom', 650, 0.4, { tint: 0xd0d8c0 }),
    near('prop_fern', 2330, 0.55, { tint: 0xc0d0b0, flipX: true }),
    front('prop_fern', 1040, 1.0, 86, { tint: 0x5a6a50 }),
    front('prop_mushroom', 2380, 0.55, 76, { tint: 0x6a7a80 }),
  ],
  ambient: [{ type: 'fireflies', density: 1.2 }, { type: 'rays', alpha: 0.2, count: 4, from: 0.45, tint: 0xf0ffd0, angle: 6 }, { type: 'dust', density: 0.5, tints: [0xf0ffd0, 0xffe9a8] }],
  vignette: 0.42,
});
S('s2_pyramid', 2, 'La cámara del tesoro de la pirámide', 'bg_s_2', 'ground_tomb', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x3a2414, alpha: 0.2 },
  horizon: { color: 0xc88a4a, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_column', 1240, 1.3, 0x4a2c18, { alpha: 0.5 }),
    sil('prop_column', 2040, 1.1, 0x4a2c18, { alpha: 0.45 }),
    near('prop_coinpile', 660, 0.36, { tint: 0xa89478 }),
    near('prop_coinpile', 2350, 0.44, { tint: 0xa89478, flipX: true }),
    front('prop_column', 1560, 0.9, 74, { tint: 0x7a5a48 }),
  ],
  ambient: [{ type: 'dust', density: 1.1 }, { type: 'glints', density: 1, top: 520 }, { type: 'embers', density: 0.3, tints: [0xffb060, 0xffe08a] }],
  glows: [{ x: 110, y: 470, scale: 3, color: 0xffa040, alpha: 0.3, pulse: 0.25, speed: 6 }, { x: 800, y: 470, scale: 3, color: 0xffa040, alpha: 0.28, pulse: 0.25, speed: 5 }, { x: 1450, y: 480, scale: 3, color: 0xffa040, alpha: 0.28, pulse: 0.25, speed: 7 }],
  vignette: 0.46,
});
S('s3_aurora', 3, 'La caverna helada de la aurora', 'bg_s_3', 'ground_ice', {
  secret: true,
  clouds: false,
  backdrop: { color: 0xe0f4ff, alpha: 0.14 },
  horizon: { color: 0xc0e8ff, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_icecrystal', 1250, 1.3, 0x2e6aa8, { alpha: 0.45 }),
    sil('prop_icecrystal', 2030, 1.0, 0x2e6aa8, { alpha: 0.4, flipX: true }),
    near('prop_icecrystal', 660, 0.42, { tint: 0xd8f0ff }),
    front('prop_icecrystal', 1520, 0.9, 80, { tint: 0x6a9ac8 }),
  ],
  ambient: [{ type: 'aurora', alpha: 0.42 }, { type: 'snow', density: 0.7 }, { type: 'glints', density: 0.8, tints: [0xffffff, 0xc0f4ff], top: 300 }],
  vignette: 0.3,
});
S('s4_treasury', 4, 'La cámara real del tesoro', 'bg_s_4', 'ground_castle', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x3a2018, alpha: 0.2 },
  horizon: { color: 0xc8845a, alpha: 0.45, h: 110 },
  layers: [
    sil('prop_column', 1260, 1.3, 0x4a2a20, { alpha: 0.45 }),
    near('prop_coinpile', 650, 0.36, { tint: 0xa89480 }),
    near('prop_coinpile', 2330, 0.46, { tint: 0xa89480, flipX: true }),
    front('prop_coinpile', 1540, 0.9, 70, { tint: 0x8a7058 }),
  ],
  ambient: [{ type: 'glints', density: 1.4, top: 480 }, { type: 'dust', density: 0.8 }],
  glows: [{ x: 420, y: 500, scale: 3, color: 0xffb050, alpha: 0.26, pulse: 0.25, speed: 6 }, { x: 1230, y: 500, scale: 3, color: 0xffb050, alpha: 0.26, pulse: 0.25, speed: 5 }],
  vignette: 0.42,
});
S('s5_forge', 5, 'La forja del volcán', 'bg_s_5', 'ground_forge', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x2a0e0a, alpha: 0.3 },
  horizon: { color: 0xc85a24, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_gears', 1260, 1.2, 0x2a0e0a, { alpha: 0.6 }),
    sil('prop_lavarock', 2040, 1.0, 0x2a0e0a, { alpha: 0.55 }),
    near('prop_lavarock', 660, 0.38),
    front('prop_gears', 2280, 0.85, 76, { tint: 0x5a3a30 }),
  ],
  ambient: [{ type: 'embers', density: 1.5 }, { type: 'steam', density: 0.6, tints: [0x6a4038], alpha: 0.4 }],
  glows: [{ x: 640, y: 330, scale: 5, color: 0xff7a1a, alpha: 0.3, pulse: 0.35, speed: 1.5 }, { x: 1390, y: 560, scale: 3.5, color: 0xffa040, alpha: 0.3, pulse: 0.3, speed: 4 }],
  vignette: 0.46,
});
S('s6_cove', 6, 'La cala de los piratas', 'bg_s_6', 'ground_cove', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x5a7a80, alpha: 0.18 },
  horizon: { color: 0x7a9a90, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_palm', 1260, 1.1, 0x1e2e30, { alpha: 0.5, sway: SWAY }),
    near('prop_coinpile', 660, 0.36, { tint: 0x9a9480 }),
    near('prop_signpost', 2330, 0.46, { tint: 0xc8c0a8 }),
    front('prop_coinpile', 1560, 0.85, 66, { tint: 0x6a6a58 }),
  ],
  ambient: [{ type: 'rays', alpha: 0.24, count: 4, from: 0.42, tint: 0xfff0c0, angle: 4 }, { type: 'bubbles', density: 0.5, tints: [0xc0fff0, 0xffffff] }, { type: 'glints', density: 0.7, top: 520 }, { type: 'fog', alpha: 0.3, tint: 0xc0f0e8, speed: 8 }],
  vignette: 0.44,
});
S('s7_library', 7, 'La biblioteca encantada', 'bg_s_7', 'ground_library', {
  secret: true,
  clouds: false,
  backdrop: { color: 0xa890d0, alpha: 0.16 },
  horizon: { color: 0x8a5a8a, alpha: 0.5, h: 110 },
  layers: [
    sil('prop_column', 1260, 1.3, 0x2e1c48, { alpha: 0.5 }),
    sil('prop_column', 2040, 1.1, 0x2e1c48, { alpha: 0.45 }),
    near('prop_lanterntree', 660, 0.5, { tint: 0xc8b0e0 }),
    front('prop_column', 2300, 0.9, 74, { tint: 0x5a4a78 }),
  ],
  ambient: [{ type: 'motes', density: 1.3 }, { type: 'dust', density: 0.6, tints: [0xe0c8ff, 0xffffff] }],
  glows: [{ x: 800, y: 360, scale: 6, color: 0xb080ff, alpha: 0.18, pulse: 0.3, speed: 0.8 }],
  vignette: 0.4,
});
S('s8_observatory', 8, 'El observatorio cósmico', 'bg_s_8', 'ground_cosmic', {
  secret: true,
  clouds: false,
  backdrop: { color: 0x1c1840, alpha: 0.28 },
  horizon: { color: 0x6a5a9a, alpha: 0.5, h: 120 },
  layers: [
    sil('prop_antenna', 1260, 1.2, 0x241c50, { alpha: 0.55 }),
    sil('prop_floatrock', 2020, 0.5, 0x241c50, { alpha: 0.5, y: 360, bob: { amp: 10, speed: 0.45 } }),
    near('prop_antenna', 660, 0.42, { tint: 0xc8c0e8 }),
    front('prop_antenna', 2280, 0.8, 80, { tint: 0x5a5088 }),
  ],
  ambient: [{ type: 'stars', density: 1.4, bottom: 420 }, { type: 'motes', density: 0.9, tints: [0x7dd8ff, 0xff9ae0, 0xffffff] }, { type: 'aurora', alpha: 0.2, tints: [0x7d8cff, 0xff7ad8] }],
  glows: [{ x: 620, y: 300, scale: 6, color: 0x9a7dff, alpha: 0.2, pulse: 0.3, speed: 0.7 }],
  vignette: 0.38,
});

// ---------------------------------------------------------------------------------------------------
// Índices
// ---------------------------------------------------------------------------------------------------
/** Fondos disponibles por mundo (el primero es el clásico). tools/check-levels.mjs mide su variedad. */
export const WORLD_BACKGROUNDS = {
  1: ['bg_world1', 'bg_v_forestfalls', 'bg_v_garden'],
  2: ['bg_world2', 'bg_v_ruins', 'bg_v_temple'],
  3: ['bg_world3', 'bg_v_crystalcave', 'bg_v_snowcastle'],
  4: ['bg_world4', 'bg_v_bridges', 'bg_v_floatisles'],
  5: ['bg_world5', 'bg_v_volcano', 'bg_v_mines'],
  6: ['bg_world6', 'bg_v_swamp', 'bg_v_mechcity'],
  7: ['bg_world7', 'bg_v_ghosttown', 'bg_w7_forest', 'bg_w7_castle', 'bg_w7_graveyard', 'bg_w7_tower', 'bg_w7_palace'],
  8: ['bg_world8', 'bg_v_alienplanet', 'bg_w8_meteors', 'bg_w8_station', 'bg_w8_moon', 'bg_w8_robot', 'bg_w8_core'],
};

/** Fondo exclusivo de los niveles secretos de cada mundo */
export const SECRET_BACKGROUNDS = { 1: 'bg_s_1', 2: 'bg_s_2', 3: 'bg_s_3', 4: 'bg_s_4', 5: 'bg_s_5', 6: 'bg_s_6', 7: 'bg_s_7', 8: 'bg_s_8' };

/** Escenarios de campaña de cada mundo (ids, en orden: clásico, variantes de fondo, variantes de ambiente) */
export const WORLD_SCENARIOS = {};
/** Escenario exclusivo de los secretos de cada mundo (id) */
export const SECRET_SCENARIOS = {};
for (const sc of Object.values(SCENARIOS)) {
  if (sc.secret) SECRET_SCENARIOS[sc.world] = sc.id;
  else (WORLD_SCENARIOS[sc.world] = WORLD_SCENARIOS[sc.world] || []).push(sc.id);
}

/**
 * Compatibilidad con la fundación: decorado por id de escenario O por clave de fondo
 * (SCENERY_PRESETS['garden'] === SCENERY_PRESETS['bg_v_garden']).
 */
export const SCENERY_PRESETS = { ...SCENARIOS };
for (const [bg, sc] of Object.entries(byBg)) SCENERY_PRESETS[bg] = sc;

export const SCENARIO_IDS = Object.keys(SCENARIOS);

/**
 * 4.0: registra un escenario nuevo en caliente (mismos campos que S(): ver arriba). Los agentes de los mundos 9-12
 * lo llaman desde SU archivo de niveles (así no hay que editar este catálogo en paralelo):
 *   registerScenario('w9_mines', 9, 'Las minas abandonadas', 'bg_w9_mines', 'ground_world9', { layers: [...], ambient: [...] })
 * Después vale `scenery: 'w9_mines'` o simplemente `bg: 'bg_w9_mines'` en el nivel.
 */
export function registerScenario(id, world, name, bg, ground, def = {}) {
  if (!id || SCENARIOS[id]) return SCENARIOS[id] || null;
  const sc = S(id, world, name, bg, ground, def);
  SCENERY_PRESETS[id] = sc;
  if (!def.variant && !SCENERY_PRESETS[bg]) SCENERY_PRESETS[bg] = sc;
  SCENARIO_IDS.push(id);
  if (def.secret) SECRET_SCENARIOS[world] = id;
  else (WORLD_SCENARIOS[world] = WORLD_SCENARIOS[world] || []).push(id);
  return sc;
}

/** Escenario por id o por clave de fondo (null si no existe) */
export function getScenario(idOrBg) {
  return (idOrBg && SCENERY_PRESETS[idOrBg]) || null;
}

/** Fondo que tendrá un nivel (level.bg → escenario → fondo del mundo). Sirve también fuera del juego. */
export function backgroundOf(level, worldBg) {
  if (!level) return worldBg || null;
  if (level.bg) return level.bg;
  const sc = level.scenery;
  const id = typeof sc === 'string' ? sc : sc && typeof sc === 'object' ? sc.preset : null;
  const s = getScenario(id);
  return (s && s.bg) || worldBg || null;
}

/** INTEGRACIÓN 3.0 (carga perezosa): todos los fondos que puede enseñar un nivel (el suyo y los de sus fases) */
export function levelBackgrounds(level, worldBg) {
  if (!level) return [];
  const out = [backgroundOf(level, worldBg)];
  for (const ph of level.phases || []) if (ph && ph.scenery) out.push(backgroundOf({ scenery: ph.scenery }, null));
  return out.filter(Boolean);
}

const FIT_KEYS = ['ground', 'backdrop', 'horizon'];

/**
 * Resuelve el decorado de un nivel. `bgKey` = fondo del mundo (o el que ya tenga el nivel).
 * Devuelve un objeto escenario (con bg/ground si los aporta) o null = sin decorado.
 */
export function resolveScenery(level, bgKey) {
  const sc = level ? level.scenery : null;
  if (sc === false) return null;
  const ofBg = getScenario((level && level.bg) || bgKey);
  if (typeof sc === 'string') return getScenario(sc) || ofBg;
  if (sc && typeof sc === 'object') {
    if (sc.preset) return { ...(getScenario(sc.preset) || ofBg || {}), ...sc };
    // decorado propio: solo hereda lo que hace que el fondo encaje con el suelo
    const fit = {};
    if (ofBg) for (const k of FIT_KEYS) if (ofBg[k] != null) fit[k] = ofBg[k];
    return { ...fit, ...sc };
  }
  return ofBg;
}

export default { SCENARIOS, SCENARIO_IDS, WORLD_SCENARIOS, SECRET_SCENARIOS, WORLD_BACKGROUNDS, SECRET_BACKGROUNDS, SCENERY_PRESETS, getScenario, backgroundOf, resolveScenery };
