// Catálogo de COSMÉTICOS por ranura (dueño: agente cosmetics).
// Ranuras: 'hat' | 'accessory' | 'skin' | 'trail' | 'impact'  (SaveManager.COSMETIC_SLOTS)
//
// Item: {
//   id, slot, name, description, rarity: 'common'|'rare'|'epic'|'legendary',
//   price: {coins} | null            → se compra en la Tienda (SOLO monedas del juego, nunca dinero real)
//   exclusive: {source, label, ...}  → no se compra: se gana (CosmeticsSystem lo concede solo, ver EXCLUSIVE_SOURCES)
//   birdId: null (= cualquier pájaro) | 'red'…,
//   texture?: clave de imagen ('hat_crown', 'acc_cape'…). Sin texture → 'cos_<id>' (imagen OPCIONAL).
//   color/colors: colores base del efecto (estelas, impactos, auras)
// }
// COMPATIBILIDAD v1: los 18 aspectos de data/shop.js (SKIN_ITEMS) son items de la ranura 'skin' con
// el MISMO id (la migración v2 los copia a save.cosmetics.owned / equipped[bird].skin).
//
// 4.0: 9 ranuras (hat, glasses, face, neck, back, skin, trail, impact, aura); catálogo nuevo en data/cosmetics/v4.js
// (más de 60 cosméticos); howToGet(item) explica cómo se consigue lo bloqueado; isV4Cosmetic(item).
//
// API de datos: COSMETICS, getCosmetic(id), bySlot(slot), cosmeticsFor(birdId, slot), RARITIES, SLOT_INFO,
//   isOwned(id), own(id) → bool (nuevo), equip(birdId, slot, id|null) → bool, equippedFor(birdId),
//   textureKeyFor(item), exclusiveLabel(item), priceOf(item), randomCosmetic({maxRarity, rng, notOwned})

import { SKIN_ITEMS, WORLD_EXCLUSIVES } from './shop.js';
import V4_COSMETICS from './cosmetics/v4.js'; // 4.0: catálogo nuevo (dueño: agente cosmetics)
import SaveManager, { COSMETIC_SLOTS, LEGACY_COSMETIC_SLOTS, ACCESSORY_SLOTS, ACCESSORY_SLOT_BY_ID } from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';

// 4.0 (docs/V4_SPEC.md §2): 9 ranuras. El antiguo 'accessory' se reparte en glasses / face / neck / back, de modo
// que un pájaro puede llevar a la vez gafas, bigote, bufanda y capa sin pisarse. 'accessory' sigue valiendo como
// ALIAS en bySlot / cosmeticsFor / equip / equippedFor (menús 3.0).
export const SLOTS = COSMETIC_SLOTS; // ['hat','glasses','face','neck','back','skin','trail','impact','aura']
export const LEGACY_SLOTS = LEGACY_COSMETIC_SLOTS; // ['hat','accessory','skin','trail','impact']
export { ACCESSORY_SLOTS };
/** Ranuras que se DIBUJAN sobre el pájaro, en orden de pintado (de atrás hacia delante) */
export const WEARABLE_SLOTS = ['back', 'neck', 'face', 'glasses', 'hat'];
/** ¿Es una pieza que se dibuja sobre el pájaro (sombrero, gafas, cara, cuello, espalda)? */
export const isWearable = (item) => !!item && WEARABLE_SLOTS.includes(item.slot);
/** Ranuras reales de un nombre de ranura ('accessory' → sus 4 sub-ranuras) */
export const slotsOf = (slot) => (slot === 'accessory' ? ACCESSORY_SLOTS : [slot]);

