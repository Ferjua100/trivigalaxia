// Buscador de «Dibujos del juego» del editor de paquetes (public/js/views/paquetes/biblioteca.js, docs/IMAGENES.md §5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fold, libraryCategories, searchLibrary } from '../../public/js/views/paquetes/biblioteca.js';

const item = (name, cat, tags = []) => ({ ref: `dibujo:${fold(name).replace(/[^a-z0-9]+/g, '-')}`, src: '/img/q/x.svg', name, cat, tags });
const ITEMS = [
  item('Cara con gafas de sol', 'Personas'),
  item('Sol y nubes', 'Tiempo', ['cielo']),
  item('Sol', 'Espacio', ['estrella']),
  item('Camión de bomberos', 'Transportes', ['vehículo']),
  item('Pez', 'Animales', ['mar']),
  item('León', 'Animales', ['felino', 'selva']),
  item('Gato', 'Animales', ['felino', 'mascota']),
  item('Montaña', 'Naturaleza', ['paisaje']),
  item('Bandera de Italia', 'Banderas', ['país', 'Europa']),
  item('Bandera de Francia', 'Banderas', ['país', 'Europa']),
];
const find = (text, cat) => searchLibrary(ITEMS, text, cat).map((i) => i.name);

test('buscador de dibujos: da igual poner tildes, mayúsculas, eñes o plurales', () => {
  for (const text of ['leon', 'LEÓN', 'leones', ' león ']) assert.deepEqual(find(text), ['León'], text);
  assert.deepEqual(find('camion'), ['Camión de bomberos']);
  assert.deepEqual(find('montana'), ['Montaña']);
  assert.deepEqual(find('peces'), ['Pez']);
  assert.deepEqual(find('gat'), ['Gato'], 'a medio escribir');
});

test('buscador de dibujos: primero el que se llama así, y también vale por las etiquetas', () => {
  assert.deepEqual(find('sol'), ['Sol', 'Sol y nubes', 'Cara con gafas de sol']);
  assert.deepEqual(find('felino'), ['León', 'Gato']);
});

test('buscador de dibujos: todas las palabras cuentan, menos «de», «la»…', () => {
  assert.deepEqual(find('la bandera de italia'), ['Bandera de Italia']);
  assert.deepEqual(find('italia bandera'), ['Bandera de Italia']);
  assert.deepEqual(find('bandera de marte'), []);
});

test('buscador de dibujos: categorías y búsqueda vacía', () => {
  assert.equal(find('').length, ITEMS.length);
  assert.deepEqual(find('', 'Banderas'), ['Bandera de Italia', 'Bandera de Francia']);
  assert.deepEqual(find('sol', 'Espacio'), ['Sol']);
  assert.deepEqual(libraryCategories(ITEMS).find((c) => c.name === 'Animales'), { name: 'Animales', count: 3 });
});
