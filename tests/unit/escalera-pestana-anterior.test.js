// Escalera estelar y las pestañas abiertas con la versión anterior (docs/ESCALERA.md §10.1).
//
// El aviso de «Hay una versión nueva del juego» solo protege las pantallas de primer nivel (/js/views/<pantalla>.js?v=…). Las
// piezas que una pantalla reparte con import() (mis-clases/…, adultos/…) le llegan NUEVAS a una pestaña que tiene en memoria los
// módulos comunes VIEJOS, y con ellas todo lo que importan. `modos/comun.js` y `escalera/textos.js` cuelgan de esas piezas: si
// pidieran por su nombre a /shared/constants.js algo que la versión anterior no tenía (lo de la Escalera), en esa pestaña no se
// abriría «Mis clases». Por eso lo piden con `import * as` y ponen un valor de relleno.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import * as shared from '../../shared/constants.js';

const NEW_NAMES = Object.keys(shared).filter((name) => /^(LADDER|ladder)/.test(name));
const read = (path) => readFileSync(new URL(`../../public/js/views/${path}`, import.meta.url), 'utf8');
/** Nombres que un archivo pide por su nombre a /shared/constants.js. */
function namedFromShared(source) {
  const names = [];
  for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\/shared\/constants\.js'/g)) {
    names.push(...match[1].split(',').map((part) => part.trim().split(/\s+as\s+/)[0]).filter(Boolean));
  }
  return names;
}

test('lo de la Escalera que hay en shared/constants.js', () => {
  assert.deepEqual(NEW_NAMES.sort(), ['LADDER', 'LADDER_LIFELINES', 'ladderCoins', 'ladderDifficulties', 'ladderPoints', 'ladderSafeStep', 'ladderTier']);
});

for (const path of ['modos/comun.js', 'escalera/textos.js']) {
  test(`${path} no pide por su nombre lo nuevo de /shared/constants.js (llega a pestañas de la versión anterior)`, () => {
    const source = read(path);
    assert.deepEqual(namedFromShared(source).filter((name) => NEW_NAMES.includes(name)), []);
    assert.match(source, /import \* as SHARED from '\/shared\/constants\.js'/);
  });
}

test('modos/comun.js no da por hecho que la versión en memoria tenga el modo', () => {
  // SOLO_MODES sí existía, pero sin `ladder`: leer SOLO_MODES.ladder.name al cargar el archivo lo rompería igual
  assert.match(read('modos/comun.js'), /\.\.\.\(SOLO_MODES\.ladder \? \{/);
});
