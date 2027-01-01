// Online (pantallas): una sola sesión de Firebase por partida del juego, compartida por la sala de la clase, el combate en
// directo y la pestaña Online de la Zona del profesor (con una cuenta de alumno activa, la del profe va aparte: connectTeacher). El SDK de Firebase (src/vendor/firebase.js) se descarga SOLO al
// conectar (import() perezoso dentro de net/firebaseClient.js): quien nunca entra en Online no lo carga.
import { loadOnlineConfig } from '../net/onlineConfig.js';
import { conexion } from '../../casa/juego/firebase.js';   // [web]
import { recuerdaClase } from '../../casa/juego/enlinea.js';
import { normalizeKey } from '../net/teacherKey.js';

let current = null;   // { key, session, connecting }
let closing = null;   // cierre en curso (dos clientes vivos con el mismo nombre de app no pueden coexistir)
let teacherCur = null;   // { key, session, connecting }: sesión de PROFE cuando el juego está con una cuenta de alumno

// Cuentas (design/accounts/ARCHITECTURE.md §8.6 y D1): dos apps de Firebase con nombre FIJO. El invitado (anónimo) vive en
// 'mr-online-1' (el nombre que ya usaban las instalaciones: su uid de siempre se conserva) y la cuenta en 'mr-cuenta'.
export const GUEST_APP = 'mr-online-1';
export const ACCOUNT_APP = 'mr-cuenta';
// Lo instala src/ui/accountClient.js: () => ({ active, fb, ready(), keepLinked }).
//   active: hay una cuenta con la sesión abierta en este dispositivo → Online usa SU cliente de Firebase (compartido con el
//     guardado en la nube; la sesión Online no lo cierra). ready(): espera a que ese cliente termine de conectar.
//   keepLinked: hay un alta a medias (el anónimo ya está enlazado): la app de invitado no debe sustituirlo por otro anónimo.
let accountHook = null;
export function setAccountHook(fn) { accountHook = typeof fn === 'function' ? fn : null; }
const accountNow = () => { try { return accountHook?.() || null; } catch { return null; } };

/** Configuración efectiva { config, source, dev } (config null = el profe aún no ha activado Online). */
export function onlineConfigInfo(ctx) {
  try { return loadOnlineConfig(ctx.content); } catch { return { config: null, source: null, dev: null }; }
}

const keyOf = (info, who = 'invitado') => `${JSON.stringify(info.config || null)}|${who}`;
const logOf = (info) => (m) => { try { if (info.dev) console.info('[online]', m); } catch { /* nada */ } };

/** Sesión (sin conectar todavía) para la configuración actual; null si no hay configuración. */
export async function getOnlineSession(ctx) {
  const info = onlineConfigInfo(ctx);
  if (!info.config) return null;
  const acct = accountNow();
  const useAccount = !!(acct?.active && acct.fb);
  const key = keyOf(info, useAccount ? 'cuenta' : 'invitado');
  if (current && current.key === key && (!useAccount || current.fb === acct.fb)) return current.session;
  if (current) await closeOnlineSession();
  if (closing) await closing;
  // Con cuenta, la sesión de profe (app de invitado) y la del juego (app de la cuenta) son distintas; sin cuenta comparten
  // la app de invitado: no pueden estar las dos vivas a la vez.
  if (!useAccount && teacherCur) await closeTeacherSession();
  const { createOnlineSession } = await import('../net/onlineSession.js');
  if (current) return current.session;   // otra llamada la creó mientras se cargaba el módulo
  const session = createOnlineSession({ content: ctx.content, config: info.config, dev: info.dev, log: logOf(info),
    ...(useAccount ? { fb: acct.fb } : { fbOptions: { appName: GUEST_APP, mode: 'guest', linked: acct?.keepLinked ? 'keep' : 'replace' } }) });
  current = { key, session, info, fb: useAccount ? acct.fb : null, ready: useAccount ? acct.ready : null };
  return session;
}

