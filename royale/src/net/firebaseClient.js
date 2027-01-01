// Cliente de Firebase del modo Online (design/online/ARCHITECTURE.md §2.1): Realtime Database + acceso anónimo.
// El SDK (src/vendor/firebase.js) se carga con import() SOLO al conectar: el resto del juego no lo descarga.
// En las pruebas de Node se inyecta el paquete npm (opción sdk).
//
//   const fb = createFirebaseClient({ config });  await fb.connect();  fb.uid, fb.ref('rooms/...'), fb.serverNow()
// Errores de connect() → Error con .code: 'no-config' | 'network' | 'auth-disabled' | 'permission' | 'unknown' y un
// mensaje en español para la pantalla.
// Cuentas (apodo + PIN, design/accounts/ARCHITECTURE.md §8.1): opciones appName y mode, y linkPassword / signInPassword /
// changePassword / signOutUser / onAuthLost, que lanzan AccountError con los códigos de src/net/accountLogic.js.

import { accountError, classifyAccountError } from './accountLogic.js';

let appCounter = 0;

export const FB_MESSAGES = {
  'no-config': 'Online todavía no está activado: tu profe tiene que preparar el servidor de la clase.',
  network: 'No hay conexión a internet. Prueba de nuevo.',
  'auth-disabled': 'El servidor no deja entrar: falta activar el acceso anónimo. Avisa a tu profe.',
  permission: 'El servidor no deja entrar. Avisa a tu profe (reglas sin pegar).',
  unknown: 'No se pudo conectar con el servidor. Prueba de nuevo.',
};

export function fbError(code, cause = null) {
  const e = new Error(FB_MESSAGES[code] || FB_MESSAGES.unknown);
  e.code = code; e.cause = cause;
  return e;
}

/** Traduce un error del SDK a uno de nuestros códigos. */
export function classifyError(err) {
  const c = String(err?.code || '') + ' ' + String(err?.message || '');
  if (/PERMISSION_DENIED|permission[_-]denied/i.test(c)) return 'permission';
  if (/operation-not-allowed|admin-restricted-operation|ADMIN_ONLY_OPERATION/i.test(c)) return 'auth-disabled';
  if (/network|offline|unavailable|timeout|Failed to fetch/i.test(c)) return 'network';
  return 'unknown';
}

/**
 * @param {{ config: object, sdk?: object, loader?: () => Promise<object>, persistence?: 'auto'|'memory', connectTimeoutMs?: number,
 *   appName?: string|null, mode?: 'guest'|'account', linked?: 'replace'|'keep' }} o
 *   appName: nombre FIJO de la app de Firebase (la sesión guardada de Auth va por apiKey + nombre). null = `mr-online-N`.
 *     El juego usa 'mr-online-1' para el invitado (anónimo) y 'mr-cuenta' para la cuenta (design/accounts/ARCHITECTURE.md D1).
 *   mode 'guest' (el de siempre): sesión ANÓNIMA. mode 'account': sesión de una cuenta (apodo + PIN); connect() NUNCA entra
 *     como anónimo: si no hay una cuenta con la sesión abierta lanza 'need-pin' (hay que llamar a signInPassword).
 *   linked (solo 'guest'): qué hacer si la app de invitado tiene dentro un usuario con contraseña (un alta que se cortó antes
 *     de pasar la sesión a 'mr-cuenta'): 'replace' = salir y entrar como anónimo nuevo; 'keep' = usarlo (para terminar el alta).
 */
