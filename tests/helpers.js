// Utilidades de test para TODAS las áreas del servidor. Guía de uso en docs/ARCHITECTURE.md §Tests.
//
//   import { test } from 'node:test';
//   import assert from 'node:assert/strict';
//   import { startTestServer } from '../helpers.js';
//
//   test('compra un planeta', async (t) => {
//     const srv = await startTestServer();
//     t.after(() => srv.close());
//     const { client, user } = await srv.registerUser();
//     srv.services.wallet.addCoins(user.id, 500, 'test');
//     const res = await client.post('/api/shop/buy', { kind: 'pack', id: 'gamma' });
//     assert.equal(res.status, 200);
//   });
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createServer } from '../server/index.js';
import { createContext, closeContext } from '../server/lib/context.js';
import { nameHasProfanity } from '../server/lib/profanity.js';
import { writeCrosswords } from './fixtures/crosswords.js';
import { writeSpecials } from './fixtures/crosswordSpecials.js';
import { rightAnswer } from '../shared/formats.js';
import { makeHandsQuestions } from './fixtures/hands.js';
import { DEFAULT_TEST_PACKS, writeContentDir } from './fixtures/packs.js';

export { DEFAULT_TEST_PACKS, writeContentDir, makeQuestions } from './fixtures/packs.js';

const DAY_MS = 86_400_000;
export const TEST_PASSWORD = 'secreto123';
/** Contraseña de adultos de la instalación en los tests (inventada; la de verdad la pone el dueño en ADULT_PASSWORD). */
export const TEST_ADULT_PASSWORD = 'clave-adultos-de-prueba';
let userCounter = 0;

// Sufijo único para apodos generados. Solo consonantes: con dígitos, el filtro de palabras malsonantes
// (que lee 5→s, 3→e, 0→o...) acababa rechazando de vez en cuando apodos como «Unit53x0» (…sexo).
const CONSONANTS = 'bcdfghjklmnpqrtvwz';
function uniqueSuffix() {
  let n = ++userCounter;
  let out = '';
  do { out = CONSONANTS[n % CONSONANTS.length] + out; n = Math.floor(n / CONSONANTS.length); } while (n > 0);
  let name;                          // aun así salen siglas malsonantes («…hdp»): se vuelve a tirar
  do {
    name = out;
    for (let i = 0; i < 4; i++) name += CONSONANTS[Math.floor(Math.random() * CONSONANTS.length)];
  } while (nameHasProfanity(`Tester${name}`) || nameHasProfanity(`Unit${name}`));
  return name;
}

/** Opciones de configuración comunes a todos los tests (rápidas y silenciosas). */
function testConfig(root, { packs, config, rateLimits, crosswords, specials = [] }) {
  if (crosswords) writeCrosswords(writeContentDir(join(root, 'content'), packs), { all: crosswords === 'todos' });
  if (specials.length) writeSpecials(join(root, 'content'), specials);
  return {
    PORT: 0,
    HOST: '127.0.0.1',
    NODE_ENV: 'test',
    DATA_DIR: join(root, 'data'),
    CONTENT_DIR: writeContentDir(join(root, 'content'), packs),
    ...(packs.some((def) => def.mapQuestions) && { PUBLIC_DIR: join(root, 'public') }), // con los mapas de prueba (fixtures/maps.js)
    RATE_LIMITS: rateLimits,
    SCRYPT_COST: 1024, // hashes rápidos; el formato guarda el coste, así que todo funciona igual
    LOG_LEVEL: 'silent',
    // Contraseña de adultos de prueba (config: { ADULT_PASSWORD: '' } para probar un servidor sin ella). Nunca se
    // heredan las del entorno (ni la antigua ADULT_MASTER_PIN).
    ADULT_PASSWORD: TEST_ADULT_PASSWORD,
    ADULT_MASTER_PIN: '',
    ...config,
  };
}

