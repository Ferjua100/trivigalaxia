// «Dibuja y adivina»: el profe ve las mesas de su clase con el cliente de siempre (public/js/online/tables-client.js). Eso va con la conexión: tras un corte, se vuelve a pedir solo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { C2S, S2C } from '../../shared/clasicos/online.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, name, { value: box(), configurable: true, writable: true });
const sockets = [];
globalThis.WebSocket = class {
  readyState = 0; sent = [];
  constructor() { sockets.push(this); }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen(); this.say({ t: 'hello', now: Date.now(), user: { id: 7 } }); }
  drop(code) { this.readyState = 3; this.onclose({ code, reason: '' }); }
  say(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
  asked() { return this.sent.filter((m) => m.t === C2S.class).map((m) => m.group); }
};
globalThis.location ??= { protocol: 'http:', host: 'juego', hash: '' };
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible', documentElement: { classList: { contains: () => false } } };
globalThis.window ??= { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) };
const { tables } = await import('../../public/js/online/tables-client.js');
const { ws } = await import('../../public/js/core/ws.js');
const until = async (ok) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((done) => { setTimeout(done, 10); }); assert.ok(ok()); };

test('el profe pide las mesas de su clase; tras un corte se vuelven a pedir, y si deja de mirarlas, no', { timeout: 20_000 }, async () => {
  const seen = [], off = tables.on('class', (m) => seen.push(m.group));
  ws.connect(); sockets[0].open();
  const answer = (socket) => socket.say({ t: S2C.classAll, group: 4, tables: [], people: [], rid: socket.sent.findLast((m) => m.t === C2S.class).rid });
  const looking = tables.look(4);
  answer(sockets[0]);
  await looking;
  assert.deepEqual([sockets[0].asked(), seen], [[4], [4]]);

  sockets[0].drop(1006);
  await until(() => sockets.length === 2);
  sockets[1].open();
  assert.deepEqual(sockets[1].asked(), [4], 'con la conexión nueva, una vez');
  answer(sockets[1]);
  assert.deepEqual(seen, [4, 4]);

  tables.look(null).catch(() => {});
  sockets[1].drop(1006);
  await until(() => sockets.length === 3);
  sockets[2].open();
  assert.deepEqual(sockets[2].asked(), [null], 'solo que ya no las mira');
  off(); ws.close();
});
