// RECOMPENSAS DE MUNDO y de JEFE (dueño: agente shop-collection).
//  - Completar un mundo (su último nivel no opcional = jefe x-10) concede UNA vez su premio
//    (data/collections.js → WORLD_REWARDS: cosmético exclusivo del mundo + gemas). Guardado en
//    save.worldRewards.claimed[worldId] = timestamp. Mundos 7 y 8 incluidos.
//  - Vencer por primera vez a un jefe BossBase (bossType) concede BOSS_REWARDS[bossType]
//    → save.collection.rewardsClaimed['boss:<bossType>'] = timestamp.
//  - Si el cosmético ya era del jugador (comprado antes), se cambia por monedas (fallbackCoins).
//  - Cada premio concedido se pone en una COLA y se enseña con una ventana de premio (ui/shop/RewardModal)
//    en cuanto se abre la escena Victoria (o Menú / Mapa / Selección de nivel / Tienda / Colección).
//
// Enganche: RewardsSystem.onWin (antes de guardar, añade result.rewards) + EventBus 'level:complete' y
// 'boss:defeated' (oyentes instalados al importar este módulo; idempotente). Para guardados antiguos
// (v1 con mundos ya completados) checkAll() concede lo pendiente al abrir la Tienda o la Colección.
//
// API: WorldRewards.isClaimed(w), rewardFor(w), bossRewardFor(type), checkWorld(w, opts), grantBoss(type, opts),
//      checkAll() → grants[], applyReward(reward, label) → grant, queue(grant), pending(), showPending(scene, onDone),
//      attachGame(game), describe(grant) → [{kind, ...}] (para las ventanas).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { WORLDS, getWorld } from '../data/worlds.js';
import { WORLD_REWARDS, BOSS_REWARDS } from '../data/collections.js';
import { getCosmetic, isOwned, own } from '../data/cosmetics.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import Progression from './Progression.js';
import RewardModal from '../ui/shop/RewardModal.js';

const SHOW_IN = ['Victory', 'Menu', 'WorldMap', 'LevelSelect', 'Shop', 'Collection'];
let installed = false;
let gameRef = null;
const queueList = [];
let showing = false;

/** Nombre "bonito" de un jefe (sin importar el registro de jefes: evita ciclos de importación) */
const BOSS_NAMES = {
  king: 'el Rey de los Enemigos',
  golem: 'el Gólem de Piedra',
  iceQueen: 'la Reina de Hielo',
  lavaDragon: 'el Dragón de Lava',
  robot: 'el Robot Destructor',
  shadowLord: 'el Señor de las Sombras',
  shadowKing: 'el Rey de las Sombras',
  emperor: 'el Emperador Galáctico',
};

export function bossDisplayName(type) {
  return BOSS_NAMES[type] || 'el jefe';
}

/** "a el Gólem" → "al Gólem" (contracción correcta en español) */
export function toBoss(type) {
  const n = bossDisplayName(type);
  return n.startsWith('el ') ? `al ${n.slice(3)}` : `a ${n}`;
}

function claimedMap() {
  const s = SaveManager.get();
  return (s.worldRewards && s.worldRewards.claimed) || {};
}

function rewardsClaimed() {
  const s = SaveManager.get();
  return (s.collection && s.collection.rewardsClaimed) || {};
}

