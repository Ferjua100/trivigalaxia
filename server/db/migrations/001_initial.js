// Esquema completo de TriviGalaxia (todas las áreas de la SPEC). Descripción tabla a tabla en
// docs/ARCHITECTURE.md. Convenciones:
//   - *_at  = INTEGER, milisegundos epoch (Date.now()). En la API se devuelven como ISO 8601 (lib/dates toIso).
//   - day   = TEXT 'YYYY-MM-DD', día de juego en Europe/Madrid (lib/dates gameDay). week = 'YYYY-Www'.
//   - columnas JSON = TEXT con JSON válido.
//   - todo cuelga de users(id) con ON DELETE CASCADE: borrar la cuenta lo borra todo.

export const sql = `
-- ───────────── Cuentas ─────────────
CREATE TABLE users (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  username           TEXT    NOT NULL,                 -- apodo tal como lo escribió
  username_norm      TEXT    NOT NULL UNIQUE,          -- minúsculas sin tildes (unicidad)
  password_hash      TEXT    NOT NULL,                 -- scrypt (auth/passwords.js)
  recovery_hash      TEXT    NOT NULL,                 -- scrypt del código de recuperación canónico
  grade              INTEGER NOT NULL CHECK (grade BETWEEN 1 AND 6),
  coins              INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
  gems               INTEGER NOT NULL DEFAULT 0 CHECK (gems >= 0),
  xp                 INTEGER NOT NULL DEFAULT 0 CHECK (xp >= 0),
  trophies           INTEGER NOT NULL DEFAULT 0 CHECK (trophies >= 0),
  best_trophies      INTEGER NOT NULL DEFAULT 0,       -- máximo histórico (liga más alta alcanzada)
  equipped_avatar    TEXT    NOT NULL,
  equipped_frame     TEXT    NOT NULL,
  equipped_theme     TEXT    NOT NULL,
  equipped_title     TEXT    NOT NULL,
  settings           TEXT    NOT NULL DEFAULT '{}',    -- JSON, lista blanca en services/users.js
  flags              TEXT    NOT NULL DEFAULT '{}',    -- JSON de marcas (tutorialDone...)
  online_permission  TEXT    NOT NULL DEFAULT 'all',   -- ONLINE_PERMISSIONS
  adult_pin_hash     TEXT,                             -- scrypt del PIN de 4 dígitos (NULL = sin PIN)
  break_minutes      INTEGER NOT NULL DEFAULT 45,      -- aviso de descanso (0 = desactivado)
  login_streak       INTEGER NOT NULL DEFAULT 0,       -- racha actual de días
  best_login_streak  INTEGER NOT NULL DEFAULT 0,
  last_login_day     TEXT,                             -- último día de juego en que entró
  streak_shield_month TEXT,                            -- 'YYYY-MM' en que gastó el protector de racha
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL,
  last_seen_at       INTEGER NOT NULL
);
CREATE INDEX idx_users_xp ON users (xp DESC, id);
CREATE INDEX idx_users_trophies ON users (trophies DESC, id);

CREATE TABLE sessions (
  token_hash   TEXT    PRIMARY KEY,                    -- SHA-256 (hex) del token de la cookie
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions (user_id);
CREATE INDEX idx_sessions_expires ON sessions (expires_at);

-- Almacén clave/valor por usuario para datos pequeños de cualquier área (JSON).
CREATE TABLE user_kv (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key        TEXT    NOT NULL,
  value      TEXT    NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
) WITHOUT ROWID;

-- Contadores acumulados por usuario (aciertos totales, mejor combo, victorias online...).
CREATE TABLE user_counters (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key     TEXT    NOT NULL,
  value   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, key)
) WITHOUT ROWID;

-- ───────────── Inventario ─────────────
CREATE TABLE owned_packs (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id     TEXT    NOT NULL,
  source      TEXT    NOT NULL,                        -- free|purchase|level|stars|streak|achievement|chest|grant...
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, pack_id)
) WITHOUT ROWID;

CREATE TABLE owned_items (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL,                        -- avatar|frame|theme|title
  item_id     TEXT    NOT NULL,
  source      TEXT    NOT NULL,
  acquired_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind, item_id)
) WITHOUT ROWID;

CREATE TABLE powerups (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  powerup_id TEXT    NOT NULL,                         -- fifty|freeze|double|shield|skip
  qty        INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  PRIMARY KEY (user_id, powerup_id)
) WITHOUT ROWID;

-- Cofres ganados y todavía sin abrir (al abrirlos se borra la fila).
CREATE TABLE chests (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chest_type TEXT    NOT NULL,                         -- wood|silver|gold
  source     TEXT    NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_chests_user ON chests (user_id, id);

-- Libro de movimientos de monedas/gemas (lo escribe services/wallet.js en cada operación).
CREATE TABLE wallet_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency      TEXT    NOT NULL,                      -- coins|gems
  delta         INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  reason        TEXT    NOT NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX idx_wallet_log_user ON wallet_log (user_id, id);

-- Auditoría de compras de la tienda.
CREATE TABLE purchases (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL,                         -- pack|avatar|frame|theme|title|powerup|chest
  item_id    TEXT    NOT NULL,
  qty        INTEGER NOT NULL DEFAULT 1,
  currency   TEXT    NOT NULL,                         -- coins|gems
  price      INTEGER NOT NULL,                         -- total pagado
  meta       TEXT,                                     -- JSON opcional (oferta del día...)
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_purchases_user ON purchases (user_id, id);

-- ───────────── Progreso de juego ─────────────
CREATE TABLE adventure_progress (
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id          TEXT    NOT NULL,
  level            INTEGER NOT NULL CHECK (level >= 1),
  stars            INTEGER NOT NULL DEFAULT 0 CHECK (stars BETWEEN 0 AND 3),  -- mejor marca
  best_score       INTEGER NOT NULL DEFAULT 0,
  best_correct     INTEGER NOT NULL DEFAULT 0,
  attempts         INTEGER NOT NULL DEFAULT 0,
  first_cleared_at INTEGER,                            -- primera vez con ≥ 1★
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, pack_id, level)
) WITHOUT ROWID;

-- Partidas terminadas (individuales y online), una fila por jugador y partida.
CREATE TABLE game_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode        TEXT    NOT NULL,                        -- classic|timeattack|survival|adventure|daily|review|quick|private|class
  online      INTEGER NOT NULL DEFAULT 0,
  pack_ids    TEXT    NOT NULL DEFAULT '[]',           -- JSON
  difficulty  TEXT    NOT NULL,                        -- '1'|'2'|'3'|'auto'
  correct     INTEGER NOT NULL DEFAULT 0,
  total       INTEGER NOT NULL DEFAULT 0,
  score       INTEGER NOT NULL DEFAULT 0,
  max_streak  INTEGER NOT NULL DEFAULT 0,
  perfect     INTEGER NOT NULL DEFAULT 0,
  place       INTEGER,                                 -- puesto final (online)
  players     INTEGER,                                 -- nº de jugadores (online)
  won         INTEGER NOT NULL DEFAULT 0,
  coins       INTEGER NOT NULL DEFAULT 0,              -- recompensas otorgadas (informativo)
  xp          INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  meta        TEXT,                                    -- JSON opcional (nivel de aventura, etc.)
  day         TEXT    NOT NULL,
  finished_at INTEGER NOT NULL
);
CREATE INDEX idx_game_history_user ON game_history (user_id, finished_at DESC);
CREATE INDEX idx_game_history_user_mode ON game_history (user_id, mode, finished_at DESC);
CREATE INDEX idx_game_history_user_day ON game_history (user_id, day);

-- Partida individual en curso (una por usuario). Estado serializado del motor de partida.
CREATE TABLE solo_games (
  user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  game_id    TEXT    NOT NULL,
  mode       TEXT    NOT NULL,
  state      TEXT    NOT NULL,                         -- JSON (incluye las claves de corrección: NUNCA se envía al cliente)
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

-- Respuestas agregadas por usuario/planeta/dificultad/día (estadísticas).
CREATE TABLE answer_stats (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pack_id    TEXT    NOT NULL,
  difficulty INTEGER NOT NULL,
  day        TEXT    NOT NULL,
  answers    INTEGER NOT NULL DEFAULT 0,
  correct    INTEGER NOT NULL DEFAULT 0,
  total_ms   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, pack_id, difficulty, day)
) WITHOUT ROWID;
CREATE INDEX idx_answer_stats_user_day ON answer_stats (user_id, day);

-- Historial corto de preguntas vistas (para no repetir). Se recorta por usuario.
CREATE TABLE seen_questions (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT    NOT NULL,
  seen_at     INTEGER NOT NULL,
  PRIMARY KEY (user_id, question_id)
) WITHOUT ROWID;
CREATE INDEX idx_seen_questions_user ON seen_questions (user_id, seen_at);

-- Preguntas falladas pendientes de repaso (salen al acertarlas 2 veces).
CREATE TABLE wrong_answers (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id    TEXT    NOT NULL,
  pack_id        TEXT    NOT NULL,
  difficulty     INTEGER NOT NULL,
  wrong_count    INTEGER NOT NULL DEFAULT 1,
  correct_streak INTEGER NOT NULL DEFAULT 0,           -- aciertos desde el último fallo
  last_wrong_at  INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  PRIMARY KEY (user_id, question_id)
) WITHOUT ROWID;
CREATE INDEX idx_wrong_answers_user ON wrong_answers (user_id, last_wrong_at);

-- ───────────── Meta: misiones, logros, día a día ─────────────
CREATE TABLE missions_state (
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period       TEXT    NOT NULL,                       -- daily|weekly
  period_key   TEXT    NOT NULL,                       -- día 'YYYY-MM-DD' o semana 'YYYY-Www'
  mission_id   TEXT    NOT NULL,
  slot         INTEGER NOT NULL DEFAULT 0,
  progress     INTEGER NOT NULL DEFAULT 0,
  target       INTEGER NOT NULL DEFAULT 1,
  completed_at INTEGER,
  claimed_at   INTEGER,
  data         TEXT,                                   -- JSON auxiliar (p. ej. planetas distintos jugados)
  PRIMARY KEY (user_id, period, period_key, mission_id)
) WITHOUT ROWID;

CREATE TABLE achievements_state (
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT    NOT NULL,
  progress       INTEGER NOT NULL DEFAULT 0,
  tier           INTEGER NOT NULL DEFAULT 0,           -- nivel conseguido (0 = aún no, 1 = bronce/único, 2 = plata, 3 = oro)
  claimed_tier   INTEGER NOT NULL DEFAULT 0,           -- último nivel cuya recompensa se reclamó
  unlocked_at    INTEGER,                              -- primera vez que tier pasó a ≥ 1 (NOT NULL = logro conseguido)
  updated_at     INTEGER NOT NULL,
  data           TEXT,
  PRIMARY KEY (user_id, achievement_id)
) WITHOUT ROWID;

-- Estado del día por usuario: recompensa diaria, ruleta, reto diario, prueba del día, tope de monedas.
CREATE TABLE daily_state (
  user_id            INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day                TEXT    NOT NULL,
  login_reward_day   INTEGER NOT NULL DEFAULT 0,       -- día del ciclo (1-7) reclamado hoy; 0 = sin reclamar
  wheel_spins        INTEGER NOT NULL DEFAULT 0,       -- tiradas de ruleta usadas hoy
  wheel_result       TEXT,                             -- JSON del último premio
  daily_challenge_done INTEGER NOT NULL DEFAULT 0,
  trial_pack_id      TEXT,                             -- planeta usado en la «prueba del día»
  game_coins         INTEGER NOT NULL DEFAULT 0,       -- monedas ganadas hoy por partidas (tope diario)
  play_ms            INTEGER NOT NULL DEFAULT 0,       -- tiempo jugado hoy (aviso de descanso)
  data               TEXT,                             -- JSON libre para ampliar
  PRIMARY KEY (user_id, day)
) WITHOUT ROWID;

-- ───────────── Clasificaciones ─────────────
CREATE TABLE leaderboard_weekly (
  week       TEXT    NOT NULL,                         -- 'YYYY-Www' (lunes a domingo)
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  points     INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (week, user_id)
) WITHOUT ROWID;
CREATE INDEX idx_leaderboard_weekly_rank ON leaderboard_weekly (week, points DESC, updated_at);
CREATE INDEX idx_leaderboard_weekly_user ON leaderboard_weekly (user_id);

CREATE TABLE daily_challenge_scores (
  day         TEXT    NOT NULL,                        -- fecha del reto
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  score       INTEGER NOT NULL,
  correct     INTEGER NOT NULL,
  total       INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (day, user_id)
) WITHOUT ROWID;
CREATE INDEX idx_daily_challenge_rank ON daily_challenge_scores (day, score DESC, duration_ms, finished_at);

-- ───────────── Social ─────────────
-- Una fila por pareja (user_a < user_b). status: pending (solicitud de requested_by) | accepted.
CREATE TABLE friends (
  user_a       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requested_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT    NOT NULL DEFAULT 'pending',
  created_at   INTEGER NOT NULL,
  accepted_at  INTEGER,
  PRIMARY KEY (user_a, user_b),
  CHECK (user_a < user_b),
  CHECK (requested_by IN (user_a, user_b))
) WITHOUT ROWID;
CREATE INDEX idx_friends_b ON friends (user_b, status);
CREATE INDEX idx_friends_a_status ON friends (user_a, status);

-- ───────────── Paquetes propios ─────────────
CREATE TABLE custom_packs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  emoji       TEXT    NOT NULL DEFAULT '⭐',
  color       TEXT    NOT NULL DEFAULT '#6C4DF6',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX idx_custom_packs_user ON custom_packs (user_id, id);

CREATE TABLE custom_questions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  pack_id    INTEGER NOT NULL REFERENCES custom_packs(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL DEFAULT 0,
  d          INTEGER NOT NULL CHECK (d IN (1, 2, 3)),
  t          TEXT    NOT NULL CHECK (t IN ('multiple', 'truefalse')),
  q          TEXT    NOT NULL,
  o          TEXT,                                     -- JSON con 4 opciones (NULL en truefalse)
  a          TEXT    NOT NULL,                         -- JSON: índice 0-3 o true/false
  x          TEXT    NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX idx_custom_questions_pack ON custom_questions (pack_id, position, id);

-- ───────────── Online ─────────────
CREATE TABLE online_matches (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  mode           TEXT    NOT NULL,                     -- quick|private|class
  room_code      TEXT,
  host_user_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  pack_ids       TEXT    NOT NULL DEFAULT '[]',        -- JSON
  difficulty     TEXT    NOT NULL,
  question_count INTEGER NOT NULL,
  player_count   INTEGER NOT NULL,
  config         TEXT,                                 -- JSON con la configuración de la sala
  summary        TEXT,                                 -- JSON con la clasificación final (incluye bots/invitados)
  started_at     INTEGER NOT NULL,
  finished_at    INTEGER NOT NULL
);
CREATE INDEX idx_online_matches_finished ON online_matches (finished_at DESC);

CREATE TABLE online_match_players (
  match_id      INTEGER NOT NULL REFERENCES online_matches(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  place         INTEGER NOT NULL,
  score         INTEGER NOT NULL DEFAULT 0,
  correct       INTEGER NOT NULL DEFAULT 0,
  team          INTEGER,
  trophies_delta INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, user_id)
) WITHOUT ROWID;
CREATE INDEX idx_online_match_players_user ON online_match_players (user_id, match_id DESC);

-- Informes del modo clase (por alumno y por pregunta), propiedad del profesor.
CREATE TABLE class_reports (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  host_user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_code      TEXT    NOT NULL,
  title          TEXT    NOT NULL DEFAULT '',
  pack_ids       TEXT    NOT NULL DEFAULT '[]',        -- JSON
  player_count   INTEGER NOT NULL DEFAULT 0,
  question_count INTEGER NOT NULL DEFAULT 0,
  report         TEXT    NOT NULL,                     -- JSON { players: [...], questions: [...], teams?: [...] }
  created_at     INTEGER NOT NULL
);
CREATE INDEX idx_class_reports_host ON class_reports (host_user_id, created_at DESC);

-- ───────────── Varios ─────────────
-- Clave/valor global del servidor (cachés pequeñas, marcas de tareas periódicas...).
CREATE TABLE app_kv (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;
`;