/** Reloj controlable: el servidor ve Date.now() + desfase. */
function createClock(ctxRef) {
  let offset = 0;
  const install = () => ctxRef().setClock(() => Date.now() + offset);
  return {
    /** Fija la hora del servidor (ms epoch, Date o cadena ISO). */
    setNow(value) { offset = new Date(value).getTime() - Date.now(); install(); },
    /** Adelanta (o atrasa) el reloj del servidor. */
    advanceTime(ms) { offset += ms; install(); },
    advanceDays(days) { offset += days * DAY_MS; install(); },
    resetClock() { offset = 0; ctxRef().setClock(null); },
  };
}

// ───────────────────────── cliente HTTP con tarro de cookies ─────────────────────────

/**
 * Cliente HTTP mínimo que recuerda las cookies (una «pestaña» de navegador).
 * Todas las llamadas devuelven { status, ok, body, text, headers } (body = JSON si lo era, o el texto).
 * @param {string} baseUrl
 * @param {{ headers?: Record<string, string> }} [defaults] cabeceras que se envían siempre (p. ej. { origin })
 */
export function createClient(baseUrl, defaults = {}) {
  const cookies = new Map();
  const cookieHeader = () => [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');

  function storeCookies(res) {
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';').map((part) => part.trim());
      const cut = pair.indexOf('=');
      const name = pair.slice(0, cut);
      const value = pair.slice(cut + 1);
      const expired = !value || attrs.some((a) => /^max-age=0$/i.test(a));
      if (expired) cookies.delete(name); else cookies.set(name, value);
    }
  }

  /**
   * @param {string} method @param {string} path
   * @param {any} [body] objeto (se envía como JSON), o cadena o Buffer (se envían tal cual)
   * @param {{ headers?: Record<string, string> }} [opts]
   */
  async function request(method, path, body, opts = {}) {
    const headers = { ...defaults.headers, ...opts.headers };
    if (cookies.size && headers.cookie === undefined) headers.cookie = cookieHeader();
    if (body !== undefined && headers['content-type'] === undefined) headers['content-type'] = 'application/json';
    const res = await fetch(baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body),
      redirect: 'manual',
    });
    storeCookies(res);
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch { /* no era JSON */ }
    return { status: res.status, ok: res.ok, body: parsed, text, headers: res.headers };
  }

  return {
    baseUrl,
    cookies,
    cookieHeader,
    request,
    get: (path, opts) => request('GET', path, undefined, opts),
    post: (path, body = {}, opts) => request('POST', path, body, opts),
    put: (path, body = {}, opts) => request('PUT', path, body, opts),
    patch: (path, body = {}, opts) => request('PATCH', path, body, opts),
    delete: (path, body, opts) => request('DELETE', path, body, opts),
  };
}

// ───────────────────────── WebSocket ─────────────────────────

/**
 * Abre un WebSocket contra /ws y devuelve un envoltorio que guarda los mensajes recibidos.
 * @param {string} wsUrl  p. ej. ws://127.0.0.1:1234/ws
 * @param {{ client?: ReturnType<typeof createClient>, guest?: boolean|string, query?: Record<string, string>,
 *           headers?: Record<string, string>, timeout?: number }} [opts]
 *        client: usa sus cookies (usuario con sesión); guest: true (invitado nuevo) o un token de invitado
 */
