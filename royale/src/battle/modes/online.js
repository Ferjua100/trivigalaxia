// Online (design/online/ARCHITECTURE.md §4.3): partida clásica en directo contra un compañero de clase.
// Mismas reglas que la batalla clásica (3 torres, coronas, prórroga) y JUSTA como el Competitivo: cartas, torres y tropa de
// torre de los dos bandos al mismo nivel (opts.onlineLevel, 9 por defecto). Sin IA: los dos bandos llegan por la red.
import { setupTowers } from './classic.js';
import { normalizeCompetitiveOpts, COMPETITIVE_LEVEL } from './competitive.js';

export default {
  timed: true,
  usesAI: false,
  setup(eng, opts) {
    normalizeCompetitiveOpts(opts, { compLevel: opts.onlineLevel ?? COMPETITIVE_LEVEL }, eng.content || {});
    setupTowers(eng, opts, [0, 1]);
  },
};
