// «Esta pregunta está mal» (docs/AVISOS.md): lo que avisan los alumnos y lo que el profe apaga o cambia encima del contenido publicado.
//
// Segura sobre una base con datos: solo añade dos tablas, y repetirla (base restaurada a mano) no hace nada. La versión anterior del juego no las
// mira: allí salen las preguntas tal como se publicaron, y al volver a esta los cambios siguen puestos.
export const sql = `
CREATE TABLE IF NOT EXISTS question_reports (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id   TEXT    NOT NULL,                                     -- 'dinero-2-014' o 'custom:12:345'
  pack_id       TEXT    NOT NULL,
  reason        TEXT    NOT NULL,                                     -- id de REPORT_REASONS (shared/question-reports.js)
  content_hash  TEXT    NOT NULL,                                     -- huella de la pregunta que salía al avisar: si cambia, se puede avisar otra vez
  day           TEXT    NOT NULL,                                     -- día de juego (tope diario)
  created_at    INTEGER NOT NULL,
  closed_at     INTEGER,                                              -- el profe ya la ha mirado (null = por mirar)
  PRIMARY KEY (user_id, question_id)
);
CREATE INDEX IF NOT EXISTS idx_question_reports_open ON question_reports (question_id) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_question_reports_question ON question_reports (question_id);
CREATE INDEX IF NOT EXISTS idx_question_reports_user_day ON question_reports (user_id, day);

CREATE TABLE IF NOT EXISTS question_fixes (
  question_id   TEXT    PRIMARY KEY,                                  -- solo de los planetas del juego: las de un paquete se cambian en su editor
  pack_id       TEXT    NOT NULL,
  base_hash     TEXT    NOT NULL,                                     -- huella de la publicada cuando se tocó: si ya no es la misma, manda la publicada
  off           INTEGER NOT NULL DEFAULT 0 CHECK (off IN (0, 1)),
  changes       TEXT,                                                 -- JSON con solo los campos cambiados, o null
  updated_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  CHECK (off = 1 OR changes IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_question_fixes_updated_by ON question_fixes (updated_by);
`;
