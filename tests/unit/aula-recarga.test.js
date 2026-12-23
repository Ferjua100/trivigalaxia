// Recargar la página mientras el juego se actualiza (docs/AULA.md §4): el service worker tiene copia de lo que se usa también en
// la primera visita, y las pantallas de sala no se abren sin saber si hay sesión. public/sw.js con unas cachés de mentira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { ROUTES } from '../../public/js/core/routes.js';

const ORIGIN = 'https://juego.test';
const code = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');
const pathOf = (key) => new URL(typeof key === 'string' ? key : key.url, ORIGIN).pathname;

/** El service worker con la red de mentira. `game.off`: el servidor no contesta. */
function serviceWorker() {
  const files = new Map();
  const on = {};
  const cache = { match: async (key) => files.get(pathOf(key))?.clone(), put: async (key, res) => { files.set(pathOf(key), res); }, addAll: async () => {} };
  const game = { off: false, files, asked: [] };
  const fetch = async (key) => {
    game.asked.push(pathOf(key));
    if (game.off) throw new TypeError('Failed to fetch');
    const res = new Response(pathOf(key));
    Object.defineProperty(res, 'type', { value: 'basic' });
    res.clone = () => new Response(pathOf(key));
    return res;
  };
  class Request { constructor(key) { this.url = new URL(typeof key === 'string' ? key : key.url, ORIGIN).href; } }
  const self = { location: new URL(ORIGIN), addEventListener: (type, fn) => { on[type] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  vm.runInNewContext(code, { self, caches: { open: async () => cache, keys: async () => [] }, fetch, Request, Response, URL, setTimeout, clearTimeout });
  const run = async (type, event) => { let done; on[type]({ ...event, waitUntil: (p) => { done = p; }, respondWith: (p) => { done = p; } }); return done; };
  game.keep = (paths) => run('message', { data: { keep: paths.map((path) => ORIGIN + path) } });
  game.get = (path, mode = 'cors') => run('fetch', { request: { method: 'GET', url: ORIGIN + path, mode, headers: new Headers() } });
  return game;
}

test('en la primera visita se guarda lo ya descargado, menos la API y las fotos, y se puede recargar sin servidor', async () => {
  const game = serviceWorker();
  await game.get('/unirse/ABCDE', 'navigate');
  await game.keep(['/js/app.js', '/css/base.css', '/js/app.js', '/api/me', '/healthz', '/img/foto/1.webp', '/img/q/x.svg']);
  assert.deepEqual([...game.files.keys()].sort(), ['/css/base.css', '/index.html', '/js/app.js']);
  game.off = true;
  assert.equal(await (await game.get('/', 'navigate')).text(), '/index.html');
  assert.equal(await (await game.get('/js/app.js')).text(), '/js/app.js');
});

test('sin copia del programa no se enseña la página vacía: sale un aviso que se recarga solo', async () => {
  const game = serviceWorker();
  await game.get('/', 'navigate');
  game.off = true;
  const res = await game.get('/', 'navigate');
  assert.equal(res.status, 503);
  assert.match(await res.text(), /En cuanto vuelva, seguimos solos.*location\.reload/s);
});

test('las pantallas de sala esperan a saber si hay sesión: un alumno con cuenta no entra como invitado', () => {
  const rooms = ROUTES.filter(([pattern, , { auth }]) => auth === 'any' && /^\/(sala|clase|unirse)/.test(pattern));
  assert.equal(rooms.length, 4);
  for (const [pattern, , { known }] of rooms) assert.equal(known, true, pattern);
});
