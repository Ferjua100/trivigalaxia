// Clásicos · DURACIONES de las mesas (docs/CLASICOS.md §5). Las cifras salen de TABLE_TIMES (shared/clasicos/online.js); las de una jugada,
// del adaptador de cada juego. Los tests las aceleran con `srv.services.tableRooms.setTimings({ scale: 0.01 })`, y un servidor de pruebas,
// con ONLINE_TIME_SCALE (con NODE_ENV=production no se mira).
//
//   *Ms         milisegundos de cada cosa            gameScale   por cuánto se multiplica lo que pide el juego (turno, ventanas, última vuelta, reloj por persona)
//   animScale   lo mismo, con lo que tarda en verse: 0 en los tests, para no esperar
import { TABLE_TIMES } from '../../../shared/clasicos/online.js';

const FACTORS = ['gameScale', 'animScale'];
export const TABLE_TIMINGS = Object.freeze({
  ...Object.fromEntries(Object.entries(TABLE_TIMES).filter(([key]) => key.endsWith('Ms'))),
  slowMs: 15 * 60_000,                // sin reloj, con la misma jugada aunque dé señales: a partir de ahí la otra persona puede guardarla sin pedir permiso
  batchFinishedMs: 15_000,            // una mesa de torneo (`batch`) se cierra sola a los 15 s de acabar (docs/TORNEO-AJEDREZ.md §7.1)
  sweepMs: 30_000,                    // cada cuánto se buscan mesas olvidadas. No se cambia en marcha
  gameScale: 1, animScale: 1,
});

/** Mezcla un parche (`{ scale }` parte de las de siempre, multiplicadas). Lanza con una clave o un valor que no valen. */
export function mergeTimings(current, { scale, ...patch } = {}) {
  const next = scale === undefined ? { ...current } : Object.fromEntries(Object.entries(TABLE_TIMINGS).map(([key, value]) => [key, FACTORS.includes(key) ? scale : Math.max(1, Math.round(value * scale))]));
  for (const [key, value] of Object.entries(patch)) {
    if (!(key in TABLE_TIMINGS) || !Number.isFinite(value) || value < 0) throw new TypeError(`timings: «${key}» = ${value} no es válido`);
    next[key] = value;
  }
  return next;
}
