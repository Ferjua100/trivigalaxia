// Imágenes ya dibujadas (docs/IMAGENES.md §3): content/images.json, content/biblioteca.json y public/img/q. No necesita tools/images/node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const json = (...ruta) => JSON.parse(readFileSync(join(raiz, ...ruta), 'utf8'));
const dibujos = join(raiz, 'public', 'img', 'q');
const indice = json('content', 'images.json');
const biblioteca = json('content', 'biblioteca.json');
const ficheros = readdirSync(dibujos);
const sinTildes = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

test('cada referencia tiene su fichero y sus medidas, y no sobra ninguno', () => {
  const usados = new Set();
  for (const [ref, x] of Object.entries(indice)) {
    assert.match(ref, /^[a-z][a-z0-9-]*(:[a-z0-9:/.,+=x_-]+)?$/, ref);
    assert.match(x.f, ref.startsWith('real:') ? /^[0-9a-f]{12}r\.webp$/ : /^[0-9a-f]{12}\.(svg|webp)$/, ref);
    assert.ok(x.w >= 32 && x.h >= 32 && x.w <= 2000 && x.h <= 2000, `${ref}: ${x.w}×${x.h}`);
    usados.add(x.f);
  }
  assert.deepEqual([...usados].sort(), [...ficheros].sort());
});

test('los ficheros se llaman como su contenido, pesan poco y no llevan nada que delate la respuesta', () => {
  let total = 0;
  for (const f of ficheros) {
    const datos = readFileSync(join(dibujos, f));
    total += datos.length;
    assert.equal(createHash('sha256').update(datos).digest('hex').slice(0, 12), f.slice(0, 12), f);
    assert.ok(datos.length <= (f.endsWith('r.webp') ? 90 : 45) * 1024, `${f} pesa ${datos.length}`);
    if (f.endsWith('.svg')) assert.doesNotMatch(datos.toString(), /<title|<desc|<text|<!--|<script|<image|<foreignObject|\son\w+=|href="(?!#)|url\((?!#)/i, f);
  }
  assert.ok(total <= 58 * 1024 * 1024, `pesan ${total} en total`);        // 50 de dibujos y unos 8 de fotos de verdad. 43 MB con las 400 más por planeta, los mapas nuevos, Probeta y Maravilla; cada partida baja solo los suyos
});

test('biblioteca del profe: completa, sin repetidos y con nombres que cuadran con la referencia', () => {
  assert.ok(biblioteca.filter((x) => x.ref.startsWith('dibujo:')).length >= 600);
  assert.equal(new Set(biblioteca.map((x) => x.ref)).size, biblioteca.length);
  assert.equal(new Set(biblioteca.map((x) => x.name.toLowerCase())).size, biblioteca.length);
  for (const x of biblioteca) {
    assert.equal(x.src, `/img/q/${indice[x.ref]?.f}`, x.ref);
    assert.ok(x.cat && x.tags.length && x.tags.every((t) => t && t === t.trim()), x.ref);
    assert.match(x.name, /^[A-ZÁÉÍÓÚÑ0-9]/, x.ref);
    const [familia, resto] = x.ref.split(':');
    if (familia === 'dibujo') assert.equal(resto, sinTildes(x.name));
    if (familia === 'silueta') assert.equal(resto, sinTildes(x.name.replace(' (silueta)', '')));
  }
});

test('todas las imágenes de las preguntas están dibujadas', () => {
  const dir = join(raiz, 'content', 'image-questions');
  const faltan = new Set();
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
    for (const q of json('content', 'image-questions', f).questions) for (const ref of [q.img, ...(q.oi ?? [])]) if (ref && !indice[ref]) faltan.add(ref);
  }
  assert.deepEqual([...faltan], [], 'hay que ejecutar: node tools/images/build.mjs');
});
