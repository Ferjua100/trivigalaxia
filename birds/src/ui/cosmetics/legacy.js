// Dibujo de los ASPECTOS v1 (dueño: agente cosmetics). Movido tal cual desde ui/SkinRenderer.js para que
// CosmeticRenderer y SkinRenderer lo compartan sin dependencias circulares (SkinRenderer lo reexporta).
//  drawAccessory(g, overlay, r, color) → accesorio v1 ('crown'|'hat'|'cap'|'glasses'|'bow'|'scarf') en un Graphics
//  skinTexture / applySkinColor        → recoloreado v1 con filtro CSS (o tinte de respaldo)

const darker = (c, p = 30) => Phaser.Display.Color.ValueToColor(c).darken(p).color;
const lighter = (c, p = 30) => Phaser.Display.Color.ValueToColor(c).lighten(p).color;

/**
 * Dibuja el accesorio `overlay` para un pájaro de radio `r` centrado en (0,0).
 * La cabeza de los pájaros está arriba: los gorros se apoyan en y ≈ -0.8r.
 */
export function drawAccessory(g, overlay, r, color = 0xffc93c) {
  const lw = Math.max(2, r * 0.07);
  const ink = 0x3a2412;
  switch (overlay) {
    case 'crown': {
      const y0 = -r * 0.72;
      const w = r * 1.0;
      const hgt = r * 0.62;
      const pts = [
        { x: -w / 2, y: y0 },
        { x: -w / 2 - r * 0.06, y: y0 - hgt },
        { x: -w / 4, y: y0 - hgt * 0.55 },
        { x: 0, y: y0 - hgt * 1.15 },
        { x: w / 4, y: y0 - hgt * 0.55 },
        { x: w / 2 + r * 0.06, y: y0 - hgt },
        { x: w / 2, y: y0 },
      ];
      g.fillStyle(ink, 1);
      g.fillPoints(pts.map((p) => ({ x: p.x * 1.08, y: p.y + (p.y < y0 ? -lw * 0.6 : lw * 0.6) })), true);
      g.fillStyle(color, 1).fillPoints(pts, true);
      g.fillStyle(lighter(color, 25), 1).fillRect(-w / 2, y0 - hgt * 0.22, w, hgt * 0.22);
      g.fillStyle(0xffffff, 0.5).fillCircle(-w / 4, y0 - hgt * 0.42, r * 0.05);
      // joyas
      g.fillStyle(0xff3d6e, 1).fillCircle(0, y0 - hgt * 0.4, r * 0.09);
      g.fillStyle(0x3ad1ff, 1).fillCircle(-w * 0.32, y0 - hgt * 0.12, r * 0.06);
      g.fillStyle(0x2ecc71, 1).fillCircle(w * 0.32, y0 - hgt * 0.12, r * 0.06);
      g.fillStyle(color, 1).fillCircle(0, y0 - hgt * 1.15, r * 0.07);
      break;
    }
    case 'hat': {
      const y0 = -r * 0.72;
      const bw = r * 1.25;
      const cw = r * 0.78;
      const ch = r * 0.78;
      g.fillStyle(ink, 1).fillRoundedRect(-bw / 2 - lw, y0 - r * 0.14 - lw, bw + lw * 2, r * 0.2 + lw * 2, r * 0.08);
      g.fillStyle(color, 1).fillRoundedRect(-bw / 2, y0 - r * 0.14, bw, r * 0.2, r * 0.08);
      g.fillStyle(ink, 1).fillRoundedRect(-cw / 2 - lw, y0 - ch - lw, cw + lw * 2, ch + lw, r * 0.1);
      g.fillStyle(color, 1).fillRoundedRect(-cw / 2, y0 - ch, cw, ch, r * 0.08);
      g.fillStyle(0xff5a5f, 1).fillRect(-cw / 2, y0 - ch * 0.38, cw, ch * 0.2);
      g.fillStyle(0xffffff, 0.25).fillRect(-cw / 2 + r * 0.08, y0 - ch + r * 0.06, r * 0.1, ch * 0.5);
      break;
    }
    case 'cap': {
      const y0 = -r * 0.55;
      g.fillStyle(ink, 1).fillEllipse(0, y0 - r * 0.12, r * 1.3 + lw * 2, r * 0.9 + lw * 2);
      g.fillStyle(color, 1).slice(0, y0, r * 0.65, Math.PI, Math.PI * 2, false).fillPath();
      // visera
      g.fillStyle(ink, 1).fillEllipse(r * 0.55, y0 + r * 0.02, r * 0.9 + lw * 2, r * 0.26 + lw * 2);
      g.fillStyle(darker(color, 15), 1).fillEllipse(r * 0.55, y0 + r * 0.02, r * 0.9, r * 0.26);
      g.fillStyle(0xffffff, 1).fillCircle(0, y0 - r * 0.64, r * 0.09);
      g.fillStyle(0xffffff, 0.3).fillEllipse(-r * 0.25, y0 - r * 0.35, r * 0.3, r * 0.14);
      break;
    }
    case 'glasses': {
      const y0 = -r * 0.18;
      const rr = r * 0.26;
      g.lineStyle(lw * 1.3, ink, 1);
      g.fillStyle(color, 0.92);
      for (const sx of [-1, 1]) {
        g.fillCircle(sx * r * 0.3, y0, rr);
        g.strokeCircle(sx * r * 0.3, y0, rr);
      }
      g.lineBetween(-r * 0.05, y0 - rr * 0.2, r * 0.05, y0 - rr * 0.2);
      g.lineBetween(-r * 0.56, y0 - rr * 0.3, -r * 0.82, y0 - rr * 0.6);
      g.lineBetween(r * 0.56, y0 - rr * 0.3, r * 0.82, y0 - rr * 0.6);
      g.fillStyle(0xffffff, 0.55);
      for (const sx of [-1, 1]) g.fillCircle(sx * r * 0.3 - rr * 0.35, y0 - rr * 0.35, rr * 0.25);
      break;
    }
    case 'bow': {
      const y0 = -r * 0.82;
      const x0 = r * 0.28;
      g.fillStyle(ink, 1);
      g.fillTriangle(x0, y0, x0 - r * 0.48, y0 - r * 0.3, x0 - r * 0.48, y0 + r * 0.3);
      g.fillTriangle(x0, y0, x0 + r * 0.48, y0 - r * 0.3, x0 + r * 0.48, y0 + r * 0.3);
      g.fillStyle(color, 1);
      g.fillTriangle(x0, y0, x0 - r * 0.42, y0 - r * 0.24, x0 - r * 0.42, y0 + r * 0.24);
      g.fillTriangle(x0, y0, x0 + r * 0.42, y0 - r * 0.24, x0 + r * 0.42, y0 + r * 0.24);
      g.fillStyle(darker(color, 20), 1).fillCircle(x0, y0, r * 0.12);
      g.fillStyle(0xffffff, 0.4).fillCircle(x0 - r * 0.25, y0 - r * 0.08, r * 0.05);
      break;
    }
    case 'scarf': {
      const y0 = r * 0.6;
      g.fillStyle(ink, 1).fillRoundedRect(-r * 0.78 - lw, y0 - r * 0.15 - lw, r * 1.56 + lw * 2, r * 0.3 + lw * 2, r * 0.14);
      g.fillStyle(color, 1).fillRoundedRect(-r * 0.78, y0 - r * 0.15, r * 1.56, r * 0.3, r * 0.12);
      // rayas
      g.fillStyle(0xffffff, 0.75);
      for (let i = -2; i <= 2; i++) g.fillRect(i * r * 0.3 - r * 0.04, y0 - r * 0.15, r * 0.08, r * 0.3);
      // colas
      g.fillStyle(ink, 1).fillRoundedRect(-r * 0.62 - lw, y0 - lw, r * 0.24 + lw * 2, r * 0.62 + lw * 2, r * 0.08);
      g.fillStyle(color, 1).fillRoundedRect(-r * 0.62, y0, r * 0.24, r * 0.62, r * 0.08);
      g.fillStyle(0xffffff, 0.75).fillRect(-r * 0.62, y0 + r * 0.38, r * 0.24, r * 0.07);
      break;
    }
    default:
      break;
  }
}

