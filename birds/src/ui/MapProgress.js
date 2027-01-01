// Consultas de progreso de campaña usadas por los menús (Menú, Mapa, Selección de nivel).
// Solo LEEN el guardado; nunca lo modifican.
//  - Un mundo se desbloquea al reunir sus `requiredStars` O al vencer al jefe final del mundo
//    anterior (así nadie se queda atascado) (o si ya tiene algún nivel superado).
//    Progression usa esta MISMA función para dar los pájaros de tipo 'world'.
//  - El nivel N de un mundo se desbloquea al superar el nivel N-1 (el primero, con el mundo).
import SaveManager from '../core/SaveManager.js';
import { WORLDS, getWorld } from '../data/worlds.js';
import { LEVELS_BY_WORLD, getLevelCount, getNextLevel, getFinalLevelIndex, previousRequiredIndex } from '../data/levels/index.js';
// EXPANSIÓN 2.0: mundos con cualquier número de niveles; niveles opcionales/secretos (level.optional,
// level.secret) no bloquean la cadena; un nivel secreto solo se abre al descubrir su secreto
// (save.collection.secrets[level.secret]). Para los niveles v1 todo funciona exactamente igual.

function levels() {
  return SaveManager.get().progress.levels || {};
}

function unlockAllFlag() {
  return !!SaveManager.get().progress.unlockAll;
}

export function levelId(worldId, levelIndex) {
  const lv = (LEVELS_BY_WORLD[Number(worldId)] || [])[levelIndex];
  return lv ? lv.id : `${worldId}-${levelIndex + 1}`;
}

export function levelProgress(worldId, levelIndex) {
  return levels()[levelId(worldId, levelIndex)] || null;
}

export function isLevelDone(worldId, levelIndex) {
  const p = levelProgress(worldId, levelIndex);
  return !!(p && p.done);
}

/** Estrellas conseguidas en un mundo (máximo 3 × nº de niveles) */
export function worldStars(worldId) {
  const list = LEVELS_BY_WORLD[Number(worldId)] || [];
  const lv = levels();
  return list.reduce((s, l) => s + Math.min(3, (lv[l.id] && lv[l.id].stars) || 0), 0);
}

export function worldMaxStars(worldId) {
  return getLevelCount(worldId) * 3;
}

export function worldDoneCount(worldId) {
  const list = LEVELS_BY_WORLD[Number(worldId)] || [];
  const lv = levels();
  return list.filter((l) => lv[l.id] && lv[l.id].done).length;
}

/** Mundo completado = su último nivel NO opcional (jefe final) superado */
export function isWorldComplete(worldId) {
  const n = getLevelCount(worldId);
  return n > 0 && isLevelDone(worldId, getFinalLevelIndex(worldId));
}

/** ¿Se ha descubierto el secreto que abre este nivel? (niveles sin secret → true) */
export function isSecretFound(worldId, levelIndex) {
  const lv = (LEVELS_BY_WORLD[Number(worldId)] || [])[levelIndex];
  if (!lv || !lv.secret) return true;
  const secrets = (SaveManager.get().collection || {}).secrets || {};
  return !!secrets[lv.secret];
}

export function isWorldUnlocked(worldId) {
  const w = getWorld(worldId);
  // 4.0: segunda campaña (mundos 9-12). El 9 se abre con el endgame (jefe final del mundo 8) y los demás al
  // completar el anterior. Las estrellas no cuentan aquí, y el «desbloquear todo» de la campaña 1 tampoco.
  if (w && w.campaign === 2) {
    const eg = SaveManager.get().endgame || {};
    if (eg.unlockAll) return true;
    if (worldDoneCount(w.id) > 0) return true;
    if (w.id === 9) return !!eg.unlocked || isWorldComplete(8);
    return isWorldComplete(w.requiresWorld || w.id - 1);
  }
  if (!w || w.id === 1 || unlockAllFlag()) return true;
  if (worldDoneCount(worldId) > 0) return true;
  if (isWorldComplete(w.id - 1)) return true; // jefe final del mundo anterior vencido
  return SaveManager.totalStars() >= (w.requiredStars || 0);
}

