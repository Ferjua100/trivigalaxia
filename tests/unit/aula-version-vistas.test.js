// Pestañas que se quedaron abiertas con la versión anterior del juego (docs/CLIENT.md §4.10 quater, shared/version.js).
// El juego no se compila: cada pantalla se pide con `?v=VIEWS_VERSION` y el servidor contesta a quien pide otra versión con
// «Hay una versión nueva del juego» (tests/integration/aula-pestana-anterior.test.js). Aquí se vigila lo que no se ve hasta
// que falla en un aula: que todo lo que el cliente importa exista, y que VIEWS_VERSION se suba cuando toca.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIEWS_VERSION } from '../../shared/version.js';
import { ROUTES, registerRoutes } from '../../public/js/core/routes.js';
import { isView, newForViews, staleTabProblems } from '../enlaces-kit.js';

const KIT = fileURLToPath(new URL('../enlaces-kit.js', import.meta.url));
const PHOTO = new URL('../fixtures/vistas-version.json', import.meta.url);

/** El análisis del cliente necesita el enlazador de módulos del motor (`--experimental-vm-modules`): va en un proceso aparte. */
function analyse(root) {
  const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', KIT, ...(root ? [root] : [])], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(run.status, 0, `tests/enlaces-kit.js ha fallado:\n${run.stderr}`);
  return JSON.parse(run.stdout);
}
const client = analyse();
const TOP_VIEW = /^\/js\/views\/[^/]+\.js$/;

test('cada ruta pide su pantalla con la versión de ahora', () => {
  assert.match(VIEWS_VERSION, /^[A-Za-z0-9._-]+$/, 'va en una dirección: sin espacios ni signos raros');
  const seen = [];
  registerRoutes({ register: (pattern, loader, opts) => seen.push({ pattern, loader, opts }) });
  assert.equal(seen.length, ROUTES.length);
  for (const [i, { pattern, loader, opts }] of seen.entries()) {
    const file = ROUTES[i][1];
    assert.equal(opts.module, `/js/views/${file}.js?v=${VIEWS_VERSION}`, pattern);
    // lo que de verdad se descarga es lo mismo que se anuncia en `module` (el router lo usa para distinguir «no existe» de «sin conexión»)
    assert.match(String(loader), /import\(`\/js\/views\/\$\{file\}\.js\?v=\$\{VIEWS_VERSION\}`\)/, pattern);
  }
});

test('todo lo que el cliente importa existe: el archivo y el nombre que se le pide', () => {
  assert.ok(client.files.length > 150, `se esperaba el cliente entero y salen ${client.files.length} archivos`);
  const asked = Object.values(client.needs).reduce((n, deps) => n + Object.values(deps).reduce((k, names) => k + names.length, 0), 0);
  assert.ok(asked > 2000, `se esperaban miles de nombres importados y salen ${asked}`);
  assert.deepEqual(client.problems, [], 'una importación que no enlaza deja la pantalla en «Esta pantalla se ha mareado»');
  for (const [, file] of ROUTES) assert.ok(client.exports[`/js/views/${file}.js`]?.includes('default'), `${file}.js exporta la pantalla por defecto`);
});

