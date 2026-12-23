// Preguntas con sonido (docs/SONIDO.md §5): sonido de cada pregunta en los paquetes de profe, y los sonidos que graban o
// suben los profes (dentro de la base, así entran en la copia de seguridad).
//
// Segura sobre una base con datos: solo añade columnas vacías, una tabla y un índice, y no toca ninguna fila. Repetirla
// (base restaurada a mano) no hace nada.
const COLUMNS = {
  snd: 'TEXT',   // referencia del sonido ('voz-en:umbrella', 'audio:<id>'); NULL = sin sonido
  say: 'TEXT',   // qué se oye, escrito por el profe
};

const TABLES = `
CREATE TABLE IF NOT EXISTS custom_sounds (
  id          TEXT    PRIMARY KEY,                                      -- 128 bits al azar, en hexadecimal
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- quien lo subió
  ms          INTEGER NOT NULL,                                         -- lo que dura, contado de sus muestras
  bytes       INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  data        BLOB    NOT NULL                                          -- WAV mono de 16 kHz, montado por el servidor
);
-- Lo que ocupan los sonidos de cada profe (y el total) se suma sin leerlos.
CREATE INDEX IF NOT EXISTS idx_custom_sounds_user ON custom_sounds (user_id, bytes);
`;

export function up(db) {
  const existing = new Set(db.pragma('table_info(custom_questions)').map((column) => column.name));
  for (const [name, definition] of Object.entries(COLUMNS)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE custom_questions ADD COLUMN ${name} ${definition}`);
  }
  db.exec(TABLES);
}
