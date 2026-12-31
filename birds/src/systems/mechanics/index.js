// Registro de mecánicas de nivel: type → definición ({create, update, destroy, ...ganchos}).
// Los dueños de cada mundo SOLO editan su archivo (world7.js / world8.js).
// Para añadir otro archivo de mecánicas, pídelo en las NOTAS DE INTEGRACIÓN (fundación).
import world7 from './world7.js';
import world8 from './world8.js';
import v3 from './v3.js'; // 3.0: mecánicas de configuración (dueño: mechanics)
// 4.0: un archivo por mundo de la segunda campaña
import v4w9 from './v4w9.js';
import v4w10 from './v4w10.js';
import v4w11 from './v4w11.js';
import v4w12 from './v4w12.js';

export const MECHANICS = { ...v4w9, ...v4w10, ...v4w11, ...v4w12, ...world7, ...world8, ...v3 };

/** Registro en caliente (p.ej. pruebas) */
export function registerMechanic(type, def) {
  MECHANICS[type] = def;
}

export function getMechanic(type) {
  return MECHANICS[type] || null;
}

export default MECHANICS;
