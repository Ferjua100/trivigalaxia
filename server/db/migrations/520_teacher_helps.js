// Ayudas de crucigramas que da el profe (docs/CONTROL.md §1.4 bis, docs/CRUCIGRAMAS.md §6.12). Van aparte de teacher_gifts porque
// aquella solo admite monedas (CHECK coins > 0) y la versión anterior del juego suma sus filas para el tope del día.
//
// Segura sobre una base con datos: solo añade una tabla. Repetirla (base restaurada a mano) no hace nada.
export const sql = `
CREATE TABLE IF NOT EXISTS teacher_help_gifts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id    INTEGER REFERENCES class_groups(id) ON DELETE SET NULL,
  help        TEXT    NOT NULL,                                     -- una de HELP_IDS (shared/crosswords.js)
  amount      INTEGER NOT NULL CHECK (amount > 0),
  reason      TEXT    NOT NULL,                                     -- id de CONTROL.giftReasons
  request_id  TEXT    NOT NULL,                                     -- una fila por alumno; las de un mismo envío lo comparten
  day         TEXT    NOT NULL,                                     -- día de juego (tope diario)
  seen        INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0, 1)),    -- el alumno ya ha visto el aviso
  created_at  INTEGER NOT NULL
);
-- Un doble clic no da dos veces.
CREATE UNIQUE INDEX IF NOT EXISTS idx_teacher_help_gifts_request ON teacher_help_gifts (teacher_id, request_id, user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_help_gifts_user_day ON teacher_help_gifts (user_id, day);
CREATE INDEX IF NOT EXISTS idx_teacher_help_gifts_unseen ON teacher_help_gifts (user_id) WHERE seen = 0;
CREATE INDEX IF NOT EXISTS idx_teacher_help_gifts_group ON teacher_help_gifts (group_id, id);
`;