export function openWs(wsUrl, { client, guest, query = {}, headers = {}, timeout = 3000 } = {}) {
  const url = new URL(wsUrl);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  if (guest) url.searchParams.set('guest', guest === true ? '1' : guest);
  const allHeaders = { ...headers };
  if (client?.cookies.size && !guest) allHeaders.cookie = client.cookieHeader();

  const ws = new WebSocket(url, { headers: allHeaders });
  const messages = [];   // todo lo recibido, en orden
  const unread = [];     // lo que aún no ha consumido waitFor/next
  const waiters = [];
  let closeInfo = null;

  const closed = new Promise((resolve) => {
    ws.on('close', (code, reason) => {
      closeInfo = { code, reason: reason.toString() };
      for (const waiter of waiters.splice(0)) waiter.reject(new Error(`WebSocket cerrado (${code}) esperando «${waiter.label}»`));
      resolve(closeInfo);
    });
  });

  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { msg = { t: '__raw', data: data.toString() }; }
    messages.push(msg);
    const index = waiters.findIndex((w) => w.match(msg));
    if (index >= 0) waiters.splice(index, 1)[0].resolve(msg); else unread.push(msg);
  });

  function waitMatching(match, label, ms) {
    const index = unread.findIndex(match);
    if (index >= 0) return Promise.resolve(unread.splice(index, 1)[0]);
    if (closeInfo) return Promise.reject(new Error(`WebSocket cerrado (${closeInfo.code}) esperando «${label}»`));
    return new Promise((resolve, reject) => {
      const waiter = { match, label, resolve: (msg) => { clearTimeout(timer); resolve(msg); }, reject: (err) => { clearTimeout(timer); reject(err); } };
      const timer = setTimeout(() => {
        waiters.splice(waiters.indexOf(waiter), 1);
        reject(new Error(`Tiempo agotado (${ms} ms) esperando «${label}». Recibidos: ${messages.map((m) => m.t).join(', ') || 'nada'}`));
      }, ms);
      waiters.push(waiter);
    });
  }

  const api = {
    ws,
    messages,
    closed,
    /** Envía un mensaje JSON (o una cadena tal cual). */
    send: (msg) => ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)),
    /**
     * Espera el siguiente mensaje de tipo `type` (mira primero los ya recibidos y no consumidos).
     * @param {string} type @param {{ timeout?: number, where?: (msg: object) => boolean }} [o]
     */
    waitFor: (type, o = {}) => waitMatching((msg) => msg.t === type && (!o.where || o.where(msg)), type, o.timeout ?? timeout),
    /** Espera el siguiente mensaje, del tipo que sea. */
    next: (o = {}) => waitMatching(() => true, 'cualquier mensaje', o.timeout ?? timeout),
    /** Descarta los mensajes pendientes de consumir. */
    drain: () => unread.splice(0),
    /** Cierra y espera a que el cierre se complete. */
    close: () => { if (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING) ws.close(); return closed; },
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { ws.terminate(); reject(new Error('Tiempo agotado abriendo el WebSocket')); }, timeout);
    ws.once('open', () => { clearTimeout(timer); resolve(api); });
    ws.once('unexpected-response', (req, res) => {
      clearTimeout(timer);
      const error = new Error(`El servidor rechazó el WebSocket con ${res.statusCode}`);
      error.statusCode = res.statusCode;
      reject(error);
    });
    ws.once('error', (err) => { clearTimeout(timer); reject(err); });
  });
}

// ───────────────────────── respuestas predecibles ─────────────────────────

/** «Izquierda 2», «Derecha 2», «Paso 2» → 2 (tarjetas de tests/fixtures/packs.js). */
const cardNumber = ({ text }) => Number(text.match(/(\d+)$/)[1]);

const ISLET = 10; // el islote no vale nunca
/** «Toca el sitio 3 de la prueba 1.» → el número de una zona que vale (tests/fixtures/maps.js: van rotando, y en una de cada cinco valen roca y duna). */
function tapAnswer({ q }) {
  const i = Number(q.match(/sitio (\d+)/)[1]) - 1;
  return i % 5 === 4 ? 7 : (i % 9) + 1;
}

/** Poner el reloj y pagar: la buena no se puede sacar de lo que viaja; se busca en las de prueba (fixtures/hands.js, con `handsQuestions: true`). */
const handsAnswer = ({ id, packId }) => rightAnswer(makeHandsQuestions(packId).find((q) => q.id === id));

/** Respuesta CORRECTA de una pregunta pública de los paquetes de prueba, con la forma que manda el cliente. */
export function correctAnswerFor(question) {
  if (question.t === 'clock') return handsAnswer(question)[0];
  if (question.t === 'pay') return handsAnswer(question);
  if (question.t === 'match') return question.left.map((card) => question.right.findIndex((other) => cardNumber(other) === cardNumber(card)));
  if (question.t === 'order') return question.items.map((_, i) => question.items.findIndex((card) => cardNumber(card) === i + 1));
  if (question.t === 'write') return question.q.match(/Escribe: (.+)$/)[1];
  if (question.t === 'tap') return tapAnswer(question);
  if (question.t === 'truefalse') return /es verdadera\.$/.test(question.q);
  return question.options.findIndex((option) => option.startsWith('Correcta'));
}

