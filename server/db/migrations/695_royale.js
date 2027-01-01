// Multiplication Royale (docs/ROYALE.md §4): la partida de cada cuenta, con la misma forma que la de Multiplica Birds (690_birds.js), y lo que cada profe pone para sus clases.
//
// Segura sobre una base con datos: solo añade dos tablas, y repetirla no hace nada. La versión anterior no las mira. Por la clave foránea entran solas en la
// descarga y en el borrado de la cuenta (services/accountData.js), y en las copias de la base.
export const sql = `
CREATE TABLE IF NOT EXISTS royale_saves (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev        INTEGER NOT NULL,                   -- sube uno con cada escritura: quien parte de otra no puede pisar esta
  writer     TEXT    NOT NULL,                   -- quién escribió la última: cada vez que se abre el juego, uno nuevo
  seq        INTEGER NOT NULL,                   -- … y su número de envío, para que uno repetido o que llegue tarde no cuente
  version    INTEGER NOT NULL,                   -- la del guardado del juego
  save       TEXT    NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS royale_clases (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,      -- el profe
  ajustes    TEXT    NOT NULL,                   -- qué operaciones salen, dificultad, cofres sin espera y eventos (src/persistence/deviceFields.js)
  updated_at INTEGER NOT NULL
);
`;
