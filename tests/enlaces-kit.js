// Importaciones y exportaciones del cliente (public/js y shared), sacadas con el enlazador de módulos del propio motor,
// sin evaluar nada y sin analizador hecho a mano. Lo usa tests/unit/aula-version-vistas.test.js.
//
// Necesita `--experimental-vm-modules`, así que el test lo lanza como proceso aparte:
//
//   node --experimental-vm-modules --no-warnings tests/enlaces-kit.js           → JSON con todo (lo que lee el test)
//   node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto    → la foto para tests/fixtures/vistas-version.json
//   node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --publicada [carpeta]
//                                                                             → la foto para tests/fixtures/vistas-publicada.json
//
// La foto se rehace SOLO al subir VIEWS_VERSION (shared/version.js); la de la versión publicada, justo después de publicar
// (con la carpeta de la versión publicada, o sin carpeta si es esta). Ver docs/CLIENT.md §4.10 quater.
import vm from 'node:vm';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve as resolvePath } from 'node:path';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const context = vm.createContext({});

/** Archivo de una dirección del navegador (/js/…, /shared/…). */
const fileOf = (root, path) => (path.startsWith('/shared/') ? join(root, path) : join(root, 'public', path));
const walk = (dir, web) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), `${web}/${e.name}`) : e.name.endsWith('.js') ? [`${web}/${e.name}`] : []));

/** Dirección de `spec` vista desde `from`, sin la consulta (?v=…). `null` si es un nombre suelto: en el navegador no hay mapa de importación. */
export function resolveSpec(spec, from) {
  if (!/^(\/|\.\/|\.\.\/)/.test(spec)) return null;
  return new URL(spec, `http://x${from}`).pathname;
}

/** Lo que un módulo pide: spec → nombres pedidos por su nombre (vacío: `import *`, `export *` o solo por sus efectos). */
async function needsOf(source, identifier) {
  const asked = new Map();
  for (let round = 0; round < 5000; round += 1) {
    const mod = new vm.SourceTextModule(source, { context, identifier });
    try {
      // cada dependencia es un módulo de mentira con los nombres vistos hasta ahora: el motor dice cuál echa en falta
      await mod.link((spec) => { if (!asked.has(spec)) asked.set(spec, new Set()); return new vm.SyntheticModule([...asked.get(spec)], () => {}, { context }); });
      return asked;
    } catch (err) {
      const missing = /module '(.+)' does not provide an export named '(.+)'/.exec(err.message);
      if (!missing) throw err;
      asked.get(missing[1]).add(missing[2]);
    }
  }
  throw new Error(`no se acaba de enlazar ${identifier}`);
}

const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

/**
 * Analiza el cliente de `root` (por defecto, este repositorio).
 * @returns {Promise<{ files: string[], needs: Record<string, Record<string, string[]>>, lazy: Record<string, string[]>,
 *                     exports: Record<string, string[]>, problems: Array<object> }>}
 *   needs[módulo][dependencia] = nombres pedidos · lazy[módulo] = import('…') con dirección fija · exports[módulo] = lo que exporta
 */
