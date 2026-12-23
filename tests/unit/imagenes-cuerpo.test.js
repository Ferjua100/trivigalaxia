// readBinary (server/lib/http.js): un cuerpo que llega gota a gota no deja la petición abierta para siempre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readBinary } from '../../server/lib/http.js';

test('un cuerpo lento se corta al pasar el plazo, con su error y cerrando la conexión', async (t) => {
  const server = http.createServer((req, res) => {
    res.set = (name, value) => res.setHeader(name, value); // lo único de Express que usa
    readBinary(req, res, { maxBytes: 100, timeoutMs: 80, tooLarge: 'Pesa demasiado.' })
      .then((body) => res.end(`ok ${body.length}`), (err) => { res.statusCode = err.status; res.end(err.details?.reason ?? err.message); });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const send = (drip) => new Promise((resolve, reject) => {
    const req = http.request({ port: server.address().port, host: '127.0.0.1', method: 'POST' }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; }).on('end', () => resolve([res.statusCode, res.headers.connection, text]));
    });
    req.on('error', reject);
    drip(req);
  });
  assert.deepEqual((await send((req) => req.end('hola')))[2], 'ok 4');
  assert.deepEqual((await send((req) => req.end('x'.repeat(101))))[2], 'Pesa demasiado.');
  const timers = [];
  const slow = await send((req) => { req.on('error', () => {}); timers.push(setInterval(() => req.write('x'), 20)); });
  timers.forEach(clearInterval);
  assert.deepEqual(slow, [400, 'close', 'upload_timeout']);
});
