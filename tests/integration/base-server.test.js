import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from '../helpers.js';
import { cacheControlFor, createServer } from '../../server/index.js';
import { loadConfig } from '../../server/config.js';
import { createLoader } from '../../server/lib/loader.js';

function makePublicDir() {
  const dir = mkdtempSync(join(tmpdir(), 'tg-public-'));
  mkdirSync(join(dir, 'js'));
  mkdirSync(join(dir, 'fonts'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>TriviGalaxia test</title><script type="module" src="/js/app.js"></script>');
  writeFileSync(join(dir, 'js', 'app.js'), 'export const ok = true;\n');
  writeFileSync(join(dir, 'fonts', 'f.woff2'), 'x');
  writeFileSync(join(dir, 'big.css'), `body{color:red}\n${'/* relleno */\n'.repeat(500)}`);
  return dir;
}

test('healthz sin autenticación', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const res = await srv.client().get('/healthz');
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.packs, 8);
  assert.match(res.body.time, /^\d{4}-\d{2}-\d{2}T.*Z$/);
  assert.deepEqual(res.body.privacy, { controller: null, contact: null }, 'sin configurar: null, nunca un texto de relleno');
});

test('healthz publica el responsable y el contacto de privacidad configurados (PRIVACY_CONTROLLER / PRIVACY_CONTACT)', async (t) => {
  const srv = await startTestServer({ config: {
    PRIVACY_CONTROLLER: '  CEIP Las Acacias\n(AMPA)  ',
    PRIVACY_CONTACT: `privacidad@acacias.example ${'x'.repeat(400)}`,
  } });
  t.after(() => srv.close());
  const { privacy } = (await srv.client().get('/healthz')).body;
  assert.equal(privacy.controller, 'CEIP Las Acacias (AMPA)', 'sin saltos de línea ni espacios sobrantes');
  assert.ok(privacy.contact.startsWith('privacidad@acacias.example '));
  assert.ok(privacy.contact.length <= 200, 'recortado a 200 caracteres');
  // también desde las variables de entorno, como el resto de la configuración
  const env = { PRIVACY_CONTROLLER: 'Asociación Galaxia', PRIVACY_CONTACT: '' };
  assert.equal(loadConfig({}, env).PRIVACY_CONTROLLER, 'Asociación Galaxia');
  assert.equal(loadConfig({}, env).PRIVACY_CONTACT, '');
});

test('estáticos, /shared y fallback de la SPA con caché sensata', async (t) => {
  const publicDir = makePublicDir();
  const srv = await startTestServer({ config: { PUBLIC_DIR: publicDir } });
  t.after(async () => { await srv.close(); rmSync(publicDir, { recursive: true, force: true }); });
  const c = srv.client();

  const index = await c.get('/');
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.equal(index.headers.get('cache-control'), 'no-cache');
  assert.match(index.text, /TriviGalaxia test/);

  const js = await c.get('/js/app.js');
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal(js.headers.get('cache-control'), 'no-cache');
  assert.ok(js.headers.get('etag'));

  const shared = await c.get('/shared/constants.js');
  assert.equal(shared.status, 200);
  assert.match(shared.headers.get('content-type'), /^(application|text)\/javascript/);
  assert.match(shared.text, /export const ECONOMY/);
  assert.equal((await c.get('/shared/catalog.js')).status, 200);
  assert.equal((await c.get('/shared/no-existe.js')).status, 404);
  assert.equal((await c.get('/shared/../server/config.js')).status, 404, 'no se sale de /shared');

  for (const path of ['/tienda', '/unirse/ABCDE', '/una/ruta/larga']) {
    const spa = await c.get(path);
    assert.equal(spa.status, 200, path);
    assert.match(spa.text, /TriviGalaxia test/);
    assert.equal(spa.headers.get('cache-control'), 'no-cache');
  }
  const missing = await c.get('/js/no-existe.js');
  assert.equal(missing.status, 404, 'un archivo que falta es 404, no la SPA');
  assert.equal(missing.body.error.code, 'not_found');
  assert.equal((await c.get('/..%2f..%2fpackage.json')).status, 404);
  assert.equal((await c.get('/ws')).status, 404, '/ws por HTTP normal no existe');

  const compressed = await fetch(`${srv.url}/big.css`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
});

test('política de caché por tipo de archivo', () => {
  for (const file of ['index.html', 'app.js', 'm.mjs', 'a.css', 'manifest.webmanifest', 'data.json', 'sw.js']) {
    assert.equal(cacheControlFor(file, true), 'no-cache', file);
    assert.equal(cacheControlFor(file, false), 'no-cache', file);
  }
  assert.equal(cacheControlFor('fonts/a.woff2', true), 'public, max-age=2592000');
  assert.equal(cacheControlFor('icons/a.png', true), 'public, max-age=86400');
  assert.equal(cacheControlFor('fonts/a.woff2', false), 'no-cache', 'en desarrollo nada se queda en caché');
});

test('sin cliente instalado (public sin index.html) la raíz responde 404 en JSON', async (t) => {
  const empty = mkdtempSync(join(tmpdir(), 'tg-public-'));
  const srv = await startTestServer({ config: { PUBLIC_DIR: empty } });
  t.after(async () => { await srv.close(); rmSync(empty, { recursive: true, force: true }); });
  const res = await srv.client().get('/');
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, 'not_found');
});