/** Información de cada ranura para menús (nombre en español, icono de categoría) */
export const SLOT_INFO = {
  hat: { label: 'Sombreros', single: 'Sombrero', icon: 'icon_cat_hat', color: 0xff8a3d },
  accessory: { label: 'Accesorios', single: 'Accesorio', icon: 'icon_cat_hat', color: 0x3ab0ff }, // alias 3.0
  glasses: { label: 'Gafas', single: 'Gafas', icon: 'icon_cat_acc', color: 0x3ab0ff, group: 'accessory' },
  face: { label: 'Cara', single: 'Cara', icon: 'icon_cat_acc', color: 0x26c6b0, group: 'accessory' },
  neck: { label: 'Cuello', single: 'Cuello', icon: 'icon_cat_acc', color: 0xffb300, group: 'accessory' },
  back: { label: 'Espalda', single: 'Espalda', icon: 'icon_cat_acc', color: 0x7e57c2, group: 'accessory' },
  aura: { label: 'Auras', single: 'Aura', icon: 'icon_cat_impact', color: 0xff8ad8 },
  skin: { label: 'Aspectos', single: 'Aspecto', icon: 'icon_cat_skin', color: 0x9c6ade },
  trail: { label: 'Estelas', single: 'Estela', icon: 'icon_cat_trail', color: 0x2ecc71 },
  impact: { label: 'Impactos', single: 'Impacto', icon: 'icon_cat_impact', color: 0xff5a5f },
};

/** Rarezas: color de marco, texto y orden (para ordenar y para los marcos de la Tienda/Colección) */
export const RARITIES = {
  common: { id: 'common', label: 'Común', color: 0x9aa5b1, dark: 0x5f6b77, glow: 0xdfe6ee, order: 0 },
  rare: { id: 'rare', label: 'Raro', color: 0x3a8ee6, dark: 0x1f5aa6, glow: 0x9fd0ff, order: 1 },
  epic: { id: 'epic', label: 'Épico', color: 0x9c4dff, dark: 0x5b1fb0, glow: 0xd6b8ff, order: 2 },
  legendary: { id: 'legendary', label: 'Legendario', color: 0xffb300, dark: 0xb36b00, glow: 0xfff1a8, order: 3 },
};

/** Tipos de origen exclusivo (los concede CosmeticsSystem al ganar; también se puede llamar a own(id)) */
export const EXCLUSIVE_SOURCES = {
  boss: 'Recompensa de jefe',
  world: 'Completar un mundo',
  collection: 'Recompensa de colección',
  achievement: 'Logro',
  chest: 'Cofre',
  exploration: 'Recompensa de exploración', // 3.0: los concede progression/Exploration.js (exclusive.req)
  endgame: 'Recompensa del endgame', // 4.0: segunda campaña, jefes, Torre, rangos… (los concede su dueño con own(id))
  rank: 'Recompensa de rango',
};

const P = (coins) => ({ coins });

// ---------------------------------------------------------------------------
// Sombreros (10) — texture = hat_<x> (arte de Higgsfield si está en el manifest; si no, dibujo por código)
// ---------------------------------------------------------------------------
const HATS = [
  { id: 'hat_crown', name: 'Corona real', rarity: 'legendary', price: P(1500), description: 'Oro brillante y joyas de verdad. ¡Solo para la realeza!', color: 0xffc93c },
  { id: 'hat_wizard', name: 'Sombrero de mago', rarity: 'epic', price: P(800), description: 'Lleno de estrellas y magia multiplicadora.', color: 0x6a3fd1 },
  { id: 'hat_knight', name: 'Casco de caballero', rarity: 'rare', price: P(450), description: 'Acero pulido con penacho rojo.', color: 0xb8c4d0 },
  { id: 'hat_santa', name: 'Gorro de Navidad', rarity: 'common', price: P(200), description: 'Rojo, blandito y con pompón.', color: 0xe53935 },
  { id: 'hat_pirate', name: 'Sombrero pirata', rarity: 'rare', price: P(400), description: '¡Al abordaje de las tablas!', color: 0x2b2d42 },
  { id: 'hat_space', name: 'Casco espacial', rarity: 'epic', price: null, exclusive: { source: 'world', world: 8, label: 'Completa la Galaxia Multiplicadora' }, description: 'Para volar entre planetas.', color: 0xe8f1ff },
  { id: 'hat_explorer', name: 'Sombrero de explorador', rarity: 'common', price: P(180), description: 'Listo para la aventura en la selva.', color: 0xc8a165 },
  { id: 'hat_bunny', name: 'Orejas de conejo', rarity: 'common', price: P(220), description: 'Orejas suaves que se mueven al volar.', color: 0xffffff },
  { id: 'hat_detective', name: 'Sombrero de detective', rarity: 'rare', price: P(380), description: 'Para resolver misterios de multiplicar.', color: 0x8d6e4c },
  { id: 'hat_viking', name: 'Casco vikingo', rarity: 'epic', price: P(750), description: 'Con cuernos enormes y mucho valor.', color: 0x9aa7b4 },
].map((h) => ({ ...h, slot: 'hat', texture: h.id }));

