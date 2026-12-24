// Mensajes secretos (docs/CRUCIGRAMAS.md §12.6): lo que un alumno manda a un amigo dentro de un crucigrama, y lo que el filtro ha parado.
//   · crossword_messages: cada mensaje. Los enviados llevan su tablero; su envío es una fila de crossword_sends con puzzle 'm-<id>'.
//   · crossword_message_groups: las clases en las que estaban los dos al escribirlo (o solo quien pide ayuda: both = 0). Decide qué profe lo
//     ve, y guarda si esa clase ya lo ha visto: que un profe pulse «Ya lo he visto» no le quita el aviso a otro.
//   · crossword_message_stops: alumnos a los que un profe ha parado los mensajes. Va por clase y alumno, sin colgar de su sitio en
//     ella: así salirse no lo quita, ni volver a entrar.
//   · crossword_message_quiet: «Esto no me ha gustado». A user_id no le llega nada de other_id. Va aparte del mensaje, que se borra a los 60 días:
//     una queja sin revisar no caduca con él.
//   · class_group_members.message_ok_at: el visto bueno del profe para escribir con sus palabras. Va en la fila de la clase para que salir (o que lo
//     quiten) y volver a entrar lo pierda, también desde una versión del juego que no lo conoce. Quien ya estaba en una clase queda sin él.
//
// El disparador borra con cada mensaje su envío y la jugada de quien lo recibió, que lleva el texto. Está en la base y no en el
// programa para que valga también si la cuenta se borra desde una versión del juego que no conoce estas tablas.
//
// Segura sobre una base con datos: añade tablas y tres columnas. Repetirla (base restaurada a mano) no hace nada.
const sql = `
CREATE TABLE IF NOT EXISTS crossword_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT    NOT NULL CHECK (status IN ('sent', 'stopped')),
  own          INTEGER NOT NULL CHECK (own IN (0, 1)),   -- 1 = con sus palabras; 0 = uno de los preparados
  classmates   INTEGER NOT NULL DEFAULT 0 CHECK (classmates IN (0, 1)),   -- 1 = solo entre compañeros de clase: con sus palabras, y los preparados de cariño
  text         TEXT    NOT NULL,                         -- enviado, el que se lee en el tablero; parado, tal como se escribió
  reason       TEXT,                                     -- parado: motivo del filtro (lib/messageFilter.js)
  level        TEXT,                                     -- 'alta' | 'media', solo si parece que pide ayuda
  map          TEXT,                                     -- enviado: el fondo elegido
  board        TEXT,                                     -- enviado: JSON con el tablero y sus pistas (lib/messagePuzzle.js). Lleva la solución
  phrase       TEXT,                                     -- enviado: lo que dice Lumi al descubrirlo
  send_id      INTEGER,                                  -- enviado: crossword_sends.id (el envío se va antes que el mensaje)
  solved_at    INTEGER,
  reported_at  INTEGER,                                  -- quien lo recibió ha pulsado «Esto no me ha gustado»
  reviewed_at  INTEGER,                                  -- lo han visto ya en todas sus clases (crossword_message_groups.reviewed_at)
  held         TEXT,                                     -- enviado, pero no le ha llegado: 'report' (había una queja) | 'stop' (el profe paró sus mensajes) | 'class' (ya no comparten clase)
  created_at   INTEGER NOT NULL,
  CHECK (from_user <> to_user)
);
CREATE INDEX IF NOT EXISTS idx_crossword_messages_pair ON crossword_messages (from_user, to_user, id);
CREATE INDEX IF NOT EXISTS idx_crossword_messages_to ON crossword_messages (to_user, id);
CREATE INDEX IF NOT EXISTS idx_crossword_messages_created ON crossword_messages (created_at);

CREATE TABLE IF NOT EXISTS crossword_message_groups (
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  message_id  INTEGER NOT NULL REFERENCES crossword_messages(id) ON DELETE CASCADE,
  both        INTEGER NOT NULL DEFAULT 1 CHECK (both IN (0, 1)),   -- 0 = solo está en la clase quien lo escribió
  reviewed_at INTEGER,                                   -- su profe ha visto la queja o la petición de ayuda
  PRIMARY KEY (group_id, message_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_crossword_message_groups_message ON crossword_message_groups (message_id);

CREATE TABLE IF NOT EXISTS crossword_message_stops (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, group_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_crossword_message_stops_group ON crossword_message_stops (group_id);

CREATE TABLE IF NOT EXISTS crossword_message_quiet (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- quien se ha quejado
  other_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- de quién no le llega nada
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, other_id),
  CHECK (user_id <> other_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_crossword_message_quiet_other ON crossword_message_quiet (other_id);

CREATE TRIGGER IF NOT EXISTS crossword_message_removed AFTER DELETE ON crossword_messages WHEN OLD.send_id IS NOT NULL
BEGIN
  DELETE FROM crossword_plays WHERE user_id = OLD.to_user AND play = 's-' || OLD.send_id;
  DELETE FROM crossword_sends WHERE id = OLD.send_id;
END;
`;

/** @param {import('better-sqlite3').Database} db */
export function up(db) {
  db.exec(sql);
  const add = (table, column, type) => {
    if (!db.pragma(`table_info(${table})`).some(({ name }) => name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };
  // No está en la vista de quien lo recibió: se quejó, o no le ha llegado. Quien lo mandó lo sigue viendo igual.
  add('crossword_sends', 'to_hidden', 'INTEGER NOT NULL DEFAULT 0 CHECK (to_hidden IN (0, 1))');
  // Gestos que no se le enseñan a quien iban, por una queja: 1, el de quien lo mandó; 2, el de quien lo recibió; 3, los dos. Quien lo hizo lo ve igual.
  add('crossword_sends', 'gesture_held', 'INTEGER NOT NULL DEFAULT 0');
  add('class_group_members', 'message_ok_at', 'INTEGER');
}