export const WorldRewards = {
  isClaimed(worldId) {
    return !!claimedMap()[worldId];
  },

  isBossClaimed(bossType) {
    return !!rewardsClaimed()[`boss:${bossType}`];
  },

  rewardFor(worldId) {
    return WORLD_REWARDS[Number(worldId)] || null;
  },

  bossRewardFor(bossType) {
    return BOSS_REWARDS[bossType] || null;
  },

  /**
   * Aplica un premio {cosmetic, gems, coins, fallbackCoins}. `grantedCosmetics` = ids que otro sistema
   * (CosmeticsSystem) acaba de conceder en esta partida: cuentan como premio nuevo, no como repetido.
   * @returns {{items: Array, cosmetic: string|null, duplicate: boolean}}
   */
  applyReward(reward, { grantedCosmetics = [] } = {}) {
    const items = [];
    let gems = reward.gems || 0;
    let coins = reward.coins || 0;
    let cosmetic = null;
    let duplicate = false;
    if (reward.cosmetic && getCosmetic(reward.cosmetic)) {
      if (own(reward.cosmetic) || grantedCosmetics.includes(reward.cosmetic)) cosmetic = reward.cosmetic;
      else if (isOwned(reward.cosmetic)) {
        duplicate = true;
        coins += reward.fallbackCoins || 150;
      }
    }
    if (cosmetic) items.push({ kind: 'cosmetic', id: cosmetic });
    if (gems) {
      Progression.addGems(gems, 'reward');
      items.push({ kind: 'gems', n: gems });
    }
    if (coins) {
      Progression.addCoins(coins, 'reward');
      items.push({ kind: 'coins', n: coins });
    }
    return { items, cosmetic, duplicate };
  },

  /**
   * Concede el premio del mundo si está completo y aún no se ha reclamado.
   * opts.assumeComplete: true cuando se sabe que se acaba de superar el jefe final (aún sin guardar).
   * @returns grant | null   grant = {type:'world', worldId, title, subtitle, items, duplicate}
   */
  checkWorld(worldId, { assumeComplete = false, grantedCosmetics = [], show = true } = {}) {
    const w = getWorld(Number(worldId));
    const reward = this.rewardFor(worldId);
    if (!w || !reward || this.isClaimed(w.id)) return null;
    if (!assumeComplete && !isWorldComplete(w.id)) return null;
    SaveManager.update((s) => {
      s.worldRewards = s.worldRewards || { claimed: {} };
      s.worldRewards.claimed = s.worldRewards.claimed || {};
      s.worldRewards.claimed[w.id] = Date.now();
    });
    const r = this.applyReward(reward, { grantedCosmetics });
    const grant = {
      type: 'world',
      worldId: w.id,
      title: '¡Mundo completado!',
      // INTEGRACIÓN 2.0: "exclusivo" solo si el cosmético no se puede comprar en la Tienda
      subtitle: `Has completado "${w.name}". ${(getCosmetic(reward.cosmetic) || {}).exclusive ? '¡Premio exclusivo!' : '¡Aquí tienes tu premio!'}`,
      items: r.items,
      duplicate: r.duplicate,
      cosmetic: r.cosmetic,
      gems: reward.gems || 0,
    };
    EventBus.emit('worldReward:granted', grant);
    if (show) this.queue(grant);
    return grant;
  },

  /** Premio de jefe (una vez por bossType). @returns grant | null */
  grantBoss(bossType, { grantedCosmetics = [], show = true } = {}) {
    const reward = this.bossRewardFor(bossType);
    if (!reward || this.isBossClaimed(bossType)) return null;
    SaveManager.update((s) => {
      s.collection.rewardsClaimed[`boss:${bossType}`] = Date.now();
    });
    const r = this.applyReward(reward, { grantedCosmetics });
    const grant = {
      type: 'boss',
      bossType,
      title: '¡Jefe vencido!',
      subtitle: `Has derrotado ${toBoss(bossType)}. ¡Recompensa exclusiva!`,
      items: r.items,
      duplicate: r.duplicate,
      cosmetic: r.cosmetic,
      gems: reward.gems || 0,
    };
    EventBus.emit('bossReward:granted', grant);
    if (show) this.queue(grant);
    return grant;
  },

  /** Concede todo lo merecido y no reclamado (guardados antiguos, QA). @returns grants[] */
  checkAll({ show = true } = {}) {
    const out = [];
    for (const w of WORLDS) {
      const g = this.checkWorld(w.id, { show });
      if (g) out.push(g);
    }
    const bd = (SaveManager.get().collection || {}).bossesDefeated || {};
    for (const type of Object.keys(BOSS_REWARDS)) {
      if ((bd[type] || 0) > 0) {
        const g = this.grantBoss(type, { show });
        if (g) out.push(g);
      }
    }
    return out;
  },

  // ---------------------------------------------------------------------------
  // Cola de ventanas de premio
  // ---------------------------------------------------------------------------
  queue(grant) {
    if (!grant) return;
    queueList.push(grant);
    this.armScenes();
  },

  pending() {
    return queueList.slice();
  },

  clearPending() {
    queueList.length = 0;
  },

  attachGame(game) {
    if (game) gameRef = game;
  },

  /** La próxima escena de SHOW_IN que se cree enseña la cola (con un pequeño retraso) */
  armScenes() {
    if (!gameRef) return;
    for (const key of SHOW_IN) {
      const sc = gameRef.scene.getScene(key);
      if (!sc || sc.__mbRewardArmed) continue;
      sc.__mbRewardArmed = true;
      sc.events.once('create', () => {
        sc.__mbRewardArmed = false;
        const delay = key === 'Victory' ? 2300 : 500;
        sc.time.delayedCall(delay, () => this.showPending(sc));
      });
    }
  },

  /** Enseña, una tras otra, las ventanas pendientes en `scene`. */
  showPending(scene, onDone) {
    if (showing || !queueList.length || !scene || !scene.sys || !scene.sys.isActive()) {
      if (onDone && !showing) onDone();
      return false;
    }
    showing = true;
    // si la escena se cierra con una ventana abierta, lo pendiente se enseña en la siguiente
    const onShutdown = () => {
      showing = false;
      this.armScenes();
    };
    scene.events.once('shutdown', onShutdown);
    const next = () => {
      const g = queueList.shift();
      if (!g || !scene.sys.isActive()) {
        if (g) queueList.unshift(g);
        scene.events.off('shutdown', onShutdown);
        showing = false;
        if (onDone) onDone();
        return;
      }
      try {
        RewardModal.show(scene, { title: g.title, subtitle: g.subtitle, items: g.items, ribbon: g.type === 'boss' ? 0xc62828 : 0x2e7d32, onClose: next });
      } catch (e) {
        console.warn('[WorldRewards] ventana', e);
        next();
      }
    };
    next();
    return true;
  },

  /** Instala los oyentes del EventBus (una sola vez) */
  install() {
    if (installed) return;
    installed = true;
    EventBus.on('level:complete', (d = {}) => {
      if (d.mode && d.mode !== 'campaign') return;
      if (d.worldId != null) this.checkWorld(d.worldId);
    });
    EventBus.on('boss:defeated', (d = {}) => {
      if (d.bossType) this.grantBoss(d.bossType);
    });
  },
};

WorldRewards.install();

export default WorldRewards;
