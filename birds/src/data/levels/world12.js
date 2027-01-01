// Mundo 12 — EL UNIVERSO LEGENDARIO (4.0, segunda campaña). Dueño: agente `world12`.
// Estrellas, nebulosas, planetas y enormes estructuras espaciales. 15 niveles: 11 normales, 2 especiales, 1 desafío y
// el jefe final del juego (ASTRION, EL DIOS DE LAS ESTRELLAS). Tablas 2-12 mezcladas y factor oculto (7 × ? = 56).
//
// El viaje recorre cinco lugares (tres niveles en cada uno) y presenta los enemigos y las mecánicas de uno en uno:
//   CIUDAD DE LAS ESTRELLAS
//   12-1  tres edificios de metal y cristal ..................... presenta el SOLDADO ESTELAR (formación: mitad de daño)
//   12-2  muralla + GRAVEDAD PLANETARIA: el planeta curva el tiro por encima de la muralla
//   12-3  PLATAFORMAS ORBITALES (avanzan tras cada disparo) ...... presenta el CAZADOR GALÁCTICO (esquiva una vez)
//   PLANETA DE CRISTAL
//   12-4  torres de cristal ..................................... presenta el ALIENÍGENA ANCESTRAL (telequinesis)
//   12-5  ESPECIAL «La tabla del 12»: SOLO la tabla del 12; el tercer acierto abre la compuerta. Presenta el ROBOT
//         COLOSAL (cada acierto le afloja un tornillo)
//   12-6  METEORITOS cada dos turnos sobre una fortaleza de piedra (un acierto a la primera los desvía)
//   FORTALEZA CÓSMICA
//   12-7  ESCUDO ENERGÉTICO con generador ....................... presenta el GUARDIÁN CÓSMICO (escudo al frente / arriba)
//   12-8  CAMPOS MAGNÉTICOS: fortaleza de metal bajo un imán (tocarlo arranca todo el metal)
//   12-9  ESPECIAL «Asalto en tres órbitas»: tres oleadas, cada una en un lugar distinto
//   NÚCLEO GALÁCTICO
//   12-10 AGUJERO NEGRO que hace de catapulta sobre una muralla ... presenta el DEVORADOR DE ESTRELLAS
//   12-11 dos planetas y un agujero negro, torre alta y un guardián de ÉLITE
//   12-12 plataformas que orbitan SIN PARAR alrededor de un devorador, sobre un búnker de metal con un robot
//   TRONO DEL UNIVERSO
//   12-13 la antesala: escudo, imán, meteoritos y un robot colosal de élite
//   12-14 DESAFÍO: cinco pájaros contados; agujero negro, plataformas orbitales, escudo y un guardián LEGENDARIO
//   12-15 JEFE FINAL: Astrion, el Dios de las Estrellas (cuatro fases; entities/bosses/v4/astrion.js)
// Mecánicas: systems/mechanics/v4w12.js · enemigos: data/enemies/v4w12.js + entities/behaviors/v4w12.js.
// Versiones ascendidas: data/levels/ascended/world12.js (mismos ids).
import { G, T, post, beam, box, foe, frame, stack } from './helpers.js';
import { fin, compose } from './world7.js';
import { tower, fortress, tallTower, platform, hut, wall, gate, phase } from './prefabs.js';
import { registerScenario } from '../scenery.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const GROUND = 'ground_world12';

// ---------------------------------------------------------------------------
// Escenarios del mundo (capas de profundidad con parallax, ambiente y resplandores)
// ---------------------------------------------------------------------------
const sil = (key, x, scale, color, o = {}) => ({ key, x, y: G - 34, depth: 'far', parallax: 0.45, silhouette: color, detail: 0.3, alpha: 0.9, ...o, scale: scale * 0.62 });
/** planeta, roca o estación que flota a lo lejos y se mece despacio */
const float = (key, x, y, scale, color, o = {}) => ({ key, x, y, depth: 'far', parallax: 0.4, silhouette: color, detail: 0.5, alpha: 0.8, bob: { amp: 8, speed: 0.3 }, ...o, scale: scale * 0.62 });
const near = (key, x, scale, o = {}) => ({ key, x, y: G + 12, scale, depth: 'near', parallax: 0.86, tint: 0xa8b8e8, ...o });
const front = (key, x, scale, peek = 90, o = {}) => ({ key, x, y: 900 - peek, origin: [0.5, 0], scale, depth: 'front', parallax: 1.22, tint: 0x1e2a58, ...o });
const STARS = { type: 'stars', density: 0.9, bottom: 380 };
const DUST = { type: 'motes', density: 0.7, tints: [0xffffff, 0x9fd8ff, 0xffe082, 0xce93d8] };

