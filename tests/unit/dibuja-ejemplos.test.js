// Los mensajes de ejemplo de «Dibuja y adivina» (tests/fixtures/dibuja-ejemplos.js) son como los que manda el servidor: quien haga una pantalla con ellos se fía. Si cambia un campo,
// se rehacen: node tests/dibuja-robots.mjs --ejemplos tests/fixtures/dibuja-ejemplos.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { S2C } from '../../shared/clasicos/online.js';
import { classProblems, roomProblems, sizeProblem } from '../fixtures/dibuja-forma.js';
import { EXAMPLES } from '../fixtures/dibuja-ejemplos.js';

const entries = Object.entries(EXAMPLES);

test('cada ejemplo tiene la forma y el tamaño del contrato', () => {
  for (const [name, m] of entries) {
    if (m.t === S2C.room) assert.deepEqual([...roomProblems(m), sizeProblem(m)].filter(Boolean), [], name);
    else if (m.t === S2C.called) assert.deepEqual(Object.keys(m).sort(), ['called', 'now', 't'], name);
    else assert.deepEqual(classProblems(m), [], name);
  }
});

test('están las situaciones que hay que pintar', () => {
  const has = (...words) => entries.some(([name]) => words.every((w) => name.includes(w)));
  for (const mode of ['por equipos', 'todos contra todos', 'a dúo']) for (const phase of ['espera', 'look', 'draw', 'show', 'final']) assert.ok(has(phase, mode), `${phase} · ${mode}`);
  for (const what of ['dibujo yo', 'adivino', 'adivino con fichas', 'espero', 'ya la tengo', 'pillada en secreto', 'tira mi equipo', 'mirando', 'he dicho que la tienen', 'pausa · el profe', 'pausa · a solas', 'el profe · todas', 'el profe · una', 'tu mesa']) assert.ok(has(what), what);
  for (const reason of ['goal', 'points', 'duo']) assert.ok(entries.some(([, m]) => m.final?.reason === reason), reason);
});

test('a quien no le toca saberla, la palabra le llega vacía', () => {
  const blind = entries.filter(([name, m]) => m.state && ['look', 'draw'].includes(m.state.phase) && /adivino|espero|miro|mirando/.test(name));
  assert.ok(blind.length > 8);
  for (const [name, m] of blind) assert.equal(m.state.word, null, name);
});