/** 4.0: pantalla de «mapa» de un mundo: el mapa de la campaña 1 o el mapa del endgame (mundos 9-12) */
export function mapSceneFor(worldId) {
  const w = getWorld(worldId);
  return w && w.campaign === 2 && w.id === Number(worldId) ? { scene: 'EndgameHub', data: { worldId: w.id } } : { scene: 'WorldMap', data: { worldId: Number(worldId) || 1 } };
}

export function isLevelUnlocked(worldId, levelIndex) {
  if (!isWorldUnlocked(worldId)) return false;
  if (Number(worldId) >= 9 ? !!(SaveManager.get().endgame || {}).unlockAll : unlockAllFlag()) return true;
  if (isLevelDone(worldId, levelIndex)) return true;
  if (!isSecretFound(worldId, levelIndex)) return false;
  if (levelIndex === 0) return true;
  const prev = previousRequiredIndex(worldId, levelIndex);
  return prev < 0 || isLevelDone(worldId, prev);
}

/** Mundo "actual" del jugador: el último desbloqueado que no está completo (o el último desbloqueado) */
export function currentWorldId() {
  let cur = 1;
  for (const w of WORLDS) {
    if (!isWorldUnlocked(w.id)) break;
    cur = w.id;
    if (!isWorldComplete(w.id)) break;
  }
  return cur;
}

/** Primer nivel desbloqueado y sin superar de un mundo (o el último) */
export function firstOpenLevel(worldId) {
  const n = getLevelCount(worldId);
  for (let i = 0; i < n; i++) if (isLevelUnlocked(worldId, i) && !isLevelDone(worldId, i)) return i;
  return Math.max(0, n - 1);
}

/** ¿Hay algo que continuar? (al menos un nivel jugado y superado) */
export function hasProgress() {
  return Object.values(levels()).some((l) => l && l.done);
}

/**
 * Nivel al que lleva "Continuar": el siguiente al último jugado si ya lo superó y está
 * desbloqueado; si no, el propio último jugado. null si no hay progreso.
 */
export function continueTarget() {
  if (!hasProgress()) return null;
  const lp = SaveManager.get().progress.lastPlayed || { worldId: 1, levelIndex: 0 };
  const w = Number(lp.worldId) || 1;
  const i = Number(lp.levelIndex) || 0;
  if (isLevelDone(w, i)) {
    const nx = getNextLevel(w, i);
    if (nx && isLevelUnlocked(nx.worldId, nx.levelIndex)) return nx;
  }
  return { worldId: w, levelIndex: i };
}

/** Experiencia necesaria para pasar del nivel `level` al siguiente (curva suave) */
export function xpForLevel(level) {
  return 100 + (Math.max(1, level) - 1) * 50;
}

// ---------------------------------------------------------------------------
// MAPA 3.0 (agente "map"): estados de mundos, puntos secretos y atajos. Solo LEEN el guardado, salvo
// markMapSeen (cola de animaciones de descubrimiento del mapa: save.exploration.mapSeen).
// ---------------------------------------------------------------------------
import { SECRET_BY_WORLD } from '../data/levels/secret/index.js';
import { MAP_ROUTES } from '../data/map.js';

function secretSave() {
  return SaveManager.get().secretLevels || {};
}

function explo() {
  return SaveManager.get().exploration || {};
}

/** ¿Tiene el mundo las 3 estrellas en TODOS sus niveles de campaña? */
export function isWorldPerfect(worldId) {
  const max = worldMaxStars(worldId);
  return max > 0 && worldStars(worldId) >= max;
}

/** Estado de un mundo para el mapa: 'locked' | 'pending' | 'complete' | 'perfect' */
export function worldState(worldId) {
  if (!isWorldUnlocked(worldId)) return 'locked';
  if (isWorldPerfect(worldId)) return 'perfect';
  return isWorldComplete(worldId) ? 'complete' : 'pending';
}

/**
 * Estado de un nivel secreto en el mapa:
 *   'hidden'      oculto (no se ve)            'hinted'    oculto, pero con pista comprada (nube)
 *   'discovered'  descubierto, sin superar     'completed' superado     'perfect' superado con 3 estrellas
 */
