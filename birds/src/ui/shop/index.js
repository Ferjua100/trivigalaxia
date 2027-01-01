// Componentes de la Tienda / Álbum 2.0 (dueño: agente shop-collection).
//  ScrollList   lista con desplazamiento recortado (arrastre, inercia, rueda)
//  ItemCard     tarjeta con marco de rareza, brillo legendario, insignias y candado
//  ItemVisual   miniaturas de cualquier artículo (cosméticos, pájaros, potenciadores, cofres)
//  RewardModal  ventana de premio con confeti (cosméticos, gemas, monedas, secretos, pájaros)
//  Celebration  confeti, rayos y destellos
//  art          dibujos procedurales de respaldo (secret_*, icon_offer, icon_secret, icon_cat_*…)
export { default as ScrollList } from './ScrollList.js';
export { default as ItemCard } from './ItemCard.js';
export { makeItemThumb, fitTo } from './ItemVisual.js';
export { default as RewardModal } from './RewardModal.js';
export { default as Celebration } from './Celebration.js';
export { ensureArt, ART_KEYS } from './art.js';
