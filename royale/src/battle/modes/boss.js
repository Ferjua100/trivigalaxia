// Modo Jefe: el jefe sustituye a la torre del rey rival. Se gana derrotándolo; se pierde si cae tu rey o se acaba el tiempo.
import { setupTowers } from './classic.js';
import { createBossController } from '../bossController.js';
import { TOWER_POS } from '../arenaLayout.js';

export default {
  timed: true,
  usesAI: false,
  setup(eng, opts) {
    setupTowers(eng, opts, [0]);
    const mods = opts.modifiers || {};
    const tl = opts.towerLevels || [1, 1];
    for (const type of ['left', 'right']) eng.addTower(1, type, { level: tl[1] || 1, hpMult: mods.enemyTowerHpMult || 1 });
    const def = opts.boss;
    if (!def) return;
    const pos = TOWER_POS[1].king;
    // El jefe (y sus invocaciones) escala con el nivel de la arena, igual que las cartas del jugador.
    const boss = eng.addBoss(def, 1, pos.x, pos.y + 1, { hpMult: opts.bossHpMult || 1, level: opts.bossLevel || tl[1] || 1 });
    eng.state.boss = boss;
    eng.state.bossCtl = createBossController(eng, boss, def, { mobile: false });
  },
  onTick(eng, dt) { eng.state.bossCtl?.update(eng, dt); },
  onDeath(eng, e) {
    if (e === eng.state.boss) {
      eng.state.bossCtl?.sayDefeat?.();
      eng.state.players[0].crowns = 3;
      eng.emit('boss:defeated', { boss: e });
      eng.end(0, 'boss');
    }
  },
  onTowerDestroyed(eng, t) {
    if (t.side === 0 && t.towerType === 'king') eng.end(1, 'king');
    return true;
  },
  onTimeUp(eng, fromOvertime) {
    const st = eng.state;
    if (!fromOvertime && (eng.rules.overtime ?? 0) > 0) {
      st.overtime = true; st.overtimeLeft = eng.rules.overtime; eng.emit('overtime', {});
      return true;
    }
    eng.end(1, 'time');
    return true;
  },
};
