// Registro de manejadores de modo de combate (ARCHITECTURE §6.6): classic, ladder, survival, boss, tutorial, competitive.
// Interfaz de un manejador: { id, timed?, setup(eng, opts), onTick?(eng, dt), onDeath?(eng, e),
//   onTowerDestroyed?(eng, tower) → true si lo gestiona, onTimeUp?(eng, fromOvertime) → true si lo gestiona,
//   checkEnd?(eng), idleGoal?(eng, unit) → {x,y}|null, onCommand?(eng, cmd), usesAI?,
//   field?, targetOptions?, pausedTick?(eng, dt) → true si congela el tick, summary?(eng, side) → datos extra (3.0) }
import { createRegistry } from '../../core/registry.js';
import classic from './classic.js';
import survival from './survival.js';
import boss from './boss.js';
import tutorial from './tutorial.js';
import competitive from './competitive.js';
import touchdown from '../touchdown/touchdownMode.js';
import online from './online.js';
import onlineWar from './onlineWar.js';
import online2v2 from './online2v2.js';

export const modeHandlers = createRegistry('battleMode');
export const registerMode = (id, impl) => modeHandlers.register(id, { id, ...impl });
export function getModeHandler(id) { return modeHandlers.get(id) || modeHandlers.get('classic'); }

registerMode('classic', classic);
// Subida de trofeos: mismas reglas de combate que la clásica; el rival lo prepara battleSetup con src/battle/ladder.js.
registerMode('ladder', classic);
registerMode('survival', survival);
registerMode('boss', boss);
registerMode('tutorial', tutorial);
// 2.0: Competitivo — Arena de Campeones (contra Rivales IA, niveles normalizados a 9; ver modes/competitive.js).
registerMode('competitive', competitive);
// 3.0: Touchdown Royale — sin torres ni río; anota quien cruza la línea rival (ver src/battle/touchdown/touchdownMode.js).
registerMode('touchdown', touchdown);
// Online: clásica en directo contra un compañero de clase (cartas a nivel fijo; sin IA; ver modes/online.js y src/net/).
registerMode('online', online);
// Guerras de clanes: clásica en directo con los niveles REALES de cada jugador (sin normalizar; sin IA; ver modes/onlineWar.js).
registerMode('onlineWar', onlineWar);
// 2 vs 2 online: clásica en directo de DOS equipos de dos compañeros (4 asientos; sin IA; ver modes/online2v2.js).
registerMode('online2v2', online2v2);
