// GUARDAR la clase en SQLite (docs/ROYALE-EN-LINEA.md §5), a trozos: cada pocos segundos, solo lo que ha cambiado.
// Lo del MOMENTO (salas, colas, quién está) no se guarda mientras se juega: no vale para nada si nadie está. Solo al apagar el servidor, para que una actualización no corte las batallas.
import { en, fuera, normal, partes, pon } from '../../../shared/royale/arbol.js';

export const MOMENTO = new Set(['rooms', 'duoRooms', 'roomIndex', 'duoRoomIndex', 'presence', 'queue', 'draftQueue', 'leagueQueue', 'eventQueue', 'warQueue', 'challenges', 'leagueChallenges', 'duoSolo', 'duoInvites', 'duoMates', 'duoTeams']);

export function creaGuardados(ctx) {
  const { db } = ctx;
  const sql = {
    todos: db.prepare('SELECT ruta, json FROM royale_nodos WHERE group_id = ?'),
    pon: db.prepare('INSERT INTO royale_nodos (group_id, ruta, json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (group_id, ruta) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at'),
    quita: db.prepare('DELETE FROM royale_nodos WHERE group_id = ? AND ruta = ?'),
    existe: db.prepare('SELECT 1 FROM class_groups WHERE id = ?'),
    vivo: db.prepare('INSERT INTO royale_vivo (group_id, estado, saved_at) VALUES (?, ?, ?) ON CONFLICT (group_id) DO UPDATE SET estado = excluded.estado, saved_at = excluded.saved_at'),
    vivos: db.prepare('SELECT group_id AS groupId, estado, saved_at AS savedAt FROM royale_vivo'),
    olvida: db.prepare('DELETE FROM royale_vivo'),
  };

  /** El árbol de una clase, tal como se guardó. */
  function carga(groupId) {
    let arbol = null;
    for (const { ruta, json } of sql.todos.all(groupId)) {
      try { arbol = pon(arbol, partes(ruta), normal(JSON.parse(json), 0)); } catch (error) { ctx.log.error(`royale: no se puede leer ${ruta} de la clase ${groupId}:`, error); }
    }
    return arbol;
  }

  /** Lo que lleva apuntado lo que ha cambiado de una clase. Se engancha a su almacén. */
  function vigila(groupId, codigo, almacen) {
    const cambiadas = new Set();
    /** En qué fila va: por cada cosa de cada colección. Lo que cuelga del código de la clase, un paso más abajo: si no, sería todo una sola fila. */
    const filasDe = (camino, antes) => {
      const hondo = camino[1] === codigo ? 3 : 2;
      if (camino.length >= hondo) return [camino.slice(0, hondo).join('/')];
      const claves = new Set([...Object.keys(en(antes, camino) ?? {}), ...Object.keys(en(almacen.datos, camino) ?? {})]);
      return [...claves].flatMap((clave) => filasDe([...camino, clave], antes));
    };
    almacen.ganchos.push({
      despues(auth, sets, antes) {
        for (const [camino] of sets) if (camino.length && !MOMENTO.has(camino[0])) for (const fila of filasDe(camino, antes)) cambiadas.add(fila);
      },
    });
    return {
      hayAlgo: () => cambiadas.size > 0,
      vacia() {
        if (!cambiadas.size) return;
        ctx.tx(() => {
          if (!sql.existe.get(groupId)) return;      // la clase se ha borrado: sus filas se fueron con ella
          for (const ruta of cambiadas) {
            const valor = en(almacen.datos, partes(ruta));
            if (valor === null) sql.quita.run(groupId, ruta); else sql.pon.run(groupId, ruta, JSON.stringify(fuera(valor)), ctx.now());
          }
        });
        cambiadas.clear();
      },
    };
  }

  return {
    carga, vigila,
    /** Al apagar: lo del momento de una clase, y lo que se le añada: lo que cada uno dejó dicho, las batallas. */
    guardaVivo(groupId, almacen, masCosas) {
      if (!sql.existe.get(groupId)) return;
      const momento = Object.fromEntries([...MOMENTO].map((clave) => [clave, fuera(en(almacen.datos, [clave]))]).filter(([, valor]) => valor !== null));
      sql.vivo.run(groupId, JSON.stringify({ momento, ...masCosas }), ctx.now());
    },
    /** Al arrancar: lo que quedó en marcha. Se borra al leerlo, para no recuperarlo dos veces. */
    recogeVivos() {
      const filas = sql.vivos.all();
      if (filas.length) sql.olvida.run();
      return filas;
    },
    nombreDe: db.prepare('SELECT name FROM class_groups WHERE id = ?').pluck(),
  };
}