// ---------------------------------------------------------------------------
// Accesorios (10) — texture = acc_<x>
// ---------------------------------------------------------------------------
const ACCESSORIES = [
  { id: 'acc_sunglasses', name: 'Gafas de sol', rarity: 'common', price: P(150), description: 'Estilo total bajo el sol.', color: 0x2b2d42 },
  { id: 'acc_futureglasses', name: 'Gafas futuristas', rarity: 'rare', price: null, exclusive: { source: 'boss', bossType: 'robot', label: 'Vence al Robot Destructor' }, description: 'Visor de neón del futuro.', color: 0x00e5ff },
  { id: 'acc_monocle', name: 'Monóculo', rarity: 'rare', price: P(350), description: 'Muy elegante y muy listo.', color: 0xffc93c },
  { id: 'acc_backpack', name: 'Mochila', rarity: 'common', price: P(200), description: 'Para llevar lápices y meriendas.', color: 0x43a047 },
  { id: 'acc_wings', name: 'Alas especiales', rarity: 'legendary', price: null, exclusive: { source: 'boss', bossType: 'shadowKing', label: 'Vence al Rey de las Sombras' }, description: 'Alas de luz que brillan al volar.', color: 0xb3e5fc },
  { id: 'acc_cape', name: 'Capa de superhéroe', rarity: 'epic', price: P(850), description: 'Ondea al viento en cada lanzamiento.', color: 0xe53935 },
  { id: 'acc_scarf', name: 'Bufanda', rarity: 'common', price: P(160), description: 'Calentita y de rayas.', color: 0x3a8ee6 },
  { id: 'acc_necklace', name: 'Collar dorado', rarity: 'epic', price: null, exclusive: { source: 'achievement', stars: 100, label: 'Logro: consigue 100 estrellas' }, description: 'Una medalla de oro para campeones.', color: 0xffc93c },
  { id: 'acc_headphones', name: 'Auriculares', rarity: 'rare', price: P(380), description: '¡Música mientras vuelas!', color: 0xff5a8a },
  { id: 'acc_jetpack', name: 'Mochila propulsora', rarity: 'legendary', price: P(1800), description: 'Con llamas de verdad. ¡Despegue!', color: 0x9aa7b4 },
].map((a) => ({ ...a, slot: ACCESSORY_SLOT_BY_ID[a.id] || 'neck', group: 'accessory', texture: a.id }));

