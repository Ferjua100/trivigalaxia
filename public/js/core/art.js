// TriviGalaxia — puente OPCIONAL al arte SVG (/js/art/*, lo mantiene otro equipo).
// El núcleo y los componentes nunca dependen del arte: lo cargan por aquí y, si un módulo falta o falla,
// siguen con marcadores de posición. Las VISTAS pueden importar el arte directamente:
//   import { avatarEl } from '/js/art/avatars.js';
//
//   import { loadArt, art } from '/js/core/art.js';
//   const A = await loadArt();              // { avatarEl, frameEl, planetEl, bossEl, createMascot, lumiEl, logoEl, appIconEl,
//                                           //   icon, hasIcon, listIcons, coinEl, gemEl, chestEl }  (lo que exista)
//   const nodo = A.avatarEl?.('lumi', { size: 64 }) ?? Placeholder({ shape: 'avatar' });
//   art.icon?.('tienda')                    // acceso síncrono tras el primer loadArt() (vacío hasta entonces)

const MODULES = ['avatars', 'planets', 'mascot', 'logo', 'icons', 'chest'];

/** Lo cargado hasta ahora (se rellena con loadArt). */
export const art = {};
let pending = null;

/** Carga todos los módulos de arte disponibles (una sola vez). Nunca lanza. */
export function loadArt() {
  pending ??= Promise.all(MODULES.map((m) => import(`/js/art/${m}.js`).then((mod) => Object.assign(art, mod)).catch(() => null))).then(() => art);
  return pending;
}

/** Llama a una función del arte sin riesgo: safeArt('avatarEl', 'lumi', { size: 64 }) → nodo o null. */
export function safeArt(name, ...args) {
  try { const fn = art[name]; return typeof fn === 'function' ? fn(...args) ?? null : null; } catch (e) { console.warn('[arte]', name, e); return null; }
}
