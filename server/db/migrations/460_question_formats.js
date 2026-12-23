// Unir, ordenar y escribir en los paquetes de profe (docs/FORMATOS.md §5).
//
// `custom_questions` solo admitía dos tipos (CHECK), y SQLite no deja cambiar un CHECK: hay que rehacer la tabla. Se copian
// todas las filas con su id, su orden y sus fechas, y se conserva el contador de ids (uno borrado no se vuelve a dar: podría
// estar en el repaso de alguien). Nadie apunta a esta tabla con una clave foránea, así que quitar la vieja no arrastra nada.
// Todo va en la transacción de db/migrate.js: si se corta a la mitad, la base se queda como estaba. Repetirla no hace nada.
const COLUMNS = 'id, pack_id, position, d, t, q, o, a, x, img, alt, oi, created_at, updated_at';

const NEW_TABLE = `
CREATE TABLE custom_questions_new (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pack_id    INTEGER NOT NULL REFERENCES custom_packs(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  d          INTEGER NOT NULL CHECK (d IN (1, 2, 3)),
  t          TEXT    NOT NULL CHECK (t IN ('multiple', 'truefalse', 'match', 'order', 'write')),
  q          TEXT    NOT NULL,
  o          TEXT,                                     -- JSON: 4 opciones, o las tarjetas de ordenar (en su orden)
  a          TEXT    NOT NULL,                         -- JSON: índice 0-3, true/false o lo que hay que escribir; null al unir y ordenar
  x          TEXT    NOT NULL DEFAULT '',
  img        TEXT,                                     -- las tres de la migración 450
  alt        TEXT,
  oi         TEXT,
  extra      TEXT,                                     -- JSON con lo propio de los formatos nuevos: l, r, li, ri, ends, kind, unit, ok
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`;

export function up(db) {
  if (db.pragma('table_info(custom_questions)').some((column) => column.name === 'extra')) return;
  const lastId = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'custom_questions'").pluck().get();
  db.exec(NEW_TABLE);
  // Una pregunta sin paquete (solo en una base retocada a mano) no se ve en ningún sitio y no dejaría arrancar.
  db.exec(`INSERT INTO custom_questions_new (${COLUMNS}) SELECT ${COLUMNS} FROM custom_questions WHERE pack_id IN (SELECT id FROM custom_packs) ORDER BY id`);
  db.exec('DROP TABLE custom_questions');
  db.exec('ALTER TABLE custom_questions_new RENAME TO custom_questions');
  db.exec('CREATE INDEX idx_custom_questions_pack ON custom_questions (pack_id, position, id)');
  if (lastId === undefined) return;
  db.prepare("DELETE FROM sqlite_sequence WHERE name = 'custom_questions'").run();
  db.prepare("INSERT INTO sqlite_sequence (name, seq) VALUES ('custom_questions', ?)").run(lastId);
}
