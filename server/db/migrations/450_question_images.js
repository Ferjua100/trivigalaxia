// Preguntas con imagen (docs/IMAGENES.md §4): imagen de la pregunta y de las respuestas en los paquetes de profe, y las
// fotos que suben los profes (dentro de la base, así entran en la copia de seguridad).
//
// Segura sobre una base con datos: solo añade columnas vacías, una tabla y un índice, y no toca ninguna fila. Repetirla
// (base restaurada a mano) no hace nada.
const COLUMNS = {
  img: 'TEXT',   // referencia de la imagen de la pregunta ('dibujo:gato', 'foto:<id>'); NULL = sin imagen
  alt: 'TEXT',   // qué se ve, si el profe lo ha escrito
  oi: 'TEXT',    // JSON: 4 referencias, en el orden de `o`; NULL = respuestas de texto
};

const TABLES = `
CREATE TABLE IF NOT EXISTS custom_images (
  id          TEXT    PRIMARY KEY,                                            -- 128 bits al azar, en hexadecimal
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,        -- quien la subió
  type        TEXT    NOT NULL CHECK (type IN ('image/jpeg', 'image/webp')),  -- lo comprobado, no lo que decía el navegador
  w           INTEGER NOT NULL,
  h           INTEGER NOT NULL,
  bytes       INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  data        BLOB    NOT NULL
);
-- Lo que ocupan las fotos de cada profe (y el total) se suma sin leer las fotos.
CREATE INDEX IF NOT EXISTS idx_custom_images_user ON custom_images (user_id, bytes);
`;

export function up(db) {
  const existing = new Set(db.pragma('table_info(custom_questions)').map((column) => column.name));
  for (const [name, definition] of Object.entries(COLUMNS)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE custom_questions ADD COLUMN ${name} ${definition}`);
  }
  db.exec(TABLES);
}
