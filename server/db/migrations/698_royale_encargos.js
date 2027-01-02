// Operation Royale en línea: lo que el servidor tiene que dar a cada uno (docs/ROYALE-EN-LINEA.md §10).
//   clave     de qué es: 'rooms/<clase>/<sala>', 'curso:<cuándo>', 'guerra:<semana>'. Con UNIQUE, una batalla solo se apunta una vez, pase lo que pase
//   que       el encargo entero, en JSON · t   cuándo pasó · aplicado   cuándo se cobró; null, todavía no
// Con la cuenta se va todo. La versión 23 no mira esta tabla.
export const sql = `
CREATE TABLE IF NOT EXISTS royale_encargos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clave      TEXT NOT NULL,
  que        TEXT NOT NULL,
  t          INTEGER NOT NULL,
  aplicado   INTEGER,
  UNIQUE (user_id, clave)
);
CREATE INDEX IF NOT EXISTS royale_encargos_pendientes ON royale_encargos (user_id, id) WHERE aplicado IS NULL;
`;