registerScenario('w12_city', 12, 'La Ciudad de las Estrellas', 'bg_w12_city', GROUND, {
  clouds: false,
  backdrop: { color: 0x101a48, alpha: 0.34 },
  horizon: { color: 0x5a7ad8, alpha: 0.38, h: 110 },
  layers: [
    float('obj_planet', 1250, 210, 0.55, 0x5a78c8),
    float('prop_floatrock', 2080, 320, 0.55, 0x34488a, { flipX: true, bob: { amp: 10, speed: 0.4 } }),
    sil('prop_antenna', 780, 0.9, 0x2c3c7a),
    sil('prop_watchtower', 2060, 0.9, 0x2c3c7a, { flipX: true }),
    near('prop_icecrystal', 640, 0.34, { tint: 0xb8d8ff }),
    near('prop_antenna', 2350, 0.3, { flipX: true }),
    front('prop_floatrock', 2300, 0.6, 60),
  ],
  ambient: [STARS, DUST, { type: 'glints', density: 0.7, tints: [0xffffff, 0xffe082, 0x9fd8ff], top: 320 }],
  glows: [{ x: 1500, y: 260, scale: 6, color: 0x6b9dff, alpha: 0.1, parallax: 0.4, pulse: 0.25, speed: 0.6 }],
  vignette: 0.26,
});
registerScenario('w12_crystal', 12, 'El Planeta de Cristal', 'bg_w12_crystal', GROUND, {
  clouds: false,
  backdrop: { color: 0x14285a, alpha: 0.32 },
  horizon: { color: 0x7ad8e8, alpha: 0.36, h: 110 },
  layers: [
    sil('prop_icecrystal', 1220, 1.1, 0x3a6a9a),
    sil('prop_icecrystal', 2040, 0.9, 0x4a5aa8, { flipX: true }),
    float('obj_planet', 1700, 190, 0.4, 0x6aa8d8, { bob: { amp: 6, speed: 0.35 } }),
    near('prop_icecrystal', 650, 0.42, { tint: 0xd0f0ff }),
    near('prop_icecrystal', 2360, 0.34, { tint: 0xe0c8ff, flipX: true }),
    front('prop_icecrystal', 1560, 0.8, 70, { tint: 0x1e3a68 }),
  ],
  ambient: [{ type: 'glints', density: 1.1, tints: [0xffffff, 0xb3e5fc, 0xe1bee7], top: 360 }, { type: 'stars', density: 0.6, bottom: 300 }, { type: 'rays', alpha: 0.09, count: 3, from: 0.3, tint: 0xc8f4ff }],
  glows: [{ x: 1900, y: 520, scale: 3.4, color: 0x7ad8ff, alpha: 0.14, parallax: 0.5, pulse: 0.3, speed: 1.1 }],
  vignette: 0.22,
});
registerScenario('w12_fortress', 12, 'La Fortaleza Cósmica', 'bg_w12_fortress', GROUND, {
  clouds: false,
  backdrop: { color: 0x0e1238, alpha: 0.38 },
  horizon: { color: 0x5a5ac8, alpha: 0.4, h: 110 },
  layers: [
    sil('prop_watchtower', 1210, 1.1, 0x262a66),
    sil('prop_gears', 2040, 0.9, 0x262a66, { flipX: true }),
    float('prop_floatrock', 1640, 230, 0.5, 0x34388a),
    near('prop_column', 640, 0.4, { tint: 0x98a0e0 }),
    near('prop_antenna', 2350, 0.32, { tint: 0x98a0e0, flipX: true }),
    front('prop_column', 2310, 0.9, 80, { tint: 0x161a44 }),
  ],
  ambient: [STARS, { type: 'fog', alpha: 0.14, tint: 0x9aa8ff }, { type: 'embers', density: 0.5, tints: [0x7dd8ff, 0xffe082, 0xb388ff] }],
  glows: [
    { x: 1100, y: 520, scale: 3.2, color: 0x7dd8ff, alpha: 0.14, parallax: 0.5, pulse: 0.3, speed: 1.3 },
    { x: 2000, y: 540, scale: 3, color: 0xffd54f, alpha: 0.12, parallax: 0.5, pulse: 0.3, speed: 1 },
  ],
  vignette: 0.28,
});
registerScenario('w12_core', 12, 'El Núcleo Galáctico', 'bg_w12_core', GROUND, {
  clouds: false,
  backdrop: { color: 0x180a38, alpha: 0.34 },
  horizon: { color: 0xa85ad8, alpha: 0.38, h: 110 },
  layers: [
    float('prop_floatrock', 1150, 300, 0.7, 0x3a2468, { bob: { amp: 14, speed: 0.5 } }),
    float('obj_planet', 2090, 220, 0.5, 0x7a4ab8, { flipX: true, bob: { amp: 9, speed: 0.4 } }),
    near('prop_lavarock', 650, 0.34, { tint: 0xa88ad8 }),
    near('prop_icecrystal', 2360, 0.3, { tint: 0xd8a8ff, flipX: true }),
    front('prop_floatrock', 2310, 0.6, 60, { tint: 0x221440 }),
  ],
  ambient: [STARS, DUST, { type: 'aurora', alpha: 0.26, tints: [0xb388ff, 0x6bd6ff, 0xff8ad8] }],
  glows: [{ x: 1500, y: 300, scale: 7, color: 0xb388ff, alpha: 0.13, parallax: 0.4, pulse: 0.3, speed: 0.8 }],
  vignette: 0.3,
});
registerScenario('w12_throne', 12, 'El Trono del Universo', 'bg_w12_throne', GROUND, {
  clouds: false,
  backdrop: { color: 0x1a1440, alpha: 0.3 },
  horizon: { color: 0xd8b85a, alpha: 0.34, h: 110 },
  layers: [
    sil('prop_column', 1200, 1.1, 0x3a306a),
    sil('prop_arch', 2040, 1.1, 0x3a306a, { flipX: true }),
    float('obj_planet', 1640, 200, 0.45, 0x8a78c8),
    near('prop_column', 640, 0.4, { tint: 0xd8c898 }),
    near('prop_column', 2360, 0.36, { tint: 0xd8c898, flipX: true }),
    front('prop_arch', 2330, 0.9, 90, { tint: 0x221a48 }),
  ],
  ambient: [STARS, { type: 'glints', density: 0.9, tints: [0xffe082, 0xffffff, 0xffd54f], top: 340 }, { type: 'rays', alpha: 0.1, count: 4, from: 0.45, tint: 0xffe8a8 }],
  glows: [{ x: 1500, y: 280, scale: 7, color: 0xffd54f, alpha: 0.11, parallax: 0.4, pulse: 0.3, speed: 0.7 }],
  vignette: 0.28,
});
// el Trono durante el combate con Astrion: el cielo se oscurece y se llena de estrellas
registerScenario('w12_astrion', 12, 'El Trono de Astrion', 'bg_w12_throne', GROUND, {
  variant: true,
  clouds: false,
  backdrop: { color: 0x8a86d8, alpha: 0.6, blend: 'multiply' },
  horizon: { color: 0x5a4ab8, alpha: 0.46, h: 120 },
  layers: [sil('prop_column', 1200, 1.1, 0x2a2258), float('obj_planet', 1250, 200, 0.5, 0x5a58a8), near('prop_column', 640, 0.4, { tint: 0xa8a0d8 }), front('prop_arch', 2330, 0.9, 90, { tint: 0x181238 })],
  ambient: [{ type: 'stars', density: 1.3, bottom: 420 }, { type: 'embers', density: 0.8, tints: [0xffe082, 0x7dd8ff, 0xffffff] }],
  glows: [{ x: 1900, y: 320, scale: 8, color: 0x7dd8ff, alpha: 0.15, parallax: 0.5, pulse: 0.35, speed: 1.1 }],
  vignette: 0.34,
});
// la última fase: Astrion se convierte en luz y el universo entero se enciende con él
registerScenario('w12_final', 12, 'La luz de las estrellas', 'bg_w12_core', GROUND, {
  variant: true,
  clouds: false,
  backdrop: { color: 0xffe8b0, alpha: 0.2 },
  horizon: { color: 0xffd880, alpha: 0.44, h: 130 },
  layers: [float('obj_planet', 1180, 230, 0.5, 0xb89ae8), float('prop_floatrock', 2120, 300, 0.5, 0x5a3a98, { flipX: true }), front('prop_floatrock', 2320, 0.6, 60, { tint: 0x2a1a50 })],
  ambient: [{ type: 'stars', density: 1.4, bottom: 440 }, { type: 'glints', density: 1.4, tints: [0xffffff, 0xffe082, 0xffd54f], top: 420 }, { type: 'rays', alpha: 0.16, count: 5, from: 0.6, tint: 0xfff0c0 }, { type: 'aurora', alpha: 0.3, tints: [0xffe082, 0x7dd8ff, 0xffffff] }],
  glows: [{ x: 1900, y: 300, scale: 9, color: 0xffe082, alpha: 0.2, parallax: 0.5, pulse: 0.4, speed: 1.4 }],
  vignette: 0.3,
});

