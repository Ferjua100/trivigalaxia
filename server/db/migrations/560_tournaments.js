// Modo torneo (docs/TORNEO.md §10.1): lo que queda de un torneo al acabar.
//   tournaments          uno por torneo, sin nombres. La estampa se dibuja con sus datos: no se guarda ninguna imagen
//   tournament_players   la vitrina de cada cuenta. Los invitados no tienen fila
// El torneo en marcha no está aquí: con el servidor apagado va en saved_rooms, con las demás salas.
//
// Segura sobre una base con datos: dos tablas nuevas y vacías; no toca ninguna fila. Repetirla no hace nada. No depende de ninguna otra
// migración posterior a la 001. La versión anterior del juego arranca igual y no las mira.
export function up(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS tournaments (
    id           INTEGER PRIMARY KEY,
    kind         TEXT    NOT NULL CHECK (kind IN ('class','friends')),
    host_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title        TEXT    NOT NULL DEFAULT '',         -- «4.º B»; se vacía al borrar la cuenta del profe
    pack_ids     TEXT    NOT NULL,
    difficulty   TEXT    NOT NULL,
    pace         TEXT    NOT NULL,
    players      INTEGER NOT NULL,
    lights       INTEGER NOT NULL,
    shape        TEXT    NOT NULL,                    -- la figura del cielo
    stage        INTEGER NOT NULL DEFAULT 1,
    colors       TEXT    NOT NULL,
    started_at   INTEGER NOT NULL,
    finished_at  INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tournaments_host ON tournaments (host_user_id, finished_at DESC);

  CREATE TABLE IF NOT EXISTS tournament_players (
    tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cup           TEXT,                               -- la copa ganada, o NULL. Llegar a la final sin ganar no se apunta
    mention       TEXT    NOT NULL,                   -- id, o id:dato si el dato no es una persona («luz:100»). «puente», «igualado» y «duelo», sin nombre
    seal          INTEGER NOT NULL DEFAULT 0,
    star          INTEGER NOT NULL DEFAULT 0,         -- qué punto del dibujo es suyo
    duels         INTEGER NOT NULL,
    lights        INTEGER NOT NULL,
    paid          INTEGER NOT NULL DEFAULT 0,         -- 0 nada · 1 terminar · 2 terminar y copa: topes del día
    finished_at   INTEGER NOT NULL,
    PRIMARY KEY (tournament_id, user_id)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS idx_tournament_players_user ON tournament_players (user_id, finished_at DESC);`);
}
