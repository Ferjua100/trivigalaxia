// Cuentas con APODO + PIN (design/accounts/ARCHITECTURE.md §3). Lógica PURA: clave del apodo, correo sintético (no es un
// correo de verdad y nunca se le envía nada), contraseña derivada del PIN y traducción de errores de Firebase Auth.
import { nickProblem, sanitizeNick } from './nickname.js';

export const ACCOUNT_DOMAIN = 'mr-royale.example.com';
export const KEY_MIN = 2;
export const KEY_MAX = 12;

/** «Lince 27» / «LÍNCE27» → 'lince27': minúsculas, sin acentos (ñ → n), solo [a-z0-9]. '' si no queda nada. */
export function nickKey(nick) {
  return String(nick ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
}
export const isNickKey = (key) => /^[a-z0-9]{2,12}$/.test(String(key ?? ''));
export const emailForKey = (key) => `${key}@${ACCOUNT_DOMAIN}`;
export const passwordForPin = (pin) => `MR-${pin}-pin`;
export const isPin = (s) => /^[0-9]{4}$/.test(String(s ?? ''));

/** Motivo (en español) por el que el apodo no vale para una cuenta, o null. Filtro de apodos de siempre + clave de 2..12. */
export function accountNickProblem(nick, nickCfg = {}) {
  const p = nickProblem(nick, nickCfg);
  if (p) return p;
  const key = nickKey(sanitizeNick(nick));
  if (key.length < KEY_MIN) return 'El apodo necesita al menos 2 letras o números.';
  if (key.length > KEY_MAX) return 'El apodo puede tener como mucho 12 letras.';
  return null;
}

// Textos de pantalla (SPEC §2.3–2.5). La interfaz puede afinar según el contexto (crear / entrar).
export const ACCOUNT_MESSAGES = {
  'nick-taken': 'Ese apodo ya está cogido. Prueba otro.',
  'nick-invalid': 'Ese apodo no se puede usar. Elige otro.',
  'pin-invalid': 'El PIN son 4 números.',
  'wrong-pin': 'Ese PIN no es. Prueba otra vez o pídeselo a tu profe.',
  'no-account': 'No hay ninguna cuenta con ese apodo. Revísalo o pulsa «Crear mi cuenta».',
  'bad-login': 'El apodo o el PIN no son correctos.',
  'provider-disabled': 'El servidor de la clase todavía no admite cuentas: tu profe tiene que activar el acceso con apodo y PIN.',
  'rules-outdated': 'El servidor de la clase todavía no admite cuentas: tu profe tiene que pegar las reglas nuevas.',
  'too-many': 'Demasiados intentos. Espera un minuto y prueba otra vez.',
  network: 'No hay conexión a internet. Prueba de nuevo.',
  'no-class': 'Ese código no existe. Pídeselo a tu profe.',
  'class-closed': 'Esa clase está cerrada. Pregunta a tu profe.',
  'need-pin': 'Vuelve a escribir tu PIN para seguir guardando en la nube.',
  'session-expired': 'Vuelve a escribir tu PIN para seguir guardando en la nube.',
  'old-version': 'Este dispositivo tiene una versión antigua del juego. Recarga la página para actualizarlo y vuelve a entrar.',
  'storage-full': 'No queda sitio en este dispositivo para guardar copias.',
  'no-config': 'Las cuentas necesitan el servidor de la clase. Tu profe tiene que prepararlo.',
  'not-signed': 'Primero entra con tu cuenta.',
  unknown: 'No se pudo completar. Prueba de nuevo.',
};

export class AccountError extends Error {
  constructor(code, cause = null, message = null) {
    super(message || ACCOUNT_MESSAGES[code] || ACCOUNT_MESSAGES.unknown);
    this.name = 'AccountError';
    this.code = ACCOUNT_MESSAGES[code] ? code : 'unknown';
    this.cause = cause;
  }
}
export const accountError = (code, cause = null, message = null) => new AccountError(code, cause, message);

/** Error del SDK (Auth o base de datos) → código propio (tabla de ARCHITECTURE §3). */
export function classifyAccountError(err) {
  if (err instanceof AccountError) return err.code;
  const c = `${String(err?.code || '')} ${String(err?.message || '')}`;
  if (/email-already-in-use|credential-already-in-use|EMAIL_EXISTS/i.test(c)) return 'nick-taken';
  if (/auth\/wrong-password|INVALID_PASSWORD/i.test(c)) return 'wrong-pin';
  if (/auth\/user-not-found|EMAIL_NOT_FOUND/i.test(c)) return 'no-account';
  if (/invalid-credential|invalid-login-credentials|INVALID_LOGIN_CREDENTIALS/i.test(c)) return 'bad-login';
  if (/operation-not-allowed|admin-restricted-operation|ADMIN_ONLY_OPERATION|OPERATION_NOT_ALLOWED/i.test(c)) return 'provider-disabled';
  if (/too-many-requests|TOO_MANY_ATTEMPTS/i.test(c)) return 'too-many';
  if (/requires-recent-login/i.test(c)) return 'need-pin';
  if (/user-token-expired|user-disabled|invalid-user-token|TOKEN_EXPIRED|USER_DISABLED/i.test(c)) return 'session-expired';
  if (/permission[ _-]?denied/i.test(c)) return 'rules-outdated';
  if (/network|offline|unavailable|timeout|Failed to fetch/i.test(c)) return 'network';
  if (/need-pin/.test(c)) return 'need-pin';
  return 'unknown';
}
