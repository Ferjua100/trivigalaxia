// Catálogo de la Tienda.
//  type 'bird'    → desbloquea un pájaro. `price` (monedas) y/o `altPrice` (gemas) — camino alternativo
//                   a conseguirlo jugando (coherente con data/birds.js: Áureo llega gratis en el mundo 6 o se compra
//                   antes por 500 monedas / 80 gemas; Trío, Bum y Giro se ganan llegando a su mundo, o antes con gemas).
//  type 'skin'    → aspecto visual de un pájaro: tint (multiplica el color del sprite), overlay
//                   (accesorio dibujado por código: 'crown' | 'scarf' | 'hat' | 'glasses' | 'bow' | 'cap'),
//                   overlayColor, trail (color de la estela), filter (filtro CSS de canvas para recolorear
//                   el sprite de verdad: SkinRenderer crea una textura nueva; tint queda como respaldo). Lo usan ShopScene, CollectionScene y SkinRenderer.
//  type 'powerup' → objeto consumible guardado en save.inventory[id] (cantidad)
//  type 'chest'   → compra un cofre (queda pendiente de abrir)
// price/altPrice: {coins} o {gems}

export const BIRD_ITEMS = [
  { id: 'bird_blue', type: 'bird', birdId: 'blue', name: 'Trío', price: null, altPrice: { gems: 30 } },
  { id: 'bird_black', type: 'bird', birdId: 'black', name: 'Bum', price: null, altPrice: { gems: 45 } },
  { id: 'bird_green', type: 'bird', birdId: 'green', name: 'Giro', price: null, altPrice: { gems: 60 } },
  { id: 'bird_gold', type: 'bird', birdId: 'gold', name: 'Áureo', price: { coins: 500 }, altPrice: { gems: 80 } },
  // EXPANSIÓN 2.0: los 5 pájaros nuevos se ganan al COMPLETAR un mundo (data/birds.js unlock.worldComplete)
  // o antes con gemas (mismo precio que unlock.gems de data/birds.js). Progression.buy los trata igual.
  { id: 'bird_ice', type: 'bird', birdId: 'ice', name: 'Escarcha', price: null, altPrice: { gems: 40 }, rarity: 'epic' },
  { id: 'bird_electric', type: 'bird', birdId: 'electric', name: 'Chispa', price: null, altPrice: { gems: 50 }, rarity: 'epic' },
  { id: 'bird_ninja', type: 'bird', birdId: 'ninja', name: 'Sombra', price: null, altPrice: { gems: 60 }, rarity: 'epic' },
  { id: 'bird_gravity', type: 'bird', birdId: 'gravity', name: 'Órbita', price: null, altPrice: { gems: 70 }, rarity: 'legendary' },
  { id: 'bird_meteor', type: 'bird', birdId: 'meteor', name: 'Cometa', price: null, altPrice: { gems: 80 }, rarity: 'legendary' },
];

