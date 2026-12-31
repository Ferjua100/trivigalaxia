// Miniaturas redondeadas generadas en un canvas a partir de los fondos de mundo (bg_worldN).
// Recorte tipo "cover", esquinas redondeadas y opción en blanco y negro (mundos bloqueados).

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Convierte a escala de grises los píxeles de un canvas (fallback si ctx.filter no existe) */
function greyscale(ctx, w, h) {
  try {
    const d = ctx.getImageData(0, 0, w, h);
    const a = d.data;
    for (let i = 0; i < a.length; i += 4) {
      const l = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
      a[i] = a[i + 1] = a[i + 2] = l * 0.8;
    }
    ctx.putImageData(d, 0, 0);
  } catch (e) {
    /* canvas "contaminado": se deja en color */
  }
}

/**
 * Crea (o recrea) una textura `key` de w×h con la imagen `srcKey` recortada y esquinas redondeadas.
 * @returns {string} key de la textura creada (o srcKey si no se pudo)
 */
export function makeRoundedThumb(scene, key, srcKey, w, h, { radius = 26, grey = false, focusY = 0.55 } = {}) {
  if (!scene.textures.exists(srcKey)) return null;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return srcKey;
  const ctx = tex.getContext();
  const img = scene.textures.get(srcKey).getSourceImage();
  const s = Math.max(w / img.width, h / img.height);
  const sw = w / s,
    sh = h / s;
  const sx = (img.width - sw) / 2;
  const sy = Phaser.Math.Clamp((img.height - sh) * focusY, 0, img.height - sh);
  ctx.save();
  roundRectPath(ctx, 0, 0, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();
  if (grey) greyscale(ctx, w, h);
  tex.refresh();
  return key;
}

export default makeRoundedThumb;
