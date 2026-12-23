// Sonidos ya construidos, biblioteca, créditos y content/sound-questions (docs/SONIDO.md §1 y §2). No necesita Python ni los modelos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSoundPack } from '../../tools/validate-packs.mjs';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const json = (...ruta) => JSON.parse(readFileSync(join(raiz, ...ruta), 'utf8'));
const carpeta = join(raiz, 'public', 'snd', 'q');
const indice = json('content', 'sounds.json');
const biblioteca = json('content', 'biblioteca-sonidos.json');
const recetas = readdirSync(join(raiz, 'tools', 'sounds', 'recetas')).map((f) => json('tools', 'sounds', 'recetas', f));

test('cada referencia tiene su fichero, y cada fichero es un MP3 corto, ligero y sin nada escrito dentro', () => {
  let total = 0;
  for (const [ref, x] of Object.entries(indice)) {
    assert.match(ref, /^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*$/);
    assert.match(x.f, /^[0-9a-f]{20}\.mp3$/, ref);
    assert.ok(Number.isInteger(x.ms) && x.ms >= 400 && x.ms <= 9000, `${ref}: ${x.ms} ms`);
  }
  for (const f of new Set(Object.values(indice).map((x) => x.f))) {
    const datos = readFileSync(join(carpeta, f));
    total += datos.length;
    assert.ok(datos.length <= 60 * 1024, `${f} pesa ${datos.length}`);
    assert.equal(datos[0], 0xff, `${f}: empieza con una etiqueta en vez de con sonido`);
    assert.equal(datos[3] >> 6, 3, `${f} no es mono`);
    for (const marca of ['ID3', 'TAG', 'APETAG', 'Xing', 'Info']) assert.equal(datos.subarray(0, 512).includes(marca) || datos.subarray(-512).includes(marca), false, `${f} lleva ${marca}`);
  }
  assert.ok(total <= 15 * 1024 * 1024, `pesan ${total} en total`);
});

test('la misma referencia no suena distinto en dos planetas', () => {
  const vistas = new Map();
  for (const planeta of recetas) for (const [ref, receta] of Object.entries(planeta)) {
    if (vistas.has(ref)) assert.deepEqual(receta, vistas.get(ref), ref);
    vistas.set(ref, receta);
  }
});

test('biblioteca del profe: completa, sin repetidos y toda construida', () => {
  assert.ok(biblioteca.length >= 100);
  assert.equal(new Set(biblioteca.map((s) => s.ref)).size, biblioteca.length);
  assert.equal(new Set(biblioteca.map((s) => s.name)).size, biblioteca.length);
  for (const s of biblioteca) {
    assert.deepEqual(Object.keys(s), ['ref', 'name', 'tags', 'cat'], s.ref);
    assert.ok(indice[s.ref], `${s.ref} no está construido`);
    assert.ok(s.name && s.cat && Array.isArray(s.tags), s.ref);
  }
});

test('cada grabación de la biblioteca tiene su autor y su licencia en los créditos', () => {
  const datos = json('tools', 'sounds', 'datos', 'grabaciones.json');
  const creditos = readFileSync(join(raiz, 'docs', 'CREDITOS.md'), 'utf8');
  for (const [clave, g] of Object.entries(datos)) {
    assert.match(g.licencia, /^(CC0 1\.0|CC BY(-SA)? [34]\.0|Dominio público)$/, clave);
    assert.ok(creditos.includes(`| ${g.nombre} | [${g.titulo}](${g.enlace}) | ${g.autor} |`), `${clave} no está en docs/CREDITOS.md: python tools/sounds/documentar.py`);
  }
});

test('las preguntas con sonido que hay valen todas', () => {
  const imagenes = json('content', 'images.json'), dir = join(raiz, 'content', 'sound-questions');
  for (const f of existsSync(dir) ? readdirSync(dir) : []) {
    const r = validateSoundPack(json('content', 'sound-questions', f), f.replace('.json', ''), (ref) => ref in imagenes, (ref) => ref in indice);
    assert.deepEqual(r.errors, [], f);
  }
});
