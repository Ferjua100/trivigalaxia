// La reconexión del cliente cuando el juego se actualiza (docs/AULA.md §4): deprisa si hay una partida a medias, sin
// quedarse colgada mientras el servidor arranca, y con el reloj medido de nuevo. core/ws.js con un WebSocket de mentira.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// En el navegador `/shared/…` es una dirección; aquí, la carpeta del proyecto.
const root = new URL('../../', import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => next(s.startsWith('/shared/') ? ${JSON.stringify(root)} + s.slice(1) : s, c);`)}`);

let sockets = [];
globalThis.WebSocket = class {
  readyState = 0;
  sent = [];
  constructor() { sockets.push(this); }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; }
  open() { this.readyState = 1; this.onopen(); }
  drop(code) { this.readyState = 3; this.onclose({ code, reason: '' }); }
  say(msg) { this.onmessage({ data: JSON.stringify(msg) }); }
};
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' };
globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { createSocket } = await import('../../public/js/core/ws.js');

/** Socket conectado, con el reloj parado. `hurry`: hay una partida a medias. */
function connected(t, { hurry }) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_798_000_000_000 });
  sockets = [];
  const ws = createSocket({ url: 'ws://juego/ws', restartType: 'server_restarting' });
  ws.hurry = () => hurry;
  t.after(() => { ws.close(); mock.timers.reset(); });
  ws.connect();
  sockets[0].open();
  return ws;
}
/** Falla un intento tras otro. Devuelve lo que se ha esperado antes de cada uno. */
function gaps(attempts) {
  return Array.from({ length: attempts }, () => {
    const before = sockets.length, from = Date.now();
    while (sockets.length === before) mock.timers.tick(50);
    sockets.at(-1).drop(1006);
    return Date.now() - from;
  });
}

test('con una partida a medias se reintenta cada 2 segundos como mucho; sin ella, cada vez más despacio', (t) => {
  const playing = connected(t, { hurry: true });
  sockets[0].drop(1001);
  assert.equal(playing.status, 'reconnecting');
  assert.ok(Math.max(...gaps(30)) <= 2550, 'con su poco de azar');
  playing.close();
  mock.timers.reset();

  connected(t, { hurry: false });
  sockets[0].drop(1001);
  assert.ok(Math.max(...gaps(12)) > 10_000);
});

test('tras un cuarto de hora sin servidor ya no hay prisa', (t) => {
  connected(t, { hurry: true });
  sockets[0].drop(1001);
  mock.timers.setTime(Date.now() + 15 * 60_000);
  gaps(6);
  assert.ok(Math.max(...gaps(6)) > 10_000);
});

test('un intento que ni abre ni falla se deja a los 8 segundos', (t) => {
  const ws = connected(t, { hurry: true });
  sockets[0].drop(1001);
  mock.timers.tick(1000);
  assert.equal(sockets.length, 2);
  mock.timers.tick(8000);
  assert.equal(sockets[1].readyState, 3);
  mock.timers.tick(2000);
  assert.equal(sockets.length, 3);
  sockets[2].open();
  assert.equal(ws.status, 'open');
  mock.timers.tick(60_000);
  assert.equal(sockets.length, 3, 'el que abre se queda');
});

test('sabe que es una actualización hasta que vuelve, y mide otra vez el reloj del servidor nuevo', (t) => {
  const ws = connected(t, { hurry: true });
  const pong = (socket, ahead) => socket.say({ t: 'pong', c: Date.now(), now: Date.now() + ahead });
  pong(sockets[0], 0);
  assert.equal(ws.restarting, false);
  sockets[0].say({ t: 'server_restarting', now: Date.now(), code: 'YEJ3H', queue: false });
  assert.equal(ws.restarting, true);
  sockets[0].drop(1006);              // aunque el intermediario cambie el código del cierre
  const seen = [];
  ws.onStatus((status, prev, info) => seen.push([status, info?.restarted]));
  mock.timers.tick(1000);
  sockets[1].open();
  assert.deepEqual([ws.restarting, seen.at(-1)], [false, ['open', true]]);
  mock.timers.tick(40);
  sockets[1].say({ t: 'pong', c: Date.now() - 40, now: Date.now() + 5000 });   // peor latencia que la de antes: vale igual
  assert.equal(ws.clockOffset, 5020);
});