/**
 * Textura recoloreada para un aspecto con `filter` (p.ej. 'hue-rotate(30deg)').
 * Se genera una vez con un canvas 2D y se guarda como '<textura>__<idAspecto>'.
 * Devuelve null si no se puede (navegador sin ctx.filter o textura ausente) → usar tint.
 */
export function skinTexture(scene, baseKey, skin) {
  if (!skin || !skin.filter || !scene.textures.exists(baseKey)) return null;
  const key = `${baseKey}__${skin.id}`;
  if (scene.textures.exists(key)) return key;
  try {
    const src = scene.textures.get(baseKey).getSourceImage();
    const cv = document.createElement('canvas');
    cv.width = src.width || 1;
    cv.height = src.height || 1;
    const ctx = cv.getContext('2d');
    if (typeof ctx.filter !== 'string') return null;
    ctx.filter = skin.filter;
    ctx.drawImage(src, 0, 0);
    scene.textures.addCanvas(key, cv);
    return key;
  } catch (e) {
    return null;
  }
}

/** Aplica el color de un aspecto a una imagen (textura filtrada o, si no se puede, tinte) */
export function applySkinColor(scene, img, baseKey, skin) {
  if (!skin) return img;
  const k = skinTexture(scene, baseKey, skin);
  if (k) img.setTexture(k);
  else if (skin.tint != null) img.setTint(skin.tint);
  return img;
}

export default { drawAccessory, skinTexture, applySkinColor };
