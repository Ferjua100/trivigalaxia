// Guerra de clanes (design/clan_wars/ARCHITECTURE.md §6): batalla clásica en directo contra un jugador de OTRO clan.
// Mismas reglas que la clásica online (3 torres, coronas, prórroga), pero cada bando juega con SUS niveles reales de cartas
// (opts.levels = [{ id: nivel }, { id: nivel }]) y de torres (opts.towerLevels), como llegan de la sala ya acotados por
// onlineSetup.sanitizeWarLevels. Es el único modo online que NO se normaliza a nivel 9. Sin IA: los dos bandos llegan por la red.
import { setupTowers } from './classic.js';

export default {
  timed: true,
  usesAI: false,
  setup(eng, opts) { setupTowers(eng, opts, [0, 1]); },
};
