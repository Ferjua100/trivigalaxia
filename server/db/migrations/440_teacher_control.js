// Panel del profe (docs/CONTROL.md): paquetes del profe en la tienda y monedas de premio. Los interruptores
// (planetas, modos, dificultades) no necesitan tabla: van en app_kv, clave 'teacher:control'.
//
// Segura sobre una base con datos: solo añade columnas, tablas e índices y no toca ninguna fila. Repetirla (base
// restaurada a mano) no hace nada.
const COLUMNS = {
  store_price: 'INTEGER CHECK (store_price >= 0)',                         // monedas; NULL = nunca se ha puesto precio
  store_on: 'INTEGER NOT NULL DEFAULT 0 CHECK (store_on IN (0, 1))',       // encendido: se ve, se compra y se juega
  store_since: 'INTEGER',                                                  // ms: primera vez que se puso en la tienda
};

const TABLES = `
CREATE INDEX IF NOT EXISTS idx_custom_packs_store ON custom_packs (id) WHERE store_on = 1;

-- Paquetes de profe que ha comprado cada alumno.
CREATE TABLE IF NOT EXISTS owned_custom_packs (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id     INTEGER NOT NULL REFERENCES custom_packs(id) ON DELETE CASCADE,
  price_paid  INTEGER NOT NULL DEFAULT 0 CHECK (price_paid >= 0),   -- monedas: se devuelven si se borra el paquete
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, pack_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_owned_custom_packs_pack ON owned_custom_packs (pack_id);

-- Monedas de premio: una fila por alumno. Las de un mismo envío comparten request_id.
CREATE TABLE IF NOT EXISTS teacher_gifts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id    INTEGER REFERENCES class_groups(id) ON DELETE SET NULL,
  coins       INTEGER NOT NULL CHECK (coins > 0),
  reason      TEXT    NOT NULL,                                     -- id de CONTROL.giftReasons
  request_id  TEXT    NOT NULL,
  day         TEXT    NOT NULL,                                     -- día de juego (tope diario)
  seen        INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0, 1)),    -- el alumno ya ha visto el aviso
  created_at  INTEGER NOT NULL
);
-- Un doble clic no paga dos veces.
CREATE UNIQUE INDEX IF NOT EXISTS idx_teacher_gifts_request ON teacher_gifts (teacher_id, request_id, user_id);
CREATE INDEX IF NOT EXISTS idx_teacher_gifts_user_day ON teacher_gifts (user_id, day);
CREATE INDEX IF NOT EXISTS idx_teacher_gifts_unseen ON teacher_gifts (user_id) WHERE seen = 0;
CREATE INDEX IF NOT EXISTS idx_teacher_gifts_group ON teacher_gifts (group_id, id);
`;

export function up(db) {
  const existing = new Set(db.pragma('table_info(custom_packs)').map((column) => column.name));
  for (const [name, definition] of Object.entries(COLUMNS)) {
    if (!existing.has(name)) db.exec(`ALTER TABLE custom_packs ADD COLUMN ${name} ${definition}`);
  }
  db.exec(TABLES);
}
