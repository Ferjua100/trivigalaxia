// Camino de niveles (docs/NIVELES.md §4.6): hasta qué nivel está pagada cada cuenta con la tabla de premios nueva
// (shared/levels.js) y la novedad que le queda por ver.
//
//   users.levels_paid   0 = cuenta de antes del Camino, todavía sin ajustar (services/progression.js → settleLevels la
//                       pone al día la primera vez que entra). Las cuentas que crea esta versión nacen con 1; las que
//                       cree una versión anterior del juego (si se vuelve a ella un tiempo) nacen con este 0 y se
//                       ajustan igual al regresar.
//   users.level_news    JSON con el resumen de ese ajuste hasta que el jugador lo ve (POST /api/me/level-news/seen);
//                       NULL = nada que contar.
//
// Segura sobre una base con datos: solo añade dos columnas con su valor por defecto y no toca ninguna fila (no paga
// nada aquí: el pago se hace cuenta a cuenta, cada una en su transacción, al entrar). Repetirla (base restaurada a
// mano, o vuelta a una versión anterior y regreso) no hace nada.
const COLUMNS = {
  levels_paid: 'INTEGER NOT NULL DEFAULT 0',
  level_news: 'TEXT',
};

export function up(db) {
  const existing = new Set(db.pragma('table_info(users)').map((column) => column.name));
  for (const [name, definition] of Object.entries(COLUMNS)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
  }
}
