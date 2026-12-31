// Estilo visual común: estilos de texto y utilidades de dibujo para la interfaz.
import { COLORS, HEX, FONTS } from '../config/constants.js';

export const TEXT = {
  title: { fontFamily: FONTS.title, fontStyle: 'bold', color: HEX.white, stroke: HEX.border, strokeThickness: 10 },
  heading: { fontFamily: FONTS.title, fontStyle: 'bold', color: HEX.text },
  body: { fontFamily: FONTS.body, fontStyle: 'bold', color: HEX.text },
  button: { fontFamily: FONTS.title, fontStyle: 'bold', color: HEX.white, stroke: '#00000055', strokeThickness: 0 },
};

/** Paletas para botones: [color principal, color oscuro (sombra/borde)] */
export const BUTTON_COLORS = {
  primary: [COLORS.primary, COLORS.primaryDark],
  ok: [COLORS.ok, COLORS.okDark],
  bad: [COLORS.bad, COLORS.badDark],
  blue: [COLORS.blue, COLORS.blueDark],
  purple: [0x9c6ade, 0x6b3fb0],
  gold: [COLORS.gold, COLORS.goldDark],
  teal: [0x26c6b0, 0x15907e],
  pink: [0xff6fa8, 0xc23f76],
  grey: [COLORS.grey, COLORS.greyDark],
};

export const Theme = {
  COLORS,
  HEX,
  FONTS,

  /** Texto con estilo por defecto (tamaño en px) */
  text(scene, x, y, str, { size = 32, style = 'body', color, stroke, strokeThickness, align = 'center', wrap, shadow = false } = {}) {
    const base = TEXT[style] || TEXT.body;
    const cfg = { ...base, fontSize: `${size}px`, align };
    if (color) cfg.color = color;
    if (stroke) cfg.stroke = stroke;
    if (strokeThickness != null) cfg.strokeThickness = strokeThickness;
    if (wrap) cfg.wordWrap = { width: wrap, useAdvancedWrap: true };
    const t = scene.add.text(x, y, str, cfg).setOrigin(0.5);
    if (shadow) t.setShadow(0, Math.max(3, size / 12), 'rgba(0,0,0,0.35)', 0, true, true);
    return t;
  },

  /** Título grande con contorno grueso y sombra (logotipo, encabezados) */
  title(scene, x, y, str, size = 72, color = HEX.gold) {
    const t = scene.add
      .text(x, y, str, {
        fontFamily: FONTS.title,
        fontStyle: 'bold',
        fontSize: `${size}px`,
        color,
        stroke: HEX.border,
        strokeThickness: Math.round(size / 6),
        align: 'center',
      })
      .setOrigin(0.5);
    t.setShadow(0, Math.round(size / 9), 'rgba(60,30,10,0.85)', 0, true, true);
    return t;
  },

  /** Dibuja un panel crema con borde marrón grueso y sombra en un Graphics */
  drawPanel(g, x, y, w, h, { radius = 28, fill = COLORS.panel, border = COLORS.border, borderWidth = 8, shadow = 12 } = {}) {
    if (shadow) g.fillStyle(0x000000, 0.28).fillRoundedRect(x, y + shadow, w, h, radius);
    g.fillStyle(border, 1).fillRoundedRect(x - borderWidth / 2, y - borderWidth / 2, w + borderWidth, h + borderWidth, radius + borderWidth / 2);
    g.fillStyle(fill, 1).fillRoundedRect(x + borderWidth / 2, y + borderWidth / 2, w - borderWidth, h - borderWidth, Math.max(4, radius - borderWidth / 2));
    // brillo superior
    g.fillStyle(0xffffff, 0.45).fillRoundedRect(x + borderWidth, y + borderWidth, w - borderWidth * 2, Math.min(18, h * 0.08), 8);
  },

  /** Fija scrollFactor 0 en un contenedor y en todos sus hijos (UI fija en pantalla) */
  pin(container) {
    container.setScrollFactor(0);
    if (container.list) container.list.forEach((c) => c.setScrollFactor && c.setScrollFactor(0));
    return container;
  },
};

export default Theme;
