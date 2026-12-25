// Las peticiones del navegador (public/js/core/api.js) cuando la respuesta se corta a medias: nunca pasan por una respuesta buena y vacía.
// Y los sonidos sueltos: los que se piden por su nombre existen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
globalThis.window = Object.assign(new EventTarget(), { location: { hash: '' } });
globalThis.document = Object.assign(new EventTarget(), { hidden: false });
const { api, ApiError } = await import('../../public/js/core/api.js');

/** Un servidor de mentira: contesta enseguida las cabeceras y el cuerpo cuando toque (`body(signal)`). */
let calls = 0;
const answer = (body, { status = 200, type = 'application/json' } = {}) => {
  calls = 0;
  globalThis.fetch = async (url, { signal } = {}) => {
    calls += 1;
    const n = calls;
    return new Response(new ReadableStream({ async start(c) {
      signal?.addEventListener('abort', () => { try { c.error(signal.reason); } catch { /* ya cerrado */ } });
      try { const text = await body(n); c.enqueue(new TextEncoder().encode(text)); c.close(); } catch (e) { try { c.error(e); } catch { /* ya cortado */ } }
    } }), { status, headers: { 'content-type': type } });
  };
};
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

test('salir de la pantalla con el cuerpo a medias es «cancelado», no una respuesta vacía', async () => {
  for (const type of ['application/json', 'text/plain']) {
    answer(async () => { await wait(200); return '{"groups":[]}'; }, { type });
    const ctrl = new AbortController(), asked = api.get('/groups/mine', { signal: ctrl.signal });
    setTimeout(() => ctrl.abort(), 20);
    await assert.rejects(asked, { name: 'AbortError' });
    assert.equal(calls, 1, 'y no se vuelve a pedir');
  }
});

test('si se corta la red a medias se pide otra vez; al enviar algo, no: se avisa', async () => {
  answer(async (n) => { if (n === 1) throw new TypeError('network error'); return '{"groups":[1]}'; });
  assert.deepEqual(await api.get('/groups/mine'), { groups: [1] });
  assert.equal(calls, 2);
  answer(async () => { throw new TypeError('network error'); });
  await assert.rejects(api.post('/shop/buy', {}), (e) => e instanceof ApiError && e.isNetwork);
  assert.equal(calls, 1);
});

test('si el cuerpo tarda demasiado, es «tarda mucho»; si no se entiende, «algo raro»; y un error sigue siendo el suyo', async () => {
  answer(async () => { await wait(300); return '{}'; });
  await assert.rejects(api.get('/me', { timeout: 30, retries: 0 }), { code: 'timeout' });
  answer(async () => '<html>');
  await assert.rejects(api.get('/me'), { code: 'bad_response' });
  assert.equal(calls, 1);
  answer(async () => '<html>', { status: 404 });
  await assert.rejects(api.get('/me'), { code: 'not_found', status: 404 });
  answer(async () => '{"error":{"code":"locked","message":"Cerrado"}}', { status: 403 });
  await assert.rejects(api.get('/me'), { code: 'locked', message: 'Cerrado' });
  answer(async () => '');
  await assert.rejects(api.get('/me'), { code: 'bad_response' });
});

test('todos los efectos de sonido que se piden por su nombre existen', () => {
  const root = new URL('../../public/js/', import.meta.url), read = (file) => readFileSync(new URL(file, root), 'utf8');
  const made = new Set([...read('audio/sfx.js').matchAll(/^ {2}(\w+)\(G, t/gm)].map(([, name]) => name)), missing = [];
  assert.ok(made.size > 40);
  for (const file of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    for (const [, name] of read(file).matchAll(/(?<!\w)sfx\.play\('(\w+)'/g)) if (!made.has(name)) missing.push(`${file}: ${name}`);
  }
  assert.deepEqual(missing, []);
});
