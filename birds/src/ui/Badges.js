// Texturas derivadas para insignias y cofres, generadas por código a partir del arte existente:
//  - 'medal_bronze' | 'medal_silver' | 'medal_gold' : icon_medal con el disco recoloreado
//  - 'chest_gold' : icon_chest con la madera convertida en oro (cofre dorado)
// Si algo falla (textura ausente, canvas bloqueado) se usa la original con un tinte.

import { TIERS } from '../data/achievements.js';
import AssetLoader from '../core/AssetLoader.js'; // 4.0: no pisar las claves que ya tienen arte propio en el manifest

const MEDAL_COLORS = {
  bronze: [214, 128, 60],
  silver: [205, 214, 228],
  gold: null, // el original ya es dorado
};

function sourceCanvas(scene, key) {
  const src = scene.textures.get(key).getSourceImage();
  const w = src.width || 1;
  const h = src.height || 1;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0);
  return { cv, ctx, w, h };
}

/** Recolorea los píxeles "dorados" (r > g > b, saturados) a un color dado conservando la luz */
function recolorGold(scene, srcKey, dstKey, rgb, { woodToGold = false } = {}) {
  if (scene.textures.exists(dstKey)) return dstKey;
  if (!scene.textures.exists(srcKey)) return srcKey;
  try {
    const { cv, ctx, w, h } = sourceCanvas(scene, srcKey);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue;
      const r = d[i],
        g = d[i + 1],
        b = d[i + 2];
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      const isWarm = r > g && g >= b * 0.9 && r - b > 40;
      if (!isWarm) continue;
      if (woodToGold) {
        // madera (cálida y oscura) → oro brillante; los herrajes dorados → oro claro
        // degradado de oro según la luz original (conserva el contraste de vetas y herrajes)
        const L = Math.min(255, lum * 1.15);
        const stops = [
          [0, [90, 45, 0]],
          [90, [200, 120, 10]],
          [160, [255, 200, 50]],
          [255, [255, 250, 205]],
        ];
        let k = 1;
        while (k < stops.length - 1 && L > stops[k][0]) k++;
        const [l0, c0] = stops[k - 1];
        const [l1, c1] = stops[k];
        const t = Math.max(0, Math.min(1, (L - l0) / (l1 - l0)));
        d[i] = c0[0] + (c1[0] - c0[0]) * t;
        d[i + 1] = c0[1] + (c1[1] - c0[1]) * t;
        d[i + 2] = c0[2] + (c1[2] - c0[2]) * t;
      } else if (rgb) {
        const k = Math.min(1.35, (lum / 180) * 1.05);
        d[i] = Math.min(255, rgb[0] * k);
        d[i + 1] = Math.min(255, rgb[1] * k);
        d[i + 2] = Math.min(255, rgb[2] * k);
      }
    }
    ctx.putImageData(img, 0, 0);
    scene.textures.addCanvas(dstKey, cv);
    return dstKey;
  } catch (e) {
    return srcKey;
  }
}

/** Crea (una vez) las texturas de insignias y cofre dorado */
export function ensureBadgeTextures(scene) {
  for (const tier of Object.keys(MEDAL_COLORS)) {
    const key = `medal_${tier}`;
    if (scene.textures.exists(key)) continue;
    if (MEDAL_COLORS[tier]) recolorGold(scene, 'icon_medal', key, MEDAL_COLORS[tier]);
  }
  // 4.0 (endgame-hub): 'chest_gold_open' es ahora una clave de arte del manifest. Si un aviso de cofre llega mientras
  // todavía se cargan los recursos, crear aquí el lienzo con esa clave hacía fallar su carga («Texture key already in use»).
  const art = (AssetLoader && AssetLoader.manifest) || {};
  if (!art.chest_gold) recolorGold(scene, 'icon_chest', 'chest_gold', null, { woodToGold: true });
  if (!art.chest_gold_open) recolorGold(scene, 'icon_chest_open', 'chest_gold_open', null, { woodToGold: true });
}

/** Key de textura de la insignia de un nivel (bronze/silver/gold) */
export function badgeKey(scene, tier) {
  ensureBadgeTextures(scene);
  if (tier === 'gold') return 'icon_medal';
  const k = `medal_${tier}`;
  return scene.textures.exists(k) ? k : 'icon_medal';
}

/** Imagen de insignia ya escalada a `size` px */
export function makeBadge(scene, x, y, tier, size) {
  const key = badgeKey(scene, tier);
  const img = scene.add.image(x, y, key);
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  if (key === 'icon_medal' && tier !== 'gold' && TIERS[tier]) img.setTint(TIERS[tier].color);
  return img;
}

/** Key de textura de un cofre (wood|gold, abierto o cerrado) */
export function chestKey(scene, type, open = false) {
  ensureBadgeTextures(scene);
  // 4.0: arte por categoría (chest_<tier>_closed / _open) para wood, silver, gold, epic y legend
  const k4 = `chest_${type}_${open ? 'open' : 'closed'}`;
  if (scene.textures.exists(k4)) return k4;
  if (type === 'gold') {
    const k = open ? 'chest_gold_open' : 'chest_gold';
    if (scene.textures.exists(k)) return k;
  }
  return open ? 'icon_chest_open' : 'icon_chest';
}

export default { ensureBadgeTextures, badgeKey, makeBadge, chestKey };