/** Aspectos: 3 por pájaro (color, accesorio y uno especial de gemas) */
export const SKIN_ITEMS = [
  // Rojo
  { id: 'red_sunset', birdId: 'red', name: 'Atardecer', tint: 0xffb070, filter: 'hue-rotate(28deg) saturate(1.2)', overlay: null, trail: 0xffcc80, price: { coins: 80 } },
  { id: 'red_scarf', birdId: 'red', name: 'Bufanda', tint: null, overlay: 'scarf', overlayColor: 0x3a8ee6, trail: 0x90caf9, price: { coins: 120 } },
  { id: 'red_crown', birdId: 'red', name: 'Rey Rojo', tint: null, overlay: 'crown', overlayColor: 0xffc93c, trail: 0xffe082, price: { gems: 15 } },
  // Rayo
  { id: 'yellow_lime', birdId: 'yellow', name: 'Lima', tint: 0xc8ff90, filter: 'hue-rotate(55deg) saturate(1.1)', overlay: null, trail: 0xccff90, price: { coins: 80 } },
  { id: 'yellow_glasses', birdId: 'yellow', name: 'Gafas de sol', tint: null, overlay: 'glasses', overlayColor: 0x2b2d42, trail: 0xfff59d, price: { coins: 120 } },
  { id: 'yellow_cap', birdId: 'yellow', name: 'Gorra veloz', tint: null, overlay: 'cap', overlayColor: 0xff5a5f, trail: 0xff8a80, price: { gems: 12 } },
  // Trío
  { id: 'blue_ice', birdId: 'blue', name: 'Hielo', tint: 0xb0f0ff, filter: 'hue-rotate(-25deg) brightness(1.25) saturate(0.8)', overlay: null, trail: 0xe0f7fa, price: { coins: 80 } },
  { id: 'blue_bow', birdId: 'blue', name: 'Lazo', tint: null, overlay: 'bow', overlayColor: 0xff6fa8, trail: 0xf8bbd0, price: { coins: 120 } },
  { id: 'blue_crown', birdId: 'blue', name: 'Príncipe Azul', tint: null, overlay: 'crown', overlayColor: 0xffc93c, trail: 0xffe082, price: { gems: 15 } },
  // Bum
  { id: 'black_lava', birdId: 'black', name: 'Lava', tint: 0xff9a70, filter: 'sepia(1) saturate(4) hue-rotate(-25deg) brightness(1.3)', overlay: null, trail: 0xff7043, price: { coins: 90 } },
  { id: 'black_hat', birdId: 'black', name: 'Sombrero de copa', tint: null, overlay: 'hat', overlayColor: 0x2b2d42, trail: 0xb0bec5, price: { coins: 140 } },
  { id: 'black_scarf', birdId: 'black', name: 'Bufanda de fuego', tint: null, overlay: 'scarf', overlayColor: 0xff8a00, trail: 0xffab40, price: { gems: 15 } },
  // Giro
  { id: 'green_mint', birdId: 'green', name: 'Menta', tint: 0xb0ffd8, filter: 'hue-rotate(55deg) brightness(1.1)', overlay: null, trail: 0xb9f6ca, price: { coins: 90 } },
  { id: 'green_cap', birdId: 'green', name: 'Gorra', tint: null, overlay: 'cap', overlayColor: 0x3a8ee6, trail: 0x90caf9, price: { coins: 140 } },
  { id: 'green_glasses', birdId: 'green', name: 'Gafas', tint: null, overlay: 'glasses', overlayColor: 0x7e57c2, trail: 0xd1c4e9, price: { gems: 15 } },
  // Áureo
  { id: 'gold_rose', birdId: 'gold', name: 'Oro rosa', tint: 0xffb8c8, filter: 'hue-rotate(-45deg) saturate(0.9)', overlay: null, trail: 0xf8bbd0, price: { coins: 150 } },
  { id: 'gold_crown', birdId: 'gold', name: 'Corona legendaria', tint: null, overlay: 'crown', overlayColor: 0xff5a5f, trail: 0xffffff, price: { gems: 25 } },
  { id: 'gold_hat', birdId: 'gold', name: 'Gran sombrero', tint: null, overlay: 'hat', overlayColor: 0x7e57c2, trail: 0xce93d8, price: { coins: 200 } },
].map((s) => ({ type: 'skin', ...s }));

export const POWERUP_ITEMS = [
  { id: 'hint', type: 'powerup', name: 'Pista', description: 'Quita 2 respuestas incorrectas en la próxima pregunta.', icon: 'icon_bolt', price: { coins: 40 } },
  { id: 'extraBird', type: 'powerup', name: 'Pájaro extra', description: 'Tendrás un pájaro más en el próximo nivel.', icon: 'icon_heart', price: { coins: 80 } },
  { id: 'shield', type: 'powerup', name: 'Escudo de racha', description: 'Un fallo no rompe tu racha de aciertos.', icon: 'icon_medal', price: { coins: 60 } },
  { id: 'doubleCoins', type: 'powerup', name: 'Monedas x2', description: 'Ganas el doble de monedas al superar el próximo nivel.', icon: 'icon_coin', price: { gems: 5 } },
];

