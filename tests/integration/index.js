// Puente para `node --test tests/integration`: desde Node 22 el test runner ya no recorre directorios
// (los argumentos son archivos o patrones), así que este índice carga todos los *.test.js de la carpeta.
// `npm test` usa patrones y ejecuta cada archivo en su propio proceso; este puente los ejecuta en uno solo.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

const dir = dirname(fileURLToPath(import.meta.url));
for (const file of readdirSync(dir).filter((name) => name.endsWith('.test.js')).sort()) {
  try {
    await import(pathToFileURL(join(dir, file)).href);
  } catch (err) {
    test(`${file} no se ha podido cargar`, () => { throw err; });
  }
}
