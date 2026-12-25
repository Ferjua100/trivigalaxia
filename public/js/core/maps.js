// TriviGalaxia — descarga de los mapas de «tocar el mapa» (docs/MAPAS.md §3): /maps/<huella>.json, sin nombres.
//
//   const map = await loadMap(q.map.src);      // listo para touchAt() y compañía (shared/maps.js). Se baja una sola vez
//   mapNow(src)                                // el mapa si ya está bajado (para pintarlo sin esperar) o null
//   preloadMaps([src, …])                      // los de la pregunta siguiente; los fallos se callan
//
// Los nombres de archivo llevan la huella del contenido: un mapa ya bajado no cambia nunca.

import { readyMap } from '/shared/maps.js';

const KEPT = 24, TIMEOUT_MS = 12000;
const asked = new Map();      // src → promesa
const ready = new Map();      // src → mapa

/** Guarda un mapa que ya se tiene a mano (el de la Ayuda), sin pedirlo. */
export function keepMap(src, file) { const map = readyMap(file); ready.set(src, map); asked.set(src, Promise.resolve(map)); }

export const isMapSrc = (src) => typeof src === 'string' && /^\/maps\/[\w-]+\.json$/.test(src);
export const mapNow = (src) => ready.get(src) ?? null;

export function loadMap(src) {
  if (asked.has(src)) return asked.get(src);
  const job = (async () => {
    if (!isMapSrc(src)) throw new Error('mapa desconocido');
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(src, { signal: stop.signal });
      if (!res.ok) throw new Error(`mapa: ${res.status}`);
      const map = readyMap(await res.json());
      ready.set(src, map);
      return map;
    } finally { clearTimeout(timer); }
  })();
  asked.set(src, job);
  job.catch(() => asked.delete(src));                    // un tropiezo de la wifi no se queda guardado
  const old = [...asked.keys()].filter(isMapSrc);
  if (old.length > KEPT) { asked.delete(old[0]); ready.delete(old[0]); }
  return job;
}

export function preloadMaps(srcs) {
  for (const src of srcs ?? []) if (isMapSrc(src)) loadMap(src).catch(() => {});
}
