// Las monedas en Operation Royale (docs/ROYALE.md §6): por qué orden va cada cuenta y qué se le ha pagado ya.
//
// Segura sobre una base con datos: solo añade una tabla, y repetirla no hace nada. La versión anterior no la mira. Se descarga y se borra con la cuenta.
export const sql = `
CREATE TABLE IF NOT EXISTS royale_cuentas (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  semilla    TEXT    NOT NULL,                   -- de dónde salen los dados de cada orden: los mismos en el ordenador y aquí
  nace       INTEGER NOT NULL,                   -- cuándo se abrió por primera vez: la partida nueva sale de esa hora
  hechas     INTEGER NOT NULL DEFAULT 0,         -- la última orden hecha: una repetida no cuenta
  mates      INTEGER NOT NULL DEFAULT 0,         -- y la última cuenta contestada que se ha apuntado
  t          INTEGER NOT NULL DEFAULT 0,         -- la hora de esa orden: la siguiente no puede ser de antes
  jugado     INTEGER,                            -- la última vez que jugó: una batalla, un entrenamiento, un reto (lib/lastPlayed.js)
  estado     TEXT    NOT NULL,                   -- lo pagado: hoy, lo que se debe para otro día y cada premio de una sola vez (royale/casa/caja.js)
  updated_at INTEGER NOT NULL
);
`;
