// Operation Royale: la partida de cada cuenta y lo que cada profe pone para sus clases (docs/ROYALE.md §4). El juego se juega entero en el
// navegador. Las monedas, las cartas, los cofres y los trofeos son los de aquí: services/royale/ordenes.js (§6).
import { ORDENES, PARTIDA, problema, problemaDeClase } from '../../shared/royale/contrato.js';
import { errors } from '../lib/errors.js';
import { crearPartidaGuardada } from '../lib/partida-guardada.js';
import { crearOrdenes, deSobre } from './royale/ordenes.js';

export default function createRoyaleService(ctx) {
  const sql = {
    clase: ctx.db.prepare(`SELECT ajustes FROM royale_clases c JOIN class_groups g ON g.teacher_id = c.user_id JOIN class_group_members m ON m.group_id = g.id
      WHERE m.user_id = ? ORDER BY c.updated_at DESC LIMIT 1`),
    pon: ctx.db.prepare('INSERT INTO royale_clases (user_id, ajustes, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET ajustes = excluded.ajustes, updated_at = excluded.updated_at'),
  };
  /** Lo que ha puesto el profe de ese alumno, en JSON, o null. Con varios profes, lo último que se puso. */
  const clase = (userId) => (ctx.services.access.opensAll(userId) ? null : sql.clase.get(userId)?.ajustes ?? null);
  const ordenes = crearOrdenes(ctx, { esperas: (userId) => (JSON.parse(clase(userId) ?? '{}').settings?.chestTimers === 'off' ? 'off' : 'normal') });
  return {
    ...crearPartidaGuardada(ctx, { tabla: 'royale_saves', PARTIDA: { maxBytes: ORDENES.maxBytes }, problema, version: (save) => save.schemaVersion, deSobre, une: ordenes.une, sigue: ordenes.sigue }),
    /** Lo de las monedas, para abrir el juego. */
    abre: ordenes.abre,
    clase,
    ponClase(userId, ajustes) {
      if (!ctx.services.access.opensAll(userId)) throw errors.forbidden();
      const why = problemaDeClase(ajustes);
      if (why) throw errors.validation('Esos ajustes no se pueden guardar.', { reason: why });
      sql.pon.run(userId, JSON.stringify(ajustes), ctx.now());
    },
  };
}
