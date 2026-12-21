// Área extras («Mis clases», docs/CLASES.md): grupos permanentes del profe, sus alumnos, los deberes y los
// intentos de cada alumno.
//
// Segura sobre una base con datos: solo crea tablas e índices nuevos y no toca ninguna fila ni columna que ya
// exista. Con IF NOT EXISTS, repetirla (base restaurada a mano) no hace nada.
//
// Todas cuelgan de users con ON DELETE CASCADE (directamente o a través del grupo): la exportación y el borrado
// de cuenta (services/accountData.js) leen esas claves del esquema.
export const sql = `
CREATE TABLE IF NOT EXISTS class_groups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  grade       INTEGER CHECK (grade BETWEEN 1 AND 6),   -- NULL = sin curso
  color       TEXT    NOT NULL,
  code        TEXT    NOT NULL UNIQUE,                 -- código para unirse (6 caracteres)
  join_open   INTEGER NOT NULL DEFAULT 1 CHECK (join_open IN (0, 1)),
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_class_groups_teacher ON class_groups (teacher_id, id);

CREATE TABLE IF NOT EXISTS class_group_members (
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alias       TEXT,                                    -- «nombre en clase»: lo pone el profe y solo lo ve él
  joined_at   INTEGER NOT NULL,
  joined_day  TEXT    NOT NULL,                        -- día de juego: el seguimiento cuenta desde aquí
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_class_group_members_user ON class_group_members (user_id);

CREATE TABLE IF NOT EXISTS homework (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id       INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  title          TEXT    NOT NULL,
  difficulty     INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 4),
  question_count INTEGER NOT NULL CHECK (question_count > 0),
  due_day        TEXT    NOT NULL,                     -- último día de plazo, incluido
  repeatable     INTEGER NOT NULL DEFAULT 1 CHECK (repeatable IN (0, 1)),
  closed_at      INTEGER,                              -- NULL = abiertos
  created_at     INTEGER NOT NULL,
  pack_ids       TEXT    NOT NULL,                     -- JSON
  packs          TEXT    NOT NULL,                     -- JSON: copia del nombre y el aspecto de los paquetes
  question_ids   TEXT    NOT NULL,                     -- JSON
  questions      TEXT    NOT NULL                      -- JSON: copia de las preguntas (con la solución)
);
CREATE INDEX IF NOT EXISTS idx_homework_group ON homework (group_id, closed_at, due_day);

CREATE TABLE IF NOT EXISTS homework_attempts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  homework_id    INTEGER NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  number         INTEGER NOT NULL CHECK (number > 0),
  correct        INTEGER NOT NULL DEFAULT 0,
  total          INTEGER NOT NULL,
  score          INTEGER NOT NULL DEFAULT 0,
  late           INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  started_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  finished_at    INTEGER,                              -- NULL = a medias
  question_order TEXT    NOT NULL,                     -- JSON: ids en el orden de este alumno
  answers        TEXT    NOT NULL DEFAULT '[]',        -- JSON [{ id, answer (índice ORIGINAL | booleano | null), correct, ms }]
  UNIQUE (homework_id, user_id, number)
);
-- Lleva todo lo que piden los listados: así 60 alumnos x 200 deberes no leen las columnas JSON.
CREATE INDEX IF NOT EXISTS idx_homework_attempts_summary ON homework_attempts (homework_id, user_id, number, finished_at, correct, total, late);
CREATE INDEX IF NOT EXISTS idx_homework_attempts_user ON homework_attempts (user_id, homework_id);
-- Como mucho un intento a medias por alumno y deber.
CREATE UNIQUE INDEX IF NOT EXISTS idx_homework_attempts_open ON homework_attempts (homework_id, user_id) WHERE finished_at IS NULL;
`;
