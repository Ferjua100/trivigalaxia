// MINIATURAS de cosméticos (dueño: agente cosmetics). Vale para TODAS las ranuras y todas las versiones (v1, 2.0,
// 3.0 y 4.0): la usan el Vestidor y cualquiera que quiera una tarjeta de cosmético.
//   cosmeticThumb(scene, item, size, {birdId}) → Container centrado en (0, 0) que cabe en size × size
//     · sombrero / gafas / cara / cuello / espalda: su imagen
//     · aspecto completo 4.0 (skin4_*): su arte · aspecto 2.0: la textura compuesta sobre `birdId` · aspecto v1: vista v1
//     · estela: tres partículas en diagonal detrás de un punto · impacto: estallido · aura: órbita de tres objetos
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { getBird } from '../../data/birds.js';
import { textureKeyFor, isWearable } from '../../data/cosmetics.js';
import { TRAIL_FX, IMPACT_FX } from './effects.js';
import { makeSkinTexture } from './skins.js';
import { SKIN4 } from './skins4.js';
import { makeBirdPreview } from '../SkinRenderer.js';

function fit(img, size) {
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  return img;
}

/** Textura representativa de una estela / impacto (item.icon, o la primera capa de su efecto) */
export function fxIconOf(item) {
  if (!item) return 'fx_cos_dot';
  if (item.icon) return item.icon;
  if (item.slot === 'trail') return ((TRAIL_FX[item.fx] || []).find((L) => L.tex) || {}).tex || 'fx_cos_dot';
  if (item.slot === 'impact') return ((((IMPACT_FX[item.fx] || {}).layers || [])[0] || {}).tex) || 'fx_cos_dot';
  return 'fx_cos_dot';
}

export function cosmeticThumb(scene, item, size, o = {}) {
  const c = scene.add.container(0, 0);
  if (!item) return c;
  try {
    if (isWearable(item)) {
      c.add(fit(scene.add.image(0, 0, PlaceholderFactory.ensure(scene, textureKeyFor(item))), size * 0.92));
    } else if (item.slot === 'skin') {
      if (item.legacy) c.add(makeBirdPreview(scene, 0, 0, item.birdId || o.birdId || 'red', item.id, size * 0.86));
      else if (SKIN4[item.look] && scene.textures.exists(item.look)) c.add(fit(scene.add.image(0, 0, item.look), size * 0.94));
      else {
        const b = getBird(o.birdId || 'red');
        PlaceholderFactory.ensure(scene, b.texture);
        const img = scene.add.image(0, 0, b.texture);
        const k = makeSkinTexture(scene, b.texture, item.look, b.id);
        if (k) img.setTexture(k);
        c.add(fit(img, size * 0.9));
      }
    } else if (item.slot === 'trail') {
      const tex = PlaceholderFactory.ensure(scene, fxIconOf(item));
      const tinted = !item.icon && !/^fx4_/.test(tex);
      [[-0.3, 0.26, 0.26, 0.5], [-0.06, 0.06, 0.38, 0.8], [0.2, -0.16, 0.52, 1]].forEach(([x, y, s, a]) => {
        const im = fit(scene.add.image(x * size, y * size, tex), size * s).setAlpha(a);
        if (tinted && item.color != null) im.setTint(item.color);
        c.add(im);
      });
    } else if (item.slot === 'impact') {
      const tex = PlaceholderFactory.ensure(scene, fxIconOf(item));
      const tinted = !item.icon && !/^fx4_/.test(tex);
      const g = scene.add.graphics();
      const pts = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const r = i % 2 ? size * 0.2 : size * 0.42;
        pts.push(new Phaser.Geom.Point(Math.cos(a) * r, Math.sin(a) * r));
      }
      g.fillStyle(item.color != null ? item.color : 0xffc93c, 0.5).fillPoints(pts, true);
      g.lineStyle(3, 0xffffff, 0.8).strokePoints(pts, true);
      c.add(g);
      const im = fit(scene.add.image(0, 0, tex), size * 0.5);
      if (tinted && item.color != null) im.setTint(item.color);
      c.add(im);
    } else if (item.slot === 'aura' && item.aura) {
      const tex = PlaceholderFactory.ensure(scene, item.aura.tex);
      const g = scene.add.graphics();
      g.lineStyle(3, item.color != null ? item.color : 0xffffff, 0.7).strokeEllipse(0, size * 0.06, size * 0.78, size * 0.34);
      c.add(g);
      [[-0.36, 0.02, 0.3], [0.34, 0.0, 0.3], [0.0, 0.2, 0.4]].forEach(([x, y, s]) => c.add(fit(scene.add.image(x * size, y * size, tex), size * s)));
    }
  } catch (e) {
    console.warn('[thumbs] miniatura', item && item.id, e);
  }
  return c;
}

export default cosmeticThumb;
