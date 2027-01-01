// Multiplica Birds · LO QUE SE GANA PARA TODA LA WEB: cuánto falta para cada avatar, marco y título con `obtain: { type: 'birds', camino }` (shared/catalog.js).
// Los caminos que ya tienen los adornos los mide progreso.js; aquí están los que solo usan estos.
import { avanceDe } from './progreso.js';

/** Las tablas de «Maestro de las Tablas». */
export const TABLAS = Object.freeze([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

/**
 * @param {{ tipo: string }} camino
 * @param {object} hechos  services/birds.js → hechos()
 * @param {{ jefes: number, bien: number, tablas: Record<number, number> }} cuentas  lo que va sumando services/achievements.js: victorias contra jefes, aciertos y aciertos por tabla
 * @returns {{ llevo: number, de: number }}
 */
export function avancePremio(camino, hechos, cuentas) {
  const de = (llevo, n) => ({ llevo: Math.min(llevo ?? 0, n), de: n }), si = (x) => de(x ? 1 : 0, 1);
  switch (camino.tipo) {
    case 'pajaro': return si(hechos.niveles > 0 && hechos.pajaros.includes(camino.pajaro));      // Rojo se tiene desde el principio: el avatar, al superar un nivel
    case 'legendario': return si(hechos.legendarios.includes(camino.reto));
    case 'legendarios': return de(hechos.legendarios.length, camino.n);
    case 'guaridas': return de(hechos.guaridas.length, camino.n);
    case 'adornos': return de(hechos.adornos, camino.n);
    case 'victorias-jefes': return de(cuentas.jefes, camino.n);
    case 'aciertos': return de(cuentas.bien, camino.n);
    case 'tablas': return de(TABLAS.reduce((n, t) => n + Math.min(camino.n, cuentas.tablas[t] ?? 0), 0), camino.n * TABLAS.length);
    default: return avanceDe(camino, { estrellas: hechos.porNivel, guaridas: hechos.guaridas, dichos: hechos.dichos });
  }
}
