// El chat, docs/CLAN.md §15: el chat del clan de la clase (NO es el de los clanes de Operation Royale, que no tienen chat ni tabla propia).
//
//   · clan_chat: cómo está el chat de cada clase. Sin fila no hay chat.
//   · clan_messages: lo que se ha escrito. Caduca (CLAN.chat.keepDays y los otros dos plazos de shared/clan.js).
//   · clan_reports: «Esto no me ha gustado» · clan_limits: a quién le ha quitado algo su profe · clan_reads: por dónde va leyendo cada persona.
//
// Segura sobre una base con datos: solo añade tablas. Repetirla (base restaurada a mano) no hace nada, y una versión anterior del juego no las mira:
// al borrar allí una cuenta o una clase se va también lo suyo de aquí, porque cuelga de ellas.
export const sql = `
CREATE TABLE IF NOT EXISTS clan_chat (                 -- una fila por clase con clan: la crea «Preparar el clan»
  group_id     INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  enabled      INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  text_mode    TEXT    NOT NULL DEFAULT 'phrases' CHECK (text_mode IN ('phrases', 'own')),
  fallback     INTEGER NOT NULL DEFAULT 1 CHECK (fallback IN (0, 1)),       -- §9.1: a frases si pasan 7 días de curso sin mirar
  hours        TEXT    NOT NULL,                        -- JSON de §7.1
  hand_open    INTEGER CHECK (hand_open IN (0, 1)),     -- NULL = nada hecho a mano
  hand_until   INTEGER,                                 -- NULL con hand_open puesto = hasta que lo cambie
  unseen_at    INTEGER,                                 -- primer mensaje de la clase desde que el profe miró por última vez; NULL = nada que mirar
  looked_id    INTEGER NOT NULL DEFAULT 0,              -- hasta qué mensaje dijo «Todo bien»
  pinned_id    INTEGER, pinned_until INTEGER,
  created_at   INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS clan_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,      -- en 'teacher' y 'system', el profe de la clase
  kind         TEXT    NOT NULL CHECK (kind IN ('phrase', 'own', 'emote', 'game', 'help', 'teacher', 'system')),
  body         TEXT    NOT NULL,                        -- phrase: {"id","v"} · emote: id · game: {"game","code","ask"} · own y teacher: texto · help: '' · system: {"id",…}
  status       TEXT    NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'stopped', 'hidden', 'removed', 'self_removed')),
  reason       TEXT, level TEXT,                        -- lo que dijo el filtro: 'help' con 'alta' o 'media', 'rude', 'gossip'…
  look         INTEGER NOT NULL DEFAULT 0 CHECK (look IN (0, 1)),            -- se mandó después de la pregunta: «Échale un ojo»
  reviewed_at  INTEGER,                                 -- el profe ha decidido. Desde entonces, dos quejas ya no lo esconden
  removed_at   INTEGER,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_clan_messages_group ON clan_messages (group_id, id);
CREATE INDEX IF NOT EXISTS idx_clan_messages_user ON clan_messages (user_id, id);
CREATE INDEX IF NOT EXISTS idx_clan_messages_old ON clan_messages (created_at);
CREATE INDEX IF NOT EXISTS idx_clan_messages_open ON clan_messages (group_id, id) WHERE reviewed_at IS NULL AND (look = 1 OR status IN ('stopped', 'hidden'));
CREATE TABLE IF NOT EXISTS clan_reports (               -- «Esto no me ha gustado»
  message_id   INTEGER NOT NULL REFERENCES clan_messages(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  reviewed_at  INTEGER,
  PRIMARY KEY (message_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_reports_user ON clan_reports (user_id, created_at);
CREATE TABLE IF NOT EXISTS clan_limits (                -- no cuelga de la fila de la clase: salir y volver no lo quita
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  own_off      INTEGER NOT NULL DEFAULT 0 CHECK (own_off IN (0, 1)),
  muted        INTEGER NOT NULL DEFAULT 0 CHECK (muted IN (0, 1)),
  muted_until  INTEGER,                                 -- muted = 1 y esto NULL: hasta que lo cambie
  quits_seen   INTEGER NOT NULL DEFAULT 0,              -- §12.1: cuántas personas la habían quitado cuando dijo «Ya lo he hablado»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_limits_user ON clan_limits (user_id);
CREATE TABLE IF NOT EXISTS clan_reads (
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_id      INTEGER NOT NULL DEFAULT 0,
  dot_off      INTEGER NOT NULL DEFAULT 0 CHECK (dot_off IN (0, 1)),         -- «No avisarme»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_reads_user ON clan_reads (user_id);
`;
