// Guías (docs/GUIAS.md §4.2): los personajes que pueden salir en lugar de Lumi.
//   users.equipped_guide   el elegido; 'lumi' si no se ha tocado nunca
//   owned_guides           los que tiene cada cuenta (Lumi no se guarda). seen_at NULL = aún no se le ha celebrado
//
// Segura sobre una base con datos: una columna con su valor por defecto y una tabla vacía; no toca ninguna fila (lo que cada cuenta ya
// tenga ganado se le da al entrar, services/guides.js → settle). Repetirla no hace nada. No depende de ninguna migración posterior a la 001:
// da igual que otra con un número menor llegue después. La versión anterior del juego arranca igual y no mira nada de esto.
export function up(db) {
  if (!db.pragma('table_info(users)').some(({ name }) => name === 'equipped_guide')) db.exec("ALTER TABLE users ADD COLUMN equipped_guide TEXT NOT NULL DEFAULT 'lumi'");
  db.exec(`CREATE TABLE IF NOT EXISTS owned_guides (
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    guide_id     TEXT    NOT NULL,                    -- id de shared/guides.js
    source       TEXT    NOT NULL,                    -- level | dailyStreak | maps | bosses | season | shop; con ':antes' si ya lo tenía ganado al entrar
    acquired_at  INTEGER NOT NULL,
    seen_at      INTEGER,
    PRIMARY KEY (user_id, guide_id)
  ) WITHOUT ROWID`);
}