// ---------------------------------------------------------------------------
// Aspectos (11) — compuestos sobre la silueta de CUALQUIER pájaro (ui/cosmetics/skins.js) + aura en partida
// ---------------------------------------------------------------------------
const SKINS = [
  { id: 'skin_fire', name: 'Pájaro de fuego', rarity: 'epic', price: P(900), description: 'Plumas de llamas que nunca se apagan.', color: 0xff6d00, trail: 0xffab40 },
  { id: 'skin_ice', name: 'Pájaro de hielo', rarity: 'epic', price: P(900), description: 'Frío como un témpano y brillante.', color: 0x81d4fa, trail: 0xe1f5fe },
  { id: 'skin_electric', name: 'Pájaro eléctrico', rarity: 'epic', price: P(950), description: '¡Chispas y rayos por todas partes!', color: 0xffee58, trail: 0xfff59d },
  { id: 'skin_robot', name: 'Pájaro robótico', rarity: 'legendary', price: P(1600), description: 'Placas de metal y circuitos de luz.', color: 0x90a4ae, trail: 0x80deea },
  { id: 'skin_ghost', name: 'Pájaro fantasma', rarity: 'epic', price: null, exclusive: { source: 'boss', bossType: 'shadowLord', label: 'Vence al Señor de las Sombras' }, description: 'Casi transparente… ¡buuu!', color: 0xd1c4e9, trail: 0xede7f6 },
  { id: 'skin_lava', name: 'Pájaro de lava', rarity: 'epic', price: null, exclusive: { source: 'boss', bossType: 'lavaDragon', label: 'Vence al Dragón de Lava' }, description: 'Roca volcánica con grietas de magma.', color: 0xff3d00, trail: 0xff7043 },
  { id: 'skin_galaxy', name: 'Pájaro galáctico', rarity: 'legendary', price: null, exclusive: { source: 'boss', bossType: 'emperor', label: 'Vence al Emperador Galáctico' }, description: 'Lleva una galaxia entera dentro.', color: 0x5e35b1, trail: 0xb388ff },
  { id: 'skin_gold', name: 'Pájaro dorado', rarity: 'legendary', price: null, exclusive: { source: 'collection', bosses: 5, label: 'Colección: vence a 5 jefes distintos' }, description: 'Oro macizo y reluciente.', color: 0xffc93c, trail: 0xffe082 },
  { id: 'skin_crystal', name: 'Pájaro de cristal', rarity: 'legendary', price: P(2000), description: 'Tallado como una piedra preciosa.', color: 0x80deea, trail: 0xe0f7fa },
  { id: 'skin_ninja', name: 'Pájaro ninja', rarity: 'rare', price: P(600), description: 'Silencioso, rápido y con antifaz.', color: 0x37474f, trail: 0xb0bec5 },
  // INTEGRACIÓN 2.0: premio exclusivo del Gólem de Piedra (2-10)
  { id: 'skin_stone', name: 'Pájaro de piedra', rarity: 'epic', price: null, exclusive: { source: 'boss', bossType: 'golem', label: 'Vence al Gólem de Piedra' }, description: 'Duro como una roca, con musgo y runas.', color: 0x8d8d8d, trail: 0xbdbdbd },
].map((s) => ({ ...s, slot: 'skin', look: s.id.replace('skin_', '') }));

// ---------------------------------------------------------------------------
// Estelas de lanzamiento (10) — partículas reales durante el vuelo (ui/cosmetics/effects.js)
// ---------------------------------------------------------------------------
const TRAILS = [
  { id: 'trail_fire', name: 'Estela de fuego', rarity: 'rare', price: P(350), description: 'Deja un rastro de llamas.', color: 0xff6d00 },
  { id: 'trail_ice', name: 'Estela de hielo', rarity: 'rare', price: P(350), description: 'Copos de nieve detrás de ti.', color: 0x81d4fa },
  { id: 'trail_stars', name: 'Estela de estrellas', rarity: 'common', price: P(200), description: 'Estrellitas brillantes.', color: 0xffd54f },
  { id: 'trail_rainbow', name: 'Estela arcoíris', rarity: 'legendary', price: P(1400), description: '¡Todos los colores del cielo!', color: 0xff5a8a },
  { id: 'trail_electric', name: 'Estela eléctrica', rarity: 'epic', price: P(650), description: 'Chispas y rayos zigzagueantes.', color: 0xffee58 },
  { id: 'trail_hearts', name: 'Estela de corazones', rarity: 'common', price: P(180), description: 'Corazones para todos.', color: 0xff5a8a },
  { id: 'trail_bubbles', name: 'Estela de burbujas', rarity: 'common', price: P(160), description: 'Pompas de jabón flotando.', color: 0x80d8ff },
  { id: 'trail_meteors', name: 'Estela de meteoritos', rarity: 'epic', price: null, exclusive: { source: 'world', world: 7, label: 'Completa El Reino de las Sombras' }, description: 'Rocas ardientes del espacio.', color: 0xff7043 },
  { id: 'trail_confetti', name: 'Estela de confeti', rarity: 'rare', price: P(300), description: '¡Fiesta en el aire!', color: 0x7c4dff },
  // INTEGRACIÓN 2.0: premio exclusivo del Rey de los Enemigos (4-10)
  { id: 'trail_royal', name: 'Estela real', rarity: 'epic', price: null, exclusive: { source: 'boss', bossType: 'king', label: 'Vence al Rey de los Enemigos' }, description: 'Coronas y destellos dorados dignos de un rey.', color: 0xffc107 },
].map((t) => ({ ...t, slot: 'trail', fx: t.id.replace('trail_', '') }));

