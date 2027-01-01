// Multiplication Royale: la partida de cada cuenta y lo que cada profe pone para sus clases (docs/ROYALE.md §4). El juego se juega entero en el navegador: aquí solo
// se guarda, y no da nada. Cuando se junten sus monedas con las de la web, `limpia` quitará de la partida las suyas y el resto irá en services/royale/ (§6).
import { PARTIDA, problema, problemaDeClase } from '../../shared/royale/contrato.js';
import { errors } from '../lib/errors.js';
import { crearPartidaGuardada } from '../lib/partida-guardada.js';

export default function createRoyaleService(ctx) {
  const sql = {
    clase: ctx.db.prepare(`SELECT ajustes FROM royale_clases c JOIN class_groups g ON g.teacher_id = c.user_id JOIN class_group_members m ON m.group_id = g.id
      WHERE m.user_id = ? ORDER BY c.updated_at DESC LIMIT 1`),
    pon: ctx.db.prepare('INSERT INTO royale_clases (user_id, ajustes, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET ajustes = excluded.ajustes, updated_at = excluded.updated_at'),
  };
  return {
    ...crearPartidaGuardada(ctx, { tabla: 'royale_saves', PARTIDA, problema, version: (save) => save.schemaVersion }),
    /** Lo que ha puesto el profe de ese alumno, en JSON, o null. Con varios profes, lo último que se puso. */
    clase: (userId) => (ctx.services.access.opensAll(userId) ? null : sql.clase.get(userId)?.ajustes ?? null),
    ponClase(userId, ajustes) {
      if (!ctx.services.access.opensAll(userId)) throw errors.forbidden();
      const why = problemaDeClase(ajustes);
      if (why) throw errors.validation('Esos ajustes no se pueden guardar.', { reason: why });
      sql.pon.run(userId, JSON.stringify(ajustes), ctx.now());
    },
  };
}
