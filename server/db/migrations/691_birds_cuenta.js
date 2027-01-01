// Multiplica Birds con la economía de la web (docs/BIRDS.md §6). Lo que paga y da premios está aquí y no en la partida guardada, que la escribe el navegador.
//
// Segura sobre una base con datos: solo añade tablas, y repetirla no hace nada. La versión anterior no las mira. Por la clave foránea entran solas en la
// descarga y en el borrado de la cuenta (services/accountData.js).
export const sql = `
CREATE TABLE IF NOT EXISTS birds_players (
  user_id  INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  candados INTEGER NOT NULL DEFAULT 0,             -- los tres números de shared/cofres-de-juego.js
  calculo  INTEGER NOT NULL DEFAULT 0,
  cuenta   INTEGER NOT NULL DEFAULT 0,
  busca    TEXT,                                   -- el adorno para el que junta trozos
  trozos   INTEGER NOT NULL DEFAULT 0,
  pista    INTEGER NOT NULL DEFAULT 0,
  pajaro   INTEGER NOT NULL DEFAULT 0,
  escudo   INTEGER NOT NULL DEFAULT 0,
  hoy      TEXT,                                   -- lo ganado hoy, con su día (HOY en shared/birds/economia.js)
  compras  TEXT,                                   -- las ayudas compradas hoy, con su día
  dichos   TEXT                                    -- lo que solo sabe el navegador y no se paga con monedas (TOPES_DICHO en shared/birds/progreso.js)
);
CREATE TABLE IF NOT EXISTS birds_levels (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id        TEXT    NOT NULL,                      -- nivel, desafío, legendario o guarida
  superado  INTEGER NOT NULL DEFAULT 0,
  estrellas INTEGER NOT NULL DEFAULT 0,            -- ya pagadas. En un desafío, la medalla
  perfecto  INTEGER NOT NULL DEFAULT 0,            -- alguna vez lo ha superado sin fallar ninguna cuenta
  PRIMARY KEY (user_id, id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS birds_runs (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  run        TEXT    NOT NULL,                     -- el número de partida
  tipo       TEXT,                                 -- sin tipo: de reserva, para empezar sin red
  nivel      TEXT,
  started_at INTEGER NOT NULL,
  closed_at  INTEGER,
  dura       INTEGER NOT NULL DEFAULT 0,           -- lo menos que ha podido durar, si ha valido: dos partidas no caben en el mismo rato
  pago       TEXT,                                 -- lo que se contestó: reenviar el resultado devuelve esto mismo
  PRIMARY KEY (user_id, run)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_birds_runs_user ON birds_runs (user_id, started_at);
CREATE TABLE IF NOT EXISTS birds_items (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  adorno    TEXT    NOT NULL,
  de        TEXT    NOT NULL,                      -- 'compra', 'trozos', 'jugando' o 'cofre'
  got_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, adorno)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS birds_chests (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  motivo    TEXT    NOT NULL,                      -- por qué se dio. Cada motivo, una vez en la vida de la cuenta
  clase     TEXT    NOT NULL,                      -- 'normal' o 'gran'
  mundo     INTEGER NOT NULL DEFAULT 1,            -- en el que se ganó: solo para el dibujo
  earned_at INTEGER NOT NULL,
  opened_at INTEGER,
  sale      TEXT,                                  -- lo que salió: volver a abrirlo enseña esto
  UNIQUE (user_id, motivo)
);
CREATE TABLE IF NOT EXISTS birds_uses (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  clave   TEXT    NOT NULL,                        -- la pone el navegador: el mismo toque enviado dos veces no cuenta dos
  que     TEXT    NOT NULL,                        -- 'compra:pista', 'gasto:escudo'…
  at      INTEGER NOT NULL,
  PRIMARY KEY (user_id, clave)
) WITHOUT ROWID;
`;
