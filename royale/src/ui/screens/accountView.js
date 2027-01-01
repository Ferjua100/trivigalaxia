// Cuentas (apodo + PIN): textos y validaciones de las pantallas del alumno (design/accounts/SPEC.md §2). PURO: sin DOM ni
// red, para poder probarlo en Node (tests/unit/accounts_ui.test.mjs).
import { accountNickProblem, isPin, ACCOUNT_MESSAGES } from '../../net/accountLogic.js';
import { isClassCode, normalizeClassCode } from '../../net/classCode.js';

/** «4815» → «4 8 1 5» (para enseñarlo una vez al crear la cuenta). */
export const pinSpaced = (pin) => String(pin ?? '').split('').join(' ');

/** Deja solo cifras (máx. 4): lo que se escribe en un campo de PIN. */
export const cleanPin = (s) => String(s ?? '').replace(/[^0-9]/g, '').slice(0, 4);

/** «hace 2 min», «hace 3 h», «ahora mismo»… (para «Guardado en la nube hace…»). */
export function agoText(at, now = Date.now()) {
  const ms = Math.max(0, Number(now) - Number(at || 0));
  if (!at) return '';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const hh = Math.floor(min / 60);
  if (hh < 24) return `hace ${hh} h`;
  const d = Math.floor(hh / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
}

/**
 * Línea de estado del guardado en la nube (SPEC §2.5).
 * → { mark: '✔'|'↻'|'⚠'|'', kind: 'ok'|'busy'|'warn'|'off', text, action: null|'reload'|'pin'|'claim'|'force' }
 */
export function cloudStatusLine(status, { lastSyncAt = 0, now = Date.now(), unreadable = false } = {}) {
  switch (status) {
    case 'synced': {
      const ago = agoText(lastSyncAt, now);
      return { mark: '✔', kind: 'ok', text: ago ? `Guardado en la nube ${ago}` : 'Guardado en la nube', action: null };
    }
    case 'dirty': case 'uploading': case 'connecting':
      return { mark: '↻', kind: 'busy', text: 'Guardando…', action: null };
    case 'offline':
      return { mark: '⚠', kind: 'warn', text: 'Sin conexión: tu progreso está guardado en este dispositivo y se subirá solo cuando vuelva internet.', action: null };
    case 'elsewhere':
      return { mark: '⚠', kind: 'warn', text: 'Tu cuenta se ha abierto en otro dispositivo.', action: 'claim' };
    case 'need-pin':
      return { mark: '⚠', kind: 'warn', text: 'Vuelve a escribir tu PIN para seguir guardando en la nube.', action: 'pin' };
    case 'rules-outdated':
      return { mark: '⚠', kind: 'warn', text: 'El servidor no deja guardar: avisa a tu profe (reglas nuevas sin pegar).', action: null };
    case 'old-version':
      return { mark: '⚠', kind: 'warn', text: 'Este dispositivo tiene una versión antigua del juego: recarga la página.', action: 'reload' };
    case 'error':
      return unreadable
        ? { mark: '⚠', kind: 'warn', text: 'No se pudo leer tu progreso de la nube. Sigues con el de este dispositivo.', action: 'force' }
        : { mark: '⚠', kind: 'warn', text: 'No se pudo guardar en la nube. Tu progreso sigue guardado en este dispositivo.', action: null };
    default:
      return { mark: '', kind: 'off', text: 'Sin servidor de clase: tu progreso se guarda en este dispositivo.', action: null };
  }
}

/** Botón de Inicio (junto al perfil). → { label, mark, kind, aria, dot } */
export function homeChip(state, info = null, status = 'off', { hint = false } = {}) {
  if (state === 'signed') {
    const st = cloudStatusLine(status);
    return { label: 'Cuenta', mark: st.mark, kind: st.kind, dot: false, aria: `Mi cuenta: ${info?.nick || ''}. ${st.text}` };
  }
  return { label: 'Cuenta', mark: '', kind: 'off', dot: state === 'guest' && !!hint,
    aria: state === 'guest' ? 'Cuenta: guarda tu progreso en la nube' : 'Cuenta: hace falta el servidor de la clase' };
}

/** «🏆 320 · nivel 5» */
export const progressText = (p) => `🏆 ${Math.max(0, Math.floor(Number(p?.trophies) || 0))} · nivel ${Math.max(1, Math.floor(Number(p?.level) || 1))}`;

/**
 * Formulario «Crear mi cuenta». → { ok, errors: { nick, pin, pin2, code }, values: { nick, pin, code } }
 * (errors.x = texto en español o null). El PIN se escribe dos veces para no equivocarse.
 */
export function validateCreate({ nick = '', pin = '', pin2 = '', code = '' } = {}, nickCfg = {}) {
  const c = normalizeClassCode(code).slice(0, 6);
  const errors = {
    nick: accountNickProblem(nick, nickCfg),
    pin: isPin(pin) ? null : 'El PIN son 4 números.',
    pin2: !isPin(pin) || String(pin2) === String(pin) ? null : (String(pin2).length < 4 ? 'Repite tu PIN.' : 'Los dos PIN no coinciden.'),
    code: isClassCode(c) ? null : 'El código son 6 letras o números.',
  };
  if (isPin(pin) && String(pin2) === '') errors.pin2 = 'Repite tu PIN.';
  return { ok: !errors.nick && !errors.pin && !errors.pin2 && !errors.code, errors, values: { nick: String(nick).trim(), pin: String(pin), code: c } };
}

/** Formulario «Ya tengo cuenta». → { ok, errors: { nick, pin } } */
export function validateLogin({ nick = '', pin = '' } = {}) {
  const errors = {
    nick: String(nick).trim().length >= 2 ? null : 'Escribe tu apodo.',
    pin: isPin(pin) ? null : 'El PIN son 4 números.',
  };
  return { ok: !errors.nick && !errors.pin, errors };
}

/** «Cambiar mi PIN». → texto del error o null. */
export function newPinProblem({ oldPin = '', newPin = '', newPin2 = '' } = {}) {
  if (!isPin(oldPin)) return 'Escribe tu PIN de ahora (4 números).';
  if (!isPin(newPin)) return 'El PIN nuevo son 4 números.';
  if (String(newPin) !== String(newPin2)) return 'Los dos PIN nuevos no coinciden.';
  if (String(newPin) === String(oldPin)) return 'El PIN nuevo es igual que el de ahora.';
  return null;
}

/** Texto de un error al CREAR la cuenta (SPEC §2.3). */
export function createErrorText(err) {
  const code = err?.code || 'unknown';
  if (code === 'nick-taken') return 'Ese apodo ya está cogido. Prueba otro. Si es tu cuenta, pulsa «Ya tengo cuenta».';
  if (code === 'network') return 'No hay conexión a internet. Para crear la cuenta hace falta internet. Prueba de nuevo.';
  if (code === 'no-config') return ACCOUNT_MESSAGES['no-config'];
  if (code === 'auth-disabled') return 'El servidor no deja entrar: falta activar el acceso anónimo. Avisa a tu profe.';
  if (code === 'permission') return ACCOUNT_MESSAGES['rules-outdated'];
  if (code === 'nick-invalid' && err?.message) return err.message;
  if (code === 'unknown') return 'No se pudo crear la cuenta. Prueba de nuevo.';
  return ACCOUNT_MESSAGES[code] || 'No se pudo crear la cuenta. Prueba de nuevo.';
}

/** Texto de un error al UNIRSE a una clase o CAMBIAR de clase con la cuenta ya abierta. */
export function classErrorText(err) {
  if ((err?.code || 'unknown') === 'network') return 'Hace falta internet para cambiar de clase. Prueba cuando vuelva la conexión.';
  if (err?.code === 'unknown' || !err?.code) return 'No se pudo cambiar de clase. Prueba de nuevo.';
  return createErrorText(err);
}

/**
 * Valores iniciales de «Crear mi cuenta» cuando se llega desde Online con el código y el apodo ya tecleados: solo se usan si
 * valen (un código de 6 y un apodo que pasa el filtro). → { nick: string|null, code: string|null }
 */
export function createPrefill(params = {}, nickCfg = {}) {
  const code = normalizeClassCode(params?.code ?? '').slice(0, 6);
  const nick = String(params?.nick ?? '').replace(/\s+/g, ' ').trim();
  return { code: isClassCode(code) ? code : null, nick: nick && !accountNickProblem(nick, nickCfg) ? nick : null };
}

/** Texto de un error al ENTRAR con la cuenta (SPEC §2.4). */
export function loginErrorText(err) {
  const code = err?.code || 'unknown';
  if (code === 'network') return 'No hay conexión a internet. Para entrar con tu cuenta hace falta internet.';
  if (code === 'permission') return ACCOUNT_MESSAGES['rules-outdated'];
  if (code === 'unknown') return 'No se pudo entrar. Prueba de nuevo.';
  return ACCOUNT_MESSAGES[code] || 'No se pudo entrar. Prueba de nuevo.';
}

/** [web] Por qué no se puede jugar en línea: los motivos del servidor (shared/royale/linea.js, MOTIVOS), 'otro-sitio' y 'closed' (su profe ha cerrado la sala). */
const CLASS_NOTICES = {
  'sin-clase': 'Para jugar en línea tienes que estar en una clase. Pide el código a tu profe y escríbelo en «Mis clases», en el mapa de MultiGalaxia.',
  elige: 'Estás en más de una clase. ¿Con cuál quieres jugar?',
  permiso: 'Tu cuenta no tiene permiso para jugar en línea. Lo puede cambiar una persona adulta, en la Zona de adultos de MultiGalaxia.',
  apagado: 'Tu profe ha apagado este juego por ahora.',
  'otro-sitio': 'Has abierto el juego en otro ordenador o en otra pestaña, y solo se puede jugar en línea en un sitio a la vez.',
  closed: 'Tu profe ha cerrado la sala de tu clase por ahora. Cuando la abra, entrarás tú solo.',
};
/** Aviso cuando la cuenta se ha quedado sin clase (SPEC §2.8). null si todo va bien. */
export function classNoticeText(classState) {
  return CLASS_NOTICES[classState] || null;
}

const two = (n) => String(n).padStart(2, '0');
/** «Hoy 10:32», «Ayer 18:05», «12/03 09:10». */
export function backupWhen(at, now = Date.now()) {
  const d = new Date(Number(at) || 0); const n = new Date(now);
  const hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (x) => Math.floor(new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime() / 86400000);
  const diff = day(n) - day(d);
  if (diff === 0) return `Hoy ${hm}`;
  if (diff === 1) return `Ayer ${hm}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${hm}`;
}
/** Una fila de «Copias guardadas»: «Hoy 10:32 · 🏆 320 · nivel 5 · (de este dispositivo)». */
export function backupLine(b, now = Date.now()) {
  const from = b?.origin === 'cloud' ? '(de la nube)' : '(de este dispositivo)';
  return `${backupWhen(b?.at, now)} · ${progressText(b)} · ${from}`;
}
