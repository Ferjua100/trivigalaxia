// TriviGalaxia · «El Gran Viaje» · REGISTRO DE MAPAS.
//
// Los mapas del modo con su aspecto y su carga perezosa: el mapa estelar, que es el principal, viene siempre con el
// tablero; el dibujo de los demás se trae con loadMap(id) la primera vez que hace falta (su módulo y, si tienen, su hoja
// de estilos). La lista y las casillas (los DATOS) están en ./datos.js, que es puro y vale también en el servidor; aquí se reexportan.
// Qué es un mapa y qué tiene que exportar: docs/TABLERO-MAPAS.md («Interfaz de un mapa»). Modelo: ./estelar-datos.js
// (los datos, puros) y ./estelar.js (el aspecto, que reexporta los datos y es el módulo que se carga aquí).
//
// Para añadir un mapa: mapas/<id>-datos.js, mapas/<id>.js y /css/tablero-<id>.css; una línea en ALL (./datos.js) y otra en LOADERS (aquí).
import { MAPS, DEFAULT_MAP, isMap } from './datos.js';
import * as estelar from './estelar.js';

export { MAPS, DEFAULT_MAP, isMap, dataOf, mapWords, boardLayout, boardSpec, reachable } from './datos.js';

const LOADERS = {
  estelar: async () => estelar,
  solar: () => import('./solar.js'),
  juguete: () => import('./juguete.js'),
};

/** Lo que todo mapa tiene que exportar (se comprueba al cargarlo, para que el fallo salga pronto y claro). */
const INTERFACE = { id: 'string', name: 'string', blurb: 'string', article: 'string', layout: 'function', spec: 'function', reachable: 'function', paint: 'function', icon: 'function', thumb: 'function' };
const ready = new Map(), pending = new Map();
function register(id, mod) {
  const missing = Object.entries(INTERFACE).filter(([key, type]) => typeof mod[key] !== type).map(([key]) => key);
  if (missing.length) throw new Error(`El mapa «${id}» no cumple la interfaz: le falta ${missing.join(', ')}.`);
  if (mod.id !== id) throw new Error(`El mapa «${id}» dice llamarse «${mod.id}».`);
  ready.set(id, mod);
  return mod;
}
register('estelar', estelar);

/**
 * Enlaza una hoja de estilos (si no lo está ya) y espera a que cargue, para no pintar el mapa a medio vestir.
 * El <link> se queda puesto al salir del modo, como el resto del CSS de la app: todo lo suyo va bajo .tb-mapa-<id>.
 */
export function linkCss(href) {
  if (!href || typeof document === 'undefined') return Promise.resolve();
  const abs = new URL(href, document.baseURI).href;
  if ([...document.querySelectorAll('link[rel~="stylesheet"]')].some((l) => l.href === abs)) return Promise.resolve();
  return new Promise((res) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = href; link.setAttribute('data-tb-mapa', '');
    link.onload = link.onerror = () => res();
    document.head.appendChild(link);
    setTimeout(res, 4000);
  });
}

/** Ficha de un mapa: { id, name, blurb, article, loaded } (null si no existe). */
export function mapInfo(id) {
  const m = MAPS.find((x) => x.id === id);
  return m ? { ...m, loaded: ready.has(id) } : null;
}
/**
 * Carga un mapa (su módulo y su hoja de estilos) y devuelve su módulo. Hay que esperarla antes de boardLayout(),
 * boardEl(), cellIconEl() o mapThumbEl() con ese mapa. El estelar ya está cargado siempre. Llamarla dos veces no repite nada.
 * @param {string} id  uno de MAPS
 */
export function loadMap(id = DEFAULT_MAP) {
  if (ready.has(id)) return Promise.resolve(ready.get(id));
  if (!LOADERS[id]) return Promise.reject(new Error(`No hay ningún mapa «${id}».`));
  if (!pending.has(id)) {
    pending.set(id, LOADERS[id]().then(async (mod) => { await linkCss(mod.css); return register(id, mod); }).finally(() => pending.delete(id)));
  }
  return pending.get(id);
}
/**
 * El módulo de un mapa ya cargado. `ref`: su id, o un layout o spec suyo (llevan `mapa`); sin nada, el estelar.
 * Si el mapa aún no está cargado lanza un error que lo dice: falta esperar a loadMap().
 */
export function mapOf(ref) {
  const id = typeof ref === 'string' ? ref : ref?.mapa ?? DEFAULT_MAP, mod = ready.get(id);
  if (!mod) throw new Error(isMap(id) ? `El mapa «${id}» todavía no está cargado: espera a loadMap('${id}').` : `No hay ningún mapa «${id}».`);
  return mod;
}

/**
 * Miniatura de un mapa (ya cargado) para la pantalla de elegir mapa: un <svg> ligero y sin animaciones.
 * @param {string} id   @param {{size?:number|null, title?:string}} o
 */
export function mapThumbEl(id, o) { return mapOf(id).thumb(o); }
