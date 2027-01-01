// El paquete juntado de Multiplication Royale (docs/ROYALE.md §2 y §5): corresponde a sus fuentes, pesa lo que tiene que pesar y no necesita nada que la CSP no deje.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { CONTRATO, FIJO, ROYALE_NAME, TOPES } from '../../shared/royale/contrato.js';
import { cacheControlFor } from '../../server/index.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIR = join(ROOT, 'public/royale'), huella = (b) => createHash('sha256').update(b).digest('hex');
const hecho = JSON.parse(readFileSync(join(DIR, 'hecho.json'), 'utf8')), vista = readFileSync(join(ROOT, 'public/js/views/royale.js'), 'utf8'), js = readFileSync(join(DIR, 'royale.js'), 'utf8');

test('corresponde a sus fuentes: si falla, «npm run royale:juntar»', () => {
  assert.equal(hecho.contrato, CONTRATO);
  for (const [f, h] of Object.entries(hecho.fuentes)) assert.equal(huella(readFileSync(join(ROOT, f))), h, f);
  for (const f of readdirSync(join(ROOT, 'royale/casa'), { recursive: true }).filter((x) => /\.(js|css)$/.test(x))) assert.ok(hecho.fuentes[`royale/casa/${f}`], f);
  for (const [f, h] of Object.entries(hecho.salidas)) assert.equal(huella(readFileSync(join(DIR, f))), h, f);
  assert.ok(Object.hasOwn(hecho.otros, 'server/royale/motor.js')); for (const [f, h] of Object.entries(hecho.otros)) assert.equal(huella(readFileSync(join(ROOT, f))), h, `${f}: el servidor hace las cosas con el mismo código`);
  assert.deepEqual(readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(DIR.length + 1)).filter((f) => f !== 'hecho.json').sort(), Object.keys(hecho.salidas).sort(), 'ni falta ni sobra ninguno');
});

test('peso y copias comprimidas', () => {
  for (const [f, tope] of [['royale.js', TOPES.programaBrKB], ['royale.css', TOPES.estilosBrKB], ['contenido.json', TOPES.contenidoBrKB]]) {
    assert.ok(brotliDecompressSync(readFileSync(join(DIR, `${f}.br`))).equals(readFileSync(join(DIR, f))), f);
    assert.ok(statSync(join(DIR, `${f}.br`)).size <= tope * 1024, f);
  }
});

test('nada de la CSP, y los ganchos de prueba solo si la página los pide y es este ordenador', () => {
  assert.doesNotMatch(js, /\beval\(|new Function\(/);
  assert.doesNotMatch(js, /\blocalStorage[.[]/, 'al almacén del navegador no llega nada');
  assert.match(vista, /pruebas: !!window\.__royalePruebas && \['localhost', '127\.0\.0\.1'\]\.includes\(location\.hostname\)/);
});

test('el nombre está en un solo sitio de la web', () => {
  const raros = ['public/js', 'server', 'shared'].flatMap((d) => readdirSync(join(ROOT, d), { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.js')).map((e) => join(e.parentPath, e.name)))
    .filter((f) => !f.endsWith('shared/royale/contrato.js') && readFileSync(f, 'utf8').replace(/^\s*(\/\/|\/?\*).*$/gm, '').replace(/\/\/ .*$/gm, '').includes(ROYALE_NAME));
  assert.deepEqual(raros, []);
});

test('las letras son de aquí, y lo que no cambia se queda en el navegador un mes', () => {
  const css = readFileSync(join(DIR, 'royale.css'), 'utf8');
  for (const [, url] of css.matchAll(/url\(["']?([^"')]+)/g)) if (!url.startsWith('data:')) assert.ok(existsSync(url.startsWith('/') ? join(ROOT, 'public', url) : join(DIR, url)), url);
  assert.match(css, /Lilita One/); assert.match(css, /Nunito/);
  const cache = (f) => cacheControlFor(join(ROOT, 'public', f), true);
  assert.equal(cache(`${FIJO}assets/icons/moneda.webp`), 'public, max-age=2592000');
  assert.equal(cache('royale/royale.js'), cache('js/app.js'), 'el programa se vuelve a preguntar siempre');
  assert.match(readFileSync(join(ROOT, 'public/sw.js'), 'utf8'), /royale/, 'el service worker no guarda nada de /royale');
});