test('cabeceras de seguridad y CSP estricta', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  for (const path of ['/healthz', '/api/packs', '/api/no-existe', '/shared/constants.js']) {
    const { headers } = await srv.client().get(path);
    const csp = headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/, path);
    assert.match(csp, /script-src 'self'(;|$)/, 'sin scripts inline ni eval');
    assert.doesNotMatch(csp.match(/script-src[^;]*/)[0], /unsafe/);
    assert.match(csp, /img-src 'self' data: blob:/);
    assert.match(csp, /font-src 'self' data:/);
    assert.match(csp, new RegExp(`connect-src 'self' ws://127\\.0\\.0\\.1:${srv.port} wss://127\\.0\\.0\\.1:${srv.port}`));
    assert.match(csp, /object-src 'none'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('x-frame-options'), 'DENY');
    assert.equal(headers.get('referrer-policy'), 'no-referrer');
    assert.equal(headers.get('x-powered-by'), null);
  }
  const weird = await fetch(`${srv.url}/healthz`, { headers: { host: 'evil.example"; script-src *' } }).catch(() => null);
  if (weird) assert.doesNotMatch(weird.headers.get('content-security-policy'), /evil|script-src \*/);
  assert.equal((await srv.client().get('/api/packs')).headers.get('cache-control'), 'no-store');
});

test('errores de la API: formato de la SPEC §7 y nunca trazas', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const c = srv.client();
  const notFound = await c.get('/api/no-existe');
  assert.equal(notFound.status, 404);
  assert.deepEqual(Object.keys(notFound.body), ['error']);
  assert.deepEqual(Object.keys(notFound.body.error), ['code', 'message']);
  assert.equal(notFound.body.error.code, 'not_found');
  assert.equal((await c.post('/api/tampoco')).status, 404);

  const badJson = await c.post('/api/auth/login', '{"username": ');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.error.code, 'validation');

  const tooBig = await c.post('/api/auth/login', { username: 'a', password: 'x'.repeat(120_000) });
  assert.equal(tooBig.status, 413);
  assert.equal(tooBig.body.error.code, 'payload_too_large');

  for (const body of ['[1,2]', '"texto"', '5', 'null']) {
    const res = await c.post('/api/auth/login', body);
    assert.equal(res.status, 400, body);
    assert.equal(res.body.error.code, 'validation');
  }

  // Un fallo inesperado dentro de una ruta → 500 genérico, sin detalles.
  srv.services.users.toMe = () => { throw new Error('detalle interno secreto en /home/user'); };
  const { client } = await srv.registerUser().catch(() => ({ client: null }));
  assert.equal(client, null, 'el registro falla porque toMe revienta');
  const boom = await c.post('/api/auth/register', { username: 'Boom123', password: 'secreto123', grade: 3, adultPin: '1234' });
  assert.equal(boom.status, 500);
  assert.deepEqual(boom.body, { error: { code: 'internal', message: 'Algo ha fallado en la nave. Inténtalo de nuevo.' } });
  assert.doesNotMatch(boom.text, /secreto|home|stack|at /);
});

