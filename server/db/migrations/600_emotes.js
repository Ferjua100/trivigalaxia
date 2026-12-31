// Emotes (docs/EMOTES.md §12): los que tiene cada cuenta y los ocho de su rueda.
//   · owned_emotes: uno por emote conseguido. Los de entrada no se guardan: los tiene todo el mundo. Sin CHECK del id: el catálogo está en
//     shared/emotes.js, y uno que se retire se conserva.
//   · users.emote_wheel: JSON con 8 ids; NULL = los de entrada.
//
// Va antes que la del chat del clan (590) y puede publicarse sin ella: cada una se aplica por su nombre y no toca nada de las otras.
// Segura sobre una base con datos: añade una tabla vacía y una columna. Repetirla (base restaurada a mano) no hace nada.
const sql = `
CREATE TABLE IF NOT EXISTS owned_emotes (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emote_id    TEXT    NOT NULL,
  source      TEXT    NOT NULL,       -- logro | cuenta | nivel | deberes | repaso | globo | ayudar | tienda | cofre | clan…; con ':antes' si ya lo tenía ganado al llegar los emotes
  acquired_at INTEGER NOT NULL,
  seen_at     INTEGER,                -- cuándo se le enseñó; NULL = por celebrar
  PRIMARY KEY (user_id, emote_id)
) WITHOUT ROWID;
`;

/** @param {import('better-sqlite3').Database} db */
export function up(db) {
  db.exec(sql);
  if (!db.pragma('table_info(users)').some(({ name }) => name === 'emote_wheel')) db.exec('ALTER TABLE users ADD COLUMN emote_wheel TEXT');
}
