// EL NOMBRE. La web es MultiGalaxia (GAME_NAME) y su juego de preguntas, TriviGalaxia (TRIVIA_NAME): se cogen de shared/constants.js y no se
// escriben a mano en ningún otro sitio del programa. Y al revés: lo de dentro sigue llamándose «trivigalaxia», porque de ello dependen los datos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAME_NAME, TRIVIA_NAME } from '../../shared/constants.js';
import { EXPORT_FORMAT as ACCOUNT_FORMAT } from '../../server/services/accountData.js';
import { EXPORT_FORMAT as PACK_FORMAT } from '../../server/services/customPacks.js';
import { DB_FILENAME } from '../../server/db/index.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (path) => readFileSync(ROOT + path, 'utf8');
const NAMES = 'shared/constants.js';
const CODE = ['public/js', 'server', 'shared', 'tools'].flatMap((dir) => readdirSync(ROOT + dir, { recursive: true, withFileTypes: true })
  .filter((one) => one.isFile() && /\.m?js$/.test(one.name) && !one.parentPath.includes('node_modules')).map((one) => `${one.parentPath}/${one.name}`.slice(ROOT.length)));
/** Los nombres que hay escritos en el código, sin contar los comentarios. */
const written = (source, pattern) => source.split('\n').map((line, i) => [i + 1, line.replace(/^\s*(\/\/|\/?\*).*$/, '').replace(/(^|[\s;,{}()])\/\/ .*$/, '$1')]).filter(([, line]) => pattern.test(line)).map(([n]) => n);

test('el nombre no se escribe a mano: GAME_NAME para la web y TRIVIA_NAME para el juego de preguntas', () => {
  assert.ok(CODE.length > 400, `se esperaba el programa entero y salen ${CODE.length} archivos`);
  const found = CODE.filter((path) => path !== NAMES).flatMap((path) => written(read(path), /(multi|trivi)galaxia/i).filter((n) => /(Multi|Trivi)Galaxia/.test(read(path).split('\n')[n - 1])).map((n) => `${path}:${n}`));
  assert.deepEqual(found, [], `usa GAME_NAME («${GAME_NAME}») o TRIVIA_NAME («${TRIVIA_NAME}») de ${NAMES}`);
  assert.deepEqual(written("// MultiGalaxia\nh('p', 'MultiGalaxia');\nconst a = 1; // TriviGalaxia\nh('a', 'https://x MultiGalaxia')", /MultiGalaxia|TriviGalaxia/), [2, 4], 'los comentarios no cuentan; lo que se ve, sí');
});

test('al juego de preguntas ya no se le llama «el Trivial»', () => {
  const kit = 'public/js/views/dev-kit.js';      // muestra de piezas: no la ve quien juega
  assert.deepEqual(CODE.filter((path) => path !== kit).flatMap((path) => written(read(path), /\bTrivial\b/).map((n) => `${path}:${n}`)), []);
  assert.match(read('public/js/core/games.js'), /\{ id: 'trivia', name: TRIVIA_NAME, /, 'así se llama en su puerta y en su menú');
});

test('lo que no puede importar el nombre lleva el de ahora: página, manifiesto, «sin conexión», logo e icono', () => {
  const page = read('public/index.html'), manifest = JSON.parse(read('public/manifest.webmanifest'));
  assert.match(page, new RegExp(`<title>${GAME_NAME}</title>`));
  for (const name of ['application-name', 'apple-mobile-web-app-title']) assert.match(page, new RegExp(`<meta name="${name}" content="${GAME_NAME}">`));
  assert.equal(page.match(new RegExp(`alt="${GAME_NAME}"`, 'g')).length, 2);
  assert.deepEqual([manifest.name, manifest.short_name], [GAME_NAME, GAME_NAME]);
  assert.equal(manifest.id, '/', 'con otro id, quien ya la tiene instalada tendría dos');
  assert.match(read('public/sw.js'), new RegExp(`<title>${GAME_NAME}</title>`));
  for (const icon of ['logo', 'icon']) assert.match(read(`public/icons/${icon}.svg`), new RegExp(`aria-label="${GAME_NAME}".*<title>${GAME_NAME}</title>`));
  for (const text of [page, read('public/manifest.webmanifest')]) assert.doesNotMatch(text, new RegExp(TRIVIA_NAME));
  const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(read('public/icons/logo.svg'));
  assert.equal(page.match(new RegExp(`width="${width}" height="${height}"`, 'g'))?.length, 2, 'el hueco del logo del arranque es el de su dibujo');
});

test('por dentro no cambia nada: de esto dependen los datos y los archivos ya guardados', () => {
  assert.deepEqual([DB_FILENAME, ACCOUNT_FORMAT, PACK_FORMAT], ['trivigalaxia.db', 'trivigalaxia-export', 'trivigalaxia-pack']);
  assert.match(read('server/auth/visiblePasswords.js'), /`trivigalaxia:contrasena-de-alumno:\$\{userId\}`/, 'cifra con ese texto: con otro no se leería ninguna');
  assert.match(read('server/index.js'), /name: 'trivigalaxia'/);
  assert.match(read('server/services/backup.js'), /name: `trivigalaxia-/);
  assert.match(read('tools/backup-db.mjs'), /\/\^trivigalaxia-/);
  assert.match(read('public/sw.js'), /const CACHE = `trivigalaxia-/);
  assert.match(read('render.yaml'), /name: trivigalaxia\n/);
  assert.equal(JSON.parse(read('package.json')).name, 'trivigalaxia');
});
