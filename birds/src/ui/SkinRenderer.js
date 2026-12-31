// Aspectos (skins) de los pájaros — puerta de compatibilidad v1 (dueño: agente cosmetics).
// En la 2.0 todo el dibujo de cosméticos vive en ui/CosmeticRenderer.js; este módulo conserva la API v1:
//
//  makeBirdPreview(scene, x, y, birdId, skinId, size) → Container con pájaro + accesorio (aspecto v1 o 2.0)
//  drawAccessory(g, overlay, r, color)                → accesorio v1 en un Graphics centrado en el pájaro
//  attachSkin(scene, sprite, birdId, radius)          → Bird lo llama: aplica TODO lo equipado (aspecto,
//                                                       sombrero, accesorio y aura) y lo hace seguir al sprite.
//                                                       Devuelve el handle de CosmeticRenderer (con .trail) o null.
//  equippedSkin(birdId)                               → aspecto v1 equipado (objeto de data/shop.js) o null
//  skinTexture / applySkinColor                        → recoloreado v1

import { getBird } from '../data/birds.js';
import { getSkin } from '../data/shop.js';
import { getCosmetic } from '../data/cosmetics.js';
import SaveManager from '../core/SaveManager.js';
import { drawAccessory, skinTexture, applySkinColor } from './cosmetics/legacy.js';
import { renderCosmetics, makeCosmeticPreview } from './CosmeticRenderer.js';

export { drawAccessory, skinTexture, applySkinColor };

/** Contenedor con el pájaro (recoloreado) y su accesorio, de `size` px de ancho aprox. */
export function makeBirdPreview(scene, x, y, birdId, skinId, size = 120) {
  // aspectos 2.0 (skin_fire…): vista previa completa con aura
  const cos = skinId && skinId !== 'default' ? getCosmetic(skinId) : null;
  if (cos && !cos.legacy && cos.slot === 'skin') return makeCosmeticPreview(scene, x, y, birdId, { skin: skinId }, size);
  const bird = getBird(birdId);
  const skin = skinId && skinId !== 'default' ? getSkin(skinId) : null;
  const c = scene.add.container(x, y);
  const img = scene.add.image(0, 0, bird.texture);
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  applySkinColor(scene, img, bird.texture, skin);
  c.add(img);
  c.bird = img;
  if (skin && skin.overlay) {
    const g = scene.add.graphics();
    drawAccessory(g, skin.overlay, size * 0.42, skin.overlayColor);
    c.add(g);
    c.acc = g;
  }
  return c;
}

/** Aspecto v1 equipado de un pájaro (o null) */
export function equippedSkin(birdId) {
  const sel = ((SaveManager.get().birds || {}).selectedSkin || {})[birdId];
  return sel && sel !== 'default' ? getSkin(sel) : null;
}

/**
 * Integración con GameScene/Bird (y vistas grandes de la Colección): viste el sprite con todos los
 * cosméticos equipados (save.cosmetics.equipped + aspectos v1) y los hace seguir al sprite
 * (posición, giro, escala, visibilidad) hasta que se destruye.
 * @returns {object|null} handle de CosmeticRenderer (handle.trail = color de estela) o null si no lleva nada
 */
export function attachSkin(scene, sprite, birdId, radius) {
  return renderCosmetics(scene, sprite, birdId, radius);
}

export default { drawAccessory, makeBirdPreview, attachSkin, equippedSkin, skinTexture, applySkinColor };
