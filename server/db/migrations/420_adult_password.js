// Área extras (zona de adultos): la contraseña de adultos de la instalación sustituye al PIN de 4 cifras
// (decisión del dueño, SPEC §4 y §10). Se borra todo lo del sistema anterior:
//   - app_kv 'adults:master-pin': el PIN maestro guardado (hash).
//   - users.adult_pin_hash: los PIN por cuenta pasan a NULL. La columna se queda (sin uso): quitar columnas en
//     SQLite obliga a rehacer la tabla, y con datos reales es más seguro no tocar su estructura.
//   - user_kv 'adults:pin' (fallos y bloqueos del PIN), 'adults:reset' (fallos del código de recuperación en el
//     restablecimiento del PIN) y 'adults:pin-reset-at' (aviso de PIN cambiado con ese código).
//
// Segura sobre una base con datos: no borra ninguna cuenta ni toca ninguna otra columna ni clave (tampoco
// updated_at). Idempotente: si ya no queda nada de eso, no hace nada.
export const LEGACY_USER_KV_KEYS = ['adults:pin', 'adults:reset', 'adults:pin-reset-at'];

export function up(db) {
  db.prepare("DELETE FROM app_kv WHERE key = 'adults:master-pin'").run();
  const columns = db.pragma('table_info(users)').map((column) => column.name);
  if (columns.includes('adult_pin_hash')) db.prepare('UPDATE users SET adult_pin_hash = NULL WHERE adult_pin_hash IS NOT NULL').run();
  db.prepare(`DELETE FROM user_kv WHERE key IN (${LEGACY_USER_KV_KEYS.map(() => '?').join(', ')})`).run(...LEGACY_USER_KV_KEYS);
}
