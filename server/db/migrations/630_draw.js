// Clásicos · Dibuja y adivina (docs/DIBUJA.md §9). Tres tablas nuevas y nada más. Solo añade, y repetirla no hace nada.
export const sql = `
CREATE TABLE IF NOT EXISTS draw_groups (
  group_id   INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  play       TEXT    NOT NULL DEFAULT 'always',     -- 'always' | 'tables' (solo cuando el profe abre mesas) | 'never'
  config     TEXT    NOT NULL DEFAULT '{}',         -- lo último que eligió el profe, para la próxima vez
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS draw_words (
  group_id  INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  day       TEXT    NOT NULL,
  type      TEXT    NOT NULL,
  word      TEXT    NOT NULL,
  times     INTEGER NOT NULL DEFAULT 0,
  hits      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (group_id, day, type, word)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS draw_reports (
  id         INTEGER PRIMARY KEY,
  group_id   INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  by_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  game_id    TEXT    NOT NULL,
  sheet      TEXT    NOT NULL,
  sign       TEXT,                                  -- qué mesa era: 'cohete'…
  word       TEXT    NOT NULL,
  log        TEXT    NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (game_id, sheet)
);
CREATE INDEX IF NOT EXISTS idx_draw_reports_group ON draw_reports (group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_draw_reports_user ON draw_reports (user_id);
CREATE INDEX IF NOT EXISTS idx_draw_reports_by ON draw_reports (by_id);
`;