export async function analyseClient(root = ROOT) {
  const has = (path) => existsSync(fileOf(root, path));
  const read = (path) => readFileSync(fileOf(root, path), 'utf8');
  const files = [...walk(join(root, 'public', 'js'), '/js'), ...walk(join(root, 'shared'), '/shared')].sort();
  const needs = {}, lazy = {}, exports = {}, problems = [];
  for (const path of files) {
    needs[path] = {}; lazy[path] = [];
    const source = read(path);
    let asked;
    try { asked = await needsOf(source, path); } catch (err) { problems.push({ kind: 'no se puede leer', path, message: err.message }); continue; }
    for (const [spec, names] of asked) {
      const dep = resolveSpec(spec, path);
      if (!dep) problems.push({ kind: 'nombre suelto', path, spec });
      else if (!has(dep)) problems.push({ kind: 'el archivo no existe', path, spec });
      else needs[path][dep] = [...new Set([...(needs[path][dep] ?? []), ...names])].sort();
    }
    for (const m of withoutComments(source).matchAll(/\bimport\(\s*(['"])([^'"]+)\1\s*\)/g)) {
      const dep = resolveSpec(m[2], path);
      if (!dep || !has(dep)) problems.push({ kind: 'el archivo no existe', path, spec: m[2], lazy: true });
      else lazy[path].push(dep);
    }
  }
  // lo que exporta cada módulo: se enlaza el árbol entero de verdad y se leen las claves de su espacio de nombres
  const mods = new Map();
  const get = (path) => { if (!mods.has(path)) mods.set(path, new vm.SourceTextModule(read(path), { context, identifier: path })); return mods.get(path); };
  for (const path of files) {
    if (problems.some((p) => p.path === path && p.kind === 'no se puede leer')) continue;
    try {
      const mod = get(path);
      if (mod.status === 'unlinked') await mod.link((spec, from) => { const dep = resolveSpec(spec, from.identifier); if (!dep || !has(dep)) throw new Error(`no existe ${spec}`); return get(dep); });
    } catch (err) { problems.push({ kind: 'no se enlaza', path, message: err.message }); }
  }
  for (const [path, mod] of mods) {
    try { exports[path] = Reflect.ownKeys(mod.namespace).filter((key) => typeof key === 'string').sort(); } catch { /* no llegó a enlazarse: ya está apuntado */ }
  }
  for (const [path, deps] of Object.entries(needs)) for (const [dep, names] of Object.entries(deps)) for (const name of names) {
    if (exports[dep] && !exports[dep].includes(name)) problems.push({ kind: 'ese nombre no se exporta', path, dep, name });
  }
  return { files, needs, lazy, exports, problems };
}

/** ¿Es una pantalla? (lo que el servidor sirve con versión: public/js/views/). Lo demás es «común»: core/, ui/, art/, shared/… */
export const isView = (path) => path.startsWith('/js/views/');

/** La foto: versión de las pantallas y lo que exporta cada módulo común en ese momento. */
export async function snapshot(root = ROOT) {
  const { VIEWS_VERSION } = await import(pathToFileURL(join(root, 'shared', 'version.js')).href);
  const { exports } = await analyseClient(root);
  return { version: VIEWS_VERSION, exports: Object.fromEntries(Object.entries(exports).filter(([path]) => !isView(path)).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

/**
 * Lo que las pantallas piden a los módulos comunes y no estaba en la foto: archivos nuevos y nombres nuevos.
 * @returns {string[]} «/js/views/x.js pide «Nombre» a /js/ui/index.js», …
 */
export function newForViews(analysis, photo) {
  const out = [];
  for (const path of analysis.files.filter(isView)) {
    const deps = { ...analysis.needs[path] };
    for (const dep of analysis.lazy[path]) deps[dep] ??= [];
    for (const [dep, names] of Object.entries(deps)) {
      if (isView(dep)) continue;
      if (!photo.exports[dep]) { out.push(`${path} usa ${dep}, que es un archivo nuevo`); continue; }
      for (const name of names) if (!photo.exports[dep].includes(name)) out.push(`${path} pide «${name}» a ${dep}`);
    }
  }
  return out.sort();
}

/* ---------- piezas que una pantalla reparte con import(): no pasan por el filtro de versión del servidor ---------- */

/** Lo que arranca con la página (index.html y el final de app.js): cualquier pestaña lo tiene en memoria. */
const BOOT = ['/js/app.js', '/js/online/global.js'];
const TOP_VIEW = /^\/js\/views\/[^/]+\.js$/;

/**
 * La foto de la versión PUBLICADA entera, también sus pantallas: lo que una pestaña abierta con ella puede tener en memoria.
 * De cada módulo: `e` lo que exporta, `d` lo que importa (estático) y `l` lo que reparte con import().
 */
export async function publishedSnapshot(root = ROOT) {
  const { VIEWS_VERSION } = await import(pathToFileURL(join(root, 'shared', 'version.js')).href);
  const a = await analyseClient(root);
  if (a.problems.length) throw new Error(`la versión de ${root} no enlaza: ${JSON.stringify(a.problems.slice(0, 3))}`);
  const modules = Object.fromEntries(a.files.map((path) => [path, { e: a.exports[path] ?? [], d: Object.keys(a.needs[path]).sort(), l: [...new Set(a.lazy[path])].sort() }]));
  return { version: VIEWS_VERSION, boot: BOOT.filter((path) => modules[path]), modules };
}

/**
 * Una pestaña abierta con la versión publicada tiene en memoria SUS módulos; lo que una pantalla suya reparte con import()
 * (clase/panel.js, mis-clases/…, registro/codigo.js, inicio/descanso.js) lo descarga de ESTA versión, sin pasar por el filtro
 * del servidor. Para que enlace, esa pieza y todo lo que arrastra solo pueden pedir por su nombre, a un módulo que ya
 * existía en la versión publicada, cosas que esa versión ya exportaba (lo nuevo se pide a un archivo nuevo o con `import *`).
 * @returns {string[]} lo que no enlazaría: «/js/views/clase/panel.js pide «X» a /js/ui/index.js, …»
 */
export function staleTabProblems(analysis, published) {
  const old = published.modules;
  const closure = (starts) => {
    const seen = new Set(); const todo = [...starts];
    while (todo.length) { const path = todo.pop(); if (seen.has(path) || !old[path]) continue; seen.add(path); todo.push(...old[path].d); }
    return seen;
  };
  const boot = closure(published.boot);
  const out = new Set();
  for (const [owner, mod] of Object.entries(old)) {
    for (const target of mod.l) {
      if (TOP_VIEW.test(target)) continue;                         // las pantallas de primer nivel sí pasan por el filtro
      const sure = new Set([...boot, ...closure([owner])]);        // lo que esa pestaña tiene en memoria seguro: no lo vuelve a descargar
      if (sure.has(target)) continue;
      const how = `(lo reparte ${owner} con import('${target}'))`;
      const seen = new Set(); const todo = [target];
      while (todo.length) {
        const path = todo.pop();
        if (seen.has(path)) continue;
        seen.add(path);
        if (!analysis.needs[path]) { out.add(`${path} ya no existe ${how}`); continue; }
        for (const [dep, names] of Object.entries(analysis.needs[path])) {
          // si ya existía, puede estar en memoria con la versión publicada: tiene que tener lo que se le pide
          for (const name of old[dep] ? names : []) if (!old[dep].e.includes(name)) out.add(`${path} pide «${name}» a ${dep}, que en la versión publicada no lo tiene ${how}`);
          if (!sure.has(dep)) todo.push(dep);                      // … o llegar nueva, con lo que ella pida
        }
        for (const dep of analysis.lazy[path]) if (!sure.has(dep) && !TOP_VIEW.test(dep)) todo.push(dep);
      }
    }
  }
  return [...out].sort();
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.argv.find((arg, i) => i > 1 && !arg.startsWith('--')) ?? ROOT;
  if (process.argv.includes('--publicada')) {
    const photo = await publishedSnapshot(root);
    const lines = Object.entries(photo.modules).map(([path, m]) => `    ${JSON.stringify(path)}: ${JSON.stringify(m)}`);
    process.stdout.write(`{\n  "version": ${JSON.stringify(photo.version)},\n  "boot": ${JSON.stringify(photo.boot)},\n  "modules": {\n${lines.join(',\n')}\n  }\n}\n`);
  } else if (process.argv.includes('--foto')) {
    const photo = await snapshot(root);
    const lines = Object.entries(photo.exports).map(([path, names]) => `    ${JSON.stringify(path)}: ${JSON.stringify(names)}`);
    process.stdout.write(`{\n  "version": ${JSON.stringify(photo.version)},\n  "exports": {\n${lines.join(',\n')}\n  }\n}\n`);
  } else {
    process.stdout.write(JSON.stringify(await analyseClient(root)));
  }
}