export function secretState(id) {
  const sl = secretSave();
  if (!(sl.discovered || {})[id]) return (explo().hints || {})[`level:${id}`] ? 'hinted' : 'hidden';
  if (!(sl.completed || {})[id]) return 'discovered';
  return Number((sl.stars || {})[id]) >= 3 ? 'perfect' : 'completed';
}

/** Resumen de secretos de un mundo: {total, found, done, perfect, list:[{id, state}]} */
export function worldSecretSummary(worldId) {
  const list = (SECRET_BY_WORLD[Number(worldId)] || []).map((l) => ({ id: l.id, state: secretState(l.id) }));
  const found = list.filter((s) => s.state !== 'hidden' && s.state !== 'hinted').length;
  const done = list.filter((s) => s.state === 'completed' || s.state === 'perfect').length;
  return { total: list.length, found, done, perfect: list.filter((s) => s.state === 'perfect').length, list };
}

function countSecrets(field, world) {
  const dict = secretSave()[field] || {};
  return Object.keys(dict).filter((id) => dict[id] && (world == null || id.startsWith(`${world}-`))).length;
}

/** Progreso de la condición de un atajo → {done, current, target} */
export function routeProgress(cond) {
  if (!cond) return { done: true, current: 1, target: 1 };
  if (Array.isArray(cond.any) || Array.isArray(cond.all)) {
    const parts = (cond.any || cond.all).map(routeProgress);
    const n = parts.filter((p) => p.done).length;
    const done = cond.any ? n > 0 : n === parts.length;
    return { done, current: n, target: cond.any ? 1 : parts.length, parts };
  }
  const target = Math.max(1, Number(cond.n) || 1);
  let current = 0;
  switch (cond.type) {
    case 'secretsFound':
      current = countSecrets('discovered', cond.world);
      break;
    case 'secretsDone':
      current = countSecrets('completed', cond.world);
      break;
    case 'pathsFound':
      current = Object.keys(explo().routes || {}).length;
      break;
    case 'fragments':
      current = Number(explo().fragments) || 0;
      break;
    case 'worldDone':
      current = isWorldComplete(cond.world) ? 1 : 0;
      break;
    default:
      current = 0;
  }
  return { done: current >= target, current, target };
}

/** ¿Está abierto el atajo? (su condición + el mundo de salida desbloqueado) */
export function isRouteOpen(route) {
  return !!route && isWorldUnlocked(route.from) && routeProgress(route.unlock).done;
}

export function openRoutes() {
  return MAP_ROUTES.filter(isRouteOpen);
}

function mapSeen() {
  return explo().mapSeen || {};
}

/** ¿Se ha reproducido ya en el mapa la animación de este descubrimiento? (id de secreto o 'route:<id>') */
export function isMapSeen(key) {
  return !!mapSeen()[key];
}

/**
 * Cola de animaciones pendientes del mapa: secretos descubiertos y atajos abiertos cuya animación
 * todavía no se ha visto → [{type:'secret'|'route', id, key}]
 */
export function pendingMapReveals() {
  const seen = mapSeen();
  const disc = secretSave().discovered || {};
  const out = [];
  for (const list of Object.values(SECRET_BY_WORLD)) for (const l of list || []) if (disc[l.id] && !seen[l.id]) out.push({ type: 'secret', id: l.id, key: l.id, t: Number(disc[l.id]) || 0 });
  out.sort((a, b) => a.t - b.t);
  for (const r of MAP_ROUTES) if (isRouteOpen(r) && !seen[`route:${r.id}`]) out.push({ type: 'route', id: r.id, key: `route:${r.id}` });
  return out;
}

/** Marca una animación del mapa como vista (único punto de este módulo que escribe) */
export function markMapSeen(key) {
  if (!key || isMapSeen(key)) return;
  SaveManager.update((s) => {
    if (!s.exploration || typeof s.exploration !== 'object') return;
    if (!s.exploration.mapSeen || typeof s.exploration.mapSeen !== 'object') s.exploration.mapSeen = {};
    s.exploration.mapSeen[key] = Date.now();
  });
}
