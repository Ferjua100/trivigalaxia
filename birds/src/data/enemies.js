// Enemigos (gremlins morados). hp = vida; radius = radio físico en px; points al eliminarlos.
// vulnerability: multiplicador del daño recibido por impactos.
//
// EXPANSIÓN 2.0: los tipos nuevos viven en data/enemies/general.js, world7.js y world8.js (cada
// dueño en su archivo) y se fusionan aquí. Campos nuevos opcionales de un tipo:
//   behavior: 'id' | {id, ...params} | [ ... ]   comportamiento(s) de entities/behaviors (EXPANSION_SPEC)
//   ignoreGravity: true      cuerpo que no cae (voladores)
//   spawnAnim: 'appear'      animación de aparición (entities/EnemyAnims.js)
//   description: 'texto'     para la Colección;  world: n  mundo en que aparece
// La textura de un tipo nuevo (enemy_<tipo>) tiene SIEMPRE respaldo procedural (PlaceholderFactory.ensure).
import GENERAL from './enemies/general.js';
import WORLD7 from './enemies/world7.js';
import WORLD8 from './enemies/world8.js';
// 3.0: enemigos nuevos (v3a/v3b) y encuentros especiales
import V3A from './enemies/v3a.js';
import V3B from './enemies/v3b.js';
import ENCOUNTER_ENEMIES from './enemies/encounters.js';
// 4.0: un archivo por mundo de la segunda campaña + élites (docs/V4_SPEC.md §4-§5)
import V4W9 from './enemies/v4w9.js';
import V4W10 from './enemies/v4w10.js';
import V4W11 from './enemies/v4w11.js';
import V4W12 from './enemies/v4w12.js';
import V4ELITES from './enemies/v4elites.js';

const V1_ENEMIES = {
  basic: {
    name: 'Gremlin',
    hp: 16,
    texture: 'enemy_basic',
    hurtTexture: 'enemy_hurt',
    radius: 29,
    density: 0.002,
    points: 5000,
    vulnerability: 1,
  },
  bucket: {
    name: 'Gremlin con cubo',
    hp: 45,
    texture: 'enemy_bucket',
    hurtTexture: 'enemy_hurt',
    radius: 31,
    density: 0.0022,
    points: 6000,
    vulnerability: 0.9,
  },
  helmet: {
    name: 'Gremlin con casco',
    hp: 75,
    texture: 'enemy_helmet',
    hurtTexture: 'enemy_hurt',
    radius: 32,
    density: 0.0025,
    points: 7000,
    vulnerability: 0.85,
  },
  boss: {
    name: 'Rey Gremlin',
    hp: 400,
    texture: 'boss_king',
    hurtTexture: 'boss_king_hurt',
    radius: 66,
    density: 0.003,
    points: 25000,
    vulnerability: 0.6,
    questionsToDefeat: 5,
  },
};

// Los tipos 4.0 van ANTES que los anteriores en la fusión: no pueden redefinir un tipo ya publicado.
export const V4_ENEMIES = { ...V4W9, ...V4W10, ...V4W11, ...V4W12, ...V4ELITES };
export const ENEMIES = { ...V1_ENEMIES, ...V4_ENEMIES, ...GENERAL, ...WORLD7, ...WORLD8, ...V3A, ...V3B, ...ENCOUNTER_ENEMIES, ...V1_ENEMIES };

/** Tipos originales de la v1 (no se pueden redefinir desde los archivos de expansión) */
export const V1_ENEMY_TYPES = Object.keys(V1_ENEMIES);

export function getEnemy(type) {
  return ENEMIES[type] || ENEMIES.basic;
}

export default ENEMIES;
