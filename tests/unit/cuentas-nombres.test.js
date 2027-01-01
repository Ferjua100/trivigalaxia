// La lista de nombres que pega el profe (server/lib/classNames.js, docs/CONTROL.md §1.5 bis). Todos los nombres son inventados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readNames, shortNames, splitName, usernameBase, usernameOptions } from '../../server/lib/classNames.js';
import { proposePassword } from '../../shared/passwords.js';

test('lee una lista escrita, numerada o copiada de una hoja de cálculo', () => {
  const three = ['Lucía', 'Hugo', 'Ana María'];
  for (const [what, text] of Object.entries({
    'una por línea, con huecos': ' Lucía \r\n\r\nHugo\n  Ana   María\n',
    numerada: '1. Lucía\n2) Hugo\n3 Ana María',
    'con guiones': '- Lucía\n- Hugo\n• Ana María',
    'número y nombre en dos columnas': '1\tLucía\n2\tHugo\n3\tAna María',
    'con cabecera': 'Nombre\nLucía\nHugo\nAna María',
    'con varias columnas y cabecera': 'N.º\tApellidos\tNombre\n1\tPérez Gil\tLucía\n2\tSanz\tHugo\n3\tRuiz\tAna María',
    'punto y coma y comillas': '"Lucía";3\n"Hugo";3\n"Ana María";3',
    'con más columnas que nombres y cabecera': 'Nombre\tCurso\nLucía\t3.º A\nHugo\t3.º A\nAna María\t3.º A',
    'con título encima': '3.º A\t\t\nPrimer apellido\tSegundo apellido\tNombre del alumno/a\nPérez\tGil\tLucía\nSanz\tRuiz\tHugo\nVera\t\tAna María',
    'sin cabecera, con los apellidos delante': '3.º A\tPérez Gil\tLucía\n3.º A\tSanz Ruiz\tHugo\n3.º A\tVera Mora\tAna María',
    'sin cabecera, con los apellidos detrás': 'Lucía\tPérez Gil\nHugo\tSanz\nAna María\tVera',
    'columnas con comas': 'Nombre,Apellidos\nLucía,Pérez\nHugo,Sanz\nAna María,Vera',
    'con letras que no se ven y dibujos': '\u200bLucía\u200b\n\u00a0Hugo\u202c\n👧 Ana María',
    'todos seguidos': 'Lucía, Hugo, Ana María',
  })) assert.deepEqual(readNames(text), three, what);
  assert.deepEqual(readNames('1\n2\n3'), ['1', '2', '3'], 'solo números de lista');
  assert.deepEqual(readNames('Pérez Gil, Lucía\nSanz, Hugo'), ['Pérez Gil, Lucía', 'Sanz, Hugo'], 'apellidos delante: no se parte');
  assert.deepEqual(readNames('Alumno/a\tUnidad\nPérez Gil, Lucía\t3A'), ['Pérez Gil, Lucía']);
  assert.deepEqual(readNames(' \n\t\n'), []);
});

test('distingue un segundo nombre de un apellido', () => {
  for (const name of ['Lucía', 'Ana María', 'Juan Carlos', 'María del Mar', 'María de los Ángeles', 'Lucía G.', 'Lucía 2', '7']) assert.equal(splitName(name).surname, '', name);
  assert.deepEqual(splitName('Lucía Pérez Gil'), { given: 'Lucía', surname: 'Pérez Gil' });
  assert.deepEqual(splitName('Ana María de la Torre'), { given: 'Ana María', surname: 'de la Torre' });
  assert.deepEqual(splitName('Pérez Gil, Ana María'), { given: 'Ana María', surname: 'Pérez Gil' });
  assert.deepEqual(shortNames(['Lucía Pérez', 'Hugo Sanz', 'Lucía de la Torre', 'Nora']), ['Lucía P.', 'Hugo', 'Lucía T.', null], 'dos iguales, con la inicial');
});

test('el usuario sale del nombre: corto, en minúsculas y sin tildes', () => {
  assert.deepEqual(['Lucía', 'Ana María', 'Íñigo Sanz', 'Pérez, Óscar', 'Mª Carmen', '7', '!!', 'Maximilianolargo'].map(usernameBase), ['lucia', 'ana', 'iñigo', 'oscar', 'mcarmen', 'alumno7', 'alumno', 'maximilianol']);
  const first = (base, n) => usernameOptions(base).take(n).toArray();
  assert.deepEqual(first('lucia', 3), ['lucia', 'lucia2', 'lucia3']);
  assert.deepEqual(first('bo', 2), ['bo2', 'bo3'], 'tres letras como poco');
  assert.ok(first('lucia', 60).slice(1).every((name) => !/[01]/.test(name)));
});

test('las contraseñas cortas no pasan de lo que se pide', () => {
  const taken = new Set();
  for (let i = 0; i < 500; i++) { const password = proposePassword(taken, 15); assert.match(password, /^[a-z]+-[a-z]+-[2-9]{2}$/); assert.ok(password.length <= 15 && !taken.has(password)); taken.add(password); }
});
