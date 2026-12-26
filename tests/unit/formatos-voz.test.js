// Lectura en voz alta de unir, ordenar y escribir (public/js/core/tts.js, docs/FORMATOS.md §6) y textos de la corrección.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tts } from '../../public/js/core/tts.js';

const said = (q) => tts.speakFormat.call({ speak: (text) => text }, q);
const cards = (...list) => list.map((text) => ({ text, image: null }));
const pics = (...list) => list.map((text) => ({ text, image: { src: '/img/q/x.svg', w: 1, h: 1 } }));

test('unir: lee las dos columnas y no dice el nombre de los dibujos', () => {
  assert.equal(said({ t: 'match', q: 'Une cada país con su capital', left: cards('Italia', 'Grecia'), right: cards('Atenas', 'Roma.') }),
    'Une cada país con su capital ... A la izquierda: Italia, Grecia. ... A la derecha: Atenas, Roma.');
  const text = said({ t: 'match', q: 'Une cada palabra con su dibujo', left: cards('dog', 'sun'), right: pics('Un sol', 'Un perro') });
  assert.match(text, /dog, sun/);
  assert.match(text, /A la derecha hay dibujos: míralos bien/);
  assert.doesNotMatch(text, /perro/);
});

test('ordenar y escribir: las tarjetas en el orden en que se ven, y qué hay que escribir', () => {
  assert.match(said({ t: 'order', q: 'Ordena de menor a mayor', items: cards('35', '12', '21') }), /En las tarjetas: 35, 12, 21\./);
  assert.match(said({ t: 'write', q: '¿Cuántos cubos hay?', kind: 'number' }), /cubos hay\? \.\.\. Escribe el número\./);
  assert.match(said({ t: 'write', q: 'Perro, en inglés', kind: 'text' }), /Escribe la palabra\./);
});

test('en los deberes se nombra la forma del botón, no un número que se confunde con la cuenta', () => {
  const read = (opts) => tts.speakQuestion.call({ speak: (text) => text, enabled: true }, '¿Cuánto es 9 × 4?', ['306', '9', '36', '13'], opts);
  assert.match(read({ shapes: true }), /Triángulo: 306\. .*Rombo: 9\./);
  assert.match(read({}), /Uno: 306\./);
});
