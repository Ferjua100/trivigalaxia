// Logros: se comprueban comparando estadísticas del guardado con el objetivo de cada logro
// (data/achievements.js). Al desbloquear: premio (monedas/gemas), evento 'achievement:unlocked'
// y aviso global en la escena Overlay.

import SaveManager, { factKey } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { ACHIEVEMENTS, TIERS, getAchievement, visibleAchievements } from '../data/achievements.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression, { ensureSchema } from './Progression.js';
import { Overlay } from '../scenes/OverlayScene.js';
// EXPANSIÓN 2.0: estadísticas de jefes, pájaros nuevos, cosméticos, secretos, desafíos y misiones semanales
import { NEW_COSMETICS } from '../data/cosmetics.js';
import { SECRETS } from '../data/secrets.js';
import { ENEMIES } from '../data/enemies.js';
import { CHALLENGES, getChallenge } from '../data/challenges.js';
import { distinctBossKinds } from './bossKinds.js';
// VERSIÓN 3.0: estadísticas de exploración (niveles secretos, objetos, encuentros, rutas, sorpresas)
import Exploration from './Exploration.js';
import { SECRET_LEVELS } from '../data/levels/secret/index.js';
import { openRoutes } from '../ui/MapProgress.js';
// VERSIÓN 4.0: estadísticas del endgame (se leen del guardado; sin importar Endgame.js para no crear ciclos)
import { ENDGAME_WORLD_IDS } from '../data/worlds.js';
import { RANKS } from '../data/profile.js';
import { ELITE_IDS } from '../data/enemies/v4elites.js';
import { ascendedIndices } from '../data/levels/index.js';

/** Pájaros de la expansión (data/birds.js) */
export const NEW_BIRD_IDS = ['ice', 'electric', 'ninja', 'gravity', 'meteor'];

/** Mejor medalla (0-3) de cada desafío jugado */
function challengeMedals(s) {
  const best = (s.challenges && s.challenges.best) || {};
  return CHALLENGES.map((c) => {
    const b = best[c.id];
    return b ? Number(b.medal ?? b.stars) || 0 : 0;
  });
}

/** ¿Cuántos hechos N×1…N×10 se han acertado alguna vez? (0-10) */
export function tableFactsDone(n, save = SaveManager.get()) {
  const byFact = (save.stats && save.stats.byFact) || {};
  let done = 0;
  for (let k = 1; k <= 10; k++) {
    const f = byFact[factKey(n, k)];
    if (f && f.c > 0) done++;
  }
  return done;
}

