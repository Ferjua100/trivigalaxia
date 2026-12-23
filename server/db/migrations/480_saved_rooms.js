// Las clases no se cortan al actualizar (docs/AULA.md §4): aquí se guardan las salas online mientras el servidor está
// apagado (server/realtime/lib/restart.js). Al arrancar se recuperan y se borran en la misma transacción, así que con el
// juego encendido la tabla está vacía. No va en las copias de seguridad ni se usa al restaurar una (lib/dbCopy.js).
//
// Segura sobre una base con datos: solo añade una tabla. La versión anterior del juego arranca igual y no la mira.
export const sql = `
CREATE TABLE IF NOT EXISTS saved_rooms (
  id        INTEGER PRIMARY KEY,
  kind      TEXT    NOT NULL CHECK (kind IN ('room', 'queue')),   -- una sala, o la cola de Batalla rápida
  version   INTEGER NOT NULL,                                     -- formato de state (SAVE_VERSION)
  saved_at  INTEGER NOT NULL,                                     -- ms: cuándo se quedó sin nadie dentro
  state     TEXT    NOT NULL                                      -- JSON con las soluciones: nunca al cliente
);
`;
