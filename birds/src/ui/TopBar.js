// Barra superior común de los menús: botón Volver, título en cinta y contadores (monedas/estrellas).
// También exporta utilidades pequeñas reutilizables: fitImage() y makeCounter().
import { GAME_W, COLORS, FONTS, DEPTHS } from '../config/constants.js';
import Button from './Button.js';
import Transitions from './Transitions.js';

/** Escala una imagen para que su lado mayor mida `size` px (los sprites generados tienen tamaños arbitrarios) */
export function fitImage(img, size) {
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  return img;
}

/**
 * Contador tipo "píldora" con icono y número. Devuelve un Container con .setValue(n).
 * @param {Phaser.Scene} scene
 * @param {number} x centro
 * @param {number} y centro
 * @param {string} icon key de textura
 * @param {number|string} value
 * @param {object} [o] {width=190, fixed=true}
 */
export function makeCounter(scene, x, y, icon, value, o = {}) {
  const w = o.width || 190;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -22, w, 56, 28);
  g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -30, w + 8, 60, 30);
  g.fillStyle(COLORS.panel, 1).fillRoundedRect(-w / 2, -26, w, 52, 26);
  g.fillStyle(0xffffff, 0.5).fillRoundedRect(-w / 2 + 14, -22, w - 28, 10, 5);
  c.add(g);
  if (scene.textures.exists(icon)) {
    const ic = fitImage(scene.add.image(-w / 2 + 30, -1, icon), 48);
    c.add(ic);
    c.icon = ic;
  }
  const t = scene.add
    .text(18, -2, String(value), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '32px', color: '#2B2D42' })
    .setOrigin(0.5);
  c.add(t);
  c.label = t;
  c.setValue = (v) => {
    t.setText(String(v));
    return c;
  };
  if (o.fixed !== false) {
    c.setScrollFactor(0);
    c.list.forEach((ch) => ch.setScrollFactor(0));
  }
  return c;
}

/**
 * Barra superior: [Volver]   TÍTULO   [estrellas][monedas]
 * @param {Phaser.Scene} scene
 * @param {object} o
 * @param {string} o.title
 * @param {string} [o.back='Menu'] escena a la que vuelve el botón (o función)
 * @param {object} [o.backData]
 * @param {number} [o.coins] si se indica, muestra contador de monedas
 * @param {number} [o.stars] si se indica, muestra contador de estrellas
 * @param {number} [o.ribbonColor]
 */
export default class TopBar {
  constructor(scene, o = {}) {
    this.scene = scene;
    scene.__modals = 0; // la instancia de escena se reutiliza entre visitas
    const depth = DEPTHS.hud;
    const goBack = () => {
      if (typeof o.back === 'function') o.back();
      else Transitions.go(scene, o.back || 'Menu', o.backData || {});
    };
    this.backBtn = new Button(scene, 92, 66, { width: 132, height: 96, color: 'blue', drawIcon: 'back', onClick: goBack }).setDepth(depth);
    this.goBack = goBack;

    // título en una cinta naranja
    if (o.title) {
      const c = scene.add.container(GAME_W / 2, 62).setDepth(depth);
      const t = scene.add
        .text(0, -4, o.title, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '48px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 9 })
        .setOrigin(0.5);
      const rw = Math.max(360, t.width + 110);
      const rh = 84;
      const col = o.ribbonColor ?? COLORS.primary;
      const g = scene.add.graphics();
      g.fillStyle(Phaser.Display.Color.ValueToColor(col).darken(30).color, 1);
      g.fillTriangle(-rw / 2 - 40, 0, -rw / 2 + 10, -rh / 2 + 10, -rw / 2 + 10, rh / 2 + 6);
      g.fillTriangle(rw / 2 + 40, 0, rw / 2 - 10, -rh / 2 + 10, rw / 2 - 10, rh / 2 + 6);
      g.fillStyle(0x000000, 0.25).fillRoundedRect(-rw / 2, -rh / 2 + 10, rw, rh, 20);
      g.fillStyle(COLORS.border, 1).fillRoundedRect(-rw / 2 - 5, -rh / 2 - 5, rw + 10, rh + 10, 24);
      g.fillStyle(col, 1).fillRoundedRect(-rw / 2, -rh / 2, rw, rh, 20);
      g.fillStyle(0xffffff, 0.3).fillRoundedRect(-rw / 2 + 12, -rh / 2 + 6, rw - 24, 16, 8);
      c.add([g, t]);
      c.setScrollFactor(0);
      c.list.forEach((ch) => ch.setScrollFactor(0));
      this.title = c;
      this.titleText = t;
    }

    let x = GAME_W - 120;
    if (o.coins != null) {
      this.coins = makeCounter(scene, x, 62, 'icon_coin', o.coins).setDepth(depth);
      x -= 225;
    }
    if (o.stars != null) {
      this.stars = makeCounter(scene, x, 62, 'icon_star', o.stars).setDepth(depth);
    }
    if (scene.input.keyboard) scene.input.keyboard.on('keydown-ESC', () => !scene.__modals && goBack());
  }
}

export { TopBar };
