// Competitivo — Arena de Campeones (2.0): mismas reglas que la batalla clásica (3 torres, coronas, prórroga), pero JUSTAS:
// cartas, torres y tropa de torre de los dos bandos a nivel 9 (balance.json → modes.competitive lo aplica el motor).
// El rival es SIEMPRE la IA (Rival IA). Los datos del emparejamiento llegan en rules (los pone ctx.competitive.battleParams):
//   rules.compSkill (habilidad 0..1 de la IA) · rules.compLevel (nivel normalizado, 9 por defecto).
// No da ni quita trofeos (los puntos de liga los calcula src/progression/competitive.js al acabar).
import { setupTowers } from './classic.js';
import { troopMaxLevel } from '../towerTroops.js';

export const COMPETITIVE_LEVEL = 9;

/** Normaliza niveles y habilidad en las opciones del combate (pura sobre opts). */
export function normalizeCompetitiveOpts(opts = {}, rules = {}, content = {}) {
  const lvl = Math.max(1, Math.round(Number(rules.compLevel) || COMPETITIVE_LEVEL));
  opts.levels = [lvl, lvl];
  let tmax = lvl;
  try { tmax = troopMaxLevel(content) || lvl; } catch { /* sin tropas */ }
  const tl = Math.max(1, Math.min(lvl, tmax));
  opts.towerLevels = [tl, tl];
  // createBattle lee config.aiSkill DESPUÉS de crear el motor: así la IA juega con la habilidad del emparejamiento.
  if (rules.compSkill != null && Number.isFinite(Number(rules.compSkill))) opts.aiSkill = Math.max(0, Math.min(1, Number(rules.compSkill)));
  opts.aiLevel = lvl;
  return opts;
}

export default {
  timed: true,
  usesAI: true,
  setup(eng, opts) {
    normalizeCompetitiveOpts(opts, eng.rules || {}, eng.content || {});
    setupTowers(eng, opts, [0, 1]);
  },
};
