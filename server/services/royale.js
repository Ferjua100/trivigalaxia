// Operation Royale: la partida de cada cuenta y lo que cada profe pone para sus clases (docs/ROYALE.md §4). El juego se juega entero en el
// navegador. Las monedas, las cartas, los cofres y los trofeos son los de aquí: services/royale/ordenes.js (§6).
import { ORDENES, PARTIDA, problema, problemaDeClase } from '../../shared/royale/contrato.js';
import { errors } from '../lib/errors.js';
import { crearPartidaGuardada } from '../lib/partida-guardada.js';
import { crearEncargos } from './royale/encargos.js';
import { crearOrdenes, deSobre, elMotor } from './royale/ordenes.js';

export default function createRoyaleService(ctx) {
  const sql = {
    clase: ctx.db.prepare(`SELECT ajustes FROM royale_clases c JOIN class_groups g ON g.teacher_id = c.user_id JOIN class_group_members m ON m.group_id = g.id
      WHERE m.user_id = ? ORDER BY c.updated_at DESC LIMIT 1`),
    mia: ctx.db.prepare('SELECT ajustes FROM royale_clases WHERE user_id = ?'),
    pon: ctx.db.prepare('INSERT INTO royale_clases (user_id, ajustes, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET ajustes = excluded.ajustes, updated_at = excluded.updated_at'),
  };
  const profe = (userId) => ctx.services.access.opensAll(userId);
  /** Lo que ha puesto el profe de ese alumno, en JSON, o null. Con varios profes, lo último que se puso. A un profe, lo suyo. */
  const clase = (userId) => (profe(userId) ? sql.mia : sql.clase).get(userId)?.ajustes ?? null;
  const encargos = crearEncargos(ctx);
  const ordenes = crearOrdenes(ctx, { encargos, alCobrar: (...a) => ctx.services.royaleLinea?.premios?.cobrado(...a), esperas: (userId) => (JSON.parse(clase(userId) ?? '{}').settings?.chestTimers === 'off' ? 'off' : 'normal') });
  const partida = crearPartidaGuardada(ctx, { tabla: 'royale_saves', PARTIDA: { maxBytes: ORDENES.maxBytes }, problema, version: (save) => save.schemaVersion, deSobre, une: ordenes.une, sigue: ordenes.sigue });
  return {
    /** Un profe no tiene partida: cada vez que abre es la de todo abierto (abre()), y nada de lo que haga se guarda. Si tenía una de antes, ahí sigue, sin tocar. */
    read: (userId) => (profe(userId) ? { rev: 0, save: null } : partida.read(userId)),
    write: async (userId, envio, body) => (profe(userId) ? { rev: 0 } : partida.write(userId, envio, body)),
    /** Lo de las monedas, para abrir el juego. */
    abre: ordenes.abre,
    /** Lo que el servidor apunta para dar: las batallas en línea, sobre todo (royale/encargos.js). */
    encargos,
    /** Las cuentas del juego, sin pantalla (server/royale/motor.js). */
    motor: elMotor,
    clase,
    /** El profe pone a cero la partida de alguien de su clase (routes/groups.js comprueba que lo es). @returns {boolean} false si aún no ha jugado */
    deCero(userId) {
      const hecho = ctx.tx(() => partida.cambia(userId, () => ordenes.deCero(userId)));
      if (hecho) ctx.gateway.sendToUser(userId, { t: 'royale_cero' });
      return hecho;
    },
    ponClase(userId, ajustes) {
      if (!profe(userId)) throw errors.forbidden();
      const why = problemaDeClase(ajustes);
      if (why) throw errors.validation('Esos ajustes no se pueden guardar.', { reason: why });
      sql.pon.run(userId, JSON.stringify(ajustes), ctx.now());
    },
  };
}
