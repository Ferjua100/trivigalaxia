// Pestañas que se quedaron abiertas con la versión anterior del juego (docs/CLIENT.md §4.10 quater, public/js/core/stale.js):
// al abrir una pantalla que aún no habían visitado descargan la vista nueva, y esa vista, lo primero, recarga la página.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ROUTES, CLIENT_EPOCH } from '../../public/js/core/routes.js';

const VIEWS = new URL('../../public/js/views/', import.meta.url);
const read = (file) => readFileSync(new URL(file, VIEWS), 'utf8');
/** La primera sentencia `import` de un archivo (sin los comentarios de la cabecera). */
const firstImport = (src) => src.split('\n').find((line) => /^import[\s{'*]/.test(line)) ?? '';

/** Todo lo que se descarga con import(): la vista de cada ruta y las pantallas que una vista reparte (clase, mis clases). */
function lazyViews() {
  const files = new Set(ROUTES.map(([, file]) => `${file}.js`).filter((file) => existsSync(new URL(file, VIEWS))));
  for (const file of [...files]) {
    for (const m of read(file).matchAll(/import\(\s*'\.\/([^']+)'\s*\)/g)) files.add(m[1]);
  }
  return [...files].sort();
}

test('la época es la misma en routes.js, en stale.js y en las vistas', async () => {
  const stale = await import('../../public/js/core/stale.js');
  assert.equal(stale.CLIENT_EPOCH, CLIENT_EPOCH);
  assert.equal(globalThis.__tgEpoch, CLIENT_EPOCH, 'routes.js deja la época con la que arranca la pestaña');
  assert.equal(stale.staleTab, false, 'sin página (tests de Node) no hay pestaña que recargar');
});

test('toda vista que se descarga con import() empieza importando stale.js con la época de ahora', () => {
  const views = lazyViews();
  assert.ok(views.length > 50, `se esperaban todas las pantallas del juego y salen ${views.length}`);
  for (const sub of ['clase/proyector.js', 'clase/informe.js', 'clase/panel.js', 'mis-clases/alumno.js', 'mis-clases/profe-clase.js']) assert.ok(views.includes(sub), sub);
  const want = `import '/js/core/stale.js?e=${CLIENT_EPOCH}';`;
  const wrong = views.filter((file) => !firstImport(read(file)).startsWith(want));
  assert.deepEqual(wrong, [], `tienen que empezar por «${want}» (si no, una pestaña de la versión anterior mezcla esa pantalla con su núcleo viejo)`);
});

/** Evalúa stale.js como si se descargara en una pestaña que arrancó con la época `booted`. Devuelve cuántas veces recarga. */
async function download({ booted, storage = new Map(), noStorage = false, tag }) {
  const saved = { document: globalThis.document, location: globalThis.location, sessionStorage: globalThis.sessionStorage, epoch: globalThis.__tgEpoch, info: console.info, warn: console.warn };
  let reloads = 0;
  globalThis.document = {};
  globalThis.location = { reload: () => { reloads += 1; } };
  globalThis.sessionStorage = noStorage
    ? { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } }
    : { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => { storage.set(k, String(v)); } };
  globalThis.__tgEpoch = booted;
  console.info = console.warn = () => {};
  try {
    const mod = await import(`../../public/js/core/stale.js?e=${CLIENT_EPOCH}&prueba=${tag}`);
    return { reloads, stale: mod.staleTab };
  } finally {
    for (const key of ['document', 'location', 'sessionStorage']) { if (saved[key] === undefined) delete globalThis[key]; else globalThis[key] = saved[key]; }
    globalThis.__tgEpoch = saved.epoch;
    console.info = saved.info; console.warn = saved.warn;
  }
}

test('una pestaña que arrancó con esta versión no se recarga', async () => {
  assert.deepEqual(await download({ booted: CLIENT_EPOCH, tag: 'igual' }), { reloads: 0, stale: false });
});

test('una pestaña de la versión publicada (que no dejaba época) se recarga, y solo una vez', async () => {
  const storage = new Map();
  assert.deepEqual(await download({ booted: undefined, storage, tag: 'vieja-1' }), { reloads: 1, stale: true });
  // si al volver siguiera siendo vieja (una copia rancia del navegador), no entra en bucle: se queda como está
  assert.deepEqual(await download({ booted: undefined, storage, tag: 'vieja-2' }), { reloads: 0, stale: true });
  // pasado un rato, otra actualización sí vuelve a recargar
  storage.set('tg:stale:recarga', String(Date.now() - 5 * 60_000));
  assert.deepEqual(await download({ booted: undefined, storage, tag: 'vieja-3' }), { reloads: 1, stale: true });
});

test('una pestaña de otra época (una versión futura) también se recarga', async () => {
  assert.deepEqual(await download({ booted: CLIENT_EPOCH - 1, tag: 'otra' }), { reloads: 1, stale: true });
});

test('sin sessionStorage no se puede saber si ya se intentó: no recarga', async () => {
  assert.deepEqual(await download({ booted: undefined, noStorage: true, tag: 'sin' }), { reloads: 0, stale: true });
});

test('lo nuevo de las preguntas con sonido no se pide por su nombre a módulos que la versión anterior ya tenía en memoria', () => {
  // Si una vista nueva pide a un módulo viejo un nombre que no tiene, no se enlaza y stale.js no llega a ejecutarse.
  const js = new URL('../../public/js/', import.meta.url);
  const all = (file) => readFileSync(new URL(file, js), 'utf8');
  for (const file of ['views/partida.js', 'core/launch.js', 'online/global.js']) {
    assert.doesNotMatch(all(file), /import\s*\{[^}]*\bsoundsWanted\b[^}]*\}\s*from\s*'\/js\/core\/settings\.js'/, `${file}: soundsWanted se pide a /js/core/sounds-wanted.js`);
  }
  for (const file of ['views/resultados.js', 'views/sala/final.js', 'views/paquetes.js', 'views/clase/informe.js', 'views/clase/proy-final.js', 'views/mis-clases/profe-ficha.js', 'views/paquetes/formulario.js', 'views/paquetes/previa.js']) {
    assert.doesNotMatch(all(file), /import\s*\{[^}]*\b(SoundLine|ListenButton)\b[^}]*\}\s*from\s*'\/js\/ui\/index\.js'/, `${file}: SoundLine y ListenButton se piden a /js/ui/listen.js`);
  }
  for (const file of ['views/tienda.js', 'views/coleccion.js']) {
    assert.doesNotMatch(all(file), /import\s*\{[^}]*\bRUTA_CAMINO\b[^}]*\}\s*from/, `${file}: RUTA_CAMINO se pide con import *`);
  }
});
