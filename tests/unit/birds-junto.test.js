// El paquete juntado de Multiplica Birds (docs/BIRDS.md §2 y §5): corresponde a sus fuentes, pesa lo que tiene que pesar y no necesita nada que la CSP no deje.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliDecompressSync } from 'node:zlib';
import { CONTRATO, FIJO, TOPES } from '../../shared/birds/contrato.js';
import { cacheControlFor } from '../../server/index.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIR = join(ROOT, 'public/birds'), huella = (b) => createHash('sha256').update(b).digest('hex');
const hecho = JSON.parse(readFileSync(join(DIR, 'hecho.json'), 'utf8'));

test('corresponde a sus fuentes: si falla, «npm run birds:juntar»', () => {
  assert.equal(hecho.contrato, CONTRATO);
  for (const [f, h] of Object.entries(hecho.fuentes)) assert.equal(huella(readFileSync(join(ROOT, f))), h, f);
  for (const f of ['birds/casa/entrada.js', 'birds/casa/puente.js', 'birds/casa/arte.js', 'birds/casa/partes.js', 'birds/arte.json', 'birds/src/main.js', 'birds/style.css', 'shared/birds/contrato.js']) assert.ok(hecho.fuentes[f], `${f} no ha entrado`);
  for (const [f, h] of Object.entries(hecho.salidas)) assert.equal(huella(readFileSync(join(DIR, f))), h, f);
  const hay = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(DIR.length + 1)).filter((f) => f !== 'hecho.json');
  assert.deepEqual(hay.sort(), Object.keys(hecho.salidas).sort(), 'ni falta ni sobra ninguno');
});

test('peso y copias comprimidas', () => {
  for (const [f, tope] of [['phaser.js', TOPES.motorBrKB], ['birds.js', TOPES.programaBrKB], ['birds.css', TOPES.estilosBrKB]]) {
    assert.ok(brotliDecompressSync(readFileSync(join(DIR, `${f}.br`))).equals(readFileSync(join(DIR, f))), f);
    assert.ok(statSync(join(DIR, `${f}.br`)).size <= tope * 1024, f);
  }
});

test('las clases conservan su nombre: el juego busca así sus sistemas', () => {
  const js = readFileSync(join(DIR, 'birds.js'), 'utf8');
  for (const n of ['MechanicsSystem', 'EventsSystem', 'PickupsSystem', 'ScenerySystem', 'ExplorationSystem', 'MechanismsSystem']) assert.match(js, new RegExp(`\\w+\\(\\w+,"${n}"\\)|static\\{\\w+\\(this,"${n}"\\)\\}`), n);
  assert.doesNotMatch(js, /\beval\(/);
});

test('las letras son de aquí, y lo que no cambia se queda en el navegador un mes', () => {
  const css = readFileSync(join(DIR, 'birds.css'), 'utf8');
  for (const [, url] of css.matchAll(/url\(["']?([^"')]+)/g)) assert.ok(url.startsWith('/') && existsSync(join(ROOT, 'public', url)), url);
  assert.match(css, /Baloo 2/); assert.match(css, /Fredoka/);
  const cache = (f) => cacheControlFor(join(ROOT, 'public', f), true);
  assert.equal(cache(`${FIJO}arte/bird_red.webp`), 'public, max-age=2592000');
  assert.equal(cache('birds/birds.js'), cache('js/app.js'), 'el programa se vuelve a preguntar siempre');
  assert.match(readFileSync(join(ROOT, 'public/sw.js'), 'utf8'), /\|birds\)\\\//, 'el service worker no guarda nada de /birds');
});
