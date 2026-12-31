// Índice de niveles por mundo. levelIndex es 0-based (nivel '1-1' → worldId 1, levelIndex 0).
// EXPANSIÓN 2.0: mundos 7 y 8 (pueden tener MÁS de 10 niveles), niveles de desafío y ayudas de esquema.
import world1 from './world1.js';
import world2 from './world2.js';
import world3 from './world3.js';
import world4 from './world4.js';
import world5 from './world5.js';
import world6 from './world6.js';
import world7 from './world7.js';
import world8 from './world8.js';
// 4.0: segunda campaña (mundos 9-12) y sus versiones ascendidas
import world9 from './world9.js';
import world10 from './world10.js';
import world11 from './world11.js';
import world12 from './world12.js';
import { ASCENDED_BY_WORLD, ascendedOverrides, applyAscended } from './ascended/index.js';
import { getChallengeLevel, CHALLENGE_LEVELS } from './challenges.js';
// 3.0: niveles secretos (fuera de LEVELS_BY_WORLD: no alteran la campaña)
import { SECRET_LEVELS, SECRET_BY_WORLD, SECRET_TYPES, isSecretId, secretDef, getSecretLevel, secretLevelsOfWorld } from './secret/index.js';

export const LEVELS_BY_WORLD = {
  1: world1,
  2: world2,
  3: world3,
  4: world4,
  5: world5,
  6: world6,
  7: world7,
  8: world8,
  // 4.0 — segunda campaña (campaign: 2 en data/worlds.js). Mismas reglas que cualquier mundo.
  9: world9,
  10: world10,
  11: world11,
  12: world12,
};

/** Último mundo de la campaña 1 y mundos de la campaña 2 */
export const CAMPAIGN1_LAST_WORLD = 8;
export const CAMPAIGN2_WORLDS = [9, 10, 11, 12];
/** ¿Pertenece el mundo a la segunda campaña (endgame)? */
export const isCampaign2 = (worldId) => Number(worldId) > CAMPAIGN1_LAST_WORLD;

/** Devuelve una COPIA profunda del nivel (la escena puede mutarla sin romper los datos) o null */
export function getLevel(worldId, index) {
  // 3.0: getLevel('1-S1') o getLevel('3-4') → por id (también secretos)
  if (typeof worldId === 'string' && worldId.includes('-')) return getLevelById(worldId);
  const list = LEVELS_BY_WORLD[Number(worldId)] || [];
  const lv = list[Number(index)];
  return lv ? JSON.parse(JSON.stringify(lv)) : null;
}

export function getLevelCount(worldId) {
  return (LEVELS_BY_WORLD[Number(worldId)] || []).length;
}

/** Siguiente nivel {worldId, levelIndex} o null si no hay más */
export function getNextLevel(worldId, index) {
  if (index + 1 < getLevelCount(worldId)) return { worldId: Number(worldId), levelIndex: index + 1 };
  // 4.0: el final de la campaña 1 (mundo 8) NO encadena con el mundo 9: la segunda campaña se abre desde el
  // mapa del endgame. Dentro de la campaña 2 los mundos sí se encadenan (9 → 10 → 11 → 12).
  if (Number(worldId) === CAMPAIGN1_LAST_WORLD) return null;
  if (getLevelCount(Number(worldId) + 1) > 0) return { worldId: Number(worldId) + 1, levelIndex: 0 };
  return null;
}

// ---------------------------------------------------------------------------
// 4.0: versiones ascendidas (data/levels/ascended)
// ---------------------------------------------------------------------------
/** ¿Tiene versión ascendida el nivel `index` del mundo? */
export function hasAscended(worldId, index) {
  return !!ascendedOverrides(worldId, (LEVELS_BY_WORLD[Number(worldId)] || [])[Number(index)]);
}

/** COPIA del nivel ascendido (base + cambios) o null si ese nivel no tiene versión ascendida */
export function getAscendedLevel(worldId, index) {
  const base = (LEVELS_BY_WORLD[Number(worldId)] || [])[Number(index)];
  const ov = ascendedOverrides(worldId, base);
  return ov ? applyAscended(base, ov) : null;
}

