// Crucigramas (docs/CRUCIGRAMAS.md §6.3). Cinco tablas nuevas y nada más:
//   · crossword_plays: un tablero de un jugador (a medias o terminado) y lo que ya ha cobrado por él.
//   · crossword_sends: los que se envían los amigos, con el resultado de cada uno.
//   · crossword_helps y crossword_help_log: las ayudas guardadas de cada uno y de dónde han salido (§6.12).
//   · crossword_saved_rooms: las salas en línea mientras el servidor está apagado. Va aparte de saved_rooms porque al arrancar
//     aquella se vacía entera y solo admite dos clases de fila. Como ella, no va en las copias de seguridad (lib/dbCopy.js).
//
// Segura sobre una base con datos: solo añade tablas. La versión anterior del juego arranca igual y no las mira.
export const sql = `
CREATE TABLE IF NOT EXISTS crossword_plays (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  play        TEXT    NOT NULL,                    -- 'pirata-07' | 'd-2027-01-15' | 's-123' (uno enviado: crossword_sends.id)
  puzzle      TEXT    NOT NULL,                    -- qué crucigrama es (en los enviados, no coincide con play)
  state       TEXT,                                -- JSON del tablero a medias (lib/crosswordBoard.js); NULL si no hay ninguno
  stars       INTEGER NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),   -- mejor marca; 0 = nunca terminado
  paid_stars  INTEGER NOT NULL DEFAULT 0 CHECK (paid_stars BETWEEN 0 AND 3),
  paid        INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1)),          -- ya se cobró lo que se paga una sola vez
  on_time     INTEGER NOT NULL DEFAULT 0 CHECK (on_time IN (0, 1)),       -- diario terminado en su día (racha)
  times_done  INTEGER NOT NULL DEFAULT 0,
  result      TEXT,                                -- JSON del último final (resumen y premios), para repetirlo si se pierde la respuesta
  done_day    TEXT,                                -- día de juego en que se terminó por primera vez
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, play)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_crossword_plays_recent ON crossword_plays (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS crossword_sends (
  id           INTEGER PRIMARY KEY,
  from_user    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle       TEXT    NOT NULL,
  day          TEXT    NOT NULL,                   -- día de juego del envío (topes)
  from_result  TEXT    NOT NULL,                   -- JSON { stars, helps, told, guessed }
  to_result    TEXT,                               -- NULL = aún no lo ha terminado
  from_gesture INTEGER,                            -- índice de SEND_GESTURES
  to_gesture   INTEGER,
  from_seen    INTEGER NOT NULL DEFAULT 1 CHECK (from_seen IN (0, 1)),    -- quien lo envió ya ha visto lo último
  to_seen      INTEGER NOT NULL DEFAULT 0 CHECK (to_seen IN (0, 1)),
  created_at   INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,
  finished_at  INTEGER,
  CHECK (from_user <> to_user)
);
CREATE INDEX IF NOT EXISTS idx_crossword_sends_to ON crossword_sends (to_user, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_crossword_sends_from ON crossword_sends (from_user, day);
CREATE INDEX IF NOT EXISTS idx_crossword_sends_expires ON crossword_sends (expires_at);

CREATE TABLE IF NOT EXISTS crossword_helps (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind     TEXT    NOT NULL CHECK (kind IN ('letter', 'column', 'sweep', 'word')),
  qty      INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (user_id, kind)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS crossword_help_log (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source      TEXT    NOT NULL,                    -- una de HELP_SOURCES, o 'shop' | 'chest' | 'mission' | 'achievement' | 'teacher'
  ref         TEXT    NOT NULL,                    -- lo que la dio ('pirata-07', 'd-2027-01-15', 'done:12'…): la misma no paga dos veces
  day         TEXT    NOT NULL,                    -- día de juego (topes)
  lot         TEXT    NOT NULL,                    -- JSON { letter: 1 }
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, source, ref)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_crossword_help_log_day ON crossword_help_log (user_id, day, source);

CREATE TABLE IF NOT EXISTS crossword_saved_rooms (
  id        INTEGER PRIMARY KEY,
  version   INTEGER NOT NULL,
  saved_at  INTEGER NOT NULL,
  state     TEXT    NOT NULL                       -- JSON; sin soluciones (el crucigrama va por su id)
);
`;