// ---------------------------------------------------------------------------
// Efectos de impacto (7) — en el PRIMER choque fuerte del pájaro
// ---------------------------------------------------------------------------
const IMPACTS = [
  { id: 'impact_colors', name: 'Explosión de colores', rarity: 'common', price: P(220), description: 'Una explosión de pintura.', color: 0xff5a8a },
  { id: 'impact_starfall', name: 'Lluvia de estrellas', rarity: 'rare', price: P(400), description: 'Estrellas que caen del cielo.', color: 0xffd54f },
  { id: 'impact_smoke', name: 'Humo mágico', rarity: 'rare', price: P(380), description: 'Nube mágica de color violeta.', color: 0xb388ff },
  { id: 'impact_lightning', name: 'Rayos eléctricos', rarity: 'epic', price: P(700), description: '¡Zas! Rayos por todos lados.', color: 0xffee58 },
  { id: 'impact_crystals', name: 'Cristales', rarity: 'epic', price: null, exclusive: { source: 'boss', bossType: 'iceQueen', label: 'Vence a la Reina de Hielo' }, description: 'Cristales que saltan y brillan.', color: 0x80deea },
  { id: 'impact_confetti', name: 'Confeti', rarity: 'common', price: P(200), description: '¡Celebra cada golpe!', color: 0x7c4dff },
  { id: 'impact_energy', name: 'Ondas de energía', rarity: 'legendary', price: P(1500), description: 'Ondas de poder que lo sacuden todo.', color: 0x00e5ff },
].map((t) => ({ ...t, slot: 'impact', fx: t.id.replace('impact_', '') }));

/** Aspectos v1 como cosméticos de la ranura 'skin' (mismo id, mismos datos de dibujo) */
export const LEGACY_SKINS = SKIN_ITEMS.map((s) => ({ ...s, slot: 'skin', legacy: true, rarity: s.rarity || (s.price && s.price.gems ? 'rare' : 'common') }));

// ---------------------------------------------------------------------------
// 3.0 — COSMÉTICOS SECRETOS DE EXPLORACIÓN (6). No se venden: se ganan explorando.
// exclusive: {source:'exploration', req:{kind, n|id}, label}; los concede progression/Exploration.sync()
// (insignias, fragmentos del artefacto, cofres, reliquias…). Efectos reales en ui/cosmetics/effects.js
// (aurora, embers, treasure, runes); sombrero y medallón dibujados en core/procedural/v3pickups.js.
// `launch: true` = además de la estela, un estallido propio en el momento del lanzamiento.
// ---------------------------------------------------------------------------
const X = (req, label) => ({ source: 'exploration', req, label });
const EXPLORATION_COSMETICS = [
  { id: 'hat_miner', slot: 'hat', texture: 'hat_miner', name: 'Casco de espeleólogo', rarity: 'rare', exclusive: X({ kind: 'badge', id: 'explorer_bronze' }, 'Insignia «Explorador de bronce»'), description: 'Con linterna, para no perderse en las cuevas secretas.', color: 0xffb300 },
  { id: 'impact_runes', slot: 'impact', fx: 'runes', name: 'Runas antiguas', rarity: 'rare', exclusive: X({ kind: 'relics', n: 3 }, 'Encuentra 3 reliquias'), description: 'Runas brillantes que flotan al chocar.', color: 0x26c6b0 },
  { id: 'impact_treasure', slot: 'impact', fx: 'treasure', name: 'Lluvia de tesoros', rarity: 'epic', exclusive: X({ kind: 'chests', n: 5 }, 'Abre 5 cofres en los niveles'), description: '¡Monedas y gemas saltan con cada golpe!', color: 0xffc93c },
  { id: 'trail_embers', slot: 'trail', fx: 'embers', launch: true, name: 'Brasas del fénix', rarity: 'epic', exclusive: X({ kind: 'fragments', n: 4 }, 'Reúne 4 fragmentos del artefacto'), description: 'Brasas de todos los colores que suben al cielo.', color: 0xff7043 },
  { id: 'trail_aurora', slot: 'trail', fx: 'aurora', launch: true, name: 'Estela de aurora', rarity: 'legendary', exclusive: X({ kind: 'badge', id: 'explorer_gold' }, 'Insignia «Explorador de oro»'), description: 'Una aurora boreal que ondea detrás de ti. Solo para grandes exploradores.', color: 0x69f0ae },
  { id: 'acc_medallion', slot: 'neck', group: 'accessory', texture: 'acc_medallion', name: 'Medallón del Fénix', rarity: 'legendary', exclusive: X({ kind: 'fragments', n: 8 }, 'Completa el Sello del Fénix'), description: 'El sello completo, colgado al cuello.', color: 0x26c6b0 },
];

