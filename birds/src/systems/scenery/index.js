// Registro de ambientes de escenario (fundación). Para añadir otro archivo: NOTAS DE INTEGRACIÓN.
import ambient from './ambient.js';

export const AMBIENTS = { ...ambient };

export function registerAmbient(id, def) {
  AMBIENTS[id] = def;
}

export default AMBIENTS;