/** Valor actual de una estadística usada por los logros */
export function getStat(stat) {
  const s = ensureSchema();
  const c = s.achievements.counters;
  if (stat.startsWith('table:')) return tableFactsDone(Number(stat.slice(6)), s);
  if (stat.startsWith('world:')) return isWorldComplete(Number(stat.slice(6))) ? 1 : 0;
  if (stat.startsWith('boss:')) {
    const bd = (s.collection && s.collection.bossesDefeated) || {};
    return bd[stat.slice(5)] ? 1 : 0;
  }
  if (stat.startsWith('boss4:')) {
    const id = stat.slice(6);
    const a = ((s.album || {}).bossWins || {})[id];
    const l = ((s.endgame || {}).bossLairs || {})[id];
    const bd = (s.collection && s.collection.bossesDefeated) || {};
    return (a && a.wins > 0) || (l && l.wins > 0) || bd[id] ? 1 : 0;
  }
  const eg = s.endgame || {};
  switch (stat) {
    // ---- VERSIÓN 4.0 (endgame)
    case 'worlds2':
      return ENDGAME_WORLD_IDS.filter((w) => isWorldComplete(w)).length;
    case 'ascWorlds':
      return ENDGAME_WORLD_IDS.filter((w) => {
        const total = ascendedIndices(w).length;
        const lv = ((eg.ascended || {})[w] || {}).levels || {};
        return total > 0 && Object.values(lv).filter((l) => l && l.done).length >= total;
      }).length;
    case 'lairs':
      return Object.values(eg.bossLairs || {}).filter((l) => l && l.wins > 0).length;
    case 'legendLairs':
      return Object.values((s.album || {}).bossWins || {}).filter((b) => b && b.variants && ((b.variants.legendary || 0) > 0 || (b.variants.ascended || 0) > 0)).length;
    case 'towerFloor':
      return (eg.tower || {}).bestFloor || 0;
    case 'survivalWave':
      return (eg.survival || {}).bestWave || 0;
    case 'legendaryDone':
      return Object.values(eg.legendary || {}).filter((l) => l && l.done).length;
    case 'rankIndex':
      return RANKS.findIndex((r) => r.id === ((eg.rank || {}).id || '')) + 1;
    case 'eliteKills': {
      const k = (s.album || {}).kills || {};
      let n = 0;
      for (const [key, v] of Object.entries(k)) {
        if (key.includes(':')) {
          if (!ELITE_IDS.includes(key.split(':')[0])) n += Number(v) || 0; // variantes élite/legendaria/ascendida de enemigos normales
        } else if (ELITE_IDS.includes(key)) n += Number(v) || 0;
      }
      return n;
    }
    case 'chestsOpened':
      return Object.values((s.chests || {}).opened || {}).reduce((n, v) => n + (Number(v) || 0), 0);
    case 'hiddenCorrect':
      return (((s.math || {}).hidden || {}).c) || 0;
    case 'tablesMastered':
      return Object.keys((s.math || {}).mastered || {}).length;
    case 'threeStars':
      return Object.values(s.progress.levels || {}).filter((l) => l && l.stars >= 3).length;
    case 'levelsDone':
      return Object.values(s.progress.levels || {}).filter((l) => l && l.done).length;
    case 'playerLevel':
      return s.player.level;
    case 'birds':
      return s.birds.unlocked.length;
    case 'perfectLevels':
      return s.progression.perfectLevels || 0;
    // ---- EXPANSIÓN 2.0
    case 'bossTypes': {
      // igual que el Álbum: el jefe v1 ('level:*') es UNO, distinto del Rey de los Enemigos ('king')
      const bd = (s.collection && s.collection.bossesDefeated) || {};
      return distinctBossKinds(bd).size;
    }
    case 'newBirds':
      return NEW_BIRD_IDS.filter((id) => (s.birds.unlocked || []).includes(id)).length;
    case 'cosmetics': {
      const owned = new Set((s.cosmetics && s.cosmetics.owned) || []);
      return NEW_COSMETICS.filter((c) => owned.has(c.id)).length;
    }
    case 'secrets':
      return Object.keys((s.collection && s.collection.secrets) || {}).length;
    case 'secretsAll': {
      const found = (s.collection && s.collection.secrets) || {};
      return SECRETS.length && SECRETS.every((x) => found[x.id]) ? 1 : 0;
    }
    case 'challengeMedals':
      return challengeMedals(s).filter((m) => m > 0).length;
    case 'challengeGold':
      return challengeMedals(s).filter((m) => m >= 3).length;
    case 'challengesAllMedals':
      return challengeMedals(s).every((m) => m > 0) ? 1 : 0;
    case 'survivalWaves': {
      const best = (s.challenges && s.challenges.best) || {};
      let w = 0;
      for (const [id, b] of Object.entries(best)) {
        const ch = getChallenge(id);
        if (ch && ch.type === 'survival' && b && Number.isFinite(Number(b.value))) w = Math.max(w, Number(b.value));
      }
      return w;
    }
    // ---- VERSIÓN 3.0
    case 'secretLevels':
      return Exploration.count('secretLevels');
    case 'secretLevelsAll': {
      const d = (s.secretLevels && s.secretLevels.discovered) || {};
      return SECRET_LEVELS.length && SECRET_LEVELS.every((l) => d[l.id]) ? 1 : 0;
    }
    case 'secretLevelsDone':
      return Object.keys((s.secretLevels && s.secretLevels.completed) || {}).length;
    case 'secretLevels3':
      return Object.values((s.secretLevels && s.secretLevels.stars) || {}).filter((n) => Number(n) >= 3).length;
    case 'pickups':
      return Exploration.count('objects');
    case 'levelChests':
      return Exploration.count('chests');
    case 'fragments':
    case 'gemSets':
    case 'routes':
    case 'encountersDefeated':
    case 'discoveries':
      return Exploration.count(stat);
    case 'mapRoutes':
      return openRoutes().length;
    case 'eventsSeen': {
      const ev = (s.exploration && s.exploration.stats && s.exploration.stats.events) || {};
      return Object.keys(ev).filter((k) => ev[k] > 0).length;
    }
    case 'enemiesSeen':
      return Object.keys((s.collection && s.collection.enemiesSeen) || {}).filter((k) => ENEMIES[k] && k !== 'boss').length;
    default:
      return c[stat] || 0;
  }
}