/** Ids de los cosméticos secretos de exploración (3.0) */
export const EXPLORATION_COSMETIC_IDS = EXPLORATION_COSMETICS.map((c) => c.id);

export const NEW_COSMETICS = [...HATS, ...ACCESSORIES, ...SKINS, ...TRAILS, ...IMPACTS, ...EXPLORATION_COSMETICS, ...V4_COSMETICS.filter((c) => c && c.id && COSMETIC_SLOTS.includes(c.slot))].map((c) => ({
  birdId: null,
  exclusive: null,
  ...c,
  type: 'cosmetic',
}));

export const COSMETICS = [...LEGACY_SKINS, ...NEW_COSMETICS];

const BY_ID = new Map(COSMETICS.map((c) => [c.id, c]));

export function getCosmetic(id) {
  return BY_ID.get(id) || null;
}

/** Items de una ranura (por defecto solo los nuevos de la 2.0; legacy=true incluye los aspectos v1) */
// ---- 4.0 (auditoría): SIN SPOILERS del endgame para quien aún no lo ha abierto -------------------------------
const ENDGAME_WORLD_IDS = new Set([9, 10, 11, 12].flatMap((w) => WORLD_EXCLUSIVES[w] || []));
/** Texto neutro para lo que todavía es un secreto */
export const MYSTERY_TEXT = 'Un misterio te espera al final de tu aventura…';
const endgameOpen = () => !!((SaveManager.get().endgame || {}).unlocked);
/**
 * ¿Este cosmético delataría la segunda campaña (jefes, mundos 9-12, rangos, Torre…) a un jugador que aún no ha
 * abierto el Endgame? Lo que ya se tiene nunca es secreto. Tienda, Vestidor y Diario no los listan; el Álbum los
 * enseña como «???».
 */
export function isEndgameSecret(item) {
  if (!item || endgameOpen() || isOwned(item.id)) return false;
  const src = item.exclusive && item.exclusive.source;
  return src === 'endgame' || src === 'rank' || ENDGAME_WORLD_IDS.has(item.id);
}

export function bySlot(slot, { legacy = false, secrets = false } = {}) {
  const real = slotsOf(slot);
  return COSMETICS.filter((c) => real.includes(c.slot) && (legacy || !c.legacy) && (secrets || !isEndgameSecret(c)));
}

export function cosmeticsFor(birdId, slot = null, { secrets = false } = {}) {
  const real = slot ? slotsOf(slot) : null;
  return COSMETICS.filter((c) => (!c.birdId || c.birdId === birdId) && (!real || real.includes(c.slot)) && (secrets || !isEndgameSecret(c)));
}

/**
 * 4.0: registra cosméticos nuevos en caliente (los catálogos data/cosmetics/v4*.js lo llaman al cargarse).
 * Cada item: {id, slot (una de SLOTS), name, description, rarity, price|exclusive, texture?, fx?, color…}.
 * Devuelve los items normalizados. Un id repetido se ignora (no se puede redefinir un cosmético publicado).
 */
export function registerCosmetics(list = []) {
  const out = [];
  for (const raw of list) {
    if (!raw || !raw.id || BY_ID.has(raw.id) || !SLOTS.includes(raw.slot)) continue;
    const item = { birdId: null, exclusive: null, ...raw, type: 'cosmetic' };
    if (ACCESSORY_SLOTS.includes(item.slot) && !item.group) item.group = 'accessory';
    NEW_COSMETICS.push(item);
    COSMETICS.push(item);
    BY_ID.set(item.id, item);
    out.push(item);
  }
  return out;
}

