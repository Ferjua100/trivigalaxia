// Operation Royale en línea: el nombre con el que se ve a cada uno y de qué clase es un código (docs/ROYALE-EN-LINEA.md §6).
import assert from 'node:assert/strict';
import test from 'node:test';
import { claseDeCodigo } from '../../royale/casa/juego/enlinea.js';
import { nickProblem, sanitizeNick } from '../../royale/src/net/nickname.js';
import { aApodo } from '../../server/realtime/royale-lib/identidad.js';
import { codigoDeClase } from '../../shared/royale/linea.js';

test('todo nombre de la web sale como un apodo que el juego admite tal cual', () => {
  const casos = { Lucía_7: 'Lucía 7', ÑandúVeloz: 'ÑandúVeloz', Capitana_Estelar: 'Capitana Est', Ana_maria_lopez_: 'Ana maria lo', ___: 'Alumno 1', _a_: 'a 1', __7__: '7 1', Àlex_Gonçal: 'Alex Goncal' };
  for (const [nombre, apodo] of Object.entries(casos)) assert.equal(aApodo(nombre), apodo);
  for (const nombre of Object.keys(casos)) { const apodo = aApodo(nombre); assert.equal(sanitizeNick(apodo), apodo, nombre); assert.equal(nickProblem(apodo), null, nombre); }
});

test('de un código de clase se sabe cuál es: así se vuelve a la de la última vez', () => {
  for (const id of [1, 7, 30, 31, 32, 961, 5000, 123_456]) assert.equal(claseDeCodigo(codigoDeClase(id)), id);
});
