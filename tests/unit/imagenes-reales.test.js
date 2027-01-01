// Fotos de verdad con licencia libre (docs/IMAGENES.md §10): fichas, peso, tamaño y créditos. No necesita tools/images/node_modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARPETA, PESO, enlaceDe, erroresDeFicha, ficha, leerAtribucion, leerLinea, list, medidas } from '../../tools/images/families/real.mjs';
import { createTestContext } from '../helpers.js';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const texto = (...ruta) => readFileSync(join(raiz, ...ruta), 'utf8');
const json = (...ruta) => JSON.parse(texto(...ruta));
const indice = json('content', 'images.json');
const LINEA = "123 jpg cc-by-sa {'width': 2048, 'height': 1365} | Upupa epops | (c) Ana, la de arriba, some rights reserved (CC BY-SA) | http://conabio.inaturalist.org/observations/45 | votos 4";
const BUENA = { ...leerLinea(LINEA), cambios: 'Recortada y reducida', especie: 'Abubilla', wikipedia: 'https://es.wikipedia.org/wiki/Upupa_epops', recorte: '0,0,800 de 960x720' };

test('licencias: solo CC0, CC BY y CC BY-SA, leídas en la atribución de la foto', () => {
  for (const licencia of ['CC0', 'CC BY', 'CC BY-SA']) assert.ok(enlaceDe(licencia));
  for (const licencia of ['CC BY-NC', 'CC BY-ND', 'CC BY-NC-SA', 'constructor', '', undefined]) assert.equal(enlaceDe(licencia), null, licencia);
  assert.deepEqual(leerAtribucion('(c) Ana, some rights reserved (CC BY)'), { autor: 'Ana', licencia: 'CC BY' });
  assert.deepEqual(leerAtribucion('(c) Ana, some rights reserved (CC BY), uploaded by otra'), { autor: 'Ana', licencia: 'CC BY' });
  assert.deepEqual(leerAtribucion('Ana, no rights reserved (CC0)'), { autor: 'Ana', licencia: 'CC0' });
  assert.deepEqual(leerAtribucion('no rights reserved'), { autor: 'un usuario de iNaturalist', licencia: 'CC0' });
  for (const mala of ['(c) Ana, all rights reserved', '(c) Ana, some rights reserved (CC BY-NC)', '(c) Ana, some rights reserved (CC BY-ND)', '(c) Ana, some rights reserved', '(c) Ana, some rights reserved (CC0)', 'some rights reserved (CC BY)', '', undefined]) assert.equal(leerAtribucion(mala), null, mala);
});

test('una ficha tiene que estar entera y cuadrar', () => {
  assert.deepEqual(erroresDeFicha(BUENA), []);
  assert.deepEqual([BUENA.foto, BUENA.observacion, BUENA.autor, BUENA.licencia, BUENA.cientifico], ['123', 'https://www.inaturalist.org/observations/45', 'Ana, la de arriba', 'CC BY-SA', 'Upupa epops']);
  for (const clave of Object.keys(BUENA)) assert.notDeepEqual(erroresDeFicha({ ...BUENA, [clave]: '' }), [], clave);
  for (const cambio of [{ licencia: 'CC BY' }, { autor: 'Otra' }, { observacion: 'https://example.com/observations/1' }, { otra: 'x' }, { cientifico: 'Upupa' }, { atribucion: '(c) ana@example.com, some rights reserved (CC BY-SA)', autor: 'ana@example.com' }]) assert.notDeepEqual(erroresDeFicha({ ...BUENA, ...cambio }), [], JSON.stringify(cambio));
  assert.throws(() => leerLinea(LINEA.replace('cc-by-sa', 'cc-by')), /no cuadra/);
  assert.throws(() => leerLinea(LINEA.replace('CC BY-SA', 'CC BY-NC')), /no vale/);
  assert.throws(() => leerLinea('hola'), /inat\.py/);
});

test('cada foto tiene su ficha, mide y pesa lo justo, y se usa', () => {
  let total = 0;
  const fotos = list();
  assert.deepEqual(readdirSync(CARPETA).filter((f) => f !== '.gitkeep').sort(), fotos.flatMap((id) => [`${id}.json`, `${id}.webp`]).sort());
  for (const id of fotos) {
    assert.deepEqual(erroresDeFicha(ficha(id)), [], id);
    const datos = readFileSync(join(CARPETA, `${id}.webp`)), { w, h } = medidas(datos), puesta = indice[`real:${id}`];
    total += datos.length;
    assert.ok(w >= 480 && w <= 800 && w * 3 === h * 4, `${id}: ${w}×${h}`);
    assert.ok(datos.length <= PESO.max, `${id} pesa ${datos.length}`);
    assert.ok(puesta, `real:${id} no se usa en ninguna pregunta, o falta node tools/images/build.mjs --fotos`);
    assert.deepEqual([puesta.w, puesta.h], [w, h]);
    assert.ok(readFileSync(join(raiz, 'public', 'img', 'q', puesta.f)).equals(datos), id);
  }
  assert.ok(total <= PESO.total, `las fotos pesan ${total}`);
});

test('créditos: el de cada fichero no dice qué es, la lista no dice qué fichero es, y las dos cosas están enteras', () => {
  const firmas = json('public', 'img', 'fotos.json'), lista = json('public', 'img', 'fotos-lista.json'), doc = texto('docs', 'CREDITOS.md');
  const refs = Object.keys(indice).filter((ref) => ref.startsWith('real:'));
  assert.deepEqual(Object.keys(firmas).sort(), [...new Set(refs.map((ref) => indice[ref].f))].sort());
  for (const ref of refs) {
    const f = ficha(ref.slice(5));
    assert.deepEqual(firmas[indice[ref].f], [f.autor, f.licencia]);
    const [puesta] = lista.filter((x) => x[6] === f.foto);
    assert.deepEqual(puesta.slice(1, 5), [f.observacion, f.autor, f.licencia, f.enlaceLicencia]);
    assert.ok(doc.includes(`(<${f.observacion}>) | ${f.foto} |`), f.foto);
  }
  assert.equal(lista.length, new Set(refs.map((ref) => ficha(ref.slice(5)).foto)).size);
  assert.doesNotMatch(JSON.stringify(firmas), /https?:|\.jpe?g/i);
  assert.doesNotMatch(JSON.stringify(lista), /[0-9a-f]{12}r\.webp|real:/);
});

test('las fotos solo van en preguntas con imagen, con un «alt» que no dice la especie, y los profes no las pueden usar en sus paquetes', async (t) => {
  for (const carpeta of ['format-questions', 'sound-questions', 'hands-questions', 'packs', 'crosswords']) for (const f of readdirSync(join(raiz, 'content', carpeta)).filter((x) => x.endsWith('.json'))) assert.ok(!texto('content', carpeta, f).includes('"real:'), `${carpeta}/${f}`);
  for (const q of json('content', 'image-questions', 'animales.json').questions) {
    if (q.img?.startsWith('real:') && q.t === 'multiple') assert.ok(!q.alt.toLowerCase().includes(q.o[q.a].toLowerCase()), q.id);
  }
  assert.ok(!json('content', 'biblioteca.json').some((x) => x.ref.startsWith('real:')));
  const tc = await createTestContext();
  t.after(() => tc.close());
  assert.ok(tc.services.images.check(1, 'real:0a1b2c3d').error);
});
