// Modo torneo: la Copa Galaxia (docs/TORNEO.md §24.8), en la fila de cada persona.
//   galaxy        0 no · 1 era del equipo que la ganó · 2 lo llevaba: la guarda en su vitrina
//   galaxy_paid   1: ha cobrado las monedas del equipo. Una vez al día
//
// Segura sobre una base con datos: dos columnas nuevas, a 0 en las filas que ya hay. Repetirla no hace nada. Solo depende de la 560. La versión
// anterior del juego escribe nombrando sus columnas y no lee estas.
export function up(db) {
  const has = new Set(db.pragma('table_info(tournament_players)').map(({ name }) => name));
  if (!has.has('galaxy')) db.exec('ALTER TABLE tournament_players ADD COLUMN galaxy INTEGER NOT NULL DEFAULT 0');
  if (!has.has('galaxy_paid')) db.exec('ALTER TABLE tournament_players ADD COLUMN galaxy_paid INTEGER NOT NULL DEFAULT 0');
}
