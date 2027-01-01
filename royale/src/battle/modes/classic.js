// Batalla clásica: 3 torres por bando, el rey cae → 3 coronas; al acabar el tiempo gana quien tenga más coronas.
export function setupTowers(eng, opts, sides = [0, 1]) {
  const mods = opts.modifiers || {};
  const tl = opts.towerLevels || [1, 1];
  for (const side of sides) {
    const hpMult = side === 0 ? (mods.towerHpMult || 1) : (mods.enemyTowerHpMult || 1);
    for (const type of ['king', 'left', 'right']) eng.addTower(side, type, { level: tl[side] || 1, hpMult });
  }
}

export default {
  timed: true,
  usesAI: true,
  setup(eng, opts) { setupTowers(eng, opts, [0, 1]); },
};
