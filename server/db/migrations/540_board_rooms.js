// «El Gran Viaje» en línea (docs/TABLERO-ONLINE.md §7): las salas mientras el servidor está apagado, y nada más. Lo que se gana
// jugando va a las tablas de siempre (game_history, contadores…).
//
// Tabla aparte de saved_rooms y crossword_saved_rooms por lo mismo que aquellas: cada hub vacía la suya entera al arrancar. Como
// ellas, no va en las copias de seguridad (lib/dbCopy.js): lleva nombres de niños.
//
// Segura sobre una base con datos: solo añade una tabla. La versión anterior del juego arranca igual y no la mira.
export const sql = `
CREATE TABLE IF NOT EXISTS board_saved_rooms (
  id        INTEGER PRIMARY KEY,
  version   INTEGER NOT NULL,
  saved_at  INTEGER NOT NULL,
  state     TEXT    NOT NULL                       -- JSON de una sala (realtime/board-lib/restart.js)
);
`;
