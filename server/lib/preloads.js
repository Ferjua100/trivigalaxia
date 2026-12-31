// Los módulos con los que arranca el cliente, para pedirlos todos a la vez (docs/CLIENT.md §14).
//
// El juego no se compila: el navegador no sabe qué más hace falta hasta que lee los `import` de lo que le ha llegado, y así son una
// docena de tandas, una detrás de otra, que en la red de un colegio cuestan más que los propios archivos. Aquí se siguen esos
// `import` una vez y `index.html` sale con la lista entera (`<link rel="modulepreload">`). Las direcciones son EXACTAMENTE las que
// usan los `import`: con otra, el navegador bajaría el archivo dos veces.
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { VIEWS_VERSION } from '../../shared/version.js';

/** Por dónde se entra: el arranque y las tres primeras pantallas (sin sesión, elegir juego y el inicio), como las pide core/routes.js. */
const ENTRIES = ['/js/app.js', ...['portada', 'juegos', 'inicio'].map((view) => `/js/views/${view}.js?v=${VIEWS_VERSION}`)];
const IMPORT = /(?:^|;)[ \t]*(?:import\s*|(?:import|export)\s[^'"`;()=]*?\bfrom\s*)(['"])([^'"\n]+)\1/gm;
const LAZY_IMPORT = /\bimport\(\s*(['"])([^'"\n]+)\1\s*\)/g;

/** Lo que `source` importa, visto desde `from`: direcciones del propio servidor. */
function addresses(pattern, source, from) {
  return [...source.matchAll(pattern)].map((m) => m[2]).filter((spec) => /^\.{0,2}\//.test(spec)).map((spec) => posix.join(spec.startsWith('/') ? '/' : posix.dirname(from), spec));
}

/** Direcciones de los módulos del arranque, primero lo primero. De las entradas también cuenta lo que ellas mismas piden con `import('…')`. */
export function startupModules({ PUBLIC_DIR, SHARED_DIR }) {
  const found = new Set(ENTRIES), out = [];
  for (const address of found) {        // un Set se recorre también por lo que se le va añadiendo
    const path = address.split('?')[0];
    let source;
    try { source = readFileSync(path.startsWith('/shared/') ? join(SHARED_DIR, path.slice('/shared/'.length)) : join(PUBLIC_DIR, path), 'utf8'); } catch { continue; }
    out.push(address);
    for (const dep of addresses(IMPORT, source, path)) found.add(dep);
    if (ENTRIES.includes(address)) for (const dep of addresses(LAZY_IMPORT, source, path)) found.add(dep);
  }
  return out;
}

/**
 * ¿Se le da la lista a quien pide la página? A estos dos no, porque mezclarían el juego de antes y el de ahora al publicar:
 *   · Safari (y todo iPhone y iPad, que por dentro lo son): lo que va en la lista lo coge de su memoria sin preguntar si ha cambiado. Por eso se
 *     le da solo a Chrome y a los que son como él (Edge, los Chromebook…), que es donde está comprobado;
 *   · un service worker anterior a la lista: a los 6 s da la copia guardada, y con todo pedido a la vez y la red lenta no llega a tiempo. Ese pide
 *     `/index.html` a secas; el de ahora (public/sw.js), `/index.html?precarga=1`.
 */
export const wantsPreloads = (req) => /Chrom(?:e|ium)\//.test(req.get('user-agent') ?? '') && (req.path !== '/index.html' || req.query.precarga !== undefined);

const MARK = /^([ \t]*)<link rel="modulepreload" href="\/js\/app\.js">$/m;

/** La página con la lista puesta donde estaba la precarga de app.js. Sin esa línea, o sin cliente, se queda como está. */
export function withPreloads(html, modules) {
  return modules.length ? html.replace(MARK, (line, indent) => modules.map((address) => `${indent}<link rel="modulepreload" href="${address}">`).join('\n')) : html;
}