/** Clave de la imagen de un item: item.texture si existe; si no, cos_<id> (regla §9.1) */
export function textureKeyFor(item) {
  if (!item) return null;
  return item.texture || `cos_${item.id}`;
}

export function rarityOf(item) {
  return RARITIES[(item && item.rarity) || 'common'] || RARITIES.common;
}

/** Texto del origen exclusivo ('Vence al Rey de las Sombras') o null */
export function exclusiveLabel(item) {
  return item && item.exclusive ? item.exclusive.label || EXCLUSIVE_SOURCES[item.exclusive.source] || 'Exclusivo' : null;
}

export function priceOf(item) {
  return item && item.price ? item.price : null;
}

/** 4.0: ¿es un cosmético del catálogo 4.0? (hat4_, acc4_, skin4_, trail4_, impact4_, aura4_, ex4_) */
export const isV4Cosmetic = (item) => !!item && /^(hat4|acc4|skin4|trail4|impact4|aura4|ex4)_/.test(item.id);

/**
 * 4.0: cómo se consigue un cosmético que aún no se tiene (vestidor, álbum, tienda):
 * {kind: 'shop', coins, text} | {kind: 'exclusive', source, text} | {kind: 'owned', text}
 */
export function howToGet(item) {
  if (!item) return null;
  if (isOwned(item.id)) return { kind: 'owned', text: 'Ya es tuyo.' };
  if (item.price && item.price.coins) return { kind: 'shop', coins: item.price.coins, text: `Se compra en la Tienda por ${item.price.coins} monedas.` };
  if (item.price && item.price.gems) return { kind: 'shop', gems: item.price.gems, text: `Se compra en la Tienda por ${item.price.gems} gemas.` };
  const ex = item.exclusive || {};
  return { kind: 'exclusive', source: ex.source || '', text: `${exclusiveLabel(item) || 'Recompensa especial'}.` };
}

// ---------------------------------------------------------------------------
// Ayudas de guardado (SaveManager v2: save.cosmetics.owned / equipped[bird][slot])
// ---------------------------------------------------------------------------
function cosSave(s) {
  if (!s.cosmetics || typeof s.cosmetics !== 'object') s.cosmetics = { owned: [], equipped: {} };
  if (!Array.isArray(s.cosmetics.owned)) s.cosmetics.owned = [];
  if (!s.cosmetics.equipped || typeof s.cosmetics.equipped !== 'object') s.cosmetics.equipped = {};
  return s.cosmetics;
}

/** ¿Tiene el jugador este cosmético? (los aspectos v1 también cuentan si están en skins.owned) */
export function isOwned(id) {
  if (!id || id === 'default') return true;
  const s = SaveManager.get();
  const c = s.cosmetics || {};
  if (Array.isArray(c.owned) && c.owned.includes(id)) return true;
  const item = getCosmetic(id);
  return !!(item && item.legacy && s.skins && Array.isArray(s.skins.owned) && s.skins.owned.includes(id));
}

/** Concede un cosmético. Devuelve true si es NUEVO. Emite 'cosmetic:owned' {id}. */
export function own(id) {
  const item = getCosmetic(id);
  if (!item || isOwned(id)) return false;
  SaveManager.update((s) => {
    const c = cosSave(s);
    if (!c.owned.includes(id)) c.owned.push(id);
    // los aspectos v1 también en skins.owned (el código v1 lo lee)
    if (item.legacy) {
      s.skins = s.skins || { owned: [] };
      if (!s.skins.owned.includes(id)) s.skins.owned.push(id);
    }
  });
  EventBus.emit('cosmetic:owned', { id, item });
  return true;
}

/**
 * Equipa (o quita con itemId null) un cosmético en la ranura de un pájaro.
 * No comprueba la propiedad (la Tienda/Colección deben usar isOwned antes); sí la ranura y el pájaro.
 * Mantiene birds.selectedSkin sincronizado para el código v1.
 */
