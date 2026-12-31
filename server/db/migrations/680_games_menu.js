// «Hoy jugamos a esto» (docs/MAPA-JUEGOS.md §3): el juego que el profe destaca en una clase, uno por clase y con su último día.
//
// Segura sobre una base con datos: solo añade una tabla, y repetirla no hace nada. La versión anterior del juego no la mira. Lo de cada jugador
// (favoritos, último juego, dónde ha entrado) va en `user_kv` y no necesita migración.
export const sql = `
CREATE TABLE IF NOT EXISTS class_featured_games (
  group_id  INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  game_id   TEXT    NOT NULL,                    -- id de MENU_GAMES (shared/games-menu.js); uno que ya no exista se ignora
  last_day  TEXT    NOT NULL,                    -- último día de juego en que sale, incluido
  set_at    INTEGER NOT NULL
);
`;