// ---------------------------------------------------------------------------
// Ayudas del mundo 12 (las usa también data/levels/ascended/world12.js)
// ---------------------------------------------------------------------------
/** GRAVEDAD PLANETARIA (mecánica w12Planets): planet(x, y, {r: campo, pull, size}) */
export const planet = (x, y, o = {}) => ({ x, y, ...o });
export const PLANETS = (planets, o = {}) => ({ type: 'w12Planets', planets, ...o });
/** AGUJERO NEGRO (w12BlackHoles): hole(x, y, vx, vy) escupe al pájaro con esa velocidad (px por paso) */
export const hole = (x, y, sx = 5, sy = -15, o = {}) => ({ x, y, spit: { x: sx, y: sy }, ...o });
export const HOLES = (holes, o = {}) => ({ type: 'w12BlackHoles', holes, ...o });
/** METEORITOS (w12Meteors): METEORS({every, first, spots: [x…], count}) */
export const METEORS = (o = {}) => ({ type: 'w12Meteors', ...o });
/** ESCUDO ENERGÉTICO (w12Shields): swall(x, y1, y2, tagDelGenerador, rebotes) + su generador shieldGen(x, base, tag) */
export const swall = (x, y1, y2, gen = 'w12_gen', hits = 3) => ({ x, y1, y2, gen, hits });
export const SHIELDS = (walls, o = {}) => ({ type: 'w12Shields', walls, ...o });
export const shieldGen = (x, base, tag = 'w12_gen') => ({ m: 'metal', x, y: base - 27, w: 54, h: 54, hp: 26, texture: 'obj_shieldgen4', tag });
/** PLATAFORMA ORBITAL (w12Orbit): gira alrededor de (cx, cy) con semiejes rx, ry; phase 0…1 = dónde empieza */
export const orbitPlat = (cx, cy, rx, ry, phase = 0, o = {}) => {
  const a = phase * Math.PI * 2;
  const w = o.w ?? 170;
  return { m: 'metal', x: Math.round(cx + rx * Math.cos(a)), y: Math.round(cy + ry * Math.sin(a)), w, h: 30, static: true, invulnerable: true, texture: 'obj_orbitplat', tag: o.tag || 'w12_orbit', orbit: { cx, cy, rx, ry, phase, dir: o.dir ?? 1 } };
};
export const ORBIT = (o = {}) => ({ type: 'w12Orbit', ...o });
/** IMÁN (w12Magnets): pol 1 = rojo, atrae · −1 = azul, repele */
export const magnet = (x, y, pol = 1, o = {}) => ({ m: 'metal', x, y, w: 70, h: 74, static: true, invulnerable: true, texture: 'obj_magnet', tag: 'w12_magnet', pol, ...o });
export const MAGNETS = (o = {}) => ({ type: 'w12Magnets', ...o });
/** Losa estática indestructible (murallas y techos) */
export const slab = (x, y, w, h, o = {}) => ({ m: 'metal', x, y, w, h, static: true, invulnerable: true, tag: 'w12_slab', ...o });
/** MURALLA indestructible de n sillares (60 × 90) desde el suelo */
export const rampart = (x, n, base = G) => Array.from({ length: n }, (_, i) => slab(x, base - 45 - i * 90, 60, 90));
/** CAZADOR GALÁCTICO en (x, y) que esquiva saltando a `spots` = [[x, y]…] */
export const hunter = (x, y, spots, extra = null) => ({ type: 'galhunter', x, y, behavior: { id: 'w12Hunter', spots }, ...(extra || {}) });
/** DEVORADOR DE ESTRELLAS flotando en (x, y) */
export const eater = (x, y, extra = null) => ({ type: 'stareater', x, y, ...(extra || {}) });
/** GUARDIÁN CÓSMICO apoyado en `base` que empieza con el escudo 'front' o 'top' */
export const cguard = (x, base, start = 'front', extra = null) => foe('cosmicguard', x, base, { behavior: { id: 'w12Guard', start }, ...(extra || {}) });

