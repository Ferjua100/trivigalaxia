// El clan de la clase, docs/CLAN.md §15: escudo, nombre, energía, misiones y votación (NO son los clanes de Operation Royale, que son equipos dentro de la clase).
//
//   · clans: una fila por clase con el clan preparado. Sin fila no hay clan: así nace apagado en cada clase.
//   · clan_people: lo que cada persona ha visto · clan_days: las partidas de cada día, hasta 5, que dan la energía.
//   · clan_step_share y clan_mission_share: solo para los topes de cada persona. No salen por ninguna ruta, ni para su profe.
//   · clan_missions, clan_rewards y clan_votes.
//
// La energía es REAL porque va de media en media unidad. Segura sobre una base con datos: solo añade tablas. Repetirla no hace nada, y una versión
// anterior del juego no las mira.
export const sql = `
CREATE TABLE IF NOT EXISTS clans (                      -- la crea «Preparar el clan». Sin fila no hay clan
  group_id     INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  enabled      INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  shield       TEXT, name_id TEXT,                      -- NULL: los de salida
  step         INTEGER NOT NULL DEFAULT 0,              -- pasos del planeta. Solo sube
  energy       REAL    NOT NULL DEFAULT 0,              -- la del paso en marcha
  step_cost    REAL    NOT NULL,                        -- fijado al empezar el paso; solo puede bajar
  step_at      INTEGER NOT NULL,                        -- cuándo empezó el paso: a los 14 días se completa solo
  vote_state   TEXT    NOT NULL DEFAULT 'none' CHECK (vote_state IN ('none', 'open', 'closed')),
  vote_until   INTEGER,                                 -- NULL con vote_state 'open': hasta que la cierre
  created_at   INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS clan_people (                -- lo que cada persona ha visto de cada clan
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  welcomed_at  INTEGER,                                 -- pasó por la bienvenida: desde aquí la ven los demás
  step_seen    INTEGER NOT NULL DEFAULT 0,              -- hasta qué paso se le ha enseñado «¡El planeta ha crecido!»
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_people_user ON clan_people (user_id);
CREATE TABLE IF NOT EXISTS clan_days (                  -- por persona, no por clan. 35 días
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          TEXT    NOT NULL,
  games        INTEGER NOT NULL CHECK (games BETWEEN 1 AND 5),               -- se para en 5: más no se apunta
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS clan_step_share (            -- solo para el tope de medio paso. Se vacía en cada paso y no sale por ninguna ruta
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  energy       REAL    NOT NULL,
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_step_share_user ON clan_step_share (user_id);
CREATE TABLE IF NOT EXISTS clan_missions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  slot         TEXT    NOT NULL CHECK (slot IN ('big', 'short')),
  mission      TEXT    NOT NULL,                        -- id de server/data/clanMissions.js
  goal         TEXT    NOT NULL,                        -- JSON por partes: {"trivial":28,"crosswords":28,"classics":28}
  progress     TEXT    NOT NULL,                        -- JSON, las mismas partes
  share        TEXT    NOT NULL,                        -- JSON: tope de cada persona en cada parte
  started_day  TEXT    NOT NULL,
  eased_day    TEXT,                                    -- último lunes en que bajó
  done_at      INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clan_missions_open ON clan_missions (group_id, slot) WHERE done_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_clan_missions_group ON clan_missions (group_id, id);
CREATE TABLE IF NOT EXISTS clan_mission_share (         -- solo para el tope de cada persona. Se borra al completarla y no sale por ninguna ruta
  mission_id   INTEGER NOT NULL REFERENCES clan_missions(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  part         TEXT    NOT NULL,
  amount       INTEGER NOT NULL,
  PRIMARY KEY (mission_id, user_id, part)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_mission_share_user ON clan_mission_share (user_id);
CREATE TABLE IF NOT EXISTS clan_rewards (               -- se escribe al completar la misión; recogerla solo la entrega
  mission_id   INTEGER NOT NULL REFERENCES clan_missions(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week         TEXT    NOT NULL,                        -- lunes de la semana en que se completó
  coins        INTEGER NOT NULL,                        -- 40, o 0 si ya lleva 2 esa semana
  claimed_at   INTEGER,
  PRIMARY KEY (mission_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_rewards_user ON clan_rewards (user_id, week);
CREATE TABLE IF NOT EXISTS clan_votes (                 -- se borran al dar el visto bueno
  group_id     INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shields      TEXT    NOT NULL, names TEXT NOT NULL,   -- JSON: hasta 3 de cada
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_clan_votes_user ON clan_votes (user_id);
`;
