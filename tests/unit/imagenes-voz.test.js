// Lectura en voz alta de las preguntas con imagen (public/js/core/tts.js, docs/IMAGENES.md §5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tts } from '../../public/js/core/tts.js';

const said = (...args) => tts.speakQuestion.call({ speak: (text) => text }, ...args);

test('voz: con respuestas de imagen no dice qué es cada una', () => {
  const text = said('¿Cuál es la bandera de Italia?', ['Verde, blanca y roja', 'Azul, blanca y roja', 'Roja', 'Azul'], { pictures: true });
  assert.match(text, /bandera de Italia.*Mira las imágenes/);
  assert.doesNotMatch(text, /Verde|Azul|Uno/);
});

test('voz: con respuestas de texto las sigue leyendo por su número', () => {
  assert.match(said('¿Cuánto es 3 + 4?', ['6', '7', '8', '5']), /Uno: 6\. .*Cuatro: 5\./);
});