/** Sesión conectada (anónima, o la de la cuenta si la hay). Lanza el error de connect() con .code y mensaje en español. */
export async function connectOnline(ctx) {
  const s = await getOnlineSession(ctx);
  if (!s) { const e = new Error('Online todavía no está activado.'); e.code = 'no-config'; throw e; }
  if (!current.connecting) recuerdaClase(ctx);   // [web]
  const c = current;
  c.uses = (c.uses || 0) + 1;   // quién la ha pedido (classMathClient cierra la suya solo si nadie más la ha usado)
  if (!c.connecting) {
    c.connecting = (async () => { if (c.ready) { try { await c.ready(); } catch { /* lo dirá connect() */ } } return s.connect(); })()
      .catch((e) => { c.connecting = null; throw e; });
  }
  await c.connecting;
  return s;
}

export function currentOnlineSession() { return current?.session || null; }
/** Veces que se ha pedido la sesión actual con connectOnline (0 si no hay). */
export function onlineSessionUses() { return current?.uses || 0; }
/** ¿La sesión actual es la de una cuenta de alumno (y no la de invitado)? */
export function onlineSessionIsAccount() { return !!current?.fb; }

export async function closeOnlineSession() {
  const c = current; current = null;
  if (!c) { if (closing) await closing; return; }
  // [web] Sin conexión nadie contesta a la despedida: se espera un momento, y ninguno si el servidor ya ha dicho que no
  const p = (async () => {
    const { fb } = c.session;
    try { await Promise.race([c.session.close(), new Promise((r) => { setTimeout(r, fb.db?.quiere === false ? 0 : 1500); })]); } catch { /* nada */ }
    await fb.close();
  })();
  closing = p;
  try { await p; } finally { if (closing === p) closing = null; }
}

/**
 * Sesión de PROFE (design/accounts/ARCHITECTURE.md D3): SIEMPRE anónima (app de invitado), nunca la cuenta de un alumno.
 * Sin cuenta activa es la misma sesión que connectOnline; con una cuenta activa es una segunda sesión que solo vive dentro
 * de la Zona del profesor (closeTeacherSession al salir).
 */
export async function connectTeacher(ctx) {
  const acct = accountNow();
  if (!(acct?.active && acct.fb)) return connectOnline(ctx);
  const info = onlineConfigInfo(ctx);
  if (!info.config) { const e = new Error('Online todavía no está activado.'); e.code = 'no-config'; throw e; }
  const key = keyOf(info, 'profe');
  if (teacherCur && teacherCur.key !== key) await closeTeacherSession();
  if (!teacherCur) {
    if (closing) await closing;
    const { createOnlineSession } = await import('../net/onlineSession.js');
    if (!teacherCur) {
      const gameDebug = typeof window !== 'undefined' ? window.__MR_ONLINE : null;
      const session = createOnlineSession({ content: ctx.content, config: info.config, dev: info.dev, log: logOf(info), fbOptions: { appName: GUEST_APP, mode: 'guest' } });
      // La depuración (window.__MR_ONLINE) sigue apuntando a la sesión del juego.
      if (gameDebug && typeof window !== 'undefined') window.__MR_ONLINE = gameDebug;
      teacherCur = { key, session, connecting: null };
    }
  }
  const t = teacherCur;
  if (!t.connecting) t.connecting = t.session.connect().catch((e) => { t.connecting = null; throw e; });
  await t.connecting;
  return t.session;
}
export async function closeTeacherSession() {
  const t = teacherCur; teacherCur = null;
  if (!t) return;
  const p = (async () => { try { await t.session.close(); } catch { /* nada */ } })();
  closing = p;
  try { await p; } finally { if (closing === p) closing = null; }
}
export function currentTeacherSession() { return teacherCur?.session || (accountNow()?.active ? null : current?.session) || null; }

/**
 * Sesión de profe + permiso de moderación (lo que hacían por su cuenta las pestañas del profe): si el dispositivo aún no
 * modera y tiene la clave de profe guardada, se registra con ella.
 * → { session, moderating, reason: null | 'no-key' | 'key-not-in-rules' }. Lanza los errores de conexión.
 */
