// Sistema de RECOMPENSAS de partida (dueño: agente shop-collection). Prioridad 50 en el bus.
// - Colección: marca como VISTOS los enemigos en cuanto aparecen (iniciales y invocados) y se guarda al
//   momento (aunque el nivel se pierda: "descubierto" = visto en un nivel). Jefes: 'boss:<tipo>'.
// - Jefes vencidos: bossesDefeated[bossType] (BossBase) o bossesDefeated['level:<id>'] (jefe v1).
// - onWin (ANTES de guardar): concede el premio ÚNICO del mundo si este nivel era su jefe final
//   (progression/WorldRewards) y el premio exclusivo de jefe; los añade a result.rewards y los pone en la
//   cola de ventanas (se enseñan en Victoria). Los cosméticos que CosmeticsSystem (prioridad 10) acaba
//   de conceder en result.rewards no se tratan como repetidos.
// - Además WorldRewards escucha 'level:complete' / 'boss:defeated' del EventBus (respaldo idempotente).

import Collections from '../progression/Collections.js';
import WorldRewards from '../progression/WorldRewards.js';
import { getFinalLevelIndex } from '../data/levels/index.js';

export default class RewardsSystem {
  static systemName = 'RewardsSystem';

  constructor(scene) {
    this.scene = scene;
    this.seen = new Set();
    this.pendingSeen = new Set();
    this.defeated = [];
    this.flushAt = 0;
    WorldRewards.attachGame(scene.game);
  }

  /** Modo que cuenta para la colección (no el entrenamiento) */
  counts() {
    return !this.scene.isTraining;
  }

  create() {
    this.flush();
  }

  onEnemySpawn(enemy) {
    if (!enemy || !this.counts()) return;
    const key = enemy.bossType ? `boss:${enemy.bossType}` : enemy.kind === 'boss' || enemy.type === 'boss' ? null : enemy.type;
    if (!key || this.seen.has(key)) return;
    this.seen.add(key);
    this.pendingSeen.add(key);
    // los iniciales llegan antes de create(); los invocados se guardan en el siguiente update
    if (this.scene.systems && this.created) this.flushAt = 1;
  }

  update() {
    this.created = true;
    if (this.flushAt) {
      this.flushAt = 0;
      this.flush();
    }
  }

  flush() {
    this.created = true;
    if (!this.pendingSeen.size) return;
    const list = [...this.pendingSeen];
    this.pendingSeen.clear();
    try {
      Collections.markSeen(list);
    } catch (e) {
      console.warn('[RewardsSystem] colección', e);
    }
  }

  onBossDefeated(boss) {
    if (boss && boss.bossType) this.defeated.push(boss.bossType);
  }

  onWin(result) {
    if (!this.counts() || !result) return;
    this.flush();
    const sc = this.scene;
    const defeated = this.defeated.slice();
    // jefe v1 (sin bossType) → 'level:<id>' como la migración v2
    if (sc.boss && !sc.boss.bossType && result.levelId) Collections.markBossDefeated(`level:${result.levelId}`);
    for (const b of defeated) Collections.markBossDefeated(b);
    if (!Array.isArray(result.rewards)) result.rewards = [];
    const granted = result.rewards.filter((r) => r && r.type === 'cosmetic').map((r) => r.id);
    const add = (g) => {
      if (!g) return;
      for (const it of g.items) {
        if (it.kind === 'cosmetic' && granted.includes(it.id)) continue;
        result.rewards.push({ type: it.kind, id: it.id, n: it.n, source: g.type, worldId: g.worldId, bossType: g.bossType });
      }
      result.extra = result.extra || {};
      (result.extra.worldRewards = result.extra.worldRewards || []).push(g);
    };
    for (const b of defeated) add(WorldRewards.grantBoss(b, { grantedCosmetics: granted }));
    const campaign = !result.mode || result.mode === 'campaign';
    if (campaign && result.worldId != null && result.levelIndex === getFinalLevelIndex(result.worldId)) {
      add(WorldRewards.checkWorld(result.worldId, { assumeComplete: true, grantedCosmetics: granted }));
    }
  }

  destroy() {
    this.flush();
  }
}
