// Miniaturas de artículos para la Tienda, el Álbum y las ventanas de premio (dueño: shop-collection).
// makeItemThumb(scene, item, size, {birdId}) → Container centrado en (0,0) que cabe en `size`×`size`.
//  - sombrero/accesorio: su imagen (item.texture → manifest o dibujo procedural de cosmetics)
//  - aspecto 2.0: textura compuesta del pájaro con el aspecto (ui/cosmetics/skins) · aspecto v1: makeBirdPreview
//  - estela / impacto: composición con las partículas reales del efecto (fx_*) y su color
//  - pájaro / potenciador / cofre (artículos v1): su textura
// fitTo(img, size) escala una imagen para que quepa.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { getBird } from '../../data/birds.js';
import { textureKeyFor, isV4Cosmetic, getCosmetic } from '../../data/cosmetics.js';
import { cosmeticThumb } from '../cosmetics/thumbs.js';
import { makeBirdPreview } from '../SkinRenderer.js';
import { makeSkinTexture } from '../cosmetics/skins.js';
import { TRAIL_FX, IMPACT_FX } from '../cosmetics/effects.js';
import { chestKey } from '../Badges.js';
import { ensureArt } from './art.js';

export function fitTo(img, size) {
  const src = img.texture.getSourceImage();
  const k = size / Math.max(src.width || 1, src.height || 1);
  img.setScale(k);
  return img;
}

function hexNum(c) {
  return typeof c === 'number' ? c : 0xffc93c;
}

function fxTexOf(item) {
  try {
    if (item.slot === 'trail') return ((TRAIL_FX[item.fx] || [])[0] || {}).tex || 'fx_cos_dot';
    if (item.slot === 'impact') return (((IMPACT_FX[item.fx] || {}).layers || [])[0] || {}).tex || 'fx_cos_dot';
  } catch (e) {
    /* nada */
  }
  return 'particle_star';
}

/** Miniatura de un efecto (estela o impacto) con sus partículas reales */
function effectThumb(scene, item, size) {
  const c = scene.add.container(0, 0);
  const col = hexNum(item.color);
  const tex = PlaceholderFactory.ensure(scene, fxTexOf(item));
  const g = scene.add.graphics();
  c.add(g);
  if (item.slot === 'trail') {
    // arco de partículas que se hacen pequeñas + pájaro al final
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const x = -size * 0.42 + t * size * 0.7;
      const y = size * 0.25 - Math.sin(t * Math.PI * 0.85) * size * 0.45;
      g.fillStyle(col, 0.25 + t * 0.35).fillCircle(x, y, size * (0.05 + t * 0.07));
      const im = scene.add.image(x, y, tex);
      fitTo(im, size * (0.12 + t * 0.16));
      im.setAngle(i * 30);
      if (item.fx === 'rainbow') im.setTint([0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0x7c4dff, 0xff80ab][i]);
      c.add(im);
    }
    const b = getBird('red');
    PlaceholderFactory.ensure(scene, b.texture);
    const bi = fitTo(scene.add.image(size * 0.3, -size * 0.2, b.texture), size * 0.36);
    c.add(bi);
  } else {
    // estallido: estrella de color + partículas alrededor
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? size * 0.2 : size * 0.4;
      pts.push(new Phaser.Geom.Point(Math.cos(a) * r, Math.sin(a) * r));
    }
    g.fillStyle(col, 0.85).fillPoints(pts, true);
    g.lineStyle(4, 0x3b2414, 0.8).strokePoints(pts, true);
    g.fillStyle(0xffffff, 0.85).fillCircle(0, 0, size * 0.12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      const im = scene.add.image(Math.cos(a) * size * 0.36, Math.sin(a) * size * 0.36, tex);
      fitTo(im, size * 0.18);
      c.add(im);
    }
  }
  return c;
}

/**
 * @param {object} item cosmético (data/cosmetics) o artículo v1 (data/shop) o {type:'bird', birdId}
 * @param {number} size
 * @param {object} [o] {birdId: pájaro para los aspectos 2.0}
 */
export function makeItemThumb(scene, item, size, o = {}) {
  const c = scene.add.container(0, 0);
  if (!item) return c;
  try {
    // 4.0: artículos del Mercado legendario ({type: 'market', cosmetic | chest}) y cosméticos 4.0 (miniatura del agente cosmetics)
    if (item.type === 'market' || item.kind === 'chest' || (item.kind === 'cosmetic' && item.cosmetic)) {
      const cos = item.cosmetic ? getCosmetic(item.cosmetic) : null;
      if (cos) c.add(makeItemThumb(scene, cos, size, o));
      else c.add(fitTo(scene.add.image(0, 0, chestKey(scene, item.chest)), size * 0.95));
      return c;
    }
    if (item.slot && (isV4Cosmetic(item) || item.slot === 'aura')) {
      c.add(cosmeticThumb(scene, item, size, o));
      return c;
    }
    if (item.type === 'bird' || (item.birdId && item.type !== 'cosmetic' && item.type !== 'skin' && !item.slot)) {
      const b = getBird(item.birdId);
      PlaceholderFactory.ensure(scene, b.texture);
      c.add(fitTo(scene.add.image(0, 0, b.texture), size));
    } else if (item.type === 'powerup') {
      ensureArt(scene, item.icon);
      c.add(fitTo(scene.add.image(0, 0, item.icon), size * 0.85));
    } else if (item.type === 'chest') {
      // 4.0: arte propio por categoría (chest_<tier>_closed)
      c.add(fitTo(scene.add.image(0, 0, chestKey(scene, item.chest)), size * 0.95));
    } else if (item.slot === 'hat' || item.slot === 'accessory' || item.group === 'accessory' || ['glasses', 'face', 'neck', 'back'].includes(item.slot)) {
      const key = textureKeyFor(item);
      PlaceholderFactory.ensure(scene, key);
      c.add(fitTo(scene.add.image(0, 0, key), size * 0.9));
    } else if (item.slot === 'skin' || item.type === 'skin') {
      if (item.legacy || item.type === 'skin') {
        c.add(makeBirdPreview(scene, 0, 0, item.birdId, item.id, size * 0.9));
      } else {
        const b = getBird(o.birdId || 'red');
        PlaceholderFactory.ensure(scene, b.texture);
        const img = scene.add.image(0, 0, b.texture);
        const k = makeSkinTexture(scene, b.texture, item.look, b.id);
        if (k) img.setTexture(k);
        c.add(fitTo(img, size * 0.92));
      }
    } else if (item.slot === 'trail' || item.slot === 'impact') {
      c.add(effectThumb(scene, item, size));
    } else if (item.icon) {
      ensureArt(scene, item.icon);
      c.add(fitTo(scene.add.image(0, 0, item.icon), size));
    }
  } catch (e) {
    console.warn('[ItemVisual] miniatura', item && item.id, e);
  }
  return c;
}

export default makeItemThumb;