export async function ensureTeacher(ctx) {
  const session = await connectTeacher(ctx);
  const svc = session.clans;
  let ok = false;
  try { ok = await svc.isModerator(); } catch { ok = false; }
  const k = normalizeKey(teacherKey());
  if (!ok && k) {
    try { await svc.registerModerator(k, teacherClasses()[0]?.code || null); ok = true; } catch (e) { if (e?.code !== 'not-mod') throw e; }
  }
  return { session, moderating: ok, reason: ok ? null : (k ? 'key-not-in-rules' : 'no-key') };
}

// [web] La clase en la que está conectado el profe (se elige arriba, en la Zona del profesor). Las clases las lleva «Mis clases».
const CLASSES_KEY = 'mr_online_classes';
export function teacherClasses() {
  const { saludo } = conexion;
  return saludo?.profe ? [{ code: saludo.codigo, label: saludo.clase.nombre, closed: false }] : [];
}
export function saveTeacherClasses(list) {
  try { localStorage.setItem(CLASSES_KEY, JSON.stringify(list.slice(0, 30))); return true; } catch { return false; }
}

// Clave del profe de ESTE dispositivo (design/clans/ARCHITECTURE.md §8.1): va dentro de las reglas que el profe pega en la
// consola de Firebase. Fuera de la partida guardada (como los códigos de clase).
const TEACHER_KEY = 'mr_teacher_key';
export function teacherKey() {
  try { return localStorage.getItem(TEACHER_KEY) || null; } catch { return null; }
}
export function saveTeacherKey(k) {
  try { if (k) localStorage.setItem(TEACHER_KEY, k); else localStorage.removeItem(TEACHER_KEY); return true; } catch { return false; }
}

// ---------------------------------------------------------------- Competitivo Online: mi fila del ranking de la clase

/**
 * Publica MI fila del ranking de la Liga Online (design/competitive_online/ARCHITECTURE.md §6.3). La llaman la sala al
 * entrar, el fin de una partida por liga y «🔄 Actualizar». Solo mi fila (apodo, avatar, puntos, liga, temporada): nada más.
 * Si he cambiado de clase en esta temporada, primero quita la fila de la clase anterior. Los fallos son silenciosos: se
 * reintenta en la siguiente ocasión (mis puntos están en la partida guardada, no en el ranking).
 * → { ok: true, row, capped } | { ok: false, reason: 'locked' | 'empty' | 'rulesOld' | 'offline' | 'denied' }
 */
export async function publishLeagueRow(ctx, session, { code, nick, avatar = null } = {}) {
  const L = ctx?.onlineLeague;
  if (!L?.isUnlocked?.() || !session?.league || !code) return { ok: false, reason: 'locked' };
  let row = null; let pub = null; let seasonNow = -1;
  try { row = L.row({ nick, avatar }); pub = L.lastPublished(); seasonNow = L.state().season.index; } catch { return { ok: false, reason: 'empty' }; }
  // Cambio de clase: mi fila deja de salir en la clase anterior (solo importa la temporada en curso; las viejas se limpian solas).
  if (pub && pub.code && pub.code !== code) {
    if (pub.season === seasonNow) { try { await session.league.removeRow({ season: pub.season, code: pub.code }); } catch { /* se quedará hasta fin de temporada */ } }
    try { L.notePublished(null); } catch { /* nada */ }
    pub = null;
  }
  if (!row) return { ok: false, reason: 'empty' };
  let r;
  try { r = await session.league.publishRow({ season: row.s, row, prev: pub && pub.season === row.s ? { p: pub.p, at: pub.at } : null, code }); }
  catch { return { ok: false, reason: 'offline' }; }
  if (r?.ok) { try { L.notePublished({ code, season: row.s, p: r.row.p, at: r.row.at }); } catch { /* nada */ } }
  return r || { ok: false, reason: 'offline' };
}
