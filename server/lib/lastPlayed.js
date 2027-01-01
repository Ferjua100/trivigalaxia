// «Última partida»: cuándo jugó alguien por última vez, a lo que sea. Cada juego lo apunta en su sitio y aquí se miran todos.
// Un juego nuevo que no pase por activity.js ni por Clásicos tiene que añadir aquí su línea (tests/integration/ultima-partida.test.js).
//
// Solo cuenta jugar: abrir un crucigrama sin escribir nada, entrar en el juego o recibir un premio no es una partida.
// Operation Royale lo apunta con las órdenes que son de jugar (JUGAR, en services/royale/ordenes.js), también lo que se jugó sin red.

/** Las cuentas sueltas solo guardan el día. Vale su primera hora: si ese día hay una partida con hora, manda la partida. */
const startOf = (day) => `CAST(strftime('%s', ${day}) AS INTEGER) * 1000`;

/** Expresión SQL con los milisegundos de la última vez que jugó (o NULL). @param {string} userId la columna con el id, p. ej. 'u.id' */
export const lastPlayedSql = (userId) => `(SELECT MAX(at) FROM (
  SELECT MAX(finished_at) AS at FROM game_history WHERE user_id = ${userId}
  UNION ALL SELECT ${startOf('MAX(day)')} FROM answer_stats WHERE user_id = ${userId}
  UNION ALL SELECT MAX(updated_at) FROM crossword_plays WHERE user_id = ${userId} AND (state IS NULL OR updated_at > created_at)
  UNION ALL SELECT MAX(created_at) FROM wallet_log WHERE user_id = ${userId} AND reason = 'crossword_online'
  UNION ALL SELECT MAX(ended_at) FROM classic_games WHERE user_id = ${userId}
  UNION ALL SELECT MAX(at) FROM chess_learned WHERE user_id = ${userId}
  UNION ALL SELECT MAX(COALESCE(closed_at, started_at)) FROM birds_runs WHERE user_id = ${userId} AND tipo IS NOT NULL
  UNION ALL SELECT jugado FROM royale_cuentas WHERE user_id = ${userId}
  UNION ALL SELECT ${startOf('MAX(day)')} FROM calc_stats WHERE user_id = ${userId}))`;
