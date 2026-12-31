// Torres dentro de TriviGalaxia: lo que es de la casa (docs/TORRES.md): nombre en un solo sitio, puerta, rutas, interruptor, lo guardado y lo que no se dice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CAMPOS, DE_SALIDA, MAZOS, NIVELES, TORRES, TORRES_NAME, cursoDe, eleccion } from '../../shared/torres/contrato.js';
import { CONTROL } from '../../shared/constants.js';
import { cacheControlFor } from '../../server/index.js';

const ROOT = new URL('../../', import.meta.url), read = (f) => readFileSync(new URL(f, ROOT), 'utf8');
const files = (dir, re) => readdirSync(new URL(dir, ROOT), { recursive: true }).filter((f) => re.test(f)).map((f) => dir + f);

test('el nombre está escrito en un solo archivo de código', () => {
  const all = ['public/', 'server/', 'shared/'].flatMap((d) => files(d, /\.(js|css|html|json|webmanifest)$/));
  assert.deepEqual(all.filter((f) => read(f).includes(TORRES_NAME)), ['shared/torres/contrato.js']);
});

test('lo elegido siempre vale, y el curso también', () => {
  assert.deepEqual(eleccion(null), DE_SALIDA);
  assert.deepEqual(eleccion({ mazo: 'bosque', campo: '__proto__', nivel: 7 }), { ...DE_SALIDA, mazo: 'bosque' });
  assert.deepEqual([MAZOS.length, CAMPOS.length, NIVELES.length], [4, 3, 3]);
  assert.deepEqual([1, 6, 0, 7, null, '3', undefined].map(cursoDe), [1, 6, 3, 3, 3, 3, 3]);
});

test('se apaga desde el panel, y sus textos no prometen premios ni usan nombres ajenos', () => {
  assert.ok(CONTROL.switchableModes.includes(TORRES));
  const code = ['shared/torres/contrato.js', 'public/js/views/torres.js', 'public/js/views/torres-batalla.js'].map((f) => read(f).replace(/^\s*\/\/.*$|\s\/\/ .*$|\/\*[\s\S]*?\*\//gm, '')).join('\n');
  assert.doesNotMatch(code, /royale|\bIA\b|torre del rey|corona|elixir|gema|\boro\b|cofre|\bcopas?\b|moneda|trofeo|premio|muerte súbita|\p{Extended_Pictographic}/iu);
});

test('los dibujos y la música se guardan 30 días; el paquete se pregunta siempre', () => {
  for (const f of ['public/torres/dibujos/v1/cartas/a.webp', 'public/torres/musica/v1/a.ogg']) { assert.match(cacheControlFor(f, true), /max-age=2592000/); assert.equal(cacheControlFor(f, false), 'no-cache'); }
  for (const f of ['torres.js', 'torres.css', 'contenido.json']) assert.equal(cacheControlFor(`public/torres/${f}`, true), 'no-cache');
});

test('lo guardado es de cada cuenta, y se recuerdan las 40 últimas', async () => {
  const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const src = read('public/js/views/torres/guardado.js').replace("'/shared/torres/contrato.js'", JSON.stringify(new URL('shared/torres/contrato.js', ROOT).href));
  const { guardado, guardar } = await import(`data:text/javascript,${encodeURIComponent(src)}`);
  guardar(100, { mazo: 'bosque', nivel: 'dificil' }); guardar(7, { mazo: 'dragones' });
  assert.deepEqual([guardado(100).mazo, guardado(100).nivel, guardado(7).mazo, guardado(7).nivel], ['bosque', 'dificil', 'dragones', 'facil']);
  assert.deepEqual(guardado(8), DE_SALIDA); guardar(null, { mazo: 'bosque' }); assert.deepEqual(guardado(null), DE_SALIDA);
  const real = Date.now; let hora = real(); Date.now = () => ++hora;
  try { for (let id = 200; id < 239; id++) guardar(id, {}); guardar(5, { mazo: 'fanfarria' }); } finally { Date.now = real; }
  assert.equal(Object.keys(JSON.parse(mem.get('tg:torres'))).length, 40);
  assert.deepEqual([guardado(100), guardado(5).mazo, guardado(238).mazo], [DE_SALIDA, 'fanfarria', DE_SALIDA.mazo], 'se va quien hace más que no entra');
  mem.set('tg:torres', '{mal'); assert.deepEqual(guardado(5), DE_SALIDA);
});