const Achievements = {
  ALL: ACHIEVEMENTS,
  TIERS,

  isUnlocked(id) {
    return !!ensureSchema().achievements.unlocked[id];
  },

  /** Lista con estado para la interfaz */
  getAll() {
    const s = ensureSchema();
    // 4.0: los logros del endgame no se enseñan (ni se cuentan en «X de Y») hasta abrir la segunda campaña
    const open = !!((s.endgame || {}).unlocked || (s.endgame || {}).unlockAll);
    return visibleAchievements(open, s.achievements.unlocked).map((a) => {
      const cur = Math.min(a.target, getStat(a.stat));
      const unlockedAt = s.achievements.unlocked[a.id] || null;
      return { ...a, unlocked: !!unlockedAt, unlockedAt, current: unlockedAt ? a.target : cur, progress: unlockedAt ? 1 : cur / a.target };
    });
  },

  /** Conteo de insignias por nivel */
  badgeCounts() {
    const out = { bronze: 0, silver: 0, gold: 0, total: 0 };
    const un = ensureSchema().achievements.unlocked;
    for (const a of ACHIEVEMENTS) {
      if (un[a.id]) {
        out[a.tier]++;
        out.total++;
      }
    }
    return out;
  },

  /** Comprueba todos los logros; desbloquea los cumplidos. Devuelve los ids nuevos. */
  check() {
    const s = ensureSchema();
    const fresh = [];
    // varias pasadas: un premio puede cumplir otro logro (p.ej. subir de nivel)
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const a of ACHIEVEMENTS) {
        if (s.achievements.unlocked[a.id]) continue;
        if (getStat(a.stat) >= a.target) {
          this.unlock(a.id);
          fresh.push(a.id);
          any = true;
        }
      }
      if (!any) break;
    }
    return fresh;
  },

  unlock(id) {
    const a = getAchievement(id);
    const s = ensureSchema();
    if (!a || s.achievements.unlocked[id]) return false;
    s.achievements.unlocked[id] = Date.now();
    SaveManager.save();
    Progression.session.achievements.push(id);
    if (a.reward) {
      if (a.reward.coins) Progression.addCoins(a.reward.coins, 'achievement');
      if (a.reward.gems) Progression.addGems(a.reward.gems, 'achievement');
    }
    EventBus.emit('achievement:unlocked', { id });
    const parts = [];
    if (a.reward && a.reward.coins) parts.push(`+${a.reward.coins} monedas`);
    if (a.reward && a.reward.gems) parts.push(`+${a.reward.gems} ${a.reward.gems === 1 ? 'gema' : 'gemas'}`);
    Overlay.notify({ kind: 'achievement', title: a.title, text: parts.join('  ·  '), tier: a.tier, icon: a.icon });
    return true;
  },
};

// EXPANSIÓN 2.0: eventos que pueden cumplir logros nuevos → revisión agrupada en el siguiente ciclo
let pendingCheck = null;
function scheduleCheck2() {
  if (pendingCheck) return;
  pendingCheck = setTimeout(() => {
    pendingCheck = null;
    try {
      Achievements.check();
    } catch (e) {
      console.warn('[Achievements] revisión', e);
    }
  }, 0);
}
if (!EventBus.__mbAchievements2Hooked) {
  EventBus.__mbAchievements2Hooked = true;
  ['cosmetic:owned', 'secret:found', 'challenge:medal', 'weeklyMission:claimed', 'collection:discovered', 'boss:defeated', 'pickup:collected', 'secretLevel:discovered', 'secretLevel:completed', 'encounter:defeated', 'entrance:found', 'event:started', 'structure:destroyed', 'exploration:changed'].forEach((ev) => EventBus.on(ev, scheduleCheck2));
  // VERSIÓN 4.0: los modos del endgame guardan su récord DESPUÉS de 'level:complete'; sus eventos propios repasan los
  // logros en cuanto el dato está en el guardado (con un pequeño margen para los que escriben al final del turno)
  const later = () => setTimeout(scheduleCheck2, 60);
  ['endgame:worldComplete', 'endgame:ascendedLevel', 'endgame:ascendedComplete', 'endgame:lairWin', 'tower:floor', 'tower:end', 'survival:wave', 'survival:end', 'legendary:completed', 'profile:rank', 'chest:opened', 'album:mastered'].forEach((ev) => EventBus.on(ev, later));
}

export default Achievements;
export { Achievements };
