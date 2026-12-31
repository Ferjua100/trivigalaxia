// Lógica del ÁLBUM / COLECCIÓN 2.0 (dueño: agente shop-collection).
// Lee/escribe save.collection {enemiesSeen, bossesDefeated, secrets, rewardsClaimed} (save v2).
//  - Enemigos descubiertos: vistos en una partida (RewardsSystem → markSeen) o presentes en un nivel ya
//    superado (así los guardados v1 no empiezan con el álbum vacío).
//  - Jefes: el Rey Gremlin v1 (claves 'level:<id>') + cada bossType de entities/bosses (bossesDefeated[tipo]).
//  - Progreso por pestaña (conseguidos / total / %) y recompensas de colección (data/collections.js) que
//    se reclaman con claim(id) → premio aplicado por WorldRewards.applyReward.
//
// API: Collections.get(), markSeen(types[]), markBossDefeated(key), isEnemyDiscovered(type), enemyEntries(),
//      birdEntries(), bossEntries(), cosmeticEntries(slot?), worldEntries(), secretEntries(), achievementSummary(),
//      tabProgress(tab) → {got, total, pct}, overall(), goalProgress(reward) → {cur, target, done, claimed},
//      claimable() → rewards[], claim(id) → grant | null

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { BIRDS } from '../data/birds.js';
import { ENEMIES, V1_ENEMY_TYPES } from '../data/enemies.js';
import { WORLDS } from '../data/worlds.js';
import { LEVELS_BY_WORLD } from '../data/levels/index.js';
import { COSMETICS, NEW_COSMETICS, isOwned, SLOTS } from '../data/cosmetics.js';
import { SECRETS } from '../data/secrets.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { COLLECTION_REWARDS, getCollectionReward, ENEMY_TEXTS, BOSS_TEXTS, WORLD_REWARDS } from '../data/collections.js';
import { BOSS_IDS, bossInfo } from '../entities/bosses/index.js';
import { isWorldComplete, worldStars, worldMaxStars } from '../ui/MapProgress.js';
import WorldRewards from './WorldRewards.js';
import Exploration from './Exploration.js'; // 3.0: colección de descubrimientos

function col() {
  const s = SaveManager.get();
  if (!s.collection) s.collection = { enemiesSeen: {}, bossesDefeated: {}, secrets: {}, rewardsClaimed: {} };
  return s.collection;
}

/** Niveles superados → tipos de enemigo y jefes que contienen (con caché por versión del guardado) */
let cache = { key: null, enemies: new Set(), where: {} };
function levelScan() {
  const lv = SaveManager.get().progress.levels || {};
  const key = Object.keys(lv).filter((k) => lv[k] && lv[k].done).length;
  if (cache.key === key && cache.where.__ready) return cache;
  const enemies = new Set();
  const where = { __ready: true }; // tipo → primer nivel donde aparece
  const bossWhere = {};
  const bossDone = new Set(); // jefes de niveles ya superados (bossType o 'v1')
  for (const wid of Object.keys(LEVELS_BY_WORLD)) {
    for (const level of LEVELS_BY_WORLD[wid] || []) {
      for (const e of level.enemies || []) {
        if (e.type === 'boss') {
          const k = e.bossType || 'v1';
          if (!bossWhere[k]) bossWhere[k] = level.id;
          if (lv[level.id] && lv[level.id].done) bossDone.add(k);
          continue;
        }
        if (!where[e.type]) where[e.type] = level.id;
        if (lv[level.id] && lv[level.id].done) enemies.add(e.type);
      }
    }
  }
  cache = { key, enemies, where, bossWhere, bossDone };
  return cache;
}

function pct(got, total) {
  return total ? Math.round((got / total) * 100) : 0;
}

