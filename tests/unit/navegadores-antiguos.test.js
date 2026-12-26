// Los iPhone y iPad con iOS anterior a 16.4 no entienden (?<=…) ni (?<!…): el archivo entero falla y, con él, la pantalla que lo pide.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
test('ningún archivo del navegador usa expresiones que miran hacia atrás', () => {
  const bad = [];
  for (const dir of ['public/js', 'shared']) for (const f of readdirSync(new URL(dir, ROOT), { recursive: true })) {
    if (f.endsWith('.js') && /\(\?<[=!]/.test(readFileSync(new URL(`${dir}/${f}`, ROOT), 'utf8'))) bad.push(`${dir}/${f}`);
  }
  assert.deepEqual(bad, []);
});