/** Una respuesta INCORRECTA de una pregunta pública de los paquetes de prueba. */
export function wrongAnswerFor(question) {
  if (question.t === 'clock') return (handsAnswer(question)[0] + question.hands.step) % (question.hands.face === 'digital24' ? 1440 : 720);
  if (question.t === 'pay') return [question.hands.purse[0][0]]; // la pieza más grande sola no vale en ninguna de las de prueba
  if (question.t === 'match' || question.t === 'order') { // todas mal: cada una, en el sitio de la siguiente
    const right = correctAnswerFor(question);
    return [...right.slice(1), right[0]];
  }
  if (question.t === 'write') return question.kind === 'number' ? '0' : 'elefante';
  if (question.t === 'tap') return ISLET;
  if (question.t === 'truefalse') return !correctAnswerFor(question);
  return question.options.findIndex((option) => !option.startsWith('Correcta'));
}

// ───────────────────────── servidor de pruebas ─────────────────────────

/**
 * Arranca un servidor completo en un puerto libre, con BD y contenido temporales.
 * @param {object} [opts]
 * @param {boolean} [opts.crosswords]     con crucigramas de prueba (fixtures/crosswords.js); sin esto, el servidor arranca sin ellos
 * @param {string[]} [opts.specials]      mapas que además llevan gigante y experto de prueba (fixtures/crosswordSpecials.js); solo con `crosswords`
 * @param {Array<object>} [opts.packs]     definiciones de planetas de prueba (por defecto DEFAULT_TEST_PACKS; ver fixtures/packs.js)
 * @param {object} [opts.config]           cualquier clave de server/config.js que quieras forzar
 * @param {boolean} [opts.rateLimits=false] true para probar los límites de frecuencia (desactivados por defecto)
 * @param {(srv: object) => any} [opts.beforeListen] se llama con el servidor creado y sin escuchar todavía
 * @returns {Promise<object>} ver las propiedades documentadas abajo
 */
