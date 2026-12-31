// Constantes globales del juego (dimensiones, colores, fuentes, profundidades, física).

export const GAME_W = 1600;
export const GAME_H = 900;

// Mundo de juego (cámara con scroll horizontal)
export const WORLD_W = 2400;
export const WORLD_H = 900;
export const GROUND_Y = 800;

// Tirachinas
export const SLING_X = 260;
export const SLING_Y = 632; // punto de reposo del "bolsillo" de la goma
export const MAX_STRETCH = 140; // radio máximo de estiramiento (px)
export const GRAB_RADIUS = 230; // zona generosa para agarrar (pantallas táctiles)
export const LAUNCH_SPEED_MAX = 25.5; // velocidad máxima de salida (px por paso de física)

export const SAVE_KEY = 'multiplicaBirds.save.v1';

// Paleta (números para Phaser, strings para textos CSS)
export const COLORS = {
  sky: 0x4fc3f7,
  primary: 0xff8a00,
  primaryDark: 0xc25e00,
  ok: 0x2ecc71,
  okDark: 0x1e9e54,
  bad: 0xff5a5f,
  badDark: 0xc73a3f,
  enemy: 0x7e57c2,
  gold: 0xffc93c,
  goldDark: 0xd99a10,
  text: 0x2b2d42,
  panel: 0xfff6e5,
  border: 0x5d3a1a,
  white: 0xffffff,
  blue: 0x3a8ee6,
  blueDark: 0x2364b0,
  grey: 0x9aa0a6,
  greyDark: 0x6b7075,
};

export const HEX = {
  sky: '#4FC3F7',
  primary: '#FF8A00',
  ok: '#2ECC71',
  bad: '#FF5A5F',
  enemy: '#7E57C2',
  gold: '#FFC93C',
  text: '#2B2D42',
  panel: '#FFF6E5',
  border: '#5D3A1A',
  white: '#FFFFFF',
};

export const FONTS = {
  title: '"Fredoka", "Baloo 2", "Trebuchet MS", sans-serif',
  body: '"Baloo 2", "Fredoka", "Trebuchet MS", sans-serif',
};

// Profundidades de dibujo
export const DEPTHS = {
  bgFar: -100,
  bg: -90,
  clouds: -80,
  ground: -10,
  slingBack: 5,
  bandBack: 6,
  birdsWaiting: 7,
  blocks: 10,
  enemies: 12,
  bird: 14,
  bandFront: 16,
  slingFront: 17,
  fx: 30,
  floatText: 40,
  trajectory: 13,
  hud: 100,
  overlay: 200,
  modal: 300,
  toast: 400,
  transition: 1000,
};

// Parámetros de física y daño
export const PHYS = {
  gravityY: 1.0,
  fixedDelta: 1000 / 60,
  settleGraceMs: 1500, // sin daño los primeros 1,5 s (asentamiento inicial)
  minImpact: 1.1, // velocidad relativa mínima (px/paso) que produce daño
  damageScale: 2.0, // multiplicador global de daño
  bigImpactShake: 70, // daño a partir del cual tiembla la cámara
  quietSpeed: 0.18,
  quietAngular: 0.01,
  flightTimeoutMs: 8000,
};

export const SCENES = {
  BOOT: 'Boot',
  PRELOAD: 'Preload',
  MENU: 'Menu',
  WORLD_MAP: 'WorldMap',
  LEVEL_SELECT: 'LevelSelect',
  GAME: 'Game',
  VICTORY: 'Victory',
  DEFEAT: 'Defeat',
  COLLECTION: 'Collection',
  SHOP: 'Shop',
  ACHIEVEMENTS: 'Achievements',
  STATS: 'Stats',
  SETTINGS: 'Settings',
  TRAINING: 'Training',
  CHALLENGES: 'Challenges', // EXPANSIÓN 2.0
  DISCOVERY: 'Discovery', // 3.0: pantalla de descubrimiento de secretos
  // ---- 4.0 (docs/V4_SPEC.md §10) ----
  ALBUM: 'Album', //                 álbum (sustituirá a Collection)
  WARDROBE: 'Wardrobe', //           vestidor
  PROFILE: 'Profile', //             perfil
  ENDGAME_HUB: 'EndgameHub', //      mapa del endgame (mundos 9-12, guaridas, modos)
  TOWER: 'Tower', //                 Torre del Caos
  SURVIVAL: 'Survival', //           modo supervivencia
  CHEST_OPEN: 'ChestOpen', //        apertura de cofres
  LEGENDARY: 'LegendaryChallenges', // desafíos legendarios
};

/** Modos de partida de GameScene (los cuatro últimos son modos inyectables de core/Modes.js) */
export const GAME_MODES = {
  CAMPAIGN: 'campaign',
  TRAINING: 'training',
  FREE: 'free',
  CHALLENGE: 'challenge',
  SECRET: 'secret',
  ASCENDED: 'ascended',
  LAIR: 'lair',
  TOWER: 'tower',
  SURVIVAL: 'survival',
};

// Puntuación
export const SCORE = {
  enemy: 5000,
  block: { wood: 500, stone: 800, glass: 300, ice: 400, tnt: 600 },
  birdLeft: 10000,
  correct: 300,
  fastBonus: 200, // respuesta en menos de 3 s
  streakBonus: 100, // por cada nivel de racha
};