test('comprobación de Origin en peticiones que modifican', async (t) => {
  const srv = await startTestServer({ config: { ALLOWED_ORIGINS: 'https://juego.example/' } });
  t.after(() => srv.close());
  const post = (headers) => srv.client().post('/api/auth/logout', {}, { headers });
  assert.equal((await post({})).status, 200, 'sin Origin (no es un navegador)');
  assert.equal((await post({ origin: srv.url })).status, 200, 'mismo origen');
  assert.equal((await post({ origin: 'https://juego.example' })).status, 200, 'origen permitido');
  const evil = await post({ origin: 'https://malo.example' });
  assert.equal(evil.status, 403);
  assert.equal(evil.body.error.code, 'forbidden');
  assert.equal((await post({ origin: 'null' })).status, 403);
  assert.equal((await post({ 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await post({ 'sec-fetch-site': 'same-origin', origin: srv.url })).status, 200);
  assert.equal((await srv.client().get('/api/packs', { headers: { origin: 'https://malo.example' } })).status, 200, 'las lecturas no se bloquean');
});

test('trust proxy configurable: la IP del cliente sale de X-Forwarded-For solo si se confía', async (t) => {
  const trusted = await startTestServer({ rateLimits: true, config: { TRUST_PROXY: true, RATE_LIMIT_RULES: { availableIp: { windowMs: 60_000, max: 2 } } } });
  const untrusted = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: { availableIp: { windowMs: 60_000, max: 2 } } } });
  t.after(() => Promise.all([trusted.close(), untrusted.close()]));
  const check = (srv, ip) => srv.client().get('/api/auth/available?username=Alguien', { headers: { 'x-forwarded-for': ip } });
  assert.equal((await check(trusted, '10.0.0.1')).status, 200);
  assert.equal((await check(trusted, '10.0.0.1')).status, 200);
  assert.equal((await check(trusted, '10.0.0.1')).status, 429);
  assert.equal((await check(trusted, '10.0.0.2')).status, 200, 'otra IP reenviada tiene su propio límite');
  assert.equal((await check(untrusted, '10.0.0.1')).status, 200);
  assert.equal((await check(untrusted, '10.0.0.2')).status, 200);
  assert.equal((await check(untrusted, '10.0.0.3')).status, 429, 'sin confiar en el proxy la cabecera se ignora');
});