test('el análisis sabe ver una importación rota', () => {
  const root = mkdtempSync(join(tmpdir(), 'tg-enlaces-'));
  try {
    mkdirSync(join(root, 'public', 'js'), { recursive: true });
    mkdirSync(join(root, 'shared'));
    writeFileSync(join(root, 'public', 'js', 'a.js'), "import { hay, noHay } from './b.js';\nimport { MAX } from '/shared/c.js';\nimport * as todo from './b.js';\nexport const x = [hay, noHay, MAX, todo];\nexport const tarde = () => import('./no-esta.js');\n");
    writeFileSync(join(root, 'public', 'js', 'b.js'), 'export const hay = 1;\nexport * from \'/shared/c.js\';\n');
    writeFileSync(join(root, 'shared', 'c.js'), 'export const MAX = 3;\nexport default 7;\n');
    const broken = analyse(root);
    assert.deepEqual(broken.needs['/js/a.js'], { '/js/b.js': ['hay', 'noHay'], '/shared/c.js': ['MAX'] });
    assert.deepEqual(broken.exports['/js/b.js'], ['MAX', 'hay'], '`export *` cuenta, y no arrastra el `default`');
    assert.deepEqual(broken.problems.map((p) => [p.kind, p.path, p.name ?? p.spec]).sort(), [
      ['el archivo no existe', '/js/a.js', './no-esta.js'],
      ['ese nombre no se exporta', '/js/a.js', 'noHay'],
      ['no se enlaza', '/js/a.js', undefined],
    ]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('ninguna pantalla de primer nivel se pide fuera de routes.js', () => {
  // El servidor solo sirve /js/views/<pantalla>.js a quien la pide con ?v=VIEWS_VERSION; a los demás, el aviso de versión
  // nueva. Una importación directa (sin versión) recibiría el aviso en lugar de la pantalla, también en una pestaña nueva.
  const direct = [];
  for (const path of client.files) {
    for (const dep of [...Object.keys(client.needs[path]), ...client.lazy[path]]) if (TOP_VIEW.test(dep)) direct.push(`${path} → ${dep}`);
  }
  assert.deepEqual(direct, [], 'lo que compartan dos pantallas va a una subcarpeta (views/<pantalla>/…) o a ui/');
});

test('si una pantalla usa algo nuevo de los módulos comunes, hay que subir VIEWS_VERSION', () => {
  // La foto (tests/fixtures/vistas-version.json) es lo que exportaban core/, ui/, art/, shared/… cuando se puso la versión
  // de ahora. Una pestaña abierta con la versión anterior tiene ESOS módulos en memoria; si una pantalla pide algo que no
  // estaba, en esa pestaña no se abriría. Con la versión subida, en su lugar ve «Hay una versión nueva del juego».
  const photo = JSON.parse(readFileSync(PHOTO, 'utf8'));
  const redo = 'node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto > tests/fixtures/vistas-version.json';
  assert.equal(photo.version, VIEWS_VERSION, `VIEWS_VERSION ha cambiado: rehaz la foto con\n  ${redo}`);
  assert.ok(Object.keys(photo.exports).length > 60 && !Object.keys(photo.exports).some(isView), 'la foto lleva los módulos comunes y ninguna pantalla');
  assert.deepEqual(newForViews(client, photo), [], [
    'Hay pantallas que piden a los módulos comunes algo que no existía cuando se puso VIEWS_VERSION.',
    `Sube VIEWS_VERSION en shared/version.js (si ya la subiste después de la última publicación, déjala) y rehaz la foto con\n  ${redo}`,
  ].join('\n'));
});

test('lo que una pantalla reparte con import() enlaza en una pestaña de la versión publicada', () => {
  // El servidor solo filtra las pantallas de primer nivel. Las piezas que una pantalla reparte con import() (clase/panel.js,
  // mis-clases/…, registro/codigo.js, inicio/descanso.js) le llegan de ESTA versión a una pestaña que tiene en memoria los
  // módulos de la PUBLICADA: si piden por su nombre a uno de esos módulos algo que no tenía, la pantalla no se abre, y ahí
  // subir VIEWS_VERSION no ayuda. La foto (tests/fixtures/vistas-publicada.json) es la versión publicada entera.
  const published = JSON.parse(readFileSync(new URL('../fixtures/vistas-publicada.json', import.meta.url), 'utf8'));
  const sites = Object.values(published.modules).reduce((n, m) => n + m.l.length, 0);
  assert.ok(Object.keys(published.modules).length > 150 && sites >= 10, 'la foto lleva la versión publicada entera, con sus import()');
  assert.deepEqual(staleTabProblems(client, published), [], [
    `Hay piezas repartidas con import() que no enlazarían en una pestaña abierta con la versión publicada (foto de la versión ${published.version}).`,
    'Pide lo nuevo a un archivo nuevo (como /js/ui/rank.js) o con `import * as`, y que funcione si no está (docs/CLIENT.md §4.10 quater).',
    'Si la versión publicada ya es otra, rehaz la foto desde su carpeta:',
    '  node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --publicada <carpeta> > tests/fixtures/vistas-publicada.json',
  ].join('\n'));
  // … y el análisis sabe verlo: si una de esas piezas pidiera a ui/index.js algo que la publicada no exporta
  const index = '/js/ui/index.js', name = 'AlgoQueLaPublicadaNoTiene';
  const [owner, piece] = Object.entries(published.modules).flatMap(([path, m]) => m.l.map((target) => [path, target])).find(([path, target]) => /^\/js\/views\/[^/]+\.js$/.test(path) && client.needs[target]?.[index]);
  const broken = { ...client, needs: { ...client.needs, [piece]: { ...client.needs[piece], [index]: [...client.needs[piece][index], name] } } };
  assert.deepEqual(staleTabProblems(broken, published).filter((line) => line.includes(`import('${piece}')`) && line.includes(owner)).map((line) => line.split(',')[0]), [`${piece} pide «${name}» a ${index}`]);
});
