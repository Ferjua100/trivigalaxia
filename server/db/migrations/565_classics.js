// Clásicos (docs/CLASICOS.md §8.1). Siete tablas nuevas y nada más:
//   · classic_saved_tables: las mesas mientras el servidor está apagado (tables-lib/restart.js). Lleva nombres de niños: no va en ninguna copia de
//     seguridad (lib/dbCopy.js, fullRoomTables).
//   · classic_games: una fila por persona y partida. `game_id` es al azar y uno por partida: con el UNIQUE, nadie cobra dos veces la misma.
//   · classic_pairs: cuántas partidas de dos (`games`) y cuántas operaciones (`ops`) han cobrado HOY juntos. Se vacía cada día.
//   · calc_stats, calc_facts, calc_resisted, calc_track: el cálculo mental, para el profe y para quien juega. No tocan las tablas del Trivial.
//
// Segura sobre una base con datos: solo añade tablas, y repetirla no hace nada. No depende de ninguna migración posterior a la 001. La versión anterior
// del juego arranca igual y no las mira, pero sus copias SÍ se llevarían classic_saved_tables: antes de volver atrás hay que vaciarla.
export const sql = `
CREATE TABLE IF NOT EXISTS classic_saved_tables (
  id        INTEGER PRIMARY KEY,
  version   INTEGER NOT NULL,
  saved_at  INTEGER NOT NULL,
  state     TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS classic_games (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id      TEXT    NOT NULL,
  game         TEXT    NOT NULL,                    -- 'cards'
  variant      TEXT    NOT NULL,                    -- 'classic' | 'calc'
  day          TEXT    NOT NULL,                    -- día de juego en que acabó
  ended_at     INTEGER NOT NULL,
  duration_ms  INTEGER NOT NULL,
  players      INTEGER NOT NULL,
  left_cards   INTEGER,                             -- las que le quedaban; NULL si se fue
  points       INTEGER,                             -- los suyos, en una partida a puntos; NULL en las de una ronda
  won          INTEGER NOT NULL,
  reason       TEXT    NOT NULL,                    -- empty | clock | stuck | alone | broken; 'left' si se fue a mitad
  paid_win     INTEGER NOT NULL,                    -- ha cobrado la victoria (cinco al día)
  coins        INTEGER NOT NULL,                    -- lo que se llevó, con lo de subir de nivel si subió
  xp           INTEGER NOT NULL,
  calc_right   INTEGER NOT NULL DEFAULT 0,
  calc_total   INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, game_id)
);
CREATE INDEX IF NOT EXISTS idx_classic_games_user ON classic_games (user_id, day);
CREATE TABLE IF NOT EXISTS classic_pairs (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rival_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day       TEXT    NOT NULL,
  games     INTEGER NOT NULL,
  ops       INTEGER NOT NULL,
  PRIMARY KEY (user_id, rival_id, day)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_classic_pairs_rival ON classic_pairs (rival_id);
CREATE TABLE IF NOT EXISTS calc_stats (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day       TEXT    NOT NULL,
  skill     TEXT    NOT NULL,                       -- una de SKILLS (shared/clasicos/calculo.js)
  level     INTEGER NOT NULL,                       -- curso de la OPERACIÓN, no el de quien la hace
  answers   INTEGER NOT NULL DEFAULT 0,
  correct   INTEGER NOT NULL DEFAULT 0,
  timeouts  INTEGER NOT NULL DEFAULT 0,             -- de las falladas, las que se quedaron sin tiempo (los cortes de internet no se apuntan)
  total_ms  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day, skill, level)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_facts (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  fact     TEXT    NOT NULL,                        -- '7x8', el menor delante. 44 como mucho por persona; suma sus divisiones
  answers  INTEGER NOT NULL DEFAULT 0,
  correct  INTEGER NOT NULL DEFAULT 0,
  recent   TEXT    NOT NULL DEFAULT '',             -- las 8 últimas, '11011011': 1 bien, 0 mal, la de ahora al final
  last_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, fact)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_resisted (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key      TEXT    NOT NULL,
  op       TEXT    NOT NULL,                        -- JSON: la operación entera, para el truco y para corregir el repaso
  misses   INTEGER NOT NULL,
  streak   INTEGER NOT NULL DEFAULT 0,              -- seguidas bien desde el último fallo; a las dos, fuera
  last_at  INTEGER NOT NULL,                        -- el último fallo
  PRIMARY KEY (user_id, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS calc_track (
  user_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  grade    INTEGER NOT NULL,                        -- el curso que tenía al guardarlo: si cambia, se empieza de nuevo
  base     INTEGER NOT NULL,                        -- el nivel que ha elegido
  level    INTEGER NOT NULL,                        -- el que le sale ahora
  step     INTEGER NOT NULL
);
`;
