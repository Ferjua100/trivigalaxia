// Registro de acciones de mecanismos (fundación). Para añadir otro archivo: NOTAS DE INTEGRACIÓN.
import actions from './actions.js';

export const MECHANISM_ACTIONS = { ...actions };

export function registerMechanismAction(id, def) {
  MECHANISM_ACTIONS[id] = def;
}

export default MECHANISM_ACTIONS;
