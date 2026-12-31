// La partida de Multiplica Birds (docs/BIRDS.md §4), una por cuenta: el guardado del juego tal como él lo escribe, en JSON.
//
// Segura sobre una base con datos: solo añade una tabla, y repetirla no hace nada. La versión anterior no la mira. Por la clave foránea entra sola en la
// descarga y en el borrado de la cuenta (services/accountData.js), y en las copias de la base.
export const sql = `
CREATE TABLE IF NOT EXISTS birds_saves (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  rev        INTEGER NOT NULL,                   -- sube uno con cada escritura: quien parte de otra no puede pisar esta
  writer     TEXT    NOT NULL,                   -- quién escribió la última: cada vez que se abre el juego, uno nuevo
  seq        INTEGER NOT NULL,                   -- … y su número de envío, para que uno repetido o que llegue tarde no cuente
  version    INTEGER NOT NULL,                   -- la del guardado del juego
  save       TEXT    NOT NULL,
  updated_at INTEGER NOT NULL
);
`;
