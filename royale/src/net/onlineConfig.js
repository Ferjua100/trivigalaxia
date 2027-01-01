// Configuración de Firebase del modo Online (design/online/ARCHITECTURE.md §3.1). Orden de prioridad:
//   1. ?emulator=HOST:DBPORT[,AUTHPORT] (solo desarrollo y pruebas: proyecto falso «demo-mr», sin servidor real)
//   2. localStorage['mr_online_config'] (lo pega el profe en Ajustes > Zona del profesor > Online; vale para este dispositivo)
//   3. content/online_config.json → firebase (va VACÍA en el juego publicado)
// La configuración web de Firebase es pública por diseño (la seguridad está en las reglas de la base de datos).
// Puro salvo readStoredConfig/saveStoredConfig (localStorage, con try/catch).

import { abierto, configuracion } from '../../casa/juego/enlinea.js';   // [web]

export const STORAGE_KEY = 'mr_online_config';
export const CONFIG_KEYS = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'appId'];
export const EMULATOR_PROJECT = 'demo-mr';
// El emulador aplica database.rules.json (firebase.json) a la instancia por defecto «<proyecto>-default-rtdb».
export const EMULATOR_NAMESPACE = `${EMULATOR_PROJECT}-default-rtdb`;
const CODE_PREFIX = 'MR1.';

/** ¿Configuración completa y con una dirección de Realtime Database válida? */
export function isConfigured(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  if (cfg.emulator) return true;
  const ok = (k) => typeof cfg[k] === 'string' && cfg[k].trim().length > 0;
  if (!ok('apiKey') || !ok('databaseURL') || !ok('projectId')) return false;
  return /^https:\/\/[a-z0-9.-]+\.(firebaseio\.com|firebasedatabase\.app)\/?$/i.test(cfg.databaseURL.trim());
}

function pickKeys(o) {
  const out = {};
  for (const k of CONFIG_KEYS) if (typeof o?.[k] === 'string') out[k] = o[k].trim();
  return out;
}
const b64urlEncode = (s) => {
  const b = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64');
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = (s) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString('utf8');
};

/** «Código de conexión» (MR1.xxxx) para pegar la misma configuración rápido en otros dispositivos de la clase. */
export function connectionCode(cfg) { return CODE_PREFIX + b64urlEncode(JSON.stringify(pickKeys(cfg))); }

/**
 * Lee lo que pegó el profe: el fragmento de la consola de Firebase (const firebaseConfig = { apiKey: "...", ... };), un JSON
 * o un código de conexión. Devuelve { ok, config, reason } (reason en español si no vale).
 */
export function parseFirebaseSnippet(text) {
  const t = String(text ?? '').trim();
  if (!t) return { ok: false, config: null, reason: 'Pega la configuración de Firebase (o el código de conexión).' };
  let obj = null;
  if (t.startsWith(CODE_PREFIX)) {
    try { obj = JSON.parse(b64urlDecode(t.slice(CODE_PREFIX.length).trim())); } catch { return { ok: false, config: null, reason: 'El código de conexión no es válido. Cópialo otra vez.' }; }
  } else {
    try { obj = JSON.parse(t); } catch { obj = null; }
    if (!obj) {
      // Fragmento JavaScript: se leen solo pares clave: "texto" (sin ejecutar nada).
      obj = {};
      const re = /([A-Za-z_$][\w$]*|"[^"]+"|'[^']+')\s*:\s*("([^"\\]|\\.)*"|'([^'\\]|\\.)*'|`[^`]*`)/g;
      let m;
      while ((m = re.exec(t))) {
        const k = m[1].replace(/^["']|["']$/g, '');
        const v = m[2].slice(1, -1);
        obj[k] = v;
      }
    }
    if (obj && obj.firebaseConfig && typeof obj.firebaseConfig === 'object') obj = obj.firebaseConfig;
  }
  const config = pickKeys(obj || {});
  if (!config.apiKey || !config.projectId) return { ok: false, config: null, reason: 'Falta apiKey o projectId. Copia el bloque firebaseConfig completo.' };
  if (!config.databaseURL) return { ok: false, config: null, reason: 'Falta databaseURL: crea primero la Realtime Database y vuelve a copiar la configuración.' };
  if (!isConfigured(config)) return { ok: false, config: null, reason: 'La databaseURL no parece de Firebase (debe empezar por https:// y acabar en firebaseio.com o firebasedatabase.app).' };
  return { ok: true, config, reason: null };
}

/** Parámetros de desarrollo de la URL (solo valen con ?emulator=). */
export function parseDevParams(search = '') {
  let q;
  try { q = new URLSearchParams(search); } catch { return null; }
  const em = q.get('emulator');
  if (!em) return null;
  const m = /^([A-Za-z0-9.-]+|\[[0-9a-fA-F:]+\]):(\d{2,5})(?:,(\d{2,5}))?$/.exec(em.trim());
  if (!m) return null;
  const num = (k) => { const v = Number(q.get(k)); return Number.isFinite(v) && v > 0 ? v : null; };
  // warEveryDay=1: guerras de clanes con todos los días de batalla (las pruebas e2e también pasan en sábado y domingo; el
  // emulador lleva las reglas con el mismo cambio, tests/net/emu.mjs loadRules({ warEveryDay: true })).
  return { host: m[1], dbPort: Number(m[2]), authPort: Number(m[3] || 9099), mmAiAfter: num('mmAiAfter'), dcTimeout: num('dcTimeout'), warEveryDay: q.get('warEveryDay') === '1' };
}

/** Configuración de Firebase para el emulador local (proyecto falso «demo-mr»). */
export function emulatorConfig(dev) {
  return {
    apiKey: 'demo-key', authDomain: `${EMULATOR_PROJECT}.firebaseapp.com`, projectId: EMULATOR_PROJECT, appId: 'demo-app',
    databaseURL: `http://${dev.host}:${dev.dbPort}?ns=${EMULATOR_NAMESPACE}`,
    emulator: { host: dev.host, dbPort: dev.dbPort, authPort: dev.authPort },
  };
}

export function readStoredConfig(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw);
    const cfg = pickKeys(o?.config || {});
    return isConfigured(cfg) ? cfg : null;
  } catch { return null; }
}
export function saveStoredConfig(cfg, storage = globalThis.localStorage) {
  try { storage?.setItem(STORAGE_KEY, JSON.stringify({ v: 1, config: pickKeys(cfg), savedAt: Date.now() })); return true; } catch { return false; }
}
export function clearStoredConfig(storage = globalThis.localStorage) {
  try { storage?.removeItem(STORAGE_KEY); return true; } catch { return false; }
}

/**
 * Configuración efectiva: { config, source: 'emulator'|'teacher'|'content'|null, dev }.
 * config null = sin servidor (la pantalla Online explica al profe cómo activarlo).
 */
export function loadOnlineConfig(content, { search = globalThis.location?.search || '', storage = globalThis.localStorage } = {}) {
  return abierto() ? configuracion() : { config: null, source: null, dev: null };   // [web] la conexión es la de la página, o no hay
  const dev = parseDevParams(search);
  if (dev) return { config: emulatorConfig(dev), source: 'emulator', dev };
  const stored = readStoredConfig(storage);
  if (stored) return { config: stored, source: 'teacher', dev: null };
  const c = pickKeys(content?.online?.firebase || {});
  if (isConfigured(c)) return { config: c, source: 'content', dev: null };
  return { config: null, source: null, dev: null };
}
