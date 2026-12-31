// Clásicos · Torneo de ajedrez (docs/TORNEO-AJEDREZ.md §9.1). Tres tablas nuevas y nada más:
//   · chess_tournaments: el torneo, con lo que se eligió al crearlo, por dónde va y, si está abierto ahora, `live`. `cup`: quiénes juegan el cuadro.
//   · chess_tournament_players: quién está apuntado, su número para el último desempate, y al acabar, su puesto (1, 2 o 3) y lo que ha cobrado.
//   · chess_tournament_games: UNA LÍNEA POR PARTIDA (o por descanso) y ronda. Los puntos no se guardan: se cuentan de aquí.
//
// OJO AL LEERLA: una falta NO tiene línea. Se rehacen siempre con fromBase() de shared/clasicos/ajedrez/torneo.js, que además se salta las cortitas
// (cup = 'short'); y los puestos del cuadro salen solo de las rondas de antes, con before(log, rounds). Solo la leen tournament-chess-lib/store.js y
// services/chessTournaments.js, por esa función. Sin nombres: solo identificadores.
//
// Segura sobre una base con datos: solo añade, y repetirla no hace nada. La versión anterior del juego arranca igual y no las mira. No depende de
// ninguna migración posterior a la 430 (class_groups): si al juntar ramas el 640 está cogido, vale el siguiente número libre.
export const sql = `
CREATE TABLE IF NOT EXISTS chess_tournaments (
  id           INTEGER PRIMARY KEY,
  kind         TEXT    NOT NULL CHECK (kind IN ('class','friends')),
  host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  group_id     INTEGER REFERENCES class_groups(id) ON DELETE SET NULL,
  title        TEXT    NOT NULL DEFAULT '',            -- se vacía al borrar la cuenta de quien lo creó
  mode         TEXT    NOT NULL CHECK (mode IN ('days','today')),
  days         TEXT    NOT NULL DEFAULT '',            -- '24': martes y jueves
  per_day      INTEGER NOT NULL DEFAULT 1,
  rounds       INTEGER,                                -- las de antes del cuadro; NULL hasta la ronda 1
  lesson       INTEGER NOT NULL DEFAULT 45,            -- lo que dura la clase, de timbre a timbre (§4.3)
  minutes      INTEGER NOT NULL,
  help         INTEGER NOT NULL DEFAULT 1,
  state        TEXT    NOT NULL DEFAULT 'waiting',     -- 'waiting' | 'playing' | 'done' | 'stopped'
  round        INTEGER NOT NULL DEFAULT 0,             -- la última empezada; cuenta de corrido, también en semifinales y final
  live         TEXT,                                   -- abierto ahora: JSON con código, momento y pausa. NULL: cerrado
  cup          TEXT,                                   -- '{"semis":[[12,31],[4,9]],"final":[4,12],"minutes":10,"missed":[]}': en cada pareja, la primera llegó por delante; missed, quien se ganó un sitio y no vino. NULL hasta hacer el cuadro
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  finished_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_chess_tournaments_host ON chess_tournaments (host_user_id, state);
CREATE INDEX IF NOT EXISTS idx_chess_tournaments_group ON chess_tournaments (group_id, state);
CREATE TABLE IF NOT EXISTS chess_tournament_players (
  tournament_id INTEGER NOT NULL REFERENCES chess_tournaments(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  luck          INTEGER NOT NULL,                      -- para el último empate (§4.6)
  gone          INTEGER NOT NULL DEFAULT 0,
  place         INTEGER,                               -- 1, 2 o 3 (terceras, normalmente dos); de ahí para atrás no se guarda
  paid          INTEGER NOT NULL DEFAULT 0,            -- 0 nada · 1 terminar · 2 terminar y copa
  finished_at   INTEGER,
  PRIMARY KEY (tournament_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_tournament_players_user ON chess_tournament_players (user_id, finished_at);
CREATE TABLE IF NOT EXISTS chess_tournament_games (
  tournament_id INTEGER NOT NULL REFERENCES chess_tournaments(id) ON DELETE CASCADE,
  round         INTEGER NOT NULL,
  n             INTEGER NOT NULL,                      -- tablero; 0, quien descansa. Una cortita, 100 + el de su partida
  cup           TEXT    NOT NULL DEFAULT '',           -- '' | 'semi' | 'final' | 'short' (la cortita: no da puntos, y fromBase la salta)
  white_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  black_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  state         TEXT    NOT NULL,                      -- 'playing' | 'saved' | 'done' | 'rest'
  result        TEXT,                                  -- 'w' | 'b' | 'draw'
  reason        TEXT,                                  -- una de ENDS
  moves         TEXT    NOT NULL DEFAULT '',
  bank_w        INTEGER,                               -- lo que le quedaba a cada reloj, ms
  bank_b        INTEGER,
  game_id       TEXT,                                  -- la de classic_games y chess_games: para corregir «ganada» y para no cobrar dos veces
  extra         TEXT    NOT NULL DEFAULT '',           -- mientras se juega: jugadas y tiempo de hoy y propuestas gastadas. Al acabar, vacío
  started_at    INTEGER,
  ended_at      INTEGER,                               -- lo que ha durado de verdad: con esto se corrigen los minutos propuestos (§17)
  PRIMARY KEY (tournament_id, round, n)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_chess_tournament_games_white ON chess_tournament_games (white_id);
CREATE INDEX IF NOT EXISTS idx_chess_tournament_games_black ON chess_tournament_games (black_id);
`;
