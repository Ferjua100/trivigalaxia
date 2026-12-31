// La lista de palabras del profe (docs/DIBUJA.md §10): lo que se lee de lo que escribe o pega.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIST, WHY, readList } from '../../shared/clasicos/dibuja/lista.js';

const words = (text) => readList(text).words;

test('una por línea, o con comas, puntos y comas o tabuladores', () => {
  assert.deepEqual(words('volcán\nrío\n\n  mar  \n'), ['volcán', 'río', 'mar']);
  assert.deepEqual(words('volcán, río; mar\tislas'), ['volcán', 'río', 'mar', 'islas']);
  assert.deepEqual(words(''), []);
  assert.deepEqual(words(null), []);
});

test('quita números, viñetas, comillas, el punto final y el artículo de una sola palabra', () => {
  assert.deepEqual(words('1. el volcán\n2) Las islas.\n• «meseta»\n- lavarse los dientes\n10- la raíz'), ['volcán', 'islas', 'meseta', 'lavarse los dientes', 'raíz']);
  assert.deepEqual(words('la rueda de un coche'), ['la rueda de un coche']);
});

test('de «palabra: lo que es» se queda con la palabra, y un título no cuenta', () => {
  assert.deepEqual(words('Vocabulario\nmeseta: llanura elevada, con bordes\nvalle = entre montañas'), ['meseta', 'valle']);
  assert.deepEqual(words('Palabras: meseta, valle, río'), ['meseta', 'valle', 'río']);
});

test('todo en mayúsculas, en minúsculas; los nombres propios, como están', () => {
  assert.deepEqual(words('VOLCÁN\nEbro\nmar Mediterráneo'), ['volcán', 'Ebro', 'mar Mediterráneo']);
});

test('lo que no vale se dice, con su porqué, y lo demás sigue valiendo', () => {
  const { words: ok, dropped } = readList(`río\nRio\nx\n3 kg\n${'a'.repeat(40)}\nun pie de un gato con sed\nmar`);
  assert.deepEqual(ok, ['río', 'mar']);
  assert.deepEqual(dropped.map((x) => x.why), ['twice', 'empty', 'signs', 'long', 'words']);
  for (const { why } of dropped) assert.ok(WHY[why]);
});

test('como mucho sesenta, y un texto enorme no hace trabajar de más', () => {
  const letters = 'abcdefghijklmnopqrstuvwxyz', many = Array.from({ length: 80 }, (_, i) => `ma${letters[i % 26]}${letters[Math.floor(i / 26)]}o`);
  const { words: ok, dropped } = readList(many.join('\n'));
  assert.equal(ok.length, LIST.max);
  assert.ok(dropped.every((x) => x.why === 'many') && dropped.length === 20);
  assert.ok(readList('palabra\n'.repeat(200_000)).dropped.length < 2000);
});
