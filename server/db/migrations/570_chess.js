// Clásicos · Ajedrez (docs/AJEDREZ.md §8). Dos tablas nuevas y nada más:
//   · chess_games: las partidas de cada persona, para repasarlas y seguirlas. Una fila por persona: si alguien borra su cuenta, la otra conserva la suya
//     sin saber ya con quién fue. Las 50 últimas de cada cual (services/chess.js).
//   · chess_learned: qué pasos y retos ha resuelto. Con la clave, un premio no se cobra dos veces.
//
// Segura sobre una base con datos: solo añade, y repetirla no hace nada. La versión anterior del juego arranca igual y no las mira.
export const sql = `
CREATE TABLE IF NOT EXISTS chess_games (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id    TEXT    NOT NULL,                      -- la de classic_games
  ended_at   INTEGER NOT NULL,
  rival_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  color      TEXT    NOT NULL,                      -- 'w' | 'b'
  result     TEXT    NOT NULL,                      -- 'won' | 'lost' | 'draw' | 'open' (se puede seguir)
  reason     TEXT    NOT NULL,                      -- una de ENDS (shared/clasicos/ajedrez/opciones.js)
  time       TEXT    NOT NULL,                      -- una de TIMES
  help       INTEGER NOT NULL,
  plies      INTEGER NOT NULL,
  moves      TEXT    NOT NULL,                      -- 'e2e4e7e5…': de aquí sale la partida entera
  reviewed   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, game_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_games_user ON chess_games (user_id, ended_at);
CREATE INDEX IF NOT EXISTS idx_chess_games_rival ON chess_games (rival_id);
CREATE TABLE IF NOT EXISTS chess_learned (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item     TEXT    NOT NULL,                        -- id de lección o de reto (content/ajedrez/)
  at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, item)
) WITHOUT ROWID;
`;