export const Collections = {
  get() {
    return col();
  },

  /** Marca tipos de enemigo como vistos (se guarda al momento) */
  markSeen(types) {
    const list = (types || []).filter((t) => typeof t === 'string' && t);
    if (!list.length) return;
    let fresh = [];
    SaveManager.update((s) => {
      const c = s.collection;
      for (const t of list) {
        if (!c.enemiesSeen[t]) fresh.push(t);
        c.enemiesSeen[t] = (c.enemiesSeen[t] || 0) + 1;
      }
    });
    fresh = fresh.filter((t) => !t.startsWith('boss:'));
    if (fresh.length) EventBus.emit('collection:discovered', { types: fresh });
  },

  markBossDefeated(key) {
    if (!key) return;
    SaveManager.update((s) => {
      s.collection.bossesDefeated[key] = (s.collection.bossesDefeated[key] || 0) + 1;
    });
  },

  isEnemyDiscovered(type) {
    return !!col().enemiesSeen[type] || levelScan().enemies.has(type);
  },

  // ---------------------------------------------------------------------------
  // Entradas de cada pestaña
  // ---------------------------------------------------------------------------
  birdEntries() {
    const un = new Set(SaveManager.get().birds.unlocked || ['red']);
    return BIRDS.map((b) => ({ id: b.id, bird: b, got: un.has(b.id) }));
  },

  enemyEntries() {
    const scan = levelScan();
    const types = Object.keys(ENEMIES).filter((t) => t !== 'boss' && ENEMIES[t] && !ENEMIES[t].hidden && !ENEMIES[t].boss);
    // primero los v1, luego por mundo
    types.sort((a, b) => {
      const va = V1_ENEMY_TYPES.includes(a) ? 0 : 1;
      const vb = V1_ENEMY_TYPES.includes(b) ? 0 : 1;
      if (va !== vb) return va - vb;
      return (ENEMIES[a].world || 0) - (ENEMIES[b].world || 0);
    });
    return types.map((t) => {
      const e = ENEMIES[t];
      const where = scan.where[t];
      return {
        id: t,
        def: e,
        name: e.name || t,
        texture: e.texture || `enemy_${t.toLowerCase()}`,
        text: e.description || ENEMY_TEXTS[t] || '¡Un gremlin muy travieso!',
        got: this.isEnemyDiscovered(t),
        hint: where ? `Aparece en el nivel ${where}` : e.world ? `Vive en el mundo ${e.world}` : 'Sigue explorando los mundos',
      };
    });
  },

  bossEntries() {
    const bd = col().bossesDefeated;
    const scan = levelScan();
    const done = scan.bossDone || new Set();
    const v1Got = Object.keys(bd).some((k) => k.startsWith('level:') && bd[k] > 0) || (bd.boss || 0) > 0 || done.has('v1');
    const out = [{ id: 'v1', name: 'Rey Gremlin', texture: 'boss_king', got: v1Got, text: BOSS_TEXTS.v1, hint: scan.bossWhere && scan.bossWhere.v1 ? `Te espera en el nivel ${scan.bossWhere.v1}` : 'Espera al final de los mundos' }];
    for (const id of BOSS_IDS) {
      const info = bossInfo(id);
      const where = scan.bossWhere && scan.bossWhere[id];
      out.push({
        id,
        name: info.name ? info.name.charAt(0) + info.name.slice(1).toLowerCase() : id,
        rawName: info.name,
        texture: info.texture,
        hurtTexture: info.hurtTexture,
        got: (bd[id] || 0) > 0 || done.has(id),
        times: Math.max(bd[id] || 0, done.has(id) ? 1 : 0),
        text: BOSS_TEXTS[id] || '',
        hint: where ? `Te espera en el nivel ${where}` : 'Se esconde en un mundo lejano',
        reward: WorldRewards.bossRewardFor(id),
        rewardClaimed: WorldRewards.isBossClaimed(id),
      });
    }
    return out;
  },

  /** Cosméticos (2.0 + aspectos v1). slot opcional. */
  cosmeticEntries(slot = null) {
    return COSMETICS.filter((c) => !slot || c.slot === slot || (slot === 'accessory' && c.group === 'accessory')).map((c) => ({ id: c.id, item: c, got: isOwned(c.id) }));
  },

  worldEntries() {
    return WORLDS.map((w) => ({
      id: w.id,
      world: w,
      got: isWorldComplete(w.id),
      stars: worldStars(w.id),
      maxStars: worldMaxStars(w.id),
      reward: WORLD_REWARDS[w.id] || null,
      rewardClaimed: WorldRewards.isClaimed(w.id),
    }));
  },

  secretEntries() {
    const found = col().secrets || {};
    return SECRETS.map((s) => ({ id: s.id, secret: s, got: !!found[s.id], when: found[s.id] || null }));
  },

  /** 3.0: objetos, niveles secretos, encuentros, rutas y estructuras (progression/Exploration.catalog) */
  discoveryEntries() {
    return Exploration.entries();
  },

  achievementSummary() {
    const s = SaveManager.get();
    const un = (s.achievements && s.achievements.unlocked) || {};
    const list = ACHIEVEMENTS.map((a) => ({ id: a.id, ach: a, got: !!un[a.id] }));
    return list;
  },

  // ---------------------------------------------------------------------------
  // Progreso
  // ---------------------------------------------------------------------------
  entries(tab) {
    switch (tab) {
      case 'birds':
        return this.birdEntries();
      case 'enemies':
        return this.enemyEntries();
      case 'bosses':
        return this.bossEntries();
      case 'cosmetics':
        return this.cosmeticEntries();
      case 'worlds':
        return this.worldEntries();
      case 'achievements':
        return this.achievementSummary();
      case 'secrets':
        return this.secretEntries();
      case 'discoveries':
        return this.discoveryEntries();
      default:
        return [];
    }
  },

  tabProgress(tab) {
    const list = this.entries(tab);
    const got = list.filter((e) => e.got).length;
    return { got, total: list.length, pct: pct(got, list.length) };
  },

  overall() {
    let got = 0;
    let total = 0;
    for (const t of ['birds', 'enemies', 'bosses', 'cosmetics', 'worlds', 'achievements', 'secrets', 'discoveries']) {
      const p = this.tabProgress(t);
      got += p.got;
      total += p.total;
    }
    return { got, total, pct: pct(got, total) };
  },

  /** Progreso de una meta de colección */
  goalProgress(r) {
    const g = r.goal || {};
    const kind = g.kind === 'bosses' ? 'bosses' : g.kind;
    let cur = 0;
    let total = 0;
    if (kind === 'cosmetics') {
      cur = COSMETICS.filter((c) => isOwned(c.id)).length;
      total = COSMETICS.length;
    } else if (kind === 'bosses') {
      const list = this.bossEntries();
      cur = list.filter((e) => e.got).length;
      total = list.length;
    } else if (kind === 'birds') {
      // 3.0: el pájaro SECRETO (Fénix) no cuenta para "Bandada completa" (siguen siendo los 11 de siempre)
      const list = this.birdEntries().filter((e) => !e.bird.secret);
      cur = list.filter((e) => e.got).length;
      total = list.length;
    } else {
      const p = this.tabProgress(kind);
      cur = p.got;
      total = p.total;
    }
    const target = g.n ? Math.min(g.n, total || g.n) : g.half ? Math.ceil(total / 2) : total;
    const claimed = !!col().rewardsClaimed[r.id];
    return { cur: Math.min(cur, target), target, done: target > 0 && cur >= target, claimed };
  },

  claimable() {
    return COLLECTION_REWARDS.filter((r) => {
      const p = this.goalProgress(r);
      return p.done && !p.claimed;
    });
  },

  /** Reclama una recompensa de colección. @returns grant {title, subtitle, items} | null */
  claim(id) {
    const r = getCollectionReward(id);
    if (!r) return null;
    const p = this.goalProgress(r);
    if (!p.done || p.claimed) return null;
    SaveManager.update((s) => {
      s.collection.rewardsClaimed[id] = Date.now();
    });
    const res = WorldRewards.applyReward(r.reward);
    const grant = { type: 'collection', id, title: '¡Colección completada!', subtitle: `"${r.name}": ${r.text}`, items: res.items };
    EventBus.emit('collection:claimed', grant);
    return grant;
  },
};

export { SLOTS, NEW_COSMETICS };
export default Collections;
