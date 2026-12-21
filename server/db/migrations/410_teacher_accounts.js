// Área extras (zona de adultos): «cuenta de profe» (decisión del dueño, SPEC §5 y §10). Solo una cuenta de
// profe puede crear salas del modo clase, y en ellas puede elegir cualquier planeta del juego. Se activa y se
// desactiva SOLO desde la zona de adultos (PATCH /api/adults/teacher).
//
// Segura sobre una base con datos: solo añade una columna con valor por defecto 0 (ninguna cuenta existente
// pasa a ser de profe sola) y no toca ninguna fila. Si la columna ya estuviera (base restaurada a mano), no
// hace nada.
export function up(db) {
  const columns = db.pragma('table_info(users)').map((column) => column.name);
  if (columns.includes('is_teacher')) return;
  db.exec('ALTER TABLE users ADD COLUMN is_teacher INTEGER NOT NULL DEFAULT 0 CHECK (is_teacher IN (0, 1))');
}