export function equip(birdId, slot, itemId) {
  if ((!SLOTS.includes(slot) && slot !== 'accessory') || !birdId) return false;
  const item = itemId ? getCosmetic(itemId) : null;
  if (itemId && (!item || !slotsOf(slot).includes(item.slot) || (item.birdId && item.birdId !== birdId))) return false;
  // alias 3.0: equip(b, 'accessory', id) usa la sub-ranura del item; equip(b, 'accessory', null) vacía las cuatro
  const targets = item ? [item.slot] : slotsOf(slot);
  SaveManager.update((s) => {
    const c = cosSave(s);
    const cur = { ...(c.equipped[birdId] || {}) };
    for (const t of targets) cur[t] = itemId || null;
    delete cur.accessory;
    c.equipped[birdId] = cur;
    // compatibilidad v1: la ranura 'skin' se refleja en birds.selectedSkin (solo ids v1; si no, 'default')
    if (slot === 'skin') {
      s.birds = s.birds || {};
      s.birds.selectedSkin = s.birds.selectedSkin || {};
      s.birds.selectedSkin[birdId] = itemId && item && item.legacy ? itemId : 'default';
    }
  });
  EventBus.emit('cosmetic:equipped', { birdId, slot: item ? item.slot : slot, itemId: itemId || null });
  if (slot === 'skin') EventBus.emit('skin:changed', { birdId, skinId: itemId || 'default' });
  return true;
}

/**
 * Lo que lleva puesto un pájaro: {hat, accessory, skin, trail, impact} (ids o null).
 * Aspecto: la fuente principal es cosmetics.equipped; si el código v1 (Tienda/Colección antiguas)
 * cambió birds.selectedSkin después, manda ese valor (así ambos caminos funcionan).
 */
export function equippedFor(birdId) {
  const s = SaveManager.get();
  const e = ((s.cosmetics || {}).equipped || {})[birdId] || {};
  const out = {};
  for (const slot of SLOTS) out[slot] = e[slot] && getCosmetic(e[slot]) ? e[slot] : null;
  const sel = ((s.birds || {}).selectedSkin || {})[birdId];
  const eItem = out.skin ? getCosmetic(out.skin) : null;
  if (eItem && !eItem.legacy) {
    // aspecto 2.0 equipado: selectedSkin vale 'default'; si v1 puso uno antiguo después, gana ese
    if (sel && sel !== 'default' && getCosmetic(sel)) out.skin = sel;
  } else if (sel && sel !== 'default' && getCosmetic(sel)) out.skin = sel;
  else if (eItem && eItem.legacy && (!sel || sel === 'default') && sel !== undefined) out.skin = null;
  // alias 3.0 (NO enumerable: no aparece al recorrer las ranuras ni al guardar un conjunto)
  Object.defineProperty(out, 'accessory', { value: ACCESSORY_SLOTS.map((k) => out[k]).find(Boolean) || null, enumerable: false });
  return out;
}

/** Equipa un conjunto completo {ranura: id|null} en un pájaro (vestidor / loadouts). Ignora lo que no se posea. */
export function equipSet(birdId, slots = {}) {
  let n = 0;
  for (const slot of SLOTS) {
    if (!(slot in slots)) continue;
    const id = slots[slot] || null;
    if (id && !isOwned(id)) continue;
    if (equip(birdId, slot, id)) n++;
  }
  return n;
}

/** Elige un cosmético al azar (para cofres): solo comprables, hasta maxRarity, opcionalmente no poseídos */
export function randomCosmetic({ maxRarity = 'epic', minRarity = 'common', rng = Math.random, notOwned = true, slots = SLOTS, chest = false, exclude = null } = {}) {
  const max = (RARITIES[maxRarity] || RARITIES.epic).order;
  const min = (RARITIES[minRarity] || RARITIES.common).order;
  // comprables + (chest:true) los exclusivos de cofre (exclusive.source === 'chest')
  const pool = NEW_COSMETICS.filter((c) => (c.price || (chest && c.exclusive && c.exclusive.source === 'chest')) && slots.includes(c.slot) && rarityOf(c).order <= max && rarityOf(c).order >= min && (!notOwned || !isOwned(c.id)) && !(exclude && exclude(c)));
  if (!pool.length) return null;
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

export default COSMETICS;