export function createFirebaseClient({ config, sdk = null, loader = null, persistence = 'auto', connectTimeoutMs = 15000,
  appName = null, mode = 'guest', linked = 'replace' } = {}) {
  let S = sdk; let app = null; let auth = null; let db = null;
  let uid = null; let offset = 0; let connected = false;
  let infoOn = false; let leaving = false;
  const connListeners = new Set();
  const lostListeners = new Set();
  const unsubs = [];

  /** Carga el SDK y crea la app (sin entrar todavía). */
  async function ensureApp() {
    if (app) return;
    if (!config || (!config.emulator && !config.databaseURL)) throw fbError('no-config');
    try {
      if (!S) S = loader ? await loader() : await import('../vendor/firebase.js');
    } catch (e) { throw fbError('network', e); }
    const { emulator, ...webConfig } = config;
    try {
      app = S.initializeApp(webConfig, appName || `mr-online-${++appCounter}`);
      const pers = persistence === 'memory' || !S.indexedDBLocalPersistence
        ? [S.inMemoryPersistence]
        : [S.indexedDBLocalPersistence, S.browserLocalPersistence, S.inMemoryPersistence].filter(Boolean);
      auth = S.initializeAuth(app, { persistence: pers });
      if (emulator) S.connectAuthEmulator(auth, `http://${emulator.host}:${emulator.authPort}`, { disableWarnings: true });
      db = S.getDatabase(app, webConfig.databaseURL);
      if (emulator) S.connectDatabaseEmulator(db, emulator.host, emulator.dbPort);
    } catch (e) { app = null; auth = null; db = null; throw fbError('unknown', e); }
  }
  /** Espera a que Auth haya leído la sesión guardada (si el SDK lo permite). */
  async function authReady() {
    if (typeof auth?.authStateReady !== 'function') return;
    try { await withTimeout(auth.authStateReady(), connectTimeoutMs); } catch (e) { if (e?.code === 'timeout') throw fbError('network', e); }
  }
  function startInfo() {
    if (infoOn || !db) return;
    infoOn = true;
    unsubs.push(S.onValue(S.ref(db, '.info/serverTimeOffset'), (s) => { offset = Number(s.val()) || 0; }));
    unsubs.push(S.onValue(S.ref(db, '.info/connected'), (s) => {
      connected = !!s.val();
      for (const fn of [...connListeners]) { try { fn(connected); } catch (err) { console.error('[online]', err); } }
    }));
    // La sesión se pierde sin que la cerremos nosotros (PIN cambiado en otro dispositivo, cuenta borrada): aviso.
    if (S.onAuthStateChanged) {
      unsubs.push(S.onAuthStateChanged(auth, (user) => {
        if (user || !uid || leaving) return;
        uid = null;
        for (const fn of [...lostListeners]) { try { fn('session-expired'); } catch (err) { console.error('[online]', err); } }
      }));
    }
  }
  const acctFail = (e) => accountError(classifyAccountError(e?.code === 'timeout' ? { code: 'network' } : e), e);
  const anon = async () => {
    try {
      const cred = await withTimeout(S.signInAnonymously(auth), connectTimeoutMs);
      return cred.user.uid;
    } catch (e) { throw fbError(e?.code === 'timeout' ? 'network' : classifyError(e), e); }
  };

  const client = {
    get uid() { return uid; },
    get db() { return db; },
    get sdk() { return S; },
    get connected() { return connected; },
    get emulator() { return !!config?.emulator; },
    get mode() { return mode; },
    /** 'anonymous' | 'password' | null (sin sesión). */
    get provider() { const u = auth?.currentUser; return u && uid ? (u.isAnonymous ? 'anonymous' : 'password') : null; },
    /** Correo sintético de la cuenta (apodo@mr-royale.example.com) o null. */
    get email() { return (uid && auth?.currentUser?.email) || null; },

    async connect() {
      if (uid) return { uid };
      await ensureApp();
      await authReady();
      const cur = auth.currentUser;
      if (mode === 'account') {
        // Cuenta: se usa la sesión guardada. NUNCA signInAnonymously (sustituiría a la cuenta por un anónimo nuevo).
        if (!cur || cur.isAnonymous) throw accountError('need-pin');
        try { await withTimeout(cur.getIdToken(), connectTimeoutMs); } catch (e) {
          const c = classifyAccountError(e?.code === 'timeout' ? { code: 'network' } : e);
          // Sin red se sigue con la sesión guardada (la base de datos reintenta sola); una sesión caducada pide el PIN.
          if (c !== 'network') throw accountError(c === 'session-expired' || c === 'need-pin' ? 'need-pin' : c, e);
        }
        uid = cur.uid;
      } else if (cur && cur.isAnonymous) {
        uid = cur.uid;                                  // el invitado de siempre (la sesión guardada)
      } else if (cur && linked === 'keep') {
        uid = cur.uid;                                  // alta a medias: se termina con esta sesión
      } else {
        if (cur) { try { await S.signOut(auth); } catch { /* nada */ } }
        uid = await anon();
      }
      startInfo();
      return { uid };
    },

    /** Convierte al invitado (anónimo) en una cuenta CONSERVANDO su uid. Si falla, sigue siendo el mismo anónimo. → { uid } */
    async linkPassword(email, password) {
      const cur = auth?.currentUser;
      if (!uid || !cur) throw accountError('not-signed');
      if (!cur.isAnonymous) { if (cur.email === email) return { uid }; throw accountError('nick-taken'); }
      try {
        const cred = await withTimeout(S.linkWithCredential(cur, S.EmailAuthProvider.credential(email, password)), connectTimeoutMs);
        uid = cred.user.uid;
      } catch (e) { throw acctFail(e); }
      return { uid };
    },
    /** Entra con apodo + PIN (solo mode 'account'). → { uid } (el mismo uid en cualquier dispositivo). */
    async signInPassword(email, password) {
      if (mode !== 'account') throw new Error('signInPassword: solo en un cliente de cuenta');
      await ensureApp();
      try {
        const cred = await withTimeout(S.signInWithEmailAndPassword(auth, email, password), connectTimeoutMs);
        uid = cred.user.uid;
      } catch (e) { throw acctFail(e); }
      startInfo();
      return { uid };
    },
    /** Cambia la contraseña (PIN): reautentica con la de ahora y pone la nueva. */
    async changePassword(oldPassword, newPassword) {
      const cur = auth?.currentUser;
      if (!uid || !cur || cur.isAnonymous || !cur.email) throw accountError('not-signed');
      try {
        await withTimeout(S.reauthenticateWithCredential(cur, S.EmailAuthProvider.credential(cur.email, oldPassword)), connectTimeoutMs);
        await withTimeout(S.updatePassword(cur, newPassword), connectTimeoutMs);
      } catch (e) { throw acctFail(e); }
    },
    /** Cierra la sesión. El cliente queda sin uid: hay que cerrarlo (close) o volver a entrar. */
    async signOutUser() {
      leaving = true;
      try { if (auth) await S.signOut(auth); } catch { /* nada */ } finally { uid = null; leaving = false; }
    },
    /** Solo para la sonda «Comprobar» de la profe: crea un usuario de correo de prueba y lo borra al momento. */
    async probePasswordUser(email, password) {
      await ensureApp();
      leaving = true;
      try {
        const cred = await withTimeout(S.createUserWithEmailAndPassword(auth, email, password), connectTimeoutMs);
        try { await S.deleteUser(cred.user); } catch { try { await S.signOut(auth); } catch { /* nada */ } }
      } catch (e) { throw acctFail(e); } finally { leaving = false; }
    },
    /** fn('session-expired') cuando la sesión se pierde sin haberla cerrado aquí. → función para dejar de escuchar. */
    onAuthLost(fn) { lostListeners.add(fn); return () => lostListeners.delete(fn); },

    ref(path) { return S.ref(db, path); },
    /** Hora del servidor estimada (ms). */
    serverNow() { return Date.now() + offset; },
    get serverOffset() { return offset; },
    onConnected(fn) { connListeners.add(fn); fn(connected); return () => connListeners.delete(fn); },
    async close() {
      leaving = true;
      for (const u of unsubs.splice(0)) { try { u(); } catch { /* nada */ } }
      connListeners.clear(); lostListeners.clear(); infoOn = false;
      if (app && S?.deleteApp) { try { await S.deleteApp(app); } catch { /* nada */ } }
      app = null; db = null; auth = null; uid = null; connected = false; leaving = false;
    },
    /** Solo pruebas: corta / recupera la conexión de este cliente. */
    goOffline() { if (db) S.goOffline(db); },
    goOnline() { if (db) S.goOnline(db); },
  };
  return client;
}

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { const e = new Error('timeout'); e.code = 'timeout'; reject(e); }, ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/** Lee un valor una vez (con el SDK modular). */
export async function readOnce(fb, path) {
  const snap = await fb.sdk.get(fb.ref(path));
  return snap.exists() ? snap.val() : null;
}