const L = (o) => ({ kind: 'normal', ground: GROUND, tables: ALL, blocks: [], enemies: [], ...o });

// ---------------------------------------------------------------------------
// 12-1: La ciudad de las estrellas. Bienvenida: tres edificios y el SOLDADO ESTELAR. Los dos de la fortaleza están
// en formación (mitad de daño); el de la torre de la izquierda y el del fondo están solos.
// ---------------------------------------------------------------------------
const l1 = fin(
  compose(
    L({
      id: '12-1',
      name: 'La ciudad de las estrellas',
      archetype: 'ciudad-estelar-tres-edificios',
      bg: 'bg_w12_city',
      birds: ['red', 'blue', 'yellow', 'black', 'red', 'gravity'],
      objective: { type: 'enemies', text: '¡Bienvenido al Universo Legendario! Los soldados estelares que están juntos se protegen: mira el hilo de estrellas que los une.' },
    }),
    tower('stone', 1300, 2, { enemies: ['starsoldier', 'basic'] }),
    fortress('metal', 1700, { cols: 3, floors: 2, cell: 120, mats: ['metal', 'glass'], enemies: [['starsoldier', 'starsoldier', null], ['helmet', 'bucket']] }),
    tower('glass', 2090, 2, { mats: ['stone', 'glass'], enemies: ['starsoldier', null], roof: 'bucket' }),
  ),
);