// 4.0 (chests-shop): la Tienda vende madera y plata con monedas y oro con gemas; épico y legendario solo se ganan
// jugando o se cambian por fragmentos en el Mercado legendario (LEGEND_MARKET). Nunca dinero real.
export const CHEST_ITEMS = [
  { id: 'buy_chest_wood', type: 'chest', chest: 'wood', name: 'Cofre de madera', description: 'Monedas y, a veces, gemas, un potenciador o un cosmético común.', price: { coins: 150 } },
  { id: 'buy_chest_silver', type: 'chest', chest: 'silver', name: 'Cofre de plata', description: 'Más monedas y muchas veces un cosmético. ¡Puede salir uno raro!', price: { coins: 400 } },
  { id: 'buy_chest_gold', type: 'chest', chest: 'gold', name: 'Cofre de oro', description: 'Siempre trae un cosmético, además de monedas, gemas y fragmentos.', price: { gems: 20 } },
];

/**
 * 4.0 — OBJETOS EXCLUSIVOS DE CADA MUNDO: cosméticos que la Tienda solo vende cuando has COMPLETADO ese mundo
 * (jefe final vencido). Son cosméticos del catálogo 4.0 (data/cosmetics/v4.js); aquí solo se decide su cerradura.
 * progression/ShopOffers.worldLockOf(id) → mundo | null.  También pueden salir en los cofres.
 */
export const WORLD_EXCLUSIVES = {
  1: ['hat4_mushroom', 'trail4_bubble'],
  2: ['skin4_pharaoh', 'hat4_explorer'],
  3: ['trail4_crystal', 'impact4_ice'],
  4: ['skin4_knight', 'acc4_royalcape'],
  5: ['impact4_firewave', 'trail4_blueflame'],
  6: ['hat4_pirate', 'impact4_coins'],
  7: ['skin4_vampire', 'skin4_ghost'],
  8: ['skin4_astronaut', 'hat4_astro'],
  9: ['hat4_crystal', 'impact4_crystal'],
  10: ['hat4_dragon', 'skin4_dragon', 'acc4_firescarf'],
  11: ['impact4_portal', 'hat4_darkwizard', 'trail4_purpleflame'],
  12: ['hat4_galactic', 'skin4_cosmic', 'trail4_cosmic'],
};

/**
 * 4.0 — MERCADO LEGENDARIO. Se abre al desbloquear el endgame. Su moneda son los FRAGMENTOS DE COLECCIÓN
 * (save.chests.fragments), que solo salen de los cofres: nunca se compran.
 *  fixed: artículos permanentes · rotation: cada semana (semilla = nº de semana) `n` cosméticos legendarios/épicos
 *  del catálogo de la Tienda a precio de fragmentos (se prefieren los que aún no tienes).
 */
export const LEGEND_MARKET = {
  fixed: [
    { id: 'lm_darkphoenix', type: 'market', cosmetic: 'skin4_darkphoenix', price: { fragments: 120 } },
    { id: 'lm_chest_epic', type: 'market', chest: 'epic', name: 'Cofre épico', description: 'Dos cosméticos, y uno es épico seguro.', price: { fragments: 25 } },
    { id: 'lm_chest_legend', type: 'market', chest: 'legend', name: 'Cofre legendario', description: 'Dos cosméticos, y uno es legendario seguro.', price: { fragments: 60 } },
  ],
  rotation: { n: 4, legendary: 2, prices: { epic: 35, legendary: 70 } },
};

