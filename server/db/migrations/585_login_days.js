// Los días que ha venido (docs/SPEC.md §6). Antes se contaban los días SEGUIDOS, y quien juega en clase uno o dos días
// por semana volvía siempre a 1. Desde aquí `users.login_streak` guarda cuántos días ha venido, y `best_login_streak`,
// lo mismo; `streak_shield_month` (el protector de racha) se queda sin usar.
//
// Nadie pierde nada: cada cuenta empieza con el mayor de estos: su racha, su mejor racha y los días distintos en los que
// consta que jugó.
//
// Segura sobre una base con datos: no quita ni cambia de nombre ninguna columna, y repetirla no hace nada. Si se vuelve a
// la versión anterior del juego, sigue contando desde ese número y nunca baja la mejor racha; al regresar a esta, manda el
// mayor de los dos (services/users.js).
export const sql = `
UPDATE users SET login_streak = MAX(login_streak, best_login_streak, (
  SELECT COUNT(*) FROM (
    SELECT day FROM daily_state WHERE user_id = users.id
    UNION SELECT day FROM answer_stats WHERE user_id = users.id
    UNION SELECT users.last_login_day WHERE users.last_login_day IS NOT NULL
  )
));
UPDATE users SET best_login_streak = login_streak WHERE best_login_streak <> login_streak;
`;