test('config: options pisa al entorno, que pisa a los valores por defecto', () => {
  const env = { PORT: '8123', SESSION_DAYS: '7', ADMIN_USERS: 'Ana, Luis ,', TRUST_PROXY: '1', ALLOWED_ORIGINS: 'https://A.example/, http://b.example', RATE_LIMITS: 'false', DATA_DIR: '/tmp/x' };
  const fromEnv = loadConfig({}, env);
  assert.equal(fromEnv.PORT, 8123);
  assert.equal(fromEnv.SESSION_DAYS, 7);
  assert.deepEqual(fromEnv.ADMIN_USERS, ['Ana', 'Luis']);
  assert.equal(fromEnv.TRUST_PROXY, 1);
  assert.deepEqual(fromEnv.ALLOWED_ORIGINS, ['https://a.example', 'http://b.example']);
  assert.equal(fromEnv.RATE_LIMITS, false);
  assert.equal(fromEnv.DATA_DIR, '/tmp/x');
  assert.equal(fromEnv.NODE_ENV, 'development');
  assert.equal(fromEnv.COOKIE_SECURE, false);
  const overridden = loadConfig({ PORT: 0, NODE_ENV: 'production', DATA_DIR: ':memory:', CONTENT_DIR: '/c' }, env);
  assert.equal(overridden.PORT, 0);
  assert.equal(overridden.isProduction, true);
  assert.equal(overridden.COOKIE_SECURE, true);
  assert.equal(overridden.STRICT_LOAD, true);
  assert.equal(overridden.DATA_DIR, ':memory:');
  assert.equal(overridden.CONTENT_DIR, '/c');
  const defaults = loadConfig({}, {});
  assert.equal(defaults.PORT, 3000);
  assert.equal(defaults.SESSION_DAYS, 30);
  assert.equal(defaults.TRUST_PROXY, false);
  assert.match(defaults.CONTENT_DIR, /content$/);
  assert.match(defaults.DATA_DIR, /data$/);
  assert.equal(loadConfig({}, { TRUST_PROXY: 'loopback, 10.0.0.0/8' }).TRUST_PROXY, 'loopback, 10.0.0.0/8');
  assert.equal(loadConfig({}, { TRUST_PROXY: 'true' }).TRUST_PROXY, true);
});

test('createServer devuelve { app, server, wss, db, close } y cierra de forma ordenada', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-srv-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const srv = await createServer({ PORT: 0, HOST: '127.0.0.1', DATA_DIR: join(root, 'data'), CONTENT_DIR: join(root, 'vacio'), NODE_ENV: 'test' });
  for (const key of ['app', 'server', 'wss', 'db', 'ctx', 'config', 'services']) assert.ok(srv[key], key);
  let closers = 0;
  srv.ctx.registry.onClose(async () => { closers++; });
  const { port, url } = await srv.listen();
  assert.ok(port > 0);
  assert.equal((await fetch(`${url}/healthz`)).status, 200);
  await srv.close();
  await srv.close();
  assert.equal(closers, 1, 'las tareas de cierre se ejecutan una vez');
  assert.equal(srv.db.open, false);
  assert.equal(srv.server.listening, false);
  await assert.rejects(fetch(`${url}/healthz`));
});

test('cargador de módulos: tolera fallos en desarrollo, estricto en producción', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-mods-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dir, 'b-good.js'), 'export default () => "b";');
  writeFileSync(join(dir, 'a-good.js'), 'export default () => "a";');
  writeFileSync(join(dir, 'c-syntax.js'), 'export default function ( {');
  writeFileSync(join(dir, 'd-throws.js'), 'export default () => { throw new Error("registro roto"); };');
  writeFileSync(join(dir, '_helper.js'), 'throw new Error("no debe cargarse");');
  writeFileSync(join(dir, 'skip.js'), 'throw new Error("excluido");');
  writeFileSync(join(dir, 'notes.txt'), 'no es js');
  const originalError = console.error;
  console.error = () => {};
  t.after(() => { console.error = originalError; });

  const lenient = createLoader({ strict: false });
  const used = [];
  await lenient.each(dir, { exclude: ['skip.js'], order: ['b-good.js'] }, async ({ file, key, module }) => { used.push([file, key, await module.default()]); });
  assert.deepEqual(used.filter((u) => u[0].includes('good')), [['b-good.js', 'bGood', 'b'], ['a-good.js', 'aGood', 'a']]);
  assert.deepEqual(lenient.errors.map((e) => [e.file, e.phase]), [['c-syntax.js', 'import'], ['d-throws.js', 'registro']]);

  const strict = createLoader({ strict: true });
  await assert.rejects(strict.each(dir, { exclude: ['skip.js'] }, async ({ module }) => module.default()));
  await assert.rejects(lenient.each(dir, { exclude: ['skip.js'], required: ['d-throws.js'] }, async ({ module }) => module.default()), /registro roto/);
  await assert.rejects(lenient.each(dir, { required: ['falta.js'], exclude: ['skip.js', 'c-syntax.js', 'd-throws.js'] }, () => {}), /obligatorio/);
});
