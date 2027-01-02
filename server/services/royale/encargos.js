// LOS ENCARGOS de Operation Royale en línea (docs/ROYALE-EN-LINEA.md §10): lo que ha pasado en una batalla, apuntado en la cuenta de cada uno en cuanto el árbitro lo sabe.
// Se cobra con la partida: el juego lo pide, lo hace al momento como una orden más, y el servidor lo repite con lo que hay AQUÍ. Quien no lo pida, lo tiene igual (`viejos`).
const DIA = 86_400_000;
/** Lo que el juego tiene para cobrarlo él, y enseñarlo. Pasado esto lo cobra el servidor por su cuenta, para que nadie se salte una derrota. */
const ESPERA_MS = 10 * 60_000;
const SE_GUARDAN = 60 * DIA;      // ya cobrados: la misma sala no puede volver a salir, y así tampoco su premio

export function crearEncargos(ctx) {
  const { db } = ctx;
  const sql = {
    pon: db.prepare('INSERT INTO royale_encargos (user_id, clave, que, t) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, clave) DO NOTHING'),
    faltan: db.prepare('SELECT id, que FROM royale_encargos WHERE user_id = ? AND aplicado IS NULL ORDER BY id LIMIT 20'),
    esta: db.prepare('SELECT 1 FROM royale_encargos WHERE user_id = ? AND clave = ?'),
    uno: db.prepare('SELECT id, que FROM royale_encargos WHERE id = ? AND user_id = ? AND aplicado IS NULL'),
    viejos: db.prepare(`SELECT id, que FROM royale_encargos WHERE user_id = ? AND aplicado IS NULL AND t < ? AND json_extract(que, '$.tipo') <> 'cofre' ORDER BY id LIMIT 50`),
    hecho: db.prepare("UPDATE royale_encargos SET aplicado = ?, que = '{}' WHERE id = ?"),
    todos: db.prepare("UPDATE royale_encargos SET aplicado = ?, que = '{}' WHERE user_id = ? AND aplicado IS NULL"),
    limpia: db.prepare('DELETE FROM royale_encargos WHERE user_id = ? AND aplicado < ?'),
    jugado: db.prepare('UPDATE royale_cuentas SET jugado = MAX(COALESCE(jugado, 0), ?) WHERE user_id = ?'),
  };
  const abre = ({ id, que }) => ({ ...JSON.parse(que), id });
  return {
    /** @returns {boolean} false si ya estaba: la misma clave es el mismo encargo */
    pon(userId, clave, que, t = ctx.now()) {
      const nuevo = sql.pon.run(userId, clave, JSON.stringify(que), t).changes === 1;
      if (nuevo && que.tipo === 'batalla') {      // aunque no vuelva a abrir el juego
        sql.jugado.run(t, userId);      // «Última partida»
        if (!que.meFui) ctx.services.events.emit('royale_end', userId, { tipo: que.modo === 'touchdown' ? 'touchdown' : 'batalla', linea: true, gana: que.resultado === 'win', rendida: false });
      }
      return nuevo;
    },
    /** ¿Se ha apuntado ya, cobrado o no? */
    esta: (userId, clave) => sql.esta.get(userId, clave) !== undefined,
    faltan: (userId) => sql.faltan.all(userId).map(abre),
    /** El que pide una orden, si es suyo y aún no se ha cobrado. */
    uno(userId, id) { const fila = Number.isSafeInteger(id) ? sql.uno.get(id, userId) : null; return fila ? abre(fila) : null; },
    /** Menos los cofres de guerra, que los abre cada uno cuando quiere. */
    viejos: (userId) => sql.viejos.all(userId, ctx.now() - ESPERA_MS).map(abre),
    /** Cobrado: de la batalla (contra quién, con quién) no queda nada aquí; solo la clave, para que no se repita. */
    hecho: (id) => { sql.hecho.run(ctx.now(), id); },
    /** Su partida empieza de cero: lo que quedaba por cobrar era de la de antes. */
    olvida(userId) { sql.todos.run(ctx.now(), userId); },
    limpia: (userId) => { sql.limpia.run(userId, ctx.now() - SE_GUARDAN); },
  };
}