/**
 * EXPANSIÓN 2.0 — categorías de la Tienda rediseñada (raíl izquierdo de ShopScene).
 *  kind 'featured' → ofertas del día (progression/ShopOffers.js)
 *  kind 'cosmetic' → cosméticos de data/cosmetics.js de esa ranura (slot)
 *  kind 'birds' | 'powerups' | 'chests' → artículos v1 de este archivo (se compran con Progression.buy)
 * Solo monedas y gemas del juego: NUNCA dinero real.
 */
// 4.0 (chests-shop): `types` = filtro de TIPO dentro de la categoría (sub-ranuras). Estelas, impactos y auras van
// juntos en «Efectos»; 'worlds' = exclusivos de cada mundo; 'market' = Mercado legendario (fragmentos).
export const SHOP_CATEGORIES = [
  { id: 'featured', label: 'Destacados', sub: 'Ofertas del día', kind: 'featured', icon: 'icon_offer', color: 0xff5a5f },
  { id: 'hat', label: 'Sombreros', kind: 'cosmetic', slot: 'hat', icon: 'icon_cat_hat', color: 0xff8a3d },
  {
    id: 'accessory', label: 'Accesorios', kind: 'cosmetic', slot: 'accessory', icon: 'icon_cat_acc', color: 0x3ab0ff,
    types: [{ id: 'glasses', label: 'Gafas' }, { id: 'face', label: 'Cara' }, { id: 'neck', label: 'Cuello' }, { id: 'back', label: 'Espalda' }],
  },
  { id: 'skin', label: 'Aspectos', kind: 'cosmetic', slot: 'skin', icon: 'icon_cat_skin', color: 0x9c6ade },
  {
    id: 'effects', label: 'Efectos', kind: 'cosmetic', slots: ['trail', 'impact', 'aura'], icon: 'icon_cat_trail', color: 0x2ecc71,
    types: [{ id: 'trail', label: 'Estelas' }, { id: 'impact', label: 'Impactos' }, { id: 'aura', label: 'Auras' }],
  },
  { id: 'worlds', label: 'Mundos', sub: 'Exclusivos de cada mundo', kind: 'worlds', icon: 'icon_shop_world', color: 0x2e9e6a },
  { id: 'market', label: 'Mercado', sub: 'Mercado legendario', kind: 'market', icon: 'icon_fragment4', color: 0xb4571f },
  { id: 'birds', label: 'Pájaros', kind: 'birds', icon: 'icon_cat_bird', color: 0xff8a00 },
  { id: 'powerups', label: 'Potenciadores', kind: 'powerups', icon: 'icon_bolt', color: 0x3a8ee6 },
  { id: 'chests', label: 'Cofres', kind: 'chests', icon: 'icon_chest', color: 0x26c6b0 },
];

/** Ids de pestaña de 2.0/3.0 que ahora viven dentro de otra categoría: {id antiguo: [categoría, tipo]} */
export const SHOP_TAB_ALIASES = { trail: ['effects', 'trail'], impact: ['effects', 'impact'], aura: ['effects', 'aura'], glasses: ['accessory', 'glasses'], face: ['accessory', 'face'], neck: ['accessory', 'neck'], back: ['accessory', 'back'], legendary: ['market', null], exclusive: ['worlds', null] };

export function getShopCategory(id) {
  const alias = SHOP_TAB_ALIASES[id];
  return SHOP_CATEGORIES.find((c) => c.id === (alias ? alias[0] : id)) || SHOP_CATEGORIES[0];
}

export const SHOP_ITEMS = [...BIRD_ITEMS, ...SKIN_ITEMS, ...POWERUP_ITEMS, ...CHEST_ITEMS];
export const getMarketItem = (id) => LEGEND_MARKET.fixed.find((m) => m.id === id) || null;

export function getShopItem(id) {
  return SHOP_ITEMS.find((it) => it.id === id) || null;
}

export function getSkin(id) {
  return SKIN_ITEMS.find((s) => s.id === id) || null;
}

export function skinsForBird(birdId) {
  return SKIN_ITEMS.filter((s) => s.birdId === birdId);
}

export default SHOP_ITEMS;
