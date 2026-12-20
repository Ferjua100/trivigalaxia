// TriviGalaxia — puente del sistema de diseño al arte SVG (/js/art/*).
// El arte se importa de forma estática: está disponible desde el primer instante, sin esperas.
// Los componentes lo usan a través de `safeArt` para que un fallo al dibujar una pieza nunca rompa una pantalla
// (devuelve null y el componente cae en su glifo o marcador de respaldo).
//
//   import { art, safeArt } from '/js/core/art.js';
//   safeArt('avatarEl', 'lumi', { size: 64 })      → nodo SVG, o null si algo falla
//   safeArt('icon', 'tienda', { size: null })      → icono sin tamaño fijo (lo dimensiona el CSS)
//   art.hasIcon('tienda')                          → true
//
// En las VISTAS importa el arte directamente:  import { avatarEl, planetEl, createMascot } from '/js/art/index.js';

import * as A from '../art/index.js';

/** Todo lo que exporta /js/art/index.js (avatarEl, planetEl, createMascot, icon, coinEl, trophyEl, chestEl...). */
export const art = A;

/** Compatibilidad: antes el arte se cargaba de forma perezosa. Ahora resuelve al instante. */
export function loadArt() { return Promise.resolve(art); }

/** Llama a una función del arte sin riesgo: safeArt('avatarEl', 'lumi', { size: 64 }) → nodo o null. */
export function safeArt(name, ...args) {
  try { const fn = art[name]; return typeof fn === 'function' ? fn(...args) ?? null : null; } catch (e) { console.warn('[arte]', name, e); return null; }
}

/** ¿`name` es un icono del arte (nombre canónico, alias o id de comodín)? */
export function isArtIcon(name) {
  try { return typeof name === 'string' && name.length > 1 && /^[a-z0-9ñ-]+$/i.test(name) && art.hasIcon(name); } catch { return false; }
}
