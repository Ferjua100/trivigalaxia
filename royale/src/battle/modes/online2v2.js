// 2 VS 2 online (design/two_v_two/ARCHITECTURE.md §3.3): partida clásica en directo de dos equipos de dos compañeros de clase.
// Mismas reglas que la clásica online (3 torres por EQUIPO, coronas, prórroga) y JUSTA: cartas, torres y tropa de torre de los
// cuatro al mismo nivel (opts.onlineLevel, 9 por defecto). Cada niño juega con su mano y su energía (opts.seats: los
// «asientos» del motor); las torres son del equipo y tienen más vida (opts.team.towerHpMult, de content/two_v_two.json).
// Sin IA: los cuatro asientos llegan por la red. NUNCA se rellena un hueco con la IA.
import { normalizeCompetitiveOpts, COMPETITIVE_LEVEL } from './competitive.js';

export default {
  timed: true,
  usesAI: false,
  setup(eng, opts) {
    normalizeCompetitiveOpts(opts, { compLevel: opts.onlineLevel ?? COMPETITIVE_LEVEL }, eng.content || {});
    const tl = opts.towerLevels || [1, 1];
    const hpMult = eng.team?.towerHpMult || 1;
    for (const side of [0, 1]) for (const type of ['king', 'left', 'right']) eng.addTower(side, type, { level: tl[side] || 1, hpMult });
  },
};
