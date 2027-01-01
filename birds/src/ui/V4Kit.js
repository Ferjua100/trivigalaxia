// Ayudas comunes de las pantallas 4.0 (fundación). Las usan las escenas provisionales y puede usarlas cualquiera.
//   lazyBg(scene, keys)                 en preload(): pide los fondos perezosos (bg_endgame_hub, bg_tower_a, bg_shop…)
//   sceneBg(scene, key, {dim, color})   fondo a pantalla completa (cover) con velo para que se lea el texto
//   fit(img, size)                      escala una imagen para que su lado mayor mida `size`
//   card(scene, x, y, w, h, {fill, border, alpha}) → Graphics con un panel redondeado
//   pic(scene, x, y, key, size)         imagen con respaldo procedural (PlaceholderFactory.ensure) ya escalada
//   fmtTime(ms)                         '1:05'
import { GAME_W, GAME_H, COLORS } from '../config/constants.js';
import AssetLoader from '../core/AssetLoader.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Theme from './Theme.js';

export function lazyBg(scene, keys) {
  try {
    AssetLoader.queue(scene, Array.isArray(keys) ? keys : [keys]);
  } catch (e) {
    console.warn('[V4Kit] fondos', e);
  }
}

export function sceneBg(scene, key, { dim = 0.35, color = 0x0b1630 } = {}) {
  PlaceholderFactory.ensure(scene, key);
  const k = scene.textures.exists(key) ? key : 'bg_world1';
  const bg = scene.add.image(GAME_W / 2, GAME_H / 2, k);
  bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
  if (dim > 0) scene.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, color, dim);
  return bg;
}

export function fit(img, size) {
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  return img;
}

export function pic(scene, x, y, key, size) {
  PlaceholderFactory.ensure(scene, key);
  return fit(scene.add.image(x, y, key), size);
}

export function card(scene, x, y, w, h, { fill = COLORS.panel, border = COLORS.border, alpha = 1, radius = 24 } = {}) {
  const g = scene.add.graphics();
  Theme.drawPanel(g, x - w / 2, y - h / 2, w, h, { fill, border, radius, borderWidth: 6, shadow: 8 });
  g.setAlpha(alpha);
  return g;
}

export function fmtTime(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default { lazyBg, sceneBg, fit, pic, card, fmtTime };
