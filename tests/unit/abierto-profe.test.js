// Lo que el cliente entiende de «abierto por ser profe» (public/js/core/access.js, docs/CONTROL.md §1.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { isMine, playablePacks } from '../../public/js/core/access.js';

test('suyo es lo ganado o comprado; lo que solo está abierto por ser profe se puede usar, pero no se cuenta', () => {
  assert.deepEqual([{ owned: true }, { owned: true, byTeacher: true }, { owned: false }, undefined].map(isMine), [true, false, false, false]);
});

test('los planetas que puede jugar: todos si es profe; si no, los suyos', () => {
  assert.deepEqual(playablePacks({ ownedPacks: ['mates'], openPacks: ['mates', 'mapas'] }), ['mates', 'mapas']);
  assert.deepEqual(playablePacks({ ownedPacks: ['mates'] }), ['mates']);
  assert.deepEqual(playablePacks(null), []);
});
