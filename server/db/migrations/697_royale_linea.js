// Operation Royale EN LÍNEA (docs/ROYALE-EN-LINEA.md §5). Cada clase tiene su propio árbol de datos, guardado a trozos: una fila por cada cosa de cada colección.
//   royale_nodos  ruta: 'players/u12', 'clanMeta/…'; json: lo que cuelga de ahí. Son los números de cuenta, los nombres de la web y lo que han hecho en línea
//   royale_vivo   las batallas y las colas que había al apagar el servidor. Al arrancar se leen y se borran
// Con la clase se va todo. Lo de una sola persona lo quita services/accountData.js. La versión 23 no mira ninguna de las dos.
export const sql = `
CREATE TABLE IF NOT EXISTS royale_nodos (
  group_id   INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  ruta       TEXT NOT NULL,
  json       TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, ruta)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS royale_vivo (
  group_id   INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  estado     TEXT NOT NULL,
  saved_at   INTEGER NOT NULL
);
`;
