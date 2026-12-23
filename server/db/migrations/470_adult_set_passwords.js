// Zona de adultos › Cuentas (docs/CONTROL.md §1.5): las contraseñas que pone el adulto a un alumno se pueden volver a
// ver. Aquí va esa copia, cifrada con una clave que NO está en la base (auth/visiblePasswords.js). Las que elige el propio
// alumno no se guardan nunca: de esas solo hay el hash de users.
//
// Los disparadores son la garantía de que nunca se enseña una contraseña que ya no abre: al cambiar el hash por la vía
// que sea (Ajustes, código de recuperación, zona de adultos, tools/reset-password.mjs, o una versión anterior del
// programa sobre esta base) la copia desaparece en la misma transacción. Por eso la copia se guarda DESPUÉS del hash.
//
// Segura sobre una base con datos: solo añade, no toca ninguna fila y se puede repetir.
export const sql = `
CREATE TABLE IF NOT EXISTS adult_set_passwords (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sealed      BLOB    NOT NULL,       -- iv (12) + etiqueta (16) + texto cifrado con AES-256-GCM
  key_id      TEXT    NOT NULL,       -- huella de la clave con la que se cifró: con otra, no se puede ver
  created_at  INTEGER NOT NULL
);

CREATE TRIGGER IF NOT EXISTS trg_adult_set_passwords_changed AFTER UPDATE OF password_hash ON users
BEGIN
  DELETE FROM adult_set_passwords WHERE user_id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS trg_adult_set_passwords_teacher AFTER UPDATE OF is_teacher ON users WHEN NEW.is_teacher = 1
BEGIN
  DELETE FROM adult_set_passwords WHERE user_id = NEW.id;
END;
`;
