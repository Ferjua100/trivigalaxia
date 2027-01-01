// Índice de NIVELES SECRETOS (3.0). Viven FUERA de LEVELS_BY_WORLD: no cambian el número de niveles de
// un mundo, ni getNextLevel, ni las estrellas necesarias para avanzar. Se juegan con
//   scene.start('Game', { secretId: '1-S1' })     (mode 'secret'; el progreso va a save.secretLevels)
// Archivo de la fundación: los diseñadores solo editan worldN.js.
import world1 from './world1.js';
import world2 from './world2.js';
import world3 from './world3.js';
import world4 from './world4.js';
import world5 from './world5.js';
import world6 from './world6.js';
import world7 from './world7.js';
import world8 from './world8.js';

export const SECRET_BY_WORLD = { 1: world1, 2: world2, 3: world3, 4: world4, 5: world5, 6: world6, 7: world7, 8: world8 };

/** Lista plana de todos los niveles secretos (datos originales: no mutar) */
export const SECRET_LEVELS = Object.entries(SECRET_BY_WORLD).flatMap(([w, list]) => (list || []).map((l) => (l.world ? l : Object.assign(l, { world: Number(w) }))));

export const SECRET_TYPES = {
  hidden: { name: 'Nivel oculto', icon: 'icon_secret_level' },
  challenge: { name: 'Nivel de desafío', icon: 'icon_challenge' },
  treasure: { name: 'Nivel de tesoro', icon: 'icon_lv_treasure' },
  survival: { name: 'Nivel de supervivencia', icon: 'icon_lv_survival' },
  legendary: { name: 'Nivel legendario', icon: 'icon_lv_legendary' },
};

/** ¿Es un id de nivel secreto? ('3-S2') */
export function isSecretId(id) {
  return typeof id === 'string' && /^\d+-S\d+$/.test(id);
}

/** Dato ORIGINAL (sin copiar) o null */
export function secretDef(id) {
  return SECRET_LEVELS.find((l) => l.id === id) || null;
}

/** COPIA profunda jugable del nivel secreto o null */
export function getSecretLevel(id) {
  const lv = secretDef(id);
  return lv ? JSON.parse(JSON.stringify(lv)) : null;
}

export function secretLevelsOfWorld(worldId) {
  return SECRET_BY_WORLD[Number(worldId)] || [];
}

export default SECRET_LEVELS;
