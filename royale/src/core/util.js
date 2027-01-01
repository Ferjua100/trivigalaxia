export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
export const deepClone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
// Números de la interfaz con separador de miles también en los de 4 cifras (4.200, como 10.000): así todas las pantallas
// escriben igual los trofeos (es-ES por defecto no separa 4 cifras y salían «4200» junto a «10.000»).
export const fmt = (n) => { const v = Math.round(Number(n) || 0); const s = Math.abs(v).toLocaleString('es-ES').replace(/^(\d)(\d{3})$/, '$1.$2'); return v < 0 ? `-${s}` : s; };
export function deepMerge(target, src) {
  for (const [k, v] of Object.entries(src || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}
export const RARITIES = ['common', 'special', 'epic', 'legendary', 'mythic'];
/**
 * 3.3: cartas exclusivas del Camino Online Clásico (design/online_road/CARDS_SPEC.md): unlock { type:'onlineRoad', value: copas }.
 * Hasta que el jugador la tiene, no sale en cofres, tienda, eventos, desbloqueos de arena ni mazos de la IA.
 */
export const isRoadExclusiveCard = (def) => def?.unlock?.type === 'onlineRoad';
/**
 * 3.5 (Eventos 2.0): cartas exclusivas de un evento: unlock { type:'event', value: idEvento, step: idPaso }. Se consiguen en
 * el Camino de ese evento (que vuelve cada año). Misma regla que las del Camino Online.
 */
export const isEventExclusiveCard = (def) => def?.unlock?.type === 'event';
/** Carta exclusiva (Camino Online o evento): hasta tenerla no sale en cofres, tienda, desbloqueos de arena ni mazos de la IA. */
export const isExclusiveCard = (def) => isRoadExclusiveCard(def) || isEventExclusiveCard(def);
export const RARITY_LABEL = { common: 'Común', special: 'Especial', epic: 'Épica', legendary: 'Legendaria', mythic: 'Mítica' };
export const RARITY_COLOR = { common: '#8fa3b8', special: '#f0a030', epic: '#b04cf0', legendary: '#2fd0e0', mythic: '#ff4f8b' };
export const CATEGORY_LABEL = { warrior: 'Guerrero', mage: 'Mago', archer: 'Arquero', dragon: 'Dragón', beast: 'Animal fantástico', robot: 'Robot', elemental: 'Elemental', healer: 'Curandero', giant: 'Gigante', building: 'Defensa', spell: 'Hechizo' };
export const SPEED_TILES = { slow: 0.75, medium: 1.0, fast: 1.5, veryFast: 2.0 };
export const speedOf = (s) => (typeof s === 'number' ? s : SPEED_TILES[s] ?? 1);

/** «¡Prefijo: título!» sin dobles signos cuando el título ya lleva ¡…! («Misión completada: ¡Una carta épica!»). */
export const exclaim = (prefix, title = '') => (/[¡!¿?]/.test(String(title)) ? `${prefix}: ${title}` : `¡${prefix}: ${title}!`);

/**
 * Imagen principal de un cosmético para miniaturas (colección, tienda, cofres, premios) o null si solo tiene emoji.
 * Marcos → overlay; efectos de victoria → su héroe (art con role «hero»); el resto → image / images.king / art[0].
 */
export function cosmeticImage(def) {
  if (!def) return null;
  if (def.type === 'profileFrame' || def.type === 'cardFrame') return def.data?.overlay || null;
  const art = Array.isArray(def.art) ? def.art : [];
  if (def.type === 'victoryEffect') { const hero = art.find((a) => a?.role === 'hero')?.path; if (hero) return hero; }
  return def.image || def.images?.king || art.find((a) => a?.path)?.path || null;
}
