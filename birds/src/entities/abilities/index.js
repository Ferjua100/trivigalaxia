// Registro de HABILIDADES de pájaro (EXPANSIÓN 2.0): id → definición. data/birds.js → ability.
// Bird.activateAbility() llama a ABILITIES[ability].activate(bird, scene); si el id no existe se usa
// 'none' (igual que la v1). Ver formato en abilities/core.js. Los dueños editan solo su archivo.
import core from './core.js';
import expansion from './expansion.js';
import v3 from './v3.js'; // 3.0 (fénix)

export const ABILITIES = { ...v3, ...expansion, ...core };

export function registerAbility(id, def) {
  ABILITIES[id] = def;
}

export function getAbility(id) {
  return ABILITIES[id] || ABILITIES.none;
}

export default ABILITIES;