export async function startTestServer({ packs = DEFAULT_TEST_PACKS, config = {}, rateLimits = false, crosswords = false, specials = [], beforeListen } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-test-'));
  const sockets = new Set();
  let srv;
  try {
    srv = await createServer(testConfig(root, { packs, config, rateLimits, crosswords, specials }));
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
  await beforeListen?.(srv);
  const { port, url } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const clock = createClock(() => srv.ctx);

  /** Cliente nuevo sin sesión (como abrir una ventana de incógnito). */
  const client = (defaults) => createClient(url, defaults);

  /**
   * Registra un usuario nuevo y devuelve su cliente ya con sesión.
   * @param {{ username?: string, password?: string, grade?: number, avatar?: string, teacher?: boolean }} [overrides]
   * @returns {Promise<{ client: object, user: object, id: number, username: string, password: string, recoveryCode: string }>}
   *          user = el objeto `user` de la respuesta (misma forma que GET /api/me → user)
   */
  async function registerUser(overrides = {}) {
    const username = overrides.username ?? `Tester${uniqueSuffix()}`;
    const password = overrides.password ?? TEST_PASSWORD;
    const c = client();
    const res = await c.post('/api/auth/register', { username, password, grade: overrides.grade ?? 3, avatar: overrides.avatar ?? 'lumi' });
    if (res.status !== 200) throw new Error(`registerUser falló (${res.status}): ${res.text}`);
    if (overrides.teacher) srv.ctx.services.users.setTeacher(res.body.user.id, true); // como si se activara en la zona de adultos
    return { client: c, user: res.body.user, id: res.body.user.id, username, password, recoveryCode: res.body.recoveryCode };
  }

  /** Inicia sesión con una cuenta existente y devuelve un cliente nuevo. */
  async function login(username, password = TEST_PASSWORD) {
    const c = client();
    const res = await c.post('/api/auth/login', { username, password });
    if (res.status !== 200) throw new Error(`login falló (${res.status}): ${res.text}`);
    return c;
  }

  /**
   * Abre la zona de adultos con la contraseña de adultos (por defecto TEST_ADULT_PASSWORD) y devuelve el token.
   * @param {ReturnType<typeof createClient>} c cliente con sesión @param {{ password?: string, headers?: object }} [o]
   */
  async function adultToken(c, { password = TEST_ADULT_PASSWORD, headers } = {}) {
    const res = await c.post('/api/adults/unlock', { password }, headers ? { headers } : undefined);
    if (res.status !== 200) throw new Error(`adultToken falló (${res.status}): ${res.text}`);
    return res.body.adultToken;
  }

  /** Como adultToken, pero devuelve las opciones de petición con la cabecera: client.get(ruta, await srv.adultHeaders(client)). */
  const adultHeaders = async (c, o) => ({ headers: { 'x-adult-token': await adultToken(c, o) } });

  /** Abre un WebSocket (ver openWs). Se cierra solo en srv.close(). */
  async function connectWs(opts = {}) {
    const socket = await openWs(wsUrl, opts);
    sockets.add(socket);
    socket.closed.then(() => sockets.delete(socket));
    return socket;
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    await Promise.all([...sockets].map((socket) => socket.close()));
    await srv.close();
    rmSync(root, { recursive: true, force: true });
  }

  return {
    ...clock,
    url,            // http://127.0.0.1:<puerto>
    wsUrl,          // ws://127.0.0.1:<puerto>/ws
    port,
    root,           // carpeta temporal (data/ y content/ dentro)
    app: srv.app,
    server: srv.server,
    ctx: srv.ctx,
    services: srv.services,
    db: srv.db,
    config: srv.config,
    client,
    registerUser,
    login,
    adultToken,
    adultHeaders,
    connectWs,
    /** Solo el cierre ordenado del servidor (lo que hace SIGTERM), con los WebSockets abiertos y sin borrar la carpeta. */
    stop: () => srv.close(),
    close,
  };
}

/**
 * Contexto SIN servidor HTTP (BD en memoria + contenido de prueba) para tests unitarios de servicios.
 * @param {{ packs?: Array<object>, config?: object }} [opts]
 * @returns {Promise<object>} { ctx, services, db, createUser(), close(), setNow(), advanceDays()... }
 */
export async function createTestContext({ packs = DEFAULT_TEST_PACKS, config = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'tg-test-'));
  let ctx;
  try {
    ctx = await createContext({ ...testConfig(root, { packs, config, rateLimits: false }), DATA_DIR: ':memory:', ...config });
  } catch (err) {
    rmSync(root, { recursive: true, force: true });
    throw err;
  }
  const clock = createClock(() => ctx);

  /** Crea un usuario directamente en la BD (sin pasar por HTTP ni por scrypt). Devuelve el User interno. */
  function createUser(overrides = {}) {
    const user = ctx.services.users.create({
      username: overrides.username ?? `Unit${uniqueSuffix()}`,
      passwordHash: 'x',
      recoveryHash: 'x',
      grade: overrides.grade ?? 3,
      avatar: overrides.avatar ?? 'lumi',
    });
    if (overrides.teacher) ctx.services.users.setTeacher(user.id, true);
    return overrides.teacher ? ctx.services.users.getById(user.id) : user;
  }

  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    await closeContext(ctx);
    rmSync(root, { recursive: true, force: true });
  }

  return { ...clock, ctx, services: ctx.services, db: ctx.db, config: ctx.config, root, createUser, close };
}

// ───────────────────────── solo la base ─────────────────────────
// Los tests de la base comprueban recompensas y avisos exactos, así que no pueden tener cargados los
// oyentes de las demás áreas (logros, misiones...). Estas variantes arrancan con CORE_ONLY: solo
// los servicios centrales y las rutas de la base (más EXTRA_DIRS).

/** Como startTestServer, pero sin los módulos de las demás áreas. */
export function startCoreTestServer(opts = {}) {
  return startTestServer({ ...opts, config: { CORE_ONLY: true, ...opts.config } });
}

/** Como createTestContext, pero sin los servicios de las demás áreas. */
export function createCoreTestContext(opts = {}) {
  return createTestContext({ ...opts, config: { CORE_ONLY: true, ...opts.config } });
}
