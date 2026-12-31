// Torres en el servidor (docs/TORRES.md §4 y §6): su aviso, su interruptor y cómo se manda el paquete ya comprimido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync, gunzipSync } from 'node:zlib';
import { startTestServer } from '../helpers.js';

const pide = (url, headers = {}) => new Promise((res, rej) => get(url, { headers }, (r) => { const b = []; r.on('data', (x) => b.push(x)); r.on('end', () => res({ status: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', rej));

test('el aviso va siempre, encendido o apagado', async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const { client } = await srv.registerUser();
  assert.equal((await client.get('/api/me')).body.notices.torres, true);
});

test('el paquete viaja comprimido una sola vez, y a quien no entiende brotli, de otra manera', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-torres-')); mkdirSync(join(dir, 'torres'));
  const code = `export const CONTRATO = 1;\n${'// relleno\n'.repeat(400)}`;
  writeFileSync(join(dir, 'index.html'), '<!doctype html>'); writeFileSync(join(dir, 'torres', 'torres.js'), code); writeFileSync(join(dir, 'torres', 'torres.js.br'), brotliCompressSync(code));
  writeFileSync(join(dir, 'torres', 'torres.css'), 'a{}');
  const srv = await startTestServer({ config: { PUBLIC_DIR: dir } });
  t.after(async () => { await srv.close(); rmSync(dir, { recursive: true, force: true }); });
  const url = `${srv.url}/torres/torres.js?v=19`;
  const br = await pide(url, { 'accept-encoding': 'gzip, deflate, br' });
  assert.deepEqual([br.status, br.h['content-encoding'], br.h['cache-control']], [200, 'br', 'no-cache']);
  assert.match(br.h['content-type'], /javascript/); assert.match(br.h.vary, /accept-encoding/i); assert.ok(br.h['content-security-policy']);
  assert.equal(brotliDecompressSync(br.body).toString(), code);
  assert.equal((await pide(url, { 'accept-encoding': 'br', 'if-none-match': br.h.etag })).status, 304);
  const gz = await pide(url, { 'accept-encoding': 'gzip' }); assert.equal(gz.h['content-encoding'], 'gzip'); assert.equal(gunzipSync(gz.body).toString(), code); assert.match(gz.h.vary, /accept-encoding/i);
  const no = await pide(url); assert.equal(no.h['content-encoding'], undefined); assert.equal(no.body.toString(), code); assert.match(no.h.vary, /accept-encoding/i);
  assert.equal((await pide(`${srv.url}/torres/torres.css`, { 'accept-encoding': 'br' })).body.toString(), 'a{}', 'sin .br, el de siempre');
  for (const mala of ['nada.js', '..%2findex.html', 'torres.js.br.js']) assert.notEqual((await pide(`${srv.url}/torres/${mala}`, { 'accept-encoding': 'br' })).h['content-encoding'], 'br', mala);
});