// ---------------------------------------------------------------------------
// 12-2: El planeta vecino. Una MURALLA de metal tapa el tiro directo y un PLANETA flota sobre ella: su gravedad curva
// el vuelo y deja caer al pájaro justo detrás (la línea de puntos se dobla).
// ---------------------------------------------------------------------------
const l2 = (() => {
  const p = platform(1960, 470, 230);
  return fin(
    compose(
      L({
        id: '12-2',
        name: 'El planeta vecino',
        archetype: 'muralla-y-gravedad-planetaria',
        bg: 'bg_w12_city',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'La muralla tapa el tiro… pero el planeta atrae a tu pájaro. Pasa cerca de él y mira cómo se dobla la línea de puntos.' },
        mechanics: [PLANETS([planet(1510, 250, { r: 290, pull: 1.6 })])],
        blocks: rampart(1360, 4),
        enemies: [foe('starsoldier', 1900, p.top), foe('starsoldier', 2020, p.top), foe('basic', 1960, G)],
      }),
      p,
      fortress('wood', 1640, { cols: 2, floors: 1, cell: 120, enemies: [['bucket', 'starsoldier']] }),
      tower('stone', 2140, 1, { enemies: ['helmet'], roof: 'basic' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 12-3: Tres en órbita. PLATAFORMAS ORBITALES: tres discos giran alrededor de un centro y avanzan un paso tras cada
// disparo (la silueta enseña dónde estarán). Se presenta el CAZADOR GALÁCTICO, que esquiva al primer pájaro.
// ---------------------------------------------------------------------------
const l3 = (() => {
  const C = [1680, 420, 290, 150];
  const a = orbitPlat(...C, 0);
  const b = orbitPlat(...C, 1 / 3);
  const c = orbitPlat(...C, 2 / 3);
  return fin(
    compose(
      L({
        id: '12-3',
        name: 'Tres en órbita',
        archetype: 'plataformas-orbitales-por-turnos',
        bg: 'bg_w12_city',
        birds: ['red', 'yellow', 'blue', 'red', 'yellow', 'black', 'red'],
        objective: { type: 'enemies', text: 'Las plataformas avanzan por su órbita después de cada disparo. Y ojo con el cazador: esquiva una vez… y luego tiene que recargar.' },
        mechanics: [ORBIT({ steps: 6 })],
        blocks: [a, b, c],
        enemies: [foe('starsoldier', a.x, a.y - 15), foe('bucket', b.x, b.y - 15), foe('helmet', c.x, c.y - 15), hunter(1250, 360, [[1250, 520]])],
      }),
      hut('wood', 1240, { enemy: 'basic' }),
      tower('stone', 2140, 1, { enemies: ['starsoldier'], roof: 'basic' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 12-4: El sabio de cristal. Torres de cristal y el ALIENÍGENA ANCESTRAL: cada dos turnos levanta a un compañero por
// los aires. Si lo golpeas (o aciertas a la primera), lo que levitaba se estrella.
// ---------------------------------------------------------------------------
const l4 = fin(
  compose(
    L({
      id: '12-4',
      name: 'El sabio de cristal',
      archetype: 'torres-de-cristal-y-telequinesis',
      bg: 'bg_w12_crystal',
      birds: ['red', 'yellow', 'blue', 'red', 'ice', 'yellow', 'red'],
      objective: { type: 'enemies', text: 'El alienígena levanta a sus amigos con la mente. Distráelo con un golpe o con un acierto a la primera… ¡y se le caerán!' },
      enemies: [foe('helmet', 1500, G), foe('ancientalien', 1620, G), foe('bucket', 1740, G), foe('ancientalien', 2140, G)],
    }),
    tower('glass', 1300, 2, { mats: ['stone', 'glass'], enemies: ['bucket', 'starsoldier'] }),
    fortress('glass', 1950, { cols: 2, floors: 2, cell: 120, mats: ['stone', 'glass'], enemies: [['starsoldier', 'helmet'], ['basic']] }),
  ),
);

// ---------------------------------------------------------------------------
// 12-5 (ESPECIAL): La tabla del 12. SOLO la tabla del 12. Una COMPUERTA que se abre con el tercer acierto y, detrás,
// el ROBOT COLOSAL: cada acierto le afloja un tornillo y con tres queda sobrecargado. Aquí mandan las multiplicaciones.
// ---------------------------------------------------------------------------
const l5 = (() => {
  const door = gate('stone', 1400, G, 240, { w: 26, tag: 'compuerta-estelar', trigger: 'correct:3', lever: { x: 1180, y: G - 40 } });
  return fin(
    compose(
      L({
        id: '12-5',
        name: 'La tabla del 12',
        kind: 'special',
        archetype: 'una-tabla-compuerta-y-robot',
        bg: 'bg_w12_crystal',
        tables: [12],
        math: { hidden: 0 },
        birds: ['red', 'yellow', 'black', 'red', 'blue', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'ESPECIAL: solo la TABLA DEL 12. El tercer acierto abre la compuerta… y cada acierto afloja un tornillo del robot colosal.' },
        enemies: [foe('basic', 1290, G), foe('colossusbot', 1580, G)],
      }),
      door,
      fortress('metal', 1900, { cols: 2, floors: 2, cell: 130, h: 104, mats: ['metal', 'glass'], enemies: [['starsoldier', 'bucket'], ['helmet']] }),
      wall('glass', 2160, 1, 2),
    ),
    { extra: 6000 },
  );
})();

// ---------------------------------------------------------------------------
// 12-6: Lluvia sobre el cristal. METEORITOS: cada dos turnos cae uno donde marca el anillo. La fortaleza es de piedra
// maciza: los meteoritos ayudan a abrirla, y un acierto a la primera los desvía contra los enemigos.
// ---------------------------------------------------------------------------
const l6 = fin(
  compose(
    L({
      id: '12-6',
      name: 'Lluvia sobre el cristal',
      archetype: 'fortaleza-de-piedra-bajo-meteoritos',
      bg: 'bg_w12_crystal',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'red'],
      objective: { type: 'enemies', text: 'Cada dos turnos cae un meteorito donde marca el anillo. Acierta a la primera y lo desviarás contra los enemigos.' },
      mechanics: [METEORS({ every: 2, spots: [1700, 1420, 1975] })],
    }),
    tower('stone', 1420, 2, { enemies: ['basic', null], roof: 'bucket' }),
    fortress('stone', 1700, { cols: 3, floors: 2, cell: 120, enemies: [['starsoldier', 'helmet', 'starsoldier'], ['bucket', 'basic']] }),
    tower('glass', 1975, 2, { mats: ['stone', 'glass'], enemies: ['helmet', 'ancientalien'] }),
  ),
);

// ---------------------------------------------------------------------------
// 12-7: La muralla de luz. Un ESCUDO ENERGÉTICO cierra el paso: su generador está delante, sobre un pedestal. Detrás
// espera el GUARDIÁN CÓSMICO: uno empieza con el escudo al frente y el otro, en lo alto de la torre, con el escudo arriba.
// ---------------------------------------------------------------------------
const l7 = (() => {
  const ped = stack('stone', 1200, G, 2);
  const tw = tower('wood', 2130, 2, { mats: ['stone', 'wood'], enemies: ['helmet', null] });
  return fin(
    compose(
      L({
        id: '12-7',
        name: 'La muralla de luz',
        archetype: 'escudo-energetico-y-guardianes',
        bg: 'bg_w12_fortress',
        birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
        objective: { type: 'enemies', text: 'Rompe el generador (el aro rojo y azul) para apagar la muralla de luz. Y fíjate hacia dónde mira el escudo de cada guardián.' },
        mechanics: [SHIELDS([swall(1340, 330, G, 'w12_gen', 3)])],
        blocks: [...ped.blocks, shieldGen(1200, ped.top)],
        enemies: [cguard(1600, G, 'front'), cguard(2130, tw.top, 'top')],
      }),
      fortress('stone', 1790, { cols: 2, floors: 2, cell: 125, mats: ['stone', 'wood'], enemies: [['starsoldier', 'starsoldier'], ['bucket']] }),
      tw,
    ),
  );
})();

// ---------------------------------------------------------------------------
// 12-8: El gran imán. Una fortaleza entera de METAL bajo un imán rojo: el imán atrae a tu pájaro y, si lo toca, un
// pulso arranca hacia arriba todas las vigas (y a los soldados, que llevan armadura de metal).
// ---------------------------------------------------------------------------
const l8 = fin(
  compose(
    L({
      id: '12-8',
      name: 'El gran imán',
      archetype: 'fortaleza-de-metal-bajo-un-iman',
      bg: 'bg_w12_fortress',
      birds: ['red', 'yellow', 'electric', 'red', 'black', 'blue', 'red'],
      objective: { type: 'enemies', text: 'Toda la fortaleza es de metal. Haz que tu pájaro TOQUE el imán rojo: su pulso arrancará las vigas de su sitio.' },
      mechanics: [MAGNETS({ radius: 310 })],
      blocks: [magnet(1750, 300, 1)],
    }),
    tower('glass', 1300, 2, { enemies: ['bucket', 'basic'] }),
    fortress('metal', 1750, { cols: 3, floors: 2, cell: 124, enemies: [['starsoldier', 'helmet', 'starsoldier'], ['bucket', 'cosmicguard']] }),
    hut('metal', 2130, { enemy: 'starsoldier' }),
  ),
);

// ---------------------------------------------------------------------------
// 12-9 (ESPECIAL): Asalto en tres órbitas. Tres oleadas, cada una en un lugar distinto (la Fortaleza, el Núcleo y el
// Trono) y con pájaros de refuerzo.
// ---------------------------------------------------------------------------
const l9 = (() => {
  const p2 = platform(1720, 500, 260);
  const w2 = phase(
    'El núcleo galáctico',
    fortress('glass', 1420, { cols: 2, floors: 1, cell: 120, enemies: [['bucket', 'starsoldier']] }),
    p2,
    { blocks: [], enemies: [eater(1720, 300), foe('ancientalien', 1660, p2.top), foe('helmet', 1790, p2.top), foe('basic', 2050, G), foe('starsoldier', 2140, G)] },
    { birds: ['red', 'yellow', 'ice', 'blue'], scenery: 'w12_core' },
  );
  const w3 = phase(
    'El trono del universo',
    tower('stone', 1320, 2, { enemies: ['starsoldier', null], roof: 'bucket' }),
    fortress('metal', 1800, { cols: 2, floors: 2, cell: 130, h: 104, mats: ['metal', 'glass'], enemies: [[null, 'starsoldier'], ['cosmicguard']] }),
    { blocks: [], enemies: [foe('colossusbot', 1540, G), hunter(2040, 380, [[2040, 560]])] },
    { birds: ['black', 'red', 'yellow', 'meteor', 'red'], scenery: 'w12_throne' },
  );
  return fin(
    compose(
      L({
        id: '12-9',
        name: 'Asalto en tres órbitas',
        kind: 'special',
        archetype: 'tres-oleadas-tres-lugares',
        bg: 'bg_w12_fortress',
        birds: ['red', 'yellow', 'blue', 'red', 'black'],
        objective: { type: 'enemies', text: 'ESPECIAL: tres oleadas, cada una en un lugar distinto del universo. Con cada oleada llegan pájaros de refuerzo.' },
        phases: [w2, w3],
      }),
      tower('wood', 1380, 2, { enemies: ['starsoldier', 'basic'] }),
      hut('wood', 1690, { enemy: 'cosmicguard' }),
      tower('glass', 2000, 1, { enemies: ['starsoldier'], roof: 'basic' }),
    ),
    { extra: 8000 },
  );
})();

// ---------------------------------------------------------------------------
// 12-10: El devorador. Una muralla altísima y, delante, un AGUJERO NEGRO: se traga al pájaro y lo escupe por encima
// de la muralla (la línea de puntos lo enseña). Se presenta el DEVORADOR DE ESTRELLAS, que crece si no lo golpeas.
// ---------------------------------------------------------------------------
const l10 = fin(
  compose(
    L({
      id: '12-10',
      name: 'El devorador',
      archetype: 'muralla-y-catapulta-de-agujero-negro',
      bg: 'bg_w12_core',
      birds: ['red', 'yellow', 'blue', 'red', 'black', 'yellow', 'red'],
      objective: { type: 'enemies', text: 'El agujero negro se traga a tu pájaro… ¡y lo escupe por encima de la muralla! Y no dejes que el devorador coma estrellas: dale pronto.' },
      mechanics: [HOLES([hole(1000, 430, 9, -13)])],
      blocks: rampart(1390, 5),
      enemies: [eater(1640, 400), foe('basic', 1560, G), foe('bucket', 1680, G)],
    }),
    fortress('stone', 1920, { cols: 2, floors: 2, cell: 120, mats: ['stone', 'wood'], enemies: [['starsoldier', 'bucket'], ['helmet']] }),
    wall('wood', 2160, 1, 2),
  ),
);

// ---------------------------------------------------------------------------
// 12-11: Danza de planetas. Dos planetas y un agujero negro: tres maneras de curvar el tiro. Una torre alta, un
// fortín y el primer ÉLITE del mundo (un guardián cósmico de élite).
// ---------------------------------------------------------------------------
const l11 = fin(
  compose(
    L({
      id: '12-11',
      name: 'Danza de planetas',
      archetype: 'dos-planetas-agujero-y-torre-alta',
      bg: 'bg_w12_core',
      math: { hidden: 0.3 },
      birds: ['red', 'yellow', 'blue', 'gravity', 'red', 'black', 'yellow', 'red'],
      objective: { type: 'enemies', text: 'Dos planetas y un agujero negro: tres maneras de curvar el tiro. Prueba ángulos distintos y mira la línea de puntos.' },
      mechanics: [PLANETS([planet(1180, 290, { r: 250, pull: 1.4 }), planet(1830, 210, { r: 260, pull: 1.6, size: 46 })]), HOLES([hole(1500, 150, 6, 12, { r: 220, pull: 1.8 })], { hint: 'Este agujero negro escupe HACIA ABAJO: mete el pájaro dentro y caerá como un rayo sobre la torre' })],
      enemies: [cguard(1300, G, 'front', { variant: 'elite' }), foe('ancientalien', 2130, G)],
    }),
    tallTower('wood', 1560, 4, { enemies: [null, 'starsoldier', null, 'bucket'], roof: 'helmet' }),
    fortress('stone', 1920, { cols: 2, floors: 1, cell: 120, enemies: [['starsoldier', 'starsoldier']] }),
  ),
);

// ---------------------------------------------------------------------------
// 12-12: El corazón de la galaxia. Dos plataformas orbitan SIN PARAR alrededor de un devorador de estrellas; debajo,
// un búnker de metal con un robot colosal. Hay que apuntar un poco por delante.
// ---------------------------------------------------------------------------
const l12 = (() => {
  const C = [1700, 360, 290, 130];
  const a = orbitPlat(...C, 0);
  const b = orbitPlat(...C, 0.5);
  return fin(
    compose(
      L({
        id: '12-12',
        name: 'El corazón de la galaxia',
        archetype: 'orbitas-continuas-devorador-y-bunker',
        bg: 'bg_w12_core',
        math: { hidden: 0.3 },
        birds: ['red', 'yellow', 'blue', 'black', 'red', 'meteor', 'yellow', 'black', 'red'],
        objective: { type: 'enemies', text: 'Estas plataformas giran sin parar alrededor del devorador. Apunta un poco por delante… y recuerda: los aciertos aflojan al robot.' },
        mechanics: [ORBIT({ mode: 'spin', period: 32000 })],
        blocks: [a, b],
        enemies: [eater(1700, 360), cguard(a.x, a.y - 15, 'front'), foe('starsoldier', b.x, b.y - 15)],
      }),
      tower('stone', 1260, 2, { enemies: ['bucket', null] }),
      fortress('metal', 1700, { cols: 3, floors: 1, cell: 130, h: 104, enemies: [['starsoldier', 'colossusbot', 'starsoldier']] }),
      tower('glass', 2140, 1, { enemies: ['helmet'] }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 12-13: La antesala del trono. De todo: una muralla de luz con su generador, una fortaleza de metal bajo un imán,
// meteoritos cada tres turnos y un robot colosal de élite guardando la puerta.
// ---------------------------------------------------------------------------
const l13 = (() => {
  const ped = stack('stone', 1190, G, 2);
  return fin(
    compose(
      L({
        id: '12-13',
        name: 'La antesala del trono',
        archetype: 'gran-fortaleza-del-universo',
        bg: 'bg_w12_throne',
        math: { hidden: 0.3 },
        birds: ['red', 'yellow', 'black', 'blue', 'red', 'electric', 'black', 'red'],
        objective: { type: 'enemies', text: 'La guardia entera de Astrion. Usa lo que has aprendido: el generador, el imán, los meteoritos… ¡y tus aciertos contra el robot!' },
        mechanics: [SHIELDS([swall(1320, 380, G, 'w12_gen', 3)]), MAGNETS({ radius: 300 }), METEORS({ every: 3, spots: [1990, 1660, 1470] })],
        blocks: [...ped.blocks, shieldGen(1190, ped.top), magnet(1660, 290, 1)],
        enemies: [foe('colossusbot', 1470, G, { variant: 'elite' }), foe('ancientalien', 2130, G)],
      }),
      fortress('metal', 1660, { cols: 2, floors: 2, cell: 124, enemies: [['starsoldier', 'starsoldier'], ['bucket']] }),
      tower('stone', 1990, 2, { enemies: ['cosmicguard', null], roof: 'helmet' }),
    ),
  );
})();

// ---------------------------------------------------------------------------
// 12-14 (DESAFÍO): La prueba de las estrellas. Cinco pájaros contados: un agujero negro que hace de catapulta, dos
// plataformas orbitales, un escudo de dos rebotes y un guardián cósmico LEGENDARIO (dos aciertos seguidos tiran su escudo).
// ---------------------------------------------------------------------------
const l14 = (() => {
  const C = [1640, 400, 200, 110];
  const a = orbitPlat(...C, 0.25, { w: 160 });
  const b = orbitPlat(...C, 0.75, { w: 160 });
  const ped = wall('stone', 1210, 1, 2);
  return fin(
    compose(
      L({
        id: '12-14',
        name: 'La prueba de las estrellas',
        kind: 'challenge',
        archetype: 'desafio-cinco-pajaros',
        bg: 'bg_w12_throne',
        math: { hidden: 0.35 },
        birds: ['yellow', 'black', 'blue', 'meteor', 'red'],
        objective: { type: 'enemies', text: 'DESAFÍO: solo cinco pájaros. Agujero negro, plataformas orbitales, un escudo… ¡y dos aciertos seguidos contra el guardián legendario!' },
        mechanics: [HOLES([hole(960, 300, 10, -9, { r: 230, pull: 1.9 })]), ORBIT({ steps: 4 }), SHIELDS([swall(1340, 470, G, 'w12_gen', 2)])],
        blocks: [a, b, shieldGen(1210, ped.top)],
        enemies: [foe('starsoldier', a.x, a.y - 15), foe('bucket', b.x, b.y - 15), cguard(2120, G, 'front', { variant: 'legendary' })],
      }),
      ped,
      fortress('glass', 1820, { cols: 2, floors: 1, cell: 120, mats: ['glass'], enemies: [['starsoldier', 'helmet']] }),
    ),
    { spare: 1 },
  );
})();

// ---------------------------------------------------------------------------
// 12-15 (JEFE FINAL): Astrion, el Dios de las Estrellas. Cuatro fases (entities/bosses/v4/astrion.js).
// La mitad derecha queda despejada para él (en la última fase vuela entre tres sitios del cielo). A la izquierda, un
// puesto de guardia de metal y una torre: lo que rompen sus estrellas fugaces.
// ---------------------------------------------------------------------------
const l15 = compose(
  L({
    id: '12-15',
    name: 'Astrion, el Dios de las Estrellas',
    kind: 'boss',
    archetype: 'jefe-final-cuatro-fases',
    scenery: 'w12_astrion',
    math: { hidden: 0.3 },
    birds: ['red', 'yellow', 'blue', 'black', 'red', 'meteor', 'yellow', 'ice', 'red'],
    objective: { type: 'boss', text: 'JEFE FINAL: Astrion, el Dios de las Estrellas. Rompe sus estrellas, esquiva sus meteoritos y usa su agujero negro. ¡Cada acierto es un golpe matemático!' },
    boss: true,
    starThresholds: [45000, 76000, 100000],
    enemies: [{ type: 'boss', bossType: 'astrion', x: 1960, y: G - 101 }],
  }),
  tower('stone', 1200, 1, { enemies: ['starsoldier'], roof: 'basic' }),
  fortress('metal', 1440, { cols: 2, floors: 1, cell: 112, mats: ['metal'], enemies: [['bucket', 'starsoldier']] }),
);

export default [l1, l2, l3, l4, l5, l6, l7, l8, l9, l10, l11, l12, l13, l14, l15];
