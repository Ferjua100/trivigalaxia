// Registro de sistemas de juego (EXPANSIÓN 2.0). GameScene llama a createSystems(scene) en
// create(): instancia cada sistema de SYSTEM_MODULES y lo registra en scene.systems.
// Cada módulo exporta por defecto una CLASE `new X(scene)` con ganchos opcionales (ver
// systems/SystemManager.js → HOOKS y docs/EXPANSION_SPEC.md). Este archivo es de la
// fundación: si necesitas registrar otro sistema, pídelo en las NOTAS DE INTEGRACIÓN.

import CosmeticsSystem from './CosmeticsSystem.js';
import MechanicsSystem from './MechanicsSystem.js';
import ChallengeSystem from './ChallengeSystem.js';
import SecretsSystem from './SecretsSystem.js';
import RewardsSystem from './RewardsSystem.js';
// 3.0 (docs/V3_SPEC.md §1)
import ScenerySystem from './ScenerySystem.js';
import EventsSystem from './EventsSystem.js';
import EncountersSystem from './EncountersSystem.js';
import PickupsSystem from './PickupsSystem.js';
import MechanismsSystem from './MechanismsSystem.js';
import ExplorationSystem from './ExplorationSystem.js';

/** [clase, prioridad]: menor prioridad = se llama antes. Los jefes se registran con 100. */
export const SYSTEM_MODULES = [
  [ScenerySystem, 5], //      3.0: capas de decorado, ambientes y luz (level.scenery)
  [CosmeticsSystem, 10],
  [MechanicsSystem, 20], //   cada mecánica: 25
  [ChallengeSystem, 30],
  [EventsSystem, 32], //      3.0: eventos programados y aleatorios (level.events) — cada evento: 33
  [EncountersSystem, 34], //  3.0: encuentros especiales (level.encounters)
  [PickupsSystem, 36], //     3.0: objetos ocultos (level.pickups)
  [MechanismsSystem, 38], //  3.0: mecanismos por acierto (level.mechanisms)
  [SecretsSystem, 40],
  [ExplorationSystem, 45], // 3.0: estructuras con tag, entradas, estadísticas y avisos de descubrimiento
  [RewardsSystem, 50],
];

/** Crea y registra todos los sistemas en scene.systems (un SystemManager) */
export function createSystems(scene) {
  for (const [Cls, priority] of SYSTEM_MODULES) {
    try {
      const sys = new Cls(scene);
      scene.systems.add(sys, { priority, name: Cls.systemName || Cls.name });
    } catch (e) {
      console.error('[systems] no se pudo crear', Cls && Cls.name, e);
    }
  }
}

export { CosmeticsSystem, MechanicsSystem, ChallengeSystem, SecretsSystem, RewardsSystem };
export { ScenerySystem, EventsSystem, EncountersSystem, PickupsSystem, MechanismsSystem, ExplorationSystem };
export default createSystems;