/** Índices de los niveles del mundo que tienen versión ascendida, en orden */
export function ascendedIndices(worldId) {
  return (LEVELS_BY_WORLD[Number(worldId)] || []).map((l, i) => (ascendedOverrides(worldId, l) ? i : -1)).filter((i) => i >= 0);
}

// ---------------------------------------------------------------------------
// EXPANSIÓN 2.0: ayudas de esquema
// ---------------------------------------------------------------------------

/** Tipo de nivel: 'normal' | 'special' | 'challenge' | 'boss' (los v1 con boss:true → 'boss') */
export function levelKind(level) {
  if (!level) return 'normal';
  if (level.kind) return level.kind;
  return level.boss ? 'boss' : 'normal';
}

/** ¿Es un nivel de jefe? (kind 'boss', boss:true o lleva un enemigo 'boss') */
export function isBossLevel(level) {
  return !!level && (levelKind(level) === 'boss' || !!level.boss || (level.enemies || []).some((e) => e.type === 'boss'));
}

/**
 * Niveles OPCIONALES (no bloquean la cadena de desbloqueo ni cuentan para completar el mundo):
 * level.optional === true, o niveles secretos (level.secret).
 */
export function isOptionalLevel(level) {
  return !!level && (level.optional === true || !!level.secret);
}

/** Índice del nivel que COMPLETA el mundo: el último no opcional (en la v1, el 10 = jefe final) */
export function getFinalLevelIndex(worldId) {
  const list = LEVELS_BY_WORLD[Number(worldId)] || [];
  for (let i = list.length - 1; i >= 0; i--) if (!isOptionalLevel(list[i])) return i;
  return list.length - 1;
}

/** Nivel anterior NO opcional (el que hay que superar para abrir `index`), o -1 */
export function previousRequiredIndex(worldId, index) {
  const list = LEVELS_BY_WORLD[Number(worldId)] || [];
  for (let i = index - 1; i >= 0; i--) if (!isOptionalLevel(list[i])) return i;
  return -1;
}

/**
 * Busca un nivel por id ('7-3') → {worldId, levelIndex} o null.
 * 3.0: un id secreto ('1-S1') devuelve {worldId, levelIndex: -1, secretId, secret: true}.
 */
export function findLevel(id) {
  if (isSecretId(id)) {
    const s = secretDef(id);
    return s ? { worldId: Number(s.world), levelIndex: -1, secretId: id, secret: true } : null;
  }
  for (const [w, list] of Object.entries(LEVELS_BY_WORLD)) {
    const i = list.findIndex((l) => l.id === id);
    if (i >= 0) return { worldId: Number(w), levelIndex: i };
  }
  return null;
}

export function getWorldIds() {
  return Object.keys(LEVELS_BY_WORLD)
    .map(Number)
    .sort((a, b) => a - b);
}

/** COPIA de un nivel por id, sea de campaña ('2-5') o secreto ('2-S1'); null si no existe */
export function getLevelById(id) {
  if (isSecretId(id)) return getSecretLevel(id);
  const f = findLevel(id);
  return f ? getLevel(f.worldId, f.levelIndex) : null;
}

/** Datos de inicio de la escena Game para un id cualquiera (campaña o secreto) */
export function launchDataFor(id) {
  const f = findLevel(id);
  if (!f) return null;
  return f.secret ? { worldId: f.worldId, levelIndex: 0, mode: 'secret', secretId: id } : { worldId: f.worldId, levelIndex: f.levelIndex, mode: 'campaign' };
}

export { getChallengeLevel, CHALLENGE_LEVELS };
export { ASCENDED_BY_WORLD };
export { SECRET_LEVELS, SECRET_BY_WORLD, SECRET_TYPES, isSecretId, secretDef, getSecretLevel, secretLevelsOfWorld };
export default LEVELS_BY_WORLD;
