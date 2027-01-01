// Lo que el servidor contesta a una pestaña que se quedó abierta con la versión anterior del juego (server/index.js,
// shared/version.js, docs/CLIENT.md §4.10 quater): al pedir una pantalla con otra versión —o sin ninguna— recibe un módulo
// que solo enseña «Hay una versión nueva del juego · Recargar». El resto lo vigila tests/unit/aula-version-vistas.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startTestServer } from '../helpers.js';
import { VIEWS_VERSION } from '../../shared/version.js';
import { ROUTES } from '../../public/js/core/routes.js';

const srv = await startTestServer();
test.after(() => srv.close());
const c = srv.client();
const onDisk = (path) => readFileSync(new URL(`../../public${path}`, import.meta.url), 'utf8');
// El aviso entero. Solo puede pedir cosas que la pestaña anterior YA tiene en memoria: `NewVersion` está en ui/index.js desde
// los formatos nuevos. Si algún día hace falta otra cosa, tiene que existir también en la versión que haya publicada.
const NOTICE = "import { NewVersion } from '/js/ui/index.js';\nexport default () => NewVersion();\n";
const files = [...new Set(ROUTES.map(([, file]) => file))];

test('con la versión de ahora, cada pantalla llega tal cual', async () => {
  assert.ok(files.length > 40, `se esperaban todas las pantallas y salen ${files.length}`);
  for (const file of files) {
    const res = await c.get(`/js/views/${file}.js?v=${VIEWS_VERSION}`);
    assert.equal(res.status, 200, file);
    assert.match(res.headers.get('content-type'), /javascript/, file);
    assert.equal(res.headers.get('cache-control'), 'no-cache', file);
    assert.equal(res.text, onDisk(`/js/views/${file}.js`), file);
  }
});

test('con otra versión, o sin ninguna, llega el aviso de versión nueva', async () => {
  // sin `v`: una pestaña de antes de que existiera la versión · '2': la que hay publicada · las demás: nada que se le parezca vale
  const others = ['', '?v=2', `?v=${VIEWS_VERSION}0`, `?v=${Number(VIEWS_VERSION) - 1}`, '?v=', `?v=${VIEWS_VERSION}&v=${VIEWS_VERSION}`, `?e=${VIEWS_VERSION}`];
  for (const file of files) {
    for (const query of file === 'inicio' ? others : ['', '?v=2']) {
      const res = await c.get(`/js/views/${file}.js${query}`);
      assert.equal(res.status, 200, `${file} ${query}`);
      assert.match(res.headers.get('content-type'), /javascript/, `${file} ${query}`);
      assert.equal(res.headers.get('cache-control'), 'no-cache', 'siempre se revalida: al recargar no puede salir el aviso guardado');
      assert.equal(res.text, NOTICE, `${file} ${query}`);
    }
  }
});

test('el aviso solo usa lo que una pestaña anterior ya tiene cargado', () => {
  const imports = [...NOTICE.matchAll(/import\s*\{([^}]*)\}\s*from\s*'([^']+)'/g)].map((m) => [m[2], m[1].trim()]);
  assert.deepEqual(imports, [['/js/ui/index.js', 'NewVersion']]);
  assert.match(onDisk('/js/ui/index.js'), /export \* from '\.\/update\.js';/);
  assert.match(onDisk('/js/ui/update.js'), /export function NewVersion\(/);
});

test('una pantalla que no existe sigue siendo un 404 (el router enseña «en construcción», no el aviso)', async () => {
  for (const query of ['', `?v=${VIEWS_VERSION}`, '?v=2']) {
    const res = await c.get(`/js/views/no-existe.js${query}`);
    assert.equal(res.status, 404, query);
    assert.equal(res.body?.error?.code, 'not_found', query);
  }
});

test('una pantalla que había en la versión anterior y ya no está (Torres de la Galaxia): también «recarga», no «en construcción»', async () => {
  for (const file of ['torres', 'torres-batalla']) {
    for (const query of ['', '?v=22']) { const res = await c.get(`/js/views/${file}.js${query}`); assert.equal(res.status, 200, `${file} ${query}`); assert.equal(res.text, NOTICE); }
    assert.equal((await c.get(`/js/views/${file}.js?v=${VIEWS_VERSION}`)).status, 404, 'en esta versión no existe');
  }
});

test('las piezas de una pantalla y los módulos comunes se sirven sin versión', async () => {
  // Las piezas (views/<pantalla>/…) las importa su pantalla, que ya ha pasado el filtro. OJO: las que una pantalla reparte
  // con import() (clase/, mis-clases/) le llegan NUEVAS a una pestaña anterior que tenga esa pantalla en memoria: tienen que
  // seguir enlazando con los módulos comunes de la versión publicada (docs/CLIENT.md §4.10 quater).
  for (const path of ['/js/views/clase/panel.js', '/js/views/mis-clases/profe-clase.js', '/js/views/inicio/descanso.js', '/js/ui/index.js', '/js/core/routes.js']) {
    for (const query of ['', '?v=2']) {
      const res = await c.get(`${path}${query}`);
      assert.equal(res.status, 200, path);
      assert.equal(res.text, onDisk(path), `${path}${query}`);
    }
  }
  const version = await c.get('/shared/version.js');
  assert.equal(version.status, 200);
  assert.equal(version.headers.get('cache-control'), 'no-cache');
  assert.match(version.text, new RegExp(`export const VIEWS_VERSION = '${VIEWS_VERSION}';`));
});
