// Deberes nuevos (docs/DEBERES.md §5). Solo añade: `homework` y `homework_attempts` no se tocan, y repetirla no hace nada.
export const sql = `
-- Grupos pequeños de una clase. Solo los ve su docente.
CREATE TABLE IF NOT EXISTS class_subgroups (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  name        TEXT    NOT NULL,
  icon        TEXT    NOT NULL DEFAULT 'cometa',
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_class_subgroups_group ON class_subgroups (group_id, id);
CREATE TABLE IF NOT EXISTS class_subgroup_members (
  subgroup_id INTEGER NOT NULL REFERENCES class_subgroups(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (subgroup_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_class_subgroup_members_user ON class_subgroup_members (user_id);
-- El «siempre un poco más fácil / difícil» que guarda el docente.
CREATE TABLE IF NOT EXISTS class_member_prefs (
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift       INTEGER NOT NULL DEFAULT 0 CHECK (shift BETWEEN -1 AND 1),
  PRIMARY KEY (group_id, user_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_class_member_prefs_user ON class_member_prefs (user_id);

-- Borradores, guardados con estrella y programados: recetas sin mandar. Ninguna consulta del alumno la lee.
CREATE TABLE IF NOT EXISTS assignment_plans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  teacher_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL CHECK (kind IN ('draft', 'kept', 'schedule')),
  title       TEXT    NOT NULL DEFAULT '',
  recipe      TEXT    NOT NULL,                        -- JSON (§6)
  repeat      TEXT    NOT NULL DEFAULT 'once' CHECK (repeat IN ('once', 'week')),
  days        TEXT    NOT NULL DEFAULT '',             -- '1,3' = lunes y miércoles (1-5)
  at_time     TEXT    NOT NULL DEFAULT '14:00',
  next_at     TEXT,                                    -- 'AAAA-MM-DD HH:MM', hora de España; NULL = no sale
  until_day   TEXT,
  runs        INTEGER NOT NULL DEFAULT 0,              -- cuántas tandas han salido (para «por turnos»)
  prepared    TEXT,                                    -- JSON: la próxima tanda, ya elegida
  state       TEXT    NOT NULL DEFAULT 'on' CHECK (state IN ('on', 'paused', 'stuck', 'done')),
  problem     TEXT,
  auto_group  INTEGER REFERENCES class_groups(id) ON DELETE CASCADE,   -- el borrador que se guarda solo: uno por clase; NULL en los demás
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignment_plans_auto ON assignment_plans (teacher_id, auto_group) WHERE auto_group IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assignment_plans_group ON assignment_plans (auto_group) WHERE auto_group IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_assignment_plans_teacher ON assignment_plans (teacher_id, kind, id);
CREATE INDEX IF NOT EXISTS idx_assignment_plans_next ON assignment_plans (next_at) WHERE next_at IS NOT NULL AND state = 'on';

-- Cada pregunta mandada, UNA vez aunque la tengan mil personas: la clave es la huella de su contenido.
CREATE TABLE IF NOT EXISTS assignment_texts (
  key         TEXT    PRIMARY KEY,
  owner_id    INTEGER REFERENCES users(id) ON DELETE CASCADE,       -- docente, si es de un paquete propio; NULL = del juego
  media       INTEGER NOT NULL DEFAULT 0 CHECK (media IN (0, 1)),   -- 1 = nombra una foto o un audio de docente
  body        TEXT    NOT NULL                         -- JSON con la solución: solo servidor
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_assignment_texts_owner ON assignment_texts (owner_id, media) WHERE owner_id IS NOT NULL;

-- Una tanda: lo que para la clase son «los mismos deberes», aunque lleve varias versiones. Guarda también el globo.
CREATE TABLE IF NOT EXISTS assignment_batches (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  goal        INTEGER NOT NULL DEFAULT 0 CHECK (goal IN (0, 1)),
  goal_need   INTEGER,                                 -- cuántos hacen falta; nunca sube
  goal_stage  INTEGER NOT NULL DEFAULT 0 CHECK (goal_stage BETWEEN 0 AND 4),
  goal_day    TEXT,                                    -- último día en que se miró
  goal_at     INTEGER,                                 -- cuándo voló
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assignment_batches_group ON assignment_batches (group_id, id);

CREATE TABLE IF NOT EXISTS assignments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id    INTEGER NOT NULL REFERENCES assignment_batches(id) ON DELETE CASCADE,
  group_id    INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  title       TEXT    NOT NULL,
  note        TEXT    NOT NULL DEFAULT '',
  audience    TEXT    NOT NULL CHECK (audience IN ('class', 'some', 'rest')),
  tailored    INTEGER NOT NULL DEFAULT 0 CHECK (tailored IN (0, 1)),
  due_day     TEXT    NOT NULL,
  minutes     INTEGER NOT NULL DEFAULT 5,
  repeatable  INTEGER NOT NULL DEFAULT 1 CHECK (repeatable IN (0, 1)),
  fixes       INTEGER NOT NULL DEFAULT 1 CHECK (fixes IN (0, 1)),   -- se ofrece repasar los fallos
  visible_at  INTEGER NOT NULL,                        -- creado + 10 s: hasta entonces se puede deshacer y nadie los ve
  closed_at   INTEGER,
  created_at  INTEGER NOT NULL,
  request_key TEXT,                                    -- del botón «Mandar»: el mismo toque dos veces no manda dos
  plan_id     INTEGER,                                 -- sin clave ajena: el programado se puede borrar
  plan_day    TEXT,                                    -- el día que le TOCABA a la tanda, no el de salida (una fiesta la mueve)
  recipe      TEXT    NOT NULL,
  UNIQUE (request_key, group_id),
  UNIQUE (plan_id, plan_day, group_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_group ON assignments (group_id, id);
CREATE INDEX IF NOT EXISTS idx_assignments_batch ON assignments (batch_id);

CREATE TABLE IF NOT EXISTS assignment_tasks (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  pos           INTEGER NOT NULL,
  kind          TEXT    NOT NULL CHECK (kind IN ('questions', 'mistakes', 'calc', 'crossword')),
  total         INTEGER NOT NULL CHECK (total > 0),
  pay           INTEGER NOT NULL DEFAULT 1 CHECK (pay BETWEEN 1 AND 4),   -- con qué dificultad se paga, igual para todos
  config        TEXT    NOT NULL,                      -- JSON: lo que se puede enseñar
  content       TEXT    NOT NULL,                      -- JSON: bolsa, comunes o tableros. Solo servidor
  UNIQUE (assignment_id, pos)
);

-- Una fila por persona que los tiene mandados. Sin fila, para esa persona no existen.
CREATE TABLE IF NOT EXISTS assignment_people (
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  due_day       TEXT,                                  -- NULL = la de los deberes
  finished_at   INTEGER,                               -- cuándo acabó la última parada que le faltaba
  late          INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  chest         TEXT    NOT NULL DEFAULT '' CHECK (chest IN ('', 'look', 'wood', 'coins', 'none')),
  goal_at       INTEGER,                               -- cuándo se le dio lo del globo
  feedback      TEXT,
  feedback_at   INTEGER,
  seen_at       INTEGER,                               -- cuándo leyó el mensaje
  picks         TEXT,                                  -- JSON { idParada: { keys, r, own } | { board } }; NULL = lo común
  fixes         TEXT,                                  -- JSON: el repaso, [{ task, id, by, same, ok, at }]
  excused_at    INTEGER,                               -- «No hace falta que los haga»: ni le salen ni cuentan. Se puede deshacer
  UNIQUE (assignment_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_assignment_people_user ON assignment_people (user_id, finished_at, assignment_id, due_day);

CREATE TABLE IF NOT EXISTS assignment_work (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id        INTEGER NOT NULL REFERENCES assignment_tasks(id) ON DELETE CASCADE,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  number         INTEGER NOT NULL CHECK (number > 0),  -- «a la primera» = el menor con void = 0
  correct        INTEGER NOT NULL DEFAULT 0,
  total          INTEGER NOT NULL,
  score          INTEGER NOT NULL DEFAULT 0,
  blind          INTEGER NOT NULL DEFAULT 0,           -- falladas sin tiempo de leerlas
  late           INTEGER NOT NULL DEFAULT 0 CHECK (late IN (0, 1)),
  void           INTEGER NOT NULL DEFAULT 0 CHECK (void IN (0, 1)),   -- «Que los haga otra vez»: se guarda y no cuenta para nada
  started_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  finished_at    INTEGER,
  question_order TEXT    NOT NULL DEFAULT '[]',
  answers        TEXT    NOT NULL DEFAULT '[]',        -- [{ id, answer, correct, ms }], con índices originales
  result         TEXT,                                 -- JSON del crucigrama
  UNIQUE (task_id, user_id, number)
);
CREATE INDEX IF NOT EXISTS idx_assignment_work_summary ON assignment_work (task_id, user_id, void, number, finished_at, correct, total, late, blind);
CREATE INDEX IF NOT EXISTS idx_assignment_work_user ON assignment_work (user_id, task_id, void, number, finished_at, correct, total);
CREATE UNIQUE INDEX IF NOT EXISTS idx_assignment_work_open ON assignment_work (task_id, user_id) WHERE finished_at IS NULL;

-- Respuestas de los deberes nuevos por dificultad de verdad: se RESTAN de «por dificultad» en las estadísticas que ve quien juega (§3.3).
CREATE TABLE IF NOT EXISTS assignment_levels (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  difficulty  INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 4),
  answers     INTEGER NOT NULL DEFAULT 0,
  correct     INTEGER NOT NULL DEFAULT 0,
  total_ms    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, difficulty)
) WITHOUT ROWID;

-- Al borrar unos deberes, de lo que alguien tenga pendiente en el Repaso queda apuntado que venía de unos deberes: así tampoco entonces se dice su dificultad.
CREATE TABLE IF NOT EXISTS assignment_answered (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT    NOT NULL,
  PRIMARY KEY (user_id, question_id)
) WITHOUT ROWID;

-- La versión anterior no sabe que estas fotos y audios se usan y los borraría: la base no la deja mientras viva su docente.
CREATE TRIGGER IF NOT EXISTS keep_assignment_photos BEFORE DELETE ON custom_images
WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id)
 AND EXISTS (SELECT 1 FROM assignment_texts WHERE owner_id = OLD.user_id AND media = 1 AND instr(body, 'foto:' || OLD.id) > 0)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS keep_assignment_audios BEFORE DELETE ON custom_sounds
WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.user_id)
 AND EXISTS (SELECT 1 FROM assignment_texts WHERE owner_id = OLD.user_id AND media = 1 AND instr(body, 'audio:' || OLD.id) > 0)
BEGIN SELECT RAISE(IGNORE); END;

-- Con unos deberes (o su clase, o la cuenta de su docente) se van también los crucigramas a medias.
CREATE TRIGGER IF NOT EXISTS drop_assignment_plays BEFORE DELETE ON assignments BEGIN
  INSERT OR IGNORE INTO assignment_answered (user_id, question_id)
    SELECT w.user_id, x.value ->> '$.id' FROM assignment_tasks k JOIN assignment_work w ON w.task_id = k.id, json_each(w.answers) x
      WHERE k.assignment_id = OLD.id AND k.kind IN ('questions', 'mistakes') AND EXISTS (SELECT 1 FROM users u WHERE u.id = w.user_id)
        AND EXISTS (SELECT 1 FROM wrong_answers r WHERE r.user_id = w.user_id AND r.question_id = x.value ->> '$.id')
    UNION SELECT p.user_id, x.value ->> '$.by' FROM assignment_people p, json_each(p.fixes) x
      WHERE p.assignment_id = OLD.id AND p.fixes IS NOT NULL AND EXISTS (SELECT 1 FROM users u WHERE u.id = p.user_id)
        AND EXISTS (SELECT 1 FROM wrong_answers r WHERE r.user_id = p.user_id AND r.question_id = x.value ->> '$.by');
  DELETE FROM crossword_plays WHERE user_id IN (SELECT user_id FROM assignment_people WHERE assignment_id = OLD.id)
    AND play IN (SELECT 'h-' || id FROM assignment_tasks WHERE assignment_id = OLD.id);
END;
`;
export function up(db) { db.exec(sql); }
