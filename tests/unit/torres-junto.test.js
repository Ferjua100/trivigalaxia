// Torres · el paquete ya juntado: corresponde a su fuente, cabe en los topes y cada .br es su archivo. Sin esbuild: compara huellas (docs/TORRES.md §2).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { CONTRATO, TOPES } from '../../shared/torres/contrato.js';
import { contenido } from '../../tools/torres/contenido.mjs';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url)), DIR = join(RAIZ, 'public/torres');
const huella = (f) => createHash('sha256').update(readFileSync(f)).digest('hex'), hecho = JSON.parse(readFileSync(join(DIR, 'hecho.json'), 'utf8'));

test('el paquete es el de estos archivos (si no: npm run torres:juntar)', () => {
  assert.equal(hecho.contrato, CONTRATO);
  for (const [f, h] of Object.entries(hecho.fuentes)) { assert.ok(!f.startsWith('..') && existsSync(join(RAIZ, f)), f); assert.equal(huella(join(RAIZ, f)), h, `${f} ha cambiado y el paquete no`); }
  for (const f of readdirSync(join(RAIZ, 'shared/torres/datos'))) assert.ok(hecho.fuentes[`shared/torres/datos/${f}`], `${f} no entra en el paquete`);
  assert.deepEqual(JSON.parse(readFileSync(join(DIR, 'contenido.json'), 'utf8')), contenido());
});

test('lo que se sirve es lo que salió, sin nada de más', () => {
  for (const [f, h] of Object.entries(hecho.salidas)) assert.equal(huella(join(DIR, f)), h, f);
  const hay = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(DIR, join(e.parentPath, e.name)));
  assert.deepEqual(hay.sort(), [...Object.keys(hecho.salidas), 'hecho.json'].sort());
});

test('cada .br es su archivo y cabe en su tope', () => {
  for (const [f, tope] of [['torres.js', TOPES.programaBrKB], ['torres.css', TOPES.estilosBrKB], ['contenido.json', TOPES.datosBrKB]]) {
    const br = readFileSync(join(DIR, `${f}.br`));
    assert.ok(brotliDecompressSync(br).equals(readFileSync(join(DIR, f))), f);
    assert.ok(br.length <= tope * 1024, `${f}.br: ${(br.length / 1024).toFixed(1)} KB`);
  }
});

test('el programa respeta la CSP y no llama fuera de casa', () => {
  const js = readFileSync(join(DIR, 'torres.js'), 'utf8'), css = readFileSync(join(DIR, 'torres.css'), 'utf8');
  assert.doesNotMatch(js, /\beval\(|new Function\(|blob:|firebase|localStorage/i);
  for (const [u] of `${js}${css}`.matchAll(/https?:\/\/[^\s"'`)]+/g)) assert.equal(u, 'http://www.w3.org/2000/svg');
  assert.doesNotMatch(js, /\p{Extended_Pictographic}/u);
  assert.doesNotMatch(js, /assets\/|royale|clash/i);
  assert.match(js, /export\s*\{[^}]*\bas montar\b|export\s*\{[^}]*\bmontar\b/);
});
